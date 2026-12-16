import {
  Briefcase,
  ClipboardList,
  FileCheck2,
  FileText,
  Folder,
  Hash,
  LayoutDashboard,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { DokumenNavSection } from '../features/documents/document-group-routing';

export interface NavSubItem {
  to: string;
  section: DokumenNavSection;
  label: string;
  shortLabel: string;
  description: string;
  icon: LucideIcon;
}

export interface MainNavItem {
  to: string;
  label: string;
  shortLabel: string;
  description: string;
  icon: LucideIcon;
  children?: readonly NavSubItem[];
}

export const DOKUMEN_NAV_ITEMS: readonly NavSubItem[] = [
  {
    to: '/dokumen/hrga',
    section: 'hrga',
    label: 'Dokumen HRGA',
    shortLabel: 'Dokumen HRGA',
    description:
      'Kelola dokumen legal & HRGA seperti PKWT, Offering, Pakta Integritas, NDA, SK Kerja, dan Surat Teguran.',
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
] as const;

export const MAIN_NAV_ITEMS: readonly MainNavItem[] = [
  {
    to: '/',
    label: 'Dashboard',
    shortLabel: 'Dashboard',
    description:
      'Ringkasan karyawan kontrak yang harus diperpanjang beserta tenggat berakhirnya kontrak.',
    icon: LayoutDashboard,
  },
  {
    to: '/dokumen',
    label: 'Dokumen',
    shortLabel: 'Dokumen',
    description:
      'Buat, kelola, dan cetak formulir Dokumen HRGA, Dokumen Umum, serta Register Nomor Surat.',
    icon: ClipboardList,
    children: DOKUMEN_NAV_ITEMS,
  },
  {
    to: '/jobdesk',
    label: 'Job Desk',
    shortLabel: 'Job Desk',
    description:
      'Telusuri uraian jabatan, SOP per divisi, dan indikator KPI masing-masing posisi.',
    icon: Briefcase,
  },
  {
    to: '/karyawan',
    label: 'Karyawan',
    shortLabel: 'Karyawan',
    description:
      'Kelola data induk karyawan berisi ID Karyawan, NIK, nama, jabatan, dan departemen.',
    icon: Users,
  },
  {
    to: '/aturan-umum',
    label: 'Aturan Umum',
    shortLabel: 'Aturan Umum',
    description:
      'Baca dan cetak aturan umum serta SOP umum perusahaan yang berlaku lintas divisi.',
    icon: FileText,
  },
  {
    to: '/arsip',
    label: 'Arsip',
    shortLabel: 'Arsip',
    description:
      'Penyimpanan folder dan berkas perusahaan yang disinkronkan dari Google Drive melalui Google Apps Script.',
    icon: Folder,
  },
] as const;

export const COMPANY_NAME = 'PT Putra Mandiri Perkasa Indonesia';
export const APP_NAME = 'HR PMPI';
