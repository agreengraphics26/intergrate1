import { HardDrive, Lock, Shield, Sprout, X } from 'lucide-react';
import { getBackendDescriptor } from '../firebase/firebaseConfig';
import type { RoleScope, StorageStatus } from '../types/domain';

interface RbacDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeRole: RoleScope;
  agentId: string;
  onAgentIdChange: (nextId: string) => void;
  storageStatus: StorageStatus;
}

const ROLE_MODULES: Array<{
  role: RoleScope;
  title: string;
  phase: string;
  scope: string;
  unlocked: boolean;
}> = [
  {
    role: 'farmer_agent',
    title: 'Agriculture & Identity',
    phase: 'Phase 1 · Active',
    scope: 'Register citizens, issue USR-UG-XXXXXX QR cards, append harvest deliveries.',
    unlocked: true,
  },
  {
    role: 'health_agent',
    title: 'Health Records',
    phase: 'Phase 2 · RBAC Locked',
    scope: 'Immunization, maternal care, and clinic visit appends gated by health_agent claim.',
    unlocked: false,
  },
  {
    role: 'finance_agent',
    title: 'SACCO & Finance',
    phase: 'Phase 3 · RBAC Locked',
    scope: 'Credit scoring, mobile money disbursements, and repayment ledgers gated by finance_agent claim.',
    unlocked: false,
  },
];

function formatMegabytes(bytes?: number): string {
  if (bytes === undefined || !Number.isFinite(bytes)) return 'Unavailable';
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function RbacDrawer({
  isOpen,
  onClose,
  activeRole,
  agentId,
  onAgentIdChange,
  storageStatus,
}: RbacDrawerProps) {
  if (!isOpen) return null;

  const backend = getBackendDescriptor();

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rbac-drawer-title"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full overflow-y-auto rounded-t-3xl border border-[#D6DCD7] bg-[#F7F8F6] p-5 shadow-2xl sm:h-full sm:max-h-full sm:max-w-md sm:rounded-none sm:rounded-l-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[#C3CEC6] sm:hidden" aria-hidden="true" />

        <div className="flex items-start justify-between gap-4 border-b border-[#D6DCD7] pb-4">
          <div>
            <h2 id="rbac-drawer-title" className="font-display text-xl font-bold text-[#111815]">
              Role Access &amp; Modules
            </h2>
            <p className="mt-0.5 text-sm text-[#45524B]">
              Scoped workspace: <span className="font-mono font-semibold text-[#111815]">{activeRole}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#45524B] hover:bg-[#E6EBE7]"
            aria-label="Close role access drawer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          <div>
            <label htmlFor="active-agent-id" className="block text-sm font-semibold text-[#111815]">
              Field Agent Identifier
            </label>
            <p className="mt-0.5 text-xs text-[#45524B]">
              Stamped onto the immutable <span className="font-mono">logged_by</span> field for new harvest records.
            </p>
            <input
              id="active-agent-id"
              type="text"
              value={agentId}
              onChange={(e) => onAgentIdChange(e.target.value)}
              className="mt-2 w-full min-h-[48px] rounded-xl border border-[#B8C4BC] bg-white px-4 py-2.5 font-mono text-sm text-[#111815] focus:border-[#14532D] focus:outline-2 focus:outline-[#14532D]/20"
            />
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-[#111815]">RBAC Sector Drawers</h3>
            {ROLE_MODULES.map((mod) => (
              <div
                key={mod.role}
                className={`rounded-2xl border p-4 ${
                  mod.unlocked
                    ? 'border-[#14532D] bg-white'
                    : 'border-[#D6DCD7] bg-[#EFF2EF] opacity-85'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    {mod.unlocked ? (
                      <Sprout className="h-5 w-5 shrink-0 text-[#14532D]" aria-hidden="true" />
                    ) : (
                      <Lock className="h-4 w-4 shrink-0 text-[#5B6961]" aria-hidden="true" />
                    )}
                    <div>
                      <p className="text-sm font-bold text-[#111815]">{mod.title}</p>
                      <p className="font-mono text-[11px] text-[#45524B]">
                        {mod.role} · {mod.phase}
                      </p>
                    </div>
                  </div>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#45524B]">{mod.scope}</p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-[#D6DCD7] bg-white p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#111815]">
              <HardDrive className="h-4 w-4 text-[#14532D]" aria-hidden="true" />
              <span>Local Storage Durability</span>
            </div>
            <dl className="mt-3 space-y-1.5 text-xs text-[#45524B]">
              <div className="flex items-center justify-between gap-2">
                <dt>Persistent Storage</dt>
                <dd className="font-mono font-semibold text-[#111815]">
                  {storageStatus.supported
                    ? storageStatus.persisted
                      ? 'Granted'
                      : 'Best Effort'
                    : 'Unsupported'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt>IndexedDB Usage</dt>
                <dd className="font-mono tabular-nums text-[#111815]">
                  {formatMegabytes(storageStatus.usageBytes)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt>Backend Mode</dt>
                <dd className="text-right font-medium text-[#111815]">{backend.label}</dd>
              </div>
            </dl>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-[#D6DCD7] bg-white p-3.5 text-xs leading-relaxed text-[#45524B]">
            <Shield className="mt-0.5 h-4 w-4 shrink-0 text-[#14532D]" aria-hidden="true" />
            <p>
              Firebase Auth custom claims and Firestore Security Rules will gate Health and
              Finance drawers once backend credentials are supplied via environment variables.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[48px] rounded-xl bg-[#14532D] px-4 py-3 text-sm font-semibold text-white hover:bg-[#0F4022]"
          >
            Return to Field Workspace
          </button>
        </div>
      </div>
    </div>
  );
}
