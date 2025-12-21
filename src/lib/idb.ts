import type { Flavor, Movement, Flow } from "./types";
import { uid } from "./utils";

const DB_NAME = "helado_scan_db";
const DB_VER = 2;

const STORE_FLAVORS = "flavors";
const STORE_MOVES = "movements";

type DBFlavor = Flavor;
type DBMove = Movement;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER);

    req.onupgradeneeded = () => {
      const db = req.result;

      if (!db.objectStoreNames.contains(STORE_FLAVORS)) {
        db.createObjectStore(STORE_FLAVORS, { keyPath: "name" });
      }

      if (!db.objectStoreNames.contains(STORE_MOVES)) {
        const st = db.createObjectStore(STORE_MOVES, { keyPath: "id" });
        st.createIndex("by_createdAt", "createdAt");
        st.createIndex("by_flow_createdAt", ["flow", "createdAt"]);
        st.createIndex("by_barcode", "barcode");
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore<T>(storeName: string, mode: IDBTransactionMode, fn: (st: IDBObjectStore) => IDBRequest<T> | void) {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const st = tx.objectStore(storeName);

    let req: IDBRequest<T> | undefined;
    try {
      const r = fn(st);
      if (r) req = r;
    } catch (e) {
      reject(e);
      return;
    }

    tx.oncomplete = () => {
      db.close();
      // si fn no devolvió request, resolvemos con undefined as T
      resolve((req?.result as T) ?? (undefined as unknown as T));
    };
    tx.onerror = () => reject(tx.error);
  });
}

export async function seedFlavorsIfEmpty() {
  const flavors = await listFlavors();
  if (flavors.length) return;

  const defaults = ["Chocolate", "Dulce de leche", "Vainilla", "Frutilla", "Limón", "Maracuyá"];
  for (let i = 0; i < defaults.length; i++) {
    await upsertFlavor(defaults[i]!, i);
  }
}

export async function listFlavors(): Promise<DBFlavor[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_FLAVORS, "readonly");
    const st = tx.objectStore(STORE_FLAVORS);
    const req = st.getAll();

    req.onsuccess = () => {
      db.close();
      const items = (req.result ?? []) as DBFlavor[];
      resolve(items.filter(x => x.isActive).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)));
    };
    req.onerror = () => reject(req.error);
  });
}

export async function upsertFlavor(name: string, sortOrder = 999) {
  const existing = await listFlavors();
  const found = existing.find(f => f.name.toLowerCase() === name.toLowerCase());
  if (found) return;

  const flavor: DBFlavor = {
    id: uid(),
    name,
    sortOrder,
    isActive: true
  };

  await withStore(STORE_FLAVORS, "readwrite", (st) => st.put(flavor));
}

export async function listMovements(flow: Flow, limit = 200): Promise<DBMove[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_MOVES, "readonly");
    const st = tx.objectStore(STORE_MOVES);
    const idx = st.index("by_flow_createdAt");

    const req = idx.openCursor(IDBKeyRange.bound([flow, ""], [flow, "~~~~"]), "prev");
    const rows: DBMove[] = [];

    req.onsuccess = () => {
      const cur = req.result;
      if (!cur || rows.length >= limit) {
        db.close();
        resolve(rows);
        return;
      }
      rows.push(cur.value as DBMove);
      cur.continue();
    };

    req.onerror = () => reject(req.error);
  });
}

export async function insertMovement(input: Omit<DBMove, "id" | "createdAt">): Promise<DBMove> {
  // anti doble-scan: si mismo barcode en últimos 2 segundos, devolvemos el último
  const last = await findRecentByBarcode(input.barcode, 2);
  if (last) return last;

  const move: DBMove = {
    id: uid(),
    createdAt: new Date().toISOString(),
    ...input
  };

  await withStore(STORE_MOVES, "readwrite", (st) => st.put(move));
  return move;
}

export async function voidMovement(id: string) {
  const db = await openDb();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_MOVES, "readwrite");
    const st = tx.objectStore(STORE_MOVES);
    const getReq = st.get(id);

    getReq.onsuccess = () => {
      const row = getReq.result as DBMove | undefined;
      if (!row) {
        db.close();
        resolve();
        return;
      }
      row.status = "void";
      const putReq = st.put(row);
      putReq.onsuccess = () => {
        db.close();
        resolve();
      };
      putReq.onerror = () => reject(putReq.error);
    };

    getReq.onerror = () => reject(getReq.error);
  });
}

async function findRecentByBarcode(barcode: string, seconds: number): Promise<DBMove | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_MOVES, "readonly");
    const st = tx.objectStore(STORE_MOVES);
    const idx = st.index("by_barcode");
    const req = idx.openCursor(IDBKeyRange.only(barcode), "prev");

    req.onsuccess = () => {
      const cur = req.result;
      if (!cur) {
        db.close();
        resolve(null);
        return;
      }
      const row = cur.value as DBMove;
      const ageSec = Math.abs((Date.now() - new Date(row.createdAt).getTime()) / 1000);
      db.close();
      resolve(ageSec <= seconds ? row : null);
    };

    req.onerror = () => reject(req.error);
  });
}

export async function exportCsv(): Promise<string> {
  const out = await listMovements("out", 2000);
  const inn = await listMovements("in", 2000);
  const rows = [...out, ...inn].sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const header = ["createdAt","flow","flavorName","weightKg","pricePerKg","total","barcode","status","raw"].join(",");
  const lines = rows.map(r => [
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
