import { BookOpen, QrCode, Shield, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DirectoryLedger } from './components/DirectoryLedger';
import { PWAInstallButton } from './components/PWAInstallButton';
import { QrScannerLogAgri } from './components/QrScannerLogAgri';
import { RbacDrawer } from './components/RbacDrawer';
import { RegisterCitizenForm } from './components/RegisterCitizenForm';
import { SyncStatusBar } from './components/SyncStatusBar';
import { ensurePersistentStorage } from './db/integrateDb';
import type { RoleScope, StorageStatus } from './types/domain';

type WorkspaceTab = 'register' | 'scan' | 'directory';

const AGENT_STORAGE_KEY = 'intergrate_agent_id';

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('register');
  const [activeRole] = useState<RoleScope>('farmer_agent');
  const [targetCitizenId, setTargetCitizenId] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const [agentId, setAgentId] = useState<string>(() => {
    try {
      return window.localStorage.getItem(AGENT_STORAGE_KEY) || 'AGENT-UG-001';
    } catch {
      return 'AGENT-UG-001';
    }
  });

  const [storageStatus, setStorageStatus] = useState<StorageStatus>({
    supported: false,
    persisted: false,
  });

  useEffect(() => {
    let mounted = true;
    ensurePersistentStorage().then((status) => {
      if (mounted) {
        setStorageStatus(status);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const handleAgentIdChange = (nextId: string) => {
    setAgentId(nextId);
    try {
      window.localStorage.setItem(AGENT_STORAGE_KEY, nextId);
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleOpenHarvestLogger = (userId: string) => {
    setTargetCitizenId(userId);
    setActiveTab('scan');
  };

  return (
    <div className="min-h-screen bg-[#F7F8F6] text-[#111815]">
      <header className="no-print sticky top-0 z-30 border-b border-[#D6DCD7] bg-white/95 backdrop-blur-md pt-safe">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('register');
            }}
            className="font-display text-xl font-bold tracking-tight text-[#111815] whitespace-nowrap shrink-0"
          >
            Intergrate
          </a>

          <nav
            aria-label="Primary workspace navigation"
            className="hidden items-center gap-6 md:flex"
          >
            <button
              type="button"
              onClick={() => setActiveTab('register')}
              className={`min-h-[44px] text-sm font-semibold transition whitespace-nowrap shrink-0 border-b-2 ${
                activeTab === 'register'
                  ? 'border-[#14532D] text-[#14532D]'
                  : 'border-transparent text-[#45524B] hover:text-[#111815]'
              }`}
            >
              Register Citizen
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('scan')}
              className={`min-h-[44px] text-sm font-semibold transition whitespace-nowrap shrink-0 border-b-2 ${
                activeTab === 'scan'
                  ? 'border-[#14532D] text-[#14532D]'
                  : 'border-transparent text-[#45524B] hover:text-[#111815]'
              }`}
            >
              Scan &amp; Log
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('directory')}
              className={`min-h-[44px] text-sm font-semibold transition whitespace-nowrap shrink-0 border-b-2 ${
                activeTab === 'directory'
                  ? 'border-[#14532D] text-[#14532D]'
                  : 'border-transparent text-[#45524B] hover:text-[#111815]'
              }`}
            >
              Directory &amp; Ledger
            </button>
            <button
              type="button"
              onClick={() => setIsDrawerOpen(true)}
              className="min-h-[44px] text-sm font-semibold text-[#45524B] transition hover:text-[#111815] whitespace-nowrap shrink-0 border-b-2 border-transparent"
            >
              Roles
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setIsDrawerOpen(true)}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#D6DCD7] bg-white px-3 py-2 text-sm font-semibold text-[#111815] transition hover:bg-[#F0F2F0] whitespace-nowrap shrink-0 md:hidden"
              aria-label="Open roles and access drawer"
            >
              <Shield className="h-4 w-4 text-[#14532D]" aria-hidden="true" />
              <span>Roles</span>
            </button>
          </div>
        </div>
      </header>

      <SyncStatusBar />

      <main id="top" className="mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-6 md:pb-12 lg:px-8">
        <div className="no-print mb-6 flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#111815] sm:text-3xl">
              {activeTab === 'register' && 'Citizen Enrollment'}
              {activeTab === 'scan' && 'Field Harvest Capture'}
              {activeTab === 'directory' && 'Offline Registry & Ledger'}
            </h1>
            <p className="mt-1 text-sm text-[#45524B]">
              <span>Phase 1</span>
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-[#111815]">{activeRole}</span>
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              <span>Agent {agentId || 'unassigned'}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsDrawerOpen(true)}
            className="hidden self-start text-xs font-semibold text-[#14532D] underline-offset-4 hover:underline sm:inline-block"
          >
            View locked Health &amp; Finance drawers
          </button>
        </div>

        {activeTab === 'register' && (
          <RegisterCitizenForm onLogHarvest={handleOpenHarvestLogger} />
        )}

        {activeTab === 'scan' && (
          <QrScannerLogAgri
            initialUserId={targetCitizenId}
            loggedByAgent={agentId || 'AGENT-UG-001'}
          />
        )}

        {activeTab === 'directory' && (
          <DirectoryLedger onLogHarvest={handleOpenHarvestLogger} />
        )}
      </main>

      <nav
        aria-label="Mobile bottom navigation"
        className="no-print fixed right-0 bottom-0 left-0 z-40 border-t border-[#D6DCD7] bg-white/95 backdrop-blur-md pb-safe md:hidden"
      >
        <div className="grid h-16 grid-cols-3 items-center">
          <button
            type="button"
            onClick={() => setActiveTab('register')}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-1 transition ${
              activeTab === 'register' ? 'text-[#14532D]' : 'text-[#45524B]'
            }`}
          >
            <UserPlus className="h-5 w-5" aria-hidden="true" />
            <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
              Register
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('scan')}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-1 transition ${
              activeTab === 'scan' ? 'text-[#14532D]' : 'text-[#45524B]'
            }`}
          >
            <QrCode className="h-5 w-5" aria-hidden="true" />
            <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
              Scan &amp; Log
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('directory')}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-1 transition ${
              activeTab === 'directory' ? 'text-[#14532D]' : 'text-[#45524B]'
            }`}
          >
            <BookOpen className="h-5 w-5" aria-hidden="true" />
            <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
              Ledger
            </span>
          </button>
        </div>
      </nav>

      <RbacDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        activeRole={activeRole}
        agentId={agentId}
        onAgentIdChange={handleAgentIdChange}
        storageStatus={storageStatus}
      />
    </div>
  );
}
