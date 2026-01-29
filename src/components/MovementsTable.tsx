import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Card } from "./ui/card";
import type { Flavor, Movement } from "../lib/types";
import { fmtTime } from "../lib/utils";
import { Fragment, useMemo, useState } from "react";
import { toast } from "./ui/sonner";

type Props = {
  rows: Movement[];
  onVoid: (id: string) => void;
  allFlavors?: Flavor[];
  onUpdatePrice?: (id: string, newPricePerKg: number) => Promise<void>;
};

type SortField = "createdAt" | "flavorName" | "plu" | "weightKg" | "pricePerKg" | "total" | "baldes";
type SortDirection = "asc" | "desc";

const getBaldeColor = (count: number) => {
  if (count <= 2) return "text-red-600";
  if (count <= 4) return "text-yellow-600";
  return "text-green-600";
};

export default function MovementsTable({ rows, onVoid, allFlavors = [], onUpdatePrice }: Props) {
  const [sortField, setSortField] = useState<SortField>("createdAt");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [expandedFlavors, setExpandedFlavors] = useState<Set<string>>(new Set());
  const [showMissingFlavors, setShowMissingFlavors] = useState(false);
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [editingPriceValue, setEditingPriceValue] = useState<string>("");

  // Calcular gustos que no están en los movimientos actuales
  const missingFlavors = useMemo(() => {
    const presentFlavors = new Set(rows.map(r => r.flavorName));
    return allFlavors.filter(f => !presentFlavors.has(f.name));
  }, [rows, allFlavors]);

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
        if (sortField === "baldes") {
          // baldes no es un campo de Movement, saltamos la comparación aquí
          return 0;
        }

        let aVal: any;
        let bVal: any;

        if (sortField === "createdAt") {
          aVal = new Date(a.createdAt).getTime();
          bVal = new Date(b.createdAt).getTime();
        } else if (sortField === "plu") {
          aVal = a.plu ? parseInt(a.plu) : null;
          bVal = b.plu ? parseInt(b.plu) : null;
        } else {
          aVal = a[sortField];
          bVal = b[sortField];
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
      } else if (sortField === "plu") {
        // Usar el PLU del primer movimiento de cada grupo
        const aPlu = movementsA[0]?.plu;
        const bPlu = movementsB[0]?.plu;
        aVal = aPlu ? parseInt(aPlu) : null;
        bVal = bPlu ? parseInt(bPlu) : null;
      } else if (sortField === "createdAt") {
        // Usar el último/primer movimiento según dirección
        const aMovement = movementsA[sortDirection === "desc" ? 0 : movementsA.length - 1];
        const bMovement = movementsB[sortDirection === "desc" ? 0 : movementsB.length - 1];
        aVal = aMovement ? new Date(aMovement.createdAt).getTime() : 0;
        bVal = bMovement ? new Date(bMovement.createdAt).getTime() : 0;
      } else if (sortField === "baldes") {
        // Contar baldes (solo OK)
        aVal = movementsA.filter(m => m.status === "ok").length;
        bVal = movementsB.filter(m => m.status === "ok").length;
      } else {
        // Para kg, precio, total: sumar todos los movimientos del gusto
        aVal = movementsA.reduce((sum, m) => sum + ((m[sortField] as number) || 0), 0);
        bVal = movementsB.reduce((sum, m) => sum + ((m[sortField] as number) || 0), 0);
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
                <TableHead 
                  className="sticky top-0 bg-card cursor-pointer hover:bg-accent"
                  onClick={() => handleSort("baldes")}
                >
                  Baldes<SortIcon field="baldes" />
                </TableHead>
                <TableHead className="sticky top-0 bg-card">Código</TableHead>
                <TableHead className="sticky top-0 bg-card">Estado</TableHead>
                <TableHead className="sticky top-0 bg-card text-right">
                  <div className="flex items-center justify-end gap-2">
                    Acción
                  </div>
                </TableHead>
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
                if (!lastMovement) return null;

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
                      <TableCell className={`font-bold text-base ${getBaldeColor(flavorTotals.count)}`}>{flavorTotals.count}</TableCell>
                      <TableCell></TableCell>
                      <TableCell></TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          title={`Eliminar todos los movimientos de ${flavorName}`}
                          onClick={e => {
                            e.stopPropagation();
                            if (window.confirm(`¿Seguro que quieres eliminar TODOS los movimientos de ${flavorName}?`)) {
                              movements.forEach(m => onVoid(m.id));
                            }
                          }}
                        >
                          🗑️ Eliminar
                        </Button>
                      </TableCell>
                    </TableRow>

                    {/* Filas de movimientos (solo si está expandido) */}
                    {isExpanded && movements.map(r => {
                      const isIncomplete = r.weightKg == null || r.pricePerKg == null;
                      const isEditingPrice = editingPriceId === r.id;

                      return (
                        <TableRow key={r.id} className={`bg-card/50 ${isIncomplete ? 'bg-yellow-50 dark:bg-yellow-950 border-l-4 border-yellow-500' : ''}`}>
                          <TableCell className="font-mono text-xs pl-8">{fmtTime(r.createdAt)}</TableCell>
                          <TableCell className="text-muted-foreground text-sm">{r.flavorName}</TableCell>
                          <TableCell>{r.weightKg != null ? r.weightKg.toFixed(3) : <span className="text-yellow-600">—</span>}</TableCell>
                          <TableCell>
                            {isEditingPrice ? (
                              <div className="flex items-center gap-1">
                                <span>$</span>
                                <Input
                                  type="number"
                                  value={editingPriceValue}
                                  onChange={(e) => setEditingPriceValue(e.target.value)}
                                  className="w-20 h-7 text-sm"
                                  autoFocus
                                  onKeyDown={async (e) => {
                                    if (e.key === 'Enter' && onUpdatePrice) {
                                      const newPrice = parseFloat(editingPriceValue);
                                      if (isNaN(newPrice) || newPrice <= 0) {
                                        toast("Precio inválido", { description: "El precio debe ser mayor a 0" });
                                        return;
                                      }
                                      await onUpdatePrice(r.id, newPrice);
                                      setEditingPriceId(null);
                                      toast("Precio actualizado");
                                    } else if (e.key === 'Escape') {
                                      setEditingPriceId(null);
                                    }
                                  }}
                                  onBlur={() => setEditingPriceId(null)}
                                />
                              </div>
                            ) : (
                              <span
                                className={`cursor-pointer hover:bg-accent px-1 rounded ${r.pricePerKg == null ? 'text-yellow-600' : ''}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (onUpdatePrice) {
                                    setEditingPriceId(r.id);
                                    setEditingPriceValue(r.pricePerKg?.toString() || '');
                                  }
                                }}
                                title="Click para editar precio"
                              >
                                {r.pricePerKg != null ? `$${r.pricePerKg}` : <span className="text-yellow-600 underline">— editar</span>}
                              </span>
                            )}
                          </TableCell>
                          <TableCell>{r.total != null ? `$${r.total}` : <span className="text-yellow-600">—</span>}</TableCell>
                          <TableCell className="text-center text-muted-foreground">1</TableCell>
                          <TableCell className="font-mono text-xs break-all">{r.barcode}</TableCell>
                          <TableCell>{r.status}</TableCell>
                          <TableCell className="text-right">
                            <div className="flex gap-1 justify-end">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (onUpdatePrice) {
                                    setEditingPriceId(r.id);
                                    setEditingPriceValue(r.pricePerKg?.toString() || '');
                                  }
                                }}
                                className="h-7 px-2 text-xs"
                              >
                                ✏️ Editar
                              </Button>
                              <Button
                                type="button"
                                variant="danger"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onVoid(r.id);
                                }}
                                className="h-7 px-2 text-xs"
                              >
                                🗑️ Eliminar
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </>
                );
              })}

              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center text-sm text-muted-foreground py-10">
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
              <div className="text-xs font-medium text-muted-foreground">Total Baldes</div>
              <div className={`text-2xl font-bold ${getBaldeColor(totals.totalBaldes)}`}>{totals.totalBaldes}</div>
            </div>
            <div>
              <div className="text-xs font-medium text-muted-foreground">Peso Total</div>
              <div className="text-base font-bold">{totals.totalKg.toFixed(1)} kg</div>
            </div>
            <div>
              <div className="text-xs font-medium text-muted-foreground">Total</div>
              <div className="text-base font-bold text-green-600">
                ${Math.round(totals.totalPrice).toLocaleString()}
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Gustos sin movimientos */}
      {missingFlavors.length > 0 && (
        <Card className="p-3 bg-muted/50 border-dashed">
          <button
            className="w-full flex items-center justify-between text-left"
            onClick={() => setShowMissingFlavors(!showMissingFlavors)}
          >
            <div className="flex items-center gap-2">
              <span className="text-lg">{showMissingFlavors ? "▼" : "▶"}</span>
              <span className="text-sm font-semibold text-muted-foreground">
                Gustos sin entrada
              </span>
              <span className="inline-flex items-center justify-center px-2 py-0.5 text-sm font-bold rounded-full bg-orange-500 text-white">
                {missingFlavors.length}
              </span>
            </div>
          </button>
          
          {showMissingFlavors && (
            <div className="mt-3 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
              {missingFlavors.map(flavor => (
                <div 
                  key={flavor.id} 
                  className="text-sm px-2 py-1.5 rounded bg-card border border-border text-foreground flex justify-between items-center gap-2"
                >
                  <span className="font-medium">{flavor.name}</span>
                  <span className="font-mono text-xs font-semibold bg-muted px-1.5 py-0.5 rounded">{flavor.plu || '—'}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
