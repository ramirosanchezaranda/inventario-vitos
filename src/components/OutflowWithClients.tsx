import { useEffect, useState } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Card } from "./ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
import { toast } from "./ui/sonner";
import type { Client, ClientMovement } from "../lib/types";
import {
  createClient,
  deleteClient,
  getClientPdfData,
  getClientStockData,
  listClientMovements,
  listClients,
  updateClientName,
  voidClientMovement,
  deleteClientFlavorMovements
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
};

export default function OutflowWithClients({ rows, onVoid, selectedClient: propSelectedClient, onClientSelect, allClientMovements = [] }: Props) {
  const [clients, setClients] = useState<Client[]>([]);
  const [newClientName, setNewClientName] = useState("");
  const [selectedClient, setSelectedClient] = useState<Client | null>(propSelectedClient || null);
  const [clientMovements, setClientMovements] = useState<ClientMovement[]>([]);
  const [clientStockData, setClientStockData] = useState<StockItem[]>([]);
  const [editingClientId, setEditingClientId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [isLoading, setIsLoading] = useState(false);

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
    if (propSelectedClient !== undefined && propSelectedClient !== selectedClient) {
      setSelectedClient(propSelectedClient);
    }
  }, [propSelectedClient]);

  useEffect(() => {
    if (selectedClient) {
      refreshClientData(selectedClient.id);
    }
  }, [selectedClient]);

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
    if (!confirm(`¿Eliminar cliente "${client.name}" y todos sus movimientos?`)) return;

    try {
      setIsLoading(true);
      await deleteClient(client.id);
      setClients(clients.filter(c => c.id !== client.id));
      if (selectedClient?.id === client.id) {
        setSelectedClient(null);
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

  async function handleUpdateClientName(clientId: string, newName: string) {
    if (!newName.trim()) {
      toast("El nombre no puede estar vacío");
      return;
    }

    try {
      setIsLoading(true);
      const updated = await updateClientName(clientId, newName.trim());
      setClients(clients.map(c => c.id === clientId ? updated : c));
      setSelectedClient(updated);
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

  async function handleDeleteFlavorMovements(flavorName: string) {
    if (!selectedClient) return;
    if (!confirm(`¿Eliminar todos los movimientos de "${flavorName}" para este cliente?`)) return;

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
      const columns = ["Hora", "Gusto", "Kg", "$/kg", "Total", "Código"];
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
        pdf.text(m.barcode.substring(0, 15), startX, y);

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
      toast("PDF exportado");
    } catch (e) {
      toast("Error al exportar PDF");
      console.error(e);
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
                {clients.map((client) => (
                  <div
                    key={client.id}
                    className={`px-3 py-2 rounded border text-sm cursor-pointer transition flex items-center gap-2 ${
                      selectedClient?.id === client.id
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-card border-border hover:bg-accent"
                    }`}
                    onClick={() => {
                      setSelectedClient(client);
                      onClientSelect?.(client);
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
                ))}
                {selectedClient && (
                  <button
                    className="px-3 py-2 rounded border text-sm bg-secondary text-secondary-foreground border-border hover:bg-accent cursor-pointer"
                    onClick={() => {
                      setSelectedClient(null);
                      setClientMovements([]);
                      setClientStockData([]);
                      onClientSelect?.(null);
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
      {selectedClient ? (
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

          {/* Tabla de baldes por gusto */}
          <div className="rounded-lg border border-border overflow-hidden">
            <div className="max-h-[calc(100vh-600px)] overflow-auto">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-card">
                  <TableRow>
                    <TableHead className="sticky top-0 bg-card">Gusto</TableHead>
                    <TableHead className="sticky top-0 bg-card text-right">Baldes</TableHead>
                    <TableHead className="sticky top-0 bg-card text-right">Kg</TableHead>
                    <TableHead className="sticky top-0 bg-card text-right">$/kg Promedio</TableHead>
                    <TableHead className="sticky top-0 bg-card text-right">Total Venta</TableHead>
                    <TableHead className="sticky top-0 bg-card text-center">Acciones</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {clientStockData.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-sm text-muted-foreground py-8">
                        Sin ventas todavía
                      </TableCell>
                    </TableRow>
                  ) : (
                    clientStockData.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="font-medium">{item.flavorName}</TableCell>
                        <TableCell className="text-right">{item.countOut}</TableCell>
                        <TableCell className="text-right">{item.totalOut.toFixed(3)}</TableCell>
                        <TableCell className="text-right">
                          {item.averagePricePerKgOut ? `$${item.averagePricePerKgOut}` : "—"}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          ${(item.totalOut * (item.averagePricePerKgOut || 0)).toLocaleString()}
                        </TableCell>
                        <TableCell className="text-center">
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => handleDeleteFlavorMovements(item.flavorName)}
                            disabled={isLoading}
                          >
                            🗑️
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>

          {/* Totales del cliente */}
          {clientStockData.length > 0 && (
            <Card className="p-4 bg-accent">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <div className="text-sm text-muted-foreground mb-1">Total Baldes Vendidos</div>
                  <div className="text-3xl font-bold">{clientTotals.totalBaldes}</div>
                </div>
                <div>
                  <div className="text-sm text-muted-foreground mb-1">Peso Total</div>
                  <div className="text-3xl font-bold">{clientTotals.totalKg.toFixed(1)} kg</div>
                </div>
                <div>
                  <div className="text-sm text-muted-foreground mb-1">Total Venta</div>
                  <div className="text-3xl font-bold text-green-600">
                    ${Math.round(clientTotals.totalPrice).toLocaleString()}
                  </div>
                </div>
              </div>
            </Card>
          )}

          {/* Tabla detallada de movimientos */}
          <div className="flex-1 min-h-0">
            <div className="text-sm font-semibold mb-2">Historial de movimientos</div>
            <div className="flex-1 rounded-lg border border-border overflow-hidden flex flex-col">
              <div className="max-h-[calc(100vh-950px)] overflow-auto flex-1">
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-card">
                    <TableRow>
                      <TableHead className="sticky top-0 bg-card">Hora</TableHead>
                      <TableHead className="sticky top-0 bg-card">Gusto</TableHead>
                      <TableHead className="sticky top-0 bg-card">Kg</TableHead>
                      <TableHead className="sticky top-0 bg-card">$/kg</TableHead>
                      <TableHead className="sticky top-0 bg-card">Total</TableHead>
                      <TableHead className="sticky top-0 bg-card">Código</TableHead>
                      <TableHead className="sticky top-0 bg-card text-right">Acción</TableHead>
                    </TableRow>
                  </TableHeader>

                  <TableBody>
                    {clientMovements.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center text-sm text-muted-foreground py-8">
                          Sin movimientos
                        </TableCell>
                      </TableRow>
                    ) : (
                      clientMovements.map((m) => (
                        <TableRow key={m.id}>
                          <TableCell className="font-mono text-xs">
                            {fmtTime(m.createdAt)}
                          </TableCell>
                          <TableCell>{m.flavorName}</TableCell>
                          <TableCell>
                            {m.weightKg != null ? m.weightKg.toFixed(3) : "—"}
                          </TableCell>
                          <TableCell>
                            {m.pricePerKg != null ? `$${m.pricePerKg}` : "—"}
                          </TableCell>
                          <TableCell>
                            {m.total != null ? `$${m.total}` : "—"}
                          </TableCell>
                          <TableCell className="font-mono text-xs break-all max-w-[150px]">
                            {m.barcode}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => handleVoidMovement(m.id)}
                              disabled={isLoading}
                            >
                              🗑️
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          {/* Vista de todas las salidas cuando no hay cliente seleccionado */}
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-bold">Total de Salidas</h2>
            <Button
              onClick={handleExportAllOutflows}
              disabled={isLoading || allClientMovements.length === 0}
              className="bg-green-600 hover:bg-green-700"
              size="sm"
            >
              📄 Exportar PDF
            </Button>
          </div>

          {/* Resumen de totales */}
          <Card className="p-4 bg-accent mb-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <div className="text-sm text-muted-foreground mb-1">Total Baldes</div>
                <div className="text-2xl font-bold">{allClientMovements.length}</div>
              </div>
              <div>
                <div className="text-sm text-muted-foreground mb-1">Total Kg</div>
                <div className="text-2xl font-bold">
                  {allClientMovements.reduce((sum, m) => sum + (m.weightKg || 0), 0).toFixed(1)} kg
                </div>
              </div>
              <div>
                <div className="text-sm text-muted-foreground mb-1">Total Ventas</div>
                <div className="text-2xl font-bold text-green-600">
                  ${allClientMovements.reduce((sum, m) => sum + (m.total || 0), 0).toLocaleString()}
                </div>
              </div>
            </div>
          </Card>

          <div className="flex-1 min-h-0 overflow-auto border rounded-md">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Hora</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Gusto</TableHead>
                  <TableHead>Kg</TableHead>
                  <TableHead>$/kg</TableHead>
                  <TableHead>Total</TableHead>
                  <TableHead className="w-16">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {allClientMovements.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground">
                      Sin registros todavía
                    </TableCell>
                  </TableRow>
                ) : (
                  [...allClientMovements]
                    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                    .map((m) => {
                      const clientName = clients.find(c => c.id === m.clientId)?.name || "—";
                      return (
                        <TableRow key={m.id} className={m.status === "voided" ? "opacity-50 line-through" : ""}>
                          <TableCell className="text-xs">{fmtTime(m.createdAt)}</TableCell>
                          <TableCell className="text-xs font-medium">{clientName}</TableCell>
                          <TableCell className="text-xs">{m.flavorName}</TableCell>
                          <TableCell className="text-xs">{m.weightKg?.toFixed(3) || "—"}</TableCell>
                          <TableCell className="text-xs">{m.pricePerKg ? `$${m.pricePerKg}` : "—"}</TableCell>
                          <TableCell className="text-xs font-medium">{m.total ? `$${m.total}` : "—"}</TableCell>
                          <TableCell>
                            {m.status !== "voided" && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 w-6 p-0 text-red-500 hover:text-red-700"
                                onClick={() => onVoid(m.id, true)}
                              >
                                ✕
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })
                )}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </div>
  );
}
