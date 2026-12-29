import { Building2, Check, Copy, Share2, UserRound } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FloatingPopover } from '../../components/floating-popover';
import type { SubmissionCategory } from '../../data/schemas/submission-type-schema';
import {
  buildDocumentShareLinks,
  copyTextToClipboard,
  type DocumentShareAudience,
} from '../../features/documents/document-share-links';

export interface DocumentShareButtonProps {
  category: SubmissionCategory;
}

export function DocumentShareButton({ category }: DocumentShareButtonProps) {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const resetTimerRef = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [copiedAudience, setCopiedAudience] = useState<DocumentShareAudience | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);

  const links = useMemo(
    () =>
      buildDocumentShareLinks(
        category,
        typeof window !== 'undefined' ? window.location.origin : undefined,
      ),
    [category],
  );

  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const handleClose = () => {
    setOpen(false);
    setCopyError(null);
  };

  const handleCopy = async (audience: DocumentShareAudience) => {
    const targetUrl =
      audience === 'management' ? links.managementUrl : links.publicFormUrl;
    const ok = await copyTextToClipboard(targetUrl, menuRef.current);

    if (!ok) {
      setCopyError('Tidak dapat menyalin tautan otomatis. Silakan salin manual.');
      return;
    }

    setCopyError(null);
    setCopiedAudience(audience);
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = window.setTimeout(() => {
      setCopiedAudience(null);
      resetTimerRef.current = null;
    }, 2000);
  };

  const options: Array<{
    audience: DocumentShareAudience;
    title: string;
    subtitle: string;
    url: string;
    icon: typeof Building2;
    testId: string;
  }> = [
    {
      audience: 'management',
      title: 'Management',
      subtitle: 'Portal lengkap dengan menu & riwayat',
      url: links.managementUrl,
      icon: Building2,
      testId: 'form-share-option-management',
    },
    {
      audience: 'public',
      title: 'Karyawan Umum',
      subtitle: 'Hanya formulir & cetak, tanpa menu portal',
      url: links.publicFormUrl,
      icon: UserRound,
      testId: 'form-share-option-public',
    },
  ];

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        data-testid="form-header-share-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Bagikan tautan formulir dokumen"
        title="Bagikan tautan formulir"
        onClick={() => {
          setCopyError(null);
          setOpen((prev) => !prev);
        }}
        className={`w-9 h-9 inline-flex items-center justify-center rounded-lg border transition-colors duration-150 cursor-pointer shrink-0 ${
          open
            ? 'bg-brand-soft border-brand/30 text-brand'
            : 'bg-surface border-border-base text-ink-secondary hover:text-ink hover:bg-surface-subtle hover:border-border-strong'
        }`}
      >
        <Share2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
      </button>

      <FloatingPopover
        open={open}
        anchorRef={triggerRef}
        onClose={handleClose}
        align="end"
        preferredPlacement="bottom"
        minWidth={280}
        maxWidth={320}
        estimatedHeight={190}
        className="p-1.5"
      >
        <div
          ref={menuRef}
          role="menu"
          aria-label="Pilih jenis tautan yang akan disalin"
          data-testid="form-share-menu"
          className="space-y-1"
        >
          <p className="px-2.5 pt-1 pb-0.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
            Salin Link Formulir
          </p>

          {options.map((opt) => {
            const Icon = opt.icon;
            const isCopied = copiedAudience === opt.audience;
            return (
              <button
                key={opt.audience}
                type="button"
                role="menuitem"
                data-testid={opt.testId}
                onClick={() => void handleCopy(opt.audience)}
                className="w-full rounded-lg px-2.5 py-2.5 text-left flex items-start gap-2.5 hover:bg-surface-subtle transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus-ring"
              >
                <span className="mt-0.5 w-8 h-8 rounded-lg bg-surface-subtle border border-border-base inline-flex items-center justify-center shrink-0 text-ink-secondary">
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1 space-y-0.5">
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-ink">{opt.title}</span>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-medium shrink-0 ${
                        isCopied ? 'text-success' : 'text-brand'
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Disalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Salin</span>
                        </>
                      )}
                    </span>
                  </span>
                  <span className="block text-xs text-ink-muted leading-snug">
                    {opt.subtitle}
                  </span>
                  <span className="block text-[11px] font-medium text-ink-secondary/80 truncate pt-0.5">
                    {opt.url.replace(/^https?:\/\//i, '')}
                  </span>
                </span>
              </button>
            );
          })}

          {copyError ? (
            <p
              role="alert"
              className="px-2.5 pb-1 text-xs text-danger leading-snug"
            >
              {copyError}
            </p>
          ) : null}
        </div>
      </FloatingPopover>
    </>
  );
}
