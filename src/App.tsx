import { useEffect, useMemo, useRef, useState } from "react";
import TicketCard from "./components/TicketCard";
import FlavorPicker from "./components/FlavorPicker";
import MovementsTable from "./components/MovementsTable";
import StockTable from "./components/StockTable";
import MonthlyControl from "./components/MonthlyControl";
import OutflowWithClients from "./components/OutflowWithClients";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./components/ui/tabs";
import { toast } from "./components/ui/sonner";
import { Button } from "./components/ui/button";
import ThemeToggle from "./components/ThemeToggle";
import { Alert, AlertDescription, AlertTitle } from "./components/ui/alert";

import type { Flavor, Movement, Flow, StockItem, Client, ClientMovement } from "./lib/types";
import { deleteFlavorMovements, getStock, insertMovement, listFlavors, listMovements, seedFlavorsIfEmpty, setFlavorPricePerKg, voidMovement, insertClientMovement, voidClientMovement, listClients, listAllClientMovements, updateMovementPrice } from "./lib/db";
import { parseScan } from "./lib/scan";
import { supabase } from "./lib/supabase";

export default function App() {
  const [flavors, setFlavors] = useState<Flavor[]>([]);
  const [flow, setFlow] = useState<"in" | "out" | "stock" | "monthly">("stock");
  const [ticketFlow, setTicketFlow] = useState<"in" | "out">("out");
  const [rows, setRows] = useState<Movement[]>([]);
  const [stockItems, setStockItems] = useState<StockItem[]>([]);
  const [allMovements, setAllMovements] = useState<Movement[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [allClientMovements, setAllClientMovements] = useState<ClientMovement[]>([]);

  const [selectedFlavor, setSelectedFlavor] = useState<string | null>(null);
  const [uiState, setUiState] = useState<"idle" | "armed" | "saved" | "error">("idle");

  const [ticketBarcode, setTicketBarcode] = useState<string | null>(null);
  const [ticketWeightKg, setTicketWeightKg] = useState<number | null>(null);
  const [ticketPricePerKg, setTicketPricePerKg] = useState<number | null>(null);
  const [ticketTotal, setTicketTotal] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>("Seleccioná un gusto para empezar.");
  const [pendingScan, setPendingScan] = useState<{
    raw: string;
    barcode: string;
    weightKg: number | null;
  } | null>(null);

  // Cliente seleccionado para ventas
  const [selectedOutflowClient, setSelectedOutflowClient] = useState<Client | null>(null);
  const [showClientAlert, setShowClientAlert] = useState(false);
  const [clientRefreshTrigger, setClientRefreshTrigger] = useState(0);

  // Ref para tener siempre el cliente actual en el keyboard handler
  const selectedOutflowClientRef = useRef<Client | null>(null);

  // Log cuando cambia el cliente seleccionado
  useEffect(() => {
    console.log('🟢 selectedOutflowClient cambió a:', selectedOutflowClient?.name, selectedOutflowClient?.id);
    selectedOutflowClientRef.current = selectedOutflowClient; // Actualizar ref
  }, [selectedOutflowClient]);

  const scanBufferRef = useRef<string>("");
  const lastKeyTsRef = useRef<number>(0);
  const scanLikelyRef = useRef<boolean>(false);
  const isProcessingRef = useRef<boolean>(false);
  const lastSuccessfulScanRef = useRef<number>(0); // Timestamp del último scan exitoso
  const MIN_SCAN_INTERVAL_MS = 2; // Mínimo 2ms entre scans exitosos

  const isMobile = useMemo(() => window.innerWidth < 900, []);

  // Generar código de barras EAN-13 basado en PLU y peso
  function generateBarcode(plu: string | null, weightKg: number | null): string | null {
    if (!plu || weightKg == null || weightKg <= 0) return null;
    
    // Formato: 2 + PLU(6) + PESO_GRAMOS(5) + dígito_verificador
    const pluPadded = plu.padStart(6, '0').slice(0, 6);
    const gramos = Math.round(weightKg * 1000);
    const pesoStr = String(gramos).padStart(5, '0').slice(0, 5);
    const first12 = '2' + pluPadded + pesoStr;
    
    // Calcular dígito verificador EAN-13
    let sumOdd = 0;
    let sumEven = 0;
    for (let i = 0; i < 12; i++) {
      const n = Number(first12[i]);
      if (i % 2 === 0) sumOdd += n;
      else sumEven += n;
    }
    const total = sumOdd + sumEven * 3;
    const checkDigit = (10 - (total % 10)) % 10;
    
    return first12 + checkDigit;
  }

  // Actualizar código de barras cuando cambia el gusto o el peso
  useEffect(() => {
    if (selectedFlavor && ticketWeightKg != null) {
      const flavor = flavors.find(f => f.name === selectedFlavor);
      if (flavor?.plu) {
        const barcode = generateBarcode(flavor.plu, ticketWeightKg);
        setTicketBarcode(barcode);
      }
    } else {
      setTicketBarcode(null);
    }
  }, [selectedFlavor, ticketWeightKg, flavors]);

  // Calcular totales generales de stock
  const stockTotals = useMemo(() => {
    const totalKg = stockItems.reduce((sum, item) => sum + item.totalKg, 0);
    // Contar baldes totales: sum de (entrada - salida) para cada sabor
    const totalBaldes = stockItems.reduce((sum, item) => sum + (item.countIn - item.countOut), 0);
    
    // Precio total: suma de (stock disponible * precio promedio de entrada) para cada sabor con stock positivo
    const totalPriceIn = stockItems.reduce((sum, item) => {
      if (item.totalKg > 0 && item.averagePricePerKgIn != null) {
        return sum + (item.totalKg * item.averagePricePerKgIn);
      }
      return sum;
    }, 0);
    
    // Precio total de salida: suma de (stock vendido * precio promedio de salida)
    const totalPriceOut = stockItems.reduce((sum, item) => {
      if (item.totalOut > 0 && item.averagePricePerKgOut != null) {
        return sum + (item.totalOut * item.averagePricePerKgOut);
      }
      return sum;
    }, 0);
    
    return {
      totalBaldes,
      totalKg,
      totalPriceIn: Math.round(totalPriceIn),
      totalPriceOut: Math.round(totalPriceOut)
    };
  }, [stockItems]);

  const [inflowRows, setInflowRows] = useState<Movement[]>([]);

  // Limpieza de movimientos huérfanos al iniciar la app
  useEffect(() => {
    async function cleanOrphanMovements() {
      try {
        // Elimina movimientos de salida sin cliente (huérfanos)
        if (typeof window !== 'undefined') {
          const { cleanOrphanClientOutflows, cleanOrphanGeneralOutflows } = await import("./lib/db");
          await cleanOrphanClientOutflows?.();
          await cleanOrphanGeneralOutflows?.();
        }
      } catch (e) {
        console.error("Error limpiando movimientos huérfanos", e);
      }
    }
    cleanOrphanMovements();
  }, []);

  async function refresh() {
    if (flow === "stock") {
      const stock = await getStock();
      setStockItems(stock);
    } else if (flow === "monthly") {
      // Cargar todos los movimientos para el control mensual
      const allIn = await listMovements("in", 10000);
      const allOut = await listMovements("out", 10000);
      setAllMovements([...allIn, ...allOut]);
      // Cargar datos de clientes
      const clientsList = await listClients();
      setClients(clientsList);
      const clientMovs = await listAllClientMovements();
      setAllClientMovements(clientMovs);
    } else if (flow === "out") {
      // Cargar movimientos de clientes para la vista de salidas
      const clientMovs = await listAllClientMovements();
      setAllClientMovements(clientMovs);
      const r = await listMovements(flow, 250);
      setRows(r);
      // Cargar también movimientos de entrada para calcular "Gustos sin salida"
      const inflowData = await listMovements("in", 10000);
      setInflowRows(inflowData);
    } else {
      const r = await listMovements(flow, 250);
      setRows(r);
    }
    const f = await listFlavors();
    setFlavors(f);
  }

  useEffect(() => {
    (async () => {
      await seedFlavorsIfEmpty();
      await refresh();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    refresh();
    // Forzar ticketFlow a coincidir con flow cuando cambia el tab
    if (flow === "in" || flow === "out") {
      setTicketFlow(flow);
    }
    // Limpiar cliente seleccionado si no estamos en salida
    if (flow !== "out") {
      setSelectedOutflowClient(null);
      setShowClientAlert(false);
    }
    // Limpiar pendingScan al cambiar de tab para evitar inconsistencias
    setPendingScan(null);
    setSelectedFlavor(null);
    setUiState("idle");
    setMessage("Seleccioná un gusto para empezar.");
    // Resetear timestamps de scan
    lastSuccessfulScanRef.current = 0;
    // Mostrar aviso si había un scan en proceso
    if (isProcessingRef.current) {
      toast("⚠️ Scan interrumpido", { description: "Cambiaste de pestaña mientras se procesaba un escaneo." });
      isProcessingRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flow]);

  // Ocultar alert cuando se selecciona un cliente
  useEffect(() => {
    if (selectedOutflowClient) {
      setShowClientAlert(false);
    } 
  }, [selectedOutflowClient]);

  function selectFlavor(name: string) {
    // Validar que hay cliente seleccionado si es salida
    if (flow === "out" && !selectedOutflowClient) {
      setShowClientAlert(true);
      toast("Cliente requerido", { description: "Seleccioná o creá un cliente antes de registrar una salida." });
      return;
    }
    
    setShowClientAlert(false);
    setSelectedFlavor(name);
    const found = flavors.find(f => f.name === name);
    setTicketPricePerKg(found?.pricePerKg ?? null);
    // Limpiar peso y barcode al seleccionar nuevo gusto
    setTicketWeightKg(null);
    setTicketBarcode(null);
    setUiState("armed");
    setMessage("Esperando escaneo del ticket o ingreso manual…");
  }

  async function setPriceAndPersist(v: number | null) {
    setTicketPricePerKg(v);
    if (!selectedFlavor) return;
    setFlavors(prev => prev.map(f => f.name === selectedFlavor ? { ...f, pricePerKg: v } : f));
    await setFlavorPricePerKg(selectedFlavor, v);
  }

  async function addManually() {
    if (!selectedFlavor) {
      toast("Error", { description: "Seleccioná un gusto primero." });
      return;
    }
    // Permitir peso y precio null para baldes viejos
    const barcode = ticketBarcode || `MANUAL-${Date.now()}`;
    const total = (ticketWeightKg != null && ticketPricePerKg != null) ? Math.round(ticketWeightKg * ticketPricePerKg) : null;

    let saved: Movement | ClientMovement;

    // Si es carga manual, siempre es balde viejo
    const esBaldeViejo = true;

    if (flow === "out" && selectedOutflowClient) {
      // Verificar si el balde existe en ENTRADA
      const { data: existingInflow, error: checkError } = await supabase
        .from('movements')
        .select('id')
        .eq('flow', 'in')
        .eq('barcode', barcode)
        .eq('flavor_name', selectedFlavor)
        .eq('status', 'ok')
        .maybeSingle();

      if (checkError) {
        console.error('Error al verificar balde en entrada:', checkError);
        toast("Error", { description: "No se pudo verificar el balde en entrada" });
        return;
      }

      // Si NO existe en entrada, RECHAZAR
      if (!existingInflow) {
        toast("❌ Balde no existe en stock", {
          description: `${selectedFlavor} debe registrarse primero en ENTRADA`
        });
        return;
      }

      // Guardar en salida del cliente como balde viejo
      const flavor = flavors.find(f => f.name === selectedFlavor);
      const clientSaved = await insertClientMovement(selectedOutflowClient.id, {
        flow: ticketFlow,
        flavorName: selectedFlavor,
        plu: flavor?.plu ?? null,
        barcode,
        raw: barcode,
        weightKg: ticketWeightKg,
        pricePerKg: ticketPricePerKg,
        total,
        status: "ok",
        esBaldeViejo
      });
      setAllClientMovements(prev => [clientSaved, ...prev]);
      setClientRefreshTrigger(prev => prev + 1);
      saved = clientSaved;
    } else {
      const flavor = flavors.find(f => f.name === selectedFlavor);
      saved = await insertMovement({
        flow: ticketFlow,
        flavorName: selectedFlavor,
        plu: flavor?.plu ?? null,
        barcode,
        raw: barcode,
        weightKg: ticketWeightKg,
        pricePerKg: ticketPricePerKg,
        total,
        status: "ok",
        esBaldeViejo
      });
    }

    setUiState("saved");
    setMessage(`✓ ${ticketFlow === "in" ? "Entrada" : "Salida"} guardada: ${saved.weightKg?.toFixed(3)} kg de ${selectedFlavor}`);
    setTicketBarcode(barcode);
    await refresh();
    toast("Guardado", { description: `${ticketFlow === "in" ? "Entrada" : "Salida"} de ${selectedFlavor} registrada.` });

    setTimeout(() => {
      setSelectedFlavor(null);
      setTicketPricePerKg(null);
      setTicketWeightKg(null);
      setTicketBarcode(null);
      setUiState("idle");
      setMessage("Seleccioná un gusto para empezar.");
    }, 1500);
  }

  function resetTicketView() {
    setTicketBarcode(null);
    setTicketWeightKg(null);
    setTicketTotal(null);
  }

  function cancelOp() {
    scanBufferRef.current = "";
    setSelectedFlavor(null);
    setTicketPricePerKg(null);
    setUiState("idle");
    resetTicketView();
    setPendingScan(null);
    setMessage("Seleccioná un gusto para empezar.");
    toast("Cancelado", { description: "Operación cancelada." });
  }

  async function confirmTicket() {
    if (!pendingScan) {
      toast("Nada para confirmar", { description: "Escaneá un ticket primero." });
      return;
    }
    if (!selectedFlavor) {
      toast("Falta gusto", { description: "Seleccioná un gusto para confirmar." });
      return;
    }
    // Verificar cliente en salida
    if (flow === "out" && !selectedOutflowClient) {
      toast("Falta cliente", { description: "Seleccioná un cliente antes de confirmar." });
      setShowClientAlert(true);
      return;
    }

    // Validar stock disponible para salida
    if (flow === "out") {
      // Verificar stock disponible para el gusto
      const { getStockForFlavor } = await import("./lib/db");
      const stock = await getStockForFlavor(selectedFlavor);
      if (!stock || stock.available <= 0) {
        toast("Sin stock disponible", { description: `No hay stock disponible para ${selectedFlavor}` });
        return;
      }
    }
    // Validar que haya precio
    if (ticketPricePerKg == null || ticketPricePerKg <= 0) {
      toast("Falta precio", { description: "Ingresá un precio válido antes de confirmar." });
      return;
    }

    const total =
      pendingScan.weightKg != null && ticketPricePerKg != null
        ? Math.round(pendingScan.weightKg * ticketPricePerKg)
        : null;

    let saved: Movement | ClientMovement;

    // Si hay cliente seleccionado en salida, guardar en client_movements
    if (flow === "out" && selectedOutflowClient) {
      // Verificar si el balde existe en ENTRADA
      const { data: existingInflow, error: checkError } = await supabase
        .from('movements')
        .select('id')
        .eq('flow', 'in')
        .eq('barcode', pendingScan.barcode)
        .eq('flavor_name', selectedFlavor)
        .eq('status', 'ok')
        .maybeSingle();

      if (checkError) {
        console.error('Error al verificar balde en entrada:', checkError);
        toast("Error", { description: "No se pudo verificar el balde en entrada" });
        return;
      }

      // Si NO existe en entrada, buscar si existe como balde viejo (manual)
      let esBaldeViejo = false;
      if (!existingInflow) {
        // Buscar en movimientos de entrada manuales (esBaldeViejo)
        const { data: manualInflow } = await supabase
          .from('movements')
          .select('id, esBaldeViejo')
          .eq('barcode', pendingScan.barcode)
          .eq('flavor_name', selectedFlavor)
          .eq('flow', 'in');

        if (manualInflow && manualInflow.length > 0 && manualInflow[0].esBaldeViejo) {
          esBaldeViejo = true;
        } else {
          toast("Este balde no está ingresado ni manualmente, ni por escáner. Es un balde sin entrada.");
          setPendingScan(null);
          setUiState("armed");
          setMessage("Balde rechazado. Esperando siguiente escaneo...");
          return;
        }
      }

      const flavor = flavors.find(f => f.name === selectedFlavor);
      const clientSaved = await insertClientMovement(selectedOutflowClient.id, {
        flow: ticketFlow,
        flavorName: selectedFlavor,
        plu: flavor?.plu ?? null,
        barcode: pendingScan.barcode,
        raw: pendingScan.raw,
        weightKg: pendingScan.weightKg,
        pricePerKg: ticketPricePerKg,
        total,
        status: "ok",
        esBaldeViejo
      });
      setAllClientMovements(prev => [clientSaved, ...prev]);
      setClientRefreshTrigger(prev => prev + 1);
      saved = clientSaved;
    } else {
      const flavor = flavors.find(f => f.name === selectedFlavor);
      saved = await insertMovement({
        flow: ticketFlow,
        flavorName: selectedFlavor,
        plu: flavor?.plu ?? null,
        barcode: pendingScan.barcode,
        raw: pendingScan.raw,
        weightKg: pendingScan.weightKg,
        pricePerKg: ticketPricePerKg,
        total,
        status: "ok"
      });
    }

    setTicketBarcode(saved.barcode);
    setTicketWeightKg(saved.weightKg);
    setTicketTotal(saved.total);

    setPendingScan(null);
    setUiState("saved");
    setMessage("Guardado. Podés escanear el próximo ticket.");
    toast("OK", { description: `Confirmado: ${saved.flavorName}` });

    setUiState("armed");
    await refresh();
  }

  // Captura scanner HID (teclado)
  useEffect(() => {
    function detectAndBlurForScanner(e: KeyboardEvent) {
      const now = performance.now();
      const delta = now - (lastKeyTsRef.current || 0);
      lastKeyTsRef.current = now;

      if (e.key.length === 1 && delta > 0 && delta < 35) {
        scanLikelyRef.current = true;
      }

      const el = document.activeElement as HTMLElement | null;
      const tag = (el?.tagName || "").toLowerCase();
      if (scanLikelyRef.current && (tag === "input" || tag === "textarea")) {
        (el as HTMLInputElement).blur();
      }

      if (delta > 120) scanLikelyRef.current = false;
    }

    const onKeyDown = async (e: KeyboardEvent) => {
      detectAndBlurForScanner(e);

      // Evitar doble procesamiento (flag de procesamiento + intervalo mínimo)
      if (isProcessingRef.current) return;
      
      const now = Date.now();
      if (now - lastSuccessfulScanRef.current < MIN_SCAN_INTERVAL_MS) {
        console.log('⚠️ Scan ignorado: demasiado rápido (< 2ms desde el último)');
        return;
      }

      const el = document.activeElement;
      const tag = (el?.tagName || "").toLowerCase();
      const isTypingInInput = tag === "input" || tag === "textarea";

      if (isTypingInInput && !scanLikelyRef.current) return;

      if (e.key === "Escape") {
        cancelOp();
        return;
      }

      if (e.key === "Enter") {
        const raw = scanBufferRef.current.trim();
        scanBufferRef.current = "";
        if (!raw) return;

        // Marcar como procesando para evitar doble escaneo
        isProcessingRef.current = true;

        try {
          // Detectar si es un PLU directo (5 dígitos o menos, sin otros caracteres)
          const digitsOnly = raw.replace(/\D+/g, "");
          if (digitsOnly.length > 0 && digitsOnly.length <= 5 && raw.length <= 8) {
            // Es un PLU directo, auto-seleccionar gusto
            const targetPluNum = Number(digitsOnly);
            const match = flavors.find(f => f.plu != null && Number(f.plu) === targetPluNum);
            if (match) {
              setSelectedFlavor(match.name);
              setTicketPricePerKg(match.pricePerKg ?? null);
              setUiState("armed");
              setMessage(`Gusto seleccionado: ${match.name}. Escaneá el ticket.`);
              toast("PLU leído", { description: `${match.name} seleccionado` });
            } else {
              toast("PLU no encontrado", { description: `No hay gusto con PLU ${digitsOnly}` });
            }
            return; // return dentro de try, el finally se ejecutará igual
          }

          // Es un barcode completo, parsear normalmente
          const parsed = parseScan(raw);
          console.log("Parsed scan:", parsed);

          let autoFlavorName: string | null = null;
          if (parsed.plu) {
            console.log("PLU detectado:", parsed.plu);
            // Comparar PLU como strings para preservar ceros a la izquierda
            const match = flavors.find(f => f.plu != null && f.plu === parsed.plu);
            console.log("Match encontrado:", match);
            if (match) {
              autoFlavorName = match.name;
              setSelectedFlavor(match.name);
              setTicketPricePerKg(match.pricePerKg ?? null);
            } else {
              // PLU detectado pero NO existe en la BD → ERROR y no guardar
              console.log("No se encontró gusto con PLU:", parsed.plu);
              setUiState("error");
              setMessage(`❌ Gusto no encontrado (PLU: ${parsed.plu}). Escaneá otro ticket.`);
              toast("Gusto no encontrado", { 
                description: `No existe ningún gusto con PLU ${parsed.plu}. Escaneá otro ticket.` 
              });
              // Limpiar cualquier dato previo
              setTicketBarcode(null);
              setTicketWeightKg(null);
              setTicketTotal(null);
              setPendingScan(null);
              return;
            }
          } else {
            // No se detectó PLU en el código → ERROR
            console.log("No se detectó PLU en el código de barras");
            setUiState("error");
            setMessage("❌ Código de barras sin PLU válido. Escaneá otro ticket.");
            toast("Código inválido", { 
              description: "El código escaneado no contiene un PLU válido." 
            });
            setTicketBarcode(null);
            setTicketWeightKg(null);
            setTicketTotal(null);
            setPendingScan(null);
            return;
          }

          const effectiveFlavor = autoFlavorName;
          if (!effectiveFlavor) {
            // Este caso ya no debería ocurrir, pero por seguridad
            setUiState("error");
            setMessage("❌ Error al detectar gusto. Escaneá otro ticket.");
            toast("Error", { description: "No se pudo detectar el gusto." });
            return;
          }
          
          if (flow === "out" && !selectedOutflowClientRef.current) {
            // Verificar que hay cliente seleccionado en salida usando la ref
            console.log('❌ No hay cliente en ref:', selectedOutflowClientRef.current);
            setUiState("error");
            setMessage("Seleccioná un cliente antes de escanear en Salida.");
            toast("Falta cliente", { description: "Debés seleccionar un cliente antes de escanear en Salida." });
            setShowClientAlert(true);
            // Limpiar el buffer
            scanBufferRef.current = "";
            return;
          } else {
            // Auto-confirmar ticket con sabor detectado
            const currentPricePerKg = flavors.find(f => f.name === effectiveFlavor)?.pricePerKg ?? ticketPricePerKg;
            const total = parsed.weightKg != null && currentPricePerKg != null
              ? Math.round(parsed.weightKg * currentPricePerKg)
              : null;

            let saved: Movement | ClientMovement;

            // Si hay cliente seleccionado en salida, guardar en client_movements
            if (flow === "out" && selectedOutflowClientRef.current) {
              // Verificar si el balde existe en ENTRADA con barcode exacto
              console.log('=== VERIFICACIÓN DE BALDE EN ENTRADA ===');
              console.log('Buscando barcode:', parsed.barcode);
              console.log('Flavor esperado:', effectiveFlavor);
              console.log('Peso esperado:', parsed.weightKg);
              console.log('Precio esperado:', currentPricePerKg);

              const { data: inflowData, error: checkError } = await supabase
                .from('movements')
                .select('id, barcode, flavor_name, weight_kg, price_per_kg')
                .eq('flow', 'in')
                .eq('barcode', parsed.barcode)
                .eq('status', 'ok');

              if (checkError) {
                console.error('Error de Supabase:', JSON.stringify(checkError, null, 2));
                console.error('Error message:', checkError.message);
                console.error('Error code:', checkError.code);
                toast("Error", { description: `Error DB: ${checkError.message}` });
                return;
              }

              console.log('Registros encontrados:', inflowData);

              // Si NO existe barcode en entrada, RECHAZAR
              if (!inflowData || inflowData.length === 0) {
                console.log('❌ Barcode no encontrado en entrada');
                toast("❌ Balde no existe en stock", {
                  description: `Barcode ${parsed.barcode} debe registrarse primero en ENTRADA`
                });
                setMessage("Balde rechazado. Escaneá el próximo ticket.");
                setUiState("armed");
                return;
              }

              const existingInflow = inflowData[0];
              
              if (!existingInflow) {
                console.log('❌ No hay datos del registro de entrada');
                toast("❌ Error al leer entrada", {
                  description: "No se pudieron obtener los datos del balde en entrada"
                });
                setMessage("Error al verificar. Escaneá otro ticket.");
                setUiState("armed");
                return;
              }
              
              console.log('Entrada encontrada:', existingInflow);

              // Verificar que los datos coincidan exactamente
              const flavorMatch = existingInflow.flavor_name === effectiveFlavor;
              const weightMatch = Math.abs((existingInflow.weight_kg || 0) - (parsed.weightKg || 0)) < 0.001;
              const priceMatch = Math.abs((existingInflow.price_per_kg || 0) - (currentPricePerKg || 0)) < 0.01;

              console.log('Verificación de coincidencia:', {
                barcode: parsed.barcode,
                flavorMatch,
                weightMatch,
                priceMatch,
                entrada: {
                  flavor: existingInflow.flavor_name,
                  weight: existingInflow.weight_kg,
                  price: existingInflow.price_per_kg
                },
                salida: {
                  flavor: effectiveFlavor,
                  weight: parsed.weightKg,
                  price: currentPricePerKg
                }
              });

              if (!flavorMatch) {
                toast("❌ Gusto no coincide", {
                  description: `Entrada: ${existingInflow.flavor_name}, Escaneado: ${effectiveFlavor}`
                });
                setMessage("Gusto no coincide con entrada. Escaneá otro ticket.");
                setUiState("armed");
                return;
              }

              if (!weightMatch) {
                toast("❌ Peso no coincide", {
                  description: `Entrada: ${existingInflow.weight_kg?.toFixed(3)} kg, Escaneado: ${parsed.weightKg?.toFixed(3)} kg`
                });
                setMessage("Peso no coincide con entrada. Escaneá otro ticket.");
                setUiState("armed");
                return;
              }

              // Contar cuántos baldes hay en entrada con este barcode
              const entryCount = inflowData.length;
              
              // Contar cuántos ya se dieron de salida con este barcode
              console.log('Contando salidas con barcode:', parsed.barcode);
              const { data: outflowData, error: usedError } = await supabase
                .from('client_movements')
                .select('id, barcode, created_at')
                .eq('barcode', parsed.barcode)
                .eq('flow', 'out');

              if (usedError) {
                console.error('Error verificando uso previo:', usedError);
              }

              const outflowCount = outflowData?.length || 0;
              const availableStock = entryCount - outflowCount;

              console.log('Stock disponible:', {
                entradas: entryCount,
                salidas: outflowCount,
                disponibles: availableStock
              });

              if (availableStock <= 0) {
                console.log('❌ No hay stock disponible');
                toast("❌ Sin stock disponible", {
                  description: `Hay ${entryCount} en entrada y ${outflowCount} ya dados de salida`
                });
                setMessage("Sin stock. Escaneá otro balde.");
                setUiState("armed");
                return;
              }

              console.log(`✅ Balde disponible para salida (${availableStock} disponibles)`);

              // Guardar en salida del cliente
              const flavor = flavors.find(f => f.name === effectiveFlavor);
              const clientSaved = await insertClientMovement(selectedOutflowClientRef.current.id, {
                flow: ticketFlow,
                flavorName: effectiveFlavor,
                plu: flavor?.plu ?? null,
                barcode: parsed.barcode,
                raw: parsed.raw,
                weightKg: parsed.weightKg,
                pricePerKg: currentPricePerKg,
                total,
                status: "ok"
              });
              // Usar función para evitar problemas de closure
              setAllClientMovements(prev => [clientSaved, ...prev]);
              setClientRefreshTrigger(prev => prev + 1);
              saved = clientSaved;
            } else if (flow === "in") {
              // ENTRADA: Guardar directamente en movements
              const flavor = flavors.find(f => f.name === effectiveFlavor);
              saved = await insertMovement({
                flow: "in",
                flavorName: effectiveFlavor,
                plu: flavor?.plu ?? null,
                barcode: parsed.barcode,
                raw: parsed.raw,
                weightKg: parsed.weightKg,
                pricePerKg: currentPricePerKg,
                total,
                status: "ok"
              });
            } else {
              // STOCK o MONTHLY: No debería escanear aquí
              toast("⚠️ No se puede escanear en esta vista", {
                description: "Cambiá a ENTRADA o SALIDA para escanear."
              });
              setMessage("❌ Cambiá a ENTRADA o SALIDA");
              setUiState("error");
              return;
            }

            setTicketBarcode(saved.barcode);
            setTicketWeightKg(saved.weightKg);
            setTicketTotal(saved.total);
            setPendingScan(null);
            setUiState("saved");
            setMessage("Guardado automáticamente. Escaneá el próximo ticket.");
            toast("OK", { description: `${saved.flavorName} - ${saved.weightKg?.toFixed(3)} kg` });
            
            // Marcar timestamp del scan exitoso para prevenir doble scan
            lastSuccessfulScanRef.current = Date.now();
            
            await refresh();
          }
        } finally {
          isProcessingRef.current = false;
        }
        return;
      }

      if (e.key.length === 1) {
        scanBufferRef.current += e.key;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedFlavor, flow, ticketPricePerKg, flavors, selectedOutflowClient, allClientMovements, ticketFlow]);

  async function onVoid(id: string, fromClientMovements: boolean = false) {
    if (fromClientMovements) {
      await voidClientMovement(id);
    } else {
      await voidMovement(id);
    }
    await refresh();
    toast("Anulado", { description: "Registro marcado como void." });
  }

  async function onDeleteStock(flavorName: string) {
    const count = await deleteFlavorMovements(flavorName);
    await refresh();
    toast("Stock reseteado", { description: `${flavorName} vuelto a 0 (${count} movimientos eliminados).` });
  }

  async function onUpdatePrice(id: string, newPricePerKg: number) {
    await updateMovementPrice(id, newPricePerKg);
    await refresh();
  }

  return (
    <div className="min-h-screen p-4">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <div className="text-lg font-bold">Helado Scan</div>
          <div className="text-sm font-medium text-muted-foreground">Elegí gusto → escaneá → se guarda</div>
        </div>
        <div className="flex gap-2 items-center">
          <ThemeToggle />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[400px_1fr] gap-4 items-start">
        {/* Izquierda: Ticket arriba + Gustos abajo (ambos cuadrados) */}
        <div className="flex flex-col gap-4">
          {/* Ticket - Forma cuadrada */}
          <div className="min-h-0">
            <TicketCard
              state={uiState}
              flavorName={selectedFlavor}
              barcode={ticketBarcode}
              weightKg={ticketWeightKg}
              pricePerKg={ticketPricePerKg}
              total={ticketTotal}
              message={message}
              flow={ticketFlow}
              onPriceChange={(v) => void setPriceAndPersist(v)}
              onFlowChange={setTicketFlow}
              onWeightChange={setTicketWeightKg}
              onTotalChange={setTicketTotal}
              onManualAdd={addManually}
            />
            {pendingScan && (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Button variant="danger" size="lg" onClick={cancelOp}>
                  Cancelar (Esc)
                </Button>

                <Button variant="success" size="lg" onClick={confirmTicket} disabled={!selectedFlavor}>
                  Confirmar Ticket
                </Button>

                <div className="ml-auto text-sm font-medium text-muted-foreground">
                  Ticket listo para confirmar
                </div>
              </div>
            )}
          </div>

          {/* Gustos - Mismo tamaño que el ticket */}
          <div className="rounded-xl border border-border bg-card p-3 overflow-hidden">
            <div className="font-medium mb-2">Gustos</div>

            {/* Alerta si es salida y no hay cliente */}
            {flow === "out" && !selectedOutflowClient && showClientAlert && (
              <Alert variant="destructive" className="mb-3">
                <AlertTitle>⚠️ Cliente requerido</AlertTitle>
                <AlertDescription>
                  Debés seleccionar o crear un cliente antes de registrar una salida.
                </AlertDescription>
              </Alert>
            )}

            {/* scroll SOLO dentro del sidebar */}
            <div className="max-h-[500px] overflow-auto pr-1">
              <FlavorPicker flavors={flavors} selected={selectedFlavor} onSelect={selectFlavor} />
            </div>
          </div>

          {isMobile ? (
            <div className="text-xs text-muted-foreground">
              Mobile: los gustos quedan abajo por el layout. Si querés una barra fija tipo "dock", la hacemos.
            </div>
          ) : null}
        </div>

        {/* Derecha: Tablas (rectángulo vertical ancho) */}
        <div className="min-h-0 flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <Tabs value={flow} onValueChange={(v) => setFlow(v as "in" | "out" | "stock" | "monthly")}>
                <TabsList>
                  <TabsTrigger value="in">Entrada</TabsTrigger>
                  <TabsTrigger value="out">Salida</TabsTrigger>
                  <TabsTrigger value="stock">Stock</TabsTrigger>
                  <TabsTrigger value="monthly">Control Mensual</TabsTrigger>
                </TabsList>
              </Tabs>

              <div className="ml-auto flex items-center gap-2">
                <div className="hidden lg:block text-xs text-muted-foreground">
                  Atajos: Esc cancelar · / buscar gusto
                </div>
              </div>
            </div>

            <div className="mt-3">
              {flow === "stock" ? (
                <>
                  {/* Tabla de resumen general */}
                  <div className="mb-3 rounded-lg border border-border overflow-hidden bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-950 dark:to-purple-950">
                    <div className="p-2">
                      <h3 className="font-bold text-sm mb-2 text-foreground">📊 Stock General</h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
                        <div className="bg-card rounded-lg border border-border p-2">
                          <div className="text-xs font-medium text-muted-foreground">Total Baldes Disponibles</div>
                          <div className="text-base font-bold text-foreground">{stockTotals.totalBaldes}</div>
                        </div>
                        <div className="bg-card rounded-lg border border-border p-2">
                          <div className="text-xs font-medium text-muted-foreground">Peso Total Disponible</div>
                          <div className="text-base font-bold text-foreground">{stockTotals.totalKg.toFixed(1)} kg</div>
                        </div>
                        <div className="bg-card rounded-lg border border-border p-2">
                          <div className="text-xs font-medium text-muted-foreground">Valor Total Stock (Entrada)</div>
                          <div className="text-base font-bold text-green-600">${stockTotals.totalPriceIn.toLocaleString()}</div>
                        </div>
                        <div className="bg-card rounded-lg border border-border p-2">
                          <div className="text-xs font-medium text-muted-foreground">Valor Total Salidas</div>
                          <div className="text-base font-bold text-red-600">${stockTotals.totalPriceOut.toLocaleString()}</div>
                        </div>
                      </div>
                    </div>
                  </div>
                  
                  {/* Tabla detallada por sabor */}
                  <StockTable items={stockItems} onDelete={onDeleteStock} />
                </>
              ) : flow === "monthly" ? (
                <MonthlyControl movements={allMovements} clients={clients} clientMovements={allClientMovements} />
              ) : flow === "out" ? (
                <OutflowWithClients 
                  key={selectedOutflowClient?.id || 'no-client'} 
                  rows={rows} 
                  onVoid={onVoid} 
                  selectedClient={selectedOutflowClient} 
                  onClientSelect={(client) => {
                    console.log('🟡 App.tsx recibió onClientSelect:', client?.name, client?.id);
                    setSelectedOutflowClient(client);
                  }} 
                  allClientMovements={allClientMovements} 
                  refreshTrigger={clientRefreshTrigger}
                  allFlavors={flavors}
                  inflowRows={inflowRows}
                />
              ) : (
                <MovementsTable rows={rows} onVoid={onVoid} allFlavors={flavors} onUpdatePrice={onUpdatePrice} />
              )}
            </div>
          </div>

          {isMobile ? (
            <div className="text-xs text-muted-foreground">
              Mobile: los gustos quedan abajo por el layout. Si querés una barra fija tipo “dock”, la hacemos.
            </div>
          ) : null}
        </div>


      {/* Footer con versión */}
      <footer className="fixed bottom-0 left-0 right-0 bg-card border-t border-border py-2 px-4">
        <div className="text-center text-xs text-muted-foreground">
          Helado Scan v1.0.10
        </div>
      </footer>
    </div>
  );
}
