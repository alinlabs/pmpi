import { WifiOff } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { offlineSyncCoordinator, useOfflineSyncStatus } from '../data/sync/offline-sync-engine';
import { startContractAlarmScheduler } from '../features/notifications/contract-alarm-runtime';
import { useOnlineStatus } from '../features/pwa/use-online-status';
import { getUserPreferencesSnapshot } from '../features/settings/user-preferences';
import {
  PrintLoadingOverlay,
  PrintLoadingProvider,
} from '../pdf-generator/print-loading-context';
import { AppHeader } from './app-header';
import { AppSidebar } from './app-sidebar';
import {
  BottomActionProvider,
  BottomActionSlot,
  useHasBottomAction,
} from './bottom-action';
import { ContractAlarmBanner } from './contract-alarm-banner';
import { MobileBottomNav } from './mobile-bottom-nav';
import { PageHeaderProvider } from './page-header-context';

function AppShellLayout() {
  const mainRef = useRef<HTMLElement>(null);
  const navigate = useNavigate();
  const { pathname, hash } = useLocation();
  const hasBottomAction = useHasBottomAction();
  const isOnline = useOnlineStatus();
  const syncStatus = useOfflineSyncStatus();

  useEffect(() => {
    getUserPreferencesSnapshot();
    const stopAlarm = startContractAlarmScheduler(() => {
      navigate('/karyawan?status=kontrak&active=aktif');
    });
    const stopSync = offlineSyncCoordinator.startAutoSync();
    return () => {
      stopAlarm();
      stopSync();
    };
  }, [navigate]);

  useEffect(() => {
    const container = mainRef.current;
    if (!container) return;

    if (hash) {
      const targetId = hash.slice(1);
      const targetEl = document.getElementById(targetId);
      if (targetEl && container.contains(targetEl)) {
        targetEl.scrollIntoView({ behavior: 'auto', block: 'start' });
        return;
      }
    }

    container.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname, hash]);

  return (
    <div className="print-shell-viewport relative h-dvh overflow-hidden bg-page text-ink">
      <a href="#main-content" className="skip-link">
        Langsung ke konten utama
      </a>

      <AppSidebar />

      <div className="print-shell-content relative lg:pl-[var(--sidebar-width)] h-full flex flex-col overflow-hidden">
        <AppHeader />

        {!isOnline ? (
          <div
            role="status"
            data-testid="pwa-offline-notice"
            className="screen-only shrink-0 bg-surface-subtle border-b border-border-base px-4 py-1.5 text-xs text-ink-secondary flex items-center justify-center gap-2 text-center"
          >
            <WifiOff className="w-3.5 h-3.5 text-ink-muted shrink-0" aria-hidden="true" />
            <span>
              Mode offline — semua data dan perubahan tetap tersimpan di perangkat
              {syncStatus.remoteConfigured && syncStatus.pendingCount > 0
                ? ` (${syncStatus.pendingCount} pembaruan menunggu internet)`
                : ''}
              .
            </span>
          </div>
        ) : null}

        <div className="print-main relative flex-1 min-h-0 flex flex-col overflow-hidden">
          <main
            ref={mainRef}
            id="main-content"
            tabIndex={-1}
            className="print-main relative flex-1 min-h-0 overflow-y-auto overscroll-y-contain custom-scrollbar focus:outline-none"
          >
            <Outlet />
          </main>
        </div>

        <ContractAlarmBanner />
        <PrintLoadingOverlay />

        {hasBottomAction ? (
          <div
            aria-hidden="true"
            className="screen-only shrink-0 h-[calc(var(--sidebar-footer-height)+env(safe-area-inset-bottom))]"
          />
        ) : null}

        <BottomActionSlot />
        {!hasBottomAction ? <MobileBottomNav /> : null}
      </div>
    </div>
  );
}

export function AppShell() {
  return (
    <PageHeaderProvider>
      <BottomActionProvider>
        <PrintLoadingProvider>
          <AppShellLayout />
        </PrintLoadingProvider>
      </BottomActionProvider>
    </PageHeaderProvider>
  );
}
