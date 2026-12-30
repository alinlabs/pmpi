import type { TargetAndTransition, Transition } from 'motion/react';

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl';

export const MOBILE_MODAL_MEDIA_QUERY = '(max-width: 639px)';

export const MODAL_SIZE_CLASS: Record<ModalSize, string> = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
};

export const MODAL_SHEET_EASE = [0.32, 0.72, 0, 1] as const;
export const MODAL_DIALOG_EASE = [0.22, 1, 0.36, 1] as const;

export function getModalContainerClassName(isMobile: boolean): string {
  if (isMobile) {
    return 'fixed inset-0 z-[70] flex items-end justify-center p-0 pt-[var(--modal-inset-top)]';
  }
  return 'fixed inset-0 z-[70] flex items-center justify-center px-3 pt-[var(--modal-inset-top)] pb-[var(--modal-inset-bottom)]';
}

export function getModalScrimClassName(isMobile: boolean): string {
  if (isMobile) {
    return 'fixed inset-0 bg-black/15 backdrop-blur-[6px]';
  }
  return 'fixed inset-0 bg-[rgba(23,32,51,0.36)]';
}

export function getModalPanelClassName(
  isMobile: boolean,
  size: ModalSize,
  hasFooter: boolean,
): string {
  if (isMobile) {
    const bottomSafePadding = hasFooter ? '' : 'pb-[env(safe-area-inset-bottom)]';
    return `relative z-10 w-full max-w-none max-h-[88dvh] rounded-t-2xl rounded-b-none bg-surface border-t border-x border-border-base p-0 text-ink shadow-2xl overflow-hidden flex flex-col focus:outline-none ${bottomSafePadding}`.trim();
  }
  return `relative z-10 w-full ${MODAL_SIZE_CLASS[size]} max-h-full rounded-lg bg-surface border border-border-base p-0 text-ink shadow-lg overflow-hidden flex flex-col focus:outline-none`;
}

export interface ModalMotionConfig {
  initial: TargetAndTransition;
  animate: TargetAndTransition;
  exit: TargetAndTransition;
  transition: Transition;
}

export function getModalScrimMotion(
  isMobile: boolean,
  reducedMotion: boolean,
): ModalMotionConfig {
  if (reducedMotion) {
    return {
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
      transition: { duration: 0.01 },
    };
  }

  return {
    initial: { opacity: 0 },
    animate: {
      opacity: 1,
      transition: {
        duration: isMobile ? 0.3 : 0.2,
        ease: isMobile ? MODAL_SHEET_EASE : MODAL_DIALOG_EASE,
      },
    },
    exit: {
      opacity: 0,
      transition: {
        duration: isMobile ? 0.26 : 0.16,
        ease: isMobile ? MODAL_SHEET_EASE : MODAL_DIALOG_EASE,
      },
    },
    transition: {
      duration: isMobile ? 0.3 : 0.2,
      ease: isMobile ? MODAL_SHEET_EASE : MODAL_DIALOG_EASE,
    },
  };
}

export function getModalPanelMotion(
  isMobile: boolean,
  reducedMotion: boolean,
): ModalMotionConfig {
  if (reducedMotion) {
    return {
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
      transition: { duration: 0.01 },
    };
  }

  if (isMobile) {
    return {
      initial: { y: '100%' },
      animate: {
        y: 0,
        transition: { duration: 0.34, ease: MODAL_SHEET_EASE },
      },
      exit: {
        y: '100%',
        transition: { duration: 0.28, ease: MODAL_SHEET_EASE },
      },
      transition: { duration: 0.34, ease: MODAL_SHEET_EASE },
    };
  }

  return {
    initial: { opacity: 0, scale: 0.97, y: 8 },
    animate: {
      opacity: 1,
      scale: 1,
      y: 0,
      transition: { duration: 0.2, ease: MODAL_DIALOG_EASE },
    },
    exit: {
      opacity: 0,
      scale: 0.97,
      y: 8,
      transition: { duration: 0.16, ease: MODAL_DIALOG_EASE },
    },
    transition: { duration: 0.2, ease: MODAL_DIALOG_EASE },
  };
}

export function shouldDismissModalOnBackdropClick(params: {
  closeOnBackdropClick: boolean;
  startedInsidePanel: boolean;
  isBackdropTarget: boolean;
}): boolean {
  return (
    params.closeOnBackdropClick &&
    !params.startedInsidePanel &&
    params.isBackdropTarget
  );
}

