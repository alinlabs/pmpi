import {
  BookOpen,
  Briefcase,
  ClipboardList,
  FileCheck2,
  FileText,
  Folder,
  Hash,
  LayoutDashboard,
  LayoutTemplate,
  Network,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { DokumenNavSection } from '../features/documents/document-group-routing';

export type KaryawanNavSection = 'daftar' | 'jobdesk' | 'organistruktur';
export type RegulasiNavSection = 'sop-umum' | 'peraturan-perusahaan';
export type NavGroupKey = 'dokumen' | 'karyawan' | 'regulasi';

export interface NavSubItem {
  to: string;
  section: DokumenNavSection | KaryawanNavSection | RegulasiNavSection;
  label: string;
  shortLabel: string;
  description: string;
  icon: LucideIcon;
}

export interface MainNavItem {
  to: string;
  groupKey?: NavGroupKey;
  label: string;
  shortLabel: string;
  description: string;
  icon: LucideIcon;
  children?: readonly NavSubItem[];
}

export function resolveKaryawanSectionFromPathname(
  pathname: string,
): KaryawanNavSection | null {
  if (pathname === '/organistruktur' || pathname.startsWith('/organistruktur/')) {
    return 'organistruktur';
  }
  if (pathname === '/jobdesk' || pathname.startsWith('/jobdesk/')) {
    return 'jobdesk';
  }
  if (pathname === '/karyawan' || pathname.startsWith('/karyawan/')) {
    return 'daftar';
  }
  return null;
}

export function resolveRegulasiSectionFromPathname(
  pathname: string,
): RegulasiNavSection | null {
  if (
    pathname === '/peraturan-perusahaan' ||
    pathname.startsWith('/peraturan-perusahaan/')
  ) {
    return 'peraturan-perusahaan';
  }
  if (pathname === '/aturan-umum' || pathname.startsWith('/aturan-umum/')) {
    return 'sop-umum';
  }
  return null;
}

export const DOKUMEN_NAV_ITEMS: readonly NavSubItem[] = [
  {
    to: '/dokumen/hrga',
    section: 'hrga',
    label: 'Dokumen HRGA',
    shortLabel: 'Dokumen HRGA',
    description:
      'Kelola dokumen legal & HRGA seperti PKWT, Offering, Pakta Integritas, NDA, SK Kerja, Rekap Presensi, dan Surat Teguran.',
    icon: FileCheck2,
  },
  {
    to: '/dokumen/umum',
    section: 'umum',
    label: 'Dokumen Umum',
    shortLabel: 'Dokumen Umum',
    description:
      'Kelola pengajuan umum karyawan seperti cuti, izin terlambat, izin keluar, izin sakit, dan surat perintah.',
    icon: FileText,
  },
  {
    to: '/dokumen/register-nomor',
    section: 'register-nomor',
    label: 'Register Nomor Surat',
    shortLabel: 'Register Nomor',
    description:
      'Kelola arsip serta format penomoran otomatis untuk 7 buku register nomor surat perusahaan.',
    icon: Hash,
  },
  {
    to: '/dokumen/template-kop',
    section: 'template-kop',
    label: 'Template Kop',
    shortLabel: 'Template Kop',
    description:
      'Pilih dan pratinjau beragam desain kop surat resmi yang terhubung langsung ke pengaturan pratinjau dokumen.',
    icon: LayoutTemplate,
  },
] as const;

export const KARYAWAN_NAV_ITEMS: readonly NavSubItem[] = [
  {
    to: '/karyawan',
    section: 'daftar',
    label: 'Daftar Karyawan',
    shortLabel: 'Daftar Karyawan',
    description:
      'Kelola data induk karyawan berisi ID Karyawan, NIK, nama, jabatan, dan departemen.',
    icon: Users,
  },
  {
    to: '/jobdesk',
    section: 'jobdesk',
    label: 'Job Deskripsi',
    shortLabel: 'Job Deskripsi',
    description:
      'Telusuri uraian jabatan, SOP per divisi, dan indikator KPI masing-masing posisi.',
    icon: Briefcase,
  },
  {
    to: '/organistruktur',
    section: 'organistruktur',
    label: 'Organistruktur',
    shortLabel: 'Organistruktur',
    description:
      'Visualisasi hierarki dan bagan struktur organisasi perusahaan secara interaktif.',
    icon: Network,
  },
] as const;

export const REGULASI_NAV_ITEMS: readonly NavSubItem[] = [
  {
    to: '/aturan-umum',
    section: 'sop-umum',
    label: 'SOP & Umum',
    shortLabel: 'SOP & Umum',
    description:
      'Baca dan cetak seluruh SOP alur kerja serta ketentuan umum yang berlaku di perusahaan.',
    icon: FileText,
  },
  {
    to: '/peraturan-perusahaan',
    section: 'peraturan-perusahaan',
    label: 'Peraturan Perusahaan',
    shortLabel: 'Peraturan',
    description:
      'Dokumen resmi Peraturan Perusahaan sebagai pedoman hak, kewajiban, dan tata tertib kerja.',
    icon: BookOpen,
  },
] as const;

export const MAIN_NAV_ITEMS: readonly MainNavItem[] = [
  {
    to: '/',
    label: 'Dashboard',
    shortLabel: 'Beranda',
    description:
      'Ringkasan karyawan kontrak yang harus diperpanjang beserta tenggat berakhirnya kontrak.',
    icon: LayoutDashboard,
  },
  {
    to: '/dokumen',
    groupKey: 'dokumen',
    label: 'Dokumen',
    shortLabel: 'Dokumen',
    description:
      'Buat, kelola, dan cetak formulir Dokumen HRGA, Dokumen Umum, serta Register Nomor Surat.',
    icon: ClipboardList,
    children: DOKUMEN_NAV_ITEMS,
  },
  {
    to: '/karyawan',
    groupKey: 'karyawan',
    label: 'Karyawan',
    shortLabel: 'Karyawan',
    description:
      'Kelola Daftar Karyawan, Job Deskripsi per departemen, serta Organistruktur perusahaan.',
    icon: Users,
    children: KARYAWAN_NAV_ITEMS,
  },
  {
    to: '/aturan-umum',
    groupKey: 'regulasi',
    label: 'Regulasi',
    shortLabel: 'Regulasi',
    description:
      'Baca dan cetak dokumen SOP & Umum serta Peraturan Perusahaan.',
    icon: BookOpen,
    children: REGULASI_NAV_ITEMS,
  },
  {
    to: '/arsip',
    label: 'Drive',
    shortLabel: 'Drive',
    description:
      'Penyimpanan folder dan berkas perusahaan yang disinkronkan dari Google Drive melalui Google Apps Script.',
    icon: Folder,
  },
] as const;

export const COMPANY_NAME = 'PT Putra Mandiri Perkasa Indonesia';
export const APP_NAME = 'HR PMPI';
