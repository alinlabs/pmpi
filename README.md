# HR PMPI — Portal Dokumen Internal

Portal manajemen dokumen internal **PT Putra Mandiri Perkasa Indonesia (PMPI)** berbasis **React 19 + TypeScript + Vite + Tailwind CSS v4 + Express** dengan dukungan **PWA offline-first**, generator dokumen cetak **PDF/JPG A4**, serta sistem **E-Sign QR (QR ID & QR Verify)** yang siap dimigrasikan ke **Cloudflare D1 (SQL)**.

Dokumentasi ini dirancang agar **developer manusia** maupun **AI developer** dapat memahami arsitektur, invarian sistem, struktur file, API, routing, dan panduan upgrade dengan cepat dan akurat tanpa menebak-nebak.

---

## Daftar Isi

- [Ringkasan Fitur Utama](#ringkasan-fitur-utama)
- [Tech Stack](#tech-stack)
- [Mulai Cepat (Development & Build)](#mulai-cepat-development--build)
- [Variabel Lingkungan (.env)](#variabel-lingkungan-env)
- [Struktur Direktori](#struktur-direktori)
- [Arsitektur & Invarian Penting](#arsitektur--invarian-penting)
- [Peta Routing Aplikasi](#peta-routing-aplikasi)
  - [Rute Standalone (E-Sign)](#rute-standalone-e-sign)
  - [Rute Utama (Di dalam AppShell)](#rute-utama-di-dalam-appshell)
  - [Pemetaan Slug URL Dokumen (33 Kategori)](#pemetaan-slug-url-dokumen-33-kategori)
- [Backend API (Express `server.ts`)](#backend-api-express-serverts)
- [Skema E-Sign QR Verify & Migrasi ke Cloudflare D1](#skema-e-sign-qr-verify--migrasi-ke-cloudflare-d1)
- [Arsitektur Penyimpanan & Sinkronisasi Offline](#arsitektur-penyimpanan--sinkronisasi-offline)
- [Design System & Token CSS](#design-system--token-css)
- [Testing, Lint & Quality Gate](#testing-lint--quality-gate)
- [Deployment (Node.js & Vercel)](#deployment-nodejs--vercel)
- [Playbook Upgrade (Untuk Developer & AI)](#playbook-upgrade-untuk-developer--ai)
- [Dokumen Terkait di Repositori](#dokumen-terkait-di-repositori)

---

## Ringkasan Fitur Utama

| Modul | Deskripsi |
| --- | --- |
| **Dashboard (`/`)** | Ringkasan operasional, pintasan cepat dokumen, daftar kontrak aktif yang akan berakhir / terlewat (tautan langsung perpanjangan PKWT), dan dokumen terbaru. |
| **Dokumen HRGA (`/dokumen/hrga`)** | 20 jenis dokumen HRGA dalam 3 seksi terurut (*Kontrak & Perjanjian*, *Administrasi Surat*, *Formulir & Operasional*) termasuk fitur khusus **Rekap Presensi**. |
| **Dokumen Umum (`/dokumen/umum`)** | 13 jenis formulir & pengajuan karyawan (*Cuti & Izin*, *Kehadiran & Dispensasi*, *Pengajuan & Surat Karyawan*). |
| **Register Nomor Surat (`/dokumen/register-nomor`)** | Buku register penomoran surat otomatis, pengaturan format penomoran, serta ekspor/impor CSV dan PDF. |
| **Template Kop (`/dokumen/template-kop`)** | Pengaturan template kop surat dan gaya garis header PDF lintas dokumen. |
| **PDF & JPG Engine (`src/pdf-generator/`)** | Pratinjau A4 real-time, zoom, cetak, unduh PDF (`jspdf`, `jspdf-autotable`, `pdf-lib`, `pdfjs-dist`), dan ekspor JPG beresolusi tinggi dengan font **Cambria**. |
| **Tanda Tangan Digital & E-Sign QR** | Tombol **Unggah** (langsung pilih gambar ke modal canvas) dan **Buat** dengan 3 opsi: **Manual** (gambar di canvas), **QR ID** (ID + nama karyawan dengan logo tengah), dan **QR Verify** (tautan verifikasi berbasis token 12 karakter Base64URL). |
| **Halaman Verifikasi Standalone** | Halaman publik tanpa sidebar untuk memvalidasi keaslian tanda tangan via QR (`/verify?auth=[token]` atau `/sign?verify=[token]`) dan riwayat internal (`/history` atau `/sign?verify=history`). |
| **Database Karyawan (`/karyawan`)** | CRUD data karyawan, validasi skema Zod, impor/ekspor CSV, serta relasi dinamis dengan dokumen & E-Sign. |
| **Job Desk, KPI & Organistruktur** | Direktori departemen (`/jobdesk`), detail posisi, SOP departemen, pencatatan KPI (`/jobdesk/:deptSlug/:roleSlug/record-kpi`), serta struktur organisasi (`/organistruktur`). |
| **SOP & Peraturan Perusahaan** | Direktori aturan umum (`/aturan-umum`) dan halaman Peraturan Perusahaan (`/peraturan-perusahaan`). |
| **Drive / Arsip (`/arsip`)** | Integrasi arsip dokumen ke **Google Drive** melalui proxy server ke **Google Apps Script**. |
| **PWA & Web Push Notification** | Service worker (`vite-plugin-pwa` + `src/sw.ts`) untuk penggunaan offline dan scheduler notifikasi harian berbasis VAPID (`web-push`). |

---

## Tech Stack

| Layer | Teknologi & Versi (dari `package.json`) |
| --- | --- |
| **UI & Framework** | `react` `^19.0.1`, `react-dom` `^19.0.1`, `react-router` `^7.18.7` |
| **Build & Tooling** | `vite` `^8.3.0`, `@vitejs/plugin-react` `^6.1.1`, `typescript` `^7.0.2`, `tsx` `^4.21.0` |
| **Styling & Motion** | `tailwindcss` `^4.3.3`, `@tailwindcss/vite` `^4.3.3`, `lucide-react` `^0.546.0`, `motion` `^12.23.24` |
| **Typography** | `@fontsource-variable/plus-jakarta-sans` (UI), `Cambria` lokal (`/fonts/cambria-*.ttf`, dokumen cetak), `@expo-google-fonts/caladea` |
| **Validasi & Schema** | `zod` `^4.6.7` |
| **Dokumen & QR** | `jspdf` `^4.2.1`, `jspdf-autotable` `^5.0.9`, `pdf-lib` `^1.17.1`, `pdfjs-dist` `^6.5.438`, `docx` `^9.17.0`, `qrcode` `^1.5.4` |
| **Backend Server** | `express` `^4.21.2`, `dotenv` `^17.2.3`, `web-push` `^4.0.0`, `@google/genai` `^2.4.0` |
| **PWA** | `vite-plugin-pwa` `^2.0.0` |
| **Testing** | `vitest` `^5.1.2` + `node:test` (via `npx tsx --test`) |

---

## Mulai Cepat (Development & Build)

### Prasyarat
- **Node.js** versi LTS terbaru (disarankan Node 22+)
- **npm** (atau `bun`, karena `bun.lock` tersedia di root)

### Instalasi & Menjalankan Secara Lokal

```bash
# 1. Install dependencies
npm install

# 2. Salin contoh environment variables (opsional untuk fitur Google Drive Archive)
cp .env.example .env

# 3. Jalankan dev server (Express + Vite middleware di port 3000)
npm run dev
```

Aplikasi akan berjalan di `http://localhost:3000`.

### Daftar Script `package.json`

| Script | Perintah | Fungsi |
| --- | --- | --- |
| `npm run dev` | `tsx server.ts` | Menjalankan server Express + middleware Vite untuk development (port `3000`). |
| `npm run build` | `vite build` | Build produksi frontend ke folder `dist/`. |
| `npm start` | `node server.ts` | Menjalankan server produksi (`NODE_ENV=production`) yang melayani `dist/` + API `/api/*`. |
| `npm run preview` | `vite preview` | Preview hasil build statis Vite (tanpa route API Express). |
| `npm run lint` | `tsc --noEmit` | Pemeriksaan tipe TypeScript menyeluruh (`strict: true`). |
| `npm test` | `vitest run` | Menjalankan test suite Vitest. |
| `npm run test:watch` | `vitest` | Menjalankan Vitest dalam mode watch. |
| `npm run clean` | `rm -rf dist server.js` | Membersihkan artefak build. |

---

## Variabel Lingkungan (`.env`)

Didefinisikan di `.env.example` dan dibaca di sisi server (`server.ts`, `server/archive-proxy.ts`). **Jangan pernah menyimpan secret di kode client atau variabel `VITE_*`.**

| Variabel | Wajib | Keterangan |
| --- | --- | --- |
| `PORT` | Tidak (default `3000`) | Port listen Express server. |
| `NODE_ENV` | Tidak | Jika `production`, server menyajikan static bundle `dist/`. |
| `GEMINI_API_KEY` | Hanya jika fitur AI aktif | API key server-side (diinjeksi environment runtime). |
| `APP_URL` | Tidak | URL publik tempat aplikasi di-host (self-reference / callback). |
| `GOOGLE_APPS_SCRIPT_URL` | Untuk fitur Arsip Drive | URL Web App Google Apps Script (`https://script.google.com/macros/s/.../exec`). |
| `GOOGLE_DRIVE_FOLDER_ID` | Untuk fitur Arsip Drive | ID folder root Google Drive untuk arsip HR PMPI. |
| `GOOGLE_APPS_SCRIPT_TOKEN` | Opsional | Token otorisasi opsional yang dibaca `server/archive-proxy.ts`. |

> **Catatan Web Push VAPID**: `server/push-service.ts` membuat/mengelola kunci VAPID otomatis secara internal (`generateVAPIDKeys()`) dengan subject default `mailto:hrga@mypmpi.local`.

---

## Struktur Direktori

```text
.
├── api/
│   └── archive/                # Serverless handler (Vercel) untuk gas-proxy & status
├── docs/
│   └── searchbar-standardization.md
├── public/                     # Aset statis: font Cambria, logo, ikon PWA, referensi dokumen
├── scripts/
│   └── build-pmpi-org-data.ts  # Generator data struktur organisasi PMPI
├── server/
│   ├── archive-proxy.ts        # Proxy Google Apps Script untuk arsip Google Drive
│   ├── esign-store.ts          # Penyimpanan JSON sementara untuk E-Sign QR Verify (siap ganti D1)
│   └── push-service.ts         # Scheduler & endpoint Web Push (VAPID)
├── server.ts                   # Entry point Express (API /api/* + Vite dev middleware / static dist)
├── src/
│   ├── app/
│   │   ├── route-config.tsx    # Definisi seluruh rute React Router (AppShell & Standalone)
│   │   ├── app-error-boundary.tsx
│   │   └── chunk-recovery*.ts
│   ├── components/             # Komponen UI reusable (AppShell, AppHeader, Button, FormField, Dialog)
│   ├── data/
│   │   ├── json/               # Data master statis & seed JSON (submission-types, esign-verify-seed, dll.)
│   │   ├── repositories/       # Abstraksi repository: IndexedDB (utama) + localStorage (fallback) + JSON
│   │   ├── schemas/            # 17 file skema validasi Zod untuk seluruh entitas domain
│   │   ├── services/
│   │   │   └── repository-factory.ts
│   │   ├── sync/               # Outbox & coordinator sinkronisasi offline
│   │   └── tests/              # Unit test data master
│   ├── features/               # Business logic & pure helpers terpisah per domain (15 modul)
│   │   ├── archive/
│   │   ├── attendance/
│   │   ├── dashboard/
│   │   ├── database/
│   │   ├── documents/          # katalog HRGA/Umum, slug URL, penomoran surat, validasi form
│   │   ├── employees/
│   │   ├── esign/              # token Base64URL, QR generator berlogo, lookup karyawan, service cache
│   │   ├── job-desk/
│   │   ├── kpi/
│   │   ├── leave-requests/
│   │   ├── notifications/
│   │   ├── organization/
│   │   ├── pwa/
│   │   ├── settings/
│   │   └── sop/
│   ├── lib/                    # Utilitas umum (date-only, formatters, indexed-db)
│   ├── pages/                  # Halaman route (arsip, dokumen, esign, home, jobdesk, karyawan, dll.)
│   ├── pdf-generator/          # Builder PDF per kategori dokumen, pratinjau A4, cetak, ekspor JPG
│   ├── index.css               # Tailwind v4 (@import "tailwindcss"), font Cambria, token warna, keyframes shimmer
│   ├── main.tsx                # Entry point React
│   └── sw.ts                   # Service worker PWA
├── index.html                  # HTML entry + boot splash screen & metadata OG
├── metadata.json               # Nama & permissions aplikasi
├── README_IMAGE_AUTO_SIGN.md   # Dokumentasi fitur auto-sign gambar
├── tsconfig.json               # TypeScript strict config (ES2022, noEmit, path alias @/*)
├── vercel.json                 # Rewrite SPA & header cache PWA untuk Vercel
└── vite.config.ts              # Konfigurasi Vite + Tailwind + PWA
```

---

## Arsitektur & Invarian Penting

Bagian ini **wajib dibaca sebelum mengubah kode**, terutama oleh AI developer:

1. **Pisahkan `category` Internal vs. Slug URL**
   - Nilai `category` internal di `src/data/schemas/submission-type-schema.ts`, `src/data/json/submission-types.json`, repository, dan `src/pdf-generator/` **tidak boleh diubah** (contoh: `surat-offering`, `surat-pkwt`, `surat-phk`, `risalah-bipartite`).
   - Semua URL publik/form/detail/ubah dokumen dipetakan melalui satu sumber kebenaran: **`src/features/documents/document-route-slugs.ts`** (`DOCUMENT_CATEGORY_SLUGS`, `getDocumentSlug`, `resolveCategoryFromRouteParam`, `buildDocumentFormPath`, `buildDocumentDetailPath`, `buildDocumentEditPath`).
   - Selalu gunakan helper tersebut saat membuat `<Link to={...}>` atau `navigate(...)`, jangan hardcode `/dokumen/${cat}/baru`.

2. **Urutan Rute Statis vs. Dinamis di `src/app/route-config.tsx`**
   - Rute statis (`dokumen/hrga`, `dokumen/umum`, `dokumen/draft`, `dokumen/riwayat`, `dokumen/register-nomor`, `dokumen/template-kop`) **wajib selalu berada di atas** rute dinamis `dokumen/:category`.
   - Rute terlarang tersebut juga didaftarkan di `RESERVED_DOCUMENT_ROUTE_SEGMENTS` pada `document-route-slugs.ts`.
   - Rute lama `/dokumen/:category/baru` tetap dipertahankan lewat `LegacyDocumentBaruRedirect` yang mengarahkan ke `/dokumen/<slug>` dengan tetap membawa query string & router state.

3. **Label & Urutan Kartu Dokumen HRGA**
   - Diperintah oleh **dua file** yang harus selalu konsisten:
     - `src/data/json/submission-types.json` (data master, `label`, `shortLabel`)
     - `src/features/documents/hrga-catalog.ts` (`HRGA_SECTION_DEFINITIONS` untuk urutan & seksi kartu, serta override label kartu `surat-pkwt` → **`Perjanjian Kerja`**)
   - Saat ini pada seksi *Kontrak & Perjanjian*: **`Offering Letter`** berada di kiri (sebelum) **`Perjanjian Kerja`**, dan `surat-phk` bernama **`PB PHK`**.

4. **Judul Header Halaman Formulir**
   - Pada `src/pages/dokumen/form-page.tsx`, saat membuat dokumen baru (`!isEdit`), judul header langsung menampilkan nama dokumen **tanpa awalan `"Buat "`** (contoh: `Offering Letter`, `Perjanjian Kerja`, `PB PHK`, `Risalah Bipartit`).
   - Saat mengedit draf (`isEdit`), judul menggunakan `Ubah Draf <Nama Dokumen>`.

5. **Arsitektur Halaman E-Sign Verify & History**
   - Rute `/sign`, `/verify`, dan `/history` berada **di luar `<AppShell />`** (tanpa sidebar portal).
   - Pada halaman detail **Verifikasi Tanda Tangan** (`src/pages/esign/verify-page.tsx`):
     - Header dan body full-width responsif dengan padding samping lega (`px-5 sm:px-10 lg:px-16 xl:px-24`).
     - **Tidak boleh ada tombol kembali, tautan ke `/history`, atau logo clickable** pada mode verifikasi agar pihak eksternal tidak dapat menavigasi ke halaman riwayat atau portal internal.
     - Tata letak detail tanpa bungkus card (cardless), tanpa ikon di label field, tanpa tombol unduh, tanpa kode token, dan tanpa footnote di bawah.
     - Banner status hijau gradasi dengan animasi shimmer periodik (`esign-status-shimmer` di `src/index.css`), merah untuk kedaluwarsa, amber untuk belum berlaku.
     - Field `Keterangan` melebar penuh sejajar banner status.
     - QR code (`quietZoneModules: 0`) di sisi kanan sejajar vertikal dari tepi atas label `Nama Karyawan` hingga garis bawah `Masa Berlaku` (persegi 1:1).
     - Seluruh nilai `<dd>` dari `ID Karyawan` sampai `Keterangan` memiliki ukuran dan ketebalan teks yang seragam (`text-base font-medium`).

6. **Skema E-Sign 7 Kolom (Tanpa Duplikasi Data Karyawan)**
   - File `src/data/json/esign-verify-seed.json` hanya menyimpan **7 kolom**: `id`, `employee_id`, `document_type`, `created_at`, `expires_at`, `description`, `token`.
   - Nama, posisi, dan departemen karyawan di-resolve secara dinamis berdasarkan `employee_id`.

7. **Keamanan & Akses Secret**
   - Tidak ada kredensial/API key privat di frontend. Semua pemanggilan Google Apps Script wajib melewati `/api/archive/gas-proxy`.
   - Input server selalu divalidasi dengan **Zod** (`server/esign-store.ts`, `server/push-service.ts`).

---

## Peta Routing Aplikasi

### Rute Standalone (E-Sign)

Dirender di luar `<AppShell />`:

| Rute | Komponen | Fungsi |
| --- | --- | --- |
| `/verify?auth=[token]` | `EsignVerifyPage` | Verifikasi tanda tangan (format custom domain `https://esign.<domain>/verify?auth=[token]`). |
| `/history` | `EsignHistoryPage` | Riwayat QR Verify (format custom domain `https://esign.<domain>/history`). |
| `/sign?verify=[token]` | `EsignSignRoutePage` | Rute gabungan untuk domain Vercel/non-custom: membuka `EsignVerifyPage`. |
| `/sign?verify=history` | `EsignSignRoutePage` | Rute gabungan untuk domain Vercel/non-custom: membuka `EsignHistoryPage`. |

### Rute Utama (Di dalam `AppShell`)

| Rute | Halaman / Keterangan |
| --- | --- |
| `/` (dan `/dashboard` → `/`) | Dashboard utama |
| `/dokumen` → `/dokumen/hrga` | Redirect ke Dokumen HRGA |
| `/dokumen/hrga` | Katalog Dokumen HRGA (3 seksi) |
| `/dokumen/hrga/riwayat` (`?tab=draft`) | Riwayat & draf Dokumen HRGA |
| `/dokumen/hrga/rekap-presensi` | Rekap Presensi harian (juga alias dari `/presensi`) |
| `/dokumen/umum` | Katalog Dokumen Umum (3 seksi) |
| `/dokumen/umum/riwayat` (`?tab=draft`) | Riwayat & draf Dokumen Umum |
| `/dokumen/register-nomor` | Register Nomor Surat |
| `/dokumen/register-nomor/pengaturan` | Pengaturan format penomoran surat |
| `/dokumen/template-kop` | Pengaturan Template Kop surat |
| `/dokumen/:category` | Formulir pembuatan dokumen (slug URL bersih) |
| `/dokumen/:category/baru` | Redirect kompatibilitas lama → `/dokumen/<slug>` |
| `/dokumen/:category/:id` | Pratinjau PDF/A4 detail dokumen |
| `/dokumen/:category/:id/ubah` | Ubah draf dokumen |
| `/jobdesk` | Direktori Job Deskripsi |
| `/jobdesk/:deptSlug` | Detail departemen |
| `/jobdesk/:deptSlug/:roleSlug` | Workspace posisi & KPI |
| `/jobdesk/:deptSlug/:roleSlug/record-kpi` | Pencatatan KPI posisi |
| `/jobdesk/:deptSlug/sop/:slug` | Detail SOP departemen |
| `/organistruktur` | Struktur organisasi PMPI |
| `/karyawan`, `/karyawan/baru`, `/karyawan/:id/ubah` | Database Karyawan & form |
| `/aturan-umum`, `/aturan-umum/:slug` | Direktori & detail SOP/Aturan Umum |
| `/peraturan-perusahaan` | Dokumen Peraturan Perusahaan |
| `/arsip`, `/arsip/:itemId` | Drive Arsip Google Apps Script & viewer |
| `/pengaturan` | Pengaturan aplikasi & notifikasi |
| `/sop/*`, `/pengajuan/*`, `/kpi/*` | Redirect kompatibilitas rute lama |

### Pemetaan Slug URL Dokumen (33 Kategori)

Sumber kebenaran: `src/features/documents/document-route-slugs.ts`.

**Dokumen HRGA (20)**

| `category` internal | Slug URL (`/dokumen/<slug>`) | Catatan Label Kartu |
| --- | --- | --- |
| `surat-offering` | `offering-letter` | **Offering Letter** (posisi kiri `Perjanjian Kerja`) |
| `surat-pkwt` | `perjanjian-kerja` | **Perjanjian Kerja** |
| `pakta-integritas` | `pakta-integritas` | Pakta Integritas |
| `perjanjian-kerahasiaan` | `perjanjian-kerahasiaan` | Perjanjian Kerahasiaan |
| `pb-kompensasi` | `pb-kompensasi` | PB Kompensasi |
| `surat-phk` | `pb-phk` | **PB PHK** |
| `pb-pengakhiran` | `pb-pengakhiran` | PB Pengakhiran |
| `risalah-bipartite` | `risalah-bipartit` | Risalah Bipartit |
| `sk-kerja` | `sk-kerja` | SK Kerja |
| `surat-referensi` | `surat-referensi` | Surat Referensi |
| `surat-teguran` | `surat-teguran` | Surat Teguran |
| `surat-peringatan-hrga` | `surat-peringatan-hrga` | Surat Peringatan |
| `surat-umum` | `surat-umum` | Surat Umum |
| `internal-memo` | `internal-memo` | Surat Internal Memo |
| `surat-pemberitahuan` | `surat-pemberitahuan` | Surat Pemberitahuan |
| `form-checklist` | `form-checklist` | Form Checklist |
| `checklist-interview` | `checklist-interview` | Form Checklist Hasil Interview |
| `checklist-daily` | `checklist-daily` | Checklist Daily |
| `notulensi` | `notulensi` | Notulensi & Berita Acara |
| `daily-report` | `daily-report` | Daily Report |

**Dokumen Umum (13)**

`permohonan-cuti`, `izin-masuk-terlambat`, `izin-keluar`, `izin-sakit`, `izin-tidak-masuk-kerja`, `pengajuan-tali-asih`, `lupa-absen`, `dispensasi-karyawan`, `surat-perintah`, `permohonan-tenaga-kerja`, `mutasi-demosi`, `surat-peringatan`, `surat-pengunduran-diri` (seluruhnya menggunakan slug yang sama dengan `category`).

---

## Backend API (Express `server.ts`)

| Method | Endpoint | Fungsi |
| --- | --- | --- |
| `GET` | `/api/archive/status` | Status konfigurasi Google Apps Script & Google Drive folder. |
| `POST` | `/api/archive/gas-proxy` | Proxy payload ke Web App Google Apps Script (limit `16mb`). |
| `GET` | `/api/push/status` | Status konfigurasi VAPID & jumlah perangkat terdaftar. |
| `GET` | `/api/push/vapid-public-key` | Mengambil public key VAPID untuk langganan Web Push. |
| `POST` | `/api/push/subscribe` | Mendaftarkan subscription push dan jadwal harian. |
| `POST` | `/api/push/sync` | Sinkronisasi jadwal notifikasi perangkat. |
| `POST` | `/api/push/unsubscribe` | Menghapus langganan push. |
| `POST` | `/api/push/test` | Mengirim notifikasi uji coba ke endpoint tertentu. |
| `GET` | `/api/esign/history` | Mengambil seluruh daftar rekaman QR Verify (urut terbaru). |
| `GET` | `/api/esign/verify?auth=[token]` | Memvalidasi token 12 karakter Base64URL (`400` jika format salah, `404` jika tidak ada). |
| `POST` | `/api/esign/verify` | Membuat rekaman QR Verify baru (`201`, auto-generate token unik 12 karakter jika kosong, `409` jika duplikat). |
| `DELETE` | `/api/esign/:id` | Menghapus rekaman QR Verify berdasarkan `id`. |

---

## Skema E-Sign QR Verify & Migrasi ke Cloudflare D1

Saat ini data QR Verify disimpan di `src/data/json/esign-verify-seed.json` melalui `server/esign-store.ts` (atomic write menggunakan file temporer + `renameSync`). Strukturnya sudah disiapkan identik dengan tabel SQL **Cloudflare D1**:

| Kolom | Tipe | Validasi (`esignVerifyRecordSchema`) | Keterangan |
| --- | --- | --- | --- |
| `id` | `TEXT PRIMARY KEY` | Non-empty, max 80 | ID unik rekaman (`esg-...`). |
| `employee_id` | `TEXT NOT NULL` | Non-empty, max 80 | ID/NIK karyawan (join/lookup ke tabel karyawan). |
| `document_type` | `TEXT NOT NULL` | Non-empty, max 160 | Jenis dokumen yang ditandatangani (mis. `Perjanjian Kerja Waktu Tertentu (PKWT)`). |
| `created_at` | `TEXT NOT NULL` | `YYYY-MM-DD` | Tanggal dibuat / mulai kontrak. |
| `expires_at` | `TEXT NOT NULL` | `YYYY-MM-DD` | Masa berlaku / akhir kontrak (`2099-12-31` untuk PKWTT / tidak terbatas). |
| `description` | `TEXT NOT NULL` | Non-empty, max 600 | Keterangan peruntukan & nomor dokumen. |
| `token` | `TEXT NOT NULL UNIQUE` | `/^[A-Za-z0-9_-]{12}$/` | Token 12 karakter Base64URL (9 random bytes = 72 bit entropi). |

### Contoh DDL Cloudflare D1 (Siap Pakai)

```sql
CREATE TABLE IF NOT EXISTS esign_verifications (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  document_type TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  description TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE
);

CREATE INDEX IF NOT EXISTS idx_esign_verifications_employee_id
  ON esign_verifications (employee_id);
CREATE INDEX IF NOT EXISTS idx_esign_verifications_created_at
  ON esign_verifications (created_at DESC);
```

---

## Arsitektur Penyimpanan & Sinkronisasi Offline

Diatur terpusat di `src/data/services/repository-factory.ts`:

- **Primary**: `IndexedDB` per-rekaman (`IndexedDbEmployeeRepository`, `IndexedDbSubmissionRepository`, `IndexedDbLetterNumberRegisterRepository`, `IndexedDbLeaveRequestRepository`, `IndexedDbKpiRecordRepository`, `IndexedDbKpiGeneralRepository`).
- **Fallback**: `localStorage` jika `IndexedDB` tidak tersedia.
- **Data Master Read-Only**: File JSON statis di `src/data/json/` (`app-settings.json`, `departments.json`, `sop-documents.json`, `job-roles.json`, `kpi-definitions.json`).
- **Offline Sync Outbox**: Setiap mutasi lokal otomatis dibungkus `wrapRepositoriesWithOfflineSync(..., offlineSyncCoordinator)` di `src/data/sync/`.
- **E-Sign Client Cache**: `src/features/esign/esign-service.ts` menggunakan key cache browser `hr-pmpi-esign-verify-cache-v2` sebagai fallback jika endpoint server sedang tidak terjangkau.

---

## Design System & Token CSS

Seluruh token didefinisikan di `src/index.css` (`@import "tailwindcss";`):

- **Font UI**: `Plus Jakarta Sans Variable` (`--font-sans`)
- **Font Dokumen PDF/Cetak**: `Cambria` lokal (`--font-document`)
- **Palet Warna Utama**:
  - Background halaman: `--color-page: #f7f9fc`
  - Surface card: `--color-surface: #ffffff`, subtle: `#f4f7fb`
  - Border: `#e5eaf1` (base), `#d5deea` (strong)
  - Teks: `#172033` (utama), `#596579` (sekunder), `#647084` (muted)
  - Brand: `#2563eb` (hover `#1d4ed8`, soft `#eff6ff`)
  - Status: success `#18794e`, warning `#a15c07`, danger `#b42318`
- **Layout Chrome**:
  - Sidebar desktop: `--sidebar-width: 248px`
  - Header desktop: `--header-height: 68px`, mobile: `--mobile-header-height: 60px`
  - Bottom nav mobile: `--mobile-nav-height: 60px`
- **Animasi**: Keyframe `esign-status-shimmer` untuk kilauan berkala kartu status verifikasi (menghormati `prefers-reduced-motion`).

---

## Testing, Lint & Quality Gate

```bash
# 1. Type-check TypeScript (wajib nol error)
npm run lint

# 2. Build produksi Vite
npm run build

# 3. Jalankan test Vitest (atau file spesifik)
npm test
npx vitest run src/components/app-header.test.ts

# 4. Jalankan unit test berbasis node:test via tsx
npx tsx --test \
  src/features/documents/document-route-slugs.test.ts \
  src/features/documents/hrga-catalog.test.ts \
  src/features/esign/esign-verify-helpers.test.ts
```

> **Catatan**: Beberapa test lama di `src/data/tests/submission-types.test.ts` masih menggunakan assertion jumlah lama (`30` alih-alih `33`) setelah penambahan kategori `pb-pengakhiran`, `risalah-bipartite`, dan `surat-pengunduran-diri`. Gunakan perintah file spesifik di atas untuk memverifikasi modul yang sedang diubah.

---

## Deployment (Node.js & Vercel)

- **Node.js / Cloud Run (Full-Stack)**:
  1. `npm run build`
  2. `NODE_ENV=production npm start` (`node server.ts` menyajikan `dist/` sekaligus `/api/*`).
- **Vercel**:
  - `vercel.json` sudah mengatur rewrite SPA agar `/api/*` dan aset statis tidak tertimpa `index.html`, serta header `Cache-Control: no-cache` untuk Service Worker (`sw.js`, `registerSW.js`, `workbox-*.js`) dan `immutable` untuk `/assets/*`.
  - Serverless function `api/archive/` menangani `/api/archive/gas-proxy` dan `/api/archive/status`.
  - **Penting**: Jika di-deploy ke Vercel tanpa server persistent `server.ts`, endpoint `/api/esign/*` dan penyimpanan JSON lokal perlu dipindahkan ke **Cloudflare Workers / D1** atau Vercel serverless + database eksternal agar data QR Verify bersifat persisten lintas request.

---

## Playbook Upgrade (Untuk Developer & AI)

### 1. Menambah Jenis Dokumen Baru
1. Tambahkan kode `category` baru di `src/data/schemas/submission-type-schema.ts`.
2. Tambahkan detail skema Zod di `src/data/schemas/document-detail-schemas.ts` & union di `submission-request-schema.ts`.
3. Tambahkan entri master di `src/data/json/submission-types.json` (prefix `PMPI-*` unik!).
4. Daftarkan slug URL di `src/features/documents/document-route-slugs.ts`.
5. Daftarkan ke grup `hrga`/`umum` di `src/features/documents/document-group-routing.ts`.
6. Tambahkan ke seksi katalog (`src/features/documents/hrga-catalog.ts` atau `umum-catalog.ts`) dan deskripsi singkat di `src/features/documents/document-catalog-descriptions.ts`.
7. Tambahkan builder PDF di `src/pdf-generator/hrga-pdf-builders.ts` (atau `umum-pdf-builders.ts`), hubungkan di `document-pdf-builder.ts` dan `pdf-filename.ts`.
8. Tambahkan unit test di `src/features/documents/document-route-slugs.test.ts` dan test PDF.

### 2. Mengubah Nama Kartu atau Slug URL Dokumen
1. Ubah `label` / `shortLabel` di `src/data/json/submission-types.json` (dan cek override label di `src/features/documents/hrga-catalog.ts`).
2. Jika mengubah urutan kartu HRGA, perbarui array `itemIds` di `src/features/documents/hrga-catalog.ts`.
3. Jika mengubah URL, ubah **hanya nilai slug** di `DOCUMENT_CATEGORY_SLUGS` pada `src/features/documents/document-route-slugs.ts` (biarkan key `category` internal tetap sama!).
4. Verifikasi redirect kompatibilitas `/dokumen/<category-lama>` dan `/dokumen/<category-lama>/baru` tetap berfungsi.

### 3. Migrasi E-Sign Store dari JSON ke Cloudflare D1
1. Jalankan DDL tabel `esign_verifications` di atas pada database Cloudflare D1.
2. Buat implementasi adapter D1 dengan kontrak method yang sama seperti `EsignJsonStore` di `server/esign-store.ts`:
   - `listHistory(): Promise<EsignVerifyRecord[]>`
   - `findByToken(token: string): Promise<EsignVerifyRecord | null>`
   - `createRecord(input: CreateEsignVerifyInput): Promise<EsignVerifyRecord>`
   - `deleteById(id: string): Promise<boolean>`
3. Ganti pemanggilan `defaultEsignJsonStore` pada `server.ts` (atau pindahkan endpoint `/api/esign/*` ke Cloudflare Worker / Pages Function) dengan tetap memakai validasi Zod dari `src/features/esign/esign-verify-helpers.ts`.
4. Migrasikan 3 data awal dari `src/data/json/esign-verify-seed.json` jika diperlukan.

### 4. Konvensi Sebelum Menyelesaikan Perubahan
- Jalankan `npm run lint` (`tsc --noEmit`) dan `npm run build` bersama-sama.
- Jalankan unit test terkait (`npx tsx --test ...` atau `npx vitest run ...`).
- Lakukan pengecekan visual pada browser desktop & mobile untuk halaman yang diubah.
- Jika menyentuh routing atau halaman E-Sign, verifikasi tidak ada tombol kembali / tautan `Riwayat` yang bocor di `/verify?auth=[token]`.

---

## Dokumen Terkait di Repositori

- `docs/searchbar-standardization.md` — Standar komponen & UX bilah pencarian di header.
- `README_IMAGE_AUTO_SIGN.md` — Panduan ekstraksi otomatis & integrasi gambar tanda tangan.
- `.env.example` — Template variabel lingkungan server.
