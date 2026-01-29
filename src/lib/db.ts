// Limpieza de movimientos huérfanos (sin cliente o sin entrada)
export async function cleanOrphanClientOutflows(): Promise<number> {
  // Elimina movimientos en client_movements sin client_id válido
  const { data: clients } = await supabase.from('clients').select('id');
  const validClientIds = (clients || []).map(c => c.id);
  const { data: orphans } = await supabase
    .from('client_movements')
    .select('id, client_id')
    .not('client_id', 'in', `(${validClientIds.map(id => `'${id}'`).join(',')})`);
  if (orphans && orphans.length > 0) {
    const ids = orphans.map(o => o.id);
    await supabase.from('client_movements').delete().in('id', ids);
    console.log(`🧹 Eliminados ${ids.length} client_movements huérfanos`);
    return ids.length;
  }
  return 0;
}

export async function cleanOrphanGeneralOutflows(): Promise<number> {
  // Elimina movimientos en movements de salida (flow='out') que no tengan entrada correspondiente
  const { data: inflows } = await supabase.from('movements').select('barcode').eq('flow', 'in');
  const inflowBarcodes = new Set((inflows || []).map(i => i.barcode));
  const { data: outflows } = await supabase.from('movements').select('id, barcode').eq('flow', 'out');
  const orphanOutflows = (outflows || []).filter(o => !inflowBarcodes.has(o.barcode));
  if (orphanOutflows.length > 0) {
    const ids = orphanOutflows.map(o => o.id);
    await supabase.from('movements').delete().in('id', ids);
    console.log(`🧹 Eliminados ${ids.length} movements de salida huérfanos`);
    return ids.length;
  }
  return 0;
}
import type { Flavor, Movement, Flow, StockItem, Client, ClientMovement } from "./types";
import { uid } from "./utils";
import { supabase } from "./supabase";

// Función auxiliar para convertir de formato DB a formato app
function dbFlavorToFlavor(db: any): Flavor {
  return {
    id: db.id,
    name: db.name,
    plu: db.plu,
    pricePerKg: db.price_per_kg,
    sortOrder: db.sort_order,
    isActive: db.is_active
  };
}

function dbMovementToMovement(db: any): Movement {
  return {
    id: db.id,
    createdAt: db.created_at,
    flow: db.flow as Flow,
    flavorName: db.flavor_name,
    plu: db.plu,
    barcode: db.barcode,
    raw: db.raw,
    weightKg: db.weight_kg ? parseFloat(db.weight_kg) : null,
    pricePerKg: db.price_per_kg,
    total: db.total,
    status: db.status
  };
}

function dbClientToClient(db: any): Client {
  return {
    id: db.id,
    name: db.name,
    createdAt: db.created_at,
    updatedAt: db.updated_at
  };
}

function dbClientMovementToClientMovement(db: any): ClientMovement {
  return {
    id: db.id,
    clientId: db.client_id,
    createdAt: db.created_at,
    flow: db.flow as Flow,
    flavorName: db.flavor_name,
    plu: db.plu,
    barcode: db.barcode,
    raw: db.raw,
    weightKg: db.weight_kg ? parseFloat(db.weight_kg) : null,
    pricePerKg: db.price_per_kg,
    total: db.total,
    status: db.status
  };
}

export async function seedFlavorsIfEmpty() {
  // Verificar si ya existen gustos en la base de datos
  const { data: existing, error } = await supabase
    .from('flavors')
    .select('id')
    .limit(1);

  if (error) throw error;
  
  // SIEMPRE actualizar el catálogo para asegurar PLUs correctos
  const catalog: Array<{ sortOrder: number; name: string; plu: string; pricePerKg?: number }> = [
    { sortOrder: 1, name: "Dulce de leche", plu: "000001", pricePerKg: 9500 },
    { sortOrder: 2, name: "Dulce de leche cabsha", plu: "000002", pricePerKg: 9500 },
    { sortOrder: 3, name: "Dulce de leche granizado", plu: "000003", pricePerKg: 9500 },
    { sortOrder: 4, name: "Dulce tentación", plu: "000004", pricePerKg: 9500 },
    { sortOrder: 5, name: "Chocolate", plu: "000005", pricePerKg: 9500 },
    { sortOrder: 6, name: "Chocolate amargo", plu: "000006", pricePerKg: 9500 },
    { sortOrder: 7, name: "Chocolate blanco", plu: "000007", pricePerKg: 9500 },
    { sortOrder: 8, name: "Chocolate patagónico", plu: "000008", pricePerKg: 9500 },
    { sortOrder: 9, name: "Chocolate con pasas", plu: "000009", pricePerKg: 9500 },
    { sortOrder: 10, name: "Ferrero Rocher", plu: "000010", pricePerKg: 9500 },
    { sortOrder: 11, name: "Marroc", plu: "000011", pricePerKg: 9500 },
    { sortOrder: 12, name: "Pistacho", plu: "000012", pricePerKg: 9500 },
    { sortOrder: 13, name: "Chocolate suizo", plu: "000013", pricePerKg: 9500 },
    { sortOrder: 14, name: "Crema kínder", plu: "000014", pricePerKg: 9500 },
    { sortOrder: 15, name: "Bananita dolca", plu: "000015", pricePerKg: 9500 },
    { sortOrder: 16, name: "Banana Split", plu: "000016", pricePerKg: 9500 },
    { sortOrder: 17, name: "Cereza a la crema", plu: "000017", pricePerKg: 9500 },
    { sortOrder: 18, name: "Coco con dulce de leche", plu: "000018", pricePerKg: 9500 },
    { sortOrder: 19, name: "Americana", plu: "000019", pricePerKg: 9500 },
    { sortOrder: 20, name: "Crema de almendras", plu: "000020", pricePerKg: 9500 },
    { sortOrder: 21, name: "Crema del cielo", plu: "000021", pricePerKg: 9500 },
    { sortOrder: 22, name: "Crema oreo", plu: "000022", pricePerKg: 9500 },
    { sortOrder: 23, name: "Crema flan", plu: "000023", pricePerKg: 9500 },
    { sortOrder: 24, name: "Crema rusa", plu: "000024", pricePerKg: 9500 },
    { sortOrder: 25, name: "Frutilla a la crema", plu: "000025", pricePerKg: 9500 },
    { sortOrder: 26, name: "Granizado", plu: "000026", pricePerKg: 9500 },
    { sortOrder: 27, name: "Mantecol", plu: "000027", pricePerKg: 9500 },
    { sortOrder: 28, name: "Mascarpone", plu: "000028", pricePerKg: 9500 },
    { sortOrder: 29, name: "Menta granizada", plu: "000029", pricePerKg: 9500 },
    { sortOrder: 30, name: "Mousse de limon", plu: "000030", pricePerKg: 9500 },
    { sortOrder: 31, name: "Kinotos al whisky", plu: "000031", pricePerKg: 9500 },
    { sortOrder: 32, name: "Sambayón", plu: "000032", pricePerKg: 9500 },
    { sortOrder: 33, name: "Tiramisú", plu: "000033", pricePerKg: 9500 },
    { sortOrder: 34, name: "Tramontana", plu: "000034", pricePerKg: 9500 },
    { sortOrder: 35, name: "Vainilla", plu: "000035", pricePerKg: 9500 },
    { sortOrder: 36, name: "Ananá", plu: "000036", pricePerKg: 9500 },
    { sortOrder: 37, name: "Durazno", plu: "000037", pricePerKg: 9500 },
    { sortOrder: 38, name: "Frambuesa", plu: "000038", pricePerKg: 9500 },
    { sortOrder: 39, name: "Frutilla al agua", plu: "000039", pricePerKg: 9500 },
    { sortOrder: 40, name: "Frutos del bosque", plu: "000040", pricePerKg: 9500 },
    { sortOrder: 41, name: "Limón", plu: "000041", pricePerKg: 9500 },
    { sortOrder: 42, name: "Maracuyá", plu: "000042", pricePerKg: 9500 },
    { sortOrder: 43, name: "Banana", plu: "000043", pricePerKg: 9500 },
    { sortOrder: 44, name: "Chocotorta", plu: "000044", pricePerKg: 9500 },
    { sortOrder: 45, name: "Naranja", plu: "000045", pricePerKg: 9500 },
    { sortOrder: 46, name: "Mango", plu: "000046", pricePerKg: 9500 },
    { sortOrder: 47, name: "Pomelo rosado", plu: "000047", pricePerKg: 9500 },
    { sortOrder: 48, name: "Mandarina", plu: "000048", pricePerKg: 9500 },
    { sortOrder: 49, name: "Limón tropical", plu: "000049", pricePerKg: 9500 },
    { sortOrder: 50, name: "Melón", plu: "000050", pricePerKg: 9500 },
    { sortOrder: 51, name: "Uva", plu: "000051", pricePerKg: 9500 },
    { sortOrder: 52, name: "Frutilla a la reina", plu: "000052", pricePerKg: 9500 },
    { sortOrder: 53, name: "Crema moka", plu: "000053", pricePerKg: 9500 },
    { sortOrder: 54, name: "Crema tres leches", plu: "000054", pricePerKg: 9500 },
    { sortOrder: 55, name: "Crema bayleis", plu: "000055", pricePerKg: 9500 },
    { sortOrder: 56, name: "Naranja-mango", plu: "000056", pricePerKg: 9500 },
    { sortOrder: 57, name: "Crema de arándanos", plu: "000057", pricePerKg: 9500 },
    { sortOrder: 58, name: "Siciliano-pistacho", plu: "000058", pricePerKg: 9500 },
    { sortOrder: 59, name: "Frambuesa italiana", plu: "000059", pricePerKg: 9500 },
    { sortOrder: 60, name: "Chocolate dubai", plu: "000060", pricePerKg: 9500 },
    { sortOrder: 61, name: "Caipirinha maracuyá", plu: "000061", pricePerKg: 9500 },
    { sortOrder: 62, name: "Postre almendrado unidad", plu: "000062", pricePerKg: 9500 }
  ];

  for (const item of catalog) {
    await upsertFlavor(item.name, item.sortOrder, item.plu, item.pricePerKg ?? null);
  }
}

async function upsertFlavor(name: string, sortOrder: number, plu: string | null, pricePerKg: number | null) {
  const { data: existing } = await supabase
    .from('flavors')
    .select('*')
    .eq('name', name)
    .single();

  if (existing) {
    await supabase
      .from('flavors')
      .update({
        plu,
        price_per_kg: pricePerKg,
        sort_order: sortOrder
      })
      .eq('name', name);
  } else {
    await supabase
      .from('flavors')
      .insert({
        name,
        plu,
        price_per_kg: pricePerKg,
        sort_order: sortOrder,
        is_active: true
      });
  }
}

export async function listFlavors(): Promise<Flavor[]> {
  const { data, error } = await supabase
    .from('flavors')
    .select('*')
    .eq('is_active', true)
    .order('sort_order', { ascending: true });

  if (error) throw error;
  return (data || []).map(dbFlavorToFlavor);
}

export async function setFlavorPricePerKg(flavorName: string, pricePerKg: number | null) {
  const { error } = await supabase
    .from('flavors')
    .update({ price_per_kg: pricePerKg })
    .eq('name', flavorName);

  if (error) throw error;
}

export async function listMovements(flow: Flow, limit: number): Promise<Movement[]> {
  const { data, error } = await supabase
    .from('movements')
    .select('*')
    .eq('flow', flow)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw error;
  return (data || []).map(dbMovementToMovement);
}

export async function insertMovement(input: Omit<Movement, "id" | "createdAt">): Promise<Movement> {
  const { data, error } = await supabase
    .from('movements')
    .insert({
      flow: input.flow,
      flavor_name: input.flavorName,
      barcode: input.barcode,
      raw: input.raw,
      weight_kg: input.weightKg,
      price_per_kg: input.pricePerKg,
      total: input.total,
      status: input.status
    })
    .select()
    .single();

  if (error) throw error;
  return dbMovementToMovement(data);
}

export async function voidMovement(id: string) {
  const { error } = await supabase
    .from('movements')
    .delete()
    .eq('id', id);

  if (error) throw error;
}

export async function updateMovementPrice(id: string, newPricePerKg: number) {
  // Obtener el movimiento actual para calcular el nuevo total
  const { data: movement, error: fetchError } = await supabase
    .from('movements')
    .select('*')
    .eq('id', id)
    .single();

  if (fetchError) throw fetchError;
  if (!movement) throw new Error('Movement not found');

  const weightKg = movement.weight_kg ? parseFloat(movement.weight_kg) : null;
  const newTotal = weightKg != null ? Math.round(weightKg * newPricePerKg) : null;

  const { error: updateError } = await supabase
    .from('movements')
    .update({
      price_per_kg: newPricePerKg,
      total: newTotal
    })
    .eq('id', id);

  if (updateError) throw updateError;
}

export async function deleteFlavorMovements(flavorName: string): Promise<number> {
  const { data: movements } = await supabase
    .from('movements')
    .select('id')
    .eq('flavor_name', flavorName);

  if (!movements) return 0;

  const { error } = await supabase
    .from('movements')
    .delete()
    .eq('flavor_name', flavorName);

  if (error) throw error;
  return movements.length;
}

export async function getStock(): Promise<StockItem[]> {
  // Obtener todos los gustos activos primero
  const { data: allFlavors } = await supabase
    .from('flavors')
    .select('*')
    .eq('is_active', true);

  const { data: allIn } = await supabase
    .from('movements')
    .select('*')
    .eq('flow', 'in')
    .order('created_at', { ascending: false })
    .limit(10000);

  const { data: allOut } = await supabase
    .from('movements')
    .select('*')
    .eq('flow', 'out')
    .order('created_at', { ascending: false })
    .limit(10000);

  // Obtener también las salidas de clientes
  const { data: clientOut } = await supabase
    .from('client_movements')
    .select('*')
    .eq('flow', 'out')
    .order('created_at', { ascending: false })
    .limit(10000);

  const stockMap = new Map<string, { 
    totalIn: number; 
    totalOut: number;
    countIn: number;  // Contador de baldes entrada
    countOut: number; // Contador de baldes salida
    lastUpdated: string; 
    pricesIn: number[];
    pricesOut: number[];
    plu: string | null;
  }>();

  // Inicializar TODOS los gustos activos con valores en 0
  for (const flavor of (allFlavors || [])) {
    stockMap.set(flavor.name, {
      totalIn: 0,
      totalOut: 0,
      countIn: 0,
      countOut: 0,
      lastUpdated: new Date().toISOString(),
      pricesIn: [],
      pricesOut: [],
      plu: flavor.plu
    });
  }

  // Contar entradas (cada escaneo = 1 balde)
  for (const m of (allIn || [])) {
    const move = dbMovementToMovement(m);
    if (move.weightKg == null) continue;
    const current = stockMap.get(move.flavorName) || { 
      totalIn: 0, 
      totalOut: 0,
      countIn: 0,
      countOut: 0,
      lastUpdated: move.createdAt, 
      pricesIn: [],
      pricesOut: [],
      plu: move.plu
    };
    current.totalIn += move.weightKg;
    current.countIn += 1;  // +1 balde por cada escaneo
    if (move.createdAt > current.lastUpdated) current.lastUpdated = move.createdAt;
    if (move.pricePerKg != null) current.pricesIn.push(move.pricePerKg);
    stockMap.set(move.flavorName, current);
  }

  // Contar salidas generales (cada escaneo = 1 balde)
  for (const m of (allOut || [])) {
    const move = dbMovementToMovement(m);
    if (move.weightKg == null) continue;
    const current = stockMap.get(move.flavorName) || { 
      totalIn: 0, 
      totalOut: 0,
      countIn: 0,
      countOut: 0,
      lastUpdated: move.createdAt, 
      pricesIn: [],
      pricesOut: [],
      plu: move.plu
    };
    current.totalOut += move.weightKg;
    current.countOut += 1;  // +1 balde por cada escaneo
    if (move.createdAt > current.lastUpdated) current.lastUpdated = move.createdAt;
    if (move.pricePerKg != null) current.pricesOut.push(move.pricePerKg);
    stockMap.set(move.flavorName, current);
  }

  // Contar salidas de clientes (cada escaneo = 1 balde)
  for (const m of (clientOut || [])) {
    const move = dbClientMovementToClientMovement(m);
    if (move.weightKg == null) continue;
    const current = stockMap.get(move.flavorName) || { 
      totalIn: 0, 
      totalOut: 0,
      countIn: 0,
      countOut: 0,
      lastUpdated: move.createdAt, 
      pricesIn: [],
      pricesOut: [],
      plu: move.plu
    };
    current.totalOut += move.weightKg;
    current.countOut += 1;  // +1 balde por cada escaneo de cliente
    if (move.createdAt > current.lastUpdated) current.lastUpdated = move.createdAt;
    if (move.pricePerKg != null) current.pricesOut.push(move.pricePerKg);
    stockMap.set(move.flavorName, current);
  }

  const result: StockItem[] = [];
  for (const [flavorName, data] of stockMap.entries()) {
    const avgPriceIn = data.pricesIn.length > 0 
      ? Math.round(data.pricesIn.reduce((a, b) => a + b, 0) / data.pricesIn.length)
      : null;
    
    const avgPriceOut = data.pricesOut.length > 0 
      ? Math.round(data.pricesOut.reduce((a, b) => a + b, 0) / data.pricesOut.length)
      : null;
    
    result.push({
      id: uid(),
      flavorName,
      plu: data.plu,
      totalKg: data.totalIn - data.totalOut, // Stock disponible en kg
      totalIn: data.totalIn,
      totalOut: data.totalOut,
      countIn: data.countIn,   // Baldes entrada
      countOut: data.countOut, // Baldes salida
      lastUpdated: data.lastUpdated,
      averagePricePerKgIn: avgPriceIn,
      averagePricePerKgOut: avgPriceOut
    });
  }

  return result.sort((a, b) => b.totalKg - a.totalKg);
}

export async function exportPdfData(): Promise<Movement[]> {
  const { data: out } = await supabase
    .from('movements')
    .select('*')
    .eq('flow', 'out')
    .order('created_at', { ascending: true })
    .limit(2000);

  const { data: inn } = await supabase
    .from('movements')
    .select('*')
    .eq('flow', 'in')
    .order('created_at', { ascending: true })
    .limit(2000);

  const outMovements = (out || []).map(dbMovementToMovement);
  const inMovements = (inn || []).map(dbMovementToMovement);

  return [...outMovements, ...inMovements].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function exportCsv(): Promise<string> {
  const movements = await exportPdfData();
  
  const header = "ID,Fecha,Flujo,Gusto,Kg,PrecioPorKg,Total,Barcode,Estado,Raw";
  const lines = movements.map(r => [
    r.id,
    r.createdAt,
    r.flow,
    csv(r.flavorName),
    r.weightKg ?? "",
    r.pricePerKg ?? "",
    r.total ?? "",
    csv(r.barcode),
    r.status,
    csv(r.raw)
  ].join(","));

  return [header, ...lines].join("\n");
}

function csv(v: unknown) {
  const s = String(v ?? "");
  if (/[,"\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}
// ==================== FUNCIONES PARA CLIENTES ====================

export async function listClients(): Promise<Client[]> {
  const { data, error } = await supabase
    .from('clients')
    .select('*')
    .order('name', { ascending: true });

  if (error) throw error;
  return (data || []).map(dbClientToClient);
}

export async function createClient(name: string): Promise<Client> {
  const { data, error } = await supabase
    .from('clients')
    .insert({ name })
    .select()
    .single();

  if (error) throw error;
  return dbClientToClient(data);
}

export async function updateClientName(clientId: string, name: string): Promise<Client> {
  const { data, error } = await supabase
    .from('clients')
    .update({ name, updated_at: new Date().toISOString() })
    .eq('id', clientId)
    .select()
    .single();

  if (error) throw error;
  return dbClientToClient(data);
}

export async function deleteClient(clientId: string): Promise<void> {
  const { error } = await supabase
    .from('clients')
    .delete()
    .eq('id', clientId);

  if (error) throw error;
}

export async function listClientMovements(clientId: string, limit: number = 250): Promise<ClientMovement[]> {
  const { data, error } = await supabase
    .from('client_movements')
    .select('*')
    .eq('client_id', clientId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw error;
  return (data || []).map(dbClientMovementToClientMovement);
}

export async function insertClientMovement(clientId: string, input: Omit<Movement, "id" | "createdAt">): Promise<ClientMovement> {
  const { data, error } = await supabase
    .from('client_movements')
    .insert({
      client_id: clientId,
      flow: input.flow,
      flavor_name: input.flavorName,
      barcode: input.barcode,
      raw: input.raw,
      weight_kg: input.weightKg,
      price_per_kg: input.pricePerKg,
      total: input.total,
      status: input.status
    })
    .select()
    .single();

  if (error) throw error;
  return dbClientMovementToClientMovement(data);
}

export async function voidClientMovement(movementId: string): Promise<void> {
  const { error } = await supabase
    .from('client_movements')
    .delete()
    .eq('id', movementId);

  if (error) throw error;
}

export async function listAllClientMovements(limit: number = 1000): Promise<ClientMovement[]> {
  const { data, error } = await supabase
    .from('client_movements')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw error;
  return (data || []).map(dbClientMovementToClientMovement);
}

export async function deleteClientFlavorMovements(clientId: string, flavorName: string): Promise<number> {
  const { data, error } = await supabase
    .from('client_movements')
    .delete()
    .eq('client_id', clientId)
    .eq('flavor_name', flavorName)
    .select();

  if (error) throw error;
  return data?.length || 0;
}

export async function deleteAllClientMovements(clientId: string): Promise<number> {
  console.log('🗑️ Eliminando movimientos del cliente:', clientId);
  
  // Primero obtener todos los barcodes de los movimientos del cliente QUE SON VENTAS VÁLIDAS
  const { data: clientMovements, error: selectError } = await supabase
    .from('client_movements')
    .select('barcode, id')
    .eq('client_id', clientId)
    .eq('status', 'ok')
    .eq('flow', 'out');

  if (selectError) {
    console.error('❌ Error al obtener movimientos del cliente:', selectError);
    throw selectError;
  }

  const barcodes = (clientMovements || []).map(m => m.barcode);
  console.log('📦 Barcodes a eliminar:', barcodes.length, barcodes);

  // Eliminar movimientos del cliente (solo los de salida válidos)
  const { data, error } = await supabase
    .from('client_movements')
    .delete()
    .eq('client_id', clientId)
    .eq('status', 'ok')
    .eq('flow', 'out')
    .select();

  if (error) {
    console.error('❌ Error al eliminar client_movements:', error);
    throw error;
  }

  console.log('✅ Eliminados de client_movements:', data?.length || 0);

  // Eliminar los movimientos correspondientes de la tabla movements usando los barcodes
  if (barcodes.length > 0) {
    const { error: movementsError, data: deletedMovements } = await supabase
      .from('movements')
      .delete()
      .in('barcode', barcodes)
      .select();
    
    if (movementsError) {
      console.error('❌ Error al eliminar movements:', movementsError);
    } else {
      console.log('✅ Eliminados de movements:', deletedMovements?.length || 0);
    }
  }

  return data?.length || 0;
}

export async function getClientStockData(clientId: string): Promise<StockItem[]> {
  const { data: allOut } = await supabase
    .from('client_movements')
    .select('*')
    .eq('client_id', clientId)
    .eq('flow', 'out')
    .order('created_at', { ascending: false })
    .limit(10000);

  const stockMap = new Map<string, {
    totalOut: number;
    countOut: number;
    lastUpdated: string;
    pricesOut: number[];
    plu: string | null;
  }>();

  for (const m of (allOut || [])) {
    const move = dbClientMovementToClientMovement(m);
    if (move.weightKg == null) continue;
    const current = stockMap.get(move.flavorName) || {
      totalOut: 0,
      countOut: 0,
      lastUpdated: move.createdAt,
      pricesOut: [],
      plu: move.plu
    };
    current.totalOut += move.weightKg;
    current.countOut += 1;
    if (move.createdAt > current.lastUpdated) current.lastUpdated = move.createdAt;
    if (move.pricePerKg != null) current.pricesOut.push(move.pricePerKg);
    stockMap.set(move.flavorName, current);
  }

  const result: StockItem[] = [];
  for (const [flavorName, data] of stockMap.entries()) {
    const avgPriceOut = data.pricesOut.length > 0
      ? Math.round(data.pricesOut.reduce((a, b) => a + b, 0) / data.pricesOut.length)
      : null;

    result.push({
      id: uid(),
      flavorName,
      plu: data.plu,
      totalKg: data.totalOut,
      totalIn: 0,
      totalOut: data.totalOut,
      countIn: 0,
      countOut: data.countOut,
      lastUpdated: data.lastUpdated,
      averagePricePerKgIn: null,
      averagePricePerKgOut: avgPriceOut
    });
  }

  return result.sort((a, b) => b.totalKg - a.totalKg);
}

export async function getClientPdfData(clientId: string): Promise<ClientMovement[]> {
  const { data: out } = await supabase
    .from('client_movements')
    .select('*')
    .eq('client_id', clientId)
    .eq('status', 'ok')  // Solo movimientos válidos
    .eq('flow', 'out')    // Solo salidas
    .order('created_at', { ascending: true })
    .limit(2000);

  return (out || []).map(dbClientMovementToClientMovement);
}

export async function migrateOrphanOutflowsToClient(clientName: string): Promise<number> {
  // Buscar el cliente por nombre
  const { data: clients } = await supabase
    .from('clients')
    .select('*')
    .ilike('name', clientName)
    .limit(1);

  if (!clients || clients.length === 0) {
    throw new Error(`Cliente "${clientName}" no encontrado`);
  }

  const client = clients[0];

  // Obtener todos los movimientos huérfanos (flow='out' en tabla movements)
  const { data: orphanMovements } = await supabase
    .from('movements')
    .select('*')
    .eq('flow', 'out');

  if (!orphanMovements || orphanMovements.length === 0) {
    return 0;
  }

  // Insertar cada movimiento en client_movements
  const insertPromises = orphanMovements.map(m => 
    supabase.from('client_movements').insert({
      client_id: client.id,
      flow: m.flow,
      flavor_name: m.flavor_name,
      barcode: m.barcode,
      raw: m.raw,
      weight_kg: m.weight_kg,
      price_per_kg: m.price_per_kg,
      total: m.total,
      status: m.status,
      created_at: m.created_at
    })
  );

  await Promise.all(insertPromises);

  // Eliminar los movimientos huérfanos de la tabla movements
  await supabase
    .from('movements')
    .delete()
    .eq('flow', 'out');

  return orphanMovements.length;
}

export async function deleteMatchingInflows(clientMovements: ClientMovement[]): Promise<number> {
  // Para cada movimiento del cliente, buscar y eliminar un movimiento de entrada que coincida
  let deletedCount = 0;

  for (const clientMovement of clientMovements) {
    // Buscar movimiento de entrada que coincida por gusto y (precio o peso)
    const { data: matchingInflows } = await supabase
      .from('movements')
      .select('*')
      .eq('flow', 'in')
      .eq('flavor_name', clientMovement.flavorName)
      .eq('status', 'ok');

    if (!matchingInflows || matchingInflows.length === 0) continue;

    // Buscar coincidencia por precio o peso
    const match = matchingInflows.find(inflow => 
      (inflow.price_per_kg && clientMovement.pricePerKg && inflow.price_per_kg === clientMovement.pricePerKg) ||
      (inflow.weight_kg && clientMovement.weightKg && Math.abs(parseFloat(inflow.weight_kg) - clientMovement.weightKg) < 0.001)
    );

    if (match) {
      // Eliminar el movimiento de entrada que coincide
      await supabase
        .from('movements')
        .delete()
        .eq('id', match.id);
      
      deletedCount++;
    }
  }

  return deletedCount;
}

export async function getStockForFlavor(flavorName: string): Promise<{ available: number; entrada: number; salida: number }> {
  // Obtener entradas
  const { data: allIn } = await supabase
    .from('movements')
    .select('*')
    .eq('flow', 'in')
    .eq('flavor_name', flavorName)
    .eq('status', 'ok');

  // Obtener salidas generales
  const { data: allOut } = await supabase
    .from('movements')
    .select('*')
    .eq('flow', 'out')
    .eq('flavor_name', flavorName)
    .eq('status', 'ok');

  // Obtener salidas de clientes
  const { data: clientOut } = await supabase
    .from('client_movements')
    .select('*')
    .eq('flow', 'out')
    .eq('flavor_name', flavorName);

  const entrada = (allIn || []).length;
  const salidaGeneral = (allOut || []).length;
  const salidaClientes = (clientOut || []).length;
  const salida = salidaGeneral + salidaClientes;
  const available = entrada - salida;

  return { available, entrada, salida };
}

// Funciones para auditoría de exportaciones PDF
export async function listPdfExports(clientId: string): Promise<any[]> {
  const { data, error } = await supabase
    .from('pdf_exports_audit')
    .select('*')
    .eq('client_id', clientId)
    .order('exported_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function revertPdfExport(exportId: string): Promise<void> {
  // Obtener el registro de auditoría
  const { data: audit, error: fetchError } = await supabase
    .from('pdf_exports_audit')
    .select('*')
    .eq('id', exportId)
    .single();

  if (fetchError) throw fetchError;
  if (!audit) throw new Error('Export audit not found');
  if (!audit.revertible) throw new Error('This export is not revertible');

  // Restaurar los movimientos de entrada eliminados
  const deletedInflows = audit.deleted_inflows as any[];
  for (const inflow of deletedInflows) {
    await supabase
      .from('movements')
      .insert({
        id: inflow.id,
        created_at: inflow.created_at,
        flow: inflow.flow,
        flavor_name: inflow.flavor_name,
        plu: inflow.plu,
        barcode: inflow.barcode,
        raw: inflow.raw,
        weight_kg: inflow.weight_kg,
        price_per_kg: inflow.price_per_kg,
        total: inflow.total,
        status: 'ok'
      });
  }

  // Eliminar los movimientos de cliente que se exportaron
  const exportedMovements = audit.exported_movements as any[];
  for (const movement of exportedMovements) {
    await supabase
      .from('client_movements')
      .delete()
      .eq('id', movement.id);
  }

  // Marcar la auditoría como revertida
  await supabase
    .from('pdf_exports_audit')
    .update({ revertible: false })
    .eq('id', exportId);
}

export async function deletePdfExport(exportId: string): Promise<void> {
  const { error } = await supabase
    .from('pdf_exports_audit')
    .delete()
    .eq('id', exportId);

  if (error) throw error;
}

export async function createPdfExportAudit(
  clientId: string, 
  exportedMovements: any[], 
  deletedInflows: any[]
): Promise<void> {
  const { error } = await supabase
    .from('pdf_exports_audit')
    .insert({
      client_id: clientId,
      exported_movements: exportedMovements,
      deleted_inflows: deletedInflows,
      revertible: true
    });

  if (error) throw error;
}

export async function updateClientMovementPrice(id: string, newPricePerKg: number): Promise<void> {
  // Obtener el movimiento actual para calcular el nuevo total
  const { data: movement, error: fetchError } = await supabase
    .from('client_movements')
    .select('*')
    .eq('id', id)
    .single();

  if (fetchError) throw fetchError;
  if (!movement) throw new Error('Client movement not found');

  const weightKg = movement.weight_kg ? parseFloat(movement.weight_kg) : null;
  const newTotal = weightKg != null ? Math.round(weightKg * newPricePerKg) : null;

  const { error: updateError } = await supabase
    .from('client_movements')
    .update({
      price_per_kg: newPricePerKg,
      total: newTotal
    })
    .eq('id', id);

  if (updateError) throw updateError;
}
