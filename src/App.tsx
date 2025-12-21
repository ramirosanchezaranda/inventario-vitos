import { useEffect, useMemo, useRef, useState } from "react";
import TicketCard from "./components/TicketCard";
import FlavorPicker from "./components/FlavorPicker";
import MovementsTable from "./components/MovementsTable";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./components/ui/tabs";
import { toast } from "./components/ui/sonner";
import { Button } from "./components/ui/button";
import ThemeToggle from "./components/ThemeToggle";

import type { Flavor, Movement, Flow } from "./lib/types";
import { exportCsv, insertMovement, listFlavors, listMovements, seedFlavorsIfEmpty, voidMovement } from "./lib/idb";
import { parseScan } from "./lib/scan";

export default function App() {
  const [flavors, setFlavors] = useState<Flavor[]>([]);
  const [flow, setFlow] = useState<Flow>("out");
  const [rows, setRows] = useState<Movement[]>([]);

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
    const [f, r] = await Promise.all([
      listFlavors(),
      listMovements(flow, 250)
    ]);
    setFlavors(f);
    setRows(r);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flow]);

  function selectFlavor(name: string) {
    setSelectedFlavor(name);
    setUiState("armed");
    setMessage("Esperando escaneo del ticket…");
  }

  function resetTicketView() {
    setTicketBarcode(null);
    setTicketWeightKg(null);
    setTicketTotal(null);
  }

  function cancelOp() {
    scanBufferRef.current = "";
    setSelectedFlavor(null);
    setUiState("idle");
    resetTicketView();
    setPendingScan(null);
    setMessage("Operación cancelada.");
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
      flow,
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

        const parsed = parseScan(raw);

        // Preview only - leave pending for confirm
        setTicketBarcode(parsed.barcode);
        setTicketWeightKg(parsed.weightKg);

        const totalPreview =
          parsed.weightKg != null && ticketPricePerKg != null
            ? Math.round(parsed.weightKg * ticketPricePerKg)
            : null;

        setTicketTotal(totalPreview);
        setPendingScan({ raw: parsed.raw, barcode: parsed.barcode, weightKg: parsed.weightKg });

        if (!selectedFlavor) {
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
  }, [selectedFlavor, flow, ticketPricePerKg]);

  async function onVoid(id: string) {
    await voidMovement(id);
    await refresh();
    toast("Anulado", { description: "Registro marcado como void." });
  }

  async function onExport() {
    const csv = await exportCsv();
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `helado-scan_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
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
              onPriceChange={(v) => setTicketPricePerKg(v)}
            />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button variant="secondary" onClick={cancelOp}>
                Esc (Cancelar)
              </Button>

              <Button onClick={confirmTicket} disabled={!pendingScan || !selectedFlavor}>
                Confirmar
              </Button>

              <div className="ml-auto text-xs text-muted-foreground">
                {pendingScan ? "Ticket listo para confirmar" : "Escaneá un ticket"}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-3 w-full">
            <div className="flex flex-wrap items-center gap-2">
              <Tabs value={flow} onValueChange={(v) => setFlow(v as Flow)}>
                <TabsList>
                  <TabsTrigger value="in">Entrada</TabsTrigger>
                  <TabsTrigger value="out">Salida</TabsTrigger>
                </TabsList>
              </Tabs>

              <div className="ml-auto flex items-center gap-2">
                <Button variant="secondary" size="sm" onClick={onExport}>
                  Exportar CSV
                </Button>
                <div className="hidden lg:block text-xs text-muted-foreground">
                  Atajos: Esc cancelar · / buscar gusto
                </div>
              </div>
            </div>

            <div className="mt-3">
              <MovementsTable rows={rows} onVoid={onVoid} />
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
