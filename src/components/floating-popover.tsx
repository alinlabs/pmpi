import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { shouldClosePopoverOnScroll } from './floating-popover-utils';

export type PopoverCloseReason = 'outside' | 'escape' | 'scroll';

export interface FloatingPopoverProps {
  open: boolean;
  anchorRef: RefObject<HTMLElement | null>;
  onClose: (reason?: PopoverCloseReason) => void;
  children: ReactNode;
  align?: 'start' | 'end';
  preferredPlacement?: 'auto' | 'top' | 'bottom';
  matchAnchorWidth?: boolean;
  closeOnScroll?: boolean;
  minWidth?: number;
  maxWidth?: number;
  estimatedHeight?: number;
  className?: string;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}

interface PopoverCoords {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
  width?: number;
  minWidth?: number;
  maxWidth: number;
  placement: 'bottom' | 'top';
}

const VIEWPORT_PADDING = 12;
const VERTICAL_GAP = 6;

export function FloatingPopover({
  open,
  anchorRef,
  onClose,
  children,
  align = 'start',
  preferredPlacement = 'auto',
  matchAnchorWidth = false,
  closeOnScroll = true,
  minWidth = 220,
  maxWidth = 340,
  estimatedHeight = 320,
  className = '',
  onMouseEnter,
  onMouseLeave,
}: FloatingPopoverProps) {
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const prefersReducedMotion = useReducedMotion();
  const [coords, setCoords] = useState<PopoverCoords | null>(null);

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }

    function updatePosition() {
      const anchor = anchorRef.current;
      if (!anchor) return;

      const rect = anchor.getBoundingClientRect();
      const viewportW = window.innerWidth;
      const viewportH = window.innerHeight;
      const maxAllowedWidth = Math.max(120, viewportW - VIEWPORT_PADDING * 2);

      const spaceBelow = viewportH - rect.bottom - VIEWPORT_PADDING - VERTICAL_GAP;
      const spaceAbove = rect.top - VIEWPORT_PADDING - VERTICAL_GAP;
      let placement: 'bottom' | 'top';
      if (preferredPlacement === 'top') {
        placement = spaceAbove >= Math.min(estimatedHeight, 140) || spaceAbove >= spaceBelow ? 'top' : 'bottom';
      } else if (preferredPlacement === 'bottom') {
        placement = spaceBelow >= Math.min(estimatedHeight, 140) || spaceBelow >= spaceAbove ? 'bottom' : 'top';
      } else {
        placement = spaceBelow < estimatedHeight && spaceAbove > spaceBelow ? 'top' : 'bottom';
      }

      const targetWidth = matchAnchorWidth
        ? Math.min(Math.max(rect.width, minWidth), maxAllowedWidth)
        : Math.min(maxWidth, maxAllowedWidth);

      const clampedLeft = Math.max(
        VIEWPORT_PADDING,
        Math.min(rect.left, viewportW - targetWidth - VIEWPORT_PADDING),
      );
      const clampedRight = Math.max(
        VIEWPORT_PADDING,
        Math.min(viewportW - rect.right, viewportW - targetWidth - VIEWPORT_PADDING),
      );

      setCoords({
        top: placement === 'bottom' ? rect.bottom + VERTICAL_GAP : undefined,
        bottom:
          placement === 'top'
            ? viewportH - rect.top + VERTICAL_GAP
            : undefined,
        left: align === 'start' ? clampedLeft : undefined,
        right: align === 'end' ? clampedRight : undefined,
        width: matchAnchorWidth ? targetWidth : undefined,
        minWidth: matchAnchorWidth ? undefined : Math.min(minWidth, maxAllowedWidth),
        maxWidth: maxAllowedWidth,
        placement,
      });
    }

    function handleScroll(event: Event) {
      if (!closeOnScroll) {
        updatePosition();
        return;
      }
      if (
        shouldClosePopoverOnScroll(
          event.target,
          popoverRef.current,
          anchorRef.current,
        )
      ) {
        onCloseRef.current('scroll');
      }
    }

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [
    open,
    anchorRef,
    align,
    preferredPlacement,
    matchAnchorWidth,
    closeOnScroll,
    minWidth,
    maxWidth,
    estimatedHeight,
  ]);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node | null;
      if (!target) return;
      if (anchorRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      onCloseRef.current('outside');
    }

    function handleFocusIn(event: FocusEvent) {
      const target = event.target as Node | null;
      if (!target) return;
      if (anchorRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      onCloseRef.current('outside');
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onCloseRef.current('escape');
      }
    }

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('focusin', handleFocusIn, true);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('focusin', handleFocusIn, true);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open, anchorRef]);

  if (typeof document === 'undefined') {
    return null;
  }

  const originOffset = coords?.placement === 'top' ? 6 : -6;

  return createPortal(
    <AnimatePresence>
      {open && coords ? (
        <motion.div
          ref={popoverRef}
          onMouseEnter={onMouseEnter}
          onMouseLeave={onMouseLeave}
          initial={
            prefersReducedMotion
              ? { opacity: 1 }
              : { opacity: 0.94, y: originOffset, scale: 0.985 }
          }
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={
            prefersReducedMotion
              ? { opacity: 0 }
              : { opacity: 0, y: originOffset, scale: 0.985, transition: { duration: 0.08, ease: 'easeOut' } }
          }
          transition={
            prefersReducedMotion
              ? { duration: 0.01 }
              : { duration: 0.1, ease: [0.16, 1, 0.3, 1] }
          }
          style={{
            position: 'fixed',
            top: coords.top,
            bottom: coords.bottom,
            left: coords.left,
            right: coords.right,
            width: coords.width,
            minWidth: coords.minWidth,
            maxWidth: coords.maxWidth,
            zIndex: 110,
            pointerEvents: open ? 'auto' : 'none',
          }}
          className={`bg-surface border border-border-base rounded-xl shadow-[0_14px_34px_-10px_rgba(23,32,51,0.16),0_2px_8px_-2px_rgba(23,32,51,0.06)] ${className}`.trim()}
        >
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
