import { useLiveQuery } from 'dexie-react-hooks';
import { QrCode, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { db } from '../db/integrateDb';
import type { CitizenRecord } from '../types/domain';
import { CitizenQrCard } from './CitizenQrCard';

interface DirectoryLedgerProps {
  onLogHarvest: (userId: string) => void;
}

const ugxFormatter = new Intl.NumberFormat('en-UG', {
  style: 'currency',
  currency: 'UGX',
  maximumFractionDigits: 0,
});

export function DirectoryLedger({ onLogHarvest }: DirectoryLedgerProps) {
  const [subView, setSubView] = useState<'citizens' | 'harvests' | 'outbox'>('citizens');
  const [query, setQuery] = useState('');
  const [activeQrCitizen, setActiveQrCitizen] = useState<CitizenRecord | null>(null);

  const citizens = useLiveQuery(
    () => db.users.orderBy('created_at').reverse().toArray(),
    [],
    []
  );

  const harvests = useLiveQuery(
    () => db.agriculture_records.orderBy('timestamp').reverse().toArray(),
    [],
    []
  );

  const outboxItems = useLiveQuery(
    () => db.outbox.orderBy('created_at').reverse().toArray(),
    [],
    []
  );

  const citizenMap = useMemo(() => {
    const map = new Map<string, CitizenRecord>();
    for (const c of citizens) {
      map.set(c.user_id, c);
    }
    return map;
  }, [citizens]);

  const filteredCitizens = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return citizens;
    return citizens.filter(
      (c) =>
        c.full_name.toLowerCase().includes(q) ||
        c.user_id.toLowerCase().includes(q) ||
        c.village.toLowerCase().includes(q) ||
        c.district.toLowerCase().includes(q)
    );
  }, [citizens, query]);

  const filteredHarvests = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return harvests;
    return harvests.filter((h) => {
      const citizen = citizenMap.get(h.user_id);
      return (
        h.user_id.toLowerCase().includes(q) ||
        h.crop_type.toLowerCase().includes(q) ||
        h.buyer_id.toLowerCase().includes(q) ||
        (citizen?.full_name.toLowerCase().includes(q) ?? false)
      );
    });
  }, [harvests, query, citizenMap]);

  const totals = useMemo(() => {
    let totalWeight = 0;
    let totalValue = 0;
    for (const h of harvests) {
      totalWeight += h.weight_kg;
      totalValue += h.total_ugx;
    }
    return {
      citizenCount: citizens.length,
      harvestCount: harvests.length,
      totalWeightKg: Math.round(totalWeight * 100) / 100,
      totalUgx: totalValue,
    };
  }, [citizens, harvests]);

  return (
    <div className="space-y-6">
      <div className="no-print grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[#D6DCD7] bg-white p-4">
          <p className="text-xs font-medium text-[#45524B]">Registered Citizens</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#111815] tabular-nums">
            {totals.citizenCount}
          </p>
        </div>
        <div className="rounded-2xl border border-[#D6DCD7] bg-white p-4">
          <p className="text-xs font-medium text-[#45524B]">Harvest Entries</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#111815] tabular-nums">
            {totals.harvestCount}
          </p>
        </div>
        <div className="rounded-2xl border border-[#D6DCD7] bg-white p-4">
          <p className="text-xs font-medium text-[#45524B]">Total Weight</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#111815] tabular-nums">
            {totals.totalWeightKg.toLocaleString('en-UG')} kg
          </p>
        </div>
        <div className="rounded-2xl border border-[#D6DCD7] bg-white p-4">
          <p className="text-xs font-medium text-[#45524B]">Logged Value</p>
          <p className="mt-1 font-mono text-xl font-bold text-[#14532D] tabular-nums">
            {ugxFormatter.format(totals.totalUgx)}
          </p>
        </div>
      </div>

      <div className="no-print rounded-2xl border border-[#D6DCD7] bg-white p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex rounded-xl bg-[#EDF1EE] p-1">
            <button
              type="button"
              onClick={() => setSubView('citizens')}
              className={`min-h-[40px] rounded-lg px-4 py-1.5 text-sm font-semibold whitespace-nowrap transition ${
                subView === 'citizens'
                  ? 'bg-white text-[#111815] shadow-sm'
                  : 'text-[#45524B] hover:text-[#111815]'
              }`}
            >
              Citizens
            </button>
            <button
              type="button"
              onClick={() => setSubView('harvests')}
              className={`min-h-[40px] rounded-lg px-4 py-1.5 text-sm font-semibold whitespace-nowrap transition ${
                subView === 'harvests'
                  ? 'bg-white text-[#111815] shadow-sm'
                  : 'text-[#45524B] hover:text-[#111815]'
              }`}
            >
              Harvest Ledger
            </button>
            <button
              type="button"
              onClick={() => setSubView('outbox')}
              className={`min-h-[40px] rounded-lg px-4 py-1.5 text-sm font-semibold whitespace-nowrap transition ${
                subView === 'outbox'
                  ? 'bg-white text-[#111815] shadow-sm'
                  : 'text-[#45524B] hover:text-[#111815]'
              }`}
            >
              Outbox Queue
            </button>
          </div>

          {subView !== 'outbox' && (
            <div className="relative w-full sm:w-72">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6E7C74]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name, ID, district..."
                aria-label="Search local records"
                className="w-full min-h-[44px] rounded-xl border border-[#B8C4BC] bg-white pl-10 pr-4 py-2 text-sm text-[#111815] placeholder:text-[#6E7C74] focus:border-[#14532D] focus:outline-2 focus:outline-[#14532D]/20"
              />
            </div>
          )}
        </div>

        <div className="mt-5">
          {subView === 'citizens' && (
            <>
              {filteredCitizens.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#45524B]">
                  No citizens found offline. Register a citizen to create a local identity record.
                </p>
              ) : (
                <div className="divide-y divide-[#E6EBE7]">
                  {filteredCitizens.map((c) => (
                    <div
                      key={c.user_id}
                      className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="text-base font-semibold text-[#111815]">
                          {c.full_name}
                        </p>
                        <p className="mt-0.5 text-xs text-[#45524B]">
                          <span className="font-mono font-semibold text-[#111815]">
                            {c.user_id}
                          </span>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span>
                            {c.village}, {c.district}
                          </span>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span>{c.primary_id_type}</span>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono">{c.sync_status}</span>
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setActiveQrCitizen(c)}
                          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#B8C4BC] bg-white px-3 py-2 text-xs font-semibold text-[#111815] hover:bg-[#F0F2F0]"
                        >
                          <QrCode className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>QR Card</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onLogHarvest(c.user_id)}
                          className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0F4022]"
                        >
                          Log Harvest
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {subView === 'harvests' && (
            <>
              {filteredHarvests.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#45524B]">
                  No harvest entries recorded yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#D6DCD7] text-xs font-semibold text-[#45524B]">
                        <th className="py-3 pr-4">Timestamp</th>
                        <th className="py-3 pr-4">Citizen</th>
                        <th className="py-3 pr-4">Crop</th>
                        <th className="py-3 pr-4 text-right">Weight (kg)</th>
                        <th className="py-3 pr-4 text-right">Price/kg</th>
                        <th className="py-3 pr-4 text-right">Total (UGX)</th>
                        <th className="py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6EBE7]">
                      {filteredHarvests.map((h) => (
                        <tr key={h.record_id}>
                          <td className="py-3 pr-4 font-mono text-xs text-[#45524B] whitespace-nowrap">
                            {new Date(h.timestamp).toLocaleString()}
                          </td>
                          <td className="py-3 pr-4">
                            <p className="font-semibold text-[#111815]">
                              {citizenMap.get(h.user_id)?.full_name ?? h.user_id}
                            </p>
                            <p className="font-mono text-xs text-[#45524B]">{h.user_id}</p>
                          </td>
                          <td className="py-3 pr-4 text-[#111815]">{h.crop_type}</td>
                          <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#111815]">
                            {h.weight_kg}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#45524B]">
                            {h.unit_price_ugx.toLocaleString('en-UG')}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono font-bold tabular-nums text-[#14532D]">
                            {h.total_ugx.toLocaleString('en-UG')}
                          </td>
                          <td className="py-3 font-mono text-xs text-[#45524B]">
                            {h.sync_status}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {subView === 'outbox' && (
            <>
              {outboxItems.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#45524B]">
                  Outbox queue is empty. Every write is queued here before syncing.
                </p>
              ) : (
                <div className="divide-y divide-[#E6EBE7]">
                  {outboxItems.map((item) => (
                    <div
                      key={item.outbox_id}
                      className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#111815]">
                          {item.entity_type === 'user'
                            ? 'Citizen Identity Record'
                            : 'Agriculture Harvest Record'}
                          <span className="mx-2 text-[#94A099]" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono text-xs font-normal text-[#45524B]">
                            {item.entity_id}
                          </span>
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-[#5B6961]">
                          idempotency: {item.idempotency_key}
                        </p>
                        {item.last_error && (
                          <p className="mt-1 text-xs font-medium text-[#B91C1C]">
                            {item.last_error}
                          </p>
                        )}
                      </div>
                      <div className="text-left font-mono text-xs sm:text-right shrink-0">
                        <p
                          className={
                            item.status === 'synced'
                              ? 'font-semibold text-[#14532D]'
                              : item.status === 'failed'
                                ? 'font-semibold text-[#B91C1C]'
                                : 'font-semibold text-[#92400E]'
                          }
                        >
                          {item.status}
                        </p>
                        <p className="text-[#45524B] tabular-nums">
                          retries: {item.retry_count}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {activeQrCitizen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label={`QR Card for ${activeQrCitizen.full_name}`}
        >
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-[#F7F8F6] p-4 shadow-xl">
            <div className="no-print mb-3 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#111815]">
                Citizen QR Card
              </h3>
              <button
                type="button"
                onClick={() => setActiveQrCitizen(null)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#45524B] hover:bg-[#E6EBE7]"
                aria-label="Close QR card"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <CitizenQrCard
              citizen={activeQrCitizen}
              onLogHarvest={(userId) => {
                setActiveQrCitizen(null);
                onLogHarvest(userId);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
