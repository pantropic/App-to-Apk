// Persistent directory storage using File System Access API + IndexedDB
// with graceful fallback when running inside restricted browsers or iframes.

const DB_NAME = 'parcel_fs_db_v2';
const STORE_NAME = 'handles';
const HANDLE_KEY = 'save_directory';

export interface FileSystemDirectoryHandleLike {
  name: string;
  queryPermission?: (descriptor: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (descriptor: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
  getFileHandle: (
    name: string,
    options?: { create?: boolean },
  ) => Promise<{
    createWritable: () => Promise<{
      write: (data: BlobPart) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
}

export function isDirectoryPickerSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
}

function openHandleDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function saveDirectoryHandle(
  handle: FileSystemDirectoryHandleLike,
): Promise<void> {
  try {
    const db = await openHandleDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(handle, HANDLE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore IndexedDB restriction errors
  }
}

export async function loadDirectoryHandle(): Promise<FileSystemDirectoryHandleLike | null> {
  try {
    const db = await openHandleDb();
    const handle = await new Promise<FileSystemDirectoryHandleLike | null>(
      (resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(HANDLE_KEY);
        req.onsuccess = () =>
          resolve((req.result as FileSystemDirectoryHandleLike | undefined) ?? null);
        req.onerror = () => reject(req.error);
      },
    );
    db.close();
    return handle;
  } catch {
    return null;
  }
}

export async function clearDirectoryHandle(): Promise<void> {
  try {
    const db = await openHandleDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(HANDLE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}

export type PickDirectoryResult =
  | { status: 'selected'; name: string; nativeHandle: boolean }
  | { status: 'cancelled' }
  | { status: 'unsupported' };

export async function pickNativeSaveDirectory(): Promise<PickDirectoryResult> {
  if (!isDirectoryPickerSupported()) {
    return { status: 'unsupported' };
  }
  try {
    const picker = (
      window as unknown as {
        showDirectoryPicker: (opts?: {
          id?: string;
          mode?: 'read' | 'readwrite';
        }) => Promise<FileSystemDirectoryHandleLike>;
      }
    ).showDirectoryPicker;

    const handle = await picker({
      id: 'parcel-apk-exports',
      mode: 'readwrite',
    });
    await saveDirectoryHandle(handle);
    return { status: 'selected', name: handle.name, nativeHandle: true };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { status: 'cancelled' };
    }
    // Cross-origin iframes throw SecurityError when calling showDirectoryPicker
    return { status: 'unsupported' };
  }
}

export async function writeBytesToPersistedDirectory(
  bytes: Uint8Array,
  filename: string,
): Promise<{ ok: boolean; directoryName?: string }> {
  const handle = await loadDirectoryHandle();
  if (!handle) return { ok: false };

  try {
    if (handle.queryPermission) {
      let perm = await handle.queryPermission({ mode: 'readwrite' });
      if (perm !== 'granted' && handle.requestPermission) {
        perm = await handle.requestPermission({ mode: 'readwrite' });
      }
      if (perm !== 'granted') {
        return { ok: false };
      }
    }

    const fileHandle = await handle.getFileHandle(filename, { create: true });
    const writable = await fileHandle.createWritable();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    await writable.write(new Blob([copy.buffer], { type: 'application/vnd.android.package-archive' }));
    await writable.close();
    return { ok: true, directoryName: handle.name };
  } catch {
    return { ok: false };
  }
}
