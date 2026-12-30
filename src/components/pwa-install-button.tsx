import { useState, type ReactNode } from 'react';
import {
  getPwaPlatformGuideCopy,
  type PwaInstallPlatform,
} from '../features/pwa/pwa-platform';
import { usePwaInstall } from '../features/pwa/pwa-install-store';
import { buildPortalUrl } from '../features/pwa/site-domain';
import { Button } from './button';
import { Modal, ModalHeader } from './modal';

export function PwaPlatformIcon({
  platform,
  className = 'w-4 h-4 shrink-0',
}: {
  platform: PwaInstallPlatform;
  className?: string;
}) {
  if (platform === 'ios') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className={className}
        aria-hidden="true"
        data-testid="pwa-icon-apple"
      >
        <path d="M16.365 12.82c-.026-2.55 2.08-3.776 2.175-3.835-1.186-1.735-3.03-1.972-3.686-2-1.55-.157-3.053.927-3.844.927-.79 0-1.994-.907-3.285-.883-1.68.025-3.24.996-4.104 2.51-1.76 3.05-.448 7.554 1.25 10.024.84 1.206 1.83 2.554 3.124 2.506 1.26-.05 1.737-.81 3.26-.81 1.522 0 1.954.81 3.277.782 1.356-.024 2.212-1.224 3.035-2.435.97-1.404 1.363-2.773 1.384-2.845-.03-.013-2.66-1.02-2.686-4.031ZM13.844 5.36c.685-.836 1.15-1.993 1.023-3.154-.99.04-2.205.662-2.912 1.494-.628.728-1.184 1.908-1.037 3.038 1.106.086 2.24-.542 2.926-1.378Z" />
      </svg>
    );
  }

  if (platform === 'android') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className={className}
        aria-hidden="true"
        data-testid="pwa-icon-playstore"
      >
        <path d="M3.8 2.9a1.1 1.1 0 0 0-.3.78v16.64c0 .3.11.58.3.78l9.1-9.1-9.1-9.1Z" />
        <path d="M4.8 2.25 13.95 11.4l2.7-2.7L5.75 2.45a1.2 1.2 0 0 0-.95-.2Z" />
        <path d="M13.95 12.6 4.8 21.75c.3.08.64.02.95-.2l10.9-6.25-2.7-2.7Z" />
        <path d="m17.6 9.3-2.7 2.7 2.7 2.7 2.85-1.64c.72-.41.72-1.71 0-2.12L17.6 9.3Z" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
      data-testid="pwa-icon-windows"
    >
      <path d="M3 5.548 10.916 4.4v7.04H3V5.548Zm8.87-1.287L21 3v8.44h-9.13V4.261ZM3 12.56h7.916v7.04L3 18.452V12.56Zm8.87 0H21V21l-9.13-1.261V12.56Z" />
    </svg>
  );
}

export interface PwaInstallButtonProps {
  variant: 'sidebar' | 'mobile';
  fallback?: ReactNode;
}

export function PwaInstallButton({ variant, fallback = null }: PwaInstallButtonProps) {
  const {
    platform,
    isInstalled,
    isPrompting,
    isEmbeddedIframe,
    promptInstall,
  } = usePwaInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled) {
    return fallback ? <>{fallback}</> : null;
  }

  const copy = getPwaPlatformGuideCopy(platform, isEmbeddedIframe);

  const handleInstallClick = async () => {
    const outcome = await promptInstall();
    if (outcome === 'manual-guide') {
      setGuideOpen(true);
    }
  };

  const portalUrl = buildPortalUrl('/', {
    currentOrigin: typeof window !== 'undefined' ? window.location.origin : undefined,
  });

  const buttonClassName =
    variant === 'sidebar'
      ? 'w-full min-h-[46px] px-2.5 py-2 rounded-lg inline-flex items-center justify-center gap-2 text-white bg-gradient-to-r from-blue-600 via-blue-600 to-indigo-700 hover:from-blue-700 hover:via-blue-700 hover:to-indigo-800 active:scale-[0.99] shadow-sm transition-all duration-150 shrink-0 cursor-pointer disabled:opacity-60 disabled:cursor-wait'
      : 'w-full min-h-[42px] px-3 py-1.5 rounded-lg inline-flex items-center justify-center gap-2 text-white bg-gradient-to-r from-blue-600 via-blue-600 to-indigo-700 hover:from-blue-700 hover:via-blue-700 hover:to-indigo-800 active:scale-[0.99] shadow-sm transition-all duration-150 shrink-0 cursor-pointer disabled:opacity-60 disabled:cursor-wait';

  return (
    <>
      <div
        data-pwa-install-banner="true"
        className={variant === 'mobile' ? 'px-3 pb-2 pt-1' : undefined}
      >
        <button
          type="button"
          data-testid={`pwa-install-button-${variant}`}
          data-platform={platform}
          disabled={isPrompting}
          onClick={handleInstallClick}
          className={buttonClassName}
        >
          <PwaPlatformIcon
            platform={platform}
            className={variant === 'sidebar' ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'}
          />
          <span className="flex flex-col items-start text-left min-w-0 leading-tight">
            <span
              className={
                variant === 'sidebar'
                  ? 'text-[13px] font-bold text-white leading-tight'
                  : 'text-xs font-bold text-white leading-tight'
              }
            >
              {isPrompting ? 'Membuka...' : 'Instal Aplikasi'}
            </span>
            <span className="text-[10.5px] font-medium text-white/90 leading-tight mt-0.5">
              HRGA PT PMPI
            </span>
          </span>
        </button>
      </div>

      <Modal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        size="sm"
        titleId={`pwa-install-guide-title-${variant}`}
        header={
          <ModalHeader
            titleId={`pwa-install-guide-title-${variant}`}
            title={copy.modalTitle}
            leading={
              <span className="w-9 h-9 rounded-lg inline-flex items-center justify-center bg-gradient-to-r from-blue-600 to-indigo-600 text-white shrink-0">
                <PwaPlatformIcon platform={platform} className="w-4 h-4" />
              </span>
            }
            onClose={() => setGuideOpen(false)}
          />
        }
        footer={
          <div className="flex justify-end">
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={() => setGuideOpen(false)}
            >
              Mengerti
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-ink-secondary leading-relaxed">{copy.intro}</p>

          <ol className="space-y-2.5 text-sm text-ink">
            {copy.steps.map((step, index) => (
              <li key={step} className="flex items-start gap-2.5">
                <span className="w-5 h-5 mt-0.5 rounded-md bg-brand-soft text-brand text-xs font-semibold inline-flex items-center justify-center shrink-0 tabular-nums">
                  {index + 1}
                </span>
                <span className="leading-relaxed">{step}</span>
              </li>
            ))}
          </ol>

          {copy.iframeNotice ? (
            <div className="rounded-lg bg-surface-subtle border border-border-base px-3.5 py-2.5 text-xs text-ink-secondary leading-relaxed space-y-1.5">
              <p>{copy.iframeNotice}</p>
              <p>
                Tautan langsung:{' '}
                <a
                  href={portalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-brand hover:underline break-all"
                >
                  {portalUrl.replace(/\/$/, '')}
                </a>
              </p>
            </div>
          ) : null}
        </div>
      </Modal>
    </>
  );
}
