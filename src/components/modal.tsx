import { X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  MOBILE_MODAL_MEDIA_QUERY,
  getModalContainerClassName,
  getModalPanelClassName,
  getModalPanelMotion,
  getModalScrimClassName,
  getModalScrimMotion,
  shouldDismissModalOnBackdropClick,
  type ModalSize,
} from './modal-config';

export type { ModalSize } from './modal-config';

let openModalCount = 0;
let previousBodyOverflow: string | null = null;

function useIsMobileModalViewport(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia(MOBILE_MODAL_MEDIA_QUERY).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mediaQuery = window.matchMedia(MOBILE_MODAL_MEDIA_QUERY);
    const handleChange = () => setIsMobile(mediaQuery.matches);
    handleChange();
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }
    mediaQuery.addListener(handleChange);
    return () => mediaQuery.removeListener(handleChange);
  }, []);

  return isMobile;
}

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
    <div className="px-5 sm:px-6 py-4 border-b border-border-base flex items-center justify-between gap-3 shrink-0 bg-surface">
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
 * Komponen modal standar berbasis portal (`z-[70]`):
 * - Desktop (`>= 640px`): dialog terpusat dengan animasi fade + scale halus.
 * - Mobile (`< 640px`): bottom sheet tanpa garis drag, latar blur + gelap 15%,
 *   dengan transisi buka dan tutup yang halus.
 * Popup kalender, combobox, dan info (`z-[110]`) tetap di depan modal.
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
  bodyClassName = 'p-5 sm:p-6 space-y-6',
  children,
}: ModalProps) {
  const isMobile = useIsMobileModalViewport();
  const prefersReducedMotion = Boolean(useReducedMotion());
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const scrimRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const pointerDownInsidePanelRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) {
      pointerDownInsidePanelRef.current = false;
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

  if (typeof document === 'undefined') {
    return null;
  }

  const scrimMotion = getModalScrimMotion(isMobile, prefersReducedMotion);
  const panelMotion = getModalPanelMotion(isMobile, prefersReducedMotion);
  const exitHoldDuration = prefersReducedMotion ? 0.01 : isMobile ? 0.28 : 0.16;

  function isBackdropTarget(target: EventTarget | null): boolean {
    return target === backdropRef.current || target === scrimRef.current;
  }

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          key="modal-root"
          ref={backdropRef}
          data-testid="modal-container"
          data-variant={isMobile ? 'bottom-sheet' : 'dialog'}
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 1, transition: { duration: exitHoldDuration } }}
          style={{ pointerEvents: open ? 'auto' : 'none' }}
          onPointerDown={(event) => {
            pointerDownInsidePanelRef.current = Boolean(
              event.target instanceof Node && panelRef.current?.contains(event.target),
            );
          }}
          onClick={(event) => {
            const startedInsidePanel = pointerDownInsidePanelRef.current;
            pointerDownInsidePanelRef.current = false;
            if (
              shouldDismissModalOnBackdropClick({
                closeOnBackdropClick,
                startedInsidePanel,
                isBackdropTarget: isBackdropTarget(event.target),
              })
            ) {
              onClose();
            }
          }}
          className={getModalContainerClassName(isMobile)}
        >
          <motion.div
            ref={scrimRef}
            aria-hidden="true"
            data-testid="modal-backdrop"
            initial={scrimMotion.initial}
            animate={scrimMotion.animate}
            exit={scrimMotion.exit}
            className={getModalScrimClassName(isMobile)}
          />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={describedById}
            aria-label={titleId ? undefined : ariaLabel}
            tabIndex={-1}
            initial={panelMotion.initial}
            animate={panelMotion.animate}
            exit={panelMotion.exit}
            className={getModalPanelClassName(isMobile, size, Boolean(footer))}
          >
            {header}
            <div className={`overflow-y-auto flex-1 min-h-0 custom-scrollbar ${bodyClassName}`}>
              {children}
            </div>
            {footer ? (
              <div className="px-5 sm:px-6 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:py-4 bg-surface-subtle border-t border-border-base shrink-0">
                {footer}
              </div>
            ) : null}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
