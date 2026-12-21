import { Folder } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { DOKUMEN_NAV_ITEMS, MAIN_NAV_ITEMS } from './navigation-items';

describe('MAIN_NAV_ITEMS', () => {
  it('berisi 6 menu utama sesuai urutan: Dashboard, Dokumen, Job Desk, Karyawan, Aturan Umum, Arsip', () => {
    expect(MAIN_NAV_ITEMS).toHaveLength(6);
    expect(MAIN_NAV_ITEMS.map((item) => item.to)).toEqual([
      '/',
      '/dokumen',
      '/jobdesk',
      '/karyawan',
      '/aturan-umum',
      '/arsip',
    ]);
    expect(MAIN_NAV_ITEMS.map((item) => item.label)).toEqual([
      'Dashboard',
      'Dokumen',
      'Job Desk',
      'Karyawan',
      'Aturan Umum',
      'Arsip',
    ]);
    const arsipItem = MAIN_NAV_ITEMS.find((item) => item.to === '/arsip');
    expect(arsipItem?.icon).toBe(Folder);
  });

  it('menyertakan tepat 3 submenu di bawah navigasi Dokumen: Dokumen HRGA, Dokumen Umum, Register Nomor Surat', () => {
    const dokumenItem = MAIN_NAV_ITEMS.find((item) => item.to === '/dokumen');
    expect(dokumenItem?.children).toEqual(DOKUMEN_NAV_ITEMS);
    expect(DOKUMEN_NAV_ITEMS.map((child) => child.label)).toEqual([
      'Dokumen HRGA',
      'Dokumen Umum',
      'Register Nomor Surat',
    ]);
    expect(DOKUMEN_NAV_ITEMS.map((child) => child.to)).toEqual([
      '/dokumen/hrga',
      '/dokumen/umum',
      '/dokumen/register-nomor',
    ]);
  });

  it('tidak memuat menu KPI atau label Pengajuan / Dokumen SOP / SOP Per Divisi pada navigasi utama', () => {
    const routes = MAIN_NAV_ITEMS.map((item) => item.to);
    const labels = MAIN_NAV_ITEMS.map((item) => item.label);

    expect(routes).not.toContain('/pengajuan');
    expect(routes).not.toContain('/kpi');
    expect(routes).not.toContain('/sop');
    expect(labels).not.toContain('Pengajuan');
    expect(labels).not.toContain('KPI');
    expect(labels).not.toContain('Dokumen SOP');
    expect(labels).not.toContain('SOP Per Divisi');
  });
});
