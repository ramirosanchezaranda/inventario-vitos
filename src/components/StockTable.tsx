import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
import { Button } from "./ui/button";
import type { StockItem } from "../lib/types";
import { useState, useMemo } from "react";

type Props = {
  items: StockItem[];
  onDelete?: (flavorName: string) => void;
};

type SortField = "flavorName" | "plu" | "totalIn" | "totalOut" | "totalKg" | "baldes" | "priceIn" | "priceOut" | "lastUpdated";
type SortDirection = "asc" | "desc";

export default function StockTable({ items, onDelete }: Props) {
  const [sortField, setSortField] = useState<SortField>("flavorName");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");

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

  const sortedItems = useMemo(() => {
    return [...items].sort((a, b) => {
      let aVal: any;
      let bVal: any;

      switch (sortField) {
        case "flavorName":
          aVal = a.flavorName;
          bVal = b.flavorName;
          break;
        case "plu":
          aVal = a.plu ? parseInt(a.plu) : null;
          bVal = b.plu ? parseInt(b.plu) : null;
          break;
        case "totalIn":
          aVal = a.totalIn;
          bVal = b.totalIn;
          break;
        case "totalOut":
          aVal = a.totalOut;
          bVal = b.totalOut;
          break;
        case "totalKg":
          aVal = a.totalKg;
          bVal = b.totalKg;
          break;
        case "baldes":
          aVal = a.countIn - a.countOut;
          bVal = b.countIn - b.countOut;
          break;
        case "priceIn":
          aVal = a.totalIn * (a.averagePricePerKgIn || 0);
          bVal = b.totalIn * (b.averagePricePerKgIn || 0);
          break;
        case "priceOut":
          aVal = a.totalOut * (a.averagePricePerKgOut || 0);
          bVal = b.totalOut * (b.averagePricePerKgOut || 0);
          break;
        case "lastUpdated":
          aVal = new Date(a.lastUpdated).getTime();
          bVal = new Date(b.lastUpdated).getTime();
          break;
        default:
          aVal = a.flavorName;
          bVal = b.flavorName;
      }

      if (aVal == null) return 1;
      if (bVal == null) return -1;

      if (aVal < bVal) return sortDirection === "asc" ? -1 : 1;
      if (aVal > bVal) return sortDirection === "asc" ? 1 : -1;
      return 0;
    });
  }, [items, sortField, sortDirection]);
  return (
    <div className="rounded-lg border border-border overflow-hidden">
      <div className="max-h-[calc(100vh-520px)] lg:max-h-[calc(100vh-300px)] overflow-auto">
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-card">
            <TableRow>
              <TableHead 
                className="sticky top-0 bg-card cursor-pointer hover:bg-accent"
                onClick={() => handleSort("flavorName")}
              >
                Gusto<SortIcon field="flavorName" />
              </TableHead>
              <TableHead 
                className="sticky top-0 bg-card cursor-pointer hover:bg-accent"
                onClick={() => handleSort("plu")}
              >
                N° PLU<SortIcon field="plu" />
              </TableHead>
              <TableHead 
                className="sticky top-0 bg-card cursor-pointer hover:bg-accent"
                onClick={() => handleSort("totalIn")}
              >
                Entrada<SortIcon field="totalIn" />
              </TableHead>
              <TableHead 
                className="sticky top-0 bg-card cursor-pointer hover:bg-accent"
                onClick={() => handleSort("totalOut")}
              >
                Salida<SortIcon field="totalOut" />
              </TableHead>
              <TableHead 
                className="sticky top-0 bg-card cursor-pointer hover:bg-accent"
                onClick={() => handleSort("totalKg")}
              >
                Stock Disponible<SortIcon field="totalKg" />
              </TableHead>
              <TableHead 
                className="sticky top-0 bg-card cursor-pointer hover:bg-accent"
                onClick={() => handleSort("baldes")}
              >
                Baldes<SortIcon field="baldes" />
              </TableHead>
              <TableHead 
                className="sticky top-0 bg-card cursor-pointer hover:bg-accent"
                onClick={() => handleSort("priceIn")}
              >
                Total $ Entrada<SortIcon field="priceIn" />
              </TableHead>
              <TableHead 
                className="sticky top-0 bg-card cursor-pointer hover:bg-accent"
                onClick={() => handleSort("priceOut")}
              >
                Total $ Salida<SortIcon field="priceOut" />
              </TableHead>
              <TableHead 
                className="sticky top-0 bg-card cursor-pointer hover:bg-accent"
                onClick={() => handleSort("lastUpdated")}
              >
                Última Actualización<SortIcon field="lastUpdated" />
              </TableHead>
              <TableHead className="sticky top-0 bg-card">Acciones</TableHead>
            </TableRow>
          </TableHeader>

          <TableBody>
            {sortedItems.map(item => {
              // Usar contadores de baldes directamente (1 escaneo = 1 balde)
              const baldesIn = item.countIn;
              const baldesOut = item.countOut;
              
              // Baldes disponibles = entrada - salida (nunca negativo)
              const baldesDisponibles = Math.max(0, baldesIn - baldesOut);
              
              const baldesColor = 
                baldesDisponibles >= 5 ? "bg-green-600 text-white" :
                baldesDisponibles >= 2 ? "bg-yellow-500 text-black" :
                "bg-red-600 text-white";
              
              const date = new Date(item.lastUpdated);
              const dateStr = date.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "2-digit" });
              const timeStr = date.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });

              // Calcular totales
              const totalPriceIn = item.totalIn > 0 && item.averagePricePerKgIn != null 
                ? Math.round(item.totalIn * item.averagePricePerKgIn) 
                : null;
              
              const totalPriceOut = item.totalOut > 0 && item.averagePricePerKgOut != null 
                ? Math.round(item.totalOut * item.averagePricePerKgOut) 
                : null;

              return (
                <TableRow key={item.id}>
<<<<<<< HEAD
                  <TableCell className="font-semibold">{item.flavorName}</TableCell>
=======
                  <TableCell className="font-medium">{item.flavorName}</TableCell>
                  <TableCell className="text-muted-foreground">{item.plu || "—"}</TableCell>
>>>>>>> 1735b15e5f94878c31787b79afa43f9df5a2bf26
                  <TableCell className="font-semibold text-green-600">
                    {baldesIn} {baldesIn === 1 ? "balde" : "baldes"} <span className="font-medium text-sm">({item.totalIn.toFixed(3)} kg)</span>
                  </TableCell>
                  <TableCell className="font-semibold text-red-600">
                    {baldesOut} {baldesOut === 1 ? "balde" : "baldes"} <span className="font-medium text-sm">({item.totalOut.toFixed(3)} kg)</span>
                  </TableCell>
                  <TableCell className={item.totalKg < 0 ? "text-red-600 font-bold" : "font-bold text-lg"}>
                    {item.totalKg.toFixed(3)} kg
                  </TableCell>
                  <TableCell>
                    <span className={`inline-block px-3 py-1 rounded-full font-bold text-sm ${baldesColor}`}>
                      {baldesDisponibles}
                    </span>
                  </TableCell>
                  <TableCell className="text-green-600 font-semibold">{totalPriceIn != null ? `$${totalPriceIn.toLocaleString()}` : "—"}</TableCell>
                  <TableCell className="text-red-600 font-semibold">{totalPriceOut != null ? `$${totalPriceOut.toLocaleString()}` : "—"}</TableCell>
                  <TableCell className="font-mono text-sm font-medium">{dateStr} {timeStr}</TableCell>
                  <TableCell>
                    {onDelete && (
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => onDelete(item.flavorName)}
                        className="h-8 px-3 text-sm font-semibold"
                      >
                        Eliminar
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}

            {items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center text-base font-medium text-muted-foreground py-10">
                  Sin stock todavía
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
