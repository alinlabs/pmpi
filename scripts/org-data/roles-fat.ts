import { caseKpi, dayKpi, pctKpi } from './kpi-presets';
import type { RoleSeedSpec } from './types';

export const ROLES_FAT: RoleSeedSpec[] = [
  {
    code: 'FAT-MGR',
    slug: 'finance-manager',
    title: 'Finance, Accounting & Tax Manager',
    departmentCode: 'FAT',
    reportsToRoleCode: 'DIR-DIR',
    hierarchyOrder: 10,
    purpose:
      'Memimpin departemen Finance, Accounting & Tax, mengendalikan likuiditas kas, persetujuan keuangan, tutup buku akuntansi, kepatuhan pajak, serta mengarahkan Admin FAT dan seluruh Supervisor FAT.',
    responsibilities: [
      'Menyupervisi Finance SPV, Accounting SPV, Tax SPV, dan membimbing langsung Admin FAT.',
      'Menyusun perencanaan arus kas, memverifikasi rencana pembayaran, dan memantau posisi piutang serta utang.',
      'Memastikan laporan keuangan bulanan dan pelaporan pajak terbit akurat tepat waktu untuk Direksi.',
    ],
    recurringActivities: [
      'Tinjauan posisi kas, proyeksi arus kas mingguan, dan daftar tagihan jatuh tempo.',
      'Penelaahan laporan keuangan bulanan dan rekonsiliasi pajak bersama tim SPV.',
    ],
    authority: [
      'Menyetujui jadwal pengeluaran kas operasional dan verifikasi akhir berkas tagihan dalam batas wewenang Direksi.',
      'Menetapkan kebijakan pengendalian internal keuangan serta persetujuan cuti dan evaluasi SPV & Admin FAT.',
    ],
    internalCoordination: [
      'Direktur (Atasan Langsung)',
      'Admin FAT, Finance SPV, Accounting SPV, Tax SPV',
      'Operation Manager, Distribution Logistic Manager, National Sales Manager, HRGA SPV',
    ],
    externalCoordination: ['Bank, auditor eksternal, konsultan pajak, dan kantor pelayanan pajak'],
    requirements: [
      'Sarjana Akuntansi/Keuangan dengan pengalaman memimpin fungsi Finance, Accounting, dan Tax.',
    ],
    deliverables: [
      'Laporan keuangan bulanan & tahunan terverifikasi.',
      'Proyeksi arus kas dan evaluasi anggaran departemen.',
      'Kepatuhan pelaporan dan pembayaran pajak.',
    ],
    kpis: [
      dayKpi('Ketepatan Waktu Penerbitan Laporan Keuangan Bulanan', 'Laporan tutup buku diterima Direksi sesuai batas tanggal.', 'Selisih hari keterlambatan dari tenggat laporan bulanan (0 = tepat waktu)', 'Kalender tutup buku FAT', 15),
      pctKpi('Akurasi Proyeksi Arus Kas Mingguan & Bulanan', 'Ketersediaan dana operasional dan pembayaran terjadwal terjaga.', '(1 - |Aktual - Proyeksi| / Proyeksi) × 100%', 'Laporan kas dan proyeksi FAT', 12),
      pctKpi('Kepatuhan Pelaporan & Penyetoran Pajak Tanpa Denda', 'Seluruh kewajiban SPT masa dan tahunan tepat waktu.', '(Kewajiban pajak lapor tepat waktu / Total kewajiban pajak) × 100%', 'Bukti penerimaan elektronik pajak', 9),
      pctKpi('Pengendalian Umur Piutang Melebihi Jatuh Tempo (>30 Hari)', 'Kolektibilitas piutang pelanggan terjaga sehat.', '(Piutang lancar / Total piutang aktif) × 100%', 'Laporan umur piutang FAT', 9),
      pctKpi('Ketepatan Verifikasi & Jadwal Pembayaran Kewajiban Usaha', 'Tidak ada keterlambatan pembayaran vendor yang lolos verifikasi.', '(Pembayaran tepat jatuh tempo / Total tagihan terverifikasi) × 100%', 'Jadwal AP dan mutasi bank', 6),
      pctKpi('Penyelesaian Penilaian Kinerja & Pembinaan Tim FAT', 'Seluruh SPV dan Admin FAT dievaluasi berkala.', '(Anggota terevaluasi tepat waktu / Total tim langsung) × 100%', 'Rekap Record KPI FAT', 6, 'quarterly'),
      caseKpi('Temuan Audit Material atau Denda Pajak Perusahaan', 'Integritas pembukuan dan kepatuhan fiskal terjaga.', 'Jumlah temuan salah saji material atau surat denda pajak', 'Laporan audit & arsip pajak', 3, 'quarterly'),
    ],
  },
  {
    code: 'FAT-ADM',
    slug: 'admin-fat',
    title: 'Admin FAT',
    departmentCode: 'FAT',
    reportsToRoleCode: 'FAT-MGR',
    hierarchyOrder: 11,
    purpose:
      'Membantu Finance Manager dalam administrasi surat-menyurat keuangan, pengarsipan dokumen bank dan audit, rekapitulasi berkas lintas unit, serta koordinasi operasional harian departemen FAT.',
    responsibilities: [
      'Mencatat dan mendistribusikan dokumen tagihan, bukti transfer, serta surat konfirmasi keuangan masuk dan keluar.',
      'Menyusun arsip terstruktur berkas kontrak pembayaran, rekening koran, dan dokumen pendukung audit untuk Finance Manager.',
      'Mendukung rekapitulasi administrasi penggajian, klaim biaya operasional, dan penjadwalan rapat internal FAT.',
    ],
    recurringActivities: [
      'Registrasi dokumen masuk ke Finance Manager dan pengecekan kelengkapan tanda tangan berkas.',
      'Pengarsipan bukti transaksi bank dan persiapan bundel laporan bulanan FAT.',
    ],
    authority: [
      'Memeriksa kelengkapan lampiran dokumen sebelum diteruskan ke Finance Manager untuk persetujuan.',
    ],
    internalCoordination: ['Finance Manager (Atasan Langsung)', 'Finance SPV', 'Accounting SPV', 'Tax SPV', 'HRGA & Operation'],
    externalCoordination: ['Kurir bank dan korespondensi administrasi pemasok/pelanggan'],
    requirements: [
      'Teliti dalam pengarsipan dokumen keuangan, terampil spreadsheet, dan menjaga kerahasiaan data.',
    ],
    deliverables: [
      'Register dokumen masuk/keluar departemen FAT.',
      'Bundel arsip keuangan siap audit dan rekap administrasi bulanan.',
    ],
    kpis: [
      pctKpi('Kelengkapan & Kerapian Pengarsipan Dokumen Keuangan', 'Seluruh bukti transaksi dan surat bank tertata mudah dicari.', '(Bundel dokumen lengkap / Total dokumen diperiksa) × 100%', 'Audit arsip bulanan FAT', 15),
      pctKpi('Kecepatan Registrasi & Distribusi Berkas Masuk ke Finance Manager', 'Dokumen tagihan dan memo diteruskan pada hari yang sama.', '(Berkas diproses hari sama / Total berkas masuk) × 100%', 'Buku register dokumen FAT', 12, 'weekly'),
      pctKpi('Akurasi Rekapitulasi Klaim & Administrasi Pengeluaran Harian', 'Rekap klaim biaya bebas salah ketik nominal.', '(Rekap tanpa revisi kesalahan hitung / Total rekap) × 100%', 'Rekap klaim administrasi FAT', 9),
      pctKpi('Ketepatan Pemeriksaan Kelengkapan Tanda Tangan Berkas Persetujuan', 'Tidak ada berkas cacat tanda tangan lolos ke arsip final.', '(Berkas lolos tanpa koreksi kelengkapan / Total berkas) × 100%', 'Daftar cek berkas FAT', 9),
      pctKpi('Ketepatan Waktu Penyiapan Bundel Rekening Koran & Dokumen Audit', 'Dokumen pendukung tersedia sebelum jadwal tutup buku.', '(Bundel siap sebelum batas waktu / Total jadwal) × 100%', 'Jadwal tutup buku bulanan', 6),
      pctKpi('Respons Administrasi Koordinasi Lintas Unit FAT', 'Permintaan salinan bukti bayar/faktur dari unit lain dilayani cepat.', '(Permintaan selesai sesuai SLA / Total permintaan) × 100%', 'Log permintaan unit lain', 6, 'weekly'),
      caseKpi('Dokumen Keuangan Hilang atau Salah Pengarsipan', 'Menjaga keamanan dan kerahasiaan arsip keuangan.', 'Jumlah kasus dokumen tidak ditemukan atau salah arsip', 'Laporan Finance Manager', 3),
    ],
  },
  {
    code: 'FAT-FIN-SPV',
    slug: 'finance-spv',
    title: 'Finance SPV',
    departmentCode: 'FAT',
    reportsToRoleCode: 'FAT-MGR',
    hierarchyOrder: 12,
    purpose:
      'Mengawasi operasional perbendaharaan (treasury), arus kas harian, penagihan piutang (AR), dan pembayaran utang (AP) agar likuiditas perusahaan terjaga serta tagihan terselesaikan tepat waktu.',
    responsibilities: [
      'Menyupervisi Account Receivable Staff dan Account Payable Staff dalam verifikasi tagihan dan rekonsiliasi bank.',
      'Memeriksa daftar rencana pembayaran mingguan serta memantau eskalasi piutang jatuh tempo bersama tim Sales.',
      'Memastikan saldo kas dan rekening bank cocok setiap hari tanpa selisih tertunda.',
    ],
    recurringActivities: [
      'Pemeriksaan rekonsiliasi mutasi bank harian dan pengajuan persetujuan pembayaran ke Finance Manager.',
      'Tinjauan daftar umur piutang (aging AR) dan jadwal jatuh tempo utang (AP) mingguan.',
    ],
    authority: [
      'Memverifikasi dan menyetujui kelayakan berkas pembayaran AP dan penyesuaian catatan penerimaan AR.',
    ],
    internalCoordination: ['Finance Manager (Atasan Langsung)', 'Account Receivable Staff', 'Account Payable Staff', 'Sales', 'Operation'],
    externalCoordination: ['Perbankan, pemasok utama, dan pelanggan terkait konfirmasi pembayaran'],
    requirements: [
      'Berpengalaman mengawasi fungsi treasury, AR/AP, rekonsiliasi bank, dan koordinasi penagihan.',
    ],
    deliverables: [
      'Laporan posisi kas/bank harian dan rencana pembayaran mingguan.',
      'Rekap umur piutang dan status penyelesaian tagihan.',
    ],
    kpis: [
      pctKpi('Ketertiban Rekonsiliasi Kas & Bank Harian Tim Finance', 'Saldo kas dan mutasi bank cocok setiap hari kerja.', '(Hari kerja terekonsiliasi tuntas / Total hari kerja) × 100%', 'Laporan rekonsiliasi bank harian', 12, 'daily'),
      pctKpi('Tingkat Kolektibilitas Piutang Jatuh Tempo (AR Collection Rate)', 'Pembayaran pelanggan tertagih sesuai target termin.', '(Total AR tertagih tepat termin / Total AR jatuh tempo) × 100%', 'Laporan aging piutang', 12),
      pctKpi('Ketepatan Jadwal Pembayaran Utang Usaha (AP)', 'Tagihan vendor lengkap dibayar sesuai tanggal jatuh tempo.', '(AP dibayar tepat waktu / Total AP jatuh tempo) × 100%', 'Jadwal pembayaran AP', 9),
      pctKpi('Akurasi Rencana Pembayaran Mingguan Tanpa Revisi Mendadak', 'Pengajuan dana mingguan sesuai kebutuhan operasional aktual.', '(Rencana bayar tanpa koreksi besar / Total minggu) × 100%', 'Rencana pembayaran mingguan', 9, 'weekly'),
      pctKpi('Kecepatan Penyelesaian Konfirmasi Transfer & Selisih Setoran', 'Transaksi gantung bank diselesaikan maksimal 2 hari kerja.', '(Selisih selesai <= 2 hari / Total item gantung bank) × 100%', 'Log rekonsiliasi bank', 6, 'weekly'),
      pctKpi('Kelengkapan Pembinaan & Evaluasi Staf AR/AP', 'Staf di bawah pengawasan dievaluasi sesuai jadwal.', '(Staf terevaluasi tepat waktu / Total staf AR & AP) × 100%', 'Catatan evaluasi Finance SPV', 6, 'quarterly'),
      caseKpi('Kesalahan Transfer Pembayaran atau Denda Keterlambatan Bank/Vendor', 'Menjaga akurasi transaksi perbankan.', 'Jumlah kasus salah bayar atau denda keterlambatan', 'Log insiden keuangan', 6),
    ],
  },
  {
    code: 'FAT-AR',
    slug: 'account-receivable-staff',
    title: 'Account Receivable Staff',
    departmentCode: 'FAT',
    reportsToRoleCode: 'FAT-FIN-SPV',
    hierarchyOrder: 13,
    purpose:
      'Mengelola penerbitan tagihan pelanggan, pencatatan pelunasan piutang, pemantauan umur piutang, dan penagihan aktif bersama tim penjualan.',
    responsibilities: [
      'Memeriksa kesesuaian faktur penjualan terhadap surat jalan bertanda tangan dan syarat termin pelanggan.',
      'Mencatat pelunasan transfer/giro pelanggan ke mutasi bank serta memperbarui kartu piutang setiap hari.',
      'Mengirimkan pengingat tagihan sebelum jatuh tempo dan melaporkan tunggakan ke Finance SPV serta tim Sales.',
    ],
    recurringActivities: [
      'Pencocokan bukti transfer masuk pelanggan dengan faktur terbuka harian.',
      'Pembaruan daftar umur piutang (aging AR) dan pengiriman rekening koran pelanggan.',
    ],
    authority: [
      'Menunda pengajuan batas kredit pelanggan baru/tambahan apabila masih terdapat tunggakan jatuh tempo melewati batas.',
    ],
    internalCoordination: ['Finance SPV (Atasan Langsung)', 'Account Payable Staff', 'Accounting Staff', 'Sales & Operation'],
    externalCoordination: ['Bagian keuangan pelanggan untuk konfirmasi faktur, tukar faktur, dan pelunasan'],
    requirements: [
      'Teliti dengan angka faktur, memahami administrasi piutang dan rekonsiliasi setoran pelanggan.',
    ],
    deliverables: [
      'Daftar umur piutang harian/mingguan yang mutakhir.',
      'Catatan pelunasan dan berita acara konfirmasi saldo piutang pelanggan.',
    ],
    kpis: [
      pctKpi('Ketepatan Waktu Penerbitan & Pengiriman Faktur Tagihan', 'Faktur terbit dan dikirim setelah bukti kirim lengkap diterima.', '(Faktur terbit sesuai SLA / Total pengiriman bertagihan) × 100%', 'Register faktur AR', 12, 'weekly'),
      pctKpi('Kecepatan Pencatatan Pelunasan Pelanggan (AR Clearing)', 'Pembayaran masuk tercatat pada hari transaksi yang sama.', '(Setoran tercatat di hari sama / Total setoran masuk) × 100%', 'Mutasi bank & buku AR', 12, 'daily'),
      pctKpi('Kepatuhan Pengiriman Pengingat Jatuh Tempo Pelanggan', 'Pengingat dikirim rutin sebelum dan saat tanggal jatuh tempo.', '(Akun jatuh tempo terkonfirmasi / Total akun jatuh tempo) × 100%', 'Log penagihan AR', 9, 'weekly'),
      pctKpi('Akurasi Rekonsiliasi Saldo Piutang vs Buku Besar Akuntansi', 'Saldo kartu piutang cocok dengan catatan Accounting.', '(Periode tanpa selisih AR-GL / Total tutup buku bulanan) × 100%', 'Berita acara rekonsiliasi bulanan', 9),
      pctKpi('Kecepatan Tindak Lanjut Selisih Bayar atau Potongan Klaim Pelanggan', 'Selisih transfer atau potongan retur diklarifikasi dengan Sales/Operation.', '(Kasus selisih selesai tepat SLA / Total kasus selisih) × 100%', 'Daftar selisih AR', 6),
      pctKpi('Kelengkapan Berkas Tukar Faktur & Tanda Terima Pelanggan', 'Faktur tersimpan lengkap dengan bukti terima pelanggan.', '(Berkas tagihan lengkap / Total faktur diterbitkan) × 100%', 'Arsip tukar faktur AR', 6),
      caseKpi('Kesalahan Nominal Penagihan atau Salah Alokasi Pembayaran Pelanggan', 'Menjaga keakuratan saldo piutang tiap pelanggan.', 'Jumlah koreksi salah catat pelunasan atau faktur', 'Log koreksi AR', 6),
    ],
  },
  {
    code: 'FAT-AP',
    slug: 'account-payable-staff',
    title: 'Account Payable Staff',
    departmentCode: 'FAT',
    reportsToRoleCode: 'FAT-FIN-SPV',
    hierarchyOrder: 14,
    purpose:
      'Memverifikasi tagihan pemasok dan biaya operasional, menyiapkan jadwal pembayaran utang usaha, serta mengarsipkan bukti pelunasan secara lengkap.',
    responsibilities: [
      'Melakukan pencocokan tiga pihak (faktur pemasok, PO, dan bukti penerimaan barang/jasa) sebelum memproses pembayaran.',
      'Menyusun daftar utang usaha jatuh tempo dan menyiapkan draf pembayaran untuk diperiksa Finance SPV.',
      'Mencatat pembayaran utang ke sistem keuangan serta mengirimkan bukti transfer ke pemasok terkait.',
    ],
    recurringActivities: [
      'Pemeriksaan berkas tagihan masuk dari pemasok, logistik, dan unit operasional.',
      'Pembaruan jadwal pembayaran mingguan dan pengarsipan bukti transfer bank.',
    ],
    authority: [
      'Mengembalikan tagihan pemasok atau klaim internal yang tidak dilengkapi bukti penerimaan atau faktur pajak.',
    ],
    internalCoordination: ['Finance SPV (Atasan Langsung)', 'Account Receivable Staff', 'Tax Staff', 'Distribution Logistic & Operation'],
    externalCoordination: ['Pemasok barang, vendor jasa, ekspedisi, dan pihak bank'],
    requirements: [
      'Cermat dalam verifikasi dokumen 3-way matching, pajak potongan dasar, dan jadwal jatuh tempo.',
    ],
    deliverables: [
      'Daftar verifikasi tagihan pemasok dan jadwal pembayaran AP.',
      'Arsip bukti pembayaran utang usaha terverifikasi.',
    ],
    kpis: [
      pctKpi('Akurasi Verifikasi Tagihan Tiga Pihak (Invoice, PO, Terima Barang)', 'Tagihan yang diproses bebas dari selisih harga/kuantitas.', '(Tagihan lolos tanpa koreksi ulang / Total tagihan masuk) × 100%', 'Register verifikasi AP', 15),
      pctKpi('Ketepatan Penjadwalan Pembayaran Utang Sesuai Termin', 'Tagihan lengkap dibayar tepat waktu tanpa melewati jatuh tempo.', '(Tagihan terbayar tepat waktu / Total tagihan lengkap) × 100%', 'Daftar umur utang AP', 12, 'weekly'),
      pctKpi('Kecepatan Pencatatan & Pengiriman Bukti Pembayaran', 'Bukti transfer dicatat dan dikirim ke vendor maksimal H+1.', '(Pembayaran tercatat & terkirim <= H+1 / Total pembayaran) × 100%', 'Log bukti transfer AP', 9, 'weekly'),
      pctKpi('Akurasi Rekonsiliasi Saldo Utang Usaha vs Buku Besar', 'Saldo kartu utang sesuai dengan catatan Accounting.', '(Bulan tanpa selisih AP-GL / Total bulan berjalan) × 100%', 'Rekonsiliasi AP bulanan', 9),
      pctKpi('Kelengkapan Faktur Pajak & Bukti Potong dalam Berkas AP', 'Setiap tagihan jasa/barang kena pajak dilengkapi dokumen fiskal.', '(Berkas lengkap pajak / Total tagihan kena pajak) × 100%', 'Daftar cek berkas AP-Tax', 6),
      pctKpi('Kecepatan Pengembalian & Klarifikasi Berkas Vendor Tidak Lengkap', 'Vendor mendapat pemberitahuan kekurangan berkas dengan cepat.', '(Klarifikasi disampaikan <= 2 hari / Total berkas kurang) × 100%', 'Log penerimaan tagihan', 6, 'weekly'),
      caseKpi('Pembayaran Ganda (Double Payment) atau Salah Rekening Tujuan', 'Mencegah kesalahan transfer dana perusahaan.', 'Jumlah kasus pembayaran ganda atau salah tujuan', 'Laporan audit bank & AP', 3),
    ],
  },
  {
    code: 'FAT-ACC-SPV',
    slug: 'accounting-spv',
    title: 'Accounting SPV',
    departmentCode: 'FAT',
    reportsToRoleCode: 'FAT-MGR',
    hierarchyOrder: 15,
    purpose:
      'Mengawasi proses pencatatan jurnal akuntansi, rekonsiliasi akun neraca, penilaian persediaan, serta penyusunan laporan keuangan bulanan dan tahunan secara akurat.',
    responsibilities: [
      'Menyupervisi Accounting Staff dalam penjurnalan transaksi kas, bank, piutang, utang, aset tetap, dan persediaan.',
      'Melakukan review buku besar, jurnal penyesuaian, penyusutan aset, serta rekonsiliasi stok gudang bersama Distribution Logistic.',
      'Menyusun draf laporan laba rugi, neraca, dan arus kas untuk ditinjau Finance Manager.',
    ],
    recurringActivities: [
      'Pemeriksaan jurnal harian dan validitas pos akun biaya maupun pendapatan.',
      'Pelaksanaan proses tutup buku bulanan dan penyiapan jadwal audit tahunan.',
    ],
    authority: [
      'Menyetujui jurnal penyesuaian rutin dan menetapkan pembakuan kode akun transaksi sesuai standar akuntansi.',
    ],
    internalCoordination: ['Finance Manager (Atasan Langsung)', 'Accounting Staff', 'Finance SPV', 'Tax SPV', 'Distribution Logistic SPV'],
    externalCoordination: ['Auditor eksternal dan tim verifikasi pembukuan'],
    requirements: [
      'Memahami PSAK, siklus akuntansi penuh, pengendalian akun persediaan/HPP, dan penyusunan laporan keuangan.',
    ],
    deliverables: [
      'Laporan neraca, laba rugi, dan rincian akun neraca bulanan.',
      'Berita acara rekonsiliasi persediaan dan aset tetap.',
    ],
    kpis: [
      dayKpi('Ketepatan Jadwal Penyelesaian Tutup Buku Akuntansi Bulanan', 'Draf laporan keuangan tersedia tepat tanggal cut-off.', 'Hari keterlambatan dari jadwal tutup buku internal (0 = tepat waktu)', 'Kalender tutup buku Accounting', 15),
      pctKpi('Akurasi Rekonsiliasi Akun Neraca (Kas, AR, AP, Persediaan, Aset)', 'Seluruh akun neraca didukung rincian saldo yang cocok.', '(Akun neraca terekonsiliasi bersih / Total akun neraca utama) × 100%', 'Kertas kerja tutup buku', 12),
      pctKpi('Kepatuhan Peninjauan & Persetujuan Jurnal Harian Tepat Waktu', 'Jurnal transaksi operasional diverifikasi rutin setiap minggu.', '(Minggu tanpa tunggakan review jurnal / Total minggu) × 100%', 'Log review jurnal sistem', 9, 'weekly'),
      pctKpi('Akurasi Pencatatan Nilai Persediaan & HPP Bersama Logistik', 'Selisih stok opname dan mutasi tercatat rapi dengan persetujuan.', '(Periode rekonsiliasi stok selesai tuntas / Total siklus opname) × 100%', 'Berita acara opname LOG-FAT', 9, 'quarterly'),
      pctKpi('Kualitas Kesiapan Data Audit & Permintaan Klarifikasi Auditor', 'Permintaan data audit terpenuhi lengkap dan tepat jadwal.', '(Dokumen audit tersedia sesuai tenggat / Total permintaan) × 100%', 'Daftar permintaan audit (PBC)', 6, 'annual'),
      pctKpi('Pelaksanaan Pembinaan & Evaluasi Accounting Staff', 'Kinerja staf akuntansi dipantau dan dibina teratur.', '(Sesi evaluasi terlaksana tepat waktu / Total periode) × 100%', 'Catatan evaluasi Accounting SPV', 6, 'quarterly'),
      caseKpi('Temuan Koreksi Jurnal Material Setelah Laporan Terbit', 'Menjaga akurasi laporan manajemen.', 'Jumlah jurnal koreksi material pasca-tutup buku', 'Log revisi laporan keuangan', 3),
    ],
  },
  {
    code: 'FAT-ACC',
    slug: 'accounting-staff',
    title: 'Accounting Staff',
    departmentCode: 'FAT',
    reportsToRoleCode: 'FAT-ACC-SPV',
    hierarchyOrder: 16,
    purpose:
      'Melaksanakan penjurnalan transaksi keuangan harian, pencatatan mutasi persediaan dan aset tetap, serta penyusunan kertas kerja pendukung laporan keuangan bulanan.',
    responsibilities: [
      'Membukukan jurnal kas/bank, pembelian, penjualan, biaya operasional, dan penyusutan aset tetap setiap hari.',
      'Membantu rekonsiliasi kartu utang, kartu piutang, stok barang, dan uang muka operasional.',
      'Menyiapkan lampiran rincian pos akun untuk keperluan tutup buku Accounting SPV.',
    ],
    recurringActivities: [
      'Input dan verifikasi bukti jurnal transaksi harian.',
      'Pencocokan mutasi persediaan dari logistik terhadap pencatatan biaya pokok penjualan.',
    ],
    authority: [
      'Meminta klarifikasi bukti transaksi yang pos biayanya belum jelas sebelum dijurnal.',
    ],
    internalCoordination: ['Accounting SPV (Atasan Langsung)', 'Account Receivable Staff', 'Account Payable Staff', 'Tax Staff', 'Distribution Logistic Staff'],
    externalCoordination: ['Auditor (saat permintaan dokumen pendukung di bawah arahan SPV)'],
    requirements: [
      'Menguasai dasar pembukuan debit-kredit, rekonsiliasi akun, dan pengoperasian software akuntansi/spreadsheet.',
    ],
    deliverables: [
      'Buku jurnal harian yang lengkap dan terverifikasi.',
      'Kertas kerja rincian aset tetap, biaya dibayar di muka, dan rekonsiliasi akun.',
    ],
    kpis: [
      pctKpi('Ketepatan Waktu Penjurnalan Transaksi Keuangan Harian', 'Transaksi harian dibukukan tidak tertunda melewati H+1.', '(Transaksi terjurnal tepat waktu / Total transaksi masuk) × 100%', 'Log penjurnalan sistem', 12, 'daily'),
      pctKpi('Akurasi Pengkodean Akun (Chart of Accounts) pada Jurnal', 'Pembebanan pos akun biaya dan aset sesuai standar.', '(Jurnal tanpa koreksi pos akun / Total jurnal diperiksa) × 100%', 'Catatan review Accounting SPV', 12),
      pctKpi('Ketepatan Penyiapan Kertas Kerja Aset Tetap & Akrual Bulanan', 'Daftar penyusutan dan biaya akrual siap sebelum tanggal cut-off.', '(Kertas kerja siap tepat jadwal / Total jadwal tutup buku) × 100%', 'Checklist tutup buku bulanan', 9),
      pctKpi('Akurasi Pencatatan Rekonsiliasi Kas Kecil & Uang Muka', 'Seluruh bukti kas kecil dan uang muka terekonsiliasi bersih.', '(Periode tanpa selisih gantung kas kecil / Total bulan) × 100%', 'Buku kas kecil & uang muka', 9),
      pctKpi('Kelengkapan Bukti Pendukung pada Setiap Bundel Jurnal', 'Setiap nomor jurnal memiliki bukti transaksi asli terlampir.', '(Jurnal berbukti lengkap / Total sampel audit jurnal) × 100%', 'Audit arsip jurnal bulanan', 6),
      pctKpi('Dukungan Rekonsiliasi Mutasi Persediaan Harian/Bulanan', 'Data pembukuan stok selaras dengan laporan mutasi logistik.', '(Bulan selaras tanpa selisih tak terjelaskan / Total bulan) × 100%', 'Laporan stok LOG vs GL', 6),
      caseKpi('Salah Input Nominal atau Duplikasi Pembukuan Jurnal', 'Menjaga kebersihan dan keandalan buku besar.', 'Jumlah kesalahan input nominal atau duplikasi jurnal', 'Log koreksi Accounting SPV', 6),
    ],
  },
  {
    code: 'FAT-TAX-SPV',
    slug: 'tax-spv',
    title: 'Tax SPV',
    departmentCode: 'FAT',
    reportsToRoleCode: 'FAT-MGR',
    hierarchyOrder: 17,
    purpose:
      'Memastikan kepatuhan perpajakan perusahaan melalui perencanaan pajak yang sesuai regulasi, verifikasi perhitungan PPN/PPh, rekonsiliasi pajak, serta pengawasan pelaporan SPT tepat waktu.',
    responsibilities: [
      'Menyupervisi Tax Staff dalam penerbitan faktur pajak keluaran, pengkreditan pajak masukan, dan pembuatan bukti potong PPh.',
      'Melakukan rekonsiliasi bulanan antara omzet penjualan/biaya di pembukuan akuntansi dengan laporan SPT PPN dan PPh.',
      'Menangani klarifikasi atau korespondensi resmi perpajakan (SP2DK/pemeriksaan) bersama Finance Manager.',
    ],
    recurringActivities: [
      'Review perhitungan PPN dan PPh Masa sebelum penyetoran dan pelaporan e-Filing/Coretax.',
      'Pemutakhiran pemahaman perubahan peraturan perpajakan terkini.',
    ],
    authority: [
      'Menyetujui finalisasi perhitungan dan penyampaian SPT Masa setelah peninjauan bersama Finance Manager.',
    ],
    internalCoordination: ['Finance Manager (Atasan Langsung)', 'Tax Staff', 'Accounting SPV', 'Finance SPV', 'Legal SPV'],
    externalCoordination: ['Kantor Pelayanan Pajak (KPP) dan konsultan pajak resmi'],
    requirements: [
      'Memiliki sertifikat Brevet A/B dan pengalaman menyupervisi kepatuhan PPN, PPh 21/23/4(2)/25/29.',
    ],
    deliverables: [
      'Laporan rekonsiliasi fiskal dan SPT Masa PPN & PPh tervalidasi.',
      'Evaluasi kepatuhan pajak dan tindak lanjut surat imbauan pajak.',
    ],
    kpis: [
      pctKpi('Ketepatan Waktu Pelaporan & Penyetoran Seluruh SPT Pajak', 'SPT PPN, PPh 21, 23, dan 4(2) dilaporkan sebelum batas waktu UU.', '(SPT tepat waktu / Total SPT wajib lapor) × 100%', 'Arsip BPE & NTPN pajak', 15),
      pctKpi('Akurasi Rekonsiliasi Omzet & Biaya Pembukuan vs SPT Pajak', 'Tidak ada selisih tak terjelaskan antara pembukuan dan SPT.', '(Bulan terekonsiliasi bersih / Total bulan berjalan) × 100%', 'Kertas kerja ekualisasi pajak', 12),
      pctKpi('Optimalisasi Pengkreditan Faktur Pajak Masukan Sah', 'Seluruh faktur pajak masukan yang memenuhi syarat dikreditkan.', '(Faktur masukan sah terkreditkan / Total faktur masukan sah) × 100%', 'Rekap faktur pajak masukan', 9),
      pctKpi('Kecepatan Tindak Lanjut Klarifikasi atau Surat Imbauan Pajak', 'Respons surat kantor pajak disiapkan dalam tenggat resmi.', '(Klarifikasi dijawab tepat tenggat / Total surat diterima) × 100%', 'Register korespondensi KPP', 9),
      pctKpi('Kepatuhan Penerapan Tarif Pemotongan PPh pada Transaksi Jasa/Sewa', 'Transaksi objek PPh dipotong sesuai ketentuan terbaru.', '(Transaksi terpotong tepat tarif / Total transaksi objek PPh) × 100%', 'Sampel audit bukti potong', 6),
      pctKpi('Pembinaan & Evaluasi Ketelitian Tax Staff', 'Tax Staff dibina dan dievaluasi secara berkala.', '(Evaluasi terlaksana tepat jadwal / Total periode) × 100%', 'Catatan evaluasi Tax SPV', 6, 'quarterly'),
      caseKpi('Sanksi Administrasi atau Denda Keterlambatan Pajak', 'Nihil denda akibat kelalaian lapor atau setor.', 'Jumlah surat tagihan denda/bunga pajak akibat kelalaian', 'Arsip STP pajak perusahaan', 3),
    ],
  },
  {
    code: 'FAT-TAX',
    slug: 'tax-staff',
    title: 'Tax Staff',
    departmentCode: 'FAT',
    reportsToRoleCode: 'FAT-MGR',
    hierarchyOrder: 18,
    purpose:
      'Melaksanakan administrasi faktur pajak keluaran/masukan, perhitungan potongan PPh, penyiapan ID Billing, dan pengarsipan dokumen perpajakan harian dan bulanan.',
    responsibilities: [
      'Menerbitkan faktur pajak keluaran atas transaksi penjualan secara akurat sesuai data NPWP dan DPP.',
      'Memeriksa kelengkapan faktur pajak masukan dari pemasok serta membuat bukti potong PPh 21, 23, dan 4(2).',
      'Menyiapkan kode billing pembayaran pajak dan mengarsipkan bukti setor (NTPN) serta bukti lapor (BPE).',
    ],
    recurringActivities: [
      'Unggah dan validasi faktur pajak keluaran harian serta verifikasi faktur masukan.',
      'Kompilasi daftar pemotongan PPh bulanan untuk ditinjau Tax SPV.',
    ],
    authority: [
      'Menahan penerbitan faktur pajak atau berkas tagihan apabila data identitas NPWP lawan transaksi belum valid.',
    ],
    internalCoordination: ['Finance, Accounting & Tax Manager (Atasan Langsung sementara)', 'Account Receivable Staff', 'Account Payable Staff', 'Accounting Staff'],
    externalCoordination: ['Lawan transaksi (pelanggan & pemasok) terkait pertukaran faktur pajak dan bukti potong'],
    requirements: [
      'Memahami aplikasi perpajakan (e-Faktur/Coretax, e-Bupot), teliti data NPWP/nominal, dan disiplin tenggat.',
    ],
    deliverables: [
      'Faktur pajak keluaran dan bukti potong PPh terbit tepat waktu.',
      'Arsip digital dan fisik faktur pajak, NTPN, serta BPE bulanan.',
    ],
    kpis: [
      pctKpi('Ketepatan Waktu Penerbitan Faktur Pajak Keluaran', 'Faktur pajak dibuat sesuai tanggal transaksi penyerahan barang/faktur.', '(Faktur pajak terbit tepat waktu / Total faktur wajib pajak) × 100%', 'Register e-Faktur keluaran', 15, 'weekly'),
      pctKpi('Akurasi Input Data NPWP, DPP, & PPN pada Faktur/Bukti Potong', 'Nihil faktur pengganti atau pembatalan karena salah ketik.', '(Dokumen pajak tanpa pembatalan salah ketik / Total terbit) × 100%', 'Log faktur pengganti/batal', 12),
      pctKpi('Ketepatan Verifikasi Kelengkapan Faktur Pajak Masukan Vendor', 'Faktur masukan dipastikan sah dan terbaca sebelum pembayaran.', '(Faktur masukan tervalidasi / Total faktur masukan diterima) × 100%', 'Rekap verifikasi AP-Tax', 9),
      pctKpi('Ketepatan Waktu Penyiapan Kode Billing Sebelum Tanggal Jatuh Tempo', 'Billing siap minimal H-2 sebelum batas penyetoran.', '(Billing siap tepat waktu / Total jenis pajak bulanan) × 100%', 'Kalender setor pajak', 9),
      pctKpi('Kecepatan Pengiriman Bukti Potong PPh ke Pemasok/Mitra', 'Bukti potong terkirim rutin setelah pelaporan masa selesai.', '(Bukti potong terkirim tepat waktu / Total bukti potong) × 100%', 'Log pengiriman bukti potong', 6),
      pctKpi('Kelengkapan Arsip NTPN, BPE, & Kertas Kerja Pajak Bulanan', 'Seluruh bukti setor dan lapor terarsip rapi tiap bulan.', '(Bulan berarsip lengkap / Total bulan berjalan) × 100%', 'Checklist arsip pajak', 6),
      caseKpi('Faktur Pajak Cacat atau Ditolak akibat Kelalaian Validasi', 'Menjaga keabsahan administrasi faktur pajak.', 'Jumlah faktur pajak ditolak/kedaluwarsa karena kelalaian', 'Laporan koreksi Tax SPV', 3),
    ],
  },
];
