import { useEffect, useState, useMemo, Fragment, useRef } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Card } from "./ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
import { toast } from "./ui/sonner";
import { ConfirmDialog } from "./ui/confirm-dialog";
import type { Client, ClientMovement, Flavor } from "../lib/types";
import {
  createClient,
  deleteClient,
  getClientPdfData,
  getClientStockData,
  listClientMovements,
  listClients,
  updateClientName,
  voidClientMovement,
  deleteClientFlavorMovements,
  deleteAllClientMovements,
  createPdfExportAudit,
  updateClientMovementPrice
} from "../lib/db";
import { fmtTime } from "../lib/utils";
import jsPDF from "jspdf";
import MovementsTable from "./MovementsTable";
import type { Movement, StockItem } from "../lib/types";

type Props = {
  rows: Movement[];
  onVoid: (id: string, fromClientMovements?: boolean) => void;
  selectedClient?: Client | null;
  onClientSelect?: (client: Client | null) => void;
  allClientMovements?: ClientMovement[];
  refreshTrigger?: number;
  allFlavors?: Flavor[];
  inflowRows?: Movement[];
};

type SortField = "flavorName" | "plu" | "countOut" | "totalOut" | "averagePricePerKgOut" | "totalPrice" | "createdAt";
type SortDirection = "asc" | "desc";

type MovementSortField = "createdAt" | "flavorName" | "weightKg" | "pricePerKg" | "total";

const getBaldeColor = (count: number) => {
  if (count <= 2) return "text-red-600";
  if (count <= 4) return "text-yellow-600";
  return "text-green-600";
};

export default function OutflowWithClients({ rows, onVoid, selectedClient, onClientSelect, allClientMovements = [], refreshTrigger, allFlavors = [], inflowRows = [] }: Props) {
  const [clients, setClients] = useState<Client[]>([]);
  const [newClientName, setNewClientName] = useState("");
  const [clientMovements, setClientMovements] = useState<ClientMovement[]>([]);
  const [clientStockData, setClientStockData] = useState<StockItem[]>([]);
  const [editingClientId, setEditingClientId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  
  // Estados para edición de precio
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [editingPriceValue, setEditingPriceValue] = useState<string>("");
  
  // Estados de ordenamiento para tabla de gustos
  const [sortField, setSortField] = useState<SortField>("flavorName");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  
  // Estados de ordenamiento para tabla de movimientos
  const [movementSortField, setMovementSortField] = useState<MovementSortField>("createdAt");
  const [movementSortDirection, setMovementSortDirection] = useState<SortDirection>("desc");
  
  // Estados de ordenamiento para tabla de totales (todos los clientes)
  const [totalsSortField, setTotalsSortField] = useState<MovementSortField>("createdAt");
  const [totalsSortDirection, setTotalsSortDirection] = useState<SortDirection>("desc");

  // Estado para expandir/colapsar gustos
  const [expandedFlavors, setExpandedFlavors] = useState<Set<string>>(new Set());
  
  // Estado para mostrar/ocultar gustos sin salida
  const [showUnsoldFlavors, setShowUnsoldFlavors] = useState(false);

  // Estados para diálogos de confirmación
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    title: string;
    description: string;
    variant?: "default" | "destructive";
    onConfirm: () => void;
  }>({ open: false, title: "", description: "", onConfirm: () => {} });

  // Ref para tener siempre el cliente actual (evita problemas de closure)
  const selectedClientRef = useRef<Client | null>(selectedClient);
  
  // Actualizar ref cuando cambia el cliente
  useEffect(() => {
    selectedClientRef.current = selectedClient;
    console.log('🔄 Ref actualizada:', selectedClient?.name || 'ninguno');
  }, [selectedClient]);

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

  const handleMovementSort = (field: MovementSortField) => {
    if (movementSortField === field) {
      setMovementSortDirection(movementSortDirection === "asc" ? "desc" : "asc");
    } else {
      setMovementSortField(field);
      setMovementSortDirection("asc");
    }
  };

  const handleTotalsSort = (field: MovementSortField) => {
    if (totalsSortField === field) {
      setTotalsSortDirection(totalsSortDirection === "asc" ? "desc" : "asc");
    } else {
      setTotalsSortField(field);
      setTotalsSortDirection("asc");
    }
  };

  const SortIcon = ({ field, currentField, direction }: { field: string; currentField: string; direction: SortDirection }) => {
    if (currentField !== field) return <span className="text-muted-foreground ml-1">↕</span>;
    return <span className="ml-1">{direction === "asc" ? "↑" : "↓"}</span>;
  };

  // Ordenar datos de gustos
  const sortedStockData = useMemo(() => {
    return [...clientStockData].sort((a, b) => {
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
        case "countOut":
          aVal = a.countOut;
          bVal = b.countOut;
          break;
        case "totalOut":
          aVal = a.totalOut;
          bVal = b.totalOut;
          break;
        case "averagePricePerKgOut":
          aVal = a.averagePricePerKgOut || 0;
          bVal = b.averagePricePerKgOut || 0;
          break;
        case "totalPrice":
          aVal = a.totalOut * (a.averagePricePerKgOut || 0);
          bVal = b.totalOut * (b.averagePricePerKgOut || 0);
          break;
        case "createdAt":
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
  }, [clientStockData, sortField, sortDirection]);

  // Agrupar movimientos por gusto
  const groupedClientMovements = useMemo(() => {
    const groups = new Map<string, ClientMovement[]>();
    
    clientMovements.forEach(movement => {
      if (!groups.has(movement.flavorName)) {
        groups.set(movement.flavorName, []);
      }
      groups.get(movement.flavorName)!.push(movement);
    });

    // Ordenar movimientos dentro de cada grupo
    groups.forEach((movements) => {
      movements.sort((a, b) => {
        let aVal: any = a[movementSortField];
        let bVal: any = b[movementSortField];

        if (movementSortField === "createdAt") {
          aVal = new Date(a.createdAt).getTime();
          bVal = new Date(b.createdAt).getTime();
        }

        if (aVal == null) return 1;
        if (bVal == null) return -1;

        if (aVal < bVal) return movementSortDirection === "asc" ? -1 : 1;
        if (aVal > bVal) return movementSortDirection === "asc" ? 1 : -1;
        return 0;
      });
    });

    // Convertir a array y ordenar grupos por nombre de gusto
    return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [clientMovements, movementSortField, movementSortDirection]);

  // Ordenar totales de todos los clientes
  const sortedAllClientMovements = useMemo(() => {
    return [...allClientMovements].sort((a, b) => {
      let aVal: any = a[totalsSortField];
      let bVal: any = b[totalsSortField];

      if (totalsSortField === "createdAt") {
        aVal = new Date(a.createdAt).getTime();
        bVal = new Date(b.createdAt).getTime();
      }

      if (aVal == null) return 1;
      if (bVal == null) return -1;

      if (aVal < bVal) return totalsSortDirection === "asc" ? -1 : 1;
      if (aVal > bVal) return totalsSortDirection === "asc" ? 1 : -1;
      return 0;
    });
  }, [allClientMovements, totalsSortField, totalsSortDirection]);

  // Calcular gustos que tienen entrada pero NO tienen salida (ni general ni clientes)
  // Calcular baldes sin salida por gusto
  const unsoldBuckets = useMemo(() => {
    // Agrupar movimientos de entrada por gusto
    const inflowByFlavor = new Map();
    inflowRows.filter(r => r.status === "ok").forEach(r => {
      if (!inflowByFlavor.has(r.flavorName)) inflowByFlavor.set(r.flavorName, []);
      inflowByFlavor.get(r.flavorName).push(r);
    });
    // Agrupar movimientos de salida (general y clientes) por gusto
    const outflowBarcodes = new Set([
      ...rows.filter(r => r.status === "ok").map(r => r.barcode),
      ...allClientMovements.filter(m => m.status === "ok").map(m => m.barcode)
    ]);
    // Para cada gusto, contar baldes de entrada que no tienen salida
    return allFlavors.map(f => {
      const inflows = inflowByFlavor.get(f.name) || [];
      const unsold = inflows.filter(r => !outflowBarcodes.has(r.barcode));
      return {
        flavor: f,
        count: unsold.length
      };
    }).filter(item => item.count > 0);
  }, [inflowRows, rows, allClientMovements, allFlavors]);

  async function refreshClients() {
    try {
      const c = await listClients();
      setClients(c);
    } catch (e) {
      toast("Error al cargar clientes");
      console.error(e);
    }
  }

  async function refreshClientData(clientId: string) {
    try {
      const m = await listClientMovements(clientId, 250);
      setClientMovements(m);
      const stock = await getClientStockData(clientId);
      setClientStockData(stock);
    } catch (e) {
      toast("Error al cargar datos del cliente");
      console.error(e);
    }
  }

  useEffect(() => {
    refreshClients();
  }, []);

  useEffect(() => {
    if (selectedClient) {
      refreshClientData(selectedClient.id);
    }
  }, [selectedClient, refreshTrigger]);

  async function handleCreateClient() {
    if (!newClientName.trim()) {
      toast("El nombre del cliente no puede estar vacío");
      return;
    }

    try {
      setIsLoading(true);
      const newClient = await createClient(newClientName.trim());
      setClients([...clients, newClient]);
      setNewClientName("");
      toast(`Cliente "${newClient.name}" creado`);
    } catch (e: any) {
      if (e.message.includes("duplicate key") || e.code === "23505") {
        toast("El nombre del cliente ya existe");
      } else {
        toast("Error al crear cliente");
      }
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  }

  async function handleDeleteClient(client: Client) {
    setConfirmDialog({
      open: true,
      title: "Eliminar cliente",
      description: `¿Eliminar cliente "${client.name}" y todos sus movimientos?`,
      variant: "destructive",
      onConfirm: async () => {
        setConfirmDialog(d => ({ ...d, open: false }));
        try {
          setIsLoading(true);
          await deleteClient(client.id);
          setClients(clients.filter(c => c.id !== client.id));
          if (selectedClient?.id === client.id) {
            onClientSelect?.(null);
            setClientMovements([]);
            setClientStockData([]);
          }
          toast(`Cliente "${client.name}" eliminado`);
        } catch (e) {
          toast("Error al eliminar cliente");
          console.error(e);
        } finally {
          setIsLoading(false);
        }
      }
    });
  }

  async function handleUpdateClientName(clientId: string, newName: string) {
    if (!newName.trim()) {
      toast("El nombre no puede estar vacío");
      return;
    }

    try {
      setIsLoading(true);
      const updated = await updateClientName(clientId, newName.trim());
      setClients(clients.map(c => c.id === clientId ? updated : c));
      if (selectedClient?.id === clientId) {
        onClientSelect?.(updated);
      }
      setEditingClientId(null);
      toast("Nombre actualizado");
    } catch (e: any) {
      if (e.message.includes("duplicate key") || e.code === "23505") {
        toast("El nombre ya existe");
      } else {
        toast("Error al actualizar nombre");
      }
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  }

  async function handleVoidMovement(movementId: string) {
    try {
      setIsLoading(true);
      await onVoid(movementId, true);
      if (selectedClient) {
        await refreshClientData(selectedClient.id);
      }
      toast("Movimiento eliminado");
    } catch (e) {
      toast("Error al eliminar movimiento");
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  }

  async function handleUpdatePrice(movementId: string, newPricePerKg: number) {
    // Validación de precio
    if (isNaN(newPricePerKg) || newPricePerKg <= 0) {
      toast("Precio inválido", { description: "El precio debe ser mayor a 0" });
      return;
    }
    
    try {
      setIsLoading(true);
      await updateClientMovementPrice(movementId, newPricePerKg);
      if (selectedClient) {
        await refreshClientData(selectedClient.id);
      }
      toast("Precio actualizado");
    } catch (e) {
      toast("Error al actualizar precio");
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  }

  async function handleDeleteFlavorMovements(flavorName: string) {
    if (!selectedClient) return;
    
    setConfirmDialog({
      open: true,
      title: "Eliminar gusto",
      description: `¿Eliminar todos los movimientos de "${flavorName}" para este cliente?`,
      variant: "destructive",
      onConfirm: async () => {
        setConfirmDialog(d => ({ ...d, open: false }));
        try {
          setIsLoading(true);
          const count = await deleteClientFlavorMovements(selectedClient.id, flavorName);
          await refreshClientData(selectedClient.id);
          toast("Gusto eliminado", { description: `${count} movimientos eliminados.` });
        } catch (e) {
          toast("Error al eliminar gusto");
          console.error(e);
        } finally {
          setIsLoading(false);
        }
      }
    });
  }

  async function handleExportAllOutflows() {
    if (allClientMovements.length === 0) {
      toast("No hay salidas para exportar");
      return;
    }

    try {
      setIsLoading(true);
      const pdf = new jsPDF("l", "mm", "a4");
      const pageHeight = pdf.internal.pageSize.getHeight();
      const pageWidth = pdf.internal.pageSize.getWidth();
      const margin = 10;
      const lineHeight = 7;
      let y = margin + 10;

      // Encabezado
      pdf.setFontSize(16);
      pdf.text("Total de Salidas (Todos los Clientes)", margin, margin + 5);

      pdf.setFontSize(10);
      pdf.text(`Generado: ${new Date().toLocaleString()}`, pageWidth - margin - 50, margin + 5);

      // Tabla
      pdf.setFontSize(9);
      const columns = ["Hora", "Cliente", "Gusto", "Kg", "$/kg", "Total"];
      const colWidths = [25, 50, 55, 18, 18, 20];
      let startX = margin;

      // Encabezados de tabla
      pdf.setFont("helvetica", "bold");
      for (let i = 0; i < columns.length; i++) {
        pdf.text(columns[i]!, startX, y);
        startX += colWidths[i]!;
      }
      y += lineHeight;
      pdf.setFont("helvetica", "normal");

      // Calcular totales
      const totalBaldes = allClientMovements.length;
      const totalKg = allClientMovements.reduce((sum, m) => sum + (m.weightKg || 0), 0);
      const totalVenta = allClientMovements.reduce((sum, m) => sum + (m.total || 0), 0);

      // Ordenar por fecha descendente
      const sortedMovements = [...allClientMovements].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );

      // Obtener nombres de clientes
      const clientNames = new Map<string, string>();
      for (const c of clients) {
        clientNames.set(c.id, c.name);
      }

      // Datos
      for (const m of sortedMovements) {
        if (y + lineHeight > pageHeight - margin - 30) {
          pdf.addPage();
          y = margin;
          pdf.setFont("helvetica", "bold");
          startX = margin;
          for (let i = 0; i < columns.length; i++) {
            pdf.text(columns[i]!, startX, y);
            startX += colWidths[i]!;
          }
          y += lineHeight;
          pdf.setFont("helvetica", "normal");
        }

        startX = margin;
        pdf.text(fmtTime(m.createdAt), startX, y);
        startX += colWidths[0]!;
        pdf.text((clientNames.get(m.clientId) || "—").substring(0, 20), startX, y);
        startX += colWidths[1]!;
        pdf.text(m.flavorName.substring(0, 20), startX, y);
        startX += colWidths[2]!;
        pdf.text(m.weightKg?.toFixed(3) || "—", startX, y);
        startX += colWidths[3]!;
        pdf.text(m.pricePerKg ? `$${m.pricePerKg}` : "—", startX, y);
        startX += colWidths[4]!;
        pdf.text(m.total ? `$${m.total}` : "—", startX, y);

        y += lineHeight;
      }

      // Agregar línea separadora y totales
      y += lineHeight;
      pdf.setDrawColor(0);
      pdf.line(margin, y, pageWidth - margin, y);
      y += lineHeight;

      // Fila de totales
      pdf.setFont("helvetica", "bold");
      y += 2;
      pdf.text(`Total Baldes: ${totalBaldes}`, margin, y);
      y += lineHeight;
      pdf.text(`Total Kg: ${totalKg.toFixed(3)}`, margin, y);
      y += lineHeight;
      pdf.text(`Total $: $${totalVenta.toLocaleString()}`, margin, y);

      pdf.save(`total_salidas_${new Date().toISOString().split('T')[0]}.pdf`);
      toast("PDF exportado");
    } catch (e) {
      toast("Error al exportar PDF");
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  }

  async function handleExportPdf() {
    if (!selectedClient) return;

    try {
      setIsLoading(true);
      const movements = await getClientPdfData(selectedClient.id);

      if (movements.length === 0) {
        toast("No hay movimientos para exportar");
        return;
      }

      const pdf = new jsPDF("l", "mm", "a4");
      const pageHeight = pdf.internal.pageSize.getHeight();
      const pageWidth = pdf.internal.pageSize.getWidth();
      const margin = 10;
      const lineHeight = 7;
      let y = margin + 10;

      // Encabezado
      pdf.setFontSize(16);
      pdf.text(`Cliente: ${selectedClient.name}`, margin, margin + 5);

      pdf.setFontSize(10);
      pdf.text(`Generado: ${new Date().toLocaleString()}`, pageWidth - margin - 50, margin + 5);

      // Tabla
      pdf.setFontSize(9);
      const columns = ["Hora", "Gusto", "Kg", "$/kg", "Total", "Baldes"];
      const colWidths = [20, 60, 15, 15, 15, 40];
      let startX = margin;

      // Encabezados de tabla
      pdf.setFont("helvetica", "bold");
      for (let i = 0; i < columns.length; i++) {
        pdf.text(columns[i]!, startX, y);
        startX += colWidths[i]!;
      }
      y += lineHeight;
      pdf.setFont("helvetica", "normal");

      // Datos
      for (const m of movements) {
        if (y + lineHeight > pageHeight - margin) {
          pdf.addPage();
          y = margin;
          pdf.setFont("helvetica", "bold");
          startX = margin;
          for (let i = 0; i < columns.length; i++) {
            pdf.text(columns[i]!, startX, y);
            startX += colWidths[i]!;
          }
          y += lineHeight;
          pdf.setFont("helvetica", "normal");
        }

        startX = margin;
        pdf.text(fmtTime(m.createdAt), startX, y);
        startX += colWidths[0]!;
        pdf.text(m.flavorName.substring(0, 18), startX, y);
        startX += colWidths[1]!;
        pdf.text(m.weightKg?.toFixed(3) || "—", startX, y);
        startX += colWidths[2]!;
        pdf.text(m.pricePerKg ? `$${m.pricePerKg}` : "—", startX, y);
        startX += colWidths[3]!;
        pdf.text(m.total ? `$${m.total}` : "—", startX, y);
        startX += colWidths[4]!;
        pdf.text("1", startX, y);

        y += lineHeight;
      }

      // Agregar línea separadora y totales
      y += lineHeight;
      pdf.setDrawColor(0);
      pdf.line(margin, y, pageWidth - margin, y);
      y += lineHeight;

      // Calcular totales de los movimientos
      const totalBaldes = movements.filter(m => m.flow === 'out').length;
      const totalKg = movements
        .filter(m => m.flow === 'out')
        .reduce((sum, m) => sum + (m.weightKg || 0), 0);
      const totalVenta = movements
        .filter(m => m.flow === 'out')
        .reduce((sum, m) => sum + (m.total || 0), 0);

      // Fila de totales
      pdf.setFont("helvetica", "bold");
      y += 2;
      pdf.text(`Total Baldes: ${totalBaldes}`, margin, y);
      y += lineHeight;
      pdf.text(`Total Kg: ${totalKg.toFixed(3)}`, margin, y);
      y += lineHeight;
      pdf.text(`Total $: $${totalVenta.toLocaleString()}`, margin, y);

      pdf.save(`cliente_${selectedClient.name}_${new Date().toISOString().split('T')[0]}.pdf`);
      
      console.log('PDF exportado para cliente:', selectedClient.id, selectedClient.name);
      console.log('Movimientos del cliente:', movements.length);
      
      // Serializar movimientos a JSON plano
      const plainMovements = movements.map(m => ({
        id: m.id,
        createdAt: m.createdAt,
        flow: m.flow,
        flavorName: m.flavorName,
        plu: m.plu,
        barcode: m.barcode,
        raw: m.raw,
        weightKg: m.weightKg,
        pricePerKg: m.pricePerKg,
        total: m.total,
        status: m.status,
        clientId: m.clientId
      }));
      let auditError = null;
      try {
        await createPdfExportAudit(selectedClient.id, plainMovements, []);
        console.log('Auditoría registrada');
      } catch (err) {
        auditError = err;
        console.error('Error al guardar auditoría:', err);
        toast("Advertencia: PDF exportado pero no se guardó auditoría", { description: String(err) });
      }
      // ELIMINAR los movimientos del cliente después de exportar (restaurado)
      await deleteAllClientMovements(selectedClient.id);
      console.log('Movimientos del cliente eliminados');
      await refreshClientData(selectedClient.id);
      toast("PDF exportado correctamente", {
        description: `${movements.length} ventas exportadas y eliminadas de la cuenta${auditError ? ' (sin auditoría)' : ''}`
      });
    } catch (e) {
      toast("Error al exportar PDF");
      console.error('Error en exportación:', e);
    } finally {
      setIsLoading(false);
    }
  }

  // Calcular totales del cliente
  const clientTotals = {
    totalBaldes: clientStockData.reduce((sum, item) => sum + item.countOut, 0),
    totalKg: clientStockData.reduce((sum, item) => sum + item.totalOut, 0),
    totalPrice: clientStockData.reduce((sum, item) => sum + (item.totalOut * (item.averagePricePerKgOut || 0)), 0)
  };

  return (
    <div className="flex flex-col gap-4 h-full">
      {/* Panel superior: Gestión de clientes */}
      <Card className="p-4">
        <h3 className="font-semibold mb-3">Clientes</h3>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            placeholder="Nuevo cliente"
            value={newClientName}
            onChange={(e) => setNewClientName(e.target.value)}
            onKeyPress={(e) => e.key === "Enter" && handleCreateClient()}
            disabled={isLoading}
            className="flex-1 min-w-[150px]"
          />
          <Button
            onClick={handleCreateClient}
            disabled={isLoading}
            size="sm"
          >
            ➕ Crear
          </Button>

          {clients.length > 0 && (
            <>
              <div className="w-full border-t my-2" />
              <div className="flex flex-wrap gap-2 w-full">
                {clients.map((client) => {
                  // Contar movimientos pendientes de este cliente
                  const clientPendingMovements = allClientMovements?.filter(
                    m => m.clientId === client.id && m.flow === 'out'
                  ) || [];
                  const pendingCount = clientPendingMovements.length;

                  return (
                    <div key={client.id} className="flex flex-col">
                      <div
                        className={`px-3 py-2 rounded border text-sm cursor-pointer transition flex items-center gap-2 ${
                          selectedClient?.id === client.id
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-card border-border hover:bg-accent"
                        }`}
                        onClick={() => {
                          console.log('🔵 Click en cliente:', client.name, client.id);
                          console.log('🔵 Cliente actualmente seleccionado:', selectedClient?.id);
                          console.log('🔵 Callback onClientSelect existe:', !!onClientSelect);
                          if (onClientSelect) {
                            onClientSelect(client);
                          }
                        }}
                      >
                        <span className="flex-1">
                          {client.name}
                        </span>
                        {selectedClient?.id === client.id && (
                          <>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-6 px-2"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingClientId(client.id);
                                setEditingName(client.name);
                              }}
                              disabled={isLoading}
                            >
                              ✏️
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              className="h-6 px-2"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteClient(client);
                              }}
                              disabled={isLoading}
                            >
                              🗑️
                            </Button>
                          </>
                        )}
                      </div>
                      {pendingCount > 0 && (
                        <div className="text-xs text-muted-foreground mt-1 px-2">
                          📋 Exportación pendiente: {pendingCount} balde{pendingCount !== 1 ? 's' : ''}
                        </div>
                      )}
                    </div>
                  );
                })}
                {selectedClient && (
                  <button
                    className="px-3 py-2 rounded border text-sm bg-red-800 text-white border-red-900 hover:bg-red-900 cursor-pointer"
                    onClick={() => {
                      onClientSelect?.(null);
                      setClientMovements([]);
                      setClientStockData([]);
                    }}
                  >
                    ✕ Limpiar selección
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {/* Modal de edición de nombre */}
        {editingClientId && selectedClient && (
          <div className="mt-4 p-3 bg-accent rounded border border-border">
            <div className="flex gap-2">
              <Input
                value={editingName}
                onChange={(e) => setEditingName(e.target.value)}
                placeholder="Nuevo nombre"
                disabled={isLoading}
              />
              <Button
                size="sm"
                onClick={() => handleUpdateClientName(selectedClient.id, editingName)}
                disabled={isLoading}
              >
                ✓
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setEditingClientId(null)}
                disabled={isLoading}
              >
                ✕
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Panel principal */}
      {selectedClient && (
        <>
          {/* Encabezado del cliente con botón PDF */}
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">{selectedClient.name}</h2>
            <Button
              onClick={handleExportPdf}
              disabled={isLoading || clientMovements.length === 0}
              className="bg-green-600 hover:bg-green-700"
              size="sm"
            >
              📄 Exportar PDF
            </Button>
          </div>

          {/* Tabla de baldes por gusto con grupos colapsables */}
          <div className="rounded-lg border border-border overflow-hidden">
            <div className="max-h-[400px] overflow-auto">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-card">
                  <TableRow>
                    <TableHead 
                      className="sticky top-0 bg-card cursor-pointer hover:bg-accent"
                      onClick={() => handleSort("createdAt")}
                    >
                      Fecha/Hora<SortIcon field="createdAt" currentField={sortField} direction={sortDirection} />
                    </TableHead>
                    <TableHead 
                      className="sticky top-0 bg-card cursor-pointer hover:bg-accent"
                      onClick={() => handleSort("flavorName")}
                    >
                      Gusto<SortIcon field="flavorName" currentField={sortField} direction={sortDirection} />
                    </TableHead>
                    <TableHead 
                      className="sticky top-0 bg-card w-[70px] cursor-pointer hover:bg-accent"
                      onClick={() => handleSort("plu")}
                    >
                      N° PLU<SortIcon field="plu" currentField={sortField} direction={sortDirection} />
                    </TableHead>
                    <TableHead 
                      className="sticky top-0 bg-card text-right cursor-pointer hover:bg-accent w-[90px]"
                      onClick={() => handleSort("totalOut")}
                    >
                      Kg<SortIcon field="totalOut" currentField={sortField} direction={sortDirection} />
                    </TableHead>
                    <TableHead 
                      className="sticky top-0 bg-card text-right cursor-pointer hover:bg-accent w-[80px]"
                      onClick={() => handleSort("averagePricePerKgOut")}
                    >
                      $/kg<SortIcon field="averagePricePerKgOut" currentField={sortField} direction={sortDirection} />
                    </TableHead>
                    <TableHead 
                      className="sticky top-0 bg-card text-right cursor-pointer hover:bg-accent w-[100px]"
                      onClick={() => handleSort("totalPrice")}
                    >
                      Total<SortIcon field="totalPrice" currentField={sortField} direction={sortDirection} />
                    </TableHead>
                    <TableHead 
                      className="sticky top-0 bg-card text-right cursor-pointer hover:bg-accent w-[80px]"
                      onClick={() => handleSort("countOut")}
                    >
                      Baldes<SortIcon field="countOut" currentField={sortField} direction={sortDirection} />
                    </TableHead>
                    <TableHead 
                      className="sticky top-0 bg-card text-center w-[120px] cursor-pointer hover:bg-accent"
                      onClick={() => handleSort("countOut")}
                    >
                      Movimientos<SortIcon field="countOut" currentField={sortField} direction={sortDirection} />
                    </TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {sortedStockData.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-sm text-muted-foreground py-8">
                        Sin ventas todavía
                      </TableCell>
                    </TableRow>
                  ) : (
                    sortedStockData.map((item) => {
                      const isExpanded = expandedFlavors.has(item.flavorName);
                      const flavorMovements = clientMovements.filter(m => m.flavorName === item.flavorName);
                      const lastMovement = flavorMovements[0];
                      
                      return (
                        <Fragment key={`group-${item.flavorName}`}>
                          {/* Fila de gusto (header expandible) */}
                          <TableRow 
                            className="bg-accent hover:bg-accent/80 cursor-pointer font-medium"
                            onClick={() => toggleFlavor(item.flavorName)}
                          >
                            <TableCell className="font-mono text-xs">
                              <span className="flex items-center gap-2">
                                <span className="text-lg">{isExpanded ? "▼" : "▶"}</span>
                                <span>{lastMovement ? fmtTime(lastMovement.createdAt) : "—"}</span>
                              </span>
                            </TableCell>
                            <TableCell className="font-semibold">{item.flavorName}</TableCell>
                            <TableCell className="text-muted-foreground text-xs">{item.plu || "—"}</TableCell>
                            <TableCell className="text-right">{item.totalOut.toFixed(3)} kg</TableCell>
                            <TableCell className="text-right">
                              {item.averagePricePerKgOut ? `$${item.averagePricePerKgOut}` : "—"}
                            </TableCell>
                            <TableCell className="text-right font-bold">
                              ${(item.totalOut * (item.averagePricePerKgOut || 0)).toLocaleString()}
                            </TableCell>
                            <TableCell className={`font-bold text-2xl ${getBaldeColor(item.countOut)}`}>
                              {item.countOut} baldes
                            </TableCell>
                            <TableCell className="text-center">
                              <Button
                                size="sm"
                                variant="danger"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteFlavorMovements(item.flavorName);
                                }}
                                disabled={isLoading}
                                className="h-7 px-2 text-xs"
                              >
                                🗑️ Eliminar
                              </Button>
                            </TableCell>
                          </TableRow>

                          {/* Filas de movimientos (solo si está expandido) */}
                          {isExpanded && flavorMovements.map((m) => {
                            const isEditingPrice = editingPriceId === m.id;
                            const isIncomplete = m.weightKg == null || m.pricePerKg == null;
                            
                            return (
                              <TableRow 
                                key={m.id} 
                                className={`bg-card/50 ${isIncomplete ? 'bg-yellow-50 dark:bg-yellow-950 border-l-4 border-yellow-500' : ''}`}
                              >
                                <TableCell className="font-mono text-xs pl-8">
                                  {fmtTime(m.createdAt)}
                                </TableCell>
                                <TableCell className="text-sm text-muted-foreground">
                                  {m.flavorName}
                                  {m.esBaldeViejo && (
                                    <span className="ml-2 px-2 py-0.5 rounded bg-yellow-100 text-yellow-800 text-xs font-semibold">balde viejo</span>
                                  )}
                                </TableCell>
                                <TableCell className="text-muted-foreground text-xs">{m.plu || "—"}</TableCell>
                                <TableCell className="text-right">
                                  {m.weightKg != null ? m.weightKg.toFixed(3) : <span className="text-yellow-600">—</span>}
                                </TableCell>
                                <TableCell className="text-right">
                                  {isEditingPrice ? (
                                    <div className="flex items-center gap-1 justify-end">
                                      <span>$</span>
                                      <Input
                                        type="number"
                                        value={editingPriceValue}
                                        onChange={(e) => setEditingPriceValue(e.target.value)}
                                        className="w-20 h-7 text-sm"
                                        autoFocus
                                        onKeyDown={async (e) => {
                                          if (e.key === 'Enter') {
                                            const newPrice = parseFloat(editingPriceValue);
                                            if (isNaN(newPrice) || newPrice <= 0) {
                                              toast("Precio inválido", { description: "El precio debe ser mayor a 0" });
                                              return;
                                            }
                                            await handleUpdatePrice(m.id, newPrice);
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
                                      className={`cursor-pointer hover:bg-accent px-1 rounded ${m.pricePerKg == null ? 'text-yellow-600' : ''}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setEditingPriceId(m.id);
                                        setEditingPriceValue(m.pricePerKg?.toString() || '');
                                      }}
                                      title="Click para editar precio"
                                    >
                                      {m.pricePerKg != null ? `$${m.pricePerKg}` : <span className="text-yellow-600 underline">— editar</span>}
                                    </span>
                                  )}
                                </TableCell>
                                <TableCell className="text-right">
                                  {m.total != null ? `$${m.total}` : <span className="text-yellow-600">—</span>}
                                </TableCell>
                                <TableCell className="font-mono text-xs text-muted-foreground">
                                  1 balde
                                </TableCell>
                                <TableCell className="text-center">
                                  <Button
                                    variant="danger"
                                    size="sm"
                                    onClick={(e) => {
                                    e.stopPropagation();
                                    handleVoidMovement(m.id);
                                  }}
                                  disabled={isLoading}
                                >
                                  🗑️
                                </Button>
                              </TableCell>
                            </TableRow>
                          );
                          })}
                        </Fragment>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </div>

          {/* Totales del cliente */}
          {clientStockData.length > 0 && (
            <Card className="p-2 bg-accent">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <div>
                  <div className="text-[10px] text-muted-foreground">Total Baldes Vendidos</div>
                  <div className={`text-2xl font-bold ${getBaldeColor(clientTotals.totalBaldes)}`}>{clientTotals.totalBaldes}</div>
                </div>
                <div>
                  <div className="text-[10px] text-muted-foreground">Peso Total</div>
                  <div className="text-base font-bold">{clientTotals.totalKg.toFixed(1)} kg</div>
                </div>
                <div>
                  <div className="text-[10px] text-muted-foreground">Total Venta</div>
                  <div className="text-base font-bold text-green-600">
                    ${Math.round(clientTotals.totalPrice).toLocaleString()}
                  </div>
                </div>
              </div>
            </Card>
          )}
        </>
      )}

      {/* Baldes sin salida (con entrada pero sin vender) */}
      {unsoldBuckets.length > 0 && (
        <Card className="p-3 bg-muted/50 border-dashed">
          <div className="w-full flex items-center gap-2 mb-2">
            <span className="text-sm font-semibold text-muted-foreground">
              Baldes sin salida
            </span>
            <span className="inline-flex items-center justify-center px-2 py-0.5 text-sm font-bold rounded-full bg-orange-500 text-white">
              {unsoldBuckets.reduce((sum, item) => sum + item.count, 0)}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
            {unsoldBuckets.map(item => (
              <div 
                key={item.flavor.id} 
                className="text-sm px-2 py-1.5 rounded bg-card border border-border text-foreground flex justify-between items-center gap-2"
              >
                <span className="font-medium">{item.flavor.name}</span>
                <span className="font-mono text-xs font-semibold bg-muted px-1.5 py-0.5 rounded">{item.flavor.plu || '—'}</span>
                <span className="font-bold text-orange-600">{item.count} balde{item.count > 1 ? 's' : ''}</span>
              </div>
            ))}
          </div>
        </Card>
      )}
      
      {/* Diálogo de confirmación */}
      <ConfirmDialog
        open={confirmDialog.open}
        title={confirmDialog.title}
        description={confirmDialog.description}
        variant={confirmDialog.variant}
        onConfirm={confirmDialog.onConfirm}
        onCancel={() => setConfirmDialog(d => ({ ...d, open: false }))}
        confirmLabel="Eliminar"
        cancelLabel="Cancelar"
      />
    </div>
  );
}
