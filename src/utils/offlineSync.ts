import { getGasApiUrl } from '../services/api';
import { PhotoCategory } from '../types/client';
import {
  blobToRawBase64,
  getAllPendingQueueItems,
  getAllSentReceipts,
  normalizeRmKey,
  removeQueueItemAndSaveReceipt,
  SentReceiptRecord,
  setOfflineMeta,
  SyncQueueItem,
  updateQueueItemFailure,
} from './offlineDb';

export const OFFLINE_QUEUE_EVENT = 'nai-offline-queue-changed';
export const BACKGROUND_SYNC_TAG = 'nai-konselor-sync';

export interface OfflineSyncSnapshot {
  pendingItems: SyncQueueItem[];
  pendingCount: number;
  pendingTextCount: number;
  pendingDocCount: number;
  isSyncing: boolean;
  isOnline: boolean;
  receipts: SentReceiptRecord[];
  lastSyncedAt: string | null;
}

export interface ClientSyncStatus {
  status: 'pending' | 'sent' | 'none';
  pendingText: boolean;
  pendingDocs: PhotoCategory[];
  sentDocs: PhotoCategory[];
  pendingCount: number;
  lastError?: string;
}

let isSyncInFlight = false;
let autoSyncStarted = false;
let intervalId: number | null = null;
let lastSyncedAtMem: string | null = null;

function notifyQueueChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OFFLINE_QUEUE_EVENT));
  }
}

export function isOfflineOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

export async function getOfflineSyncSnapshot(): Promise<OfflineSyncSnapshot> {
  try {
    const [pendingItems, receipts] = await Promise.all([
      getAllPendingQueueItems(),
      getAllSentReceipts(),
    ]);
    const pendingTextCount = pendingItems.filter((i) => i.type === 'text').length;
    const pendingDocCount = pendingItems.filter((i) => i.type === 'document').length;
    return {
      pendingItems,
      pendingCount: pendingItems.length,
      pendingTextCount,
      pendingDocCount,
      isSyncing: isSyncInFlight,
      isOnline: isOfflineOnline(),
      receipts,
      lastSyncedAt: lastSyncedAtMem,
    };
  } catch {
    return {
      pendingItems: [],
      pendingCount: 0,
      pendingTextCount: 0,
      pendingDocCount: 0,
      isSyncing: isSyncInFlight,
      isOnline: isOfflineOnline(),
      receipts: [],
      lastSyncedAt: lastSyncedAtMem,
    };
  }
}

export function computeClientSyncStatus(
  noRekamMedis: string | undefined | null,
  pendingItems: SyncQueueItem[],
  receipts: SentReceiptRecord[]
): ClientSyncStatus {
  const rmKey = normalizeRmKey(noRekamMedis);
  if (!rmKey) {
    return {
      status: 'none',
      pendingText: false,
      pendingDocs: [],
      sentDocs: [],
      pendingCount: 0,
    };
  }

  const clientPending = pendingItems.filter((i) => normalizeRmKey(i.noRekamMedis) === rmKey);
  const clientReceipts = receipts.filter((r) => normalizeRmKey(r.noRekamMedis) === rmKey);

  const pendingText = clientPending.some((i) => i.type === 'text');
  const pendingDocs = Array.from(
    new Set(
      clientPending
        .filter((i) => i.type === 'document' && i.jenisDokumen)
        .map((i) => i.jenisDokumen as PhotoCategory)
    )
  );
  const sentDocs = Array.from(
    new Set(
      clientReceipts
        .filter((r) => r.type === 'document' && r.jenisDokumen)
        .map((r) => r.jenisDokumen as PhotoCategory)
        .filter((cat) => !pendingDocs.includes(cat))
    )
  );

  const lastError = clientPending.find((i) => i.lastError)?.lastError;
  if (clientPending.length > 0) {
    return {
      status: 'pending',
      pendingText,
      pendingDocs,
      sentDocs,
      pendingCount: clientPending.length,
      lastError,
    };
  }

  if (clientReceipts.length > 0) {
    return {
      status: 'sent',
      pendingText: false,
      pendingDocs: [],
      sentDocs,
      pendingCount: 0,
    };
  }

  return {
    status: 'none',
    pendingText: false,
    pendingDocs: [],
    sentDocs: [],
    pendingCount: 0,
  };
}

export async function requestBackgroundSync(): Promise<void> {
  try {
    await setOfflineMeta('apiUrl', getGasApiUrl());
  } catch {
    // Abaikan jika gagal menyimpan meta
  }
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const reg = (await navigator.serviceWorker.ready) as ServiceWorkerRegistration & {
      sync?: { register: (tag: string) => Promise<void> };
    };
    if (reg && reg.sync && typeof reg.sync.register === 'function') {
      await reg.sync.register(BACKGROUND_SYNC_TAG);
    }
  } catch {
    // iOS Safari / browser tanpa Background Sync tetap aman via IndexedDB + syncQueue otomatis
  }
}

async function sendSingleQueueItem(item: SyncQueueItem, apiUrl: string): Promise<{ url?: string }> {
  let bodyPayload: Record<string, unknown>;

  if (item.type === 'text') {
    bodyPayload = {
      action: 'konselorOfflineSync',
      idAntrian: item.idAntrian,
      noRekamMedis: item.noRekamMedis,
      namaKonselor: item.namaKonselor,
      waktuInput: item.waktuInput,
      rowNumber: item.rowNumber,
      originalNamaLengkap: item.originalNamaLengkap,
      changedFields: item.changedFields || {},
      deletedPhotoUrls: item.deletedPhotoUrls,
      createdById: item.createdById,
      createdByName: item.createdByName,
      dischargedById: item.dischargedById,
      dischargedByName: item.dischargedByName,
    };
  } else {
    if (!item.fileBlob) {
      throw new Error('File dokumen tidak ditemukan di penyimpanan lokal HP.');
    }
    const base64 = await blobToRawBase64(item.fileBlob);
    bodyPayload = {
      action: 'konselorOfflineUploadDoc',
      idAntrian: item.idAntrian,
      noRekamMedis: item.noRekamMedis,
      namaKonselor: item.namaKonselor,
      waktuInput: item.waktuInput,
      rowNumber: item.rowNumber,
      jenisDokumen: item.jenisDokumen,
      columnKey: item.columnKey,
      folderId: item.folderId,
      fileName: item.fileName || `dokumen_${item.jenisDokumen || 'file'}`,
      mimeType: item.mimeType || 'image/jpeg',
      fileBase64: base64,
    };
  }

  const response = await fetch(apiUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify(bodyPayload),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} saat mengirim antrian.`);
  }

  const text = (await response.text()).trim();
  if (!text) {
    return {};
  }
  if (text.startsWith('<')) {
    throw new Error('Server Apps Script mengembalikan halaman HTML/error.');
  }

  let parsed: {
    status?: string;
    message?: string;
    url?: string;
    fileUrl?: string;
    offlineSyncSupported?: boolean;
  };
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Respons server bukan JSON yang valid.');
  }

  if (parsed.status && parsed.status !== 'success' && parsed.status !== 'ok') {
    throw new Error(parsed.message || 'Server menolak kiriman offline.');
  }

  // Deteksi jika Code.gs masih versi lama dan belum mendukung action offline
  if (parsed.offlineSyncSupported === false) {
    throw new Error('Code.gs belum diperbarui untuk sinkronisasi offline idempotency.');
  }

  return { url: parsed.fileUrl || parsed.url };
}

/**
 * Mengirim seluruh antrian pending satu per satu di belakang layar.
 * Teks selalu dikirim lebih dulu, lalu dokumen satu per satu.
 * Kegagalan satu dokumen TIDAK membatalkan data teks atau dokumen lain.
 */
export async function syncQueue(): Promise<{
  sentCount: number;
  failedCount: number;
}> {
  if (isSyncInFlight) {
    return { sentCount: 0, failedCount: 0 };
  }
  if (!isOfflineOnline()) {
    notifyQueueChanged();
    return { sentCount: 0, failedCount: 0 };
  }

  let apiUrl: string;
  try {
    apiUrl = getGasApiUrl();
    await setOfflineMeta('apiUrl', apiUrl);
  } catch {
    apiUrl = getGasApiUrl();
  }

  isSyncInFlight = true;
  notifyQueueChanged();

  let sentCount = 0;
  let failedCount = 0;
  const failedTextRms = new Set<string>();

  try {
    const items = await getAllPendingQueueItems();
    for (const item of items) {
      if (!isOfflineOnline()) {
        break;
      }

      const rmKey = normalizeRmKey(item.noRekamMedis);
      // Jika teks untuk klien ini baru saja gagal karena jaringan, tunda dokumennya sebentar?
      // Aturan 7: gagal satu dokumen tidak membatalkan teks & dokumen lain.
      // Dokumen tetap boleh mencoba terkirim bila koneksi ada, kecuali teks RM yang sama sedang gagal karena row belum ada.
      if (item.type === 'document' && rmKey && failedTextRms.has(rmKey)) {
        // Tetap coba dokumen lain; hanya lewati dokumen milik klien yang teksnya gagal
        continue;
      }

      try {
        const res = await sendSingleQueueItem(item, apiUrl);
        await removeQueueItemAndSaveReceipt(item, res.url);
        sentCount += 1;
        lastSyncedAtMem = new Date().toISOString();
        notifyQueueChanged();
      } catch (err) {
        failedCount += 1;
        const msg = err instanceof Error ? err.message : 'Gagal mengirim, menunggu retry otomatis.';
        if (item.type === 'text' && rmKey) {
          failedTextRms.add(rmKey);
        }
        await updateQueueItemFailure(item.idAntrian, msg);
        notifyQueueChanged();
      }
    }
  } finally {
    isSyncInFlight = false;
    notifyQueueChanged();
  }

  return { sentCount, failedCount };
}

/**
 * Memulai pengiriman otomatis saat:
 * 1. Aplikasi dibuka
 * 2. Event 'online'
 * 3. Kembali ke aplikasi ('visibilitychange')
 * 4. Setiap 30 detik
 * 5. Pesan selesai/trigger dari Service Worker
 */
export function startOfflineAutoSync(): () => void {
  if (autoSyncStarted || typeof window === 'undefined') {
    return () => {};
  }
  autoSyncStarted = true;

  // Simpan URL Apps Script terbaru untuk dipakai Service Worker
  void setOfflineMeta('apiUrl', getGasApiUrl()).catch(() => {});

  const handleOnline = () => {
    void requestBackgroundSync();
    void syncQueue();
  };
  const handleOffline = () => {
    notifyQueueChanged();
  };
  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      void syncQueue();
    }
  };
  const handleSwMessage = (event: MessageEvent) => {
    const data = event.data as { type?: string } | null;
    if (data?.type === 'NAI_SYNC_UPDATED') {
      lastSyncedAtMem = new Date().toISOString();
      notifyQueueChanged();
    } else if (data?.type === 'NAI_TRIGGER_SYNC') {
      void syncQueue();
    }
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
  document.addEventListener('visibilitychange', handleVisibility);
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
  }

  // Kirim saat aplikasi baru dibuka
  void syncQueue();

  // Kirim berkala tiap 30 detik
  intervalId = window.setInterval(() => {
    void syncQueue();
  }, 30000);

  return () => {
    autoSyncStarted = false;
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
    document.removeEventListener('visibilitychange', handleVisibility);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    }
    if (intervalId !== null) {
      window.clearInterval(intervalId);
      intervalId = null;
    }
  };
}
