import type { PendingSync, Workspace } from "@/lib/workspace-types";

const DATABASE_NAME = "continuum-local";
const DATABASE_VERSION = 2;
const STORE_NAME = "workspaces";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is unavailable in this browser."));
      return;
    }

    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
      if (!database.objectStoreNames.contains("outbox")) {
        database.createObjectStore("outbox", { keyPath: "workspaceId" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local storage."));
  });
}

export async function listWorkspaces(): Promise<Workspace[]> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).getAll();
    request.onsuccess = () => {
      resolve((request.result as Workspace[]).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
      database.close();
    };
    request.onerror = () => {
      reject(request.error ?? new Error("Could not read workspaces."));
      database.close();
    };
  });
}

export async function putWorkspace(workspace: Workspace): Promise<void> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).put(workspace);
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error("Could not save workspace."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error("Workspace save was cancelled."));
    };
  });
}

export async function deleteWorkspace(id: string): Promise<void> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).delete(id);
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error("Could not delete workspace."));
    };
  });
}

export async function replaceWorkspaces(workspaces: Workspace[]): Promise<void> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction([STORE_NAME, "outbox"], "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    store.clear();
    transaction.objectStore("outbox").clear();
    for (const workspace of workspaces) store.put(workspace);
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error("Could not import backup."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error("Backup import was cancelled."));
    };
  });
}

export async function saveWorkspaceAndQueue(workspace: Workspace): Promise<void> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction([STORE_NAME, "outbox"], "readwrite");
    transaction.objectStore(STORE_NAME).put(workspace);
    const outbox = transaction.objectStore("outbox");
    const request = outbox.get(workspace.id);
    request.onsuccess = () => {
      const previous = request.result as PendingSync | undefined;
      const pending: PendingSync = {
        workspaceId: workspace.id,
        operationId: previous?.operationId ?? crypto.randomUUID(),
        expectedVersion: previous?.expectedVersion ?? workspace.remoteVersion ?? 0,
        title: workspace.title,
        state: { note: workspace.note, tasks: workspace.tasks, context: workspace.context },
        queuedAt: previous?.queuedAt ?? new Date().toISOString(),
      };
      outbox.put(pending);
    };
    transaction.oncomplete = () => { database.close(); resolve(); };
    transaction.onerror = () => { database.close(); reject(transaction.error ?? new Error("Could not queue local changes.")); };
    transaction.onabort = () => { database.close(); reject(transaction.error ?? new Error("Local sync queue update was cancelled.")); };
  });
}

export async function listPendingSync(): Promise<PendingSync[]> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction("outbox", "readonly");
    const request = transaction.objectStore("outbox").getAll();
    request.onsuccess = () => { resolve(request.result as PendingSync[]); database.close(); };
    request.onerror = () => { reject(request.error ?? new Error("Could not read pending sync operations.")); database.close(); };
  });
}

export async function removePendingSync(workspaceId: string): Promise<void> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction("outbox", "readwrite");
    transaction.objectStore("outbox").delete(workspaceId);
    transaction.oncomplete = () => { database.close(); resolve(); };
    transaction.onerror = () => { database.close(); reject(transaction.error ?? new Error("Could not acknowledge sync operation.")); };
  });
}
