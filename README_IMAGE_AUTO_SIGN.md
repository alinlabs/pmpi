# README_IMAGE_AUTO_SIGN.md

Dokumentasi referensi teknis untuk memahami dan mereplikasi fitur **Scan Pemisah Hitam-Putih**, **Transparansi Latar (khusus Tanda Tangan / TTD)**, dan **Hapus / Pulihkan Bagian Manual dengan Kursor** yang digunakan pada Editor Gambar di proyek ini.

> **Tujuan dokumen ini:** Memberikan panduan konseptual, rumus matematis, alur data, dan contoh kode siap-pakai yang akurat agar AI (seperti Gemini) atau developer lain dapat membangun ulang sistem **Auto Signature Extractor** (zero-config, otomatis tanpa konfigurasi manual) dengan kualitas setara atau lebih baik.
>
> **Catatan penting:** Dokumen ini **memisahkan dengan jelas** antara:
> 1. **Implementasi Aktual di Web Ini** (lengkap dengan nama file, konstanta, nilai default, dan perilaku asli).
> 2. **Rekomendasi Adaptasi Otomatis (Zero-Config) Khusus TTD** (optimasi dari engine aktual agar pengguna cukup unggah foto JPG TTD lalu langsung jadi PNG/WebP transparan hitam-putih tanpa menggeser slider apa pun).

---

## 0. Gambaran Umum & Source Code Aktual

Seluruh pemrosesan gambar di web ini bersifat **100% client-side & non-AI** (tidak memanggil API eksternal, tidak menggunakan model ML/segmentasi berat, dan tidak mengunggah gambar ke server).

### Teknologi & API Inti
- **HTML5 Canvas 2D API**: `CanvasRenderingContext2D`, `getImageData()`, `putImageData()`, `globalCompositeOperation` (`source-over`, `destination-out`, `source-in`), `shadowBlur`, `toDataURL()`, dan `toBlob()`.
- **Typed Arrays**: `Float32Array` (luminansi & buffer blur), `Uint8Array` (status `visited` flood fill), `Int32Array` (antrian BFS tanpa overhead garbage collection), `Uint8ClampedArray` (data piksel RGBA).
- **Zero-Dependency Pixel Engine**: Seluruh algoritma scan, transparansi, dan hapus manual ditulis murni dengan TypeScript.

### Peta File Sumber di Web Ini
| File | Peran Utama |
| :--- | :--- |
| `src/pages/image-editor/utils.ts` | Mesin pemrosesan piksel: `getPerceptualColorDistance`, `hexToRgb`, `applyTransparencyToCanvas`, `applyTextSharpenToCanvas`, `applyScanContrastToCanvas`, `applyManualEraseToCanvas`, `applyOrientationTransformToCanvas`, `computeTransformedGeometry`, `generateTransparentPreview`, `applyCropToCanvas`. |
| `src/pages/image-editor/useImageEditor.ts` | Orkestrasi state, nilai default `options`, pipeline ekspor akhir (`convertSingleImage`), dan manajemen format target / non-transparan. |
| `src/pages/image-editor/types.ts` | Kontrak tipe data: `ImageFileItem`, `ConversionOptions`, `ManualEraseStroke`, `SupportedFormat`, `TransformAction`. |
| `src/pages/image-editor/modal/Container.tsx` | Penghubung state editor penuh dan pembangkit pratinjau transparan via `generateTransparentPreview`. |
| `src/pages/image-editor/modal/section-crop.tsx` | Canvas interaktif untuk mode `Geser`, `Potong`, dan `Hapus Manual` (brush erase/restore 60fps, zoom 25%–400%, pan, pointer capture, overlay kursor). |
| `src/pages/image-editor/modal/section-scan-contrast.tsx` | Antarmuka pengaturan Efek Scan (Threshold, Kontras, Mode Hitam-Putih). |
| `src/pages/image-editor/modal/section-background.tsx` | Antarmuka pengaturan Hapus Background (Toleransi, Kehalusan Tepi, Mode Otomatis vs Warna Kustom). |

### Urutan Pipeline Pemrosesan

#### A. Pada Ekspor Akhir (`convertSingleImage` di `useImageEditor.ts`)
1. `applyOrientationTransformToCanvas` (rotasi 0/90/180/270° & flip H/V)
2. `applyPhotoSharpenToCanvas` (opsional, penajam foto)
3. `applyBokehToCanvas` (opsional, kedalaman fokus)
4. `applyTextSharpenToCanvas` (opsional, penghilang bayangan/blur teks)
5. `applyScanContrastToCanvas` (**pemisah gelap-terang / hitam-putih scan**)
6. `applyTransparencyToCanvas` (**hapus latar menjadi transparan alpha=0**)
7. `applyColorReplacementsToCanvas` (opsional, ganti warna logo)
8. `applyManualEraseToCanvas` (**hapus/pulihkan manual berbasis polyline ternormalisasi**)
9. `applyCropToCanvas` (potong sesuai persentase crop)
10. Resize (`targetW × targetH`)
11. Encode ke format target (`png`, `webp`, `pdf`, dll.)

#### B. Pada Pratinjau Modal (`generateTransparentPreview` di `utils.ts`)
Catatan perbedaan penting untuk referensi AI: di `generateTransparentPreview`, langkah `applyCropToCanvas` dijalankan **di awal** (setelah orientasi), lalu gambar diskalakan jika melebihi `maxDimension`, kemudian baru menjalankan `photoSharpen -> bokeh -> sharpenText -> scanContrast -> removeBackground -> colorReplacements -> manualStrokes`. Sementara di `section-crop.tsx` (pratinjau interaktif live canvas), seluruh efek dan `manualStrokes` dijalankan di gambar **penuh** (`MAX_PREVIEW_DIM = 1400`) sebelum jendela crop digambar ke `displayCanvas`. Untuk arsitektur baru, sangat disarankan **konsisten satu arah**: jalankan semua efek & hapus manual pada koordinat penuh `[0, 1]`, lalu crop di akhir saat ekspor.

---

## 1. Mekanisme & Teknis Scan Pemisah Hitam-Putih (Foto TTD di Kertas JPG)

### Permasalahan Nyata Foto TTD di Kertas
Foto TTD yang diambil lewat kamera HP (umumnya berformat `.jpg`/`.jpeg`) hampir tidak pernah memiliki latar putih `#FFFFFF` murni. Masalah umumnya adalah:
- **Pencahayaan tidak merata** (sisi kiri terang, sisi kanan berbayang tangan/HP).
- **Warna kertas abu-abu, kekuningan, atau krem** sehingga threshold global biasa justru membuat area berbayang ikut menjadi hitam.
- **Noise kompresi JPG** di sekitar tepi tinta.
- **Goresan tinta tipis/pudar** yang mudah hilang jika pemotongan threshold terlalu agresif.

### Source & Implementasi Aktual: `applyScanContrastToCanvas`
Didefinisikan di `src/pages/image-editor/utils.ts`. Fungsi ini menerima canvas RGBA dan parameter:
- `contrast`: `10–100` (default global di web: `75`, preset PDF Scan: `80`)
- `threshold`: `15–90` (default global di web: `58`, preset PDF Scan: `62`)
- `bwMode`: `boolean` (`false` = pertahankan warna tinta biru/merah/hitam, `true` = scan hitam-putih murni)

Opsional sebelumnya, `applyTextSharpenToCanvas` (`sharpenTextIntensity` default `75`) juga melakukan penghilangan bayangan + *multi-scale unsharp mask* dengan *noise coring* untuk foto teks/TTD yang agak blur.

#### Langkah Teknis Bertahap (Persis Sesuai Kode Web)

**Tahap 1 — Hitung Luminansi Per Piksel**
Untuk setiap piksel `(r, g, b)`:
```ts
luma[i] = 0.299 * r + 0.587 * g + 0.114 * b;
```
Luminansi memakai bobot perseptual Rec. 601 (hijau paling dominan sesuai sensitivitas mata manusia).

**Tahap 2 — Estimasi Peta Cahaya Kertas (*Adaptive White-Envelope Normalization*)**
Tujuan tahap ini adalah **menghilangkan bayangan dan warna kertas abu-abu tanpa menghapus goresan TTD**:
1. **Downsample ke grid kasar** dengan sisi terpanjang `maxGridSide = 96` piksel:
   - `gridScale = max(width, height) > 96 ? 96 / max(width, height) : 1`
   - `gridW = max(6, round(width * gridScale))`, `gridH = max(6, round(height * gridScale))`
   - Di setiap sel grid, ambil **nilai luminansi maksimum lokal** (`localMax`) menggunakan sampling `stepY = max(1, floor((yEnd - yStart) / 4))` dan `stepX = max(1, floor((xEnd - xStart) / 4))`, hanya untuk piksel `alpha >= 16`. Jika sel kosong, isi fallback `250`.
   - *Alasan mengambil nilai maksimum:* piksel terterang dalam satu kotak kecil adalah warna kertas (bukan tinta gelap).
2. **Dilasi morfologis terpisah (horizontal lalu vertikal)**:
   - Radius: `dilateR = max(2, round(min(gridW, gridH) * 0.05))`.
   - Mengambil maksimum dari tetangga `[-dilateR, +dilateR]` horizontal, lalu vertikal.
   - *Alasan:* "menjembatani" / menghapus celah gelap dari goresan TTD yang agak tebal agar peta latar `bgMap` benar-benar hanya merepresentasikan kecerahan kertas.
3. **Penghalusan 2-pass Separable Box Blur**:
   - `smoothR = 2`, dijalankan 2 kali (horizontal + vertikal).
   - *Alasan:* menghilangkan transisi kotak-kotak pada peta bayangan agar tidak muncul halo/cincin di sekitar bayangan tangan.
4. **Upsampling Bilinear & Normalisasi Gain per Piksel**:
   - Untuk setiap piksel `(x, y)` resolusi asli, interpolasi bilinear `localBg` dari 4 sel grid terdekat.
   - Target kertas putih: `targetWhite = 250`.
   - Kekuatan perataan: `flattenStrength = 0.65 + 0.35 * (contrast / 100)`.
   - Jika `40 < localBg < 250`:
     ```ts
     const rawGain = Math.min(3.6, 250 / localBg);
     const gain = 1 + (rawGain - 1) * flattenStrength;
     r = Math.min(255, r * gain);
     g = Math.min(255, g * gain);
     b = Math.min(255, b * gain);
     ```
   - *Hasil tahap 2:* Kertas abu-abu/kuning/berbayang kini berubah rata mendekati putih (`~245–255`), sementara tinta gelap tetap gelap karena dikalikan rasio yang masih jauh di bawah nilai kertas!

**Tahap 3 — Pemisahan Gelap-Terang (*Smoothstep S-Curve*)**
Hitung luminansi ternormalisasi:
```ts
const normL = (0.299 * r + 0.587 * g + 0.114 * b) / 255; // 0..1
```
Parameter kurva pada implementasi web:
```ts
const c = contrast / 100; // 0.1..1.0
const cutoff = 1 - (threshold / 100) * 0.65; // 15..90 -> ~0.902..0.415
const softWidth = 0.44 * Math.pow(1 - c, 1.35) + 0.035;
const blackPoint = Math.max(0.01, cutoff - softWidth * 0.85);
const whitePoint = Math.min(0.995, cutoff + softWidth * 0.45);
const invSpan = 1 / Math.max(0.01, whitePoint - blackPoint);
```
Pemetaan *smoothstep*:
```ts
let mappedL: number;
if (normL >= whitePoint) {
  mappedL = 1;
} else if (normL <= blackPoint) {
  mappedL = normL * Math.max(0, 0.18 * (1 - c));
} else {
  const t = (normL - blackPoint) * invSpan;
  mappedL = t * t * (3 - 2 * t); // Hermite smoothstep (anti-aliasing halus)
}
```
Mengapa *smoothstep* jauh lebih bagus daripada `normL > threshold ? 255 : 0` (biner kaku)? Karena tepi lengkungan TTD tetap mulus (*anti-aliased*), tidak bergerigi (*jagged/stair-stepping*), namun area kertas tetap terpotong bersih menjadi putih murni.

**Tahap 4 — Penulisan Warna Output**
- Jika `mappedL >= 0.992` -> paksa putih murni `(255, 255, 255)` untuk membersihkan noise JPG samar.
- Jika `bwMode === true` (mode scan hitam-putih murni):
  ```ts
  const v = Math.max(0, Math.min(255, Math.round(mappedL * 255)));
  r = g = b = v;
  ```
- Jika `bwMode === false`: mempertahankan rona warna tinta (biru/merah/hitam) dengan penguatan saturasi lembut `boost = sat > 0.12 ? 1 + (1 - mappedL) * 0.45 : 1`.

### Cara Mengubahnya Menjadi 100% Otomatis Tanpa Konfigurasi Khusus TTD

Pada web ini, `threshold` dan `contrast` dapat diatur lewat slider karena editor mendukung berbagai jenis dokumen. Untuk **web/fitur khusus TTD otomatis tanpa konfigurasi**, jalankan langkah ini setelah **Tahap 2 (`normL`)**:

1. **Hitung Histogram 256-bin** dari nilai `normL` seluruh piksel.
2. **Cari Ambang Optimal Secara Otomatis (Metode Otsu)**:
   - Karena latar sudah diratakan oleh *Adaptive White-Envelope*, distribusi piksel TTD hampir selalu *bimodal* (puncak tinggi sempit di `~230–255` untuk kertas + puncak/ekor rendah di `~20–140` untuk tinta).
   - Otsu mencari titik `t` yang memaksimalkan *between-class variance* `wB * wF * (mB - mF)²`.
3. **Terapkan Bias & Pengaman Khusus TTD**:
   - Batasi titik potong agar foto kertas yang hampir kosong atau kontras sangat rendah tidak berubah hitam seluruhnya:
     - Gunakan `autoCutoff = clamp(otsuNorm + 0.04, 0.48, 0.86)`.
     - `+0.04` memberi toleransi ekstra agar goresan tinta tipis tidak terpotong.
   - Kunci `contrast` tinggi secara otomatis (mis. `c = 0.85..0.92`, sehingga `softWidth` sempit sekitar `0.06..0.08`).
   - Kunci `bwMode = true` agar keluaran murni skala hitam-putih bersih tanpa sisa tint kertas.
   - **Deteksi *ink ratio* (sanity check)**: jika proporsi piksel gelap di bawah `autoCutoff` lebih dari `45%` (jarang sekali terjadi pada TTD — biasanya TTD hanya 1%–15% luas gambar), berarti gambar kemungkinan memiliki bayangan tepi meja/foto gelap; geser `autoCutoff` lebih rendah (mis. ke persentil ke-20) atau jalankan *local adaptive mean* (Sauvola) sebagai fallback.

```ts
// Pembantu otomatis mencari threshold Otsu pada array luminansi ternormalisasi [0..1]
function computeOtsuThreshold(normLuma: Float32Array): number {
  const hist = new Uint32Array(256);
  for (let i = 0; i < normLuma.length; i++) {
    const bin = Math.max(0, Math.min(255, Math.round(normLuma[i] * 255)));
    hist[bin]++;
  }
  const total = normLuma.length;
  let sumAll = 0;
  for (let i = 0; i < 256; i++) sumAll += i * hist[i];

  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let bestT = 180;

  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;

    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const betweenVar = wB * wF * (mB - mF) * (mB - mF);
    if (betweenVar > maxVar) {
      maxVar = betweenVar;
      bestT = t;
    }
  }
  return bestT / 255; // kembalikan dalam rentang 0..1
}
```

---

## 2. Mekanisme & Teknis Transparansi Otomatis (Dari Berbagai Format → PNG/WebP Transparan)

### Mengapa Format Harus Diubah ke PNG atau WebP Dulu?
Format seperti **JPG/JPEG** (juga `AVI`, `ODD`) **tidak memiliki channel Alpha (transparansi)**. Di `useImageEditor.ts` dan `modal/Container.tsx`, daftar ini dikunci secara eksplisit:
```ts
const NON_TRANSPARENT_FORMATS = ['jpg', 'jpeg', 'avi', 'odd'];
```
Jika pengguna mengunggah `.jpg`, `.bmp`, `.tiff`, `.gif`, atau format lain:
1. Gambar terlebih dahulu didekode ke `HTMLImageElement` menggunakan `URL.createObjectURL(file)` atau data URL.
2. Gambar dirender ke `<canvas>` 2D. Di dalam memori browser, `<canvas>` **selalu** menyimpan piksel dalam format **32-bit RGBA** (`Uint8ClampedArray` dengan urutan `[R, G, B, A]`, masing-masing `0–255`), sehingga format asal apa pun otomatis sudah memiliki channel alpha penuh di memori.
3. Saat mengekspor hasil transparan:
   - **Pratinjau (`generateTransparentPreview`)**: selalu diekspor ke **`image/png`** (`canvas.toDataURL('image/png')`).
   - **Ekspor Akhir (`convertSingleImage`)**: diekspor via `canvas.toBlob(callback, mimeType, quality)` dengan `image/png` (lossless) atau `image/webp` (mendukung alpha).
   - **Rekomendasi khusus TTD**: Gunakan **`image/png`** sebagai format default otomatis karena PNG bersifat *lossless* sehingga garis tipis hitam TTD tetap tajam sempurna tanpa artefak halo di sekitar tepi transparan. Jika ingin ukuran file lebih kecil, gunakan **`image/webp`** dengan kualitas tinggi (`0.90–1.0`).

### Source & Implementasi Aktual di Web Ini: `applyTransparencyToCanvas`
Didefinisikan di `src/pages/image-editor/utils.ts`.
Default global di `useImageEditor.ts`:
- `transparencyTolerance`: `28` (rentang UI `1–85%`)
- `transparencyFeather`: `14` (rentang UI `0–40%`)
- `transparencyMode`: `'auto'` (`'auto' | 'sampleColor'`)
- `sampleColorHex`: `'#ffffff'`

#### Pengukur Jarak Warna Perseptual (`getPerceptualColorDistance`)
```ts
export function getPerceptualColorDistance(
  r1: number, g1: number, b1: number,
  r2: number, g2: number, b2: number
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(0.3 * dr * dr + 0.59 * dg * dg + 0.11 * db * db);
}
```
Konversi parameter ke skala piksel:
```ts
const tolLimit = (tolerance / 100) * 255;
const featherRange = (feather / 100) * 255;
const maxLimit = tolLimit + featherRange;
```

#### Perbedaan 2 Mode di Web Ini (dan Kenapa Ini Krusial untuk TTD!)
1. **Mode `'auto'` (Deteksi Warna Tepi + BFS Flood Fill)**:
   - Mengambil sampel warna latar rata-rata dari pinggiran gambar (`stepX = width / 20`, `stepY = height / 20`).
   - Menanamkan titik awal (*seed*) di 4 sisi tepi gambar (`stepX = width / 30`, `stepY = height / 30`).
   - Menjalankan **4-connected Flood Fill (BFS)** memakai `Uint8Array(width * height)` (`visited`) dan `Int32Array(width * height * 2)` (antrian `(x, y)` tanpa alokasi objek).
   - Jika `dist <= tolLimit`, set `alpha = 0`. Jika `tolLimit < dist < maxLimit`, alpha dihaluskan secara linear `alpha = min(alpha, round(((dist - tolLimit) / featherRange) * 255))`.
   - **Keterbatasan khusus TTD:** Karena flood fill hanya merambat dari tepi luar gambar, **rongga putih yang terkurung di dalam lengkungan huruf TTD** (misalnya bagian dalam huruf `a`, `b`, `d`, `e`, `g`, `o`, atau lingkaran tanda tangan) **TIDAK terhapus**.

2. **Mode `'sampleColor'` (Global Color Keying)**:
   - Memindai **seluruh piksel** tanpa flood fill.
   - Dibandingkan langsung dengan `targetColorHex` (untuk hasil scan TTD: `'#ffffff'`).
   - Jika `dist <= tolLimit` -> `alpha = 0`. Jika di rentang feather -> alpha proporsional.
   - **Kelebihan khusus TTD:** Seluruh latar putih — baik di luar maupun **di dalam rongga lengkungan TTD** — langsung ikut transparan bersih!

3. **Defringe Halo pada Piksel Tepi (di akhir `applyTransparencyToCanvas`)**:
   Untuk piksel semi-transparan (`0 < a < 235`), warna dicampur 30% menuju luminansinya untuk mengurangi halo warna latar yang menempel di pinggir objek:
   ```ts
   const lum = 0.299 * r + 0.587 * g + 0.114 * b;
   data[i]     = Math.round(r * 0.7 + lum * 0.3);
   data[i + 1] = Math.round(g * 0.7 + lum * 0.3);
   data[i + 2] = Math.round(b * 0.7 + lum * 0.3);
   ```

### Mekanisme Terbaik 100% Otomatis Khusus TTD: *Luminance-to-Alpha* (Zero-Config)

Jika gambar **sudah melewati Tahap 1 (Scan Pemisah Hitam-Putih)** sehingga latar kertas pasti putih murni (`~255`) dan tinta pasti hitam/gelap, maka **jangan gunakan flood fill**. Gunakan teknik **Luminance-to-Alpha (Inverted Luma Key)**:

Mengapa teknik ini paling tepat untuk TTD hitam-putih otomatis?
1. **Tanpa konfigurasi apa pun** (tidak butuh toleransi manual, tidak butuh color picker).
2. **Menembus semua rongga tertutup** di dalam lengkungan TTD karena bekerja per-piksel secara global.
3. **Nol halo putih**: warna RGB seluruh piksel tinta disetel ke hitam murni `(0, 0, 0)` (un-premultiplied ink color), dan gradasi abu-abu di tepi garis TTD langsung diubah menjadi **gradasi alpha (transparansi)**. Hasilnya saat TTD ditempel di atas PDF putih, kuning, maupun gelap, pinggirannya tetap mulus alami tanpa garis tepi putih!

#### Rumus Matematis *Luminance-to-Alpha* untuk TTD
```ts
// Setelah Tahap 1 menghasilkan canvas scan B&W bersih (kertas = 255, tinta = 0..100)
const lum = 0.299 * r + 0.587 * g + 0.114 * b;
const blackCut = 55;   // di bawah nilai ini: tinta solid 100% (alpha = 255)
const whiteCut = 242;  // di atas nilai ini: kertas transparan 100% (alpha = 0)

let alpha: number;
if (lum >= whiteCut) {
  alpha = 0;
} else if (lum <= blackCut) {
  alpha = 255;
} else {
  // Smoothstep terbalik agar tepi goresan TTD halus dan pekat
  const t = (whiteCut - lum) / (whiteCut - blackCut); // 0..1
  alpha = Math.round(t * t * (3 - 2 * t) * 255);
}

// Kunci warna RGB ke hitam murni agar tidak ada halo putih di tepi transparan
if (alpha === 0) {
  data[i] = 0; data[i + 1] = 0; data[i + 2] = 0; data[i + 3] = 0;
} else {
  data[i] = 0; data[i + 1] = 0; data[i + 2] = 0; data[i + 3] = alpha;
}
```
> **Tips tambahan untuk TTD berwarna (mis. tinta biru pulpen):** jika suatu saat ingin mempertahankan warna tinta asli sambil memakai teknik yang sama, jangan kunci RGB ke `(0,0,0)`. Sebaliknya lakukan *un-matte* terhadap warna putih latar: `channel = clamp((c - 255 * (1 - a)) / max(0.05, a), 0, 255)` di mana `a = alpha / 255`.

---

## 3. Mekanisme & Teknis Hapus Bagian Manual dengan Kursor (dan Pulihkan)

Fitur **Hapus Manual** di editor digunakan untuk membersihkan noda kertas, garis tabel, tepi meja, atau coretan lain yang tidak diinginkan secara presisi langsung dengan mouse/sentuhan (termasuk fitur **Pulihkan** untuk mengembalikan bagian TTD yang terhapus tidak sengaja).

### Source Code Aktual
- **Struktur data**: `ManualEraseStroke` di `src/pages/image-editor/types.ts`
- **Engine render final & pratinjau**: `applyManualEraseToCanvas` di `src/pages/image-editor/utils.ts`
- **Interaksi canvas & overlay kursor 60fps**: `src/pages/image-editor/modal/section-crop.tsx`
- **Sinkronisasi rotasi/flip**: `computeTransformedGeometry` di `src/pages/image-editor/utils.ts`

### 1. Representasi Data Non-Destruktif (`ManualEraseStroke`)
Alih-alih langsung menghapus piksel permanen pada gambar sumber, setiap goresan kuas disimpan sebagai data vektor (*polyline*) ternormalisasi:
```ts
export interface ManualEraseStroke {
  mode: 'erase' | 'restore';
  /** Jari-jari kuas dinormalisasi terhadap max(width, height) gambar penuh (belum di-crop) */
  radiusRatio: number;
  /** Titik-titik jalur kuas dalam koordinat [0, 1] gambar penuh (belum di-crop) */
  points: { x: number; y: number }[];
}
```
**Keunggulan desain ini:**
- **Resolusi independen**: Goresan yang dibuat pada kanvas preview (`MAX_PREVIEW_DIM = 1400`) dirender ulang secara **identik 1:1** pada gambar ekspor resolusi penuh (mis. `4000 × 3000`).
- **Crop & Zoom aman**: Karena koordinat disimpan relatif terhadap gambar penuh `[0, 1]`, mengubah kotak crop atau memperbesar/memperkecil canvas (25%–400%) tidak pernah menggeser posisi hapusan.
- **Undo & Reset instan**: `Undo` cukup `strokes.slice(0, -1)`, dan `Reset` cukup mengosongkan array menjadi `[]`.

### 2. Mekanisme Compositing Hapus (`erase`) vs Pulihkan (`restore`)
Dijalankan di `applyManualEraseToCanvas(canvas, originalSource, strokes)`:
- **Konversi ukuran kuas & feathering**:
  ```ts
  const radiusPx = Math.max(0.5, stroke.radiusRatio * Math.max(W, H));
  const featherBlur = Math.min(2, radiusPx * 0.12);
  ```
- **Helper path halus** (`drawStrokePath`):
  - `lineCap = 'round'`, `lineJoin = 'round'`, `lineWidth = Math.max(1, radiusPx * 2)`.
  - Jika hanya 1 klik titik (`pts.length === 1`), gambar segmen mini `lineTo(x + 0.01, y + 0.01)` agar browser tetap menggambar lingkaran penuh di titik tersebut.

#### A. Mode Hapus (`stroke.mode === 'erase'`)
Menggunakan **`destination-out`** yang langsung mengosongkan channel alpha piksel di sepanjang jalur kuas tanpa memengaruhi warna piksel sekitarnya:
```ts
ctx.save();
ctx.globalCompositeOperation = 'destination-out';
ctx.strokeStyle = 'rgba(0,0,0,1)';
ctx.shadowColor = 'rgba(0,0,0,1)';
ctx.shadowBlur = featherBlur;
drawStrokePath(ctx, stroke, radiusPx);
ctx.restore();
```

#### B. Mode Pulihkan (`stroke.mode === 'restore'`)
Menggunakan *offscreen mask canvas* (`restoreMaskCanvas`) untuk menyalin kembali piksel asli dari `originalSource` **hanya** di dalam area goresan:
```ts
restoreCtx.save();
restoreCtx.globalCompositeOperation = 'source-over';
restoreCtx.clearRect(0, 0, W, H);

// 1. Gambar bentuk masker goresan (putih + sedikit blur tepi)
restoreCtx.strokeStyle = '#ffffff';
restoreCtx.shadowColor = '#ffffff';
restoreCtx.shadowBlur = featherBlur;
drawStrokePath(restoreCtx, stroke, radiusPx);

// 2. Potong gambar sumber asli mengikuti bentuk masker tersebut
restoreCtx.shadowBlur = 0;
restoreCtx.globalCompositeOperation = 'source-in';
restoreCtx.drawImage(originalSource, 0, 0, W, H);
restoreCtx.restore();

// 3. Tempel kembali ke canvas utama
ctx.save();
ctx.globalCompositeOperation = 'source-over';
ctx.drawImage(restoreMaskCanvas, 0, 0);
ctx.restore();
```
> **Penting:** `originalSource` adalah canvas gambar yang **sudah** melewati orientasi, penajaman, dan scan hitam-putih, **tetapi sebelum** penghapusan latar transparan. Artinya jika penghapusan latar otomatis sempat menghapus sedikit ujung tipis TTD, pengguna bisa langsung mengembalikannya dengan kuas **Pulihkan**!

### 3. Teknik Rendering Interaktif 60fps (Tanpa Feather Menumpuk)
Di `section-crop.tsx`, ketika pengguna menggeser kursor di mode `erase`:
1. **Saat `pointerdown`**:
   - Panggil `e.currentTarget.setPointerCapture(e.pointerId)` agar goresan tetap tertangkap mulus meskipun kursor sedikit keluar batas canvas.
   - Ambil snapshot kondisi canvas saat ini (`snapshotCanvasRef`) dan potongan `originalSource` (`origCroppedSnapshotRef`).
   - Hitung `radiusRatio` secara presisi berdasarkan lebar tampilan canvas (`rectWidth`) saat ini:
     ```ts
     const radiusOnPreviewPx = (brushSize / 2) * ((cropWFrac * prevW) / Math.max(1, ptInfo.rectWidth));
     const radiusRatio = radiusOnPreviewPx / Math.max(prevW, prevH);
     ```
2. **Saat `pointermove`**:
   - **Throttling jarak titik**: abaikan titik baru bila perpindahan kurang dari `√1.5 px` (`dx * dx + dy * dy < 1.5`) agar array titik ringan dan tidak macet.
   - Panggil `drawLiveStrokeOnDisplay(activeStroke)`:
     - **Bersihkan & pulihkan `snapshotCanvasRef`** ke `displayCanvas` terlebih dahulu, baru gambar ulang polyline goresan yang sedang aktif dari titik pertama sampai terakhir.
     - *Mengapa penting?* Jika setiap segment `pointermove` langsung digambar di atas canvas tanpa restore snapshot, `shadowBlur` / alpha tepi kuas akan **menumpuk berkali-kali** sehingga pinggiran kuas menjadi kasar dan tidak sama dengan hasil ekspor akhir.
3. **Saat `pointerup` / `pointercancel`**:
   - Lepaskan pointer capture (`releasePointerCapture`).
   - Commit `completedStroke` ke state array `manualStrokes` (satu entri undo per tarikan goresan).

### 4. Pemetaan Koordinat Presisi (`getNormalizedFullPoint`)
Agar posisi kuas akurat meskipun gambar sedang di-crop, di-zoom (`zoom` 0.25–4.0×), dan digeser (`translate3d(panX, panY, 0)`):
```ts
const rect = displayCanvas.getBoundingClientRect();
const nx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
const ny = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));

// Petakan kembali dari area crop ke ruang [0, 1] gambar penuh
const x = cropXFrac + nx * cropWFrac;
const y = cropYFrac + ny * cropHFrac;
```
**Trik penting zoom tanpa distorsi koordinat:** Pada editor ini, canvas **tidak** di-scale menggunakan CSS `transform: scale(zoom)`. Ukuran CSS `width` dan `height` canvas diubah langsung ke dimensi yang sudah dikalikan `zoom`, sedangkan hanya pergeseran (`pan`) yang memakai `translate3d`. Akibatnya ukuran `brushSize` di overlay kursor dan presisi `getBoundingClientRect()` selalu akurat 1:1.

### 5. UX Overlay Kursor & Touch
- Di desktop (mouse), canvas diberi `cursor-none` dan digantikan lingkaran SVG/DIV mengikuti posisi kursor (`cursorPos`) dengan diameter tepat `brushSize` (default `28px`, rentang `6–80px`).
- Warna indikator: **oranye/amber (`#FCA803`)** untuk mode `Hapus`, **hijau emerald** untuk mode `Pulihkan`.
- Overlay lingkaran dirender di container `stageRef` **di luar** lapisan `translate3d` sehingga ketebalan border selalu tajam pada zoom berapa pun.
- Di perangkat sentuh (`e.pointerType === 'touch'`), overlay kursor otomatis disembunyikan (`setCursorPos(null)`).
- Menahan tombol **Spasi** (`Space`) atau klik tengah mouse sementara mengalihkan interaksi ke mode **Geser (Pan)** tanpa memutus goresan kuas yang sudah ada.

### 6. Sinkronisasi Saat Putar (Rotate) & Flip
Ketika pengguna menekan Putar Kiri 90°, Putar Kanan 90°, Flip Horizontal, atau Flip Vertikal, `computeTransformedGeometry` memetakan setiap titik `(x, y)` di `manualEraseStrokes` menggunakan fungsi transformasi ruang `[0, 1]`:
- `flipH`: `(x, y) -> (1 - x, y)`
- `flipV`: `(x, y) -> (x, 1 - y)`
- `rotateRight` (90° CW): `(x, y) -> (1 - y, x)`
- `rotateLeft` (90° CCW): `(x, y) -> (y, 1 - x)`
- `reset`: inversi urutan langkah transformasi sebelumnya.

Dengan demikian bekas hapusan selalu menempel tepat pada noda yang sama setelah gambar diputar.

### 7. Catatan Format Output untuk Area Terhapus
Area yang dihapus dengan kuas hanya memiliki `alpha = 0` jika diekspor ke format ber-alpha (**PNG** atau **WebP**). Jika pengguna memilih format non-transparan (**JPG/JPEG/AVI/ODD**), area tersebut otomatis akan terisi warna latar (`#FFFFFF` putih).

---

## 4. Blueprint Siap-Pakai: Pipeline Auto-Sign (Zero-Config) End-to-End

Bagian ini dapat langsung dijadikan acuan implementasi di proyek web lain yang ingin alur **1 klik / unggah langsung jadi TTD transparan hitam-putih**:

```ts
/**
 * Pipeline otomatis tanpa konfigurasi untuk mengubah foto TTD (JPG/PNG/WebP/BMP/dll.)
 * menjadi PNG transparan hitam-putih bersih siap tempel di dokumen PDF/Word.
 */
export async function autoExtractSignatureToPng(
  file: File,
  manualStrokes: ManualEraseStroke[] = []
): Promise<{ blob: Blob; previewUrl: string; width: number; height: number }> {
  // 1. Decode gambar dari format apa pun ke HTMLImageElement & gambar ke Canvas RGBA 32-bit
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal memuat gambar tanda tangan'));
      el.src = objectUrl;
    });

    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas 2D context tidak tersedia');

    // Jika input memiliki area transparan, ratakan dulu ke putih agar estimasi latar konsisten
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    // 2. Normalisasi bayangan kertas (Adaptive White-Envelope) -> dapatkan normL [0..1]
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    const total = width * height;
    const luma = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      const idx = i * 4;
      luma[i] = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
    }

    // Coarse white-envelope grid (max 96 px) + dilasi morfologis + 2-pass box smooth
    const maxGrid = 96;
    const gScale = Math.max(width, height) > maxGrid ? maxGrid / Math.max(width, height) : 1;
    const gW = Math.max(6, Math.round(width * gScale));
    const gH = Math.max(6, Math.round(height * gScale));
    const gMax = new Float32Array(gW * gH);

    for (let gy = 0; gy < gH; gy++) {
      const y0 = Math.floor((gy * height) / gH);
      const y1 = Math.min(height, Math.max(y0 + 1, Math.floor(((gy + 1) * height) / gH)));
      for (let gx = 0; gx < gW; gx++) {
        const x0 = Math.floor((gx * width) / gW);
        const x1 = Math.min(width, Math.max(x0 + 1, Math.floor(((gx + 1) * width) / gW)));
        let m = 0;
        const syStep = Math.max(1, Math.floor((y1 - y0) / 4));
        const sxStep = Math.max(1, Math.floor((x1 - x0) / 4));
        for (let py = y0; py < y1; py += syStep) {
          for (let px = x0; px < x1; px += sxStep) {
            const v = luma[py * width + px];
            if (v > m) m = v;
          }
        }
        gMax[gy * gW + gx] = m || 250;
      }
    }

    const dilR = Math.max(2, Math.round(Math.min(gW, gH) * 0.05));
    const dilH = new Float32Array(gW * gH);
    const dilV = new Float32Array(gW * gH);
    for (let gy = 0; gy < gH; gy++) {
      for (let gx = 0; gx < gW; gx++) {
        let m = 0;
        for (let kx = Math.max(0, gx - dilR); kx <= Math.min(gW - 1, gx + dilR); kx++) {
          if (gMax[gy * gW + kx] > m) m = gMax[gy * gW + kx];
        }
        dilH[gy * gW + gx] = m;
      }
    }
    for (let gy = 0; gy < gH; gy++) {
      for (let gx = 0; gx < gW; gx++) {
        let m = 0;
        for (let ky = Math.max(0, gy - dilR); ky <= Math.min(gH - 1, gy + dilR); ky++) {
          if (dilH[ky * gW + gx] > m) m = dilH[ky * gW + gx];
        }
        dilV[gy * gW + gx] = m;
      }
    }

    const bgMap = new Float32Array(dilV);
    const tmp = new Float32Array(gW * gH);
    for (let pass = 0; pass < 2; pass++) {
      for (let gy = 0; gy < gH; gy++) {
        for (let gx = 0; gx < gW; gx++) {
          let sum = 0, cnt = 0;
          for (let kx = Math.max(0, gx - 2); kx <= Math.min(gW - 1, gx + 2); kx++) {
            sum += bgMap[gy * gW + kx]; cnt++;
          }
          tmp[gy * gW + gx] = sum / cnt;
        }
      }
      for (let gy = 0; gy < gH; gy++) {
        for (let gx = 0; gx < gW; gx++) {
          let sum = 0, cnt = 0;
          for (let ky = Math.max(0, gy - 2); ky <= Math.min(gH - 1, gy + 2); ky++) {
            sum += tmp[ky * gW + gx]; cnt++;
          }
          bgMap[gy * gW + gx] = sum / cnt;
        }
      }
    }

    const normLuma = new Float32Array(total);
    const scaleX = (gW - 1) / Math.max(1, width - 1);
    const scaleY = (gH - 1) / Math.max(1, height - 1);
    for (let y = 0; y < height; y++) {
      const fy = y * scaleY;
      const y0 = Math.min(gH - 1, Math.floor(fy));
      const y1 = Math.min(gH - 1, y0 + 1);
      const wy = fy - y0;
      for (let x = 0; x < width; x++) {
        const fx = x * scaleX;
        const x0 = Math.min(gW - 1, Math.floor(fx));
        const x1 = Math.min(gW - 1, x0 + 1);
        const wx = fx - x0;
        const top = bgMap[y0 * gW + x0] * (1 - wx) + bgMap[y0 * gW + x1] * wx;
        const bot = bgMap[y1 * gW + x0] * (1 - wx) + bgMap[y1 * gW + x1] * wx;
        const localBg = top * (1 - wy) + bot * wy;

        const pIdx = y * width + x;
        const gain = localBg > 40 && localBg < 250 ? Math.min(3.6, 250 / localBg) : 1;
        normLuma[pIdx] = Math.min(1, (luma[pIdx] * gain) / 255);
      }
    }

    // 3. Cari ambang batas otomatis (Otsu + toleransi tinta tipis)
    const otsu = computeOtsuThreshold(normLuma);
    const cutoff = Math.max(0.48, Math.min(0.86, otsu + 0.04));
    const softWidth = 0.075;
    const blackPoint = Math.max(0.02, cutoff - softWidth * 0.85);
    const whitePoint = Math.min(0.99, cutoff + softWidth * 0.45);
    const invSpan = 1 / Math.max(0.01, whitePoint - blackPoint);

    // 4. Scan B&W (untuk sumber Restore) & konversi langsung Luminance-to-Alpha (PNG transparan)
    const restoreCanvas = document.createElement('canvas');
    restoreCanvas.width = width;
    restoreCanvas.height = height;
    const rCtx = restoreCanvas.getContext('2d');
    const rImgData = rCtx ? rCtx.createImageData(width, height) : null;

    for (let i = 0; i < total; i++) {
      const nl = normLuma[i];
      let mappedL: number;
      if (nl >= whitePoint) mappedL = 1;
      else if (nl <= blackPoint) mappedL = 0;
      else {
        const t = (nl - blackPoint) * invSpan;
        mappedL = t * t * (3 - 2 * t);
      }

      const idx = i * 4;
      const gray = Math.round(mappedL * 255);
      if (rImgData) {
        rImgData.data[idx] = gray;
        rImgData.data[idx + 1] = gray;
        rImgData.data[idx + 2] = gray;
        rImgData.data[idx + 3] = 255;
      }

      // Luminance-to-Alpha: putih -> alpha 0, hitam -> alpha 255, RGB tinta = hitam murni
      const alpha = 255 - gray;
      data[idx] = 0;
      data[idx + 1] = 0;
      data[idx + 2] = 0;
      data[idx + 3] = alpha <= 4 ? 0 : alpha >= 251 ? 255 : alpha;
    }

    ctx.putImageData(imgData, 0, 0);
    if (rCtx && rImgData) rCtx.putImageData(rImgData, 0, 0);

    // 5. Terapkan hapus/pulihkan manual (jika ada coretan dari pengguna)
    if (manualStrokes.length > 0) {
      applyManualEraseToCanvas(canvas, restoreCanvas, manualStrokes);
    }

    // 6. Export ke PNG lossless (selalu mendukung transparansi alpha penuh)
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Gagal membuat PNG transparan'))),
        'image/png'
      );
    });

    return {
      blob,
      previewUrl: URL.createObjectURL(blob),
      width,
      height,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
```

---

## 5. Daftar Periksa Teknis & Edge Cases Penting

- **Atribut `willReadFrequently: true`**: selalu gunakan pada `getContext('2d', { willReadFrequently: true })` untuk menghindari penalti perpindahan GPU→CPU di Chromium saat memanggil `getImageData` berulang kali.
- **CORS pada `Image`**: jangan set `img.crossOrigin = 'anonymous'` untuk URL lokal `blob:` atau `data:`. Gunakan hanya untuk URL `http://` / `https://`.
- **Performa di Browser Mobile & Desktop**:
  - Untuk pratinjau interaktif (`section-crop.tsx`), batasi ukuran kerja maksimum (`MAX_PREVIEW_DIM = 1400`) agar respons slider dan goresan tetap 60fps.
  - Saat ekspor akhir, jalankan seluruh algoritma di resolusi asli gambar agar ketajaman TTD tidak turun.
- **Manajemen Memori**: selalu panggil `URL.revokeObjectURL(url)` untuk URL sementara yang sudah diganti/tidak terpakai.
- **Foto TTD dengan Garis Buku/Tabel atau Noda Kertas**: algoritma scan otomatis akan mempertahankan garis gelap yang kontrasnya mirip tinta; di sinilah fitur **Hapus Manual** (kuas `destination-out`) menjadi pelengkap utama untuk menghapus noda atau garis dengan sangat cepat.
- **Rongga Tertutup Huruf TTD**: selalu gunakan **Global Color Keying** (`sampleColor` `#ffffff`) atau **Luminance-to-Alpha** — jangan hanya mengandalkan flood fill dari tepi gambar karena bagian dalam huruf `o`, `a`, `e`, `d`, `b` akan tetap putih.
- **Menjaga Tepi Anti-Aliased Tanpa Halo**: pastikan RGB piksel tinta dikunci ke hitam `(0,0,0)` (untuk TTD B&W) atau di-*defringe* / *un-matte* agar tepi transparan tidak meninggalkan pinggiran putih/abu-abu saat ditempel di dokumen berwarna.
- **Orientasi & Sinkronisasi Kuas**: pastikan `manualEraseStrokes` dipetakan ulang setiap kali terjadi rotasi/flip dan selalu disimpan dalam koordinat ternormalisasi `[0, 1]` relatif terhadap gambar penuh sebelum crop.
