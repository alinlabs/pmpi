import { formatDateOnlyId, parseDateOnly } from '../../lib/date-only';

export type TerminationReasonKind = 'habis-kontrak' | 'resign' | 'kesepakatan';

export function resolveTerminationReasonKindFromTypeCode(
  typeCode?: string | null,
): TerminationReasonKind {
  switch (typeCode) {
    case 'PB_PENGAKHIRAN_RESIGN':
    case 'BIPARTITE_RESIGN':
      return 'resign';
    case 'PB_PENGAKHIRAN_KESEPAKATAN':
    case 'BIPARTITE_KESEPAKATAN':
      return 'kesepakatan';
    case 'PB_PENGAKHIRAN_HABIS_KONTRAK':
    case 'BIPARTITE_HABIS_KONTRAK':
    default:
      return 'habis-kontrak';
  }
}

export function resolveTerminationReasonLabel(kind: TerminationReasonKind): string {
  switch (kind) {
    case 'resign':
      return 'Pengunduran Diri / Resign';
    case 'kesepakatan':
      return 'Kesepakatan Bersama / Kustom';
    case 'habis-kontrak':
    default:
      return 'Habis Kontrak (PKWT Berakhir)';
  }
}

export function formatTitleCaseWeekdayId(isoDate: string): string {
  const parsed = parseDateOnly(isoDate);
  if (!parsed) return '................';
  const utc = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day, 12, 0, 0));
  const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'] as const;
  return days[utc.getUTCDay()] ?? '................';
}

export function formatDdMmYyyyDash(isoDate: string): string {
  const parsed = parseDateOnly(isoDate);
  if (!parsed) return '..-..-....';
  const dd = String(parsed.day).padStart(2, '0');
  const mm = String(parsed.month).padStart(2, '0');
  const yyyy = String(parsed.year);
  return `${dd}-${mm}-${yyyy}`;
}

export function toTitleCaseIndonesian(value: string): string {
  return value
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

export function formatBipartiteMeetingDateLine(isoDate: string): string {
  if (!isoDate.trim()) return '................';
  const weekday = formatTitleCaseWeekdayId(isoDate);
  return `${weekday}, ${formatDateOnlyId(isoDate)}`;
}

export interface PbPengakhiranClauses {
  reasonKind: TerminationReasonKind;
  point3Text: string;
  pasal1Text: string;
  pasal2Text: string;
  pasal3Text: string;
  pasal4Text: string;
}

export function buildPbPengakhiranClauses(params: {
  reasonKind: TerminationReasonKind;
  effectiveDateIso: string;
  customReasonText?: string | null;
  compensationNote?: string | null;
}): PbPengakhiranClauses {
  const effectiveLabel = params.effectiveDateIso.trim()
    ? formatDateOnlyId(params.effectiveDateIso)
    : '................';
  const customReason = params.customReasonText?.trim();
  const extraComp = params.compensationNote?.trim();

  let point3Text: string;
  let pasal1Text: string;

  if (params.reasonKind === 'resign') {
    point3Text = `Bahwa pada perkembangannya, dikarenakan PIHAK KEDUA mengundurkan diri atas kemauan sendiri dari pekerjaannya, maka Para Pihak melakukan Pemutusan Hubungan Kerja, yang efektif terhitung sejak tanggal ${effectiveLabel};`;
    pasal1Text = `Bahwa Para Pihak sepakat melakukan Pemutusan Hubungan Kerja dikarenakan PIHAK KEDUA mengundurkan diri atas kemauan sendiri dari pekerjaannya, yang efektif terhitung sejak tanggal ${effectiveLabel} dan Para Pihak menyetujuinya.`;
  } else if (params.reasonKind === 'kesepakatan') {
    const reasonPhrase = customReason || 'adanya kesepakatan bersama antara Para Pihak';
    point3Text = `Bahwa pada perkembangannya, dikarenakan ${reasonPhrase}, maka Para Pihak melakukan Pemutusan Hubungan Kerja, yang efektif terhitung sejak tanggal ${effectiveLabel};`;
    pasal1Text = `Bahwa Para Pihak sepakat melakukan Pemutusan Hubungan Kerja dikarenakan ${reasonPhrase}, yang efektif terhitung sejak tanggal ${effectiveLabel} dan Pihak Kedua menyetujuinya.`;
  } else {
    point3Text = `Bahwa pada perkembangannya, dikarenakan PIHAK KEDUA telah berakhir masa kontrak kerja, maka Pihak Pertama melakukan Pemutusan Hubungan Kerja, yang efektif terhitung sejak tanggal ${effectiveLabel};`;
    pasal1Text = `Bahwa Para Pihak sepakat, Pihak Pertama melakukan Pemutusan Hubungan Kerja dikarenakan PIHAK KEDUA telah berakhir masa kontrak kerja, yang efektif terhitung sejak tanggal ${effectiveLabel} dan Pihak Kedua menyetujuinya.`;
  }

  const basePasal2 =
    'Bahwa atas Pemutusan Hubungan Kerja sebagaimana yang terurai pada Pasal 1 Perjanjian Bersama (PB) ini, maka Pihak Kedua sepakat menerima hak–hak hubungan kerja sesuai dengan Ketentuan Peraturan Perundang–Undangan Ketenagakerjaan yang berlaku dari Pihak Pertama dan Pihak Kedua menyetujuinya.';
  const pasal2Text = extraComp ? `${basePasal2} ${extraComp}` : basePasal2;

  const pasal3Text =
    'Bahwa setelah Para Pihak menandatangani Perjanjian Bersama (PB) ini, maka hubungan kerja antara Pihak Pertama dengan Pihak Kedua dinyatakan putus/berakhir dan begitu pun mengenai hak–hak berakhirnya hubungan kerja serta hak–hak selama hubungan kerja berlangsung juga dinyatakan selesai secara tuntas.';

  const pasal4Text =
    'Bahwa dengan berakhirnya hubungan kerja serta selesainya hak–hak hubungan kerja selama hubungan kerja berlangsung antara Pihak Pertama dengan Pihak Kedua, maka dikemudian hari Para Pihak sepakat tidak akan melakukan tuntutan–tuntutan hukum, baik tuntutan Pidana, tuntutan Perdata, maupun tuntutan hak–hak hubungan kerja lainnya yang diatur dalam Ketentuan Peraturan Perundang–Undangan Ketenagakerjaan yang berlaku maupun tuntutan lainnya dalam bentuk apapun.';

  return {
    reasonKind: params.reasonKind,
    point3Text,
    pasal1Text,
    pasal2Text,
    pasal3Text,
    pasal4Text,
  };
}

export interface RisalahBipartiteClauses {
  reasonKind: TerminationReasonKind;
  companyOpinion1: string;
  companyOpinion2: string;
  workerOpinion1: string;
  workerOpinion2: string;
  finalAgreement: string;
}

export function buildRisalahBipartiteClauses(params: {
  reasonKind: TerminationReasonKind;
  effectiveDateIso: string;
  customReasonText?: string | null;
  companyOpinionNote?: string | null;
  workerOpinionNote?: string | null;
  finalAgreementNote?: string | null;
}): RisalahBipartiteClauses {
  const effectiveLabel = params.effectiveDateIso.trim()
    ? formatDateOnlyId(params.effectiveDateIso)
    : '................';
  const customReason = params.customReasonText?.trim();

  let companyOpinion1: string;
  let workerOpinion1: string;
  let finalAgreement: string;

  if (params.reasonKind === 'resign') {
    companyOpinion1 = `Bahwa PT PUTRA MANDIRI PERKASA INDONESIA menerima permohonan pengunduran diri Pekerja dan melaksanakan Pemutusan Hubungan Kerja efektif per tanggal ${effectiveLabel} dikarenakan Pihak Kedua mengundurkan diri atas kemauan sendiri;`;
    workerOpinion1 = `Pihak Kedua mengajukan pengunduran diri atas kemauan sendiri dan menerima Pemutusan Hubungan Kerja efektif per tanggal ${effectiveLabel};`;
    finalAgreement =
      'Para Pihak setuju dan sepakat akan menjalankan Pemutusan Hubungan Kerja dikarenakan Pihak Kedua mengundurkan diri atas kemauan sendiri dengan ketentuan sebagaimana disampaikan Para Pihak diatas.';
  } else if (params.reasonKind === 'kesepakatan') {
    const reasonPhrase = customReason || 'adanya kesepakatan bersama antara Para Pihak';
    companyOpinion1 = `Bahwa PT PUTRA MANDIRI PERKASA INDONESIA akan melaksanakan Pemutusan Hubungan Kerja kepada Pekerja efektif per tanggal ${effectiveLabel} dikarenakan ${reasonPhrase};`;
    workerOpinion1 = `Pihak Kedua menerima Pemutusan Hubungan Kerja yang dilakukan oleh PT Putra Mandiri Perkasa Indonesia efektif per tanggal ${effectiveLabel} dikarenakan ${reasonPhrase};`;
    finalAgreement = `Para Pihak setuju dan sepakat akan menjalankan Pemutusan Hubungan Kerja dikarenakan ${reasonPhrase} dengan ketentuan sebagaimana disampaikan Para Pihak diatas.`;
  } else {
    companyOpinion1 = `Bahwa PT PUTRA MANDIRI PERKASA INDONESIA akan melaksanakan Pemutusan Hubungan Kerja kepada Pekerja efektif per tanggal ${effectiveLabel} dikarenakan Pihak Kedua telah berakhir masa kontrak kerja;`;
    workerOpinion1 = `Pihak Kedua menerima Pemutusan Hubungan Kerja yang dilakukan oleh PT Putra Mandiri Perkasa Indonesia efektif per tanggal ${effectiveLabel} dikarenakan Pihak Kedua telah berakhir masa kontrak;`;
    finalAgreement =
      'Para Pihak setuju dan sepakat akan menjalankan Pemutusan Hubungan Kerja dikarenakan Pihak Kedua telah berakhir masa kontrak kerja dengan ketentuan sebagaimana disampaikan Para Pihak diatas.';
  }

  const companyOpinion2 =
    'Bahwa atas pelaksanaan tersebut, Pihak Pertama akan memberikan hak-hak hubungan kerja sesuai dengan Ketentuan Peraturan Perundang–Undangan Ketenagakerjaan yang berlaku kepada Pihak Kedua.';
  const workerOpinion2 =
    'Bahwa Pihak Kedua menerima hak-hak hubungan kerja sesuai dengan Ketentuan Peraturan Perundang-undangan Ketenagakerjaan yang berlaku dari pihak pertama,';

  const appendNote = (base: string, note?: string | null) =>
    note?.trim() ? `${base} ${note.trim()}` : base;

  return {
    reasonKind: params.reasonKind,
    companyOpinion1: appendNote(companyOpinion1, params.companyOpinionNote),
    companyOpinion2,
    workerOpinion1: appendNote(workerOpinion1, params.workerOpinionNote),
    workerOpinion2,
    finalAgreement: appendNote(finalAgreement, params.finalAgreementNote),
  };
}

export const PB_PENGAKHIRAN_TYPE_CODES: readonly string[] = [
  'PB_PENGAKHIRAN_HABIS_KONTRAK',
  'PB_PENGAKHIRAN_RESIGN',
  'PB_PENGAKHIRAN_KESEPAKATAN',
];

export const RISALAH_BIPARTITE_TYPE_CODES: readonly string[] = [
  'BIPARTITE_HABIS_KONTRAK',
  'BIPARTITE_RESIGN',
  'BIPARTITE_KESEPAKATAN',
];

export const SURAT_PENGUNDURAN_DIRI_TYPE_CODES: readonly string[] = [
  'RESIGN_ATAS_KEMAUAN_SENDIRI',
  'RESIGN_ALASAN_PRIBADI',
];

export const DEFAULT_BIPARTITE_TIME = '11:00 WIB – selesai';
export const DEFAULT_BIPARTITE_PLACE = 'PT Putra Mandiri Perkasa Indonesia';
export const DEFAULT_BIPARTITE_AGENDA = 'Perundingan Bipartit';
