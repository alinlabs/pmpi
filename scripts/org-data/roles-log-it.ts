import { caseKpi, pctKpi } from './kpi-presets';
import type { RoleSeedSpec } from './types';

export const ROLES_LOG_IT: RoleSeedSpec[] = [
  {
    code: 'LOG-MGR',
    slug: 'distribution-logistic-manager',
    title: 'Distribution Logistic Manager',
    departmentCode: 'LOG',
    reportsToRoleCode: 'DIR-DIR',
    hierarchyOrder: 19,
    purpose:
      'Memimpin strategi dan operasional gudang serta distribusi barang perusahaan, memastikan akurasi persediaan, efisiensi rute armada, biaya logistik terkendali, dan ketepatan pengiriman.',
    responsibilities: [
      'Menyupervisi Distribution Logistic SPV serta mengevaluasi kapasitas gudang dan armada pengiriman.',
      'Menetapkan kebijakan tata letak gudang, prosedur FEFO/FIFO, stok opname berkala, dan SLA pengiriman.',
      'Mengendalikan biaya operasional logistik (BBM, perawatan truk, ekspedisi mitra) serta koordinasi lintas divisi.',
    ],
    recurringActivities: [
      'Tinjauan laporan ketepatan pengiriman (OTIF), produktivitas armada, dan selisih stok mingguan.',
      'Evaluasi biaya logistik dan kesiapan distribusi untuk proyeksi permintaan Sales & Operation.',
    ],
    authority: [
      'Menyetujui jadwal pengiriman prioritas, penyesuaian kapasitas armada, serta berita acara selisih stok sebelum ke FAT.',
    ],
    internalCoordination: [
      'Direktur (Atasan Langsung)',
      'Distribution Logistic SPV',
      'Operation Manager',
      'National Sales Manager',
      'Finance Manager',
    ],
    externalCoordination: ['Ekspedisi rekanan, karoseri/bengkel armada truk, dan prinsipal'],
    requirements: [
      'Pengalaman manajerial gudang distribusi FMCG/ritel, manajemen armada, dan pengendalian biaya logistik.',
    ],
    deliverables: [
      'Laporan kinerja distribusi (OTIF), akurasi stok, dan efisiensi biaya logistik bulanan.',
      'Rencana kapasitas gudang dan armada.',
    ],
    kpis: [
      pctKpi('Ketepatan Pengiriman Penuh & Tepat Waktu (OTIF)', 'Pesanan pelanggan terkirim lengkap sesuai jadwal SLA.', '(Pengiriman tepat waktu & lengkap / Total pengiriman) × 100%', 'Laporan OTIF distribusi', 15),
      pctKpi('Akurasi Persediaan Fisik vs Sistem pada Stok Opname', 'Selisih stok gudang terjaga minimal.', '(Nilai item cocok / Total nilai persediaan opname) × 100%', 'Berita acara stok opname', 12, 'quarterly'),
      pctKpi('Efisiensi Rasio Biaya Logistik terhadap Nilai Penjualan', 'Biaya armada, BBM, dan ekspedisi berada dalam pagu anggaran.', '(Anggaran logistik / Realisasi biaya logistik) × 100%', 'Laporan biaya logistik FAT-LOG', 9),
      pctKpi('Tingkat Utilisasi Kapasitas Armada Pengiriman', 'Rute dan muatan truk teroptimasi setiap hari.', '(Kapasitas muat terpakai / Kapasitas siap operasi) × 100%', 'Rekap muat armada harian', 9, 'weekly'),
      pctKpi('Tingkat Barang Rusak atau Kadaluwarsa di Gudang (Shrinkage)', 'Kualitas penyimpanan dan rotasi stok FEFO/FIFO terjaga.', '(1 - Nilai rusak/selisih / Total nilai stok) × 100%', 'Laporan penyusutan barang', 6),
      pctKpi('Penyelesaian Pembinaan & Evaluasi Tim Logistik', 'SPV dan personel logistik dievaluasi berkala.', '(Evaluasi terlaksana tepat jadwal / Total periode) × 100%', 'Rekap Record KPI LOG', 6, 'quarterly'),
      caseKpi('Kecelakaan Kerja Gudang atau Armada Berat', 'Keselamatan kerja gudang dan pengiriman tetap terjaga.', 'Jumlah insiden keselamatan kerja serius di area logistik', 'Log K3 logistik & HRGA', 3),
    ],
  },
  {
    code: 'LOG-SPV',
    slug: 'distribution-logistic-spv',
    title: 'Distribution Logistic SPV',
    departmentCode: 'LOG',
    reportsToRoleCode: 'LOG-MGR',
    hierarchyOrder: 20,
    purpose:
      'Mengkoordinasikan pelaksanaan operasional harian gudang dan armada meliputi penerimaan barang, penyiapan pesanan, pemeriksaan Checker, muat barang Helper, dan rute pengiriman Truck Driver.',
    responsibilities: [
      'Menyupervisi Distribution Logistic Staff, Truck Driver, Helper, dan Checker dalam shift harian.',
      'Mengatur pembagian rute pengiriman harian, jadwal bongkar muat, dan verifikasi surat jalan.',
      'Memimpin pelaksanaan cycle count dan stok opname serta memastikan area gudang aman dan rapi.',
    ],
    recurringActivities: [
      'Briefing pagi rute kirim dan daftar prioritas pesanan bersama Checker, Helper, dan Driver.',
      'Rekonsiliasi surat jalan kembali dan catatan selisih atau retur bersama Operation.',
    ],
    authority: [
      'Menentukan penugasan rute armada harian dan menolak keluar masuk barang tanpa dokumen surat jalan sah.',
    ],
    internalCoordination: [
      'Distribution Logistic Manager (Atasan Langsung)',
      'Distribution Logistic Staff, Truck Driver, Helper, Checker',
      'Operation SPV',
      'Accounting SPV',
    ],
    externalCoordination: ['Sopir ekspedisi mitra, gudang penerima pelanggan, dan pihak bengkel armada'],
    requirements: [
      'Memahami tata kelola gudang FIFO/FEFO, penjadwalan armada, serta kepemimpinan tim lapangan.',
    ],
    deliverables: [
      'Jadwal pengiriman harian dan daftar penugasan tim gudang/armada.',
      'Rekap pengiriman harian, hasil cycle count, dan berita acara opname.',
    ],
    kpis: [
      pctKpi('Ketepatan Keberangkatan Armada Pengiriman Pagi Sesuai Jadwal', 'Armada berangkat sesuai jam cut-off agar pengiriman tuntas.', '(Armada berangkat tepat jam / Total jadwal rute) × 100%', 'Log gate keberangkatan gudang', 12, 'daily'),
      pctKpi('Kepatuhan Penyelesaian Pengiriman Harian Tanpa Tertunda', 'Order terjadwal hari itu selesai dikirim kecuali kendala sah.', '(Order terkirim sesuai jadwal / Total order terjadwal) × 100%', 'Rekap surat jalan kembali', 12, 'weekly'),
      pctKpi('Akurasi Hasil Cycle Count & Stok Opname Tim Gudang', 'Catatan kartu/sistem stok selaras dengan jumlah fisik rak.', '(SKU cocok 100% / Total SKU dihitung) × 100%', 'Log cycle count mingguan', 12, 'weekly'),
      pctKpi('Kecepatan Proses Penerimaan & Penataan Barang Masuk Gudang', 'Barang datang diperiksa dan masuk rak pada hari yang sama.', '(Penerimaan tertata hari sama / Total kedatangan) × 100%', 'Register penerimaan gudang', 9, 'weekly'),
      pctKpi('Kepatuhan K3 & Kerapian Area Gudang (5R)', 'Jalur forklift, palet, dan APAR selalu bebas hambatan.', '(Inspeksi 5R memenuhi standar / Total inspeksi) × 100%', 'Daftar cek 5R gudang', 6, 'weekly'),
      pctKpi('Kelengkapan Penilaian & Briefing Tim Lapangan', 'Staf, Checker, Helper, dan Driver terbina teratur.', '(Sesi evaluasi terlaksana / Total jadwal) × 100%', 'Catatan evaluasi LOG SPV', 6, 'quarterly'),
      caseKpi('Kesalahan Muat atau Surat Jalan Kembali Tidak Lengkap', 'Mencegah salah kirim barang dan hilangnya bukti terima.', 'Jumlah kasus salah kirim atau surat jalan tanpa tanda terima', 'Log retur & selisih kirim', 3),
    ],
  },
  {
    code: 'LOG-STF',
    slug: 'distribution-logistic-staff',
    title: 'Distribution Logistic Staff',
    departmentCode: 'LOG',
    reportsToRoleCode: 'LOG-SPV',
    hierarchyOrder: 21,
    purpose:
      'Melaksanakan administrasi persediaan gudang, penerbitan surat jalan dan dokumen mutasi stok, pencatatan barang masuk/keluar, serta pelaporan administrasi distribusi harian.',
    responsibilities: [
      'Memproses pencatatan penerimaan barang dari pemasok dan pengeluaran barang sesuai order dari Operation.',
      'Menerbitkan surat jalan, picking list, dan memperbarui mutasi kartu/sistem stok secara real-time.',
      'Merekap surat jalan yang kembali bertanda tangan pelanggan serta menyiapkan laporan stok harian.',
    ],
    recurringActivities: [
      'Input transaksi masuk/keluar gudang dan rekonsiliasi data picking vs stok.',
      'Pengarsipan surat jalan kembali, berita acara selisih, dan dokumen klaim logistik.',
    ],
    authority: [
      'Menahan penerbitan surat jalan apabila order belum divalidasi Operation atau stok fisik belum terkonfirmasi Checker.',
    ],
    internalCoordination: ['Distribution Logistic SPV (Atasan Langsung)', 'Checker', 'Truck Driver', 'Admin Operation', 'Accounting Staff'],
    externalCoordination: ['Administrasi ekspedisi rekanan dan bagian penerimaan pelanggan saat konfirmasi surat jalan'],
    requirements: [
      'Menguasai administrasi gudang, spreadsheet/sistem persediaan, dan teliti terhadap nomor batch/kuantitas.',
    ],
    deliverables: [
      'Surat jalan, picking list, dan mutasi stok harian yang akurat.',
      'Arsip surat jalan bertanda tangan pelanggan untuk penagihan AR.',
    ],
    kpis: [
      pctKpi('Kecepatan Input Mutasi Barang Masuk & Keluar di Sistem', 'Seluruh mutasi dicatat pada hari transaksi yang sama.', '(Transaksi terinput hari sama / Total transaksi gudang) × 100%', 'Log transaksi sistem stok', 15, 'daily'),
      pctKpi('Akurasi Kesesuaian Dokumen Surat Jalan vs Picking List', 'Tidak ada salah ketik item, jumlah, atau alamat kirim.', '(Surat jalan bebas koreksi / Total surat jalan terbit) × 100%', 'Register surat jalan gudang', 12, 'weekly'),
      pctKpi('Ketepatan Penyerahan Surat Jalan Bertanda Tangan ke Admin/AR', 'Surat jalan kembali diserahkan tepat waktu agar faktur segera terbit.', '(Surat jalan diserah <= H+1 / Total pengiriman selesai) × 100%', 'Serah terima surat jalan ke AR', 9, 'weekly'),
      pctKpi('Akurasi Rekonsiliasi Laporan Stok Harian vs Hasil Cycle Count', 'Selisih catatan sistem terhadap fisik ditelusuri tuntas.', '(Hari kerja tanpa selisih tak terjelaskan / Total hari kerja) × 100%', 'Laporan rekonsiliasi stok', 9, 'weekly'),
      pctKpi('Kelengkapan Dokumen Penerimaan Barang & Berita Acara Selisih', 'Setiap kedatangan barang dilengkapi dokumen sah.', '(Penerimaan berdokumen lengkap / Total penerimaan) × 100%', 'Arsip penerimaan gudang', 6),
      pctKpi('Ketepatan Pembaruan Daftar Stok Mendekati Kedaluwarsa (FEFO)', 'Laporan stok near-expiry dilaporkan berkala ke SPV/Operation.', '(Laporan FEFO terbit sesuai jadwal / Total jadwal bulanan) × 100%', 'Laporan pantau kadaluwarsa', 6),
      caseKpi('Kehilangan Surat Jalan Asli atau Salah Input Saldo Stok', 'Menjaga integritas bukti serah terima pengiriman.', 'Jumlah kasus surat jalan hilang atau salah input saldo', 'Log koreksi LOG SPV', 3),
    ],
  },
  {
    code: 'LOG-TRK',
    slug: 'truck-driver',
    title: 'Truck Driver',
    departmentCode: 'LOG',
    reportsToRoleCode: 'LOG-SPV',
    hierarchyOrder: 22,
    purpose:
      'Mengemudikan armada truk distribusi untuk mengantarkan barang ke pelanggan atau gerai secara aman, utuh, tepat waktu, serta membawa kembali surat jalan bertanda tangan sah.',
    responsibilities: [
      'Memeriksa kelaikan truk (rem, ban, oli, lampu, surat kendaraan, muatan terikat aman) sebelum berangkat.',
      'Mengirim barang sesuai daftar rute dan urutan bongkar bersama Helper hingga diterima sah oleh pelanggan.',
      'Menjaga keutuhan dokumen surat jalan bertanda tangan/stempel pelanggan serta melaporkan kendala rute ke SPV.',
    ],
    recurringActivities: [
      'Inspeksi kendaraan harian dan konfirmasi serah terima muatan dengan Checker sebelum berangkat.',
      'Penyerahan surat jalan kembali, barang retur (bila ada), dan bukti pengeluaran jalan ke staf logistik.',
    ],
    authority: [
      'Menolak mengemudikan truk yang mengalami gangguan teknis berisiko kecelakaan atau kelebihan muatan tidak aman.',
    ],
    internalCoordination: ['Distribution Logistic SPV (Atasan Langsung)', 'Helper', 'Checker', 'Distribution Logistic Staff', 'GA Staff'],
    externalCoordination: ['Petugas gudang/toko penerima barang pelanggan dan pihak berwenang lalu lintas'],
    requirements: [
      'Memiliki SIM B1/B2 aktif sesuai jenis truk, menguasai rute distribusi, jujur, dan mengutamakan keselamatan.',
    ],
    deliverables: [
      'Pengiriman barang utuh sesuai rute dan jadwal.',
      'Surat jalan bertanda tangan pelanggan serta laporan BBM/tol lengkap.',
    ],
    kpis: [
      pctKpi('Tingkat Penyelesaian Pengiriman Rute Sesuai Jadwal Harian', 'Seluruh titik kirim pada rute terselesaikan tepat waktu.', '(Titik terkirim tepat hari / Total titik rute ditugaskan) × 100%', 'Log rute dan surat jalan', 15, 'weekly'),
      pctKpi('Keutuhan & Kelengkapan Surat Jalan Bertanda Tangan Kembali', 'Semua surat jalan kembali berstempel/tanda tangan sah penerima.', '(Surat jalan kembali sah / Total pengiriman selesai) × 100%', 'Serah terima dokumen ke LOG Staff', 12, 'weekly'),
      pctKpi('Kepatuhan Pemeriksaan Harian & Perawatan Truk (P2H)', 'Daftar cek kelaikan truk diisi lengkap setiap pagi.', '(Hari kerja dengan P2H lengkap / Total hari tugas) × 100%', 'Kartu P2H armada truk', 9, 'daily'),
      pctKpi('Keutuhan Barang Selama Pengiriman Tanpa Rusak/Kurang', 'Muatan terjaga dari benturan, hujan, dan kehilangan.', '(Pengiriman tanpa klaim rusak/hilang / Total pengiriman) × 100%', 'Log klaim pengiriman', 9),
      pctKpi('Ketepatan Laporan Pengeluaran BBM, Tol, & Parkir', 'Nota biaya perjalanan sesuai rute dan standar pemakaian BBM.', '(Rute dengan laporan biaya akurat / Total rute) × 100%', 'Rekap klaim biaya armada', 6, 'weekly'),
      caseKpi('Pelanggaran Lalu Lintas, Keterlambatan Pagi, atau Keluhan Pelanggan', 'Disiplin waktu berangkat dan sopan melayani penerima barang.', 'Jumlah pelanggaran lalu lintas atau keluhan sikap di pelanggan', 'Catatan evaluasi LOG SPV', 6),
      caseKpi('Kecelakaan atau Kerusakan Truk akibat Kelalaian Pengemudi', 'Menjaga keselamatan berkendara angkutan barang.', 'Jumlah insiden kecelakaan akibat kelalaian', 'Laporan insiden HRGA-LOG', 3),
    ],
  },
  {
    code: 'LOG-HLP',
    slug: 'helper',
    title: 'Helper',
    departmentCode: 'LOG',
    reportsToRoleCode: 'LOG-SPV',
    hierarchyOrder: 23,
    purpose:
      'Membantu proses pengambilan, penyusunan, bongkar muat barang di gudang maupun di lokasi pelanggan bersama Truck Driver agar barang tertangani aman dan rapi.',
    responsibilities: [
      'Melakukan picking barang dari rak gudang sesuai daftar permintaan dan membantu penataan muatan di bak truk.',
      'Membantu bongkar muat dan penurunan barang di lokasi pelanggan secara hati-hati serta menghitung ulang bersama penerima.',
      'Menjaga kerapian palet, kebersihan area muat gudang, dan kepatuhan penggunaan alat keselamatan kerja.',
    ],
    recurringActivities: [
      'Penyiapan dan pemuatan barang pagi sesuai urutan rute pengiriman.',
      'Bantuan penghitungan stok fisik saat cycle count atau bongkar barang pemasok masuk.',
    ],
    authority: [
      'Melaporkan barang kemasan rusak, penyok, atau jumlah kurang sebelum dimuat ke truk agar tidak salah kirim.',
    ],
    internalCoordination: ['Distribution Logistic SPV (Atasan Langsung)', 'Truck Driver', 'Checker', 'Distribution Logistic Staff'],
    externalCoordination: ['Petugas penerimaan barang di gudang atau toko pelanggan saat serah terima fisik'],
    requirements: [
      'Fisik prima, cekatan, teliti menghitung karton/dus, jujur, dan mampu bekerja sama tim.',
    ],
    deliverables: [
      'Bongkar muat barang di gudang dan pelanggan berjalan aman tanpa kerusakan.',
      'Penataan barang di rak dan armada yang rapi sesuai prinsip FIFO/FEFO.',
    ],
    kpis: [
      pctKpi('Kecepatan & Ketepatan Penyelesaian Bongkar Muat Sesuai Jadwal', 'Proses muat pagi dan bongkar barang berjalan tepat waktu.', '(Jadwal muat/bongkar selesai tepat waktu / Total jadwal) × 100%', 'Log aktivitas muat gudang', 15, 'weekly'),
      pctKpi('Tingkat Keamanan Penanganan Barang Tanpa Kerusakan Fisik', 'Barang tidak jatuh, tertindih salah, atau rusak saat bongkar muat.', '(Aktivitas bongkar muat tanpa barang rusak / Total aktivitas) × 100%', 'Catatan kerusakan gudang/kirim', 12, 'weekly'),
      pctKpi('Akurasi Pengambilan & Penyusunan Barang Sesuai Rak/Rute', 'Barang diambil sesuai jenis/batch dan disusun sesuai urutan turun.', '(Muatan sesuai urutan & SKU / Total order dimuat) × 100%', 'Verifikasi Checker gudang', 9, 'weekly'),
      pctKpi('Kepatuhan Kehadiran & Kesiapan Kerja Shift Gudang', 'Hadir tepat waktu untuk persiapan muat pagi.', '(Hari hadir tepat waktu / Total hari kerja) × 100%', 'Rekap absensi & log briefing', 9, 'weekly'),
      pctKpi('Kepatuhan Penggunaan APD & Aturan Keselamatan Gudang', 'Memakai sepatu keselamatan/sarung tangan saat bongkar muat.', '(Hari inspeksi patuh APD / Total hari inspeksi) × 100%', 'Daftar cek K3 gudang', 6, 'weekly'),
      pctKpi('Kerapian Penataan Rak & Area Kerja Seusai Bongkar Muat', 'Palet kosong, plastik, dan area loading kembali rapi.', '(Hari area kerja rapi sesuai standar / Total hari kerja) × 100%', 'Inspeksi harian LOG SPV', 6),
      caseKpi('Keluhan Sikap Layanan di Pelanggan atau Kelalaian Muat Barang', 'Menjaga sikap sopan dan ketelitian kerja.', 'Jumlah keluhan pelanggan atau kelalaian barang tertinggal', 'Catatan evaluasi LOG SPV', 3),
    ],
  },
  {
    code: 'LOG-CHK',
    slug: 'checker',
    title: 'Checker',
    departmentCode: 'LOG',
    reportsToRoleCode: 'LOG-SPV',
    hierarchyOrder: 24,
    purpose:
      'Melakukan pemeriksaan fisik jumlah, jenis, kondisi kemasan, dan tanggal kedaluwarsa setiap barang masuk, barang siap muat pengiriman, serta barang retur sebelum serah terima.',
    responsibilities: [
      'Memverifikasi barang datang dari pemasok maupun retur pelanggan terhadap surat jalan dan standar kualitas.',
      'Memeriksa 100% barang hasil picking sebelum dimuat ke truk agar tepat SKU, kuantitas, dan batch FEFO.',
      'Melakukan penghitungan fisik cycle count harian dan berpartisipasi pada stok opname menyeluruh.',
    ],
    recurringActivities: [
      'Pemeriksaan barang siap muat pagi sebelum penandatanganan serah terima ke Truck Driver.',
      'Pencatatan daftar selisih, barang rusak, atau barang mendekati kedaluwarsa untuk ditindaklanjuti LOG Staff.',
    ],
    authority: [
      'Menahan pemuatan armada apabila ditemukan perbedaan kuantitas, salah item, atau kemasan rusak antara fisik dan surat jalan.',
    ],
    internalCoordination: ['Distribution Logistic SPV (Atasan Langsung)', 'Distribution Logistic Staff', 'Helper', 'Truck Driver', 'Admin Return'],
    externalCoordination: ['Pengemudi pemasok/ekspedisi saat verifikasi serah terima barang datang'],
    requirements: [
      'Sangat teliti dalam penghitungan fisik, memahami standar FEFO/FIFO, dan tegas terhadap selisih barang.',
    ],
    deliverables: [
      'Checklist verifikasi barang masuk, muat keluar, dan barang retur.',
      'Lembar hasil penghitungan cycle count dan stok opname.',
    ],
    kpis: [
      pctKpi('Akurasi Pemeriksaan Barang Keluar (Nihil Salah Kirim / Kurang)', 'Barang yang lolos verifikasi Checker sesuai 100% dengan surat jalan.', '(Pengiriman bebas selisih kirim / Total pengiriman diperiksa) × 100%', 'Log komplain & retur kirim', 15, 'weekly'),
      pctKpi('Akurasi Pemeriksaan Barang Masuk & Retur Pelanggan', 'Ketidaksesuaian jumlah atau kondisi rusak terdeteksi saat penerimaan.', '(Penerimaan & retur terverifikasi akurat / Total transaksi) × 100%', 'Berita acara terima/retur', 12, 'weekly'),
      pctKpi('Kepatuhan Pelaksanaan Cycle Count Harian Sesuai Target SKU', 'Jumlah SKU terjadwal dihitung tuntas setiap hari kerja.', '(SKU terhitung sesuai jadwal / Total target SKU harian) × 100%', 'Jadwal cycle count gudang', 9, 'daily'),
      pctKpi('Kecepatan Penyelesaian Pemeriksaan Muatan Sebelum Cut-Off', 'Verifikasi muat tidak menghambat jadwal keberangkatan truk.', '(Pemeriksaan selesai sebelum jam berangkat / Total trip) × 100%', 'Log loading gudang', 9, 'weekly'),
      pctKpi('Kepatuhan Verifikasi Batch & Tanggal Kedaluwarsa (FEFO)', 'Tidak ada barang kedaluwarsa atau salah batch lolos pengiriman.', '(Pengiriman sesuai aturan FEFO / Total sampel verifikasi) × 100%', 'Audit kualitas keluar gudang', 6),
      pctKpi('Ketelitian Pencatatan Kondisi Kemasan & Berita Acara Selisih', 'Setiap temuan selisih/rusak tercatat rinci beserta bukti.', '(Temuan tercatat lengkap / Total temuan selisih) × 100%', 'Arsip daftar cek Checker', 6),
      caseKpi('Barang Salah Item/Jumlah Lolos Pengiriman Setelah Diperiksa Checker', 'Menjaga fungsi kontrol kualitas terakhir sebelum barang keluar.', 'Jumlah kasus salah kirim yang lolos verifikasi Checker', 'Laporan koreksi LOG SPV', 3),
    ],
  },
  {
    code: 'IT-SPV',
    slug: 'it-spv',
    title: 'IT SPV',
    departmentCode: 'IT',
    reportsToRoleCode: 'DIR-DIR',
    hierarchyOrder: 25,
    purpose:
      'Mengawasi keandalan infrastruktur jaringan, perangkat keras, sistem aplikasi bisnis, keamanan data perusahaan, serta mengarahkan IT Staff dan IT Development dalam dukungan operasional dan proyek digitalisasi.',
    responsibilities: [
      'Menyupervisi IT Staff dan IT Development dalam penanganan tiket dukungan pengguna dan pengembangan aplikasi.',
      'Memastikan ketersediaan jaringan internet, server, backup data berkala, dan keamanan akses sistem perusahaan.',
      'Merencanakan kebutuhan pembaruan perangkat IT, lisensi perangkat lunak, dan peta jalan pengembangan sistem.',
    ],
    recurringActivities: [
      'Pemantauan uptime sistem, status backup harian/mingguan, dan prioritas tiket gangguan IT.',
      'Peninjauan progres pengembangan fitur/sistem internal bersama IT Development dan kepala departemen terkait.',
    ],
    authority: [
      'Menetapkan kebijakan hak akses sistem, prosedur keamanan kata sandi, serta menyetujui spesifikasi pengadaan perangkat IT.',
    ],
    internalCoordination: ['Direktur (Atasan Langsung)', 'IT Staff', 'IT Development', 'Seluruh Manager & Supervisor Departemen'],
    externalCoordination: ['Penyedia layanan internet (ISP), vendor perangkat keras, cloud/hosting, dan vendor software'],
    requirements: [
      'Pengalaman mengelola infrastruktur IT, keamanan sistem, manajemen tiket dukungan, dan pengawasan pengembangan software.',
    ],
    deliverables: [
      'Laporan uptime sistem, verifikasi backup, dan penyelesaian tiket IT bulanan.',
      'Rencana kerja pengembangan sistem dan pemeliharaan aset IT.',
    ],
    kpis: [
      pctKpi('Ketersediaan Sistem & Jaringan Operasional (System Uptime)', 'Server, jaringan kantor, dan aplikasi inti beroperasi stabil.', '(Jam operasional tanpa downtime kritis / Total jam kerja) × 100%', 'Log pantau jaringan & server', 15),
      pctKpi('Kepatuhan Keberhasilan Backup & Uji Pemulihan Data', 'Cadangan data harian terlaksana dan teruji dapat dipulihkan.', '(Jadwal backup & uji pulih sukses / Total jadwal) × 100%', 'Log verifikasi backup IT', 12, 'weekly'),
      pctKpi('Tingkat Penyelesaian Tiket Gangguan IT Tim Sesuai SLA', 'Keluhan pengguna ditangani sesuai target waktu prioritas.', '(Tiket selesai tepat SLA / Total tiket masuk) × 100%', 'Sistem pelacakan tiket IT', 9, 'weekly'),
      pctKpi('Ketepatan Waktu Penyelesaian Milestone Proyek IT Development', 'Pengembangan aplikasi internal sesuai jadwal yang disetujui.', '(Milestone rilis tepat jadwal / Total milestone) × 100%', 'Papan proyek pengembangan IT', 9, 'quarterly'),
      pctKpi('Kepatuhan Pengendalian Akses Pengguna & Keamanan Perangkat', 'Audit akun non-aktif karyawan keluar dan antivirus berjalan tertib.', '(Audit keamanan tanpa temuan kritis / Total audit bulanan) × 100%', 'Checklist keamanan akses IT', 6),
      pctKpi('Pembinaan & Penilaian Kinerja IT Staff dan IT Development', 'Tim IT dievaluasi berkala sesuai target kerja.', '(Anggota tim terevaluasi tepat waktu / Total anggota tim) × 100%', 'Rekap Record KPI IT', 6, 'quarterly'),
      caseKpi('Insiden Kehilangan Data atau Pelanggaran Keamanan Sistem Kritis', 'Menjaga kelangsungan bisnis dan kerahasiaan data perusahaan.', 'Jumlah insiden kebocoran/kehilangan data kritis', 'Laporan insiden IT ke Direksi', 3),
    ],
  },
  {
    code: 'IT-STF',
    slug: 'it-staff',
    title: 'IT Staff',
    departmentCode: 'IT',
    reportsToRoleCode: 'IT-SPV',
    hierarchyOrder: 26,
    purpose:
      'Memberikan dukungan teknis operasional harian (helpdesk), pemeliharaan komputer, printer, jaringan lokal, serta pengelolaan inventaris perangkat keras dan akun pengguna.',
    responsibilities: [
      'Menangani troubleshooting komputer, printer, aplikasi kerja, email, dan koneksi jaringan pengguna kantor maupun gudang.',
      'Melakukan instalasi perangkat baru untuk karyawan masuk, perawatan berkala hardware, dan pemantauan antivirus.',
      'Memelihara pencatatan aset perangkat IT beserta status perbaikan dan pemakaiannya.',
    ],
    recurringActivities: [
      'Penanganan tiket bantuan teknis harian dan pengecekan konektivitas jaringan pagi.',
      'Pembersihan/pemeriksaan berkala perangkat printer barcode/operasional dan PC pengguna.',
    ],
    authority: [
      'Mengisolasi perangkat pengguna yang terindikasi terinfeksi malware atau mengganggu stabilitas jaringan kantor.',
    ],
    internalCoordination: ['IT SPV (Atasan Langsung)', 'IT Development', 'GA Staff', 'HR Personnel Staff', 'Seluruh Pengguna Internal'],
    externalCoordination: ['Teknisi ISP dan pusat servis perangkat keras resmi'],
    requirements: [
      'Menguasai troubleshooting Windows/jaringan LAN-WiFi, instalasi hardware/printer, serta komunikatif melayani pengguna.',
    ],
    deliverables: [
      'Log penyelesaian tiket bantuan teknis harian.',
      'Daftar inventaris aset IT dan laporan pemeliharaan preventif.',
    ],
    kpis: [
      pctKpi('Kecepatan Respons Awal Tiket Gangguan Pengguna (Response Time)', 'Permintaan bantuan pengguna ditanggapi dalam batas SLA.', '(Tiket direspons tepat waktu / Total tiket masuk) × 100%', 'Log helpdesk IT', 15, 'weekly'),
      pctKpi('Tingkat Penyelesaian Tiket Teknis Sesuai Target Waktu', 'Gangguan PC, printer, dan jaringan diselesaikan tuntas.', '(Tiket selesai tepat SLA / Total tiket ditangani) × 100%', 'Sistem tiket IT', 12, 'weekly'),
      pctKpi('Kepatuhan Jadwal Pemeliharaan Preventif Perangkat & Printer', 'Perangkat operasional dibersihkan dan diperiksa rutin.', '(Perangkat dirawat sesuai jadwal / Total perangkat terjadwal) × 100%', 'Jadwal perawatan hardware IT', 9),
      pctKpi('Akurasi Pencatatan & Pelabelan Inventaris Perangkat IT', 'Lokasi, pengguna, dan spesifikasi perangkat cocok dengan register.', '(Aset IT cocok dengan register / Total aset diperiksa) × 100%', 'Register aset IT', 9, 'quarterly'),
      pctKpi('Ketepatan Waktu Penyiapan Akun & Perangkat Karyawan Baru', 'PC dan akses dasar siap sebelum hari pertama karyawan masuk.', '(Onboarding IT siap tepat waktu / Total karyawan baru) × 100%', 'Koordinasi HRGA-IT', 6),
      pctKpi('Tingkat Kepuasan Layanan Dukungan Pengguna Internal', 'Masalah selesai tanpa keluhan berulang pada kasus yang sama.', '(Tiket selesai tanpa dibuka ulang / Total tiket selesai) × 100%', 'Log tiket dibuka ulang', 6),
      caseKpi('Keterlambatan Penonaktifan Akses Karyawan Keluar atau Kelalaian Aset', 'Menjaga keamanan akun dan kelengkapan perangkat kerja.', 'Jumlah akun keluar telat dinonaktifkan atau aset hilang', 'Audit akses HRGA-IT', 3),
    ],
  },
  {
    code: 'IT-DEV',
    slug: 'it-development',
    title: 'IT Development',
    departmentCode: 'IT',
    reportsToRoleCode: 'IT-SPV',
    hierarchyOrder: 27,
    purpose:
      'Merancang, membangun, menguji, dan memelihara aplikasi internal, integrasi data operasional, serta otomatisasi laporan perusahaan agar proses bisnis berjalan lebih cepat dan akurat.',
    responsibilities: [
      'Mengembangkan fitur baru dan memperbaiki bug pada aplikasi web/sistem internal sesuai kebutuhan departemen.',
      'Menyusun skema basis data yang terstruktur, API/integrasi antar-sistem, serta memastikan kualitas kode melalui pengujian.',
      'Menyusun dokumentasi teknis, panduan pengguna singkat, dan dukungan rilis bersama IT SPV.',
    ],
    recurringActivities: [
      'Implementasi backlog pengembangan sprint, perbaikan bug, dan tinjauan kode/kualitas sistem.',
      'Diskusi kebutuhan alur kerja bersama unit Operation, Sales, FAT, Logistik, dan HRGA.',
    ],
    authority: [
      'Menetapkan standar arsitektur kode, validasi input, dan keamanan aplikasi sebelum rilis ke lingkungan produksi.',
    ],
    internalCoordination: ['IT SPV (Atasan Langsung)', 'IT Staff', 'Operation, Sales, FAT, Distribution Logistic, HRGA'],
    externalCoordination: ['Penyedia API pihak ketiga atau layanan infrastruktur cloud bila digunakan'],
    requirements: [
      'Menguasai pemrograman web modern (TypeScript/React/Node.js atau setara), perancangan database, dan pengujian aplikasi.',
    ],
    deliverables: [
      'Rilis fitur dan pembaruan aplikasi internal yang teruji.',
      'Dokumentasi teknis sistem, skema data, dan catatan rilis.',
    ],
    kpis: [
      pctKpi('Ketepatan Waktu Penyelesaian Fitur Sesuai Jadwal Sprint/Rilis', 'Tugas pengembangan selesai sesuai estimasi yang disepakati.', '(Item selesai tepat target rilis / Total item komitmen) × 100%', 'Papan backlog pengembangan IT', 15),
      pctKpi('Kualitas Rilis Aplikasi Tanpa Bug Kritis di Produksi', 'Fitur baru berjalan stabil tanpa mengganggu operasional pengguna.', '(Rilis tanpa rollback/bug kritis / Total rilis produksi) × 100%', 'Log rilis & insiden aplikasi', 12),
      pctKpi('Kecepatan Perbaikan Bug Operasional Dilaporkan Pengguna', 'Bug berdampak operasional ditangani sesuai SLA prioritas.', '(Bug selesai tepat SLA / Total laporan bug valid) × 100%', 'Pelacak isu pengembangan IT', 9, 'weekly'),
      pctKpi('Cakupan Pengujian Otomatis & Validasi Sebelum Deploy', 'Setiap perubahan logika inti dilengkapi uji dan lolos typecheck/build.', '(Rilis lolos seluruh suite uji & build / Total rilis) × 100%', 'Log pengujian & build sistem', 9),
      pctKpi('Kelengkapan Dokumentasi Teknis & Panduan Fitur Baru', 'Perubahan skema data dan penggunaan fitur terdokumentasi jelas.', '(Fitur dengan dokumentasi lengkap / Total fitur dirilis) × 100%', 'Repositori dokumentasi IT', 6),
      pctKpi('Ketersediaan & Performa Aplikasi Internal Terpelihara', 'Waktu muat dan respons halaman tetap cepat bagi pengguna.', '(Pengecekan performa memenuhi ambang / Total audit) × 100%', 'Log pantau aplikasi', 6),
      caseKpi('Celah Keamanan Input atau Kesalahan Migrasi Data di Produksi', 'Melindungi integritas data dan keamanan sistem internal.', 'Jumlah temuan celah keamanan kritis atau kehilangan data migrasi', 'Audit teknis IT SPV', 3),
    ],
  },
];
