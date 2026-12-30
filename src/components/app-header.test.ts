import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MOBILE_HOME_SUBLABEL,
  resolveFallbackHeader,
  resolveMobileSublabel,
  shouldShowMobileMenuButton,
} from './app-header';
import { APP_NAME } from './navigation-items';

describe('resolveFallbackHeader', () => {
  it('menghasilkan header tanpa backTo dan tanpa description pada halaman tingkat atas', () => {
    expect(resolveFallbackHeader('/').title).toBe('Dashboard');
    expect(resolveFallbackHeader('/').description).toBeUndefined();
    expect(resolveFallbackHeader('/').backTo).toBeUndefined();

    expect(resolveFallbackHeader('/dokumen').title).toBe('Dokumen HRGA');
    expect(resolveFallbackHeader('/dokumen').description).toBeUndefined();
    expect(resolveFallbackHeader('/dokumen').backTo).toBeUndefined();

    expect(resolveFallbackHeader('/dokumen/hrga').title).toBe('Dokumen HRGA');
    expect(resolveFallbackHeader('/dokumen/hrga').backTo).toBeUndefined();

    expect(resolveFallbackHeader('/dokumen/umum').title).toBe('Dokumen Umum');
    expect(resolveFallbackHeader('/dokumen/umum').backTo).toBeUndefined();

    expect(resolveFallbackHeader('/dokumen/register-nomor').title).toBe('Register Nomor Surat');
    expect(resolveFallbackHeader('/dokumen/register-nomor').backTo).toBeUndefined();

    expect(resolveFallbackHeader('/jobdesk').title).toBe('Job Deskripsi');
    expect(resolveFallbackHeader('/jobdesk').description).toBeUndefined();
    expect(resolveFallbackHeader('/jobdesk').backTo).toBeUndefined();

    expect(resolveFallbackHeader('/organistruktur').title).toBe('Organistruktur');
    expect(resolveFallbackHeader('/organistruktur').description).toBeUndefined();
    expect(resolveFallbackHeader('/organistruktur').backTo).toBeUndefined();

    expect(resolveFallbackHeader('/karyawan').title).toBe('Database Karyawan');
    expect(resolveFallbackHeader('/karyawan').description).toBeUndefined();
    expect(resolveFallbackHeader('/karyawan').backTo).toBeUndefined();

    expect(resolveFallbackHeader('/aturan-umum').title).toBe('SOP & Umum');
    expect(resolveFallbackHeader('/aturan-umum').description).toBeUndefined();
    expect(resolveFallbackHeader('/aturan-umum').backTo).toBeUndefined();

    expect(resolveFallbackHeader('/peraturan-perusahaan').title).toBe('Peraturan Perusahaan');
    expect(resolveFallbackHeader('/peraturan-perusahaan').description).toBeUndefined();
    expect(resolveFallbackHeader('/peraturan-perusahaan').backTo).toBeUndefined();

    expect(resolveFallbackHeader('/arsip').title).toBe('Drive');
    expect(resolveFallbackHeader('/arsip').description).toBeUndefined();
    expect(resolveFallbackHeader('/arsip').backTo).toBeUndefined();
  });

  it('menyertakan backTo pada halaman daftar posisi departemen dan detail posisi', () => {
    const deptHeader = resolveFallbackHeader('/jobdesk/penjualan');
    expect(deptHeader.backTo).toBe('/jobdesk');
    expect(deptHeader.description).toBeUndefined();
    expect(deptHeader.backLabel).toBeTruthy();

    const positionHeader = resolveFallbackHeader('/jobdesk/penjualan/staf-penjualan');
    expect(positionHeader.backTo).toBe('/jobdesk/penjualan');
    expect(positionHeader.description).toBeUndefined();

    const deptSopHeader = resolveFallbackHeader(
      '/jobdesk/penjualan/sop/prosedur-penawaran-dan-pesanan-pelanggan',
    );
    expect(deptSopHeader.backTo).toBe('/jobdesk/penjualan');

    const recordKpiHeader = resolveFallbackHeader(
      '/jobdesk/penjualan/staf-penjualan/record-kpi',
    );
    expect(recordKpiHeader.backTo).toBe('/jobdesk/penjualan/staf-penjualan?tab=kpi');
    expect(recordKpiHeader.description).toBeUndefined();
  });

  it('menyertakan backTo pada subhalaman Aturan Umum, Dokumen HRGA/Umum, dan Karyawan', () => {
    expect(resolveFallbackHeader('/aturan-umum/ketentuan-kehadiran').backTo).toBe('/aturan-umum');
    expect(resolveFallbackHeader('/dokumen/hrga/draft').title).toBe('Riwayat Dokumen HRGA');
    expect(resolveFallbackHeader('/dokumen/hrga/draft').backTo).toBe('/dokumen/hrga');
    expect(resolveFallbackHeader('/dokumen/hrga/riwayat').title).toBe('Riwayat Dokumen HRGA');
    expect(resolveFallbackHeader('/dokumen/hrga/riwayat').backTo).toBe('/dokumen/hrga');
    expect(resolveFallbackHeader('/dokumen/hrga/rekap-presensi').title).toBe('Rekap Presensi');
    expect(resolveFallbackHeader('/dokumen/hrga/rekap-presensi').backTo).toBe('/dokumen/hrga');
    expect(resolveFallbackHeader('/dokumen/umum/draft').title).toBe('Riwayat Dokumen Umum');
    expect(resolveFallbackHeader('/dokumen/umum/draft').backTo).toBe('/dokumen/umum');
    expect(resolveFallbackHeader('/dokumen/umum/riwayat').title).toBe('Riwayat Dokumen Umum');
    expect(resolveFallbackHeader('/dokumen/umum/riwayat').backTo).toBe('/dokumen/umum');
    expect(resolveFallbackHeader('/dokumen/surat-pkwt/baru').backTo).toBe('/dokumen/hrga');
    expect(resolveFallbackHeader('/dokumen/permohonan-cuti/baru').backTo).toBe('/dokumen/umum');
    expect(resolveFallbackHeader('/karyawan/baru').title).toBe('Tambah Data Karyawan');
    expect(resolveFallbackHeader('/karyawan/baru').backTo).toBe('/karyawan');
    expect(resolveFallbackHeader('/karyawan/emp-1/ubah').title).toBe('Ubah Data Karyawan');
    expect(resolveFallbackHeader('/karyawan/emp-1/ubah').backTo).toBe('/karyawan');
  });
});

describe('resolveMobileSublabel', () => {
  it('selalu menggunakan HRGA PT PMP Indonesia sebagai sublabel mobile pada semua halaman', () => {
    expect(resolveMobileSublabel({ title: APP_NAME })).toBe(DEFAULT_MOBILE_HOME_SUBLABEL);
    expect(resolveMobileSublabel({ title: 'Penjualan' })).toBe('HRGA PT PMP Indonesia');
    expect(resolveMobileSublabel({ title: 'Aturan Umum' })).toBe('HRGA PT PMP Indonesia');
    expect(
      resolveMobileSublabel({ title: APP_NAME, mobileDescription: 'Portal internal' }),
    ).toBe('HRGA PT PMP Indonesia');
  });
});

describe('shouldShowMobileMenuButton', () => {
  it('menampilkan icon hamburger pada halaman non-detail (tanpa backTo) dan menyembunyikannya pada halaman detail', () => {
    expect(shouldShowMobileMenuButton(resolveFallbackHeader('/'))).toBe(true);
    expect(shouldShowMobileMenuButton(resolveFallbackHeader('/dokumen/hrga'))).toBe(true);
    expect(shouldShowMobileMenuButton(resolveFallbackHeader('/dokumen/umum'))).toBe(true);
    expect(shouldShowMobileMenuButton(resolveFallbackHeader('/dokumen/register-nomor'))).toBe(true);
    expect(shouldShowMobileMenuButton(resolveFallbackHeader('/dokumen/template-kop'))).toBe(true);
    expect(shouldShowMobileMenuButton(resolveFallbackHeader('/jobdesk'))).toBe(true);
    expect(shouldShowMobileMenuButton(resolveFallbackHeader('/organistruktur'))).toBe(true);
    expect(shouldShowMobileMenuButton(resolveFallbackHeader('/karyawan'))).toBe(true);
    expect(shouldShowMobileMenuButton(resolveFallbackHeader('/aturan-umum'))).toBe(true);
    expect(shouldShowMobileMenuButton(resolveFallbackHeader('/peraturan-perusahaan'))).toBe(true);
    expect(shouldShowMobileMenuButton(resolveFallbackHeader('/arsip'))).toBe(true);
    expect(shouldShowMobileMenuButton(resolveFallbackHeader('/pengaturan'))).toBe(true);

    expect(shouldShowMobileMenuButton(resolveFallbackHeader('/dokumen/pakta-integritas'))).toBe(false);
    expect(shouldShowMobileMenuButton(resolveFallbackHeader('/dokumen/hrga/riwayat'))).toBe(false);
    expect(shouldShowMobileMenuButton(resolveFallbackHeader('/jobdesk/penjualan'))).toBe(false);
    expect(shouldShowMobileMenuButton(resolveFallbackHeader('/karyawan/baru'))).toBe(false);
    expect(shouldShowMobileMenuButton(resolveFallbackHeader('/aturan-umum/ketentuan-kehadiran'))).toBe(false);
  });
});
