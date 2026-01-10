import { useEffect, useState } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Card } from "./ui/card";
import { Badge } from "./ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
import { toast } from "./ui/sonner";
import { ConfirmDialog } from "./ui/confirm-dialog";
import type { Client, ClientMovement } from "../lib/types";
import {
  createClient,
  deleteClient,
  getClientPdfData,
  getClientStockData,
  listClientMovements,
  listClients,
  updateClientName,
  voidClientMovement
} from "../lib/db";
import { fmtTime } from "../lib/utils";
import jsPDF from "jspdf";

type Props = {
  onClose?: () => void;
  flavors: any[];
};

export default function ClientsManager({ onClose, flavors }: Props) {
  const [clients, setClients] = useState<Client[]>([]);
  const [newClientName, setNewClientName] = useState("");
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [clientMovements, setClientMovements] = useState<ClientMovement[]>([]);
  const [editingClientId, setEditingClientId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  
  // Estado para diálogo de confirmación
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    title: string;
    description: string;
    variant?: "default" | "destructive";
    onConfirm: () => void;
  }>({ open: false, title: "", description: "", onConfirm: () => {} });

  async function refreshClients() {
    try {
      const c = await listClients();
      setClients(c);
    } catch (e) {
      toast("Error al cargar clientes");
      console.error(e);
    }
  }

  async function refreshClientMovements(clientId: string) {
    try {
      const m = await listClientMovements(clientId, 250);
      setClientMovements(m);
    } catch (e) {
      toast("Error al cargar movimientos del cliente");
      console.error(e);
    }
  }

  useEffect(() => {
    refreshClients();
  }, []);

  useEffect(() => {
    if (selectedClient) {
      refreshClientMovements(selectedClient.id);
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
            setSelectedClient(null);
            setClientMovements([]);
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
      await voidClientMovement(movementId);
      setClientMovements(clientMovements.filter(m => m.id !== movementId));
      toast("Movimiento eliminado");
    } catch (e) {
      toast("Error al eliminar movimiento");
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

      pdf.save(`cliente_${selectedClient.name}_${new Date().toISOString().split('T')[0]}.pdf`);
      toast("PDF exportado");
    } catch (e) {
      toast("Error al exportar PDF");
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="flex flex-col lg:flex-row gap-4 h-full">
      {/* Panel de clientes */}
      <div className="lg:w-1/4 flex flex-col gap-4">
        <Card className="p-4 flex-1 flex flex-col gap-3">
          <div>
            <h3 className="font-semibold mb-3">Gestionar Clientes</h3>
            <div className="flex gap-2 mb-3">
              <Input
                placeholder="Nombre nuevo cliente"
                value={newClientName}
                onChange={(e) => setNewClientName(e.target.value)}
                onKeyPress={(e) => e.key === "Enter" && handleCreateClient()}
                disabled={isLoading}
              />
              <Button
                onClick={handleCreateClient}
                disabled={isLoading}
                size="sm"
              >
                ➕ Nuevo
              </Button>
            </div>
          </div>

          <div className="flex-1 overflow-auto">
            <div className="space-y-2">
              {clients.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  Sin clientes todavía
                </p>
              ) : (
                clients.map((client) => (
                  <div
                    key={client.id}
                    className={`p-2 rounded border cursor-pointer transition ${
                      selectedClient?.id === client.id
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-card border-border hover:bg-accent"
                    }`}
                    onClick={() => setSelectedClient(client)}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-sm truncate flex-1">
                        {client.name}
                      </span>
                      <span className="text-xs bg-muted text-muted-foreground px-2 py-1 rounded">
                        {clientMovements.filter(m => m.clientId === client.id).length}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </Card>
      </div>

      {/* Panel de detalles del cliente */}
      <div className="lg:w-3/4 flex flex-col gap-4">
        {selectedClient ? (
          <>
            {/* Encabezado con opciones */}
            <Card className="p-4">
              <div className="flex items-center justify-between gap-4 mb-3">
                <div className="flex-1">
                  {editingClientId === selectedClient.id ? (
                    <div className="flex gap-2">
                      <Input
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        placeholder="Nuevo nombre"
                        disabled={isLoading}
                      />
                      <Button
                        size="sm"
                        onClick={() =>
                          handleUpdateClientName(selectedClient.id, editingName)
                        }
                        disabled={isLoading}
                      >
                        ✓ Guardar
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setEditingClientId(null)}
                        disabled={isLoading}
                      >
                        ✕ Cancelar
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between">
                      <h2 className="text-xl font-bold">{selectedClient.name}</h2>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setEditingClientId(selectedClient.id);
                          setEditingName(selectedClient.name);
                        }}
                        disabled={isLoading}
                      >
                        ✏️ Editar Nombre
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex gap-2">
                <Button
                  onClick={handleExportPdf}
                  disabled={isLoading || clientMovements.length === 0}
                  className="bg-green-600 hover:bg-green-700"
                >
                  📄 Exportar PDF
                </Button>
                <Button
                  variant="danger"
                  onClick={() => handleDeleteClient(selectedClient)}
                  disabled={isLoading}
                >
                  🗑️ Eliminar Cliente
                </Button>
              </div>
            </Card>

            {/* Tabla de movimientos */}
            <div className="flex-1 rounded-lg border border-border overflow-hidden flex flex-col">
              <div className="max-h-[calc(100vh-350px)] overflow-auto flex-1">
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
                        <TableCell colSpan={7} className="text-center text-sm text-muted-foreground py-10">
                          Sin movimientos todavía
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
                          <TableCell className="font-mono text-xs break-all">
                            {m.barcode}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              type="button"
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
          </>
        ) : (
          <Card className="p-8 flex items-center justify-center">
            <p className="text-muted-foreground">
              Selecciona un cliente para ver sus movimientos
            </p>
          </Card>
        )}
      </div>
      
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
