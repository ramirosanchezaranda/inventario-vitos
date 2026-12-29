import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { CollapsibleCard } from "./ui/CollapsibleCard";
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
  trendingFlavors?: { name: string; baldesFirstHalf: number; baldesSecondHalf: number; pctIncrease: number }[];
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
  // Nuevas métricas basadas en exportaciones
  exportedSummary?: { baldes: number; kg: number; revenue: number };
  topExportClients?: { clientName: string; clientId: string; baldes: number; kg: number; revenue: number }[];
  avgTicketClients?: { clientName: string; clientId: string; baldes: number; avgTicket: number }[];
  inventoryRotation?: { name: string; stockIn: number; sold: number; rotationRate: number }[];
  clientFrequency?: { range: string; count: number }[];
  demandPrediction?: { name: string; dailyAvg: number; projection5Days: number }[];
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
    console.log('monthClientMovements sample:', monthClientMovements.slice(0,3));
    console.log('============================');

    const totalKgIn = inMovements.reduce((sum, m) => sum + (m.weightKg || 0), 0);
    const totalKgOut = outMovements.reduce((sum, m) => sum + (m.weightKg || 0), 0);
    const totalKgOutClients = monthClientMovements.reduce((sum, m) => sum + (m.weightKg || 0), 0);
    
    // Contar movimientos = baldes (1 escaneo = 1 balde)
    // Corregir: no mostrar 1 en salida ni -1 en neto si no hay movimientos reales
    const totalBaldesIn = inMovements.length > 0 ? inMovements.length : 0;
    const totalBaldesOut = outMovements.length + monthClientMovements.length > 0 ? outMovements.length + monthClientMovements.length : 0;

    const totalRevenue = outMovements.reduce((sum, m) => sum + (m.total || 0), 0) + 
                         monthClientMovements.reduce((sum, m) => sum + (m.total || 0), 0);

    // Top sabores vendidos basados SOLO en ventas por cliente (monthClientMovements)
    const flavorMap = new Map<string, { count: number; kg: number; revenue: number }>();
    monthClientMovements.forEach(m => {
      const current = flavorMap.get(m.flavorName) || { count: 0, kg: 0, revenue: 0 };
      current.count += 1;  // Contar baldes (1 movimiento = 1 balde)
      current.kg += m.weightKg || 0;
      current.revenue += m.total || 0;
      flavorMap.set(m.flavorName, current);
    });
    console.log('flavorMap size (topFlavors):', flavorMap.size);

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
      // Basar movimientos diarios en ventas por cliente
      const dayClientMovements = monthClientMovements.filter(m => {
        const date = new Date(m.createdAt);
        return date.getDate() === day;
      });
      const dayOutClientsKg = dayClientMovements.reduce((sum, m) => sum + (m.weightKg || 0), 0);
      // Para este panel, 'in' lo dejamos 0 y 'out' representa kg vendidos por clientes
      dailyData.push({ day, in: 0, out: dayOutClientsKg });
    }
    console.log('dailyData non-zero days:', dailyData.filter(d => d.in > 0 || d.out > 0).length);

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
            total: m.total || 0,
            esBaldeViejo: m.esBaldeViejo || false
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

    // --- Cálculo de tendencias de sabores dentro del mes (previsión) ---
    const midDay = Math.ceil(daysInMonth / 2);
    const firstHalfMap = new Map<string, number>();
    const secondHalfMap = new Map<string, number>();

    monthClientMovements.forEach(m => {
      const day = new Date(m.createdAt).getDate();
      const map = day <= midDay ? firstHalfMap : secondHalfMap;
      map.set(m.flavorName, (map.get(m.flavorName) || 0) + 1);
    });

    const flavorKeys = new Set<string>([...firstHalfMap.keys(), ...secondHalfMap.keys()]);
    const trendingFlavors = Array.from(flavorKeys).map(name => {
      const first = firstHalfMap.get(name) || 0;
      const second = secondHalfMap.get(name) || 0;
      const pct = first === 0 ? (second > 0 ? 999 : 0) : ((second - first) / first) * 100;
      return { name, baldesFirstHalf: first, baldesSecondHalf: second, pctIncrease: pct };
    })
      .sort((a, b) => b.pctIncrease - a.pctIncrease || b.baldesSecondHalf - a.baldesSecondHalf)
      .slice(0, 5);

    // --- Nuevas métricas basadas en exportaciones ---
    // Resumen total exportado (sumando todos los clientes)
    const exportedSummary = clientSales.reduce((acc, c) => {
      acc.baldes += c.totalExported.baldes;
      acc.kg += c.totalExported.kg;
      acc.revenue += c.totalExported.revenue;
      return acc;
    }, { baldes: 0, kg: 0, revenue: 0 });

    // Top clientes por facturación exportada
    const topExportClients = clientSales
      .map(c => ({ clientName: c.clientName, clientId: c.clientId, baldes: c.totalExported.baldes, kg: c.totalExported.kg, revenue: c.totalExported.revenue }))
      .filter(c => c.baldes > 0)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    // Clientes con mayor ticket promedio (revenue / baldes), mínimo 3 baldes
    const avgTicketClients = clientSales
      .map(c => ({ clientName: c.clientName, clientId: c.clientId, baldes: c.totalExported.baldes, avgTicket: c.totalExported.baldes > 0 ? c.totalExported.revenue / c.totalExported.baldes : 0 }))
      .filter(c => c.baldes >= 3)
      .sort((a, b) => b.avgTicket - a.avgTicket)
      .slice(0, 5);

    // --- Rotación de inventario por gusto (solo ventas exportadas por cliente del mes) ---
    // Usar solo movimientos exportados
    const exportedMovements = clientSales.flatMap(c => c.exports.flatMap(e => e.movements));
    const rotationMap = new Map<string, number>();
    exportedMovements.forEach(m => {
      rotationMap.set(m.flavorName, (rotationMap.get(m.flavorName) || 0) + (m.weightKg || 0));
    });
    const inventoryRotation = Array.from(rotationMap.entries())
      .map(([name, sold]) => ({ name, sold, rotationRate: 1 }))
      .sort((a, b) => b.sold - a.sold);

    // --- Frecuencia de pedidos por cliente (solo ventas exportadas por cliente del mes) ---
    const clientExportCount = clientSales.map(c => c.exports.length);
    const frequencyRanges = [
      { range: '1-2', min: 1, max: 2 },
      { range: '3-5', min: 3, max: 5 },
      { range: '6-10', min: 6, max: 10 },
      { range: '11+', min: 11, max: Infinity }
    ];
    const clientFrequency = frequencyRanges.map(r => ({
      range: r.range,
      count: clientExportCount.filter(count => count >= r.min && count <= r.max).length
    }));

    // --- Predicción de demanda por gusto (solo ventas exportadas por cliente del mes) ---
    const demandPrediction: { name: string; dailyAvg: number; projection5Days: number }[] = [];
    const flavorDailySales = new Map<string, number[]>();
    exportedMovements.forEach(m => {
      const day = new Date(m.exportedAt || m.createdAt).getDate();
      if (!flavorDailySales.has(m.flavorName)) {
        flavorDailySales.set(m.flavorName, new Array(daysInMonth).fill(0));
      }
      flavorDailySales.get(m.flavorName)![day - 1] += m.weightKg || 0;
    });

    flavorDailySales.forEach((dailyKg, name) => {
      const totalSold = dailyKg.reduce((sum, kg) => sum + kg, 0);
      const dailyAvg = totalSold / daysInMonth;
      const projection5Days = dailyAvg * 5;
      demandPrediction.push({ name, dailyAvg, projection5Days });
    });
    demandPrediction.sort((a, b) => b.projection5Days - a.projection5Days).slice(0, 5);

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
      clientSales,
      exportedSummary,
      topExportClients,
      avgTicketClients,
      trendingFlavors,
      inventoryRotation,
      clientFrequency,
      demandPrediction,
      pdfExports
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
        <Button variant="secondary" className="px-3 sm:px-6" aria-label="Mes anterior" onClick={() => changeMonth(-1)}>
          ← <span className="hidden sm:inline sm:ml-1">Anterior</span>
        </Button>
        <div className="text-lg font-semibold">
          {monthNames[selectedMonth]} {selectedYear}
        </div>
        <Button variant="secondary" className="px-3 sm:px-6" aria-label="Mes siguiente" onClick={() => changeMonth(1)}>
          <span className="hidden sm:inline sm:mr-1">Siguiente</span> →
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
                <div className="text-2xl sm:text-3xl md:text-4xl font-bold text-green-600">{stats.totalBaldesIn}</div>
                <div className="text-sm text-muted-foreground">{stats.totalKgIn.toFixed(1)} kg</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">Total Baldes Salida</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl sm:text-3xl md:text-4xl font-bold text-red-600">{stats.totalBaldesOut}</div>
                <div className="text-sm text-muted-foreground">{stats.totalKgOut.toFixed(1)} kg</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">Balance Neto</CardTitle>
              </CardHeader>
              <CardContent>
                <div className={`text-2xl sm:text-3xl md:text-4xl font-bold ${balance >= 0 ? 'text-green-600' : 'text-red-600'}`}>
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
                <div className="text-2xl sm:text-3xl md:text-4xl font-bold text-blue-600">${stats.totalRevenue.toLocaleString()}</div>
                <div className="text-sm text-muted-foreground">en ventas</div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      {/* Nuevas cards de análisis */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <CollapsibleCard title="Rotación de Inventario por Gusto">
          <div className="text-sm text-muted-foreground">Tasa de rotación (ventas/stock inicial)</div>
          {(!stats.inventoryRotation || stats.inventoryRotation.length === 0) ? (
            <div className="text-muted-foreground text-center py-4">No hay datos de inventario</div>
          ) : (
            <div className="space-y-2">
              {stats.inventoryRotation.slice(0, 5).map(r => (
                <div key={r.name} className="flex items-center justify-between">
                  <div className="font-medium truncate max-w-[45%]">{r.name}</div>
                  <div className="text-right">
                    <div className="text-sm text-muted-foreground">{(r.sold ?? 0).toFixed(1)}kg</div>
                    <div className={`font-semibold ${r.rotationRate > 1 ? 'text-green-600' : r.rotationRate > 0.5 ? 'text-amber-600' : 'text-red-600'}`}>
                      {(r.rotationRate ?? 1).toFixed(2)}x
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CollapsibleCard>

        <CollapsibleCard title="Frecuencia de Pedidos por Cliente">
          <div className="text-sm text-muted-foreground">Distribución de pedidos mensuales</div>
          {(!stats.clientFrequency || stats.clientFrequency.every(f => f.count === 0)) ? (
            <div className="text-muted-foreground text-center py-4">No hay pedidos este mes</div>
          ) : (
            <div className="space-y-2">
              {stats.clientFrequency.slice(0, 5).map(f => (
                <div key={f.range} className="flex items-center justify-between">
                  <div className="font-medium">{f.range} pedidos</div>
                  <div className="text-right">
                    <div className="font-semibold text-blue-600">{f.count} clientes</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CollapsibleCard>

        <CollapsibleCard title="Predicción de Demanda por Gusto">
          <div className="text-sm text-muted-foreground">Proyección para los próximos 5 días</div>
          {(!stats.demandPrediction || stats.demandPrediction.length === 0) ? (
            <div className="text-muted-foreground text-center py-4">No hay datos para predecir</div>
          ) : (
            <div className="space-y-2">
              {stats.demandPrediction.slice(0, 5).map(p => (
                <div key={p.name} className="flex items-center justify-between">
                  <div className="font-medium truncate max-w-[45%]">{p.name}</div>
                  <div className="text-right">
                    <div className="text-sm text-muted-foreground">{(p.dailyAvg ?? 0).toFixed(1)}kg/día</div>
                    <div className="font-semibold text-orange-600">{(p.projection5Days ?? 0).toFixed(1)}kg</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CollapsibleCard>
      </div>

          {/* Cards de Top Flavors y Movimientos Diarios removidas */}

      {/* Ventas por Cliente - Muestra ventas exportadas + pendientes */}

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
                        <h4 className="font-bold text-lg truncate max-w-[100%]">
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
                                          <span className="truncate max-w-[60%]">{m.flavorName}</span>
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
