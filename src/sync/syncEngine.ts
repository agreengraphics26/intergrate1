import { db, getPendingOutboxItems } from '../db/integrateDb';
import { getSyncEndpointUrl } from '../firebase/firebaseConfig';
import type { OutboxItem, SyncStatus } from '../types/domain';
import { generateUuid } from '../utils/cryptoId';

export const SYNC_BATCH_SIZE = 20;
export const MAX_RETRY_COUNT = 5;

export interface SyncBatchPayload {
  batch_id: string;
  sent_at: string;
  client: 'intergrate-pwa-phase1';
  items: Array<{
    outbox_id: string;
    idempotency_key: string;
    entity_type: OutboxItem['entity_type'];
    entity_id: string;
    payload: OutboxItem['payload'];
    retry_count: number;
  }>;
}

export interface SyncFlushResult {
  outcome: 'synced' | 'offline' | 'busy' | 'empty' | 'no_endpoint' | 'partial_error' | 'error';
  flushedCount: number;
  failedCount: number;
  remainingCount: number;
  batchId?: string;
  message: string;
  timestamp: string;
}

export interface SyncEngineState {
  isSyncing: boolean;
  lastResult: SyncFlushResult | null;
  lastSyncedAt: string | null;
}

type SyncListener = (state: SyncEngineState) => void;

const listeners = new Set<SyncListener>();
let state: SyncEngineState = {
  isSyncing: false,
  lastResult: null,
  lastSyncedAt: null,
};
let activeFlush: Promise<SyncFlushResult> | null = null;
let autoSyncStarted = false;
let authTokenProvider: (() => Promise<string | null>) | null = null;

function notify(): void {
  for (const listener of listeners) {
    listener({ ...state });
  }
}

export function subscribeSyncEngine(listener: SyncListener): () => void {
  listeners.add(listener);
  listener({ ...state });
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Optional hook for wiring Firebase Auth getIdToken() once Firebase Auth is connected.
 */
export function registerAuthTokenProvider(provider: (() => Promise<string | null>) | null): void {
  authTokenProvider = provider;
}

async function updateRecordSyncStatus(
  item: OutboxItem,
  syncStatus: SyncStatus
): Promise<void> {
  if (item.entity_type === 'user') {
    await db.users.update(item.entity_id, { sync_status: syncStatus });
  } else {
    // Only updates the local sync transport metadata on agriculture_records;
    // harvest payload fields (weight, price, total, timestamp, user_id) remain immutable.
    await db.agriculture_records.update(item.entity_id, { sync_status: syncStatus });
  }
}

async function markBatchSyncing(items: OutboxItem[]): Promise<void> {
  const now = new Date().toISOString();
  await db.transaction('rw', [db.outbox, db.users, db.agriculture_records], async () => {
    for (const item of items) {
      await db.outbox.update(item.outbox_id, { status: 'syncing', updated_at: now });
      await updateRecordSyncStatus(item, 'syncing');
    }
  });
}

async function markBatchSynced(items: OutboxItem[]): Promise<void> {
  const now = new Date().toISOString();
  await db.transaction('rw', [db.outbox, db.users, db.agriculture_records], async () => {
    for (const item of items) {
      await db.outbox.update(item.outbox_id, {
        status: 'synced',
        last_error: undefined,
        updated_at: now,
      });
      await updateRecordSyncStatus(item, 'synced');
    }
  });
}

async function markBatchFailed(items: OutboxItem[], errorMessage: string): Promise<void> {
  const now = new Date().toISOString();
  await db.transaction('rw', [db.outbox, db.users, db.agriculture_records], async () => {
    for (const item of items) {
      const nextRetry = item.retry_count + 1;
      const nextStatus: SyncStatus = nextRetry >= MAX_RETRY_COUNT ? 'failed' : 'pending_sync';
      await db.outbox.update(item.outbox_id, {
        status: nextStatus,
        retry_count: nextRetry,
        last_error: errorMessage,
        updated_at: now,
      });
      await updateRecordSyncStatus(item, nextStatus);
    }
  });
}

async function executeFlush(): Promise<SyncFlushResult> {
  const now = new Date().toISOString();

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      outcome: 'offline',
      flushedCount: 0,
      failedCount: 0,
      remainingCount: await db.outbox.where('status').anyOf(['pending_sync', 'failed']).count(),
      message: 'Offline. Records remain queued locally.',
      timestamp: now,
    };
  }

  const eligible = await getPendingOutboxItems(SYNC_BATCH_SIZE);
  const eligibleFiltered = eligible.filter((item) => item.retry_count < MAX_RETRY_COUNT);

  if (eligibleFiltered.length === 0) {
    const failedMaxed = eligible.length;
    return {
      outcome: failedMaxed > 0 ? 'error' : 'empty',
      flushedCount: 0,
      failedCount: failedMaxed,
      remainingCount: failedMaxed,
      message:
        failedMaxed > 0
          ? `${failedMaxed} item(s) paused after ${MAX_RETRY_COUNT} failed retries.`
          : 'All local records are up to date.',
      timestamp: now,
    };
  }

  const endpoint = getSyncEndpointUrl();
  if (!endpoint) {
    const remainingCount = await db.outbox.where('status').anyOf(['pending_sync', 'failed']).count();
    return {
      outcome: 'no_endpoint',
      flushedCount: 0,
      failedCount: 0,
      remainingCount,
      message:
        'No backend sync URL configured yet (VITE_SYNC_ENDPOINT). Records stay safely queued in IndexedDB.',
      timestamp: now,
    };
  }

  let totalFlushed = 0;
  let totalFailed = 0;
  let lastBatchId = '';

  let batch = eligibleFiltered;
  while (batch.length > 0) {
    const batchId = generateUuid();
    lastBatchId = batchId;

    await markBatchSyncing(batch);

    const payload: SyncBatchPayload = {
      batch_id: batchId,
      sent_at: new Date().toISOString(),
      client: 'intergrate-pwa-phase1',
      items: batch.map((item) => ({
        outbox_id: item.outbox_id,
        idempotency_key: item.idempotency_key,
        entity_type: item.entity_type,
        entity_id: item.entity_id,
        payload: item.payload,
        retry_count: item.retry_count,
      })),
    };

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Idempotency-Key': batchId,
        'X-Client-App': 'intergrate-ug-phase1',
      };

      if (authTokenProvider) {
        const token = await authTokenProvider();
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error(`Sync endpoint responded with HTTP ${response.status}`);
      }

      await markBatchSynced(batch);
      totalFlushed += batch.length;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Network error during outbox flush.';
      await markBatchFailed(batch, message);
      totalFailed += batch.length;
      break;
    }

    const nextPending = await getPendingOutboxItems(SYNC_BATCH_SIZE);
    batch = nextPending.filter((item) => item.retry_count < MAX_RETRY_COUNT);
  }

  const remainingCount = await db.outbox.where('status').anyOf(['pending_sync', 'failed']).count();

  if (totalFailed === 0 && totalFlushed > 0) {
    state.lastSyncedAt = new Date().toISOString();
    return {
      outcome: 'synced',
      flushedCount: totalFlushed,
      failedCount: 0,
      remainingCount,
      batchId: lastBatchId,
      message: `Synced ${totalFlushed} queued record(s) successfully.`,
      timestamp: state.lastSyncedAt,
    };
  }

  return {
    outcome: totalFlushed > 0 ? 'partial_error' : 'error',
    flushedCount: totalFlushed,
    failedCount: totalFailed,
    remainingCount,
    batchId: lastBatchId,
    message: `Flushed ${totalFlushed}, ${totalFailed} failed and scheduled for retry.`,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Triggers a single-flight batched flush of the local outbox queue.
 */
export async function flushOutbox(): Promise<SyncFlushResult> {
  if (activeFlush) {
    return {
      outcome: 'busy',
      flushedCount: 0,
      failedCount: 0,
      remainingCount: await db.outbox.where('status').anyOf(['pending_sync', 'failed']).count(),
      message: 'Sync already in progress.',
      timestamp: new Date().toISOString(),
    };
  }

  state.isSyncing = true;
  notify();

  activeFlush = executeFlush()
    .then((result) => {
      state.lastResult = result;
      return result;
    })
    .finally(() => {
      state.isSyncing = false;
      activeFlush = null;
      notify();
    });

  return activeFlush;
}

/**
 * Resets retry counts on permanently failed items so an agent can manually retry them.
 */
export async function resetFailedOutboxItems(): Promise<number> {
  const failed = await db.outbox.where('status').equals('failed').toArray();
  if (failed.length === 0) return 0;

  const now = new Date().toISOString();
  await db.transaction('rw', [db.outbox, db.users, db.agriculture_records], async () => {
    for (const item of failed) {
      await db.outbox.update(item.outbox_id, {
        status: 'pending_sync',
        retry_count: 0,
        last_error: undefined,
        updated_at: now,
      });
      await updateRecordSyncStatus(item, 'pending_sync');
    }
  });
  return failed.length;
}

/**
 * Starts automatic outbox flushing whenever the browser regains connectivity.
 */
export function startAutoSync(): () => void {
  if (autoSyncStarted) {
    return () => undefined;
  }
  autoSyncStarted = true;

  const handleOnline = () => {
    void flushOutbox();
  };

  window.addEventListener('online', handleOnline);

  return () => {
    window.removeEventListener('online', handleOnline);
    autoSyncStarted = false;
  };
}
