import { useCallback, useEffect, useState } from 'react';
import {
  computeClientSyncStatus,
  getOfflineSyncSnapshot,
  OFFLINE_QUEUE_EVENT,
  OfflineSyncSnapshot,
  startOfflineAutoSync,
  syncQueue,
} from '../utils/offlineSync';

const INITIAL_SNAPSHOT: OfflineSyncSnapshot = {
  pendingItems: [],
  pendingCount: 0,
  pendingTextCount: 0,
  pendingDocCount: 0,
  isSyncing: false,
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
  receipts: [],
  lastSyncedAt: null,
};

export function useOfflineSync(enableAutoSync = false) {
  const [snapshot, setSnapshot] = useState<OfflineSyncSnapshot>(INITIAL_SNAPSHOT);

  const refresh = useCallback(async () => {
    const next = await getOfflineSyncSnapshot();
    setSnapshot(next);
  }, []);

  useEffect(() => {
    void refresh();
    const handler = () => {
      void refresh();
    };
    window.addEventListener(OFFLINE_QUEUE_EVENT, handler);
    window.addEventListener('online', handler);
    window.addEventListener('offline', handler);

    let stopAutoSync: (() => void) | null = null;
    if (enableAutoSync) {
      stopAutoSync = startOfflineAutoSync();
    }

    return () => {
      window.removeEventListener(OFFLINE_QUEUE_EVENT, handler);
      window.removeEventListener('online', handler);
      window.removeEventListener('offline', handler);
      if (stopAutoSync) stopAutoSync();
    };
  }, [enableAutoSync, refresh]);

  const getClientStatus = useCallback(
    (noRekamMedis: string | undefined | null) =>
      computeClientSyncStatus(noRekamMedis, snapshot.pendingItems, snapshot.receipts),
    [snapshot.pendingItems, snapshot.receipts]
  );

  const triggerSyncNow = useCallback(async () => {
    return syncQueue();
  }, []);

  return {
    ...snapshot,
    getClientStatus,
    triggerSyncNow,
    refresh,
  };
}
