import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { ConfirmDialog } from "./ui/confirm-dialog";
import type { Movement, Client, ClientMovement } from "../lib/types";
import { voidMovement, insertMovement, listPdfExports, revertPdfExport, deletePdfExport } from "../lib/db";
import { toast } from "./ui/sonner";

type Props = {
  movements: Movement[];
  clients: Client[];
  clientMovements: ClientMovement[];
};

type ExportedSale = {
  exportId: string;
  exportedAt: string;
  isReverted: boolean;
  movements: {
    flavorName: string;
    barcode: string;
    weightKg: number;
    pricePerKg: number;
    total: number;
  }[];
  total: { baldes: number; kg: number; revenue: number };
};

type MonthlyStats = {
  totalBaldesIn: number;
  totalBaldesOut: number;
  totalKgIn: number;
  totalKgOut: number;
  totalRevenue: number;
  topFlavors: { name: string; kg: number; baldes: number; revenue: number }[];
  dailyData: { day: number; in: number; out: number }[];
  clientStats: { 
    clientName: string; 
    clientId?: string;
    dailyMovements: { date: string; movements: ClientMovement[] }[];
    total: { baldes: number; kg: number; revenue: number };
  }[];
  clientSales: {
    clientName: string;
    clientId: string;
    exports: ExportedSale[];
    pendingMovements: ClientMovement[];
    totalExported: { baldes: number; kg: number; revenue: number };
    totalPending: { baldes: number; kg: number; revenue: number };
  }[];
  pdfExports?: { [clientId: string]: any[] };
};

export default function MonthlyControl({ movements, clients, clientMovements }: Props) {
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth());
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [stats, setStats] = useState<MonthlyStats | null>(null);
  const [expandedClients, setExpandedClients] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(false);
  const [pdfExports, setPdfExports] = useState<{ [clientId: string]: any[] }>({});
  
  // Estado para diálogo de confirmación
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel?: string;
    onConfirm: () => void;
  }>({ open: false, title: "", description: "", onConfirm: () => {} });

  useEffect(() => {
    calculateStats();
  }, [selectedMonth, selectedYear, movements, clients, clientMovements, pdfExports]);

  useEffect(() => {
    // Cargar exports de PDF para todos los clientes
    loadPdfExports();
  }, [clients]);

  async function loadPdfExports() {
    try {
      const exportsMap: { [clientId: string]: any[] } = {};
      
      for (const client of clients) {
        const exports = await listPdfExports(client.id);
        if (exports.length > 0) {
          exportsMap[client.id] = exports;
        }
      }
      
      setPdfExports(exportsMap);
    } catch (e) {
      console.error('Error al cargar exports de PDF:', e);
    }
  }

  async function handleRevertPdfExport(auditId: string, clientId: string) {
    setConfirmDialog({
      open: true,
      title: "Recuperar exportación",
      description: "¿Recuperar esta exportación de PDF? Los baldes volverán a estar disponibles.",
      confirmLabel: "Recuperar",
      onConfirm: async () => {
        setConfirmDialog(d => ({ ...d, open: false }));
        setIsLoading(true);
        try {
          await revertPdfExport(auditId);
          toast("Exportación revertida", {
            description: "Los baldes han sido recuperados exitosamente"
          });
          
          // Recargar exports y stats
          await loadPdfExports();
          calculateStats();
        } catch (e) {
          toast("Error al revertir exportación");
          console.error(e);
        } finally {
          setIsLoading(false);
        }
      }
    });
  }

  async function handleDeletePdfExport(auditId: string) {
    setConfirmDialog({
      open: true,
      title: "Eliminar exportación",
      description: "¿Eliminar definitivamente esta exportación? Esta acción no se puede deshacer y la venta se perderá del historial.",
      confirmLabel: "Eliminar",
      onConfirm: async () => {
        setConfirmDialog(d => ({ ...d, open: false }));
        setIsLoading(true);
        try {
          await deletePdfExport(auditId);
          toast("❌ Exportación eliminada", {
            description: "La venta ha sido eliminada definitivamente del historial"
          });
          
          // Recargar exports y stats
          await loadPdfExports();
          calculateStats();
        } catch (e) {
          toast("Error al eliminar exportación");
          console.error(e);
        } finally {
          setIsLoading(false);
        }
      }
    });
  }

  async function handleMoveToFlow(movement: Movement, newFlow: "in" | "out") {
    setIsLoading(true);
    try {
      // Eliminar el movimiento actual
      await voidMovement(movement.id);
      
      // Crear un nuevo movimiento con el flow cambiado
      await insertMovement({
        flow: newFlow,
        flavorName: movement.flavorName,
        barcode: movement.barcode,
        raw: movement.raw,
        weightKg: movement.weightKg,
        pricePerKg: movement.pricePerKg,
        total: movement.total,
        status: "ok"
      });

      toast(`Movido a ${newFlow === "in" ? "Entrada" : "Salida"}`, {
        description: `${movement.flavorName} - ${movement.weightKg?.toFixed(3)} kg`
      });

      // Recargar stats
      calculateStats();
    } catch (e) {
      toast("Error al mover el registro");
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  }

  async function handleDeleteMovement(movementId: string) {
    setIsLoading(true);
    try {
      await voidMovement(movementId);
      toast("Registro eliminado");
      calculateStats();
    } catch (e) {
      toast("Error al eliminar");
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  }

  function calculateStats() {
    const monthMovements = movements.filter(m => {
      const date = new Date(m.createdAt);
      return date.getMonth() === selectedMonth && date.getFullYear() === selectedYear;
    });

    const inMovements = monthMovements.filter(m => m.flow === "in");
    const outMovements = monthMovements.filter(m => m.flow === "out");

    // Filtrar movimientos de clientes del mes seleccionado
    const monthClientMovements = clientMovements.filter(m => {
      const date = new Date(m.createdAt);
      return date.getMonth() === selectedMonth && date.getFullYear() === selectedYear && m.flow === "out";
    });

    console.log('=== DEBUG MONTHLY CONTROL ===');
    console.log('Total clientMovements:', clientMovements.length);
    console.log('clientMovements del mes:', monthClientMovements.length);
    console.log('Mes seleccionado:', selectedMonth, 'Año:', selectedYear);
    console.log('clientMovements sample:', clientMovements.slice(0, 3));
    console.log('============================');

    const totalKgIn = inMovements.reduce((sum, m) => sum + (m.weightKg || 0), 0);
    const totalKgOut = outMovements.reduce((sum, m) => sum + (m.weightKg || 0), 0);
    const totalKgOutClients = monthClientMovements.reduce((sum, m) => sum + (m.weightKg || 0), 0);
    
    // Contar movimientos = baldes (1 escaneo = 1 balde)
    const totalBaldesIn = inMovements.length;
    const totalBaldesOut = outMovements.length + monthClientMovements.length;

    const totalRevenue = outMovements.reduce((sum, m) => sum + (m.total || 0), 0) + 
                         monthClientMovements.reduce((sum, m) => sum + (m.total || 0), 0);

    // Top sabores vendidos (incluir salidas generales + clientes)
    const flavorMap = new Map<string, { count: number; kg: number; revenue: number }>();
    
    // Salidas generales
    outMovements.forEach(m => {
      const current = flavorMap.get(m.flavorName) || { count: 0, kg: 0, revenue: 0 };
      current.count += 1;  // Contar baldes
      current.kg += m.weightKg || 0;
      current.revenue += m.total || 0;
      flavorMap.set(m.flavorName, current);
    });

    // Salidas de clientes
    monthClientMovements.forEach(m => {
      const current = flavorMap.get(m.flavorName) || { count: 0, kg: 0, revenue: 0 };
      current.count += 1;  // Contar baldes
      current.kg += m.weightKg || 0;
      current.revenue += m.total || 0;
      flavorMap.set(m.flavorName, current);
    });

    const topFlavors = Array.from(flavorMap.entries())
      .map(([name, data]) => ({
        name,
        kg: data.kg,
        baldes: data.count,  // Usar contador directo
        revenue: data.revenue
      }))
      .sort((a, b) => b.baldes - a.baldes)  // Ordenar por baldes
      .slice(0, 5);

    // Datos diarios
    const daysInMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();
    const dailyData: { day: number; in: number; out: number }[] = [];
    
    for (let day = 1; day <= daysInMonth; day++) {
      const dayMovements = monthMovements.filter(m => {
        const date = new Date(m.createdAt);
        return date.getDate() === day;
      });

      const dayClientMovements = monthClientMovements.filter(m => {
        const date = new Date(m.createdAt);
        return date.getDate() === day;
      });
      
      const dayIn = dayMovements
        .filter(m => m.flow === "in")
        .reduce((sum, m) => sum + (m.weightKg || 0), 0);
      
      const dayOut = dayMovements
        .filter(m => m.flow === "out")
        .reduce((sum, m) => sum + (m.weightKg || 0), 0);

      const dayOutClients = dayClientMovements
        .reduce((sum, m) => sum + (m.weightKg || 0), 0);
      
      dailyData.push({ day, in: dayIn, out: dayOut + dayOutClients });
    }

    // Calcular estadísticas de clientes por día
    const clientStats: {
      clientName: string;
      dailyMovements: { date: string; movements: ClientMovement[] }[];
      total: { baldes: number; kg: number; revenue: number };
    }[] = [];

    clients.forEach(client => {
      const clientMonthMovements = clientMovements.filter(m => {
        const date = new Date(m.createdAt);
        return date.getMonth() === selectedMonth 
          && date.getFullYear() === selectedYear
          && m.clientId === client.id
          && m.flow === 'out';
      });

      if (clientMonthMovements.length === 0) return;

      // Agrupar por fecha
      const dailyMap = new Map<string, ClientMovement[]>();
      
      clientMonthMovements.forEach(m => {
        const dateStr = new Date(m.createdAt).toLocaleDateString('es-AR');
        if (!dailyMap.has(dateStr)) {
          dailyMap.set(dateStr, []);
        }
        dailyMap.get(dateStr)!.push(m);
      });

      const dailyMovements = Array.from(dailyMap.entries())
        .map(([date, movements]) => ({ date, movements }))
        .sort((a, b) => new Date(b.movements[0].createdAt).getTime() - new Date(a.movements[0].createdAt).getTime());

      const total = {
        baldes: clientMonthMovements.length,
        kg: clientMonthMovements.reduce((sum, m) => sum + (m.weightKg || 0), 0),
        revenue: clientMonthMovements.reduce((sum, m) => sum + (m.total || 0), 0)
      };

      clientStats.push({
        clientName: client.name,
        clientId: client.id,
        dailyMovements,
        total
      });
    });

    // Ordenar clientes por mayor facturación
    clientStats.sort((a, b) => b.total.revenue - a.total.revenue);

    // Calcular ventas exportadas por cliente desde pdf_exports_audit
    const clientSales: MonthlyStats['clientSales'] = [];

    clients.forEach(client => {
      const clientExports = pdfExports[client.id] || [];
      
      // Filtrar exports del mes seleccionado que no estén revertidos
      const monthExports = clientExports.filter(exp => {
        const date = new Date(exp.exported_at);
        return date.getMonth() === selectedMonth 
          && date.getFullYear() === selectedYear
          && !exp.is_reverted;
      });

      // Movimientos pendientes (aún no exportados)
      const pendingMovements = clientMovements.filter(m => {
        const date = new Date(m.createdAt);
        return date.getMonth() === selectedMonth 
          && date.getFullYear() === selectedYear
          && m.clientId === client.id
          && m.flow === 'out';
      });

      // Convertir exports a ExportedSale
      const exports: ExportedSale[] = monthExports.map(exp => {
        const movements = exp.exported_movements || [];
        return {
          exportId: exp.id,
          exportedAt: exp.exported_at,
          isReverted: exp.is_reverted,
          movements: movements.map((m: any) => ({
            flavorName: m.flavorName || m.flavor_name,
            barcode: m.barcode,
            weightKg: m.weightKg || m.weight_kg || 0,
            pricePerKg: m.pricePerKg || m.price_per_kg || 0,
            total: m.total || 0
          })),
          total: {
            baldes: movements.length,
            kg: movements.reduce((sum: number, m: any) => sum + (m.weightKg || m.weight_kg || 0), 0),
            revenue: movements.reduce((sum: number, m: any) => sum + (m.total || 0), 0)
          }
        };
      });

      // Calcular totales
      const totalExported = {
        baldes: exports.reduce((sum, e) => sum + e.total.baldes, 0),
        kg: exports.reduce((sum, e) => sum + e.total.kg, 0),
        revenue: exports.reduce((sum, e) => sum + e.total.revenue, 0)
      };

      const totalPending = {
        baldes: pendingMovements.length,
        kg: pendingMovements.reduce((sum, m) => sum + (m.weightKg || 0), 0),
        revenue: pendingMovements.reduce((sum, m) => sum + (m.total || 0), 0)
      };

      // Solo agregar si tiene exports o pendientes
      if (exports.length > 0 || pendingMovements.length > 0) {
        clientSales.push({
          clientName: client.name,
          clientId: client.id,
          exports,
          pendingMovements,
          totalExported,
          totalPending
        });
      }
    });

    // Ordenar por mayor facturación total (exportado + pendiente)
    clientSales.sort((a, b) => 
      (b.totalExported.revenue + b.totalPending.revenue) - 
      (a.totalExported.revenue + a.totalPending.revenue)
    );

    // Agregar baldes "Sin cliente" si existen
    if (outMovements.length > 0) {
      // Agrupar por fecha
      const dailyMap = new Map<string, Movement[]>();
      
      outMovements.forEach(m => {
        const dateStr = new Date(m.createdAt).toLocaleDateString('es-AR');
        if (!dailyMap.has(dateStr)) {
          dailyMap.set(dateStr, []);
        }
        dailyMap.get(dateStr)!.push(m);
      });

      const dailyMovements = Array.from(dailyMap.entries())
        .map(([date, movements]) => ({ 
          date, 
          movements: movements.map(m => ({
            ...m,
            clientId: '',
            status: m.status || 'ok'
          } as ClientMovement))
        }))
        .sort((a, b) => new Date(b.movements[0].createdAt).getTime() - new Date(a.movements[0].createdAt).getTime());

      const total = {
        baldes: outMovements.length,
        kg: outMovements.reduce((sum, m) => sum + (m.weightKg || 0), 0),
        revenue: outMovements.reduce((sum, m) => sum + (m.total || 0), 0)
      };

      clientStats.push({
        clientName: "⚠️ Sin cliente",
        dailyMovements,
        total
      });
    }

    setStats({
      totalBaldesIn,
      totalBaldesOut,
      totalKgIn,
      totalKgOut: totalKgOut + totalKgOutClients,
      totalRevenue,
      topFlavors,
      dailyData,
      clientStats,
      clientSales
    });
  }

  function changeMonth(delta: number) {
    let newMonth = selectedMonth + delta;
    let newYear = selectedYear;

    if (newMonth > 11) {
      newMonth = 0;
      newYear++;
    } else if (newMonth < 0) {
      newMonth = 11;
      newYear--;
    }

    setSelectedMonth(newMonth);
    setSelectedYear(newYear);
  }

  const monthNames = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
  ];

  if (!stats) return <div className="p-4">Cargando...</div>;

  const balance = stats.totalBaldesIn - stats.totalBaldesOut;

  return (
    <div className="space-y-4">
      {/* Selector de mes */}
      <div className="flex items-center justify-between bg-card border border-border rounded-lg p-3">
        <Button variant="secondary" onClick={() => changeMonth(-1)}>
          ← Anterior
        </Button>
        <div className="text-lg font-semibold">
          {monthNames[selectedMonth]} {selectedYear}
        </div>
        <Button variant="secondary" onClick={() => changeMonth(1)}>
          Siguiente →
        </Button>
      </div>

      {/* Resumen general */}
      <div className="rounded-lg border border-border overflow-hidden bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-950 dark:to-purple-950">
        <div className="p-4">
          <h3 className="font-bold text-lg mb-3">📊 Resumen del Mes</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">Total Baldes Entrada</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-green-600">{stats.totalBaldesIn}</div>
                <div className="text-sm text-muted-foreground">{stats.totalKgIn.toFixed(1)} kg</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">Total Baldes Salida</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-red-600">{stats.totalBaldesOut}</div>
                <div className="text-sm text-muted-foreground">{stats.totalKgOut.toFixed(1)} kg</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">Balance Neto</CardTitle>
              </CardHeader>
              <CardContent>
                <div className={`text-3xl font-bold ${balance >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  {balance > 0 ? '+' : ''}{balance}
                </div>
                <div className="text-sm text-muted-foreground">baldes</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">Total Facturado</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-blue-600">${stats.totalRevenue.toLocaleString()}</div>
                <div className="text-sm text-muted-foreground">en ventas</div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Top 5 sabores */}
        <Card>
          <CardHeader>
            <CardTitle>🏆 Top 5 Sabores con Más Salida</CardTitle>
          </CardHeader>
          <CardContent>
            {stats.topFlavors.length === 0 ? (
              <div className="text-muted-foreground text-center py-4">
                No hay ventas registradas este mes
              </div>
            ) : (
              <div className="space-y-3">
                {stats.topFlavors.map((flavor, index) => (
                  <div key={flavor.name} className="flex items-center justify-between border-b pb-2">
                    <div className="flex items-center gap-3">
                      <div className={`font-bold text-xl ${
                        index === 0 ? 'text-yellow-500' :
                        index === 1 ? 'text-gray-400' :
                        index === 2 ? 'text-orange-600' :
                        'text-muted-foreground'
                      }`}>
                        #{index + 1}
                      </div>
                      <div>
                        <div className="font-medium">{flavor.name}</div>
                        <div className="text-sm text-muted-foreground">
                          {flavor.baldes} baldes ({flavor.kg.toFixed(1)} kg)
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-semibold text-green-600">
                        ${flavor.revenue.toLocaleString()}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Gráfico simple de barras */}
        <Card>
          <CardHeader>
            <CardTitle>📈 Movimientos Diarios</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 max-h-[300px] overflow-auto">
              {stats.dailyData.filter(d => d.in > 0 || d.out > 0).length === 0 ? (
                <div className="text-muted-foreground text-center py-4">
                  No hay movimientos registrados este mes
                </div>
              ) : (
                stats.dailyData
                  .filter(d => d.in > 0 || d.out > 0)
                  .map(d => (
                    <div key={d.day} className="space-y-1">
                      <div className="text-xs text-muted-foreground">Día {d.day}</div>
                      <div className="flex gap-2 items-center">
                        <div className="w-20 text-xs text-right text-green-600">
                          {d.in > 0 ? `+${d.in.toFixed(1)} kg` : ''}
                        </div>
                        <div className="flex-1 h-6 bg-gray-200 dark:bg-gray-800 rounded-full overflow-hidden flex">
                          <div 
                            className="bg-green-500 h-full" 
                            style={{ width: `${(d.in / Math.max(d.in, d.out)) * 50}%` }}
                          />
                          <div 
                            className="bg-red-500 h-full" 
                            style={{ width: `${(d.out / Math.max(d.in, d.out)) * 50}%` }}
                          />
                        </div>
                        <div className="w-20 text-xs text-left text-red-600">
                          {d.out > 0 ? `-${d.out.toFixed(1)} kg` : ''}
                        </div>
                      </div>
                    </div>
                  ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Ventas por Cliente - Muestra ventas exportadas + pendientes */}
      <Card>
        <CardHeader>
          <CardTitle>👥 Ventas por Cliente</CardTitle>
        </CardHeader>
        <CardContent>
          {!stats.clientSales || stats.clientSales.length === 0 ? (
            <div className="text-muted-foreground text-center py-8">
              No hay ventas de clientes registradas este mes
            </div>
          ) : (
            <div className="space-y-3">
              {stats.clientSales.map((client) => {
                const isExpanded = expandedClients.has(client.clientName);
                const totalBaldes = client.totalExported.baldes + client.totalPending.baldes;
                const totalKg = client.totalExported.kg + client.totalPending.kg;
                const totalRevenue = client.totalExported.revenue + client.totalPending.revenue;
                
                return (
                  <div 
                    key={client.clientName} 
                    className="border rounded-lg overflow-hidden"
                  >
                    {/* Header del cliente (clickeable) */}
                    <div 
                      className="flex items-center justify-between p-4 cursor-pointer hover:bg-accent/50 transition"
                      onClick={() => {
                        const newExpanded = new Set(expandedClients);
                        if (isExpanded) {
                          newExpanded.delete(client.clientName);
                        } else {
                          newExpanded.add(client.clientName);
                        }
                        setExpandedClients(newExpanded);
                      }}
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-xl">{isExpanded ? "▼" : "▶"}</span>
                        <h4 className="font-bold text-lg">
                          {client.clientName}
                        </h4>
                        {client.pendingMovements.length > 0 && (
                          <span className="bg-yellow-500 text-white text-xs px-2 py-1 rounded-full">
                            {client.pendingMovements.length} pendientes
                          </span>
                        )}
                      </div>
                      <div className="text-right">
                        <div className="text-sm text-muted-foreground">Total del mes</div>
                        <div className="flex gap-4 items-center">
                          <span className="font-semibold">{totalBaldes} baldes</span>
                          <span className="font-semibold">{totalKg.toFixed(1)} kg</span>
                          <span className="font-semibold text-green-600">
                            ${totalRevenue.toLocaleString()}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Detalle expandible */}
                    {isExpanded && (
                      <div className="border-t bg-card/50">
                        <div className="p-4 space-y-4">
                          
                          {/* Movimientos pendientes (aún no exportados) */}
                          {client.pendingMovements.length > 0 && (
                            <div className="bg-yellow-50 dark:bg-yellow-950 border border-yellow-400 rounded-lg p-3">
                              <div className="font-semibold text-yellow-700 dark:text-yellow-300 mb-2">
                                ⏳ Pendientes de exportar ({client.pendingMovements.length} baldes)
                              </div>
                              <div className="space-y-1">
                                {client.pendingMovements.map((m, idx) => (
                                  <div key={idx} className="flex justify-between text-sm bg-white dark:bg-gray-800 rounded p-2">
                                    <span>{m.flavorName}</span>
                                    <span>{m.weightKg?.toFixed(3)} kg • ${m.total?.toLocaleString()}</span>
                                  </div>
                                ))}
                              </div>
                              <div className="mt-2 text-right text-sm font-semibold text-yellow-700 dark:text-yellow-300">
                                Subtotal: ${client.totalPending.revenue.toLocaleString()}
                              </div>
                            </div>
                          )}

                          {/* Ventas exportadas (historial) */}
                          {client.exports.length > 0 && (
                            <div>
                              <div className="font-semibold text-green-700 dark:text-green-300 mb-2">
                                ✅ Ventas exportadas ({client.exports.length} exportaciones)
                              </div>
                              <div className="space-y-3">
                                {client.exports.map((exp) => (
                                  <div key={exp.exportId} className="bg-green-50 dark:bg-green-950 border border-green-400 rounded-lg p-3">
                                    <div className="flex justify-between items-center mb-2">
                                      <div className="font-semibold text-sm">
                                        📅 {new Date(exp.exportedAt).toLocaleDateString('es-AR')} - {new Date(exp.exportedAt).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <span className="text-sm">
                                          {exp.total.baldes} baldes • {exp.total.kg.toFixed(1)} kg • 
                                          <span className="text-green-600 font-semibold ml-1">
                                            ${exp.total.revenue.toLocaleString()}
                                          </span>
                                        </span>
                                        <Button
                                          size="sm"
                                          className="bg-green-600 hover:bg-green-700"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleRevertPdfExport(exp.exportId, client.clientId);
                                          }}
                                          disabled={isLoading}
                                          title="Recuperar esta exportación"
                                        >
                                          ↩️ Recuperar
                                        </Button>
                                        <Button
                                          size="sm"
                                           className="bg-red-600 hover:bg-red-700"
                                          variant="destructive"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleDeletePdfExport(exp.exportId);
                                          }}
                                          disabled={isLoading}
                                          title="Eliminar definitivamente esta exportación"
                                        >
                                          🗑️ Eliminar
                                        </Button>
                                      </div>
                                    </div>
                                    
                                    {/* Detalle de movimientos exportados */}
                                    <div className="space-y-1 pl-4">
                                      {exp.movements.map((m, idx) => (
                                        <div key={idx} className="flex justify-between text-sm bg-white dark:bg-gray-800 rounded p-2">
                                          <span>{m.flavorName}</span>
                                          <span className="text-muted-foreground">
                                            {m.weightKg?.toFixed(3)} kg • ${m.total?.toLocaleString()}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Resumen del cliente */}
                          <div className="border-t pt-3 mt-3">
                            <div className="flex justify-between text-sm">
                              <span>Total exportado:</span>
                              <span className="font-semibold text-green-600">
                                {client.totalExported.baldes} baldes • {client.totalExported.kg.toFixed(1)} kg • ${client.totalExported.revenue.toLocaleString()}
                              </span>
                            </div>
                            {client.totalPending.baldes > 0 && (
                              <div className="flex justify-between text-sm">
                                <span>Pendiente:</span>
                                <span className="font-semibold text-yellow-600">
                                  {client.totalPending.baldes} baldes • {client.totalPending.kg.toFixed(1)} kg • ${client.totalPending.revenue.toLocaleString()}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Diálogo de confirmación */}
      <ConfirmDialog
        open={confirmDialog.open}
        title={confirmDialog.title}
        description={confirmDialog.description}
        onConfirm={confirmDialog.onConfirm}
        onCancel={() => setConfirmDialog(d => ({ ...d, open: false }))}
        confirmLabel={confirmDialog.confirmLabel || "Confirmar"}
        cancelLabel="Cancelar"
      />
    </div>
  );
}
