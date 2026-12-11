import { generateSafeId } from './utils';

export const LOCAL_IMG_URI_PREFIX = 'localimg://';

const DB_NAME = 'kumo_atelier_image_vault_v1';
const DB_VERSION = 1;
const STORE_NAME = 'images';
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB source file allowed
const MAX_DIMENSION = 1600; // Crisp high-res stored locally on user's own device

interface StoredLocalImage {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  blob: Blob;
  createdAt: number;
}

export interface LocalVaultStats {
  count: number;
  totalBytes: number;
}

// In-memory object URL cache for instant, flicker-free image rendering
const objectUrlCache = new Map<string, string>();
const vaultListeners = new Set<() => void>();
let dbPromise: Promise<IDBDatabase> | null = null;

function notifyVaultListeners() {
  vaultListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // Ignore individual subscriber errors
    }
  });
}

export function subscribeLocalVault(listener: () => void): () => void {
  vaultListeners.add(listener);
  return () => {
    vaultListeners.delete(listener);
  };
}

export function extractLocalImageId(src?: string | null): string | null {
  if (!src || !src.startsWith(LOCAL_IMG_URI_PREFIX)) return null;
  const id = src.slice(LOCAL_IMG_URI_PREFIX.length).trim();
  return /^[a-zA-Z0-9_-]+$/.test(id) ? id : null;
}

export function isLocalImageUri(src?: string | null): boolean {
  return Boolean(extractLocalImageId(src));
}

function openVaultDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Trình duyệt hiện tại không hỗ trợ lưu ảnh cục bộ (IndexedDB).'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(new Error('Không thể mở kho lưu ảnh trên thiết bị này.'));
    };
  });

  return dbPromise;
}

/**
 * Lightly optimizes huge camera photos (e.g. 4000px iPhone photos -> max 1600px crisp JPEG)
 * while keeping PNG/transparent images or already-small files crisp.
 */
async function optimizeImageBlobForDevice(file: File): Promise<{ blob: Blob; mimeType: string }> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WEBP...).');
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Ảnh vượt quá 20 MB. Vui lòng chọn ảnh nhỏ hơn.');
  }

  // Keep small images (< 450 KB) untouched at original quality
  if (file.size <= 450 * 1024) {
    return { blob: file, mimeType: file.type || 'image/jpeg' };
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => resolve({ blob: file, mimeType: file.type || 'image/jpeg' });
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve({ blob: file, mimeType: file.type || 'image/jpeg' });
      img.onload = () => {
        const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ blob: file, mimeType: file.type || 'image/jpeg' });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const outMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        canvas.toBlob(
          (blob) => {
            if (blob && blob.size < file.size) {
              resolve({ blob, mimeType: outMime });
            } else {
              resolve({ blob: file, mimeType: file.type || 'image/jpeg' });
            }
          },
          outMime,
          0.86
        );
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function saveImageToLocalVault(file: File): Promise<{
  id: string;
  uri: string;
  fileName: string;
  size: number;
}> {
  const { blob, mimeType } = await optimizeImageBlobForDevice(file);
  const id = generateSafeId('limg');
  const record: StoredLocalImage = {
    id,
    fileName: file.name.slice(0, 120) || `${id}.jpg`,
    mimeType,
    size: blob.size,
    blob,
    createdAt: Date.now(),
  };

  const db = await openVaultDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(new Error('Không thể lưu ảnh vào bộ nhớ thiết bị (có thể bộ nhớ đã đầy).'));
  });

  // Prime object URL immediately
  try {
    const url = URL.createObjectURL(blob);
    objectUrlCache.set(id, url);
  } catch {
    // Non-fatal
  }

  notifyVaultListeners();

  return {
    id,
    uri: `${LOCAL_IMG_URI_PREFIX}${id}`,
    fileName: record.fileName,
    size: record.size,
  };
}

export async function getLocalImageObjectUrl(id: string): Promise<string | null> {
  const cached = objectUrlCache.get(id);
  if (cached) return cached;

  try {
    const db = await openVaultDB();
    const record = await new Promise<StoredLocalImage | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result as StoredLocalImage | undefined);
      req.onerror = () => reject(req.error);
    });

    if (!record || !record.blob) return null;
    const url = URL.createObjectURL(record.blob);
    objectUrlCache.set(id, url);
    return url;
  } catch {
    return null;
  }
}

export async function deleteLocalImageFromVault(id: string): Promise<void> {
  const cached = objectUrlCache.get(id);
  if (cached) {
    try {
      URL.revokeObjectURL(cached);
    } catch {
      // Ignore
    }
    objectUrlCache.delete(id);
  }

  try {
    const db = await openVaultDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Non-fatal if already gone
  }
  notifyVaultListeners();
}

export async function getLocalVaultStats(): Promise<LocalVaultStats> {
  try {
    const db = await openVaultDB();
    const items = await new Promise<StoredLocalImage[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as StoredLocalImage[]) || []);
      req.onerror = () => reject(req.error);
    });
    const totalBytes = items.reduce((sum, item) => sum + (item.size || item.blob?.size || 0), 0);
    return { count: items.length, totalBytes };
  } catch {
    return { count: 0, totalBytes: 0 };
  }
}

export function formatBytesVN(bytes: number): string {
  if (bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Không thể đọc dữ liệu ảnh.'));
    reader.readAsDataURL(blob);
  });
}

function dataUrlToBlob(dataUrl: string, fallbackMime: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header?.match(/data:([^;]+);base64/);
  const mime = mimeMatch ? mimeMatch[1] : fallbackMime || 'image/jpeg';
  const binary = atob(base64 || '');
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

interface BackupPayload {
  app: 'kumo-atelier';
  version: 1;
  exportedAt: string;
  images: {
    id: string;
    fileName: string;
    mimeType: string;
    createdAt: number;
    dataUrl: string;
  }[];
}

export async function exportLocalImagesBackup(): Promise<number> {
  const db = await openVaultDB();
  const items = await new Promise<StoredLocalImage[]>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve((req.result as StoredLocalImage[]) || []);
    req.onerror = () => reject(req.error);
  });

  if (items.length === 0) {
    throw new Error('Chưa có ảnh nào lưu trên thiết bị này để sao lưu.');
  }

  const serialized = await Promise.all(
    items.map(async (item) => ({
      id: item.id,
      fileName: item.fileName,
      mimeType: item.mimeType || item.blob.type || 'image/jpeg',
      createdAt: item.createdAt || Date.now(),
      dataUrl: await blobToDataUrl(item.blob),
    }))
  );

  const payload: BackupPayload = {
    app: 'kumo-atelier',
    version: 1,
    exportedAt: new Date().toISOString(),
    images: serialized,
  };

  const jsonBlob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
  const url = URL.createObjectURL(jsonBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `kumo-anh-mau-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  return items.length;
}

export async function importLocalImagesBackup(file: File): Promise<number> {
  const text = await file.text();
  let parsed: BackupPayload;
  try {
    parsed = JSON.parse(text) as BackupPayload;
  } catch {
    throw new Error('File sao lưu không đúng định dạng Kumo Atelier (.json).');
  }

  if (parsed?.app !== 'kumo-atelier' || !Array.isArray(parsed.images)) {
    throw new Error('File này không phải gói sao lưu ảnh của Kumo Atelier.');
  }

  const db = await openVaultDB();
  let importedCount = 0;

  for (const item of parsed.images) {
    if (!item?.id || typeof item.dataUrl !== 'string' || !item.dataUrl.startsWith('data:image/')) {
      continue;
    }
    const blob = dataUrlToBlob(item.dataUrl, item.mimeType || 'image/jpeg');
    const record: StoredLocalImage = {
      id: item.id,
      fileName: item.fileName || `${item.id}.jpg`,
      mimeType: blob.type || item.mimeType || 'image/jpeg',
      size: blob.size,
      blob,
      createdAt: Number(item.createdAt) || Date.now(),
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    // Refresh in-memory URL cache
    const prev = objectUrlCache.get(record.id);
    if (prev) {
      try {
        URL.revokeObjectURL(prev);
      } catch {
        // Ignore
      }
    }
    objectUrlCache.set(record.id, URL.createObjectURL(blob));
    importedCount += 1;
  }

  notifyVaultListeners();
  return importedCount;
}
