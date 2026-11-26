/**
 * Offline queue for POST/PUT requests.
 * Stores failed requests in IndexedDB and syncs when connection returns.
 */

const DB_NAME = "tuvia-offline-queue";
const STORE_NAME = "pending-requests";
const DB_VERSION = 1;

export interface QueuedRequest {
  id: string;
  method: string;
  url: string;
  body: string | undefined;
  headers: Record<string, string>;
  createdAt: number;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
    req.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
  });
}

export async function enqueue(request: Omit<QueuedRequest, "id" | "createdAt">): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_NAME, "readwrite");
  const store = tx.objectStore(STORE_NAME);
  const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  store.add({
    ...request,
    id,
    createdAt: Date.now(),
  });
  db.close();
}

export async function dequeue(id: string): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_NAME, "readwrite");
  tx.objectStore(STORE_NAME).delete(id);
  db.close();
}

export async function getAll(): Promise<QueuedRequest[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      db.close();
      resolve(req.result ?? []);
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

export async function getPendingCount(): Promise<number> {
  const items = await getAll();
  return items.length;
}

/** Replay queued requests when back online. */
export async function processPendingQueue(): Promise<void> {
  const items = await getAll();
  for (const item of items) {
    try {
      const res = await fetch(item.url, {
        method: item.method,
        headers: item.headers,
        body: item.body,
      });
      if (res.ok) {
        await dequeue(item.id);
      }
    } catch {
      // Leave in queue for next retry
    }
  }
}
