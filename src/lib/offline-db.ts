import type { Transaction } from "./types";

const DB_NAME = "mon_budget_offline_db";
const DB_VERSION = 1;
const STORE_TX = "transactions";
const STORE_META = "meta";
const STORE_OUTBOX = "outbox";

export type OutboxOperation =
  | {
      id: string;
      kind: "create";
      tempId: string;
      payload: Record<string, unknown>;
      createdAt: number;
    }
  | {
      id: string;
      kind: "update";
      targetId: string;
      payload: Record<string, unknown>;
      createdAt: number;
    }
  | {
      id: string;
      kind: "delete";
      targetId: string;
      createdAt: number;
    };

function isIndexedDbAvailable(): boolean {
  return typeof window !== "undefined" && "indexedDB" in window;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbAvailable()) {
      reject(new Error("IndexedDB indisponible"));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_TX)) {
        db.createObjectStore(STORE_TX, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
        db.createObjectStore(STORE_OUTBOX, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveTransactionsCache(
  transactions: Transaction[]
): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_TX, STORE_META], "readwrite");
    const store = tx.objectStore(STORE_TX);
    store.clear();
    for (const item of transactions) {
      store.put(item);
    }
    const meta = tx.objectStore(STORE_META);
    meta.put({ key: "lastSyncAt", value: new Date().toISOString() });
    meta.put({ key: "unlocked", value: true });

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function loadTransactionsCache(): Promise<{
  transactions: Transaction[];
  lastSyncAt: string | null;
  unlocked: boolean;
}> {
  if (!isIndexedDbAvailable()) {
    return { transactions: [], lastSyncAt: null, unlocked: false };
  }
  const db = await openDb();
  const result = await new Promise<{
    transactions: Transaction[];
    lastSyncAt: string | null;
    unlocked: boolean;
  }>((resolve, reject) => {
    const tx = db.transaction([STORE_TX, STORE_META], "readonly");
    const txReq = tx.objectStore(STORE_TX).getAll();
    const syncReq = tx.objectStore(STORE_META).get("lastSyncAt");
    const unlockReq = tx.objectStore(STORE_META).get("unlocked");

    tx.oncomplete = () => {
      const list = (txReq.result as Transaction[] | undefined) ?? [];
      list.sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
      );
      resolve({
        transactions: list,
        lastSyncAt: (syncReq.result?.value as string | undefined) ?? null,
        unlocked: Boolean(unlockReq.result?.value),
      });
    };
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  return result;
}

export async function clearOfflineCache(): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(
      [STORE_TX, STORE_META, STORE_OUTBOX],
      "readwrite"
    );
    tx.objectStore(STORE_TX).clear();
    tx.objectStore(STORE_META).clear();
    tx.objectStore(STORE_OUTBOX).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function enqueueOutboxOp(op: OutboxOperation): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_OUTBOX, "readwrite");
    tx.objectStore(STORE_OUTBOX).put(op);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function listOutboxOps(): Promise<OutboxOperation[]> {
  if (!isIndexedDbAvailable()) return [];
  const db = await openDb();
  const ops = await new Promise<OutboxOperation[]>((resolve, reject) => {
    const tx = db.transaction(STORE_OUTBOX, "readonly");
    const req = tx.objectStore(STORE_OUTBOX).getAll();
    tx.oncomplete = () => {
      const list = (req.result as OutboxOperation[] | undefined) ?? [];
      list.sort((a, b) => a.createdAt - b.createdAt);
      resolve(list);
    };
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  return ops;
}

export async function removeOutboxOp(id: string): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_OUTBOX, "readwrite");
    tx.objectStore(STORE_OUTBOX).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}
