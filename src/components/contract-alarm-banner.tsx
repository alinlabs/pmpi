import { BellRing, Clock, ExternalLink, X } from 'lucide-react';
import { Link } from 'react-router';
import {
  dismissActiveContractAlarm,
  snoozeActiveContractAlarm,
  useContractAlarmRuntime,
} from '../features/notifications/contract-alarm-runtime';
import { useUserPreferences } from '../features/settings/user-preferences';
import { useHasBottomAction } from './bottom-action';

export function ContractAlarmBanner() {
  const { activeAlert } = useContractAlarmRuntime();
  const preferences = useUserPreferences();
  const hasBottomAction = useHasBottomAction();
  const isEn = preferences.language === 'en';

  if (!activeAlert) {
    return null;
  }

  const { message } = activeAlert;
  const desktopBottomClass = hasBottomAction
    ? 'lg:bottom-[calc(var(--sidebar-footer-height)+1rem)]'
    : 'lg:bottom-4';

  return (
    <aside
      role="alert"
      aria-live="assertive"
      data-testid="contract-alarm-banner"
      className={`screen-only fixed top-[calc(var(--mobile-header-height)+0.75rem)] lg:top-auto ${desktopBottomClass} right-3 left-3 sm:left-auto sm:right-4 sm:w-[408px] z-40 rounded-xl border border-red-200 bg-surface shadow-lg p-4 space-y-3`}
    >
      <div className="flex items-start gap-3">
        <span className="w-9 h-9 rounded-lg bg-danger-soft text-danger inline-flex items-center justify-center shrink-0 mt-0.5">
          <BellRing className="w-4 h-4" aria-hidden="true" />
        </span>

        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm font-semibold text-ink leading-snug">
            {message.title}
          </p>
          <p className="text-xs text-ink-secondary leading-relaxed [overflow-wrap:anywhere]">
            {message.body}
          </p>
        </div>

        <button
          type="button"
          onClick={dismissActiveContractAlarm}
          aria-label={isEn ? 'Dismiss contract alarm' : 'Tutup pengingat kontrak'}
          data-testid="contract-alarm-dismiss-btn"
          className="p-1.5 -m-1 rounded-md text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex items-center justify-between gap-2 pt-1 border-t border-border-base">
        <button
          type="button"
          onClick={() => snoozeActiveContractAlarm(15)}
          data-testid="contract-alarm-snooze-btn"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
        >
          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isEn ? 'Snooze 15m' : 'Tunda 15 menit'}</span>
        </button>

        <Link
          to="/karyawan?status=kontrak&active=aktif"
          onClick={dismissActiveContractAlarm}
          data-testid="contract-alarm-view-btn"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-brand text-white hover:bg-brand-hover transition-colors"
        >
          <span>{isEn ? 'Review Contracts' : 'Lihat Kontrak'}</span>
          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      </div>
    </aside>
  );
}
