
// Importamos los componentes de tabla y botón desde la carpeta de UI
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
import { Button } from "./ui/button";
// Importamos el tipo de dato StockItem para tipar los props
import type { StockItem } from "../lib/types";
// Importamos hooks de React para manejar estado y cálculos memorizados
import { useState, useMemo } from "react";


// Definimos los props que recibe el componente StockTable
// items: lista de objetos de stock a mostrar
// onDelete: función opcional para eliminar un sabor
type Props = {
  items: StockItem[];
  onDelete?: (flavorName: string) => void;
};


// Tipos para los campos por los que se puede ordenar la tabla
type SortField = "flavorName" | "totalIn" | "totalOut" | "totalKg" | "baldes" | "priceIn" | "priceOut" | "lastUpdated";
// Tipo para la dirección de ordenamiento
type SortDirection = "asc" | "desc";


// Componente principal que muestra la tabla de stock
export default function StockTable({ items, onDelete }: Props) {
  // Estado para saber por qué campo se está ordenando
  const [sortField, setSortField] = useState<SortField>("flavorName");
  // Estado para saber si el orden es ascendente o descendente
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");


  // Función para cambiar el campo de ordenamiento o invertir la dirección
  const handleSort = (field: SortField) => {
    if (sortField === field) {
      // Si ya está ordenando por ese campo, invierte la dirección
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      // Si es un campo nuevo, lo selecciona y pone ascendente
      setSortField(field);
      setSortDirection("asc");
    }
  };


  // Componente para mostrar el icono de ordenamiento en el encabezado
  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <span className="text-muted-foreground ml-1">↕</span>;
    return <span className="ml-1">{sortDirection === "asc" ? "↑" : "↓"}</span>;
  };


  // Calcula y ordena los items de stock según el campo y dirección seleccionados
  // useMemo hace que solo se recalcula si cambian los items o el orden
  const sortedItems = useMemo(() => {
    return [...items].sort((a, b) => {
      let aVal: any;
      let bVal: any;

      // Según el campo de ordenamiento, elegimos qué comparar
      switch (sortField) {
        case "flavorName":
          aVal = a.flavorName;
          bVal = b.flavorName;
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
          // Calculamos baldes disponibles como entrada - salida, pero nunca menor a 0
          aVal = Math.max(0, a.countIn - a.countOut);
          bVal = Math.max(0, b.countIn - b.countOut);
          break;
        case "priceIn":
          // Total $ Entrada = totalIn * precio promedio de entrada
          aVal = a.totalIn * (a.averagePricePerKgIn || 0);
          bVal = b.totalIn * (b.averagePricePerKgIn || 0);
          break;
        case "priceOut":
          // Total $ Salida = totalOut * precio promedio de salida
          aVal = a.totalOut * (a.averagePricePerKgOut || 0);
          bVal = b.totalOut * (b.averagePricePerKgOut || 0);
          break;
        case "lastUpdated":
          // Convertimos la fecha a número para comparar
          aVal = new Date(a.lastUpdated).getTime();
          bVal = new Date(b.lastUpdated).getTime();
          break;
        default:
          aVal = a.flavorName;
          bVal = b.flavorName;
      }

      // Si alguno es null, lo manda al final
      if (aVal == null) return 1;
      if (bVal == null) return -1;

      // Compara según dirección
      if (aVal < bVal) return sortDirection === "asc" ? -1 : 1;
      if (aVal > bVal) return sortDirection === "asc" ? 1 : -1;
      return 0;
    });
  }, [items, sortField, sortDirection]);
  // Renderizamos la tabla de stock
  return (
    <div className="rounded-lg border border-border overflow-hidden">
      {/* Contenedor con scroll para tablas grandes */}
      <div className="max-h-[calc(100vh-520px)] lg:max-h-[calc(100vh-300px)] overflow-auto">
        <Table>
          {/* Encabezado de la tabla */}
          <TableHeader className="sticky top-0 z-10 bg-card">
            <TableRow>
              {/* Cada TableHead es una columna, con click para ordenar */}
              <TableHead 
                className="sticky top-0 bg-card cursor-pointer hover:bg-accent"
                onClick={() => handleSort("flavorName")}
              >
                Gusto<SortIcon field="flavorName" />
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

          {/* Cuerpo de la tabla con los datos */}
          <TableBody>
            {sortedItems.map(item => {
              // Obtenemos los baldes de entrada y salida
              const baldesIn = item.countIn;
              const baldesOut = item.countOut;
              
              // Calculamos los baldes disponibles, nunca menor a 0
              const baldesDisponibles = Math.max(0, baldesIn - baldesOut);
              
              // Elegimos color según cantidad de baldes disponibles
              const baldesColor = 
                baldesDisponibles >= 5 ? "bg-green-600 text-white" :
                baldesDisponibles >= 2 ? "bg-yellow-500 text-black" :
                "bg-red-600 text-white";
              
              // Formateamos la fecha y hora de la última actualización
              const date = new Date(item.lastUpdated);
              const dateStr = date.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "2-digit" });
              const timeStr = date.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });

              // Calculamos el total en $ de entrada y salida
              const totalPriceIn = item.totalIn > 0 && item.averagePricePerKgIn != null 
                ? Math.round(item.totalIn * item.averagePricePerKgIn) 
                : null;
              
              const totalPriceOut = item.totalOut > 0 && item.averagePricePerKgOut != null 
                ? Math.round(item.totalOut * item.averagePricePerKgOut) 
                : null;

              // Renderizamos una fila de la tabla por cada item
              return (
                <TableRow key={item.id}>
                  {/* Nombre del sabor */}
                  <TableCell className="font-semibold">{item.flavorName}</TableCell>
                  {/* Entrada: baldes y kilos */}
                  <TableCell className="font-semibold text-green-600">
                    {baldesIn} {baldesIn === 1 ? "balde" : "baldes"} <span className="font-medium text-sm">({item.totalIn.toFixed(3)} kg)</span>
                  </TableCell>
                  {/* Salida: baldes y kilos */}
                  <TableCell className="font-semibold text-red-600">
                    {baldesOut} {baldesOut === 1 ? "balde" : "baldes"} <span className="font-medium text-sm">({item.totalOut.toFixed(3)} kg)</span>
                  </TableCell>
                  {/* Stock disponible en kilos */}
                  <TableCell className={item.totalKg < 0 ? "text-red-600 font-bold" : "font-bold text-lg"}>
                    {item.totalKg.toFixed(3)} kg
                  </TableCell>
                  {/* Baldes disponibles con color */}
                  <TableCell>
                    <span className={`inline-block px-3 py-1 rounded-full font-bold text-sm ${baldesColor}`}>
                      {baldesDisponibles}
                    </span>
                  </TableCell>
                  {/* Total $ Entrada */}
                  <TableCell className="text-green-600 font-semibold">{totalPriceIn != null ? `$${totalPriceIn.toLocaleString()}` : "—"}</TableCell>
                  {/* Total $ Salida */}
                  <TableCell className="text-red-600 font-semibold">{totalPriceOut != null ? `$${totalPriceOut.toLocaleString()}` : "—"}</TableCell>
                  {/* Fecha y hora de última actualización */}
                  <TableCell className="font-mono text-sm font-medium">{dateStr} {timeStr}</TableCell>
                  {/* Botón de eliminar si se provee la función onDelete */}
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

            {/* Si no hay items, mostramos mensaje de vacío */}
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
