import { X } from 'lucide-react';
import { type ReactNode, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl';

const MODAL_SIZE_CLASS: Record<ModalSize, string> = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
};

let openModalCount = 0;
let previousBodyOverflow: string | null = null;

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  size?: ModalSize;
  titleId?: string;
  describedById?: string;
  ariaLabel?: string;
  closeOnBackdropClick?: boolean;
  closeOnEscape?: boolean;
  header?: ReactNode;
  footer?: ReactNode;
  bodyClassName?: string;
  children: ReactNode;
}

export interface ModalHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  titleId?: string;
  leading?: ReactNode;
  onClose?: () => void;
  closeDisabled?: boolean;
  closeAriaLabel?: string;
}

export function ModalHeader({
  title,
  subtitle,
  titleId,
  leading,
  onClose,
  closeDisabled = false,
  closeAriaLabel = 'Tutup modal',
}: ModalHeaderProps) {
  return (
    <div className="px-6 py-4 border-b border-border-base flex items-center justify-between gap-3 shrink-0 bg-surface">
      <div className="flex items-center gap-3.5 min-w-0">
        {leading}
        <div className="min-w-0">
          <h2 id={titleId} className="text-base font-semibold text-ink truncate">
            {title}
          </h2>
          {subtitle ? (
            <p className="text-xs text-ink-muted tabular-nums truncate">{subtitle}</p>
          ) : null}
        </div>
      </div>
      {onClose ? (
        <button
          type="button"
          disabled={closeDisabled}
          aria-label={closeAriaLabel}
          onClick={onClose}
          className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors duration-150 shrink-0 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

/**
 * Komponen modal standar berbasis portal (`z-[70]`) agar tetap di atas shell
 * halaman, sekaligus memastikan popup kalender, combobox, dan info (`z-[110]`)
 * selalu tampil pada lapisan paling depan di atas modal.
 */
export function Modal({
  open,
  onClose,
  size = 'lg',
  titleId,
  describedById,
  ariaLabel,
  closeOnBackdropClick = true,
  closeOnEscape = true,
  header,
  footer,
  bodyClassName = 'p-6 space-y-6',
  children,
}: ModalProps) {
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const pointerDownOnBackdropRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) {
      if (previousFocusRef.current?.isConnected) {
        previousFocusRef.current.focus();
        previousFocusRef.current = null;
      }
      return;
    }

    if (document.activeElement instanceof HTMLElement) {
      previousFocusRef.current = document.activeElement;
    }

    if (openModalCount === 0) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    openModalCount += 1;

    const rafId = requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (panel && !panel.contains(document.activeElement)) {
        panel.focus({ preventScroll: true });
      }
    });

    return () => {
      cancelAnimationFrame(rafId);
      openModalCount = Math.max(0, openModalCount - 1);
      if (openModalCount === 0 && previousBodyOverflow !== null) {
        document.body.style.overflow = previousBodyOverflow;
        previousBodyOverflow = null;
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open || !closeOnEscape) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        onCloseRef.current();
      }
    }

    document.addEventListener('keydown', handleKeyDown, false);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, false);
    };
  }, [open, closeOnEscape]);

  if (!open || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      ref={backdropRef}
      onPointerDown={(event) => {
        pointerDownOnBackdropRef.current = event.target === backdropRef.current;
      }}
      onClick={(event) => {
        const clickedBackdrop =
          pointerDownOnBackdropRef.current && event.target === backdropRef.current;
        pointerDownOnBackdropRef.current = false;
        if (closeOnBackdropClick && clickedBackdrop) {
          onClose();
        }
      }}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[rgba(23,32,51,0.36)] px-3 pt-[var(--modal-inset-top)] pb-[var(--modal-inset-bottom)]"
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={describedById}
        aria-label={titleId ? undefined : ariaLabel}
        tabIndex={-1}
        className={`w-full ${MODAL_SIZE_CLASS[size]} max-h-full rounded-lg bg-surface border border-border-base p-0 text-ink shadow-lg overflow-hidden flex flex-col focus:outline-none`}
      >
        {header}
        <div className={`overflow-y-auto flex-1 min-h-0 custom-scrollbar ${bodyClassName}`}>
          {children}
        </div>
        {footer ? (
          <div className="px-6 py-4 bg-surface-subtle border-t border-border-base shrink-0">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
