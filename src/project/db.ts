const DB_NAME = "gallery-video-maker";
const HANDLE_STORE = "fileHandles";

let database: null | Promise<IDBDatabase> = null;

export async function deleteValue(key: string): Promise<void> {
  const store = (await openDb())
    .transaction(HANDLE_STORE, "readwrite")
    .objectStore(HANDLE_STORE);
  await requestToPromise(store.delete(key));
}

export async function getValue<T>(key: string): Promise<T | undefined> {
  const store = (await openDb())
    .transaction(HANDLE_STORE)
    .objectStore(HANDLE_STORE);
  return (await requestToPromise(store.get(key))) as T | undefined;
}

export async function getValuesWithPrefix<T>(
  prefix: string
): Promise<{ key: string; value: T }[]> {
  const store = (await openDb())
    .transaction(HANDLE_STORE)
    .objectStore(HANDLE_STORE);
  const range = IDBKeyRange.bound(prefix, `${prefix}￿`);
  const [keys, values] = await Promise.all([
    requestToPromise(store.getAllKeys(range)),
    requestToPromise(store.getAll(range)),
  ]);
  return keys.map((key, index) => ({
    key: String(key),
    value: values[index] as T,
  }));
}

export async function setValue(key: string, value: unknown): Promise<void> {
  const store = (await openDb())
    .transaction(HANDLE_STORE, "readwrite")
    .objectStore(HANDLE_STORE);
  await requestToPromise(store.put(value, key));
}

function openDb(): Promise<IDBDatabase> {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore(HANDLE_STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return database;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
