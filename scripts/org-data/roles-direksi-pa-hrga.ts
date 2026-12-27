import { caseKpi, pctKpi } from './kpi-presets';
import type { RoleSeedSpec } from './types';

export const ROLES_DIREKSI_PA_HRGA: RoleSeedSpec[] = [
  {
    code: 'DIR-DIR',
    slug: 'direktur',
    title: 'Direktur',
    departmentCode: 'DIR',
    reportsToRoleCode: null,
    hierarchyOrder: 1,
    purpose:
      'Memimpin arah strategis perusahaan, menetapkan kebijakan induk lintas departemen, serta mengawasi pertumbuhan bisnis dan tata kelola operasional PT Putra Mandiri Perkasa Indonesia.',
    responsibilities: [
      'Menetapkan visi, target pendapatan, rencana kerja tahunan, dan anggaran strategis perusahaan.',
      'Mengarahkan dan mengevaluasi kinerja kepala divisi dan supervisor utama lintas departemen.',
      'Mengesahkan kebijakan strategis, struktur organisasi, perjanjian kerja sama utama, dan belanja modal.',
      'Menjaga keberlanjutan arus kas, kepatuhan hukum, serta manajemen risiko perusahaan.',
    ],
    recurringActivities: [
      'Tinjauan kinerja penjualan, operasional, logistik, dan keuangan bulanan bersama pimpinan divisi.',
      'Penetapan keputusan persetujuan anggaran, pengadaan strategis, dan SDM kunci.',
      'Evaluasi capaian target kuartalan dan penyesuaian strategi bisnis.',
    ],
    authority: [
      'Menyetujui atau menolak usulan anggaran, kebijakan perusahaan, kontrak strategis, dan perubahan struktur organisasi.',
      'Menetapkan pengangkatan, mutasi, serta evaluasi pimpinan departemen.',
    ],
    internalCoordination: [
      'Personal Assistant',
      'HRGA SPV & Legal SPV',
      'Finance Manager',
      'Distribution Logistic Manager',
      'IT SPV',
      'Operation Manager',
      'National Sales Manager',
    ],
    externalCoordination: ['Mitra bisnis strategis, prinsipal, perbankan, dan instansi terkait'],
    requirements: [
      'Pengalaman kepemimpinan eksekutif di bidang distribusi, operasional, atau perdagangan.',
      'Kemampuan pengambilan keputusan strategis berbasis kinerja keuangan dan operasional.',
    ],
    deliverables: [
      'Rencana kerja dan target tahunan perusahaan.',
      'Kebijakan dan keputusan strategis manajemen.',
      'Evaluasi kinerja organisasi berkala.',
    ],
    kpis: [
      pctKpi('Pencapaian Target Pendapatan Perusahaan', 'Pertumbuhan omzet tahunan sesuai rencana bisnis.', '(Realisasi pendapatan / Target pendapatan) × 100%', 'Laporan keuangan manajemen', 15),
      pctKpi('Realisasi Margin Laba Bersih Perusahaan', 'Profitabilitas operasional terjaga sesuai target.', '(Margin bersih aktual / Target margin bersih) × 100%', 'Laporan laba rugi bulanan', 12),
      pctKpi('Ketercapaian Rencana Kerja Lintas Divisi', 'Program kerja strategis seluruh divisi berjalan tepat waktu.', '(Program selesai sesuai jadwal / Total program strategis) × 100%', 'Notulen tinjauan manajemen', 9, 'quarterly'),
      pctKpi('Tingkat Kepatuhan Anggaran Operasional', 'Pengeluaran perusahaan terkendali dalam batas anggaran.', '(1 - |Realisasi - Anggaran| / Anggaran) × 100%', 'Rekap realisasi anggaran FAT', 9),
      pctKpi('Tingkat Retensi Pelanggan & Prinsipal Utama', 'Kemitraan kunci terjaga berkelanjutan.', '(Mitra utama bertahan / Total mitra utama) × 100%', 'Laporan Sales & Manajemen', 6, 'quarterly'),
      pctKpi('Penyelesaian Keputusan & Disposisi Strategis Tepat Waktu', 'Usulan lintas unit ditindaklanjuti sesuai jadwal rapat.', '(Disposisi selesai tepat waktu / Total usulan masuk) × 100%', 'Log disposisi Direksi', 6, 'weekly'),
      caseKpi('Temuan Ketidakpatuhan Tata Kelola atau Legal Kritis', 'Risiko kepatuhan utama tetap nihil.', 'Jumlah temuan kepatuhan kritis pada periode berjalan', 'Laporan audit internal & Legal', 3, 'quarterly'),
    ],
  },
  {
    code: 'PA-PA',
    slug: 'personal-assistant',
    title: 'Personal Assistant',
    departmentCode: 'PA',
    reportsToRoleCode: 'DIR-DIR',
    hierarchyOrder: 2,
    purpose:
      'Mendukung efektivitas kerja Direktur melalui pengelolaan jadwal, korespondensi eksekutif, notulensi rapat, dan pemantauan tindak lanjut disposisi lintas departemen.',
    responsibilities: [
      'Mengatur kalender rapat, agenda perjalanan dinas, dan pertemuan eksternal Direktur secara tertib.',
      'Menyiapkan bahan rapat pimpinan, mencatat notulensi, dan mendistribusikan daftar tindak lanjut.',
      'Mengelola surat-menyurat eksekutif serta memantau status penyelesaian instruksi Direksi ke seluruh departemen.',
    ],
    recurringActivities: [
      'Konfirmasi jadwal harian dan pengingat agenda pimpinan.',
      'Pencatatan notulensi rapat manajemen dan pemantauan tenggat tugas antarunit.',
      'Pengarsipan dokumen rahasia dan korespondensi Direksi.',
    ],
    authority: [
      'Menjadwalkan ulang agenda non-kritis sesuai prioritas arahan Direktur.',
      'Meminta pembaruan status tindak lanjut disposisi dari kepala unit atau supervisor terkait.',
    ],
    internalCoordination: ['Direktur (Atasan Langsung)', 'Seluruh Manager dan Supervisor Departemen'],
    externalCoordination: ['Tamu eksekutif, mitra usaha, dan penyelenggara acara bisnis'],
    requirements: [
      'Komunikasi lisan dan tulisan yang rapi, menjaga kerahasiaan, serta cekatan mengatur prioritas.',
      'Menguasai administrasi perkantoran dan penyusunan ringkasan eksekutif.',
    ],
    deliverables: [
      'Jadwal harian dan mingguan Direksi yang terkoordinasi.',
      'Notulensi rapat pimpinan dan daftar pantau disposisi.',
      'Arsip korespondensi eksekutif.',
    ],
    kpis: [
      pctKpi('Ketepatan Pengelolaan Jadwal & Agenda Direksi', 'Tidak ada bentrok jadwal atau agenda terlewat.', '(Agenda terlaksana tanpa konflik jadwal / Total agenda) × 100%', 'Kalender agenda Direksi', 15, 'weekly'),
      pctKpi('Ketepatan Waktu Distribusi Notulensi Rapat Pimpinan', 'Ringkasan rapat diterima peserta maksimal 1×24 jam.', '(Notulensi terbit tepat waktu / Total rapat pimpinan) × 100%', 'Arsip notulensi PA', 12, 'weekly'),
      pctKpi('Tingkat Tindak Lanjut Disposisi Direksi Tepat Waktu', 'Instruksi pimpinan ke unit kerja terpantau selesai sesuai tenggat.', '(Disposisi selesai tepat waktu / Total disposisi tercatat) × 100%', 'Log pantau disposisi', 9),
      pctKpi('Kesiapan Dokumen & Materi Presentasi Sebelum Rapat', 'Bahan rapat tersedia lengkap sebelum pertemuan dimulai.', '(Rapat dengan materi siap tepat waktu / Total rapat) × 100%', 'Daftar periksa persiapan rapat', 9, 'weekly'),
      pctKpi('Kelengkapan Pengarsipan Korespondensi Eksekutif', 'Dokumen masuk/keluar Direksi mudah ditelusuri.', '(Dokumen terarsip lengkap / Total dokumen eksekutif) × 100%', 'Register arsip PA', 6),
      pctKpi('Kecepatan Respons Koordinasi Jadwal Tamu & Mitra', 'Permintaan pertemuan eksternal terkonfirmasi cepat.', '(Permintaan ditanggapi sesuai SLA / Total permintaan) × 100%', 'Log komunikasi PA', 6, 'weekly'),
      caseKpi('Insiden Kebocoran Informasi atau Kesalahan Jadwal Kritis', 'Kerahasiaan dan akurasi jadwal pimpinan terjaga.', 'Jumlah insiden kesalahan jadwal kritis atau kebocoran dokumen', 'Laporan evaluasi Direksi', 3),
    ],
  },
  {
    code: 'HRGA-SPV',
    slug: 'hrga-spv',
    title: 'HRGA SPV',
    departmentCode: 'HRGA',
    reportsToRoleCode: 'DIR-DIR',
    hierarchyOrder: 3,
    purpose:
      'Mengkoordinasikan seluruh operasional SDM dan urusan umum perusahaan meliputi administrasi kepegawaian, rekrutmen, layanan umum, kebersihan, transportasi, serta pembinaan tim HRGA.',
    responsibilities: [
      'Menyupervisi pelaksanaan tugas HR Personnel Staff, GA Staff, Recruitment, Driver, dan Janitor Helper.',
      'Memastikan kepatuhan kontrak PKWT, absensi, cuti/izin, disiplin kerja, dan pemenuhan kebutuhan tenaga kerja.',
      'Mengendalikan pemeliharaan fasilitas kantor, aset umum, armada operasional, serta anggaran rutin HRGA.',
    ],
    recurringActivities: [
      'Tinjauan rekap kehadiran, pengajuan dokumen HRGA, dan status lowongan kerja mingguan.',
      'Koordinasi persetujuan kontrak kerja, mutasi, serta surat peringatan dengan Direksi dan kepala unit.',
      'Inspeksi kondisi fasilitas, kebersihan kantor, dan kelaikan kendaraan operasional.',
    ],
    authority: [
      'Menyetujui jadwal kerja, cuti/izin tim HRGA, serta verifikasi awal dokumen kepegawaian.',
      'Mengajukan rekomendasi pengadaan perlengkapan kantor, perbaikan fasilitas, dan kandidat terpilih ke Direksi.',
    ],
    internalCoordination: [
      'Direktur (Atasan Langsung)',
      'HR Personnel Staff, GA Staff, Driver, Janitor Helper, Recruitment',
      'Legal SPV',
      'Seluruh Departemen',
    ],
    externalCoordination: ['Penyedia jasa perawatan gedung, bengkel rekanan, BPJS, dan instansi ketenagakerjaan'],
    requirements: [
      'Memahami ketenagakerjaan Indonesia, administrasi HR & GA, dan kepemimpinan tim operasional.',
      'Tegas, teliti, komunikatif, dan mampu menangani kendala personel maupun fasilitas.',
    ],
    deliverables: [
      'Rekap kepatuhan SDM, absensi, dan kontrak kerja bulanan.',
      'Laporan pemenuhan rekrutmen dan pemeliharaan fasilitas umum.',
      'Rencana anggaran dan evaluasi kinerja tim HRGA.',
    ],
    kpis: [
      pctKpi('Kepatuhan Administrasi Kontrak & Arsip Kepegawaian Tim', 'Seluruh berkas personel aktif dan PKWT terkelola tertib.', '(Berkas lengkap tanpa temuan / Total berkas personel) × 100%', 'Audit internal arsip HRGA', 12),
      pctKpi('Ketepatan Waktu Pemenuhan Kebutuhan Tenaga Kerja', 'Posisi kosong terisi sesuai SLA perekrutan.', '(Posisi terisi tepat SLA / Total permintaan tenaga kerja) × 100%', 'Laporan status rekrutmen', 12, 'quarterly'),
      pctKpi('Ketepatan Penyerahan Rekap Absensi ke FAT untuk Penggajian', 'Data kehadiran dan lembur diserahkan akurat sebelum cut-off.', '(Periode rekap tepat waktu tanpa koreksi / Total bulan) × 100%', 'Berita acara serah terima ke FAT', 9),
      pctKpi('Penyelesaian Layanan & Perbaikan Fasilitas Umum Tepat SLA', 'Kendala sarana kerja ditangani cepat oleh tim GA.', '(Permintaan fasilitas selesai tepat SLA / Total permintaan) × 100%', 'Log tiket GA', 9),
      pctKpi('Kesiapan Operasional Armada & Kebersihan Lingkungan Kerja', 'Kendaraan dinas dan kebersihan kantor memenuhi standar inspeksi.', '(Inspeksi memenuhi standar / Total inspeksi mingguan) × 100%', 'Daftar cek GA & Driver', 6, 'weekly'),
      pctKpi('Kepatuhan Pembinaan & Penilaian Kinerja Tim HRGA', 'Seluruh anggota tim HRGA dievaluasi berkala.', '(Anggota terevaluasi tepat waktu / Total anggota tim) × 100%', 'Rekap Record KPI HRGA', 6, 'quarterly'),
      caseKpi('Pelanggaran Keselamatan Fasilitas atau Keterlambatan Kontrak Kritis', 'Nihil kontrak kedaluwarsa tanpa tindak lanjut atau insiden fasilitas.', 'Jumlah kasus kontrak terlewat atau insiden fasilitas', 'Log audit HRGA', 6),
    ],
  },
  {
    code: 'HRGA-HRP',
    slug: 'hr-personnel-staff',
    title: 'HR Personnel Staff',
    departmentCode: 'HRGA',
    reportsToRoleCode: 'HRGA-SPV',
    hierarchyOrder: 4,
    purpose:
      'Melaksanakan administrasi data induk karyawan, pencatatan absensi, cuti/izin, kontrak PKWT, BPJS, serta penerbitan dokumen kepegawaian secara akurat dan tepat waktu.',
    responsibilities: [
      'Memelihara database karyawan, berkas PKWT, pakta integritas, mutasi, dan surat referensi kerja.',
      'Memverifikasi pengajuan cuti, izin, lupa absen, dispensasi, dan surat peringatan harian.',
      'Menyiapkan rekap kehadiran bulanan dan pendaftaran/pemutakhiran kepesertaan BPJS karyawan.',
    ],
    recurringActivities: [
      'Verifikasi log absensi harian dan tindak lanjut formulir izin/cuti masuk.',
      'Pembaruan masa berlaku kontrak PKWT dan pengingat perpanjangan ke HRGA SPV.',
      'Pengarsipan berkas personel fisik maupun digital.',
    ],
    authority: [
      'Memeriksa kelengkapan dokumen kepegawaian dan mengembalikan pengajuan yang belum lengkap.',
    ],
    internalCoordination: ['HRGA SPV (Atasan Langsung)', 'Recruitment', 'Finance, Accounting & Tax', 'Seluruh Karyawan'],
    externalCoordination: ['Layanan administrasi BPJS Kesehatan dan BPJS Ketenagakerjaan'],
    requirements: [
      'Teliti dalam pengolahan data absensi, spreadsheet, dan pengarsipan dokumen rahasia.',
      'Memahami alur administrasi PKWT, cuti, izin, dan BPJS.',
    ],
    deliverables: [
      'Database karyawan yang mutakhir.',
      'Rekap absensi bulanan siap hitung payroll.',
      'Arsip dokumen HRGA & Umum yang lengkap.',
    ],
    kpis: [
      pctKpi('Akurasi Pemutakhiran Database Induk Karyawan', 'Data NIK, alamat, jabatan, dan status selalu mutakhir.', '(Data terverifikasi akurat / Total data diperiksa) × 100%', 'Audit database karyawan', 12),
      pctKpi('Kecepatan Pemrosesan Dokumen Cuti, Izin, & Surat HRGA', 'Formulir terverifikasi dalam batas waktu standar.', '(Dokumen diproses sesuai SLA / Total dokumen masuk) × 100%', 'Register dokumen HRGA', 12, 'weekly'),
      pctKpi('Akurasi Rekapitulasi Absensi Bulanan Karyawan', 'Rekap absensi bebas selisih saat diserahkan ke FAT.', '(Periode tanpa revisi kesalahan hitung / Total bulan) × 100%', 'Log rekonsiliasi absensi', 12),
      pctKpi('Ketepatan Pemantauan Kontrak PKWT Sebelum Jatuh Tempo', 'Daftar kontrak berakhir dilaporkan minimal H-30.', '(Kontrak diproses sebelum jatuh tempo / Total kontrak berakhir) × 100%', 'Kalender pemantauan PKWT', 9),
      pctKpi('Ketepatan Waktu Pelaporan Mutasi Kepesertaan BPJS', 'Karyawan baru dan keluar terdaftar tepat bulan berjalan.', '(Perubahan peserta dilaporkan tepat waktu / Total mutasi) × 100%', 'Berita acara mutasi BPJS', 6),
      pctKpi('Kelengkapan Berkas Onboarding Karyawan Baru', 'Pakta integritas, PKWT, dan biodata lengkap pada minggu pertama.', '(Karyawan baru lengkap berkas / Total karyawan baru) × 100%', 'Daftar cek onboarding', 6),
      caseKpi('Kesalahan Administrasi Surat atau Keterlambatan Rekap Absen', 'Menjaga akurasi dokumen personalia.', 'Jumlah temuan revisi dokumen atau keterlambatan rekap', 'Log evaluasi HRGA SPV', 3),
    ],
  },
  {
    code: 'HRGA-GA',
    slug: 'ga-staff',
    title: 'GA Staff',
    departmentCode: 'HRGA',
    reportsToRoleCode: 'HRGA-SPV',
    hierarchyOrder: 5,
    purpose:
      'Mengelola kebutuhan fasilitas kantor, pengadaan perlengkapan umum, pencatatan inventaris aset, koordinasi perbaikan gedung, dan dukungan sarana kerja seluruh departemen.',
    responsibilities: [
      'Menangani pengadaan alat tulis, perlengkapan operasional kantor, serta pemantauan stok kebutuhan umum.',
      'Mengkoordinasikan pemeliharaan rutin listrik, AC, peralatan kerja, serta jadwal kendaraan dan kebersihan.',
      'Mencatat label inventaris aset perusahaan beserta penanggung jawab dan kondisinya.',
    ],
    recurringActivities: [
      'Pemeriksaan stok perlengkapan kantor dan kebersihan fasilitas mingguan.',
      'Tindak lanjut permintaan perbaikan atau pengadaan barang umum dari unit kerja.',
      'Pemutakhiran daftar aset dan inventaris kantor.',
    ],
    authority: [
      'Melakukan pemeriksaan awal permintaan perlengkapan dan verifikasi serah terima barang/jasa umum.',
    ],
    internalCoordination: ['HRGA SPV (Atasan Langsung)', 'Driver', 'Janitor Helper', 'IT Staff', 'Finance, Accounting & Tax'],
    externalCoordination: ['Vendor pemeliharaan gedung, pemasok ATK, dan penyedia layanan umum'],
    requirements: [
      'Rapi dalam pencatatan inventaris, cekatan menangani perawatan fasilitas, dan jujur dalam pengadaan.',
    ],
    deliverables: [
      'Register inventaris aset dan mutasi perlengkapan kantor.',
      'Laporan pemeliharaan fasilitas dan pengadaan umum bulanan.',
    ],
    kpis: [
      pctKpi('Ketepatan Pemenuhan Permintaan Perlengkapan & Layanan Umum', 'Kebutuhan alat kerja unit terpenuhi sesuai jadwal.', '(Permintaan selesai tepat SLA / Total permintaan masuk) × 100%', 'Log permintaan layanan GA', 12),
      pctKpi('Kepatuhan Jadwal Pemeliharaan Rutin Fasilitas Kantor', 'AC, kelistrikan, dan sarana kerja dirawat berkala.', '(Jadwal perawatan terlaksana / Total jadwal bulanan) × 100%', 'Kartu perawatan fasilitas', 12),
      pctKpi('Akurasi Pencatatan & Pelabelan Inventaris Aset Perusahaan', 'Data fisik aset sesuai dengan register inventaris.', '(Aset sesuai register fisik / Total aset diperiksa) × 100%', 'Berita acara cek aset', 9, 'quarterly'),
      pctKpi('Ketersediaan Stok Minimum Perlengkapan Umum (ATK & Pantry)', 'Tidak terjadi kekosongan kebutuhan harian kantor.', '(Hari tanpa kehabisan item kritis / Total hari kerja) × 100%', 'Kartu stok perlengkapan GA', 9, 'weekly'),
      pctKpi('Kelengkapan Dokumen Pengadaan & Serah Terima Vendor GA', 'Setiap tagihan umum disertai PO dan bukti serah terima.', '(Berkas pengadaan lengkap / Total transaksi GA) × 100%', 'Arsip tagihan GA', 6),
      pctKpi('Efisiensi Biaya Pengadaan & Perawatan Umum vs Harga Acuan', 'Pengeluaran layanan umum terkendali wajar.', '(Transaksi sesuai pagu acuan / Total transaksi) × 100%', 'Laporan biaya umum GA', 6, 'quarterly'),
      caseKpi('Keluhan Gangguan Fasilitas Berulang akibat Keterlambatan Tindak Lanjut', 'Mencegah gangguan kerja akibat sarana rusak.', 'Jumlah keluhan berulang fasilitas kantor', 'Log keluhan internal', 6),
    ],
  },
  {
    code: 'HRGA-DRV',
    slug: 'driver',
    title: 'Driver',
    departmentCode: 'HRGA',
    reportsToRoleCode: 'HRGA-SPV',
    hierarchyOrder: 6,
    purpose:
      'Menyediakan layanan transportasi yang aman, tepat waktu, dan nyaman bagi Direksi maupun tamu serta operasional kantor, sekaligus merawat kebersihan dan kelaikan kendaraan dinas.',
    responsibilities: [
      'Mengantar dan menjemput Direksi, manajemen, serta kebutuhan antar-dokumen resmi sesuai jadwal.',
      'Memeriksa kondisi oli, ban, rem, BBM, surat kendaraan (STNK/KIR), serta menjaga kebersihan mobil setiap hari.',
      'Mencatat log perjalanan, pemakaian BBM, tol, dan melaporkan kebutuhan servis berkala ke GA/HRGA SPV.',
    ],
    recurringActivities: [
      'Pengecekan kelaikan kendaraan sebelum berangkat setiap pagi.',
      'Pencatatan kilometer perjalanan dan bukti pengeluaran operasional kendaraan.',
    ],
    authority: [
      'Menolak pengoperasian kendaraan apabila ditemukan kerusakan rem atau komponen yang membahayakan keselamatan.',
    ],
    internalCoordination: ['HRGA SPV (Atasan Langsung)', 'GA Staff', 'Personal Assistant', 'Direktur'],
    externalCoordination: ['Bengkel resmi, SPBU, dan petugas lapangan terkait perjalanan dinas'],
    requirements: [
      'Memiliki SIM A aktif, memahami rute wilayah Jabodetabek/operasional, santun, dan disiplin berlalu lintas.',
    ],
    deliverables: [
      'Layanan antar-jemput tepat waktu dan aman.',
      'Buku log perjalanan dan nota biaya kendaraan lengkap.',
    ],
    kpis: [
      pctKpi('Ketepatan Waktu Penjemputan & Keberangkatan Tugas', 'Hadir siap sebelum jam penugasan yang dijadwalkan.', '(Penugasan tiba tepat waktu / Total penugasan) × 100%', 'Log jadwal perjalanan Driver', 15, 'weekly'),
      pctKpi('Kepatuhan Pemeriksaan Harian & Kebersihan Kendaraan', 'Kendaraan selalu bersih dan layak jalan setiap hari.', '(Hari pemeriksaan lengkap / Total hari kerja) × 100%', 'Daftar cek harian kendaraan', 12, 'daily'),
      pctKpi('Ketertiban Laporan Pemakaian BBM, Tol, & Parkir', 'Bukti pengeluaran kendaraan diserahkan lengkap sesuai aturan.', '(Perjalanan berbukti lengkap / Total perjalanan) × 100%', 'Rekap klaim BBM & tol', 9, 'weekly'),
      pctKpi('Kepatuhan Jadwal Servis Berkala & Masa Berlaku Dokumen', 'Servis rutin dan pajak/STNK dilaporkan sebelum jatuh tempo.', '(Jadwal servis & dokumen tepat waktu / Total jadwal) × 100%', 'Buku servis kendaraan', 9),
      pctKpi('Kepatuhan Rute & Etika Pelayanan Penumpang', 'Berkendara aman, ramah, dan tanpa keluhan penumpang.', '(Perjalanan tanpa keluhan layanan / Total perjalanan) × 100%', 'Umpan balik Direksi / HRGA', 6),
      caseKpi('Pelanggaran Lalu Lintas atau Tilang selama Tugas', 'Mematuhi peraturan lalu lintas di setiap rute.', 'Jumlah pelanggaran lalu lintas atau surat tilang', 'Catatan kendaraan HRGA', 6),
      caseKpi('Insiden Kecelakaan atau Kerusakan akibat Kelalaian Berkendara', 'Mengutamakan keselamatan berkendara defensif.', 'Jumlah insiden kecelakaan atau kerusakan kelalaian', 'Laporan insiden HRGA', 3),
    ],
  },
  {
    code: 'HRGA-JNT',
    slug: 'janitor-helper',
    title: 'Janitor Helper',
    departmentCode: 'HRGA',
    reportsToRoleCode: 'HRGA-SPV',
    hierarchyOrder: 7,
    purpose:
      'Menjaga kebersihan, kerapian, sanitasi seluruh area kantor serta mendukung penyiapan ruang rapat, kebutuhan pantry, dan bantuan logistik ringan kantor.',
    responsibilities: [
      'Membersihkan ruang kerja, ruang rapat, lobi, toilet, dan pantry secara rutin sesuai jadwal harian.',
      'Menyiapkan konsumsi rapat tamu/manajemen serta membantu pemindahan barang atau perlengkapan kantor ringan.',
      'Memantau ketersediaan perlengkapan kebersihan dan melaporkan kerusakan fasilitas ke GA Staff.',
    ],
    recurringActivities: [
      'Pembersihan pagi sebelum jam operasional kantor dan pengecekan sanitasi siang/sore.',
      'Pengelolaan pembuangan sampah terpilah dan perapian ruang setelah rapat.',
    ],
    authority: [
      'Mengajukan permintaan pengisian ulang bahan pembersih dan perlengkapan pantry kepada GA Staff.',
    ],
    internalCoordination: ['HRGA SPV (Atasan Langsung)', 'GA Staff', 'Seluruh Karyawan Kantor'],
    externalCoordination: ['Petugas kebersihan gedung atau pengelolaan sampah lingkungan'],
    requirements: [
      'Rajin, cekatan, teliti terhadap kebersihan, jujur, dan sopan.',
    ],
    deliverables: [
      'Lingkungan kantor, toilet, dan ruang rapat bersih serta siap pakai setiap hari.',
      'Daftar cek kebersihan harian dan laporan kebutuhan bahan pembersih.',
    ],
    kpis: [
      pctKpi('Kepatuhan Daftar Periksa Kebersihan Harian Area Kantor', 'Seluruh area kerja dan toilet dibersihkan sesuai jadwal.', '(Hari kerja memenuhi daftar cek / Total hari kerja) × 100%', 'Kartu cek kebersihan harian', 15, 'daily'),
      pctKpi('Kesiapan & Kebersihan Ruang Rapat Sebelum Digunakan', 'Ruang rapat bersih dan konsumsi tertata sebelum acara.', '(Rapat siap tepat waktu / Total jadwal rapat) × 100%', 'Jadwal pemakaian ruang rapat', 12, 'weekly'),
      pctKpi('Tingkat Kebersihan Toilet, Pantry, & Area Bersama', 'Tidak ditemukan keluhan bau, sampah menumpuk, atau lantai kotor.', '(Inspeksi lulus standar / Total inspeksi mingguan) × 100%', 'Inspeksi GA & HRGA SPV', 9, 'weekly'),
      pctKpi('Ketepatan Pelaporan Stok Bahan Pembersih & Pantry', 'Kebutuhan sabun, tisu, dan air minum selalu tersedia.', '(Periode tanpa kehabisan bahan kritis / Total minggu) × 100%', 'Log permintaan bahan GA', 9, 'weekly'),
      pctKpi('Kecepatan Tindak Lanjut Bantuan Kebersihan atau Pemindahan Ringan', 'Permintaan mendadak tim kantor ditangani cepat.', '(Permintaan selesai tepat waktu / Total permintaan) × 100%', 'Catatan koordinasi GA', 6),
      pctKpi('Kepatuhan Penggunaan & Penyimpanan Alat Kebersihan', 'Peralatan tertata rapi di gudang kebersihan seusai pakai.', '(Inspeksi kerapian alat sesuai standar / Total inspeksi) × 100%', 'Daftar cek inspeksi GA', 6),
      caseKpi('Keluhan Resmi Kebersihan atau Kehilangan Perlengkapan Pantry', 'Menjaga kualitas layanan dan kejujuran kerja.', 'Jumlah keluhan kebersihan berulang dari unit kerja', 'Catatan evaluasi HRGA SPV', 3),
    ],
  },
  {
    code: 'HRGA-REC',
    slug: 'recruitment',
    title: 'Recruitment',
    departmentCode: 'HRGA',
    reportsToRoleCode: 'HRGA-SPV',
    hierarchyOrder: 8,
    purpose:
      'Melaksanakan proses pencarian kandidat, penyaringan administrasi, penjadwalan wawancara, serta seleksi awal guna memenuhi kebutuhan tenaga kerja seluruh departemen secara tepat kualifikasi dan waktu.',
    responsibilities: [
      'Memproses formulir Permohonan Tenaga Kerja yang telah disetujui dan menyusun iklan lowongan kerja.',
      'Melakukan sourcing kandidat, seleksi CV, tes awal, serta koordinasi jadwal wawancara bersama user dan HRGA SPV.',
      'Menyusun rekap kandidat lolos, pemeriksaan referensi, serta berkoordinasi dengan HR Personnel untuk penawaran kerja.',
    ],
    recurringActivities: [
      'Penyaringan kandidat aktif dan pembaruan pipeline pelamar per lowongan.',
      'Pelaporan progres pemenuhan lowongan mingguan kepada HRGA SPV dan kepala unit pemohon.',
    ],
    authority: [
      'Menyaring kandidat yang memenuhi syarat kualifikasi minimum sebelum diteruskan ke user wawancara.',
    ],
    internalCoordination: ['HRGA SPV (Atasan Langsung)', 'HR Personnel Staff', 'Manager / SPV Pemohon Tenaga Kerja'],
    externalCoordination: ['Kandidat pelamar, portal lowongan kerja, dan lembaga pendidikan'],
    requirements: [
      'Menguasai teknik wawancara kompetensi dasar, pengelolaan kanal rekrutmen, dan komunikasi persuasif.',
    ],
    deliverables: [
      'Daftar pendek (shortlist) kandidat teruji untuk setiap posisi.',
      'Laporan progres rekrutmen mingguan dan basis data pelamar.',
    ],
    kpis: [
      pctKpi('Ketepatan Waktu Pemenuhan Posisi Kosong (Time-to-Fill)', 'Posisi terisi dalam batas hari SLA yang disepakati.', '(Posisi terisi tepat SLA / Total lowongan dibuka) × 100%', 'Pelacak rekrutmen bulanan', 15, 'monthly'),
      pctKpi('Tingkat Kesesuaian Kandidat yang Lolos ke Wawancara User', 'Kandidat hasil penyaringan dinilai relevan oleh kepala unit.', '(Kandidat dinilai sesuai user / Total kandidat wawancara) × 100%', 'Formulir penilaian wawancara user', 12),
      pctKpi('Tingkat Retensi Karyawan Baru Masa Percobaan 3 Bulan', 'Kandidat yang direkrut bertahan dan beradaptasi baik.', '(Karyawan baru lolos 3 bulan / Total karyawan masuk) × 100%', 'Rekap evaluasi percobaan HRGA', 9, 'quarterly'),
      pctKpi('Kecepatan Respons & Penjadwalan Pelamar Masuk', 'Pelamar potensial dihubungi maksimal 3 hari kerja.', '(Pelamar dihubungi tepat waktu / Total pelamar terseleksi) × 100%', 'Log kanal rekrutmen', 9, 'weekly'),
      pctKpi('Tingkat Penerimaan Penawaran Kerja (Offer Acceptance Rate)', 'Kandidat terpilih menerima tawaran kerja yang diajukan.', '(Penawaran diterima / Total penawaran resmi dikirim) × 100%', 'Catatan offering HRGA', 6),
      pctKpi('Kelengkapan Berkas Hasil Wawancara & Referensi Kandidat', 'Setiap kandidat terpilih memiliki catatan seleksi lengkap.', '(Berkas seleksi lengkap / Total kandidat diterima) × 100%', 'Arsip rekrutmen', 6),
      caseKpi('Keluhan Proses Rekrutmen atau Penundaan Wawancara akibat Miskomunikasi', 'Menjaga citra profesional perusahaan bagi pelamar dan user.', 'Jumlah keluhan atau pembatalan mendadak akibat kelalaian', 'Catatan evaluasi HRGA SPV', 3),
    ],
  },
  {
    code: 'HRGA-LGL',
    slug: 'legal-spv',
    title: 'Legal SPV',
    departmentCode: 'HRGA',
    reportsToRoleCode: 'DIR-DIR',
    hierarchyOrder: 9,
    purpose:
      'Menangani peninjauan aspek hukum perusahaan, perizinan usaha, penyusunan dan audit perjanjian kerja sama, dokumen ketenagakerjaan legal, serta mitigasi risiko hukum.',
    responsibilities: [
      'Menyusun, meninjau, dan memverifikasi kontrak komersial, perjanjian sewa, NDA, PKWT, dan Perjanjian Bersama (PB).',
      'Memantau masa berlaku seluruh izin usaha, akta, merek, dan dokumen legalitas perusahaan.',
      'Memberikan opini hukum atas sengketa pelanggan, vendor, maupun hubungan industrial serta mendampingi penyelesaiannya.',
    ],
    recurringActivities: [
      'Tinjauan draf perjanjian masuk dari unit Sales, FAT, HRGA, dan Operation.',
      'Pemutakhiran daftar izin usaha dan jadwal perpanjangan legalitas.',
    ],
    authority: [
      'Memberikan persetujuan kelayakan hukum (legal clearance) sebelum perjanjian ditandatangani Direksi.',
      'Mewakili koordinasi resmi dengan notaris, konsultan hukum, atau instansi pemerintah atas mandat Direksi.',
    ],
    internalCoordination: ['Direktur (Atasan Langsung)', 'HRGA SPV', 'Finance Manager', 'Operation Manager', 'National Sales Manager'],
    externalCoordination: ['Notaris, instansi perizinan, konsultan hukum, dan mitra legal'],
    requirements: [
      'Sarjana Hukum dengan pengalaman menyusun perjanjian komersial, ketenagakerjaan, dan perizinan perusahaan.',
    ],
    deliverables: [
      'Draf dan hasil tinjauan kontrak komersial & ketenagakerjaan.',
      'Register perizinan dan status kepatuhan hukum perusahaan.',
    ],
    kpis: [
      pctKpi('Ketepatan Waktu Tinjauan Perjanjian & Kontrak Masuk', 'Draf perjanjian ditinjau sesuai SLA tanpa menahan bisnis.', '(Kontrak ditinjau tepat SLA / Total kontrak masuk) × 100%', 'Log permintaan tinjauan legal', 15, 'weekly'),
      pctKpi('Keterkinian Izin Usaha & Dokumen Legalitas Perusahaan', 'Seluruh izin operasional aktif dan diperpanjang sebelum jatuh tempo.', '(Izin aktif tepat waktu / Total izin wajib perusahaan) × 100%', 'Daftar induk perizinan legal', 12, 'quarterly'),
      pctKpi('Kepatuhan Kelengkapan Dokumen Perjanjian Bertanda Tangan', 'Kontrak aktif tersimpan asli lengkap dengan lampiran sah.', '(Kontrak aktif terarsip lengkap / Total kontrak berjalan) × 100%', 'Register arsip kontrak legal', 9),
      pctKpi('Penyelesaian Masalah Hukum atau Somasi Sesuai Rencana Aksi', 'Tindak lanjut kasus piutang macet/sengketa berjalan terukur.', '(Kasus tertangani sesuai tenggat / Total kasus aktif) × 100%', 'Laporan status perkara legal', 9),
      pctKpi('Kualitas Standarisasi Template PKWT, PB, & Perjanjian Kerja Sama', 'Template diperbarui sesuai regulasi terbaru.', '(Template terverifikasi mutakhir / Total template aktif) × 100%', 'Daftar dokumen standar legal', 6, 'quarterly'),
      pctKpi('Kepatuhan Pendampingan Hukum Hubungan Industrial HRGA', 'Kasus kedisiplinan atau PHK diproses sesuai ketentuan UU.', '(Kasus sesuai prosedur legal / Total kasus HRGA) × 100%', 'Berita acara konsultasi HRGA-Legal', 6),
      caseKpi('Denda atau Sanksi Keterlambatan Izin dan Kelalaian Klausul Kontrak', 'Mencegah kerugian akibat izin kedaluwarsa atau cacat hukum.', 'Jumlah sanksi/izin kedaluwarsa atau sengketa klausul kritis', 'Laporan audit Direksi', 3, 'quarterly'),
    ],
  },
];
