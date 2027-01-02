export type MobileNotifPermission = NotificationPermission | 'unsupported';

const NOTIFIED_KEYS_STORAGE_KEY = 'nai_mobile_notified_keys_v1';
const MAX_STORED_KEYS = 250;

export function isMobileNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getMobileNotificationPermission(): MobileNotifPermission {
  if (!isMobileNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

export async function requestMobileNotificationPermission(): Promise<MobileNotifPermission> {
  if (!isMobileNotificationSupported()) return 'unsupported';
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission;
  }
}

function readNotifiedKeys(): string[] {
  try {
    const raw = localStorage.getItem(NOTIFIED_KEYS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveNotifiedKey(key: string): void {
  if (!key) return;
  try {
    const current = readNotifiedKeys();
    if (current.includes(key)) return;
    const next = [...current, key].slice(-MAX_STORED_KEYS);
    localStorage.setItem(NOTIFIED_KEYS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Abaikan jika penyimpanan penuh
  }
}

export function hasMobileNotifBeenSent(key: string): boolean {
  if (!key) return false;
  return readNotifiedKeys().includes(key);
}

export interface MobileNotificationPayload {
  title: string;
  body: string;
  tag?: string;
  url?: string;
  dedupeKey?: string;
}

export async function showMobileNotification(
  payload: MobileNotificationPayload
): Promise<boolean> {
  if (!isMobileNotificationSupported()) return false;
  if (Notification.permission !== 'granted') return false;
  if (payload.dedupeKey && hasMobileNotifBeenSent(payload.dedupeKey)) {
    return false;
  }

  const options: NotificationOptions & {
    renotify?: boolean;
    vibrate?: number[];
  } = {
    body: payload.body,
    icon: '/pwa-192x192.png?v=3',
    badge: '/pwa-192x192.png?v=3',
    tag: payload.tag || payload.dedupeKey || 'nai-client-notif',
    renotify: true,
    vibrate: [200, 100, 200],
    data: {
      url: payload.url || '/?view=notifikasi',
    },
  };

  let shown = false;

  if ('serviceWorker' in navigator) {
    try {
      const reg =
        (await navigator.serviceWorker.getRegistration()) ||
        (await Promise.race([
          navigator.serviceWorker.ready,
          new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 1500)),
        ]));
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(payload.title, options);
        shown = true;
      }
    } catch {
      // Lanjut fallback ke Notification constructor di bawah
    }
  }

  if (!shown) {
    try {
      const notif = new Notification(payload.title, options);
      notif.onclick = () => {
        try {
          window.focus();
          window.dispatchEvent(new CustomEvent('nai-open-notifikasi'));
        } catch {
          // Abaikan
        }
        notif.close();
      };
      shown = true;
    } catch {
      shown = false;
    }
  }

  if (shown && payload.dedupeKey) {
    saveNotifiedKey(payload.dedupeKey);
  }
  return shown;
}
