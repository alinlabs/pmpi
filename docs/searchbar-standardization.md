# Standarisasi Searchbar Header & Daftar Konten Terpadu

Dokumen ini merangkum standar mekanisme pencarian dan filter pada **MyPMPI** yang telah diterapkan secara menyeluruh di seluruh halaman daftar, direktori, dan kartu skor aplikasi.

---

## 1. Prinsip & Aturan Standar

1. **Tidak ada searchbar di area konten utama (`#main-content`)**:
   - Seluruh halaman daftar tidak lagi menempatkan kolom `SearchInput`, dropdown filter inline, maupun baris penghitung hasil di dalam area konten utama.
2. **Posisi trigger pencarian selalu di pojok kanan atas Header (`AppHeader`)**:
   - Ditampilkan sebagai tombol ikon kaca pembesar (`Search`).
   - Jika halaman memiliki tombol aksi header (misalnya `Riwayat`, `Unduh Cadangan`, `Tambah Karyawan`, `Buat Dokumen`, `Cetak Standar KPI (PDF)`, `Isi Record KPI`), maka **ikon pencarian selalu berada tepat di sebelah kiri** kelompok tombol aksi tersebut.
   - Jika halaman tidak memiliki tombol aksi (seperti `Job Desk & Departemen`), ikon pencarian berada di pojok paling kanan header.
3. **Transformasi Header Penuh Saat Diklik (Tanpa Card & Tanpa Outline)**:
   - Ketika ikon pencarian diklik, baris header otomatis berubah menjadi mode kolom input penuh (`min-h-[60px]` mobile / `min-h-[68px]` desktop) agar tidak terjadi pergeseran tata letak vertikal.
   - Kolom `<input>` bersifat transparan tanpa card, tanpa border kotak, tanpa shadow, dan tanpa outline/focus-ring (`border-0 bg-transparent outline-none focus-visible:!outline-none`).
4. **Susunan Kontrol Kiri-ke-Kanan Saat Searchbar Aktif**:
   - **Paling kiri**: Ikon `X` untuk **menutup searchbar**, mereset pencarian/filter aktif, dan kembali ke tampilan header normal.
   - **Tengah**: Kolom input teks pencarian yang otomatis mendapatkan fokus (`autofocus`).
   - **Kanan input (kondisional)**: Ikon **Delete** (`Delete` / hapus teks) hanya muncul ketika terdapat teks pada kolom input (`value.length > 0`). Mengklik ikon ini hanya menghapus teks input dan menjaga searchbar tetap terbuka serta terfokus.
   - **Paling kanan (kondisional)**: Ikon **Corong** (`Funnel`) muncul apabila halaman memiliki opsi filter kategori tunggal (`filterOptions`) maupun multi-dimensi (`filterGroups`). Mengklik ikon ini membuka menu popover yang langsung memfilter daftar di bawahnya dan mendukung scroll saat daftar opsi panjang.
5. **Tampilan Daftar Halaman (Normal vs Search Mode)**:
   - **Mode Normal** *(searchbar belum dibuka)*: Konten menampilkan struktur normal halaman termasuk teks pemisah section bila ada (contoh: *Dokumen HRGA* & *Dokumen Umum* pada `/dokumen`, atau *Bagian A · KPI Umum* & *Bagian B · KPI Khusus Posisi* pada tab KPI).
   - **Search Mode** *(ikon search diklik / header menjadi kolom input)*: Konten di bawah header otomatis tampil sebagai daftar/list card terpadu tanpa teks pemisah section, terfilter *real-time* oleh kata kunci maupun pilihan filter corong. Ketika searchbar ditutup dengan ikon `X`, halaman kembali ke tampilan normal.

---

## 2. Arsitektur Implementasi

| Komponen / Berkas | Peran |
| :--- | :--- |
| `src/components/page-header-context.tsx` | Kontrak `HeaderSearchConfig`, `HeaderSearchFilterOption`, `HeaderSearchFilterGroup`, serta state `isSearchOpen` (`useHeaderSearchOpen` / `useHeaderSearchControl`). |
| `src/components/header-search-bar.tsx` | Komponen UI standar mode input header: tombol `X` (tutup & reset), `<input>` tanpa card/outline, tombol `Delete` kondisional, dan tombol `Funnel` (corong) dengan `FloatingPopover` ber-scroll untuk filter tunggal maupun multi-grup. |
| `src/components/app-header.tsx` | Menampilkan tombol ikon `Search` di sebelah kiri `actions` saat tertutup (lengkap dengan indikator aktif untuk query maupun filter grup), menukar isi header ke `HeaderSearchBar` saat terbuka, dan mereset status terbuka saat berpindah rute. |

### Kontrak Konfigurasi Halaman (`HeaderSearchConfig`)

```ts
export interface HeaderSearchFilterOption {
  value: string;
  label: string;
  count?: number;
}

export interface HeaderSearchFilterGroup {
  id: string;
  label: string;
  value: string;
  defaultValue?: string;
  onChange: (value: string) => void;
  options: readonly HeaderSearchFilterOption[];
}

export interface HeaderSearchConfig {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  openAriaLabel?: string;
  filterValue?: string;
  onFilterChange?: (value: string) => void;
  filterLabel?: string;
  filterOptions?: readonly HeaderSearchFilterOption[];
  filterGroups?: readonly HeaderSearchFilterGroup[];
}
```

---

## 3. Daftar Halaman yang Telah Distandarisasi

| Halaman | Rute | Tombol Aksi di Kanan Ikon Search | Opsi Filter Corong (`Funnel`) | Perilaku Body List |
| :--- | :--- | :--- | :--- | :--- |
| **Dokumen** | `/dokumen` | `Riwayat` | Kategori (`Semua`, `Dokumen HRGA`, `Dokumen Umum`) | Normal: pemisah section *Dokumen HRGA* & *Dokumen Umum*; Search Mode: satu list card terpadu tanpa pemisah section |
| **Riwayat Dokumen** | `/dokumen/riwayat` | `Unduh Cadangan` | Multi-grup: *Status Dokumen* & *Jenis Dokumen* | Tabel desktop / list card mobile terpadu tanpa bar filter di body |
| **Database Karyawan** | `/karyawan` | `Unduh Cadangan`, `Tambah Karyawan` | Departemen | Tabel desktop / list card mobile terpadu tanpa bar filter di body |
| **Aturan Umum** | `/aturan-umum` | `Buat Dokumen` | Kategori Aturan Umum | `SopList` terpadu tanpa bar filter di body |
| **Job Desk & Departemen** | `/jobdesk` | *(Ikon search di pojok paling kanan)* | Departemen *(pada tab Struktur Organisasi)* | Tab *Departemen & Posisi*: normal tampil daftar departemen, Search Mode menggabungkan hasil departemen & posisi dalam satu list card tanpa teks section pemisah. Tab *Struktur Organisasi*: pohon hirarki terfilter dari header |
| **Standar & Kartu Skor KPI** | `/jobdesk/:deptSlug/:roleSlug?tab=kpi` | `Cetak Standar KPI (PDF)`, `Isi Record KPI` | Multi-grup: *Kelompok KPI* & *Frekuensi Penilaian* | Normal: pemisah *Bagian A* & *Bagian B*; Search Mode: baris indikator terpadu tanpa pemisah section |
