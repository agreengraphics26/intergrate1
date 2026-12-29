import { useLiveQuery } from 'dexie-react-hooks';
import { CloudOff, RefreshCw, RotateCcw, Wifi, WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { db } from '../db/integrateDb';
import { getBackendDescriptor } from '../firebase/firebaseConfig';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  flushOutbox,
  resetFailedOutboxItems,
  startAutoSync,
  subscribeSyncEngine,
  type SyncEngineState,
} from '../sync/syncEngine';

export function SyncStatusBar() {
  const isOnline = useOnlineStatus();
  const [syncState, setSyncState] = useState<SyncEngineState>({
    isSyncing: false,
    lastResult: null,
    lastSyncedAt: null,
  });

  const outboxCounts = useLiveQuery(
    async () => {
      const pending = await db.outbox.where('status').equals('pending_sync').count();
      const failed = await db.outbox.where('status').equals('failed').count();
      const syncing = await db.outbox.where('status').equals('syncing').count();
      const synced = await db.outbox.where('status').equals('synced').count();
      return { pending, failed, syncing, synced };
    },
    [],
    { pending: 0, failed: 0, syncing: 0, synced: 0 }
  );

  useEffect(() => {
    const unsubscribe = subscribeSyncEngine(setSyncState);
    const stopAutoSync = startAutoSync();
    return () => {
      unsubscribe();
      stopAutoSync();
    };
  }, []);

  const totalPending = outboxCounts.pending + outboxCounts.failed + outboxCounts.syncing;
  const backend = getBackendDescriptor();

  const handleSyncNow = async () => {
    await flushOutbox();
  };

  const handleResetFailed = async () => {
    await resetFailedOutboxItems();
    await flushOutbox();
  };

  return (
    <section
      aria-label="Connectivity and sync status"
      className="no-print border-b border-[#D6DCD7] bg-white"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <div className="inline-flex items-center gap-2 font-semibold text-[#111815]">
            {isOnline ? (
              <>
                <Wifi className="h-4 w-4 text-[#14532D]" aria-hidden="true" />
                <span>Online</span>
              </>
            ) : (
              <>
                <WifiOff className="h-4 w-4 text-[#B45309]" aria-hidden="true" />
                <span className="text-[#92400E]">Offline (Airplane Mode Ready)</span>
              </>
            )}
          </div>

          <span className="text-[#94A099]" aria-hidden="true">
            ·
          </span>

          <div className="font-mono text-[13px] text-[#334039] tabular-nums">
            <span className={totalPending > 0 ? 'font-semibold text-[#92400E]' : 'text-[#334039]'}>
              {totalPending} pending_sync
            </span>
            {outboxCounts.failed > 0 && (
              <span className="ml-2 font-semibold text-[#B91C1C]">
                ({outboxCounts.failed} retry limit)
              </span>
            )}
            <span className="mx-2 text-[#94A099]" aria-hidden="true">
              /
            </span>
            <span>{outboxCounts.synced} synced</span>
          </div>

          <span className="hidden text-[#94A099] md:inline" aria-hidden="true">
            ·
          </span>

          <span className="hidden text-xs text-[#45524B] md:inline">{backend.label}</span>
        </div>

        <div className="flex items-center gap-2">
          {outboxCounts.failed > 0 && (
            <button
              type="button"
              onClick={() => void handleResetFailed()}
              disabled={syncState.isSyncing}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#B91C1C] bg-white px-3 py-2 text-sm font-semibold text-[#B91C1C] transition hover:bg-[#FEF2F2] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Retry Failed</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleSyncNow()}
            disabled={syncState.isSyncing || !isOnline}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#14532D] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#0F4022] active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-[#8C9991] sm:flex-initial whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D]"
          >
            {isOnline ? (
              <RefreshCw
                className={`h-4 w-4 shrink-0 ${syncState.isSyncing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            ) : (
              <CloudOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{syncState.isSyncing ? 'Syncing...' : 'Sync Now'}</span>
          </button>
        </div>
      </div>

      {syncState.lastResult && syncState.lastResult.outcome !== 'empty' && (
        <div
          role="status"
          className={`border-t border-[#E6EBE7] px-4 py-2 text-xs sm:px-6 lg:px-8 ${
            syncState.lastResult.outcome === 'synced'
              ? 'bg-[#EEF6F0] text-[#14532D]'
              : syncState.lastResult.outcome === 'error' ||
                  syncState.lastResult.outcome === 'partial_error'
                ? 'bg-[#FEF2F2] text-[#991B1B]'
                : 'bg-[#FFFBEB] text-[#92400E]'
          }`}
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <span className="font-medium">{syncState.lastResult.message}</span>
            {syncState.lastResult.batchId && (
              <span className="font-mono text-[11px] opacity-80">
                Batch {syncState.lastResult.batchId.slice(0, 8)}
              </span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
