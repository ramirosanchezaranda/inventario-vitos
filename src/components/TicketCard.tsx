import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { useState } from "react";

type Props = {
  state: "idle" | "armed" | "saved" | "error";
  flavorName: string | null;
  barcode: string | null;
  weightKg: number | null;
  pricePerKg: number | null;
  total: number | null;
  message: string | null;
  flow: "in" | "out";
  onPriceChange: (v: number | null) => void;
  onFlowChange: (f: "in" | "out") => void;
  onWeightChange: (v: number | null) => void;
  onTotalChange: (v: number | null) => void;
  onManualAdd: () => void;
};

export default function TicketCard(p: Props) {
  const [isEditing, setIsEditing] = useState(false);

  const label =
    p.state === "idle" ? "IDLE" :
    p.state === "armed" ? "ARMED" :
    p.state === "saved" ? "SAVED" : "ERROR";

  const handleManualAdd = () => {
    p.onManualAdd();
    setIsEditing(false); // Volver a modo lectura después de agregar
  };

  return (
    <Card className="h-full">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-lg">Ticket</CardTitle>
        <Badge aria-live="polite">{label}</Badge>
      </CardHeader>

      <CardContent className="space-y-3">
        <div className="flex gap-2">
          <Button
            variant={p.flow === "in" ? "success" : "secondary"}
            size="sm"
            onClick={() => p.onFlowChange("in")}
            className="flex-1"
          >
            Entrada
          </Button>
          <Button
            variant={p.flow === "out" ? "danger" : "secondary"}
            size="sm"
            onClick={() => p.onFlowChange("out")}
            className="flex-1"
          >
            Salida
          </Button>
        </div>

        <div className="rounded-lg border p-4 space-y-2">
          <div className="text-sm font-medium text-muted-foreground">Gusto</div>
          <div className="text-2xl font-bold">{p.flavorName ?? "—"}</div>

          <div className="grid grid-cols-3 gap-3 pt-3">
            <div>
              <div className="text-sm font-medium text-muted-foreground">Peso (kg)</div>
              <Input
                inputMode="decimal"
                placeholder="Ej: 5.250"
                aria-label="Peso en kg"
                value={p.weightKg ?? ""}
                readOnly={!isEditing}
                className={!isEditing ? "bg-muted cursor-default" : ""}
                onChange={(e) => {
                  if (!isEditing) return;
                  const val = e.target.value.replace(/[^\d.]/g, "");
                  const n = parseFloat(val);
                  const weight = Number.isFinite(n) && n > 0 ? n : null;
                  p.onWeightChange(weight);
                  
                  // Calcular total automáticamente desde peso
                  if (weight != null && p.pricePerKg != null) {
                    const calculatedTotal = Math.round(weight * p.pricePerKg);
                    p.onTotalChange(calculatedTotal);
                  } else {
                    p.onTotalChange(null);
                  }
                }}
              />
            </div>

            <div>
              <div className="text-sm font-medium text-muted-foreground">$/kg</div>
              <Input
                inputMode="numeric"
                placeholder="Ej: 9500"
                aria-label="Precio por kilo"
                value={p.pricePerKg ?? ""}
                readOnly={!isEditing}
                className={!isEditing ? "bg-muted cursor-default" : ""}
                onChange={(e) => {
                  if (!isEditing) return;
                  const n = Number(String(e.target.value).replace(/[^\d]/g, ""));
                  p.onPriceChange(Number.isFinite(n) && n > 0 ? n : null);
                }}
              />
            </div>

            <div>
              <div className="text-sm font-medium text-muted-foreground">Total</div>
              <Input
                inputMode="numeric"
                placeholder="Ej: 49875"
                aria-label="Total"
                value={p.total ?? ""}
                readOnly={!isEditing}
                className={!isEditing ? "bg-muted cursor-default" : ""}
                onChange={(e) => {
                  if (!isEditing) return;
                  const n = Number(String(e.target.value).replace(/[^\d]/g, ""));
                  const total = Number.isFinite(n) && n > 0 ? n : null;
                  p.onTotalChange(total);
                  
                  // Calcular peso automáticamente desde total
                  if (total != null && p.pricePerKg != null && p.pricePerKg > 0) {
                    const calculatedWeight = total / p.pricePerKg;
                    p.onWeightChange(calculatedWeight);
                  } else {
                    p.onWeightChange(null);
                  }
                }}
              />
            </div>
          </div>

          <div className="pt-3">
            <div className="text-sm font-medium text-muted-foreground">Código (auto-generado)</div>
            <div className="font-mono text-sm font-medium break-all bg-muted p-2 rounded">{p.barcode ?? "—"}</div>
          </div>

          <div className="pt-3">
            {isEditing ? (
              <Button
                variant="success"
                size="lg"
                onClick={handleManualAdd}
                className="w-full font-semibold"
                disabled={!p.flavorName || !p.weightKg || !p.pricePerKg}
              >
                Agregar Manualmente
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="lg"
                onClick={() => setIsEditing(true)}
                className="w-full font-semibold"
              >
                Editar
              </Button>
            )}
          </div>
        </div>

        {p.message ? (
          <div className="text-sm font-medium text-muted-foreground" aria-live="polite">
            {p.message}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
