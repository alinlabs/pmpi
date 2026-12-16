import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { clientsClaim } from 'workbox-core';
import { ExpirationPlugin } from 'workbox-expiration';
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import {
  CacheFirst,
  NetworkOnly,
  StaleWhileRevalidate,
} from 'workbox-strategies';

interface PrecacheEntry {
  url: string;
  revision: string | null;
}

interface SwNotificationAction {
  action: string;
  title: string;
}

interface SwShowNotificationOptions extends NotificationOptions {
  renotify?: boolean;
  vibrate?: number[];
  actions?: SwNotificationAction[];
}

interface SwClient {
  url: string;
  focused?: boolean;
  focus(): Promise<SwClient>;
  navigate?(url: string): Promise<SwClient | null>;
}

interface SwPushEvent extends Event {
  data?: {
    json(): unknown;
    text(): string;
  } | null;
  waitUntil(promise: Promise<unknown>): void;
}

interface SwNotificationClickEvent extends Event {
  action: string;
  notification: {
    data?: {
      url?: string;
    };
    close(): void;
  };
  waitUntil(promise: Promise<unknown>): void;
}

interface SwMessageEvent extends Event {
  data?: {
    type?: string;
  } | null;
}

interface SwExtendableEvent extends Event {
  waitUntil(promise: Promise<unknown>): void;
}

interface SwGlobalScope {
  __WB_MANIFEST?: Array<string | PrecacheEntry>;
  skipWaiting(): Promise<void>;
  location: Location;
  clients: {
    matchAll(options?: {
      type?: 'window' | 'worker' | 'sharedworker' | 'all';
      includeUncontrolled?: boolean;
    }): Promise<SwClient[]>;
    openWindow(url: string): Promise<SwClient | null>;
  };
  registration: {
    showNotification(
      title: string,
      options?: SwShowNotificationOptions,
    ): Promise<void>;
  };
  addEventListener(type: 'message', listener: (event: SwMessageEvent) => void): void;
  addEventListener(type: 'install', listener: (event: SwExtendableEvent) => void): void;
  addEventListener(type: 'push', listener: (event: SwPushEvent) => void): void;
  addEventListener(
    type: 'notificationclick',
    listener: (event: SwNotificationClickEvent) => void,
  ): void;
}

const sw = self as unknown as SwGlobalScope;

void sw.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();

// Keep literal `self.__WB_MANIFEST` expression so Workbox injectManifest detects it cleanly.
const rawWbManifest = (self as unknown as SwGlobalScope).__WB_MANIFEST;
const precacheManifest = Array.isArray(rawWbManifest) ? rawWbManifest : [];
precacheAndRoute(precacheManifest);

// API endpoints (archive proxy, push, future SQL sync) always hit the network
registerRoute(
  ({ url }) => url.origin === sw.location.origin && url.pathname.startsWith('/api/'),
  new NetworkOnly(),
);

// Same-origin documents, fonts, images, and PDFs (especially runtime-fetched assets)
registerRoute(
  ({ url, request }) =>
    url.origin === sw.location.origin &&
    request.method === 'GET' &&
    (url.pathname.startsWith('/assets/') ||
      url.pathname.startsWith('/gambar/') ||
      url.pathname.startsWith('/fonts/') ||
      url.pathname.startsWith('/nomor-surat/') ||
      url.pathname.startsWith('/referensi-dokumen-hrga/') ||
      url.pathname.startsWith('/referensi-dokumen-umum/') ||
      url.pathname === '/loading-lottie.json'),
  new CacheFirst({
    cacheName: 'pmpi-static-assets-v1',
    plugins: [
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
      new ExpirationPlugin({
        maxEntries: 160,
        maxAgeSeconds: 60 * 60 * 24 * 60,
        purgeOnQuotaError: true,
      }),
    ],
  }),
);

// Indonesian region JSON APIs (provinces, regencies, districts, villages, postal codes)
const REGION_API_HOSTS = new Set([
  'cdn.jsdelivr.net',
  'ibnux.github.io',
  'www.emsifa.com',
]);

registerRoute(
  ({ url, request }) =>
    request.method === 'GET' && REGION_API_HOSTS.has(url.hostname),
  new StaleWhileRevalidate({
    cacheName: 'pmpi-indonesia-regions-v1',
    plugins: [
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
      new ExpirationPlugin({
        maxEntries: 300,
        maxAgeSeconds: 60 * 60 * 24 * 30,
        purgeOnQuotaError: true,
      }),
    ],
  }),
);

// In vite dev mode, __WB_MANIFEST is empty, so only register NavigationRoute when
// index.html is actually present in the precache manifest.
if (precacheManifest.length > 0) {
  registerRoute(
    new NavigationRoute(createHandlerBoundToURL('/index.html'), {
      denylist: [/^\/api\//, /^\/Code\.gs$/],
    }),
  );
}

sw.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    void sw.skipWaiting();
  }
});

interface PushPayloadData {
  title?: string;
  body?: string;
  url?: string;
  tag?: string;
  icon?: string;
  badge?: string;
}

function parsePushPayload(event: SwPushEvent): PushPayloadData {
  if (!event.data) {
    return {};
  }
  try {
    const parsed = event.data.json();
    if (parsed && typeof parsed === 'object') {
      return parsed as PushPayloadData;
    }
  } catch {
    try {
      const text = event.data.text();
      if (text) {
        return { body: text };
      }
    } catch {
      // Ignore unreadable payload
    }
  }
  return {};
}

sw.addEventListener('push', (event) => {
  const payload = parsePushPayload(event);
  const title =
    typeof payload.title === 'string' && payload.title.trim().length > 0
      ? payload.title.trim()
      : 'Pengingat Kontrak HR PMPI';
  const body =
    typeof payload.body === 'string' && payload.body.trim().length > 0
      ? payload.body.trim()
      : 'Ada kontrak karyawan aktif yang perlu ditinjau hari ini.';
  const targetUrl =
    typeof payload.url === 'string' && payload.url.startsWith('/')
      ? payload.url
      : '/karyawan?status=kontrak&active=aktif';

  const options: SwShowNotificationOptions = {
    body,
    icon: payload.icon || '/pwa-192x192.png',
    badge: payload.badge || '/pwa-192x192.png',
    tag: payload.tag || 'my-pmpi-contract-renewal-daily',
    renotify: true,
    requireInteraction: true,
    vibrate: [250, 120, 250],
    data: {
      url: targetUrl,
    },
  };

  event.waitUntil(sw.registration.showNotification(title, options));
});

sw.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const rawUrl = event.notification.data?.url;
  const targetPath =
    typeof rawUrl === 'string' && rawUrl.startsWith('/')
      ? rawUrl
      : '/karyawan?status=kontrak&active=aktif';
  const targetAbsoluteUrl = new URL(targetPath, sw.location.origin).href;

  event.waitUntil(
    (async () => {
      const clientList = await sw.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      for (const client of clientList) {
        if (client.url.startsWith(sw.location.origin)) {
          await client.focus();
          if (typeof client.navigate === 'function') {
            await client.navigate(targetAbsoluteUrl);
          }
          return;
        }
      }

      await sw.clients.openWindow(targetAbsoluteUrl);
    })(),
  );
});
