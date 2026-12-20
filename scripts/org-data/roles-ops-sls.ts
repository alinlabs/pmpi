import { caseKpi, pctKpi } from './kpi-presets';
import type { RoleSeedSpec } from './types';

export const ROLES_OPS_SLS: RoleSeedSpec[] = [
  {
    code: 'OPS-MGR',
    slug: 'operation-manager',
    title: 'Operation Manager',
    departmentCode: 'OPS',
    reportsToRoleCode: 'DIR-DIR',
    hierarchyOrder: 28,
    purpose:
      'Memimpin seluruh kendali operasional pemrosesan pesanan (Modern Outlet, Taking Order, E-Commerce), administrasi retur, kesiapan dukungan operasional, dan mengawasi Admin Operation, E-Commerce Helper, serta Operation SPV.',
    responsibilities: [
      'Menyupervisi Operation SPV, Admin Operation, dan E-Commerce Helper agar alur pesanan hingga serah terima berjalan lancar.',
      'Menetapkan standar SLA pemrosesan order antar-kanal, pengendalian rasio retur, dan sinkronisasi stok bersama Logistik.',
      'Mengevaluasi kapasitas layanan operasional harian serta memberikan laporan kinerja operasional kepada Direktur.',
    ],
    recurringActivities: [
      'Tinjauan laporan order tertunda (pending order), tren retur, dan performa kanal e-commerce.',
      'Koordinasi lintas fungsi bersama National Sales Manager, Distribution Logistic Manager, dan Finance Manager.',
    ],
    authority: [
      'Menyetujui penyesuaian SLA pemrosesan pesanan mendesak, kebijakan penanganan retur operasional, dan evaluasi tim Operation.',
    ],
    internalCoordination: [
      'Direktur (Atasan Langsung)',
      'Admin Operation, E-Commerce Helper, Operation SPV',
      'Distribution Logistic Manager',
      'National Sales Manager',
      'Finance Manager',
    ],
    externalCoordination: ['Mitra platform e-commerce, prinsipal, serta eskalasi layanan akun Modern Outlet'],
    requirements: [
      'Pengalaman memimpin operasional distribusi dan pemrosesan pesanan multi-kanal (TO, Modern Outlet, E-Commerce).',
    ],
    deliverables: [
      'Laporan kinerja SLA pemrosesan order, retur, dan produktivitas tim Operation bulanan.',
      'SOP operasional multi-kanal dan rencana perbaikan kapasitas.',
    ],
    kpis: [
      pctKpi('Tingkat Pemenuhan SLA Pemrosesan Pesanan Lintas Kanal', 'Pesanan TO, Modern Outlet, dan E-Commerce terproses tepat waktu.', '(Pesanan terproses sesuai SLA / Total pesanan masuk) × 100%', 'Laporan kinerja order Operation', 15),
      pctKpi('Pengendalian Rasio Retur Operasional akibat Kesalahan Proses', 'Kesalahan faktur, salah input order, dan keterlambatan kirim minimal.', '(1 - Order retur salah proses / Total order dikirim) × 100%', 'Rekap alasan retur bulanan', 12),
      pctKpi('Akurasi Sinkronisasi Data Order vs Penjualan & Persediaan', 'Nihil selisih pesanan menggantung antara Sales, Operation, dan Logistik.', '(Periode rekonsiliasi order bersih / Total minggu) × 100%', 'Laporan rekonsiliasi OPS-LOG', 9, 'weekly'),
      pctKpi('Kecepatan Penyelesaian Eskalasi Kendala Pelanggan & Marketplace', 'Kendala stok, retur, atau klaim akun diselesaikan cepat.', '(Eskalasi selesai sesuai SLA / Total eskalasi masuk) × 100%', 'Log eskalasi Operation Manager', 9),
      pctKpi('Kepatuhan Administrasi & Pengarsipan Dokumen Operasional', 'Seluruh catatan order batal, retur, dan berita acara tertib.', '(Audit arsip operasional memenuhi standar / Total audit) × 100%', 'Audit internal Operation', 6),
      pctKpi('Penyelesaian Evaluasi & Pembinaan Tim Operation', 'Admin Operation, E-Commerce Helper, dan Operation SPV dinilai berkala.', '(Anggota terevaluasi tepat jadwal / Total tim) × 100%', 'Rekap Record KPI OPS', 6, 'quarterly'),
      caseKpi('Kegagalan Pemenuhan Kontrak SLA Kanal Modern Outlet / E-Commerce', 'Menghindari penalti pembatalan otomatis atau denda gerai.', 'Jumlah kasus penalti SLA kanal utama', 'Laporan penalti & evaluasi Direksi', 3),
    ],
  },
  {
    code: 'OPS-ADM',
    slug: 'admin-operation',
    title: 'Admin Operation',
    departmentCode: 'OPS',
    reportsToRoleCode: 'OPS-MGR',
    hierarchyOrder: 29,
    purpose:
      'Membantu Operation Manager dalam administrasi pelaporan kinerja operasional harian/bulanan, pengarsipan berita acara lintas kanal, pencatatan kendala operasional, dan dukungan koordinasi tim Operation.',
    responsibilities: [
      'Mengkompilasi laporan harian pemrosesan pesanan, backlog, tingkat pemenuhan, dan rekap retur untuk Operation Manager.',
      'Mengelola surat-menyurat operasional, dokumentasi SOP internal Operation, serta notulensi koordinasi Operation.',
      'Membantu pengecekan administrasi klaim operasional dan distribusi pengumuman kerja kepada seluruh admin kanal.',
    ],
    recurringActivities: [
      'Kompilasi dasbor/rekap angka order harian seluruh kanal sebelum tutup jam operasional.',
      'Pemeliharaan arsip persetujuan harga khusus, order batal, dan koordinasi jadwal Operation Manager.',
    ],
    authority: [
      'Meminta kelengkapan data rekap harian dari admin kanal dan menyaring dokumen operasional sebelum diteruskan ke Operation Manager.',
    ],
    internalCoordination: ['Operation Manager (Atasan Langsung)', 'Operation SPV', 'E-Commerce Helper', 'Admin FAT', 'Distribution Logistic Staff'],
    externalCoordination: ['Korespondensi administrasi dengan mitra layanan operasional bila ditugaskan Operation Manager'],
    requirements: [
      'Terampil mengolah spreadsheet rekapitulasi data pesanan, teliti administrasi, dan cekatan berkomunikasi lintas unit.',
    ],
    deliverables: [
      'Rekap kinerja pesanan, pending order, dan retur harian/bulanan Operation.',
      'Arsip berita acara, notulensi rapat, dan dokumen persetujuan Operation Manager.',
    ],
    kpis: [
      pctKpi('Ketepatan Waktu Penyampaian Laporan Harian Operasional', 'Rekap gabungan seluruh kanal diterima Operation Manager tepat jam.', '(Laporan terbit tepat waktu / Total hari kerja) × 100%', 'Log pengiriman laporan harian', 15, 'daily'),
      pctKpi('Akurasi Data Kompilasi Pesanan, Backlog, & Retur', 'Angka rekap konsisten dengan data transaksi masing-masing kanal.', '(Laporan tanpa revisi kesalahan hitung / Total laporan) × 100%', 'Verifikasi Operation Manager', 12, 'weekly'),
      pctKpi('Kelengkapan Arsip Persetujuan, Pembatalan Order, & Berita Acara', 'Dokumen persetujuan tersimpan rapi dan mudah ditelusuri.', '(Dokumen terarsip lengkap / Total transaksi disetujui) × 100%', 'Register arsip Operation', 9),
      pctKpi('Kecepatan Distribusi Disposisi & Informasi Operation Manager', 'Arahan manajer tersampaikan tepat waktu ke tim Operation SPV/Helper.', '(Informasi diteruskan tepat waktu / Total disposisi) × 100%', 'Log koordinasi tim Operation', 9, 'weekly'),
      pctKpi('Ketepatan Waktu Penyiapan Bahan Rapat Tinjauan Mingguan', 'Data performa kanal dan daftar kendala siap sebelum rapat dimulai.', '(Materi rapat siap sebelum jadwal / Total jadwal rapat) × 100%', 'Notulensi mingguan Operation', 6, 'weekly'),
      pctKpi('Kepatuhan Tindak Lanjut Administrasi Klaim & Memo Internal', 'Memo ke FAT, Logistik, atau HRGA terproses tanpa tertinggal.', '(Memo selesai tepat SLA / Total memo dibuat) × 100%', 'Buku register memo Operation', 6),
      caseKpi('Keterlambatan Laporan Kritis atau Kehilangan Dokumen Persetujuan', 'Menjaga keandalan dokumentasi keputusan manajerial.', 'Jumlah kasus laporan terlewat atau berkas hilang', 'Evaluasi Operation Manager', 3),
    ],
  },
  {
    code: 'OPS-ECH',
    slug: 'e-commerce-helper',
    title: 'E-Commerce Helper',
    departmentCode: 'OPS',
    reportsToRoleCode: 'OPS-MGR',
    hierarchyOrder: 30,
    purpose:
      'Melaksanakan penyiapan fisik paket pesanan e-commerce (picking, pengecekan barang, pengemasan aman sesuai standar marketplace, pelabelan resi), serta serah terima paket ke kurir ekspedisi.',
    responsibilities: [
      'Mengambil barang pesanan marketplace dari area stok sesuai daftar resi dan memastikan kesesuaian varian serta jumlah.',
      'Mengemas paket rapi menggunakan pelindung yang sesuai untuk mencegah kerusakan selama pengiriman ekspedisi.',
      'Menempelkan label resi tepat, memisahkan paket per ekspedisi, dan mendokumentasikan serah terima ke kurir.',
    ],
    recurringActivities: [
      'Pengepakan pesanan harian mengikuti batas cut-off pickup masing-masing jasa kirim.',
      'Pengecekan ketersediaan bahan kemas (kardus, bubble wrap, lakban) dan pelaporan ke Operation/GA.',
    ],
    authority: [
      'Menunda pengepakan dan segera melaporkan ke Admin E-Commerce/Operation Manager jika menemukan barang rusak atau varian tidak cocok.',
    ],
    internalCoordination: ['Operation Manager (Atasan Langsung)', 'Admin E-Commerce', 'Admin Operation', 'Distribution Logistic Staff'],
    externalCoordination: ['Kurir penjemputan paket (pickup) dari berbagai jasa ekspedisi marketplace'],
    requirements: [
      'Cekatan dalam pengepakan paket, sangat teliti mencocokkan SKU/varian resi, dan disiplin mengejar jam pickup kurir.',
    ],
    deliverables: [
      'Paket pesanan e-commerce terkemas aman, berlabel benar, dan terserahkan ke kurir sebelum cut-off.',
      'Daftar serah terima paket ke ekspedisi dan stok bahan kemas.',
    ],
    kpis: [
      pctKpi('Ketepatan Pengemasan & Penyerahan Paket Sebelum Cut-Off Kurir', 'Pesanan masuk terkemas dan dipickup pada hari sesuai SLA platform.', '(Paket siap sebelum cut-off / Total order siap kemas) × 100%', 'Log pickup ekspedisi e-commerce', 15, 'daily'),
      pctKpi('Akurasi Kesesuaian Item & Varian Paket vs Label Resi', 'Tidak ada salah kirim varian, ukuran, atau kekurangan isi paket.', '(Paket akurat tanpa komplain salah isi / Total paket kirim) × 100%', 'Rekap komplain marketplace', 12, 'weekly'),
      pctKpi('Kualitas Pengemasan Aman Tanpa Kerusakan Barang di Perjalanan', 'Pengemasan mencegah barang pecah, bocor, atau penyok.', '(Paket diterima tanpa rusak kemasan / Total paket terkirim) × 100%', 'Data ulasan & retur rusak e-commerce', 9),
      pctKpi('Kelengkapan Bukti Serah Terima (Manifest) dengan Kurir Pickup', 'Setiap paket keluar memiliki manifest bertanda tangan/scan kurir.', '(Batch pickup bermenifest lengkap / Total batch pickup) × 100%', 'Arsip manifest ekspedisi', 9, 'daily'),
      pctKpi('Kepatuhan Pemantauan Stok Bahan Kemas Harian', 'Kardus, bubble wrap, dan lakban selalu tersedia tanpa menghentikan packing.', '(Hari kerja tanpa kehabisan bahan kemas / Total hari kerja) × 100%', 'Kartu cek bahan kemas', 6, 'weekly'),
      pctKpi('Kerapian & Kebersihan Meja Packing serta Area Stok E-Commerce', 'Area pengemasan tertata agar terhindar dari tertukarnya label resi.', '(Inspeksi area packing rapi / Total inspeksi) × 100%', 'Inspeksi Operation Manager', 6, 'weekly'),
      caseKpi('Paket Tertukar Label Resi atau Hilang Sebelum Diserahkan Kurir', 'Menjaga akurasi pengemasan setiap resi pelanggan.', 'Jumlah kasus salah tempel resi atau paket hilang di area packing', 'Log insiden e-commerce', 3),
    ],
  },
  {
    code: 'OPS-SPV',
    slug: 'operation-spv',
    title: 'Operation SPV',
    departmentCode: 'OPS',
    reportsToRoleCode: 'OPS-MGR',
    hierarchyOrder: 31,
    purpose:
      'Mengawasi kelancaran operasional harian tim admin kanal dan retur meliputi Admin Return, Admin E-Commerce, Admin Sales Modern Outlet, dan Admin Sales Taking Order agar pesanan terproses akurat dan tepat SLA.',
    responsibilities: [
      'Menyupervisi beban kerja dan ketelitian Admin Return, Admin E-Commerce, Admin Sales Modern Outlet, serta Admin Sales Taking Order.',
      'Memantau antrean verifikasi pesanan harian, batas cut-off penerusan order ke Logistik, dan penyelesaian dokumen retur.',
      'Melakukan rekonsiliasi harian kendala stok, pembatalan order, dan perbedaan harga antar sistem Sales, Operation, dan FAT.',
    ],
    recurringActivities: [
      'Koordinasi harian batas jam penerusan SO/DO ke Distribution Logistic SPV.',
      'Pemeriksaan mingguan antrean retur belum selesai dan keakuratan status transaksi marketplace/outlet.',
    ],
    authority: [
      'Menyetujui pembatalan order administratif, pengalihan antrean admin saat lonjakan order, dan eskalasi selisih harga ke Sales/Manager.',
    ],
    internalCoordination: [
      'Operation Manager (Atasan Langsung)',
      'Admin Return, Admin E-Commerce, Admin Sales Modern Outlet, Admin Sales Taking Order',
      'Distribution Logistic SPV',
      'Sales Supervisor',
      'Finance SPV',
    ],
    externalCoordination: ['Tim admin portal PO Modern Outlet dan layanan dukungan marketplace saat eskalasi'],
    requirements: [
      'Memahami alur order-to-cash, manajemen admin penjualan & e-commerce, pengendalian retur, dan supervisi tim admin.',
    ],
    deliverables: [
      'Monitoring harian ketepatan proses SO/DO seluruh kanal ke gudang.',
      'Rekap mingguan penyelesaian retur dan evaluasi kinerja tim admin Operation.',
    ],
    kpis: [
      pctKpi('Ketepatan Penerusan Order Terverifikasi ke Logistik Sebelum Cut-Off', 'Seluruh order valid diteruskan ke gudang tepat jadwal kirim.', '(Order diteruskan sebelum cut-off / Total order valid harian) × 100%', 'Log penerusan order OPS-LOG', 12, 'daily'),
      pctKpi('Akurasi Pemrosesan Order & Harga oleh Tim Admin Kanal', 'Nihil kesalahan kode barang, diskon, atau tujuan pengiriman.', '(Order tanpa koreksi/revisi faktur / Total order diproses) × 100%', 'Log revisi faktur & kredit memo', 12, 'weekly'),
      pctKpi('Kecepatan Penyelesaian Administrasi Retur & Nota Kredit Tim', 'Dokumen retur dituntaskan maksimal sesuai SLA sejak barang diterima.', '(Retur tuntas sesuai SLA / Total berkas retur masuk) × 100%', 'Register pemantauan retur', 9, 'weekly'),
      pctKpi('Tingkat Penyelesaian Order E-Commerce Tanpa Batal Otomatis', 'Pesanan marketplace terkonfirmasi dan diproses sebelum batas waktu.', '(Order diproses tanpa auto-cancel / Total order masuk) × 100%', 'Dasbor penjual marketplace', 9, 'weekly'),
      pctKpi('Akurasi Rekonsiliasi Status PO Modern Outlet & Taking Order', 'Tidak ada PO menggantung yang terlewat jadwal kirim outlet.', '(PO selesai diproses tepat jadwal kirim / Total PO masuk) × 100%', 'Pelacak PO Modern Outlet', 6),
      pctKpi('Pelaksanaan Pembinaan & Penilaian Staf Admin Operation', 'Keempat peran admin di bawah supervisi dinilai berkala.', '(Staf admin terevaluasi tepat jadwal / Total anggota tim) × 100%', 'Catatan evaluasi OPS SPV', 6, 'quarterly'),
      caseKpi('Keterlambatan Pemrosesan Order Kritis yang Memicu Penalti/Batal Massal', 'Menjaga kedisiplinan jam operasional seluruh kanal.', 'Jumlah insiden terlewat cut-off atau penalti portal outlet', 'Laporan kendala Operation Manager', 6),
    ],
  },
  {
    code: 'OPS-RET',
    slug: 'admin-return',
    title: 'Admin Return',
    departmentCode: 'OPS',
    reportsToRoleCode: 'OPS-SPV',
    hierarchyOrder: 32,
    purpose:
      'Mengelola administrasi pengajuan dan penerimaan barang retur pelanggan (reguler, Modern Outlet, maupun E-Commerce), verifikasi bukti retur bersama Checker, hingga penerbitan nota retur/kredit secara akurat.',
    responsibilities: [
      'Mencatat setiap pengajuan retur beserta alasan, nomor faktur asal, foto bukti, dan persetujuan Sales/Operation.',
      'Mencocokkan berita acara pemeriksaan fisik barang retur dari Checker dengan dokumen klaim pelanggan.',
      'Memproses input transaksi retur dan meneruskan nota retur/kredit ke bagian Finance (AR) dan Accounting.',
    ],
    recurringActivities: [
      'Pemutakhiran buku register retur harian dan penelusuran barang retur yang belum kembali dari armada.',
      'Rekonsiliasi mingguan nilai nota retur bersama AR Staff dan laporan tren alasan retur ke Operation SPV.',
    ],
    authority: [
      'Menahan pemrosesan nota kredit retur apabila fisik barang belum diverifikasi Checker atau tidak sesuai syarat retur.',
    ],
    internalCoordination: ['Operation SPV (Atasan Langsung)', 'Checker', 'Distribution Logistic Staff', 'Account Receivable Staff', 'Sales'],
    externalCoordination: ['Bagian administrasi pelanggan terkait konfirmasi dokumen retur atau penukaran barang'],
    requirements: [
      'Teliti mencocokkan nomor faktur, SKU, dan jumlah fisik; paham administrasi retur dan nota kredit.',
    ],
    deliverables: [
      'Register pemantauan retur harian dan nota retur terverifikasi.',
      'Laporan analisis penyebab retur bulanan untuk perbaikan operasional.',
    ],
    kpis: [
      pctKpi('Kecepatan Pemrosesan Dokumen Retur Sejak Fisik Diterima', 'Nota retur diproses maksimal H+2 setelah verifikasi Checker.', '(Retur selesai <= 2 hari kerja / Total retur terverifikasi) × 100%', 'Register waktu proses retur', 15, 'weekly'),
      pctKpi('Akurasi Kesesuaian Item & Nilai Nota Retur vs Fisik Barang', 'Nilai pemotongan piutang sama persis dengan berita acara fisik.', '(Nota retur bebas revisi / Total nota retur terbit) × 100%', 'Audit retur AR & Accounting', 12),
      pctKpi('Kelengkapan Bukti Pendukung pada Setiap Berkas Retur', 'Nomor faktur asal, foto kondisi, dan persetujuan lengkap.', '(Berkas retur berdokumen lengkap / Total berkas retur) × 100%', 'Arsip administrasi retur', 9),
      pctKpi('Ketepatan Pemantauan Barang Retur dalam Perjalanan Kembali', 'Surat tugas tarik retur terpantau hingga fisik masuk gudang.', '(Retur tercatat kembali tuntas tepat jadwal / Total surat tarik) × 100%', 'Log serah terima armada-retur', 9, 'weekly'),
      pctKpi('Akurasi Rekonsiliasi Retur Bulanan Bersama Bagian AR & Gudang', 'Seluruh transaksi retur bulan berjalan tercatat sinkron.', '(Bulan terekonsiliasi tanpa selisih / Total bulan) × 100%', 'Berita acara rekonsiliasi bulanan', 6),
      pctKpi('Ketepatan Pelaporan Klasifikasi Penyebab Retur Mingguan', 'Alasan retur (rusak, ED, salah kirim, toko tutup) dikelompokkan rapi.', '(Laporan tren terbit tepat jadwal / Total minggu) × 100%', 'Laporan mingguan Operation SPV', 6, 'weekly'),
      caseKpi('Penerbitan Nota Kredit Ganda atau Tanpa Verifikasi Fisik Checker', 'Mencegah kebocoran pemotongan piutang pelanggan.', 'Jumlah kasus nota retur ganda atau tanpa berita acara Checker', 'Audit internal FAT-OPS', 3),
    ],
  },
  {
    code: 'OPS-ECM',
    slug: 'admin-e-commerce',
    title: 'Admin E-Commerce',
    departmentCode: 'OPS',
    reportsToRoleCode: 'OPS-SPV',
    hierarchyOrder: 33,
    purpose:
      'Mengelola operasional toko online di seluruh platform marketplace meliputi pembaruan stok dan harga, pemrosesan pesanan masuk, pencetakan resi untuk E-Commerce Helper, respons chat pelanggan, dan rekonsiliasi pencairan dana.',
    responsibilities: [
      'Memantau pesanan masuk di seluruh akun marketplace, mencetak daftar resi dan picking list untuk E-Commerce Helper.',
      'Menjaga sinkronisasi jumlah stok, varian produk, harga promosi, dan deskripsi produk agar sesuai stok gudang.',
      'Menangani chat pelanggan, komplain pesanan/pengembalian dana di aplikasi, serta mencocokkan laporan pencairan dana marketplace ke FAT.',
    ],
    recurringActivities: [
      'Konfirmasi pesanan pagi dan siang sebelum batas cut-off pengiriman masing-masing marketplace.',
      'Pemutakhiran stok harian dan rekap penarikan dana/potongan admin platform mingguan.',
    ],
    authority: [
      'Mengajukan penyesuaian stok atau penonaktifan sementara SKU yang stok fisiknya menipis agar terhindar pembatalan pesanan.',
    ],
    internalCoordination: ['Operation SPV (Atasan Langsung)', 'E-Commerce Helper', 'Distribution Logistic Staff', 'Account Receivable Staff', 'Operation Manager'],
    externalCoordination: ['Pembeli marketplace, tim dukungan penjual platform, dan kurir ekspedisi terkait kendala resi'],
    requirements: [
      'Menguasai seller center marketplace utama, cekatan merespons chat pembeli, dan teliti mencocokkan stok & pencairan dana.',
    ],
    deliverables: [
      'Daftar pesanan & resi harian siap kemas tepat waktu.',
      'Rekap penjualan, biaya admin, retur, dan pencairan saldo marketplace.',
    ],
    kpis: [
      pctKpi('Tingkat Pesanan Terkonfirmasi & Terkirim Tepat SLA Platform', 'Nihil keterlambatan resi atau pembatalan akibat kelalaian toko.', '(Order dikirim tepat SLA / Total order valid marketplace) × 100%', 'Metrik seller center platform', 15, 'weekly'),
      pctKpi('Kecepatan & Tingkat Respons Chat Pelanggan (Chat Response Rate)', 'Pertanyaan pembeli dijawab cepat, ramah, dan informatif.', '(Chat dibalas sesuai SLA platform / Total chat masuk) × 100%', 'Laporan performa toko online', 12, 'weekly'),
      pctKpi('Akurasi Sinkronisasi Stok & Harga Tayang vs Data Gudang', 'Tidak terjadi pembelian item kosong atau salah harga promo.', '(Audit stok-harga sesuai sistem / Total item diperiksa) × 100%', 'Audit katalog e-commerce', 9, 'weekly'),
      pctKpi('Kecepatan Penyelesaian Komplain & Pusat Resolusi Pembeli', 'Sengketa paket ditindaklanjuti dengan bukti foto/video sebelum batas waktu.', '(Komplain diselesaikan tepat SLA / Total komplain masuk) × 100%', 'Log pusat resolusi marketplace', 9),
      pctKpi('Akurasi Rekonsiliasi Penjualan vs Pencairan Dana ke Rekening', 'Seluruh pencairan saldo, ongkir, dan potongan promo cocok tercatat.', '(Periode pencairan cocok 100% / Total siklus rekonsiliasi) × 100%', 'Laporan settlement OPS-AR', 6),
      pctKpi('Ketepatan Penyerahan Rekap Order & Resi ke E-Commerce Helper', 'Resi dicetak dan diserahkan teratur sebelum jam packing.', '(Batch resi diserahkan tepat jam / Total sesi harian) × 100%', 'Log koordinasi packing harian', 6, 'daily'),
      caseKpi('Poin Penalti Toko akibat Batal Otomatis atau Kesalahan Pengaturan Harga', 'Menjaga reputasi skor toko dan margin penjualan.', 'Jumlah pelanggaran penalti toko atau salah harga promosi', 'Laporan performa Operation SPV', 3),
    ],
  },
  {
    code: 'OPS-AMO',
    slug: 'admin-sales-modern-outlet',
    title: 'Admin Sales Modern Outlet',
    departmentCode: 'OPS',
    reportsToRoleCode: 'OPS-SPV',
    hierarchyOrder: 34,
    purpose:
      'Mengelola pemrosesan Purchase Order (PO) dari jaringan Modern Outlet (minimarket/supermarket/retail modern), validasi kesesuaian harga kontrak & listing SKU, penerbitan DO/faktur, serta pemantauan masa berlaku PO.',
    responsibilities: [
      'Mengunduh dan memverifikasi PO masuk dari portal B2B/email Modern Outlet meliputi harga kontrak, diskon listing, dan batas tanggal kirim (expiry PO).',
      'Menginput Sales Order dan meneruskan dokumen pengiriman lengkap (surat jalan/barcode/dokumen pendukung outlet) ke Logistik.',
      'Berkoordinasi dengan Sales Modern Outlet SPV bila terdapat ketidaksesuaian harga PO, stok kurang, atau permintaan perpanjangan PO.',
    ],
    recurringActivities: [
      'Pemantauan portal B2B Modern Outlet setiap pagi dan pengecekan jadwal pengiriman per cabang/DC gerai.',
      'Pembuatan laporan tingkat pemenuhan PO (Service Level / Fill Rate) dan dokumen tukar faktur gerai.',
    ],
    authority: [
      'Menahan penerbitan SO/faktur apabila harga pada PO berbeda dengan master kontrak perusahaan sebelum ada persetujuan Sales/Manager.',
    ],
    internalCoordination: ['Operation SPV (Atasan Langsung)', 'Sales Modern Outlet SPV', 'Sales Modern Outlet', 'Distribution Logistic Staff', 'Account Receivable Staff'],
    externalCoordination: ['Tim administrasi pembelian / pusat distribusi jaringan Modern Outlet'],
    requirements: [
      'Menguasai portal pemesanan ritel modern, teliti terhadap kode barcode/PLU, syarat pengiriman DC, dan masa berlaku PO.',
    ],
    deliverables: [
      'Sales Order Modern Outlet terverifikasi beserta kelengkapan dokumen pengiriman DC.',
      'Laporan pemantauan status PO dan Fill Rate Modern Outlet.',
    ],
    kpis: [
      pctKpi('Ketepatan Waktu Pemrosesan PO Masuk ke Sales Order Gudang', 'PO portal/email diproses pada hari yang sama sebelum cut-off.', '(PO terproses hari sama / Total PO Modern Outlet masuk) × 100%', 'Register pemantauan PO MO', 15, 'daily'),
      pctKpi('Akurasi Kesesuaian Harga Kontrak, PLU/SKU, & Kuantitas PO', 'Tidak terjadi selisih harga atau salah kode barang pada faktur.', '(SO tanpa revisi harga/SKU / Total SO Modern Outlet) × 100%', 'Log koreksi faktur MO', 12),
      pctKpi('Tingkat Keberhasilan Pengiriman Sebelum Tanggal Expired PO', 'Tidak ada PO kedaluwarsa karena kelalaian penjadwalan admin.', '(PO terkirim sebelum expired / Total PO aktif) × 100%', 'Pelacak masa berlaku PO MO', 9, 'weekly'),
      pctKpi('Kelengkapan Dokumen Khusus Pengiriman DC / Gerai Modern', 'Surat jalan, faktur, dan lampiran portal disiapkan lengkap.', '(Pengiriman tanpa tolak dokumen di DC / Total pengiriman) × 100%', 'Log kendala penerimaan DC', 9, 'weekly'),
      pctKpi('Kecepatan Koordinasi Selisih Harga atau Kekurangan Stok PO', 'Kendala diinformasikan ke Sales Modern Outlet maksimal 1×24 jam.', '(Kendala diklarifikasi <= 1 hari / Total PO bermasalah) × 100%', 'Log koordinasi OPS-MO', 6, 'weekly'),
      pctKpi('Ketepatan Penyampaian Laporan Fill Rate & Status PO Mingguan', 'Laporan pemenuhan tiap jaringan outlet terbit rutin.', '(Laporan terbit tepat jadwal / Total minggu) × 100%', 'Laporan mingguan Operation SPV', 6, 'weekly'),
      caseKpi('Penolakan Pengiriman Gerai atau Denda Administrasi akibat Dokumen PO', 'Mencegah penalti potongan tagihan dari jaringan ritel modern.', 'Jumlah kasus denda administrasi atau tolak dokumen gerai', 'Laporan klaim MO & FAT', 3),
    ],
  },
  {
    code: 'OPS-ATO',
    slug: 'admin-sales-taking-order',
    title: 'Admin Sales Taking Order',
    departmentCode: 'OPS',
    reportsToRoleCode: 'OPS-SPV',
    hierarchyOrder: 35,
    purpose:
      'Memverifikasi dan menginput pesanan penjualan reguler (Taking Order) dari tim Sales di lapangan, memeriksa ketersediaan stok, batas kredit pelanggan, serta meneruskan order siap kirim ke gudang tepat waktu.',
    responsibilities: [
      'Menerima order harian dari Sales/Sales Supervisor dan memeriksa validitas harga, program promo, serta syarat pembayaran pelanggan.',
      'Berkoordinasi dengan Account Receivable Staff untuk persetujuan order pelanggan yang mendekati batas kredit atau masih memiliki tunggakan.',
      'Menerbitkan Sales Order dan meneruskannya ke Distribution Logistic sebelum batas waktu rute pengiriman esok hari.',
    ],
    recurringActivities: [
      'Pemrosesan order masuk berkala sepanjang hari dan penutupan batch order sore sebelum cut-off Logistik.',
      'Pembaruan info stok kosong/terbatas dan status pending order ke tim Sales di lapangan.',
    ],
    authority: [
      'Menunda penerusan Sales Order yang melebihi batas kredit atau mencantumkan potongan harga di luar ketentuan promo aktif.',
    ],
    internalCoordination: ['Operation SPV (Atasan Langsung)', 'Sales', 'Sales Supervisor', 'Account Receivable Staff', 'Distribution Logistic Staff'],
    externalCoordination: ['Pelanggan reguler untuk konfirmasi ulang alamat/jam buka penerimaan bila diperlukan'],
    requirements: [
      'Cepat dan akurat dalam entry data pesanan, memahami aturan kredit & promo penjualan reguler.',
    ],
    deliverables: [
      'Sales Order Taking Order harian yang terverifikasi kredit, harga, dan stok.',
      'Laporan rekap order harian, pending order, dan alasan pembatalan.',
    ],
    kpis: [
      pctKpi('Kecepatan & Ketepatan Input Order Sales Sebelum Cut-Off Gudang', 'Order valid yang masuk hari itu diteruskan lengkap sebelum batas jam.', '(Order masuk selesai diproses tepat cut-off / Total order masuk) × 100%', 'Log batch SO Taking Order', 15, 'daily'),
      pctKpi('Akurasi Harga, Promo, & Nama Pelanggan pada Sales Order', 'Faktur terbit bebas kesalahan ketik produk, diskon, atau alamat kirim.', '(SO bebas koreksi administrasi / Total SO terbit) × 100%', 'Log koreksi/batal faktur', 12, 'weekly'),
      pctKpi('Kepatuhan Verifikasi Status Kredit Pelanggan Sebelum Rilis Order', 'Tidak ada order pelanggan bermasalah lolos tanpa izin AR/Sales SPV.', '(Order diperiksa status kredit / Total order kredit) × 100%', 'Log persetujuan kredit AR-OPS', 9, 'daily'),
      pctKpi('Tingkat Ketersediaan Info Stok & Pending Order Tepat Waktu ke Sales', 'Daftar barang kosong atau order tertunda diinformasikan tiap sore.', '(Hari penyampaian update tepat jadwal / Total hari kerja) × 100%', 'Log informasi tim Sales', 9, 'daily'),
      pctKpi('Tingkat Penyelesaian Tindak Lanjut Order Tertunda (Pending Order)', 'Order tertunda dipantau untuk dikirim segera atau ditutup jelas.', '(Pending order terselesaikan <= 3 hari / Total pending) × 100%', 'Daftar pantau pending order', 6, 'weekly'),
      pctKpi('Ketepatan Rekapitulasi Order Harian per Sales & Wilayah', 'Data penjualan harian akurat sebagai acuan pemantauan Sales Supervisor.', '(Rekap harian terbit akurat / Total hari kerja) × 100%', 'Laporan order harian TO', 6, 'daily'),
      caseKpi('Kesalahan Penerusan Order Dobel atau Order Blokir Kredit Tanpa Izin', 'Menjaga disiplin kontrol kredit dan efisiensi armada.', 'Jumlah kasus order ganda atau lolos blokir kredit', 'Laporan evaluasi OPS SPV & AR', 3),
    ],
  },
  {
    code: 'SLS-NSM',
    slug: 'national-sales-manager',
    title: 'National Sales Manager',
    departmentCode: 'SLS',
    reportsToRoleCode: 'DIR-DIR',
    hierarchyOrder: 36,
    purpose:
      'Merumuskan strategi penjualan nasional, memimpin saluran penjualan reguler (melalui Sales Manager) dan saluran Modern Outlet (melalui Sales Modern Outlet SPV), serta memastikan pencapaian target pendapatan dan ekspansi pasar perusahaan.',
    responsibilities: [
      'Menetapkan target penjualan nasional, strategi distribusi produk, dan kebijakan program promosi tahunan/kuartalan.',
      'Menyupervisi langsung Sales Manager dan Sales Modern Outlet SPV dalam eksekusi target wilayah dan kemitraan ritel modern.',
      'Membangun kerja sama strategis dengan prinsipal dan pelanggan/jaringan kunci serta menjaga kesehatan piutang penjualan.',
    ],
    recurringActivities: [
      'Tinjauan pencapaian omzet, distribusi produk baru, margin penjualan, dan efektivitas program promo bulanan.',
      'Negosiasi kontrak perdagangan (trading terms) dengan jaringan Modern Outlet atau pelanggan skala besar.',
    ],
    authority: [
      'Menetapkan pembagian kuota target per saluran, menyetujui usulan program diskon dalam batas anggaran Direksi, dan menilai kinerja pimpinan tim Sales.',
    ],
    internalCoordination: [
      'Direktur (Atasan Langsung)',
      'Sales Manager',
      'Sales Modern Outlet SPV',
      'Operation Manager',
      'Distribution Logistic Manager',
      'Finance Manager',
    ],
    externalCoordination: ['Prinsipal, manajemen jaringan Modern Outlet nasional, dan distributor/pelanggan besar'],
    requirements: [
      'Pengalaman kepemimpinan penjualan nasional multi-kanal (General Trade & Modern Trade), negosiasi kontrak dagang, dan analisis pasar.',
    ],
    deliverables: [
      'Rencana strategis penjualan nasional dan alokasi kuota target.',
      'Laporan kinerja omzet, pertumbuhan outlet aktif, dan efektivitas biaya promosi.',
    ],
    kpis: [
      pctKpi('Pencapaian Target Omzet Penjualan Nasional', 'Realisasi penjualan gabungan kanal reguler dan Modern Outlet mencapai target.', '(Realisasi omzet nasional / Target omzet nasional) × 100%', 'Laporan penjualan FAT-SLS', 15),
      pctKpi('Pertumbuhan Jumlah Outlet Aktif & Pemerataan Distribusi Produk', 'Ekspansi basis pelanggan aktif terus bertumbuh.', '(Outlet aktif aktual / Target outlet aktif) × 100%', 'Rekap pelanggan aktif nasional', 12),
      pctKpi('Efektivitas Biaya Promosi & Diskon terhadap Penjualan', 'Program promosi menghasilkan kenaikan penjualan tanpa menggerus margin.', '(Anggaran promosi disetujui / Realisasi biaya promosi) × 100%', 'Laporan biaya promosi FAT', 9),
      pctKpi('Tingkat Kolektibilitas Penjualan (Pembayaran Lancar Pelanggan)', 'Pertumbuhan penjualan seimbang dengan ketertiban penagihan piutang.', '(Penjualan tertagih tepat termin / Total penjualan kredit) × 100%', 'Laporan aging piutang FAT', 9),
      pctKpi('Akurasi Proyeksi Permintaan Penjualan (Sales Forecast)', 'Proyeksi kebutuhan stok mendukung perencanaan pengadaan & logistik.', '(1 - |Aktual - Forecast| / Forecast) × 100%', 'Rekap forecast vs aktual bulanan', 6),
      pctKpi('Penyelesaian Pembinaan & Evaluasi Pimpinan Penjualan', 'Sales Manager dan Sales Modern Outlet SPV dievaluasi berkala.', '(Evaluasi terlaksana tepat jadwal / Total periode) × 100%', 'Rekap Record KPI SLS', 6, 'quarterly'),
      caseKpi('Pelanggaran Kebijakan Harga / Program Dagang Tanpa Otorisasi', 'Menjaga tata kelola komersial yang sehat dan transparan.', 'Jumlah kasus pelanggaran ketentuan harga/diskon tanpa izin', 'Audit komersial & Direksi', 3),
    ],
  },
  {
    code: 'SLS-MGR',
    slug: 'sales-manager',
    title: 'Sales Manager',
    departmentCode: 'SLS',
    reportsToRoleCode: 'SLS-NSM',
    hierarchyOrder: 37,
    purpose:
      'Mengelola operasional penjualan saluran reguler/distributor, mengarahkan Sales Supervisor dalam pencapaian target omzet per area, perluasan pelanggan aktif, serta efektivitas kunjungan tim Sales.',
    responsibilities: [
      'Menurunkan target kuota penjualan ke Sales Supervisor per wilayah dan memantau pencapaian mingguan.',
      'Melakukan pendampingan lapangan bersama Sales Supervisor, mengevaluasi kinerja area, dan mengelola pelanggan kunci reguler.',
      'Berkoordinasi dengan Operation dan FAT terkait kuota stok barang laris, program diskon wilayah, dan pengendalian piutang macet.',
    ],
    recurringActivities: [
      'Rapat tinjauan penjualan mingguan per supervisor dan analisis produk lambat gerak/stok fokus.',
      'Kunjungan pasar rutin (joint visit) untuk memantau kondisi kompetitor dan kepuasan pelanggan.',
    ],
    authority: [
      'Mengalokasikan target antar-area reguler dan mengajukan rekomendasi persetujuan batas kredit/promo area ke National Sales Manager.',
    ],
    internalCoordination: ['National Sales Manager (Atasan Langsung)', 'Sales Supervisor', 'Operation SPV', 'Finance SPV', 'Distribution Logistic SPV'],
    externalCoordination: ['Pemilik toko/grosir utama, mitra sub-distributor, dan pelanggan proyek wilayah'],
    requirements: [
      'Pengalaman sebagai Sales Manager kanal General Trade/distribusi, kuat dalam coaching tim dan analisis area.',
    ],
    deliverables: [
      'Laporan pencapaian target penjualan area, efektivitas call, dan pelanggan baru bulanan.',
      'Rencana aktivitas taktis area dan usulan program dorong penjualan.',
    ],
    kpis: [
      pctKpi('Pencapaian Target Omzet Penjualan Wilayah Reguler', 'Total realisasi penjualan seluruh tim di bawah Sales Manager mencapai kuota.', '(Omzet aktual tim reguler / Target omzet wilayah) × 100%', 'Laporan penjualan per area', 15),
      pctKpi('Pencapaian Target Penjualan Produk Fokus / Prioritas', 'SKU prioritas dengan margin sehat mencapai target distribusi.', '(Penjualan SKU fokus / Target SKU fokus) × 100%', 'Rekap penjualan per SKU', 12),
      pctKpi('Pertumbuhan Toko Aktif & Akuisisi Pelanggan Baru Area', 'Tim secara konsisten menambah titik penjualan aktif setiap bulan.', '(Outlet aktif & baru / Target outlet wilayah) × 100%', 'Basis data pelanggan aktif', 9),
      pctKpi('Tingkat Kepatuhan Tim terhadap Target Piutang Lancar Area', 'Menjaga rasio piutang menunggak di bawah batas aman.', '(Piutang lancar area / Total piutang area) × 100%', 'Laporan aging piutang per sales', 9),
      pctKpi('Pelaksanaan Kunjungan Pendampingan Pasar (Joint Visit)', 'Melakukan supervisi langsung kondisi pasar bersama Sales Supervisor.', '(Kunjungan terlaksana / Target jadwal kunjungan bulanan) × 100%', 'Log kunjungan pasar manajer', 6),
      pctKpi('Penyelesaian Pembinaan & Evaluasi Kinerja Sales Supervisor', 'Memberikan umpan balik dan penilaian KPI berkala.', '(SPV terevaluasi tepat jadwal / Total periode) × 100%', 'Catatan evaluasi Sales Manager', 6, 'quarterly'),
      caseKpi('Klaim Program Promosi Tanpa Bukti atau Kredit Macet Baru akibat Kelalaian', 'Menjaga disiplin persetujuan kredit dan promo di lapangan.', 'Jumlah temuan klaim fiktif atau piutang macet baru bermasalah', 'Audit internal FAT-SLS', 3),
    ],
  },
  {
    code: 'SLS-SPV',
    slug: 'sales-supervisor',
    title: 'Sales Supervisor',
    departmentCode: 'SLS',
    reportsToRoleCode: 'SLS-MGR',
    hierarchyOrder: 38,
    purpose:
      'Mengawasi aktivitas harian tim Sales di lapangan meliputi perencanaan rute kunjungan (call plan), pendampingan penjualan, pencapaian target omzet tim, penagihan piutang, serta pembinaan keterampilan menjual tim Sales.',
    responsibilities: [
      'Menyupervisi jadwal kunjungan harian, efektivitas order (effective call), dan pencapaian target masing-masing Sales.',
      'Melakukan pendampingan lapangan (coaching & ride-along) ke toko-toko untuk membantu negosiasi dan menjaga hubungan pelanggan.',
      'Memantau ketepatan pengumpulan order sebelum jam cut-off admin serta membantu eskalasi penagihan faktur jatuh tempo.',
    ],
    recurringActivities: [
      'Morning briefing pengecekan rencana kunjungan, fokus produk, dan tagihan jatuh tempo harian.',
      'Afternoon debriefing evaluasi hasil kunjungan, order masuk, dan hambatan tim Sales.',
    ],
    authority: [
      'Mengatur ulang wilayah/rute kunjungan anggota Sales dan memberikan verifikasi awal pengajuan pembukaan pelanggan kredit baru.',
    ],
    internalCoordination: ['Sales Manager (Atasan Langsung)', 'Sales', 'Admin Sales Taking Order', 'Account Receivable Staff', 'Distribution Logistic SPV'],
    externalCoordination: ['Pelanggan toko/grosir di wilayah kerja untuk pembinaan hubungan dan penyelesaian keluhan'],
    requirements: [
      'Berpengalaman sebagai Sales Supervisor distribusi, menguasai rute pasar, teknik negosiasi, dan manajemen tim lapangan.',
    ],
    deliverables: [
      'Rencana kunjungan (call plan) dan rekap pencapaian harian tim Sales.',
      'Laporan pendampingan lapangan dan perkembangan kinerja tiap Sales.',
    ],
    kpis: [
      pctKpi('Pencapaian Target Omzet Penjualan Tim Supervisor', 'Akumulasi penjualan anggota Sales mencapai target bulanan tim.', '(Realisasi omzet tim / Target omzet tim) × 100%', 'Rekap omzet per Sales SPV', 15),
      pctKpi('Tingkat Pencapaian Effective Call Tim Sales Harian', 'Kunjungan toko menghasilkan pesanan sesuai rasio standar.', '(Kunjungan bertransaksi / Target effective call tim) × 100%', 'Laporan aktivitas harian Sales', 12, 'weekly'),
      pctKpi('Tingkat Penambahan Outlet Aktif & Distribusi SKU Merata', 'Jumlah toko bertransaksi dan variasi item terjual meningkat.', '(Outlet aktif tim / Target outlet aktif) × 100%', 'Laporan sebaran outlet tim', 9),
      pctKpi('Tingkat Penyelesaian Penagihan Piutang Wilayah Tepat Waktu', 'Tim Sales aktif mengingatkan pembayaran sebelum jatuh tempo.', '(Tagihan wilayah tertagih lancar / Total jatuh tempo) × 100%', 'Laporan aging piutang wilayah', 9, 'weekly'),
      pctKpi('Kepatuhan Pendampingan Lapangan (Coaching Visit) Anggota Tim', 'Setiap anggota Sales didampingi rutin sesuai jadwal mingguan.', '(Sesi coaching terlaksana / Target jadwal coaching) × 100%', 'Form pendampingan Sales SPV', 6, 'weekly'),
      pctKpi('Ketepatan Pengiriman Order Tim Sebelum Jam Cut-Off Admin', 'Order masuk teratur agar tidak tertahan ke hari berikutnya.', '(Order tim masuk sebelum cut-off / Total order tim) × 100%', 'Log Admin Taking Order', 6, 'daily'),
      caseKpi('Laporan Kunjungan Fiktif atau Kelalaian Verifikasi Alamat Outlet Baru', 'Menjaga integritas data kunjungan dan pelanggan baru.', 'Jumlah temuan kunjungan tidak valid atau data outlet bermasalah', 'Audit lapangan Sales Manager', 3),
    ],
  },
  {
    code: 'SLS-SLS',
    slug: 'sales',
    title: 'Sales',
    departmentCode: 'SLS',
    reportsToRoleCode: 'SLS-SPV',
    hierarchyOrder: 39,
    purpose:
      'Melaksanakan kunjungan harian ke pelanggan sesuai rute, menawarkan produk dan program promo perusahaan, mencapai target penjualan dan pembukaan pelanggan baru, serta memantau ketertiban pembayaran pelanggan.',
    responsibilities: [
      'Mengunjungi daftar toko sesuai jadwal rute (PJP/call plan), memeriksa stok di toko, dan mencatat pesanan pelanggan.',
      'Menjaga hubungan baik, menawarkan produk baru/SKU fokus, serta memantau kondisi pajangan atau keluhan pelanggan.',
      'Mengirimkan pesanan secara lengkap ke Admin Sales Taking Order dan membantu tindak lanjut pengingat tagihan jatuh tempo.',
    ],
    recurringActivities: [
      'Kunjungan pelanggan harian beserta pencatatan order, foto kunjungan, dan laporan hasil akhir hari.',
      'Prospek toko potensial baru di sepanjang rute untuk memperluas jaringan pelanggan.',
    ],
    authority: [
      'Menawarkan harga dan diskon sesuai daftar harga serta ketentuan program promosi resmi perusahaan.',
    ],
    internalCoordination: ['Sales Supervisor (Atasan Langsung)', 'Admin Sales Taking Order', 'Account Receivable Staff', 'Admin Return'],
    externalCoordination: ['Pemilik/penjaga toko, grosir, dan calon pelanggan baru di wilayah rute'],
    requirements: [
      'Komunikatif, ulet mencapai target, menguasai area rute dengan kendaraan pribadi/SIM C aktif, dan jujur.',
    ],
    deliverables: [
      'Pesanan penjualan harian yang akurat beserta data prospek pelanggan baru.',
      'Laporan kunjungan harian dan konfirmasi tindak lanjut piutang pelanggan.',
    ],
    kpis: [
      pctKpi('Pencapaian Target Omzet Penjualan Pribadi', 'Realisasi nilai penjualan bulanan mencapai target individu.', '(Omzet aktual / Target omzet individu) × 100%', 'Laporan penjualan per Sales', 15),
      pctKpi('Pencapaian Rasio Kunjungan Efektif (Effective Call)', 'Kunjungan sesuai rencana rute menghasilkan pesanan nyata.', '(Kunjungan berorder / Target effective call) × 100%', 'Rekap aktivitas kunjungan harian', 12, 'weekly'),
      pctKpi('Kepatuhan Kunjungan Sesuai Jadwal Rute (Call Plan Adherence)', 'Seluruh toko pada jadwal hari tersebut dikunjungi tertib.', '(Kunjungan sesuai PJP / Total daftar rute harian) × 100%', 'Log kunjungan rute Sales', 9, 'weekly'),
      pctKpi('Akuisisi Pelanggan Baru & Penjualan SKU Fokus Bulanan', 'Menambah toko baru yang bertransaksi aktif serta menjual item fokus.', '(Outlet baru & SKU fokus tercapai / Target bulanan) × 100%', 'Laporan pelanggan baru Sales', 9),
      pctKpi('Kontribusi Kelancaran Pelunasan Piutang Pelanggan Sendiri', 'Pelanggan binaan membayar tepat waktu tanpa tunggakan berlarut.', '(Faktur pelanggan lunas tepat termin / Total faktur jatuh tempo) × 100%', 'Laporan aging piutang per Sales', 6, 'weekly'),
      pctKpi('Ketepatan Pengiriman Order Lengkap Sebelum Jam Cut-Off', 'Order dikirim lengkap kode barang dan syarat bayarnya sebelum batas jam.', '(Order dikirim lengkap tepat waktu / Total order dibuat) × 100%', 'Log Admin Taking Order', 6, 'daily'),
      caseKpi('Keluhan Salah Janji Harga/Promo atau Kelalaian Tindak Lanjut Keluhan', 'Menjaga kepercayaan pelanggan terhadap perusahaan.', 'Jumlah keluhan pelanggan akibat janji promo tidak sesuai aturan', 'Catatan evaluasi Sales SPV', 3),
    ],
  },
  {
    code: 'SLS-MO-SPV',
    slug: 'sales-modern-outlet-spv',
    title: 'Sales Modern Outlet SPV',
    departmentCode: 'SLS',
    reportsToRoleCode: 'SLS-NSM',
    hierarchyOrder: 40,
    purpose:
      'Memimpin kanal penjualan Modern Outlet (minimarket, supermarket, toko ritel modern), menegosiasikan aktivitas promosi dan listing produk, memastikan pemenuhan PO bersama Operation, serta membina tim Sales Modern Outlet.',
    responsibilities: [
      'Menyupervisi Sales Modern Outlet dalam pencapaian target omzet per jaringan ritel modern dan kunjungan gerai.',
      'Berkoordinasi dengan buyer/tim merchandising jaringan Modern Outlet terkait listing produk baru, harga, dan jadwal promosi.',
      'Memantau Fill Rate pemenuhan PO bersama Admin Sales Modern Outlet dan mengendalikan potongan biaya promosi serta piutang gerai.',
    ],
    recurringActivities: [
      'Tinjauan laporan sell-out, ketersediaan produk di rak gerai (OSA), dan status PO masing-masing akun Modern Outlet.',
      'Koordinasi jadwal promosi katalog/event dan penagihan invoice jatuh tempo jaringan ritel modern.',
    ],
    authority: [
      'Mengatur pembagian akun/area kerja Sales Modern Outlet dan menyetujui usulan aktivitas display/promo gerai dalam anggaran NSM.',
    ],
    internalCoordination: [
      'National Sales Manager (Atasan Langsung)',
      'Sales Modern Outlet',
      'Admin Sales Modern Outlet',
      'Operation SPV',
      'Account Receivable Staff',
    ],
    externalCoordination: ['Buyer, merchandiser, dan kepala toko/area jaringan Modern Outlet'],
    requirements: [
      'Berpengalaman menangani akun Modern Trade / key account ritel modern, memahami mekanisme PO-DC, listing fee, dan promosi.',
    ],
    deliverables: [
      'Laporan penjualan, fill rate PO, dan hasil aktivitas promosi jaringan Modern Outlet.',
      'Rencana kunjungan gerai dan evaluasi kinerja Sales Modern Outlet.',
    ],
    kpis: [
      pctKpi('Pencapaian Target Omzet Kanal Modern Outlet', 'Penjualan seluruh akun jaringan ritel modern mencapai target.', '(Realisasi omzet MO / Target omzet MO) × 100%', 'Laporan penjualan Modern Outlet', 15),
      pctKpi('Tingkat Pemenuhan PO Jaringan Modern Outlet (Service Level / Fill Rate)', 'PO yang diterima terpenuhi optimal sesuai jadwal pengiriman DC.', '(Nilai barang terkirim / Total nilai PO MO valid) × 100%', 'Laporan fill rate OPS-MO', 12, 'weekly'),
      pctKpi('Ketersediaan Produk & Eksekusi Pajangan (OSA & Display Compliance)', 'Produk aktif tersedia di rak dan materi promosi terpasang sesuai kontrak.', '(Gerai lolos audit OSA & display / Total gerai diaudit) × 100%', 'Laporan audit kunjungan gerai', 9, 'weekly'),
      pctKpi('Perluasan Jumlah Gerai Aktif & Listing SKU Baru', 'Jumlah cabang gerai yang memesan dan varian SKU terdaftar meningkat.', '(SKU/gerai aktif baru / Target ekspansi MO) × 100%', 'Rekap listing SKU Modern Outlet', 9, 'quarterly'),
      pctKpi('Efektivitas Biaya Promosi & Pengendalian Potongan Klaim Outlet', 'Biaya promosi dan klaim potongan faktur sesuai perjanjian kontrak.', '(Klaim/promo sesuai kontrak / Total potongan faktur MO) × 100%', 'Rekonsiliasi klaim MO FAT-SLS', 6),
      pctKpi('Pembinaan & Evaluasi Kinerja Tim Sales Modern Outlet', 'Anggota tim MO terbimbing dan terevaluasi tepat waktu.', '(Anggota terevaluasi tepat jadwal / Total anggota MO) × 100%', 'Catatan evaluasi MO SPV', 6, 'quarterly'),
      caseKpi('Denda Out-of-Stock atau Selisih Klaim Potongan Tidak Sah', 'Mencegah kebocoran margin akibat denda jaringan ritel modern.', 'Jumlah kasus denda OOS atau klaim tidak disetujui', 'Laporan evaluasi NSM & FAT', 3),
    ],
  },
  {
    code: 'SLS-MO',
    slug: 'sales-modern-outlet',
    title: 'Sales Modern Outlet',
    departmentCode: 'SLS',
    reportsToRoleCode: 'SLS-MO-SPV',
    hierarchyOrder: 41,
    purpose:
      'Melaksanakan kunjungan rutin ke gerai Modern Outlet, memantau stok rak dan masa kedaluwarsa produk, mendorong penerbitan pesanan ulang (RO/PO), merapikan pajangan produk, serta menjaga hubungan dengan tim toko.',
    responsibilities: [
      'Mengunjungi gerai Modern Outlet sesuai jadwal rute, mengecek ketersediaan stok di rak maupun gudang toko, serta mencegah kekosongan barang.',
      'Merapikan penataan produk (merchandising/facing), memeriksa label harga, serta memastikan produk mengikuti rotasi FEFO.',
      'Mendorong kepala toko/bagian pemesanan membuat PO baru dan melaporkan temuan kompetitor atau barang rusak ke Sales Modern Outlet SPV.',
    ],
    recurringActivities: [
      'Kunjungan gerai harian beserta foto pajangan sebelum/sesudah perapian dan catatan status stok.',
      'Koordinasi dengan Admin Sales Modern Outlet terkait PO terbit atau kebutuhan pengiriman ulang.',
    ],
    authority: [
      'Melakukan penarikan atau penataan ulang barang di rak sesuai prosedur gerai dan melaporkan kebutuhan retur produk mendekati kedaluwarsa.',
    ],
    internalCoordination: ['Sales Modern Outlet SPV (Atasan Langsung)', 'Admin Sales Modern Outlet', 'Admin Return', 'Distribution Logistic Staff'],
    externalCoordination: ['Kepala toko, bagian penerimaan, dan staf pramuniaga/pemesanan gerai Modern Outlet'],
    requirements: [
      'Rapi dalam merchandising gerai, komunikatif dengan pengelola toko modern, teliti mengecek stok & tanggal kedaluwarsa.',
    ],
    deliverables: [
      'Laporan kunjungan gerai Modern Outlet lengkap dengan dokumentasi pajangan & status stok.',
      'Catatan pesanan ulang (RO/PO) gerai dan laporan kondisi produk di lapangan.',
    ],
    kpis: [
      pctKpi('Pencapaian Target Penjualan & Pertumbuhan Order Gerai Kelolaan', 'Nilai transaksi gerai yang dibina memenuhi target bulanan.', '(Omzet gerai kelolaan / Target omzet gerai) × 100%', 'Laporan penjualan per akun MO', 15),
      pctKpi('Kepatuhan Jadwal Kunjungan Gerai Modern Outlet', 'Seluruh gerai pada rute kunjungan terdata hadir sesuai jadwal.', '(Kunjungan gerai terlaksana / Target jadwal kunjungan) × 100%', 'Log kunjungan rute MO', 12, 'weekly'),
      pctKpi('Tingkat Ketersediaan Produk di Rak Tanpa Kosong (OSA)', 'Produk terdaftar tersedia di rak saat kunjungan tanpa kehabisan stok.', '(SKU tersedia di rak / Total SKU terdaftar di gerai) × 100%', 'Checklist kunjungan OSA MO', 9, 'weekly'),
      pctKpi('Kualitas Pajangan & Keaktifan Promosi di Gerai (Merchandising)', 'Produk tertata rapi, label harga terpasang, dan sesuai standar display.', '(Gerai memenuhi standar display / Total gerai dikunjungi) × 100%', 'Foto audit display gerai MO', 9, 'weekly'),
      pctKpi('Ketepatan Pemantauan Tanggal Kedaluwarsa (FEFO) di Gerai', 'Barang mendekati kedaluwarsa terdeteksi dan ditindaklanjuti lebih awal.', '(Temuan near-ED dilaporkan <= H-60 / Total kasus ED gerai) × 100%', 'Log pantau ED gerai MO', 6),
      pctKpi('Ketepatan Koordinasi Penerbitan PO & Tindak Lanjut Retur Gerai', 'PO terkonfirmasi ke Admin MO dan kendala pengiriman cepat dibereskan.', '(PO/retur terkoordinasi tepat waktu / Total kasus) × 100%', 'Log koordinasi Admin MO', 6, 'weekly'),
      caseKpi('Barang Kedaluwarsa Ditemukan di Rak Gerai atau Keluhan Toko', 'Menjaga kualitas produk dan reputasi perusahaan di ritel modern.', 'Jumlah temuan barang kedaluwarsa di rak atau keluhan gerai', 'Catatan evaluasi MO SPV', 3),
    ],
  },
];
