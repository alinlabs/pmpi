import { Folder } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import {
  DOKUMEN_NAV_ITEMS,
  KARYAWAN_NAV_ITEMS,
  MAIN_NAV_ITEMS,
  REGULASI_NAV_ITEMS,
  resolveKaryawanSectionFromPathname,
  resolveRegulasiSectionFromPathname,
} from './navigation-items';

describe('MAIN_NAV_ITEMS', () => {
  it('berisi 5 menu utama sesuai urutan: Dashboard, Dokumen, Karyawan, Regulasi, Drive', () => {
    expect(MAIN_NAV_ITEMS).toHaveLength(5);
    expect(MAIN_NAV_ITEMS.map((item) => item.to)).toEqual([
      '/',
      '/dokumen',
      '/karyawan',
      '/aturan-umum',
      '/arsip',
    ]);
    expect(MAIN_NAV_ITEMS.map((item) => item.label)).toEqual([
      'Dashboard',
      'Dokumen',
      'Karyawan',
      'Regulasi',
      'Drive',
    ]);
    expect(MAIN_NAV_ITEMS.some((item) => item.to === '/presensi')).toBe(false);
    const driveItem = MAIN_NAV_ITEMS.find((item) => item.to === '/arsip');
    expect(driveItem?.icon).toBe(Folder);
    expect(driveItem?.shortLabel).toBe('Drive');
  });

  it('menyertakan tepat 4 submenu di bawah navigasi Dokumen: Dokumen HRGA, Dokumen Umum, Register Nomor Surat, Template Kop', () => {
    const dokumenItem = MAIN_NAV_ITEMS.find((item) => item.to === '/dokumen');
    expect(dokumenItem?.children).toEqual(DOKUMEN_NAV_ITEMS);
    expect(DOKUMEN_NAV_ITEMS.map((child) => child.label)).toEqual([
      'Dokumen HRGA',
      'Dokumen Umum',
      'Register Nomor Surat',
      'Template Kop',
    ]);
    expect(DOKUMEN_NAV_ITEMS.map((child) => child.to)).toEqual([
      '/dokumen/hrga',
      '/dokumen/umum',
      '/dokumen/register-nomor',
      '/dokumen/template-kop',
    ]);
  });

  it('menyertakan tepat 3 submenu di bawah navigasi Karyawan: Daftar Karyawan, Job Deskripsi, Organistruktur', () => {
    const karyawanItem = MAIN_NAV_ITEMS.find((item) => item.to === '/karyawan');
    expect(karyawanItem?.children).toEqual(KARYAWAN_NAV_ITEMS);
    expect(KARYAWAN_NAV_ITEMS.map((child) => child.label)).toEqual([
      'Daftar Karyawan',
      'Job Deskripsi',
      'Organistruktur',
    ]);
    expect(KARYAWAN_NAV_ITEMS.map((child) => child.to)).toEqual([
      '/karyawan',
      '/jobdesk',
      '/organistruktur',
    ]);
  });

  it('menyertakan tepat 2 submenu di bawah navigasi Regulasi: SOP & Umum dan Peraturan Perusahaan', () => {
    const regulasiItem = MAIN_NAV_ITEMS.find((item) => item.groupKey === 'regulasi');
    expect(regulasiItem?.label).toBe('Regulasi');
    expect(regulasiItem?.children).toEqual(REGULASI_NAV_ITEMS);
    expect(REGULASI_NAV_ITEMS.map((child) => child.label)).toEqual([
      'SOP & Umum',
      'Peraturan Perusahaan',
    ]);
    expect(REGULASI_NAV_ITEMS.map((child) => child.to)).toEqual([
      '/aturan-umum',
      '/peraturan-perusahaan',
    ]);
  });

  it('memetakan rute Karyawan dan Regulasi ke section yang sesuai', () => {
    expect(resolveKaryawanSectionFromPathname('/karyawan')).toBe('daftar');
    expect(resolveKaryawanSectionFromPathname('/karyawan/baru')).toBe('daftar');
    expect(resolveKaryawanSectionFromPathname('/jobdesk')).toBe('jobdesk');
    expect(resolveKaryawanSectionFromPathname('/jobdesk/penjualan')).toBe('jobdesk');
    expect(resolveKaryawanSectionFromPathname('/organistruktur')).toBe('organistruktur');
    expect(resolveKaryawanSectionFromPathname('/arsip')).toBeNull();

    expect(resolveRegulasiSectionFromPathname('/aturan-umum')).toBe('sop-umum');
    expect(resolveRegulasiSectionFromPathname('/aturan-umum/pengajuan-cuti-dan-izin')).toBe('sop-umum');
    expect(resolveRegulasiSectionFromPathname('/peraturan-perusahaan')).toBe('peraturan-perusahaan');
    expect(resolveRegulasiSectionFromPathname('/karyawan')).toBeNull();
  });

  it('tidak memuat label lama Aturan Umum, Arsip, Job Desk, atau KPI pada navigasi utama', () => {
    const routes = MAIN_NAV_ITEMS.map((item) => item.to);
    const labels = MAIN_NAV_ITEMS.map((item) => item.label);

    expect(routes).not.toContain('/pengajuan');
    expect(routes).not.toContain('/kpi');
    expect(routes).not.toContain('/sop');
    expect(labels).not.toContain('Pengajuan');
    expect(labels).not.toContain('KPI');
    expect(labels).not.toContain('Dokumen SOP');
    expect(labels).not.toContain('SOP Per Divisi');
    expect(labels).not.toContain('Arsip');
    expect(labels).not.toContain('Job Desk');
    expect(labels).not.toContain('Aturan Umum');
  });
});
