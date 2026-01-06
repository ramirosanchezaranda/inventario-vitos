import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
import { Button } from "./ui/button";
import type { StockItem } from "../lib/types";

type Props = {
  items: StockItem[];
  onDelete?: (flavorName: string) => void;
};

export default function StockTable({ items, onDelete }: Props) {
  const KG_PER_BALDE = 5; // Cada balde tiene 5kg

  return (
    <div className="rounded-lg border border-border overflow-hidden">
      <div className="max-h-[calc(100vh-520px)] lg:max-h-[calc(100vh-300px)] overflow-auto">
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-card">
            <TableRow>
              <TableHead className="sticky top-0 bg-card">Gusto</TableHead>
              <TableHead className="sticky top-0 bg-card">Entrada</TableHead>
              <TableHead className="sticky top-0 bg-card">Salida</TableHead>
              <TableHead className="sticky top-0 bg-card">Stock Disponible</TableHead>
              <TableHead className="sticky top-0 bg-card">Baldes</TableHead>
              <TableHead className="sticky top-0 bg-card">Total $ Entrada</TableHead>
              <TableHead className="sticky top-0 bg-card">Total $ Salida</TableHead>
              <TableHead className="sticky top-0 bg-card">Última Actualización</TableHead>
              <TableHead className="sticky top-0 bg-card">Acciones</TableHead>
            </TableRow>
          </TableHeader>

          <TableBody>
            {items.map(item => {
              // Calcular baldes de entrada y salida
              const baldesIn = item.totalIn > 0 ? Math.ceil(item.totalIn / KG_PER_BALDE) : 0;
              const baldesOut = item.totalOut > 0 ? Math.ceil(item.totalOut / KG_PER_BALDE) : 0;
              
              // Baldes disponibles = basado en stock disponible (totalKg)
              const baldesDisponibles = item.totalKg > 0 ? Math.ceil(item.totalKg / KG_PER_BALDE) : Math.floor(item.totalKg / KG_PER_BALDE);
              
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
                  <TableCell className="font-medium">{item.flavorName}</TableCell>
                  <TableCell className="font-semibold text-green-600">
                    {baldesIn} {baldesIn === 1 ? "balde" : "baldes"} <span className="text-muted-foreground text-sm">({item.totalIn.toFixed(3)} kg)</span>
                  </TableCell>
                  <TableCell className="font-semibold text-red-600">
                    {baldesOut} {baldesOut === 1 ? "balde" : "baldes"} <span className="text-muted-foreground text-sm">({item.totalOut.toFixed(3)} kg)</span>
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
                  <TableCell className="font-mono text-xs">{dateStr} {timeStr}</TableCell>
                  <TableCell>
                    {onDelete && (
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => onDelete(item.flavorName)}
                        className="h-8 px-2 text-xs"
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
                <TableCell colSpan={9} className="text-center text-sm text-muted-foreground py-10">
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
