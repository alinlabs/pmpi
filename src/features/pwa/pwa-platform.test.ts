import { describe, expect, it } from 'vitest';
import {
  detectPwaPlatform,
  getPwaPlatformGuideCopy,
  isRunningAsStandalone,
} from './pwa-platform';
import {
  ALLOWED_PORTAL_ORIGINS,
  CUSTOM_DOMAIN,
  PRIMARY_VERCEL_DOMAIN,
  buildPortalUrl,
  isOfficialPortalHostname,
  resolveActivePortalOrigin,
  resolveConfiguredSiteOrigin,
} from './site-domain';

describe('PWA platform detection', () => {
  it('returns windows on desktop browsers with wide viewport', () => {
    expect(
      detectPwaPlatform({
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/134.0.0.0 Safari/537.36',
        platform: 'Win32',
        maxTouchPoints: 0,
        viewportWidth: 1440,
      }),
    ).toBe('windows');

    expect(
      detectPwaPlatform({
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/134.0.0.0 Safari/537.36',
        platform: 'MacIntel',
        maxTouchPoints: 0,
        viewportWidth: 1280,
      }),
    ).toBe('windows');
  });

  it('returns android on Android user agent or narrow mobile viewport', () => {
    expect(
      detectPwaPlatform({
        userAgent:
          'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/134.0.0.0 Mobile Safari/537.36',
        platform: 'Linux armv8l',
        maxTouchPoints: 5,
        viewportWidth: 390,
      }),
    ).toBe('android');

    expect(
      detectPwaPlatform({
        userAgent:
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/134.0.0.0 Safari/537.36',
        platform: 'Linux x86_64',
        maxTouchPoints: 0,
        viewportWidth: 390,
      }),
    ).toBe('android');
  });

  it('returns ios on iPhone, iPad, and iPadOS desktop-mode Safari', () => {
    expect(
      detectPwaPlatform({
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',
        platform: 'iPhone',
        maxTouchPoints: 5,
        viewportWidth: 390,
      }),
    ).toBe('ios');

    expect(
      detectPwaPlatform({
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15',
        platform: 'MacIntel',
        maxTouchPoints: 5,
        viewportWidth: 1024,
      }),
    ).toBe('ios');
  });

  it('detects standalone display mode properly across all PWA modes', () => {
    expect(isRunningAsStandalone({ displayModeMatches: false, navigatorStandalone: false })).toBe(
      false,
    );
    expect(isRunningAsStandalone({ displayModeMatches: true, navigatorStandalone: false })).toBe(
      true,
    );
    expect(isRunningAsStandalone({ fullscreenMatches: true })).toBe(true);
    expect(isRunningAsStandalone({ minimalUiMatches: true })).toBe(true);
    expect(isRunningAsStandalone({ windowControlsOverlayMatches: true })).toBe(true);
    expect(isRunningAsStandalone({ displayModeMatches: false, navigatorStandalone: true })).toBe(
      true,
    );
    expect(
      isRunningAsStandalone({ documentReferrer: 'android-app://com.google.android.apps.chrome' }),
    ).toBe(true);
  });

  it('provides Indonesian guide steps per platform and iframe guidance when embedded', () => {
    for (const platform of ['windows', 'android', 'ios'] as const) {
      const regular = getPwaPlatformGuideCopy(platform, false);
      expect(regular.buttonLabel).toBe('Install Aplikasi');
      expect(regular.steps.length).toBeGreaterThanOrEqual(3);
      expect(regular.iframeNotice).toBeUndefined();

      const embedded = getPwaPlatformGuideCopy(platform, true);
      expect(embedded.iframeNotice).toBeTruthy();
    }
  });
});

describe('Vercel & custom domain configuration', () => {
  it('defines primary Vercel domain and future custom domain constants', () => {
    expect(PRIMARY_VERCEL_DOMAIN).toBe('https://mypmpi.vercel.app');
    expect(CUSTOM_DOMAIN).toBe('https://pmpi.my.id');
    expect(ALLOWED_PORTAL_ORIGINS).toContain(PRIMARY_VERCEL_DOMAIN);
    expect(ALLOWED_PORTAL_ORIGINS).toContain(CUSTOM_DOMAIN);
  });

  it('recognizes Vercel and custom domain hostnames cleanly', () => {
    expect(isOfficialPortalHostname('mypmpi.vercel.app')).toBe(true);
    expect(isOfficialPortalHostname('mypmpi-git-main-team.vercel.app')).toBe(true);
    expect(isOfficialPortalHostname('pmpi.my.id')).toBe(true);
    expect(isOfficialPortalHostname('www.pmpi.my.id')).toBe(true);
    expect(isOfficialPortalHostname('example.com')).toBe(false);
  });

  it('resolves configured and active portal origins with fallback to mypmpi.vercel.app', () => {
    expect(resolveConfiguredSiteOrigin()).toBe(PRIMARY_VERCEL_DOMAIN);
    expect(resolveConfiguredSiteOrigin('invalid-url')).toBe(PRIMARY_VERCEL_DOMAIN);
    expect(resolveConfiguredSiteOrigin(CUSTOM_DOMAIN)).toBe(CUSTOM_DOMAIN);

    expect(resolveActivePortalOrigin({ currentOrigin: PRIMARY_VERCEL_DOMAIN })).toBe(
      PRIMARY_VERCEL_DOMAIN,
    );
    expect(resolveActivePortalOrigin({ currentOrigin: CUSTOM_DOMAIN })).toBe(CUSTOM_DOMAIN);
    expect(resolveActivePortalOrigin({ currentOrigin: 'http://localhost:3000' })).toBe(
      'http://localhost:3000',
    );
    expect(resolveActivePortalOrigin({ currentOrigin: 'https://preview.aistudio.dev' })).toBe(
      PRIMARY_VERCEL_DOMAIN,
    );
  });

  it('builds portal URLs cleanly for primary Vercel and custom domains', () => {
    expect(buildPortalUrl('/dokumen', { currentOrigin: PRIMARY_VERCEL_DOMAIN })).toBe(
      'https://mypmpi.vercel.app/dokumen',
    );
    expect(buildPortalUrl('hrga', { currentOrigin: CUSTOM_DOMAIN })).toBe(
      'https://pmpi.my.id/hrga',
    );
  });
});
