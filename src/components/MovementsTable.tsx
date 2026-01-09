import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import type { Movement } from "../lib/types";
import { fmtTime } from "../lib/utils";
import { useMemo, useState } from "react";

type Props = {
  rows: Movement[];
  onVoid: (id: string) => void;
};

type SortField = "createdAt" | "flavorName" | "weightKg" | "pricePerKg" | "total";
type SortDirection = "asc" | "desc";

const getBaldeColor = (count: number) => {
  if (count <= 2) return "text-red-600";
  if (count <= 4) return "text-yellow-600";
  return "text-green-600";
};

export default function MovementsTable({ rows, onVoid }: Props) {
  const [sortField, setSortField] = useState<SortField>("createdAt");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [expandedFlavors, setExpandedFlavors] = useState<Set<string>>(new Set());

  const toggleFlavor = (flavorName: string) => {
    const newExpanded = new Set(expandedFlavors);
    if (newExpanded.has(flavorName)) {
      newExpanded.delete(flavorName);
    } else {
      newExpanded.add(flavorName);
    }
    setExpandedFlavors(newExpanded);
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  };

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <span className="text-muted-foreground ml-1">↕</span>;
    return <span className="ml-1">{sortDirection === "asc" ? "↑" : "↓"}</span>;
  };

  // Ordenar y agrupar por gusto
  const groupedByFlavor = useMemo(() => {
    const groups = new Map<string, Movement[]>();
    
    rows.forEach(row => {
      if (!groups.has(row.flavorName)) {
        groups.set(row.flavorName, []);
      }
      groups.get(row.flavorName)!.push(row);
    });

    // Ordenar movimientos dentro de cada grupo
    groups.forEach((movements) => {
      movements.sort((a, b) => {
        let aVal: any = a[sortField];
        let bVal: any = b[sortField];

        if (sortField === "createdAt") {
          aVal = new Date(a.createdAt).getTime();
          bVal = new Date(b.createdAt).getTime();
        }

        if (aVal == null) return 1;
        if (bVal == null) return -1;

        if (aVal < bVal) return sortDirection === "asc" ? -1 : 1;
        if (aVal > bVal) return sortDirection === "asc" ? 1 : -1;
        return 0;
      });
    });

    // Convertir a array de [flavorName, movements]
    let groupsArray = Array.from(groups.entries());

    // Ordenar los grupos según el campo de ordenamiento
    groupsArray.sort(([flavorA, movementsA], [flavorB, movementsB]) => {
      // Tomar el primer movimiento de cada grupo para comparar
      const a = movementsA[0];
      const b = movementsB[0];
      
      if (!a || !b) return 0;

      let aVal: any;
      let bVal: any;

      if (sortField === "flavorName") {
        aVal = flavorA;
        bVal = flavorB;
      } else if (sortField === "createdAt") {
        // Usar el último/primer movimiento según dirección
        aVal = new Date(movementsA[sortDirection === "desc" ? 0 : movementsA.length - 1].createdAt).getTime();
        bVal = new Date(movementsB[sortDirection === "desc" ? 0 : movementsB.length - 1].createdAt).getTime();
      } else {
        // Para kg, precio, total: sumar todos los movimientos del gusto
        aVal = movementsA.reduce((sum, m) => sum + (m[sortField] || 0), 0);
        bVal = movementsB.reduce((sum, m) => sum + (m[sortField] || 0), 0);
      }

      if (aVal == null) return 1;
      if (bVal == null) return -1;

      if (aVal < bVal) return sortDirection === "asc" ? -1 : 1;
      if (aVal > bVal) return sortDirection === "asc" ? 1 : -1;
      return 0;
    });

    return groupsArray;
  }, [rows, sortField, sortDirection]);

  const totals = useMemo(() => {
    const validRows = rows.filter(r => r.status === "ok");
    return {
      totalBaldes: validRows.length,
      totalKg: validRows.reduce((sum, r) => sum + (r.weightKg || 0), 0),
      totalPrice: validRows.reduce((sum, r) => sum + (r.total || 0), 0)
    };
  }, [rows]);

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-border overflow-hidden">
        <div className="max-h-[calc(100vh-520px)] lg:max-h-[calc(100vh-300px)] overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-card">
              <TableRow>
                <TableHead 
                  className="sticky top-0 bg-card cursor-pointer hover:bg-accent"
                  onClick={() => handleSort("createdAt")}
                >
                  Hora<SortIcon field="createdAt" />
                </TableHead>
                <TableHead 
                  className="sticky top-0 bg-card cursor-pointer hover:bg-accent"
                  onClick={() => handleSort("flavorName")}
                >
                  Gusto<SortIcon field="flavorName" />
                </TableHead>
                <TableHead 
                  className="sticky top-0 bg-card cursor-pointer hover:bg-accent"
                  onClick={() => handleSort("weightKg")}
                >
                  Kg<SortIcon field="weightKg" />
                </TableHead>
                <TableHead 
                  className="sticky top-0 bg-card cursor-pointer hover:bg-accent"
                  onClick={() => handleSort("pricePerKg")}
                >
                  $/kg<SortIcon field="pricePerKg" />
                </TableHead>
                <TableHead 
                  className="sticky top-0 bg-card cursor-pointer hover:bg-accent"
                  onClick={() => handleSort("total")}
                >
                  Total<SortIcon field="total" />
                </TableHead>
                <TableHead className="sticky top-0 bg-card">Código</TableHead>
                <TableHead className="sticky top-0 bg-card">Estado</TableHead>
                <TableHead className="sticky top-0 bg-card text-right">Acción</TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {groupedByFlavor.map(([flavorName, movements]) => {
                const isExpanded = expandedFlavors.has(flavorName);
                const flavorTotals = {
                  count: movements.filter(m => m.status === "ok").length,
                  kg: movements.filter(m => m.status === "ok").reduce((sum, m) => sum + (m.weightKg || 0), 0),
                  total: movements.filter(m => m.status === "ok").reduce((sum, m) => sum + (m.total || 0), 0)
                };
                // Obtener el último movimiento para mostrar la fecha
                const lastMovement = movements[0];

                return (
                  <>
                    {/* Fila de gusto (header expandible) */}
                    <TableRow 
                      key={`flavor-${flavorName}`}
                      className="bg-accent hover:bg-accent/80 cursor-pointer font-medium"
                      onClick={() => toggleFlavor(flavorName)}
                    >
                      <TableCell className="font-mono text-xs">
                        <span className="flex items-center gap-2">
                          <span className="text-lg">{isExpanded ? "▼" : "▶"}</span>
                          <span>{fmtTime(lastMovement.createdAt)}</span>
                        </span>
                      </TableCell>
                      <TableCell>{flavorName}</TableCell>
                      <TableCell className="text-right">{flavorTotals.kg.toFixed(3)} kg</TableCell>
                      <TableCell></TableCell>
                      <TableCell className="text-right font-bold">${flavorTotals.total.toLocaleString()}</TableCell>
                      <TableCell className={`font-bold text-sm ${getBaldeColor(flavorTotals.count)}`}>{flavorTotals.count} baldes</TableCell>
                      <TableCell></TableCell>
                      <TableCell></TableCell>
                    </TableRow>

                    {/* Filas de movimientos (solo si está expandido) */}
                    {isExpanded && movements.map(r => (
                      <TableRow key={r.id} className="bg-card/50">
                        <TableCell className="font-mono text-xs pl-8">{fmtTime(r.createdAt)}</TableCell>
                        <TableCell className="text-muted-foreground text-sm">{r.flavorName}</TableCell>
                        <TableCell>{r.weightKg != null ? r.weightKg.toFixed(3) : "—"}</TableCell>
                        <TableCell>{r.pricePerKg != null ? `$${r.pricePerKg}` : "—"}</TableCell>
                        <TableCell>{r.total != null ? `$${r.total}` : "—"}</TableCell>
                        <TableCell className="font-mono text-xs break-all">{r.barcode}</TableCell>
                        <TableCell>{r.status}</TableCell>
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            variant="danger"
                            size="sm"
                            disabled={r.status !== "ok"}
                            onClick={(e) => {
                              e.stopPropagation();
                              onVoid(r.id);
                            }}
                          >
                            🗑️
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </>
                );
              })}

              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-sm text-muted-foreground py-10">
                    Sin registros todavía
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Totales */}
      {rows.length > 0 && (
        <Card className="p-2 bg-accent">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <div>
              <div className="text-[10px] text-muted-foreground">Total Baldes</div>
              <div className={`text-2xl font-bold ${getBaldeColor(totals.totalBaldes)}`}>{totals.totalBaldes}</div>
            </div>
            <div>
              <div className="text-[10px] text-muted-foreground">Peso Total</div>
              <div className="text-base font-bold">{totals.totalKg.toFixed(1)} kg</div>
            </div>
            <div>
              <div className="text-[10px] text-muted-foreground">Total</div>
              <div className="text-base font-bold text-green-600">
                ${Math.round(totals.totalPrice).toLocaleString()}
              </div>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
