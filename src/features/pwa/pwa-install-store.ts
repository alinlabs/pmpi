import { useEffect, useState } from 'react';
import {
  detectPwaPlatform,
  isRunningAsStandalone,
  type PwaInstallPlatform,
} from './pwa-platform';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export const PWA_INSTALLED_STORAGE_KEY = 'my-pmpi:v1:pwa-installed';

const PWA_DISPLAY_MODE_QUERIES = [
  '(display-mode: standalone)',
  '(display-mode: fullscreen)',
  '(display-mode: minimal-ui)',
  '(display-mode: window-controls-overlay)',
] as const;

type Listener = () => void;

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installedFlag = false;
let initialized = false;
const listeners = new Set<Listener>();

function emitChange(): void {
  listeners.forEach((listener) => listener());
}

export function readPersistedPwaInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(PWA_INSTALLED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function writePersistedPwaInstalled(installed: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (installed) {
      window.localStorage.setItem(PWA_INSTALLED_STORAGE_KEY, '1');
    } else {
      window.localStorage.removeItem(PWA_INSTALLED_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function detectWindowStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const match = (query: string) =>
    typeof window.matchMedia === 'function'
      ? window.matchMedia(query).matches
      : false;
  const navigatorStandalone =
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  const documentReferrer =
    typeof document !== 'undefined' ? document.referrer : '';

  return isRunningAsStandalone({
    displayModeMatches: match('(display-mode: standalone)'),
    fullscreenMatches: match('(display-mode: fullscreen)'),
    minimalUiMatches: match('(display-mode: minimal-ui)'),
    windowControlsOverlayMatches: match('(display-mode: window-controls-overlay)'),
    navigatorStandalone,
    documentReferrer,
  });
}

function syncInstalledFromWindow(): void {
  if (typeof window === 'undefined') return;
  const standalone = detectWindowStandalone();
  if (standalone) {
    writePersistedPwaInstalled(true);
    installedFlag = true;
    return;
  }
  installedFlag = readPersistedPwaInstalled();
}

export function initPwaInstallListeners(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  syncInstalledFromWindow();

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    // Browser only fires beforeinstallprompt when the PWA is not installed
    if (!detectWindowStandalone()) {
      writePersistedPwaInstalled(false);
      installedFlag = false;
    }
    emitChange();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    installedFlag = true;
    writePersistedPwaInstalled(true);
    emitChange();
  });

  window.addEventListener('storage', (event) => {
    if (event.key === PWA_INSTALLED_STORAGE_KEY) {
      syncInstalledFromWindow();
      emitChange();
    }
  });

  if (typeof window.matchMedia === 'function') {
    for (const query of PWA_DISPLAY_MODE_QUERIES) {
      const mediaQuery = window.matchMedia(query);
      const onDisplayModeChange = (event: MediaQueryListEvent) => {
        if (event.matches) {
          installedFlag = true;
          deferredPrompt = null;
          writePersistedPwaInstalled(true);
          emitChange();
        }
      };
      mediaQuery.addEventListener?.('change', onDisplayModeChange);
    }
  }
}

initPwaInstallListeners();

function readCurrentPlatform(): PwaInstallPlatform {
  if (typeof window === 'undefined') return 'windows';
  return detectPwaPlatform({
    userAgent: window.navigator.userAgent,
    platform: window.navigator.platform,
    maxTouchPoints: window.navigator.maxTouchPoints,
    viewportWidth: window.innerWidth,
  });
}

export type PwaPromptTriggerOutcome = 'accepted' | 'dismissed' | 'manual-guide';

export interface UsePwaInstallResult {
  platform: PwaInstallPlatform;
  isInstalled: boolean;
  canPromptNatively: boolean;
  isPrompting: boolean;
  isEmbeddedIframe: boolean;
  promptInstall: () => Promise<PwaPromptTriggerOutcome>;
}

export function usePwaInstall(): UsePwaInstallResult {
  const [platform, setPlatform] = useState<PwaInstallPlatform>(readCurrentPlatform);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => installedFlag);
  const [canPromptNatively, setCanPromptNatively] = useState<boolean>(
    () => deferredPrompt !== null,
  );
  const [isPrompting, setIsPrompting] = useState(false);

  useEffect(() => {
    initPwaInstallListeners();

    const syncStore = () => {
      syncInstalledFromWindow();
      setIsInstalled(installedFlag);
      setCanPromptNatively(deferredPrompt !== null);
    };
    const handleResize = () => {
      setPlatform(readCurrentPlatform());
    };

    syncStore();
    handleResize();

    listeners.add(syncStore);
    window.addEventListener('resize', handleResize);
    return () => {
      listeners.delete(syncStore);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const isEmbeddedIframe =
    typeof window !== 'undefined' ? window.self !== window.top : false;

  const promptInstall = async (): Promise<PwaPromptTriggerOutcome> => {
    if (!deferredPrompt) {
      return 'manual-guide';
    }
    setIsPrompting(true);
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        deferredPrompt = null;
        installedFlag = true;
        writePersistedPwaInstalled(true);
        emitChange();
        return 'accepted';
      }
      return 'dismissed';
    } finally {
      setIsPrompting(false);
    }
  };

  return {
    platform,
    isInstalled,
    canPromptNatively,
    isPrompting,
    isEmbeddedIframe,
    promptInstall,
  };
}
