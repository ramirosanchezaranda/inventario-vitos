import type { Flavor, Movement, Flow, StockItem } from "./types";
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
  
  // Si ya hay gustos, no hacer nada
  if (existing && existing.length > 0) {
    return;
  }

  // Solo insertar si la tabla está vacía
  const catalog: Array<{ sortOrder: number; name: string; plu: string; pricePerKg?: number }> = [
    { sortOrder: 1, name: "Dulce de leche", plu: "000000" },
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
  // Anti doble-scan: verificar si existe un barcode idéntico en los últimos 2 segundos
  const twoSecondsAgo = new Date(Date.now() - 2000).toISOString();
  const { data: recent } = await supabase
    .from('movements')
    .select('*')
    .eq('barcode', input.barcode)
    .gte('created_at', twoSecondsAgo)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  if (recent) return dbMovementToMovement(recent);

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

  const allFlavors = await listFlavors();

  const stockMap = new Map<string, { 
    totalIn: number; 
    totalOut: number; 
    lastUpdated: string; 
    pricesIn: number[];
    pricesOut: number[];
  }>();

  // Inicializar todos los sabores con 0 kg
  for (const flavor of allFlavors) {
    stockMap.set(flavor.name, { 
      totalIn: 0, 
      totalOut: 0, 
      lastUpdated: new Date().toISOString(), 
      pricesIn: [],
      pricesOut: []
    });
  }

  // Sumar entradas
  for (const m of (allIn || [])) {
    const move = dbMovementToMovement(m);
    if (move.weightKg == null) continue;
    const current = stockMap.get(move.flavorName) || { 
      totalIn: 0, 
      totalOut: 0, 
      lastUpdated: move.createdAt, 
      pricesIn: [],
      pricesOut: []
    };
    current.totalIn += move.weightKg;
    if (move.createdAt > current.lastUpdated) current.lastUpdated = move.createdAt;
    if (move.pricePerKg != null) current.pricesIn.push(move.pricePerKg);
    stockMap.set(move.flavorName, current);
  }

  // Sumar salidas
  for (const m of (allOut || [])) {
    const move = dbMovementToMovement(m);
    if (move.weightKg == null) continue;
    const current = stockMap.get(move.flavorName) || { 
      totalIn: 0, 
      totalOut: 0, 
      lastUpdated: move.createdAt, 
      pricesIn: [],
      pricesOut: []
    };
    current.totalOut += move.weightKg;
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
      totalKg: data.totalIn - data.totalOut, // Stock disponible = entrada - salida
      totalIn: data.totalIn,
      totalOut: data.totalOut,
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
