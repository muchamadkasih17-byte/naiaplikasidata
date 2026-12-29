import { PhotoCategory } from '../types/client';

export const OFFLINE_DB_NAME = 'nai_offline_db';
export const OFFLINE_DB_VERSION = 1;
export const STORE_DRAFTS = 'drafts';
export const STORE_QUEUE = 'sync_queue';
export const STORE_RECEIPTS = 'sent_receipts';
export const STORE_META = 'meta';

export const MAX_PDF_BYTES = 5 * 1024 * 1024; // 5 MB
export const DOC_PHOTO_MAX_WIDTH = 1200;
export const DOC_PHOTO_JPEG_QUALITY = 0.75;

export interface OfflineDocBlobEntry {
  blob: Blob;
  fileName: string;
  mimeType: string;
  width?: number;
  height?: number;
  sizeKB: number;
}

export interface OfflineDraftRecord {
  draftKey: string;
  payload: Record<string, unknown>;
  docBlobs?: Partial<Record<PhotoCategory, OfflineDocBlobEntry>>;
  savedAt: string;
}

export interface SyncQueueItem {
  idAntrian: string;
  type: 'text' | 'document';
  status: 'pending';
  noRekamMedis: string;
  namaKlien: string;
  namaKonselor: string;
  waktuInput: string;
  rowNumber?: number;
  originalNamaLengkap?: string;
  changedFields?: Record<string, string | number>;
  deletedPhotoUrls?: string[];
  createdById?: string;
  createdByName?: string;
  dischargedById?: string;
  dischargedByName?: string;
  jenisDokumen?: PhotoCategory;
  columnKey?: string;
  folderId?: string;
  fileName?: string;
  mimeType?: string;
  fileBlob?: Blob;
  attempts: number;
  lastError?: string;
  createdAt: string;
}

export interface SentReceiptRecord {
  key: string; // `${rmNormalized}::text` or `${rmNormalized}::doc::${jenisDokumen}`
  idAntrian: string;
  type: 'text' | 'document';
  noRekamMedis: string;
  jenisDokumen?: PhotoCategory;
  fileName?: string;
  waktuInput: string;
  syncedAt: string;
  url?: string;
}

let dbPromise: Promise<IDBDatabase> | null = null;

export function generateQueueId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function normalizeRmKey(rm: string | undefined | null): string {
  return String(rm || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

export function openOfflineDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB tidak tersedia di browser ini.'));
      return;
    }
    const req = indexedDB.open(OFFLINE_DB_NAME, OFFLINE_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
        db.createObjectStore(STORE_DRAFTS, { keyPath: 'draftKey' });
      }
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        const q = db.createObjectStore(STORE_QUEUE, { keyPath: 'idAntrian' });
        q.createIndex('by_rm', 'noRekamMedis', { unique: false });
        q.createIndex('by_type', 'type', { unique: false });
        q.createIndex('by_created', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_RECEIPTS)) {
        const r = db.createObjectStore(STORE_RECEIPTS, { keyPath: 'key' });
        r.createIndex('by_rm', 'noRekamMedis', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('Gagal membuka IndexedDB.'));
    };
  });
  return dbPromise;
}

function idbReq<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Operasi IndexedDB gagal.'));
  });
}

function idbTxDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Transaksi IndexedDB gagal.'));
    tx.onabort = () => reject(tx.error || new Error('Transaksi IndexedDB dibatalkan.'));
  });
}

export async function setOfflineMeta(key: string, value: string): Promise<void> {
  const db = await openOfflineDb();
  const tx = db.transaction(STORE_META, 'readwrite');
  tx.objectStore(STORE_META).put({ key, value });
  await idbTxDone(tx);
}

export async function getOfflineMeta(key: string): Promise<string | null> {
  const db = await openOfflineDb();
  const tx = db.transaction(STORE_META, 'readonly');
  const rec = await idbReq<{ key: string; value: string } | undefined>(
    tx.objectStore(STORE_META).get(key)
  );
  return rec ? rec.value : null;
}

export async function saveOfflineDraft(record: OfflineDraftRecord): Promise<void> {
  const db = await openOfflineDb();
  const tx = db.transaction(STORE_DRAFTS, 'readwrite');
  tx.objectStore(STORE_DRAFTS).put(record);
  await idbTxDone(tx);
}

export async function getOfflineDraft(draftKey: string): Promise<OfflineDraftRecord | null> {
  const db = await openOfflineDb();
  const tx = db.transaction(STORE_DRAFTS, 'readonly');
  const rec = await idbReq<OfflineDraftRecord | undefined>(
    tx.objectStore(STORE_DRAFTS).get(draftKey)
  );
  return rec || null;
}

export async function deleteOfflineDraft(draftKey: string): Promise<void> {
  const db = await openOfflineDb();
  const tx = db.transaction(STORE_DRAFTS, 'readwrite');
  tx.objectStore(STORE_DRAFTS).delete(draftKey);
  await idbTxDone(tx);
}

export async function enqueueSyncItem(item: SyncQueueItem): Promise<void> {
  const db = await openOfflineDb();
  const tx = db.transaction(STORE_QUEUE, 'readwrite');
  tx.objectStore(STORE_QUEUE).put(item);
  await idbTxDone(tx);
}

export async function enqueueSyncItems(items: SyncQueueItem[]): Promise<void> {
  if (items.length === 0) return;
  const db = await openOfflineDb();
  const tx = db.transaction(STORE_QUEUE, 'readwrite');
  const store = tx.objectStore(STORE_QUEUE);
  for (const item of items) {
    store.put(item);
  }
  await idbTxDone(tx);
}

export async function getAllPendingQueueItems(): Promise<SyncQueueItem[]> {
  const db = await openOfflineDb();
  const tx = db.transaction(STORE_QUEUE, 'readonly');
  const rows = await idbReq<SyncQueueItem[]>(tx.objectStore(STORE_QUEUE).getAll());
  return (rows || []).sort((a, b) => {
    // Teks wajib selalu didahulukan sebelum dokumen
    if (a.type !== b.type) {
      return a.type === 'text' ? -1 : 1;
    }
    return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
  });
}

export async function removeQueueItemAndSaveReceipt(
  item: SyncQueueItem,
  url?: string
): Promise<void> {
  const db = await openOfflineDb();
  const tx = db.transaction([STORE_QUEUE, STORE_RECEIPTS], 'readwrite');
  tx.objectStore(STORE_QUEUE).delete(item.idAntrian);

  const rmKey = normalizeRmKey(item.noRekamMedis);
  if (rmKey) {
    const receiptKey =
      item.type === 'text'
        ? `${rmKey}::text`
        : `${rmKey}::doc::${item.jenisDokumen || 'doc'}`;
    const receipt: SentReceiptRecord = {
      key: receiptKey,
      idAntrian: item.idAntrian,
      type: item.type,
      noRekamMedis: rmKey,
      jenisDokumen: item.jenisDokumen,
      fileName: item.fileName,
      waktuInput: item.waktuInput,
      syncedAt: new Date().toISOString(),
      url,
    };
    tx.objectStore(STORE_RECEIPTS).put(receipt);
  }
  await idbTxDone(tx);
}

export async function updateQueueItemFailure(
  idAntrian: string,
  errorMessage: string
): Promise<void> {
  const db = await openOfflineDb();
  const tx = db.transaction(STORE_QUEUE, 'readwrite');
  const store = tx.objectStore(STORE_QUEUE);
  const existing = await idbReq<SyncQueueItem | undefined>(store.get(idAntrian));
  if (existing) {
    store.put({
      ...existing,
      attempts: (existing.attempts || 0) + 1,
      lastError: errorMessage,
    });
  }
  await idbTxDone(tx);
}

export async function getAllSentReceipts(): Promise<SentReceiptRecord[]> {
  const db = await openOfflineDb();
  const tx = db.transaction(STORE_RECEIPTS, 'readonly');
  const rows = await idbReq<SentReceiptRecord[]>(tx.objectStore(STORE_RECEIPTS).getAll());
  return rows || [];
}

/**
 * Kompres foto dokumen ke JPEG maks lebar 1200px dengan kualitas 0.75 dan simpan sebagai Blob
 * (BUKAN base64) agar tulisan tetap terbaca dan hemat memori IndexedDB.
 */
export async function compressDocPhotoToJpegBlob(
  file: File,
  maxWidth = DOC_PHOTO_MAX_WIDTH,
  quality = DOC_PHOTO_JPEG_QUALITY
): Promise<OfflineDocBlobEntry> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca file gambar.'));
      el.src = objectUrl;
    });

    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    const scale = natW > maxWidth ? maxWidth / natW : 1;
    const targetW = Math.max(1, Math.round(natW * scale));
    const targetH = Math.max(1, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas tidak tersedia untuk kompresi foto.');
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result);
          else reject(new Error('Gagal membuat file JPEG terkompresi.'));
        },
        'image/jpeg',
        quality
      );
    });

    const baseName = file.name.replace(/\.[^.]+$/, '') || `dokumen_${Date.now()}`;
    return {
      blob,
      fileName: `${baseName}.jpg`,
      mimeType: 'image/jpeg',
      width: targetW,
      height: targetH,
      sizeKB: Math.max(1, Math.round(blob.size / 1024)),
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Validasi file PDF (maks 5 MB) dan kembalikan sebagai Blob asli tanpa mengubah ke base64.
 */
export function validateAndPreparePdfBlob(file: File): OfflineDocBlobEntry {
  const isPdf =
    file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');
  if (!isPdf) {
    throw new Error('Harap pilih file PDF atau gambar (JPG, PNG, WebP).');
  }
  if (file.size > MAX_PDF_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    throw new Error(`Ukuran PDF terlalu besar (${mb} MB). Maksimal 5 MB per file.`);
  }
  return {
    blob: file,
    fileName: file.name || `dokumen_${Date.now()}.pdf`,
    mimeType: 'application/pdf',
    sizeKB: Math.max(1, Math.round(file.size / 1024)),
  };
}

/**
 * Konversi Blob -> base64 murni hanya sesaat sebelum pengiriman HTTP di syncQueue().
 */
export async function blobToRawBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}
