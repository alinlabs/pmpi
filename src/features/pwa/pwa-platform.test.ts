import { describe, expect, it } from 'vitest';
import {
  detectPwaPlatform,
  getPwaPlatformGuideCopy,
  isRunningAsStandalone,
} from './pwa-platform';
import {
  ALLOWED_PORTAL_ORIGINS,
  BASE_DOMAIN,
  CUSTOM_DOMAIN,
  ESIGN_DOMAIN,
  FORM_DOMAIN,
  HRGA_DOMAIN,
  PRIMARY_VERCEL_DOMAIN,
  buildPortalUrl,
  isOfficialPortalHostname,
  isPmpiCustomDomainHostname,
  resolveActivePortalOrigin,
  resolveConfiguredSiteOrigin,
  resolveHostMode,
  resolvePortalHomeHref,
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
  it('defines base domain, subdomain constants, and primary Vercel domain', () => {
    expect(BASE_DOMAIN).toBe('pmpi.my.id');
    expect(PRIMARY_VERCEL_DOMAIN).toBe('https://mypmpi.vercel.app');
    expect(CUSTOM_DOMAIN).toBe('https://pmpi.my.id');
    expect(HRGA_DOMAIN).toBe('https://hrga.pmpi.my.id');
    expect(FORM_DOMAIN).toBe('https://form.pmpi.my.id');
    expect(ESIGN_DOMAIN).toBe('https://esign.pmpi.my.id');
    expect(ALLOWED_PORTAL_ORIGINS).toContain(PRIMARY_VERCEL_DOMAIN);
    expect(ALLOWED_PORTAL_ORIGINS).toContain(CUSTOM_DOMAIN);
    expect(ALLOWED_PORTAL_ORIGINS).toContain(HRGA_DOMAIN);
    expect(ALLOWED_PORTAL_ORIGINS).toContain(FORM_DOMAIN);
    expect(ALLOWED_PORTAL_ORIGINS).toContain(ESIGN_DOMAIN);
  });

  it('resolves host modes cleanly for root, subdomains, Vercel, AI Studio, and localhost', () => {
    expect(resolveHostMode('pmpi.my.id')).toBe('root');
    expect(resolveHostMode('www.pmpi.my.id')).toBe('root');
    expect(resolveHostMode('hrga.pmpi.my.id')).toBe('hrga');
    expect(resolveHostMode('form.pmpi.my.id')).toBe('form');
    expect(resolveHostMode('esign.pmpi.my.id')).toBe('esign');
    expect(resolveHostMode('mypmpi.vercel.app')).toBe('adaptive');
    expect(resolveHostMode('ais-dev-xyz.asia-east1.run.app')).toBe('adaptive');
    expect(resolveHostMode('localhost')).toBe('adaptive');
    expect(resolveHostMode('127.0.0.1')).toBe('adaptive');
  });

  it('recognizes Vercel and custom domain hostnames cleanly', () => {
    expect(isOfficialPortalHostname('mypmpi.vercel.app')).toBe(true);
    expect(isOfficialPortalHostname('mypmpi-git-main-team.vercel.app')).toBe(true);
    expect(isOfficialPortalHostname('pmpi.my.id')).toBe(true);
    expect(isOfficialPortalHostname('www.pmpi.my.id')).toBe(true);
    expect(isOfficialPortalHostname('hrga.pmpi.my.id')).toBe(true);
    expect(isOfficialPortalHostname('form.pmpi.my.id')).toBe(true);
    expect(isOfficialPortalHostname('esign.pmpi.my.id')).toBe(true);
    expect(isOfficialPortalHostname('example.com')).toBe(false);
    expect(isPmpiCustomDomainHostname('hrga.pmpi.my.id')).toBe(true);
    expect(isPmpiCustomDomainHostname('mypmpi.vercel.app')).toBe(false);
  });

  it('resolves configured and active portal origins with fallback to hrga.pmpi.my.id', () => {
    expect(resolveConfiguredSiteOrigin()).toBe(HRGA_DOMAIN);
    expect(resolveConfiguredSiteOrigin('invalid-url')).toBe(HRGA_DOMAIN);
    expect(resolveConfiguredSiteOrigin(PRIMARY_VERCEL_DOMAIN)).toBe(PRIMARY_VERCEL_DOMAIN);

    expect(resolveActivePortalOrigin({ currentOrigin: PRIMARY_VERCEL_DOMAIN })).toBe(
      PRIMARY_VERCEL_DOMAIN,
    );
    expect(resolveActivePortalOrigin({ currentOrigin: HRGA_DOMAIN })).toBe(HRGA_DOMAIN);
    expect(resolveActivePortalOrigin({ currentOrigin: 'http://localhost:3000' })).toBe(
      'http://localhost:3000',
    );
    expect(
      resolveActivePortalOrigin({ currentOrigin: 'https://ais-dev-abc.asia-east1.run.app' }),
    ).toBe('https://ais-dev-abc.asia-east1.run.app');
    expect(resolveActivePortalOrigin({ currentOrigin: 'https://preview.aistudio.dev' })).toBe(
      HRGA_DOMAIN,
    );
  });

  it('resolves portal home link targets for custom subdomains and adaptive hosts', () => {
    expect(resolvePortalHomeHref('https://esign.pmpi.my.id')).toEqual({
      href: 'https://hrga.pmpi.my.id/',
      external: true,
    });
    expect(resolvePortalHomeHref('https://form.pmpi.my.id')).toEqual({
      href: 'https://hrga.pmpi.my.id/',
      external: true,
    });
    expect(resolvePortalHomeHref('https://hrga.pmpi.my.id')).toEqual({
      href: '/',
      external: false,
    });
    expect(resolvePortalHomeHref('https://mypmpi.vercel.app')).toEqual({
      href: '/',
      external: false,
    });
  });

  it('builds portal URLs cleanly for Vercel and HRGA subdomain', () => {
    expect(buildPortalUrl('/dokumen', { currentOrigin: PRIMARY_VERCEL_DOMAIN })).toBe(
      'https://mypmpi.vercel.app/dokumen',
    );
    expect(buildPortalUrl('dokumen/hrga', { currentOrigin: HRGA_DOMAIN })).toBe(
      'https://hrga.pmpi.my.id/dokumen/hrga',
    );
    expect(buildPortalUrl('/dokumen/hrga', { currentOrigin: FORM_DOMAIN })).toBe(
      'https://hrga.pmpi.my.id/dokumen/hrga',
    );
  });
});
