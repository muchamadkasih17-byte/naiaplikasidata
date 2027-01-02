/* Service Worker DATA KLIEN - App Shell Cache Only + Background Sync */
const CACHE_NAME = 'nai-app-shell-v3';
const OFFLINE_DB_NAME = 'nai_offline_db';
const OFFLINE_DB_VERSION = 1;
const STORE_QUEUE = 'sync_queue';
const STORE_RECEIPTS = 'sent_receipts';
const STORE_META = 'meta';
const BACKGROUND_SYNC_TAG = 'nai-konselor-sync';
const FALLBACK_GAS_API_URL =
  'https://script.google.com/macros/s/AKfycby1cbxHmlWW56hDhVBAg8ArKVCJyr-Afg_xmL8dcStkb87Iuwz4D1uYodFfM_DP6lr9/exec';

const APP_SHELL_URLS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/apple-touch-icon.png',
  '/assets/aistudio/image_980b5141.png',
];

const NEVER_CACHE_HOSTS = [
  'script.google.com',
  'script.googleusercontent.com',
  'drive.google.com',
  'docs.google.com',
  'sheets.googleapis.com',
  'www.googleapis.com',
  'lh3.googleusercontent.com',
];

function shouldBypassCache(urlObj) {
  if (!urlObj || (urlObj.protocol !== 'http:' && urlObj.protocol !== 'https:')) {
    return true;
  }
  const host = (urlObj.hostname || '').toLowerCase();
  if (NEVER_CACHE_HOSTS.some((blocked) => host === blocked || host.endsWith('.' + blocked))) {
    return true;
  }
  // Hanya cache resource origin aplikasi sendiri (jangan cache API luar / data Spreadsheet/Drive)
  if (urlObj.origin !== self.location.origin) {
    return true;
  }
  const p = urlObj.pathname || '';
  if (
    p.startsWith('/api/') ||
    p.startsWith('/node_modules/') ||
    p.startsWith('/@vite/') ||
    p.startsWith('/@react-refresh') ||
    p.startsWith('/@fs/') ||
    p.startsWith('/@id/') ||
    p.startsWith('/src/') ||
    urlObj.searchParams.has('v') ||
    urlObj.searchParams.has('t')
  ) {
    return true;
  }
  return false;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          APP_SHELL_URLS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' })).catch(() => {})
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') {
    return;
  }

  let urlObj;
  try {
    urlObj = new URL(req.url);
  } catch {
    return;
  }

  if (shouldBypassCache(urlObj)) {
    return;
  }

  // Navigasi SPA: network-first agar update versi baru langsung aktif, fallback ke cache saat offline
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', clone)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches.match('/index.html').then((cached) => cached || caches.match('/'))
        )
    );
    return;
  }

  // File statis aplikasi (JS/CSS/ikon/gambar lokal): stale-while-revalidate agar cepat & auto-update
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});

/* ===== Background Sync API: Drain IndexedDB Queue saat sinyal kembali ===== */
function openSwDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(OFFLINE_DB_NAME, OFFLINE_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('drafts')) {
        db.createObjectStore('drafts', { keyPath: 'draftKey' });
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
    req.onerror = () => reject(req.error);
  });
}

function swIdbReq(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function swTxDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function normalizeRm(rm) {
  return String(rm || '').trim().replace(/\s+/g, ' ').toUpperCase();
}

async function blobToBase64Sw(blob) {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function notifyClients(type) {
  try {
    const clients = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' });
    for (const c of clients) {
      c.postMessage({ type });
    }
  } catch {
    // Abaikan jika tidak ada tab aktif
  }
}

async function drainQueueInServiceWorker() {
  let db;
  try {
    db = await openSwDb();
  } catch {
    return;
  }

  let apiUrl = FALLBACK_GAS_API_URL;
  try {
    const metaTx = db.transaction(STORE_META, 'readonly');
    const metaRec = await swIdbReq(metaTx.objectStore(STORE_META).get('apiUrl'));
    if (metaRec && metaRec.value && String(metaRec.value).startsWith('https://script.google.com/')) {
      apiUrl = String(metaRec.value);
    }
  } catch {
    // Pakai default URL
  }

  let items = [];
  try {
    const readTx = db.transaction(STORE_QUEUE, 'readonly');
    items = (await swIdbReq(readTx.objectStore(STORE_QUEUE).getAll())) || [];
  } catch {
    return;
  }

  items.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'text' ? -1 : 1;
    return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
  });

  const failedTextRms = new Set();
  let hadFailure = false;

  for (const item of items) {
    const rmKey = normalizeRm(item.noRekamMedis);
    if (item.type === 'document' && rmKey && failedTextRms.has(rmKey)) {
      hadFailure = true;
      continue;
    }

    try {
      let bodyPayload;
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
          throw new Error('Blob dokumen tidak ditemukan.');
        }
        const fileBase64 = await blobToBase64Sw(item.fileBlob);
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
          fileName: item.fileName || 'dokumen',
          mimeType: item.mimeType || 'image/jpeg',
          fileBase64,
        };
      }

      const res = await fetch(apiUrl, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(bodyPayload),
      });

      if (!res.ok) throw new Error('HTTP ' + res.status);
      const raw = (await res.text()).trim();
      if (raw.startsWith('<')) throw new Error('Respons HTML dari server');
      const json = raw ? JSON.parse(raw) : { status: 'success' };
      if (json.status && json.status !== 'success' && json.status !== 'ok') {
        throw new Error(json.message || 'Server menolak kiriman.');
      }
      if (json.offlineSyncSupported === false) {
        throw new Error('Code.gs belum mendukung sync offline.');
      }

      const delTx = db.transaction([STORE_QUEUE, STORE_RECEIPTS], 'readwrite');
      delTx.objectStore(STORE_QUEUE).delete(item.idAntrian);
      if (rmKey) {
        const key =
          item.type === 'text'
            ? rmKey + '::text'
            : rmKey + '::doc::' + (item.jenisDokumen || 'doc');
        delTx.objectStore(STORE_RECEIPTS).put({
          key,
          idAntrian: item.idAntrian,
          type: item.type,
          noRekamMedis: rmKey,
          jenisDokumen: item.jenisDokumen,
          fileName: item.fileName,
          waktuInput: item.waktuInput,
          syncedAt: new Date().toISOString(),
          url: json.fileUrl || json.url || '',
        });
      }
      await swTxDone(delTx);
      await notifyClients('NAI_SYNC_UPDATED');
    } catch (err) {
      hadFailure = true;
      if (item.type === 'text' && rmKey) {
        failedTextRms.add(rmKey);
      }
      try {
        const errTx = db.transaction(STORE_QUEUE, 'readwrite');
        const store = errTx.objectStore(STORE_QUEUE);
        const existing = await swIdbReq(store.get(item.idAntrian));
        if (existing) {
          existing.attempts = (existing.attempts || 0) + 1;
          existing.lastError = err && err.message ? err.message : 'Gagal sinkronisasi';
          store.put(existing);
        }
        await swTxDone(errTx);
      } catch {
        // Biarkan tetap pending di IndexedDB
      }
    }
  }

  if (hadFailure) {
    throw new Error('Sebagian antrian masih pending, akan dicoba ulang.');
  }
}

self.addEventListener('sync', (event) => {
  if (event.tag === BACKGROUND_SYNC_TAG) {
    event.waitUntil(drainQueueInServiceWorker());
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/?view=notifikasi';
  event.waitUntil(
    self.clients
      .matchAll({ includeUncontrolled: true, type: 'window' })
      .then((windowClients) => {
        for (const client of windowClients) {
          if ('focus' in client) {
            client.postMessage({ type: 'NAI_OPEN_NOTIFIKASI' });
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});

