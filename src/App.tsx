import { useEffect, useMemo, useRef, useState } from "react";
import TicketCard from "./components/TicketCard";
import FlavorPicker from "./components/FlavorPicker";
import MovementsTable from "./components/MovementsTable";
import StockTable from "./components/StockTable";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./components/ui/tabs";
import { toast } from "./components/ui/sonner";
import { Button } from "./components/ui/button";
import ThemeToggle from "./components/ThemeToggle";

import type { Flavor, Movement, Flow, StockItem } from "./lib/types";
import { deleteFlavorMovements, exportPdfData, getStock, insertMovement, listFlavors, listMovements, seedFlavorsIfEmpty, setFlavorPricePerKg, voidMovement } from "./lib/idb";
import { parseScan } from "./lib/scan";
import jsPDF from "jspdf";

export default function App() {
  const [flavors, setFlavors] = useState<Flavor[]>([]);
  const [flow, setFlow] = useState<"in" | "out" | "stock">("out");
  const [ticketFlow, setTicketFlow] = useState<"in" | "out">("out");
  const [rows, setRows] = useState<Movement[]>([]);
  const [stockItems, setStockItems] = useState<StockItem[]>([]);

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

  const scanBufferRef = useRef<string>("");
  const lastKeyTsRef = useRef<number>(0);
  const scanLikelyRef = useRef<boolean>(false);

  const isMobile = useMemo(() => window.innerWidth < 900, []);

  async function refresh() {
    if (flow === "stock") {
      const stock = await getStock();
      setStockItems(stock);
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
    // Actualizar ticketFlow cuando cambia el flow principal (excepto stock)
    if (flow !== "stock") setTicketFlow(flow);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flow]);

  function selectFlavor(name: string) {
    setSelectedFlavor(name);
    const found = flavors.find(f => f.name === name);
    setTicketPricePerKg(found?.pricePerKg ?? null);
    setUiState("armed");
    setMessage("Esperando escaneo del ticket…");
  }

  async function setPriceAndPersist(v: number | null) {
    setTicketPricePerKg(v);
    if (!selectedFlavor) return;
    setFlavors(prev => prev.map(f => f.name === selectedFlavor ? { ...f, pricePerKg: v } : f));
    await setFlavorPricePerKg(selectedFlavor, v);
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

    const total =
      pendingScan.weightKg != null && ticketPricePerKg != null
        ? Math.round(pendingScan.weightKg * ticketPricePerKg)
        : null;

    const saved = await insertMovement({
      flow: ticketFlow,
      flavorName: selectedFlavor,
      barcode: pendingScan.barcode,
      raw: pendingScan.raw,
      weightKg: pendingScan.weightKg,
      pricePerKg: ticketPricePerKg,
      total,
      status: "ok"
    });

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
          return;
        }

        // Es un barcode completo, parsear normalmente
        const parsed = parseScan(raw);
        console.log("Parsed scan:", parsed);

        let autoFlavorName: string | null = null;
        if (parsed.plu) {
          console.log("PLU detectado:", parsed.plu);
          const targetNum = Number(parsed.plu);
          console.log("PLU como número:", targetNum);
          // PLU 1 = genérico (no auto-selecciona). PLU 0 y 2-62 = auto-seleccionan
          if ((targetNum === 0 || (targetNum >= 2 && targetNum <= 62))) {
            const match = flavors.find(f => f.plu != null && Number(f.plu) === targetNum);
            console.log("Match encontrado:", match);
            if (match) {
              autoFlavorName = match.name;
              setSelectedFlavor(match.name);
              setTicketPricePerKg(match.pricePerKg ?? null);
            }
          } else {
            console.log("PLU fuera de rango o es genérico (1)");
          }
        } else {
          console.log("No se detectó PLU en el código de barras");
        }

        // Preview only - leave pending for confirm
        setTicketBarcode(parsed.barcode);
        setTicketWeightKg(parsed.weightKg);

        const totalPreview =
          parsed.weightKg != null && ticketPricePerKg != null
            ? Math.round(parsed.weightKg * ticketPricePerKg)
            : null;

        setTicketTotal(totalPreview);
        setPendingScan({ raw: parsed.raw, barcode: parsed.barcode, weightKg: parsed.weightKg });

        const effectiveFlavor = autoFlavorName ?? selectedFlavor;
        if (!effectiveFlavor) {
          setUiState("error");
          setMessage("Ticket leído. Seleccioná un gusto y tocá Confirmar.");
          toast("Falta gusto", { description: "Elegí un gusto para confirmar el ticket." });
        } else {
          setUiState("armed");
          setMessage("Ticket leído. Tocá Confirmar para guardar.");
          toast("Ticket leído", { description: "Listo para confirmar." });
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
  }, [selectedFlavor, flow, ticketPricePerKg, flavors]);

  async function onVoid(id: string) {
    await voidMovement(id);
    await refresh();
    toast("Anulado", { description: "Registro marcado como void." });
  }

  async function onDeleteStock(flavorName: string) {
    const count = await deleteFlavorMovements(flavorName);
    await refresh();
    toast("Stock reseteado", { description: `${flavorName} vuelto a 0 (${count} movimientos eliminados).` });
  }

  async function onExport() {
    const rows = await exportPdfData();
    const doc = new jsPDF();
    
    doc.setFontSize(16);
    doc.text("Helado Scan - Movimientos", 14, 15);
    
    doc.setFontSize(10);
    doc.text(`Fecha: ${new Date().toLocaleDateString("es-AR")}`, 14, 22);
    
    let y = 30;
    const lineHeight = 6;
    const pageHeight = doc.internal.pageSize.height;
    
    // Header
    doc.setFontSize(9);
    doc.text("Fecha/Hora", 14, y);
    doc.text("Flujo", 50, y);
    doc.text("Gusto", 70, y);
    doc.text("Kg", 115, y);
    doc.text("$/kg", 130, y);
    doc.text("Total", 150, y);
    doc.text("Estado", 170, y);
    
    y += lineHeight;
    doc.setFontSize(8);
    
    for (const r of rows) {
      if (y > pageHeight - 20) {
        doc.addPage();
        y = 15;
      }
      
      const date = new Date(r.createdAt);
      const dateStr = date.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" });
      const timeStr = date.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
      
      doc.text(`${dateStr} ${timeStr}`, 14, y);
      doc.text(r.flow === "in" ? "Entrada" : "Salida", 50, y);
      doc.text(r.flavorName.substring(0, 20), 70, y);
      doc.text(r.weightKg != null ? r.weightKg.toFixed(3) : "—", 115, y);
      doc.text(r.pricePerKg != null ? `$${r.pricePerKg}` : "—", 130, y);
      doc.text(r.total != null ? `$${r.total}` : "—", 150, y);
      doc.text(r.status, 170, y);
      
      y += lineHeight;
    }
    
    doc.save(`helado-scan_${new Date().toISOString().slice(0, 10)}.pdf`);
  }

  return (
    <div className="min-h-screen p-4">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <div className="text-lg font-semibold">Helado Scan</div>
          <div className="text-xs text-muted-foreground">Elegí gusto → escaneá → se guarda</div>
        </div>
        <ThemeToggle />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-4 items-start">
        {/* Izq: Ticket + tabla */}
        <div className="min-h-0 flex flex-col gap-4">
          <div className="min-h-[320px]">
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
            />
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button variant="danger" size="lg" onClick={cancelOp}>
                ❌ Cancelar (Esc)
              </Button>

              <Button variant="success" size="lg" onClick={confirmTicket} disabled={!pendingScan || !selectedFlavor}>
                ✅ Confirmar Ticket
              </Button>

              <div className="ml-auto text-sm font-medium text-muted-foreground">
                {pendingScan ? "✓ Ticket listo para confirmar" : "Escaneá un ticket"}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-3 w-full">
            <div className="flex flex-wrap items-center gap-2">
              <Tabs value={flow} onValueChange={(v) => setFlow(v as "in" | "out" | "stock")}>
                <TabsList>
                  <TabsTrigger value="in">Entrada</TabsTrigger>
                  <TabsTrigger value="out">Salida</TabsTrigger>
                  <TabsTrigger value="stock">Stock</TabsTrigger>
                </TabsList>
              </Tabs>

              <div className="ml-auto flex items-center gap-2">
                <Button variant="warning" size="md" onClick={onExport}>
                  📄 Exportar PDF
                </Button>
                <div className="hidden lg:block text-xs text-muted-foreground">
                  Atajos: Esc cancelar · / buscar gusto
                </div>
              </div>
            </div>

            <div className="mt-3">
              {flow === "stock" ? (
                <StockTable items={stockItems} onDelete={onDeleteStock} />
              ) : (
                <MovementsTable rows={rows} onVoid={onVoid} />
              )}
            </div>
          </div>

          {isMobile ? (
            <div className="text-xs text-muted-foreground">
              Mobile: los gustos quedan abajo por el layout. Si querés una barra fija tipo “dock”, la hacemos.
            </div>
          ) : null}
        </div>

        {/* Der: Gustos (desktop derecha) */}
        <div className="lg:sticky lg:top-4">
          <div className="rounded-xl border border-border bg-card p-3 h-[calc(100vh-2rem)] overflow-hidden">
            <div className="font-medium mb-2">Gustos</div>

            {/* scroll SOLO dentro del sidebar */}
            <div className="h-[calc(100%-2.5rem)] overflow-auto pr-1">
              <FlavorPicker flavors={flavors} selected={selectedFlavor} onSelect={selectFlavor} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
