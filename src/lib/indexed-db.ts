export const LOCAL_DB_NAME = 'my-pmpi-local-db';
export const LOCAL_DB_VERSION = 3;

export const LOCAL_DB_STORES = {
  employees: 'employees',
  submissions: 'submissions',
  kpiRecords: 'kpiRecords',
  kpiGeneral: 'kpiGeneral',
  leaveRequests: 'leaveRequests',
  letterNumberRegisters: 'letterNumberRegisters',
  syncOutbox: 'syncOutbox',
  meta: 'meta',
} as const;

export type LocalDbStoreName = (typeof LOCAL_DB_STORES)[keyof typeof LOCAL_DB_STORES];

export interface LocalDbMetaRecord {
  key: string;
  schemaVersion: number;
  updatedAt: string;
  recordCount: number;
  seedTag?: string;
}

export interface LocalDatabaseDriver {
  getAll<T>(storeName: LocalDbStoreName): Promise<T[]>;
  get<T>(storeName: LocalDbStoreName, key: string): Promise<T | null>;
  put<T>(storeName: LocalDbStoreName, record: T): Promise<void>;
  delete(storeName: LocalDbStoreName, key: string): Promise<void>;
  clear(storeName: LocalDbStoreName): Promise<void>;
  putRecordWithMeta<T>(
    storeName: LocalDbStoreName,
    record: T,
    metaRecord: LocalDbMetaRecord,
  ): Promise<void>;
  deleteRecordWithMeta(
    storeName: LocalDbStoreName,
    key: string,
    metaRecord: LocalDbMetaRecord,
  ): Promise<void>;
  replaceAllWithMeta<T>(
    storeName: LocalDbStoreName,
    records: readonly T[],
    metaRecord: LocalDbMetaRecord,
  ): Promise<void>;
  clearStoreAndMeta(storeName: LocalDbStoreName, metaKey: string): Promise<void>;
}

const STORE_KEY_PATHS: Record<LocalDbStoreName, string> = {
  employees: 'id',
  submissions: 'id',
  kpiRecords: 'id',
  kpiGeneral: 'key',
  leaveRequests: 'id',
  letterNumberRegisters: 'id',
  syncOutbox: 'id',
  meta: 'key',
};

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('IndexedDB request failed.'));
  });
}

function transactionToPromise(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed.'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted.'));
  });
}

export class BrowserIndexedDbDriver implements LocalDatabaseDriver {
  private readonly dbName: string;
  private readonly version: number;
  private dbPromise: Promise<IDBDatabase> | null = null;

  constructor(dbName = LOCAL_DB_NAME, version = LOCAL_DB_VERSION) {
    this.dbName = dbName;
    this.version = version;
  }

  private openDatabase(): Promise<IDBDatabase> {
    if (this.dbPromise) {
      return this.dbPromise;
    }

    if (typeof globalThis.indexedDB === 'undefined') {
      return Promise.reject(new Error('IndexedDB is unavailable in this runtime.'));
    }

    this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      let request: IDBOpenDBRequest;
      try {
        request = globalThis.indexedDB.open(this.dbName, this.version);
      } catch (error) {
        this.dbPromise = null;
        reject(error);
        return;
      }

      request.onupgradeneeded = () => {
        const db = request.result;
        for (const storeName of Object.values(LOCAL_DB_STORES)) {
          if (!db.objectStoreNames.contains(storeName)) {
            const store = db.createObjectStore(storeName, {
              keyPath: STORE_KEY_PATHS[storeName],
            });
            if (storeName === LOCAL_DB_STORES.employees) {
              store.createIndex('by_employeeCode', 'employeeCode', { unique: false });
            }
          }
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          this.dbPromise = null;
        };
        db.onclose = () => {
          this.dbPromise = null;
        };
        resolve(db);
      };

      request.onerror = () => {
        this.dbPromise = null;
        reject(request.error ?? new Error('Failed to open IndexedDB database.'));
      };

      request.onblocked = () => {
        this.dbPromise = null;
        reject(new Error('IndexedDB open request was blocked.'));
      };
    });

    return this.dbPromise;
  }

  async getAll<T>(storeName: LocalDbStoreName): Promise<T[]> {
    const db = await this.openDatabase();
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const items = await requestToPromise<T[]>(store.getAll() as IDBRequest<T[]>);
    await transactionToPromise(tx);
    return items;
  }

  async get<T>(storeName: LocalDbStoreName, key: string): Promise<T | null> {
    const db = await this.openDatabase();
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const item = await requestToPromise<T | undefined>(store.get(key) as IDBRequest<T | undefined>);
    await transactionToPromise(tx);
    return item ?? null;
  }

  async put<T>(storeName: LocalDbStoreName, record: T): Promise<void> {
    const db = await this.openDatabase();
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(record);
    await transactionToPromise(tx);
  }

  async delete(storeName: LocalDbStoreName, key: string): Promise<void> {
    const db = await this.openDatabase();
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    await transactionToPromise(tx);
  }

  async clear(storeName: LocalDbStoreName): Promise<void> {
    const db = await this.openDatabase();
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).clear();
    await transactionToPromise(tx);
  }

  async putRecordWithMeta<T>(
    storeName: LocalDbStoreName,
    record: T,
    metaRecord: LocalDbMetaRecord,
  ): Promise<void> {
    const db = await this.openDatabase();
    const tx = db.transaction([storeName, LOCAL_DB_STORES.meta], 'readwrite');
    tx.objectStore(storeName).put(record);
    tx.objectStore(LOCAL_DB_STORES.meta).put(metaRecord);
    await transactionToPromise(tx);
  }

  async deleteRecordWithMeta(
    storeName: LocalDbStoreName,
    key: string,
    metaRecord: LocalDbMetaRecord,
  ): Promise<void> {
    const db = await this.openDatabase();
    const tx = db.transaction([storeName, LOCAL_DB_STORES.meta], 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.objectStore(LOCAL_DB_STORES.meta).put(metaRecord);
    await transactionToPromise(tx);
  }

  async replaceAllWithMeta<T>(
    storeName: LocalDbStoreName,
    records: readonly T[],
    metaRecord: LocalDbMetaRecord,
  ): Promise<void> {
    const db = await this.openDatabase();
    const tx = db.transaction([storeName, LOCAL_DB_STORES.meta], 'readwrite');
    const store = tx.objectStore(storeName);
    store.clear();
    for (const record of records) {
      store.put(record);
    }
    tx.objectStore(LOCAL_DB_STORES.meta).put(metaRecord);
    await transactionToPromise(tx);
  }

  async clearStoreAndMeta(storeName: LocalDbStoreName, metaKey: string): Promise<void> {
    const db = await this.openDatabase();
    const tx = db.transaction([storeName, LOCAL_DB_STORES.meta], 'readwrite');
    tx.objectStore(storeName).clear();
    tx.objectStore(LOCAL_DB_STORES.meta).delete(metaKey);
    await transactionToPromise(tx);
  }
}

/**
 * Per-record in-memory IndexedDB simulator for deterministic unit tests.
 * Stores individual cloned records keyed by store keyPath ('id' or 'key').
 */
export class MemoryLocalDatabaseDriver implements LocalDatabaseDriver {
  private readonly stores = new Map<LocalDbStoreName, Map<string, unknown>>();

  constructor() {
    for (const storeName of Object.values(LOCAL_DB_STORES)) {
      this.stores.set(storeName, new Map());
    }
  }

  private requireStore(storeName: LocalDbStoreName): Map<string, unknown> {
    let map = this.stores.get(storeName);
    if (!map) {
      map = new Map();
      this.stores.set(storeName, map);
    }
    return map;
  }

  private extractKey(storeName: LocalDbStoreName, record: unknown): string {
    const keyPath = STORE_KEY_PATHS[storeName];
    if (
      typeof record === 'object' &&
      record !== null &&
      keyPath in record &&
      typeof (record as Record<string, unknown>)[keyPath] === 'string'
    ) {
      return (record as Record<string, string>)[keyPath];
    }
    throw new Error(`Record missing keyPath "${keyPath}" for store "${storeName}".`);
  }

  async getAll<T>(storeName: LocalDbStoreName): Promise<T[]> {
    const map = this.requireStore(storeName);
    return structuredClone([...map.values()]) as T[];
  }

  async get<T>(storeName: LocalDbStoreName, key: string): Promise<T | null> {
    const map = this.requireStore(storeName);
    if (!map.has(key)) return null;
    return structuredClone(map.get(key)) as T;
  }

  async put<T>(storeName: LocalDbStoreName, record: T): Promise<void> {
    const map = this.requireStore(storeName);
    const key = this.extractKey(storeName, record);
    map.set(key, structuredClone(record));
  }

  async delete(storeName: LocalDbStoreName, key: string): Promise<void> {
    this.requireStore(storeName).delete(key);
  }

  async clear(storeName: LocalDbStoreName): Promise<void> {
    this.requireStore(storeName).clear();
  }

  async putRecordWithMeta<T>(
    storeName: LocalDbStoreName,
    record: T,
    metaRecord: LocalDbMetaRecord,
  ): Promise<void> {
    await this.put(storeName, record);
    await this.put(LOCAL_DB_STORES.meta, metaRecord);
  }

  async deleteRecordWithMeta(
    storeName: LocalDbStoreName,
    key: string,
    metaRecord: LocalDbMetaRecord,
  ): Promise<void> {
    await this.delete(storeName, key);
    await this.put(LOCAL_DB_STORES.meta, metaRecord);
  }

  async replaceAllWithMeta<T>(
    storeName: LocalDbStoreName,
    records: readonly T[],
    metaRecord: LocalDbMetaRecord,
  ): Promise<void> {
    await this.clear(storeName);
    for (const record of records) {
      await this.put(storeName, record);
    }
    await this.put(LOCAL_DB_STORES.meta, metaRecord);
  }

  async clearStoreAndMeta(storeName: LocalDbStoreName, metaKey: string): Promise<void> {
    await this.clear(storeName);
    await this.delete(LOCAL_DB_STORES.meta, metaKey);
  }
}

let sharedBrowserDriver: BrowserIndexedDbDriver | null = null;

export function resolveBrowserIndexedDb(): LocalDatabaseDriver | null {
  try {
    if (typeof globalThis.indexedDB === 'undefined') {
      return null;
    }
    if (!sharedBrowserDriver) {
      sharedBrowserDriver = new BrowserIndexedDbDriver();
    }
    return sharedBrowserDriver;
  } catch {
    return null;
  }
}
