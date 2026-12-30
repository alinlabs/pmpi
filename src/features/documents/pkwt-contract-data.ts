import type { EmployeeAddress, EmployeeRecord } from '../../data/schemas/employee-schema';
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import {
  buildHrgaEmployeeSnapshot,
  formatContractPersonName,
  formatDateZeroPaddedId,
  formatFullKtpAddress,
  formatLegalDateSentenceParts,
  generateHrgaOfficialLetterNumber,
  PMPI_OFFICIAL_ENTITY,
  resolveHrgaEmployeeIdentity,
  toRomanMonthUpper,
  type HrgaEmployeeSnapshot,
} from './hrga-legal-helpers';
import { formatDateOnlyId, parseDateOnly } from '../../lib/date-only';
import { calculatePkwtDurationSummary } from './pkwt-duration';

export { calculatePkwtDurationSummary };

export type PkwtEmployeeSnapshot = HrgaEmployeeSnapshot;

export interface PkwtPartyField {
  label: string;
  value: string;
}

export interface PkwtPartyBlock {
  heading: string;
  intro: string;
  fields: readonly PkwtPartyField[];
  closing: string;
}

export interface PkwtArticleSection {
  articleNumber: number;
  title: string;
  paragraphs: readonly string[];
}

export interface PkwtLegalDocumentContent {
  title: string;
  subtitle: string;
  contractNumber: string;
  systemRefNumber: string;
  agreementDateIso: string;
  agreementDateLabel: string;
  durationSummary: string;
  preamble: string;
  firstParty: PkwtPartyBlock;
  secondParty: PkwtPartyBlock;
  recitalsIntro: string;
  recitals: readonly string[];
  transitionClause: string;
  articles: readonly PkwtArticleSection[];
  closingClause: string;
  representativeName: string;
  representativeTitle: string;
}

const INDONESIAN_WEEKDAYS = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
] as const;

export const PKWT_LEGAL_CONSTANTS = {
  title: 'PERJANJIAN KERJA WAKTU TERTENTU',
  subtitle: 'PKWT BARU',
  departmentCode: 'PKWT-PMPI',
  firstPartyRepresentativeName: PMPI_OFFICIAL_ENTITY.defaultHrgaSignerName,
  firstPartyRepresentativeTitle: PMPI_OFFICIAL_ENTITY.defaultHrgaSignerTitle,
  legalBasisNote:
    'Pasal 62 Undang-Undang Nomor 13 Tahun 2003 tentang Ketenagakerjaan serta Peraturan Perusahaan',
} as const;

export function toRomanMonth(monthOneBased: number): string {
  return toRomanMonthUpper(monthOneBased);
}

export function generatePkwtLetterNumber(
  requestDate: string,
  documentNumber?: string,
): string {
  return generateHrgaOfficialLetterNumber('surat-pkwt', requestDate, documentNumber);
}

export function formatPkwtAgreementDayAndDate(dateIso: string): string {
  const parsed = parseDateOnly(dateIso);
  if (!parsed) {
    return dateIso;
  }
  const utcDate = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day));
  const weekday = INDONESIAN_WEEKDAYS[utcDate.getUTCDay()];
  return `${weekday}, ${formatDateZeroPaddedId(dateIso)}`;
}

export function formatEmployeeKtpAddressSummary(address?: EmployeeAddress): string {
  return formatFullKtpAddress(address);
}

export function buildPkwtEmployeeSnapshot(employee: EmployeeRecord): PkwtEmployeeSnapshot {
  return buildHrgaEmployeeSnapshot(employee);
}

export function buildPkwtArticles(params: {
  position: string;
  department: string;
  startDateLabel: string;
  endDateLabel: string;
  contractType?: 'PKWT' | 'PKWTT';
}): readonly PkwtArticleSection[] {
  const { position, department, startDateLabel, endDateLabel, contractType = 'PKWT' } = params;
  const isPermanent = contractType === 'PKWTT';

  return [
    {
      articleNumber: 1,
      title: 'PASAL 1 - KETENTUAN UMUM',
      paragraphs: [
        isPermanent
          ? `1. **Pihak Pertama** dengan ini sepakat untuk mempekerjakan **Pihak Kedua** sebagai karyawan tetap (waktu tidak tertentu) sebagaimana **Pihak Kedua** setuju untuk bekerja sebagai Karyawan **Pihak Pertama** dalam suatu hubungan kerja berdasarkan Perjanjian kerja untuk waktu tidak tertentu sebagaimana diatur dalam **Perjanjian** ini dengan jabatan sebagai *${position}* pada Departemen *${department}*.`
          : `1. **Pihak Pertama** dengan ini sepakat untuk mempekerjakan **Pihak Kedua** sebagai karyawan dengan jangka waktu tertentu sebagaimana **Pihak Kedua** setuju untuk bekerja sebagai Karyawan **Pihak Pertama** dalam suatu hubungan kerja berdasarkan Perjanjian kerja untuk jangka waktu tertentu tersebut sebagaimana yang akan diatur dalam **Perjanjian** ini dengan jabatan sebagai *${position}* pada Departemen *${department}*.`,
        '2. **Pihak Kedua** sepakat untuk melaksanakan pekerjaan tambahan di luar ruang lingkup tersebut sebagaimana dimaksud ayat (1) yang ditugaskan oleh **Pihak Pertama** sepanjang untuk mendukung kepentingan ruang lingkup pekerjaan tersebut.',
        '3. **Pihak Kedua** bersedia setiap saat untuk dialih tugaskan ke Departemen / Cabang dan atau anak Perusahaan di dalam kelompok perusahaan **Pihak Pertama** yang telah ada atau yang akan diadakan kemudian sesuai dengan kebutuhan **Pihak Pertama**.',
        '4. Perjanjian ini merupakan perjanjian antara **Pihak Pertama** dan **Pihak Kedua**. **Pihak Kedua** tidak dapat memindahkan atau mengalihkan dengan cara apapun seluruh atau sebagian dari isi Perjanjian ini kepada Pihak Ketiga atau pihak manapun juga, tanpa terlebih dahulu mendapat persetujuan secara tertulis dari **Pihak Pertama**.',
      ],
    },
    {
      articleNumber: 2,
      title: 'PASAL 2 - HAK DAN KEWAJIBAN PARA PIHAK',
      paragraphs: [
        '1. Hak Dan Kewajiban Pihak Pertama :',
        'a **Pihak Pertama** berhak untuk menerima hasil pekerjaan yang baik dan benar dari **Pihak Kedua** dengan ruang lingkup pekerjaan dalam Perjanjian ini;',
        'b **Pihak Pertama** berhak untuk membuat keputusan dan/atau kebijakan dalam rangka melaksanakan Perjanjian ini;',
        'c **Pihak Pertama** berkewajiban untuk memberikan upah kepada **Pihak Kedua** dengan ketentuan sebagaimana yang diatur dalam Perjanjian ini.',
        '2. Hak Dan Kewajiban Pihak Kedua :',
        'a. **Pihak Kedua** berhak untuk menerima upah dari **Pihak Pertama** dengan ketentuan sebagaimana yang diatur dalam Perjanjian ini;',
        'b. **Pihak Kedua** wajib hadir ditempat kerja sesuai jam kerja yang sudah ditentukan **Pihak Pertama** dan siap melaksanakan tugas tepat waktu;',
        'c. **Pihak Kedua** harus menjaga citra dan kewibawaan / pribadi dari **Pihak Pertama**, didalam tempat bertugas / kantor maupun di masyarakat umum dan mentaati ketentuan rahasia **Pihak Pertama**;',
        'd. **Pihak Kedua** wajib mendayagunakan seluruh pengetahuan dan keahliannya demi kemajuan **Pihak Pertama** pada umumnya dan bagi diri **Pihak Kedua** dengan sendiri pada khususnya, serta menjadi contoh yang baik bagi rekan kerja dan pihak lain yang berhubungan baik langsung maupun tidak langsung dengan **Pihak Kedua**;',
        'e. **Pihak Kedua** wajib melaksanakan :',
        '- Peraturan Perusahaan;',
        '- Perjanjian Kerja;',
        '- Standart Operational Procedure (SOP);',
        '- Aturan Pencapaian Target;',
        '- Peraturan-peraturan/Ketentuan-ketentuan **Pihak Pertama** dalam bentuk lain ditetapkan oleh **Pihak Pertama** yang dapat berubah sewaktu-waktu, yang perubahannya disesuaikan dengan kondisi **Pihak Pertama**.',
        '**Pihak Kedua** menerima segala konsekuensi yang akan diberikan oleh **Pihak Pertama** apabila **Pihak Kedua** tidak melaksanakan segala ketentuan tersebut.',
      ],
    },
    {
      articleNumber: 3,
      title: 'PASAL 3 - BERLAKU DAN BERAKHIRNYA PERJANJIAN',
      paragraphs: [
        isPermanent
          ? `1. Perjanjian ini berlaku terhitung sejak tanggal ***${startDateLabel}*** untuk jangka waktu tidak tertentu (karyawan tetap) sesuai ketentuan Peraturan Perusahaan dan peraturan perundang-undangan yang berlaku.`
          : `1. Perjanjian ini berlaku terhitung sejak tanggal ***${startDateLabel}*** dan berakhir pada tanggal ***${endDateLabel}***.`,
        '2. **Pihak Pertama** berhak memperpanjang Perjanjian ini sesuai dengan kondisi dan kebijakan **Pihak Pertama** dengan mengikuti ketentuan dalam perundang-undangan yang berlaku.',
        '3. **Pihak Kedua** bersama ini menyatakan bahwa melepaskan hak-haknya yang tercantum dalam Pasal 62 Undang-Undang Nomor 13 Tahun 2003 tentang Ketenagakerjaan **Pihak Pertama** atas pengakhiran hubungan kerja dalam Perjanjian ini dan tidak menuntut atas pembayaran ganti rugi kepada **Pihak Pertama**, sehubungan dengan hal-hal sebagai berikut :',
        'a. **Pihak Kedua** tidak dapat menunjukan kinerja yang baik dan memenuhi target yang ditentukan oleh **Pihak Pertama**;',
        'b. **Pihak Kedua** yang tidak berhasil memenuhi target tersebut berdasarkan penilaian **Pihak Pertama** dan dinyatakan tidak mampu maka **Pihak Kedua** dianggap mengundurkan diri;',
        'c. Memberitahukan kepada pihak lain tanpa hak atau tanpa izin **Pihak Pertama** tentang segala sesuatu yang menyangkut rahasia **Pihak Pertama**;',
        'd. Melalaikan tugas dan kewajibannya dan telah mendapat peringatan secara patut dari **Pihak Pertama**;',
        'e. Membujuk atau menghasut teman sekerja untuk melakukan sesuatu yang bertentangan dengan hukum;',
        'f. Dengan sengaja tidak mematuhi atau tetap menolak untuk mentaati perintah/petunjuk atasan dalam hal ini adalah **Pihak Pertama**;',
        'g. Melanggar ketentuan dan hal-hal lainnya yang telah ditetapkan dan diatur dalam Perjanjian ini;',
        'h. **Pihak Kedua** mangkir selama 5 (lima) hari kerja atau berturut-turut tanpa keterangan secara tertulis yang dilengkapi dengan bukti yang sah dan telah dipanggil dengan patut dan tertulis sebanyak 2 (dua) kali;',
        'i. Melakukan kesalahan-kesalahan yang dianggap besar dan merugikan **Pihak Pertama**, misalnya : pencurian, terlibat kegiatan-kegiatan subversif terlarang, mengancam atasan ataupun rekan karyawan, melakukan penganiayaan kepada atasan maupun rekan kerja lainnya, melakukan tindakan kriminal dan tindakan yang menyimpang dari hukum serta membuat kekacauan di tempat kerja, memberikan keterangan palsu, memalsukan jam-jam kerja, menerima suap, menolak tugas yang wajar dari atasan, mabuk-mabukan, menggunakan dan mengedarkan narkotika ataupun zat aditif sejenis lainnya, melalaikan tugas dan kewajiban sehingga menimbulkan kerugian bagi **Pihak Pertama**.',
        '4. Apabila Perjanjian ini berakhir sebagaimana tersebut dalam ayat (1), ayat (3) dan/atau atas kesepakatan **Para Pihak** maka seluruh ketentuan hak dan kewajiban yang timbul antara **Para Pihak** juga menjadi berakhir. Atas pengakhiran tersebut **Para Pihak** sepakat untuk tidak saling menuntut perihal hak dan kewajiban yang belum dijalani.',
      ],
    },
    {
      articleNumber: 4,
      title: 'PASAL 4 - WAKTU KERJA',
      paragraphs: [
        '1. Waktu Kerja **Pihak Kedua** ditentukan oleh **Pihak Pertama** sesuai dengan kebutuhan **Pihak Pertama**. Dan **Pihak Kedua** menyatakan kesanggupannya untuk mengikuti waktu kerja yang diatur dan ditentukan oleh **Pihak Pertama**',
        '2. Jika **Pihak Kedua** ditugaskan ke luar kota, maka waktu kerja dan aturan yang dipakai adalah waktu kerja dan aturan tempat yang dituju. Tidak ada hari libur nasional maupun cuti bersama jika karyawan berada di luar kota.',
        '3. **Pihak Kedua** diharapkan menyelesaikan tugas dan tanggung jawab yang diberikan **Pihak Pertama** setiap hari tanpa menunda pekerjaan tersebut walaupun melebihi jam kerja normatif.',
      ],
    },
    {
      articleNumber: 5,
      title: 'PASAL 5 - UPAH',
      paragraphs: [
        '1. Selama hubungan kerja antara **Pihak Pertama** dan **Pihak Kedua** masih berjalan, maka **Pihak Pertama** berkewajiban untuk membayar upah kepada **Pihak Kedua** sesuai Surat Kesepakatan Kondisi terlampir.',
        '2. **Pihak Kedua** berhak diikutsertakan dalam program Badan Penyelenggara Jaminan Sosial (BPJS) oleh **Pihak Pertama** sesuai ketentuan perundang-undangan yang berlaku.',
        '3. Ketentuan tentang Upah Karyawan tunduk pada Peraturan Perusahaan dan Peraturan Perundang-undangan yang berlaku.',
      ],
    },
    {
      articleNumber: 6,
      title: 'PASAL 6 - TATA TERTIB',
      paragraphs: [
        '1. **Pihak Kedua** wajib mematuhi dan menjalankan ketentuan-ketentuan, tidak melakukan hal-hal yang telah dilarang dalam Peraturan Perusahaan dan / atau Peraturan Perundang-undangan yang saat ini berlaku atau akan berlaku di kemudian hari',
        '2. **Pihak Kedua** dilarang menyebarkan informasi (lisan/tulisan) apapun milik **Pihak Pertama** kepada pihak lain baik selama maupun setelah hubungan kerja berakhir, tanpa persetujuan terlebih dahulu dari **Pihak Pertama**.',
        '3. Apabila **Pihak Kedua** tidak masuk bekerja karena sakit, maka **Pihak Kedua** wajib menunjukan surat keterangan dokter kepada **Pihak Pertama** saat masuk kerja. Setiap ketidak hadiran karena alasan apapun, **Pihak Kedua** wajib untuk segera melaporkan kepada **Pihak Pertama**.',
        '4. **Pihak Kedua** pada saat masih bekerja di **Pihak Pertama** dilarang untuk bekerja di instansi lain/perusahaan lain/membuka usaha sejenis dengan usaha **Pihak Pertama**.',
        '5. **Pihak Kedua** dilarang melakukan kegiatan usaha yang sejalan dan sejenis dengan kegiatan usaha **Pihak Pertama**.',
        '6. **Pihak Kedua** dilarang untuk menggunakan peralatan apapun milik **Pihak Pertama** untuk kepentingan di luar kepentingan usaha **Pihak Pertama** atau untuk kepentingan pribadinya.',
        '7. Semua karya dan hasil karya intelektual **Pihak Kedua** (termasuk namun tidak terbatas pada hasil rekayasa desain, proses dan sistem) yang dilaksanakan dan diproduksi dalam masa hubungan kerja ini sepenuhnya merupakan milik **Pihak Pertama**.',
        '8. **Pihak Kedua** dilarang membeli barang di perusahaan **Pihak Pertama** dengan maksud/tujuan untuk dijual kembali pada pihak lain.',
        '9. **Pihak Kedua** dilarang memberikan keterangan palsu atau dipalsukan.',
        '10. **Pihak Kedua** dilarang menyalahgunakan atau memanfaatkan jabatan, tugas, wewenang, atau tanggung jawab yang diberikan **Pihak Pertama** untuk kepentingan atau keuntungan pribadi dan atau Pihak Ketiga.',
        '11. Sanksi atas pelanggaran larangan tersebut, maka **Pihak Kedua** menyatakan mengundurkan diri tanpa syarat sebagai karyawan **Pihak Pertama**.',
      ],
    },
    {
      articleNumber: 7,
      title: 'PASAL 7 - LAIN-LAIN',
      paragraphs: [
        'Hal-hal lain yang tidak dan/atau belum cukup diatur dalam Perjanjian ini diatur dan/atau ditetapkan lebih lanjut dalam Surat Keputusan Direksi, Peraturan Perusahaan dan Standart Operational Procedure (SOP) beserta turunan-turunannya.',
      ],
    },
    {
      articleNumber: 8,
      title: 'PASAL 8 - PENYELESAIAN PERSELISIHAN DAN DOMISILI HUKUM',
      paragraphs: [
        '1. Setiap dan semua sengketa, perbedaan pendapat dan perselisihan diantara **Para Pihak** sehubungan dengan Perjanjian ini akan, sepanjang dimungkinkan, diselesaikan secara musyawarah untuk mufakat diantara **Para Pihak**.',
        '2. Apabila musyawarah dan mufakat tidak tercapai, maka **Para Pihak** akan menyerahkan penyelesaiannya melalui Dinas Tenaga Kerja Kota Jakarta Utara.',
        '3. Apabila cara penyelesaian sebagaimana yang disebutkan dalam ayat 2 (dua) masih tidak dapat terselesaikan, maka **Para Pihak** sepakat akan menyelesaikannya melalui Pengadilan Hubungan Industrial Kota Jakarta.',
      ],
    },
  ];
}

export function buildPkwtLegalDocumentContent(params: {
  request: Extract<SubmissionRequest, { category: 'surat-pkwt' }>;
  companyName: string;
  employeeRecord?: EmployeeRecord | null;
}): PkwtLegalDocumentContent {
  const { request, employeeRecord } = params;
  const identity = resolveHrgaEmployeeIdentity({
    employee: request.employee,
    snapshot: request.details.employeeSnapshot,
    employeeRecord,
  });

  const startDateLabel = request.details.startDate
    ? formatDateZeroPaddedId(request.details.startDate)
    : '................';
  const endDateLabel = request.details.endDate
    ? formatDateZeroPaddedId(request.details.endDate)
    : '................';
  const isPermanent = request.details.contractType === 'PKWTT';
  const duration = isPermanent
    ? { valid: true, label: 'Waktu Tidak Tertentu (Tetap)' }
    : calculatePkwtDurationSummary(
        request.details.startDate,
        request.details.endDate ?? '',
      );
  const agreementDateLabel = request.requestDate
    ? formatDateZeroPaddedId(request.requestDate)
    : '................';
  const dateParts = formatLegalDateSentenceParts(request.requestDate);
  const rawGeneratedLetterNumber = generatePkwtLetterNumber(
    request.requestDate,
    request.documentNumber,
  );
  const contractNumber =
    request.details.contractNumber?.trim() ||
    (isPermanent
      ? rawGeneratedLetterNumber.replace(/\bPKWT\b/, 'PKWTT')
      : rawGeneratedLetterNumber);

  const representativeName = formatContractPersonName(
    request.details.representativeName?.trim() ||
      PMPI_OFFICIAL_ENTITY.defaultHrgaSignerName,
  );
  const representativeTitle =
    request.details.representativeTitle?.trim() ||
    PMPI_OFFICIAL_ENTITY.defaultHrgaSignerTitle;

  const streetValue =
    identity.ktpStreet && identity.ktpStreet !== '-'
      ? identity.ktpStreet
      : identity.ktpAddress;

  return {
    title: isPermanent
      ? 'PERJANJIAN KERJA WAKTU TIDAK TERTENTU'
      : PKWT_LEGAL_CONSTANTS.title,
    subtitle: isPermanent ? 'PKWTT BARU' : PKWT_LEGAL_CONSTANTS.subtitle,
    contractNumber,
    systemRefNumber: request.documentNumber,
    agreementDateIso: request.requestDate,
    agreementDateLabel,
    durationSummary: duration.label,
    preamble: isPermanent
      ? `Pada hari ini ${dateParts.dayUpper} tanggal ${dateParts.dateWordsUpper} bulan ${dateParts.monthUpper} tahun ${dateParts.yearWordsUpper} di **${PMPI_OFFICIAL_ENTITY.companyNameUpper}** dibuat, diadakan dan ditandatangani Surat Perjanjian Kerja Waktu Tidak Tertentu (selanjutnya disebut sebagai "**Perjanjian**") oleh dan antara :`
      : `Pada hari ini ${dateParts.dayUpper} tanggal ${dateParts.dateWordsUpper} bulan ${dateParts.monthUpper} tahun ${dateParts.yearWordsUpper} di **${PMPI_OFFICIAL_ENTITY.companyNameUpper}** dibuat, diadakan dan ditandatangani Surat Perjanjian Kerja Waktu Tertentu (selanjutnya disebut sebagai "**Perjanjian**") oleh dan antara :`,
    firstParty: {
      heading: 'I.',
      intro: `**${PMPI_OFFICIAL_ENTITY.companyNameUpper}**, berkedudukan di Jakarta Utara dalam hal ini diwakili oleh :`,
      fields: [
        { label: 'Nama', value: representativeName },
        { label: 'Jabatan', value: representativeTitle },
      ],
      closing:
        'bertindak untuk dan atas nama Perseroan yang selanjutnya disebut sebagai **“Pihak Pertama”.**',
    },
    secondParty: {
      heading: 'II.',
      intro: '',
      fields: [
        { label: 'Nama', value: identity.fullName || '-' },
        { label: 'No. KTP', value: identity.nationalId },
        { label: 'Tempat/Tgl lahir', value: identity.birthPlaceDate },
        { label: 'Jenis Kelamin', value: identity.gender },
        { label: 'Alamat sesuai KTP', value: streetValue },
        { label: 'Desa/Kelurahan', value: identity.ktpVillage },
        { label: 'Kecamatan', value: identity.ktpDistrict },
        { label: 'Kabupaten/Kota', value: identity.ktpCity },
        { label: 'No. Telp/HP', value: identity.phoneNumber },
      ],
      closing:
        'Dalam hal ini bertindak untuk dan atas namanya sendiri, untuk selanjutnya disebut sebagai **“Pihak Kedua”;**',
    },
    recitalsIntro:
      '**Pihak Pertama** dan **Pihak Kedua** untuk selanjutnya secara bersama-sama disebut sebagai **“Para Pihak”** dan masing-masing disebut **“Pihak”**, terlebih dahulu menerangkan hal-hal sebagai berikut :',
    recitals: isPermanent
      ? [
          `1. Bahwa **Pihak Pertama** adalah suatu perseroan terbatas yang bergerak di bidang usaha ${PMPI_OFFICIAL_ENTITY.businessLine} yang membutuhkan pekerja tetap untuk mendukung kegiatan usaha perusahaan;`,
          '2. Bahwa **Pihak Kedua** adalah calon karyawan yang telah memenuhi kualifikasi dan persyaratan yang ditetapkan oleh **Pihak Pertama** dan bersedia untuk menjadi karyawan tetap **Pihak Pertama** sesuai dengan kebutuhan **Pihak Pertama**.',
        ]
      : [
          `1. Bahwa **Pihak Pertama** adalah suatu perseroan terbatas yang bergerak di bidang usaha ${PMPI_OFFICIAL_ENTITY.businessLine} yang membutuhkan pekerja guna menyelesaikan pekerjaan yang bersifat sementara dan untuk jangka waktu tertentu;`,
          '2. Bahwa **Pihak Kedua** adalah calon karyawan yang telah memenuhi kualifikasi dan persyaratan yang ditetapkan oleh **Pihak Pertama** dan bersedia untuk menjadi karyawan **Pihak Pertama** sesuai dengan kebutuhan **Pihak Pertama** dan bersedia pula untuk bekerja dengan jangka waktu tertentu.',
        ],
    transitionClause:
      'Berdasarkan hal-hal tersebut di atas, selanjutnya **Para Pihak** saling setuju dan sepakat untuk menandatangani Perjanjian ini berdasarkan syarat-syarat dan ketentuan-ketentuan sebagai berikut:',
    articles: buildPkwtArticles({
      position: request.employee.position.trim() || '................',
      department: request.employee.department.trim() || '................',
      startDateLabel,
      endDateLabel,
      contractType: isPermanent ? 'PKWTT' : 'PKWT',
    }),
    closingClause:
      'Demikianlah Perjanjian ini diadakan, dibuat dan ditandatangani pada hari, tanggal, bulan dan tahun sebagaimana disebutkan dimuka oleh **Para Pihak** tanpa paksaan dari pihak manapun juga dan masing masing dalam keadaan sehat jasmani dan rohani.',
    representativeName,
    representativeTitle,
  };
}

export { formatDateOnlyId };
