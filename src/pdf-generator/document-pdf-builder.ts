import type { jsPDF } from 'jspdf';
import autoTable, { type RowInput } from 'jspdf-autotable';
import type { SubmissionRequest } from '../data/schemas/submission-request-schema';
import { formatContractPersonName } from '../features/employees/employee-proper-case';
import { formatDateOnlyId } from '../lib/date-only';
import {
  resolveCombinedSignatureColumns,
  resolveDefaultSupervisorPosition,
  resolveDispensasiApprover,
  resolveHrgaSpvSigner,
} from '../features/documents/document-signature-config';
import {
  buildPreviewSections,
  type PreviewDetailRow,
} from '../pages/dokumen/document-preview-sections';
import { PDF_FONT_FAMILY } from './fonts/register-cambria';
import { buildHrgaSubmissionPdf } from './hrga-pdf-builders';
import { buildUmumSubmissionPdf } from './umum-pdf-builders';
import {
  A4_LAYOUT,
  PDF_COLORS,
  createA4PdfDoc,
  drawPdfA4Header,
  drawPdfDeclarationAndSignatures,
  drawPdfSectionTitle,
  getLastAutoTableY,
  stampPdfA4Footers,
  toPdfSafeText,
  type PdfSignatureSlot,
} from './pdf-layout';
import { buildSubmissionPdfFilename } from './pdf-filename';
import type { SubmissionDocumentPdfPayload } from './types';

export function getDocumentDeclarationText(request: SubmissionRequest): string {
  switch (request.category) {
    case 'surat-pkwt':
      return 'Perjanjian Kerja Waktu Tertentu (PKWT) ini dibuat oleh Pihak Perusahaan dan Pihak Karyawan secara sadar dan tanpa paksaan, serta mengikat kedua belah pihak sesuai jangka waktu dan ketentuan peraturan perusahaan yang berlaku.';
    case 'surat-offering':
      return 'Surat Penawaran Kerja (Offering Letter) ini disampaikan secara resmi oleh perusahaan dan berlaku apabila ditandatangani oleh penerima penawaran sesuai batas konfirmasi yang ditetapkan.';
    case 'pakta-integritas':
      return 'Dengan ini saya menyatakan berkomitmen penuh menjaga integritas, kerahasiaan data, kepatuhan terhadap SOP perusahaan, serta menghindari segala bentuk benturan kepentingan maupun gratifikasi dalam menjalankan tugas.';
    case 'perjanjian-kerahasiaan':
      return 'Dengan ditandatanganinya Perjanjian Kerahasiaan (NDA) ini, Pihak Kedua berjanji menjaga seluruh informasi rahasia milik Pihak Pertama dan tidak menyalahgunakannya selama masa kerja maupun setelah hubungan kerja berakhir.';
    case 'pb-kompensasi':
      return 'Dengan ditandatanganinya Perjanjian Bersama Kompensasi ini, kedua belah pihak sepakat mengenai perhitungan serta pembayaran uang kompensasi dan hak sebagaimana tercantum di atas serta menyatakan penyelesaian tersebut telah diterima dengan baik.';
    case 'surat-phk':
      return 'Dengan ditandatanganinya Surat Pemutusan Hubungan Kerja (PHK) ini, hubungan kerja dinyatakan berakhir sejak tanggal efektif di atas dan kedua belah pihak telah menyelesaikan seluruh hak, kewajiban, serta serah terima aset perusahaan.';
    case 'pb-pengakhiran':
      return 'Dengan ditandatanganinya Perjanjian Bersama (PB) ini, hubungan kerja antara Pihak Pertama dan Pihak Kedua dinyatakan putus/berakhir dan kedua belah pihak sepakat menyelesaikan hak-hak sesuai peraturan perundang-undangan.';
    case 'risalah-bipartite':
      return 'Risalah Perundingan Bipartit ini dibuat sebagai berita acara resmi perundingan antara Pihak Pertama dan Pihak Kedua mengenai Pemutusan Hubungan Kerja, dilengkapi Daftar Hadir peserta.';
    case 'sk-kerja':
      return 'Demikian Surat Keterangan Kerja (SK Kerja) ini diterbitkan dengan sebenar-benarnya untuk menerangkan status kepegawaian aktif karyawan yang bersangkutan dan dipergunakan sebagaimana mestinya.';
    case 'surat-referensi':
      return 'Demikian Surat Referensi / Pengalaman Kerja (Paklaring) ini diterbitkan dengan sebenar-benarnya atas masa kerja karyawan di perusahaan untuk dapat dipergunakan sebagaimana mestinya.';
    case 'surat-teguran':
      return 'Surat Teguran ini diterbitkan sebagai bentuk pembinaan kedisiplinan kerja karyawan agar segera melakukan perbaikan sesuai ketentuan yang berlaku di perusahaan.';
    case 'surat-peringatan-hrga':
      return 'Surat Peringatan ini diterbitkan oleh perusahaan sebagai sanksi pembinaan kepegawaian agar karyawan memperbaiki perilaku dan kinerja sesuai Peraturan Perusahaan yang berlaku.';
    case 'surat-umum':
      return 'Surat resmi ini diterbitkan oleh bagian HRGA sesuai kebutuhan operasional dan kepegawaian perusahaan untuk dipergunakan sebagaimana mestinya.';
    case 'internal-memo':
      return 'Internal Memo ini diterbitkan secara resmi oleh bagian HRGA sebagai penyampaian informasi, arahan, atau koordinasi internal perusahaan.';
    case 'surat-pemberitahuan':
      return 'Surat Pemberitahuan ini diterbitkan secara resmi oleh bagian HRGA untuk diketahui dan dilaksanakan oleh seluruh pihak terkait sebagaimana mestinya.';
    case 'form-checklist':
      return 'Form Checklist ini digunakan sebagai daftar periksa resmi kelengkapan berkas administrasi karyawan oleh bagian HRGA.';
    case 'checklist-interview':
      return 'Form Checklist Hasil Interview HR ini disusun secara objektif sebagai catatan evaluasi tahap HRGA dan bahan handover kepada pewawancara User / Manajemen.';
    case 'checklist-daily':
      return 'Checklist Daily Operasional HRD ini disusun sebagai rekap pelaksanaan tugas harian kepegawaian selama periode satu bulan kalender.';
    case 'notulensi':
      return 'Notulensi / Berita Acara ini dibuat dengan sebenarnya sebagai catatan resmi dan bukti dokumentasi perusahaan untuk dipergunakan sebagaimana mestinya.';
    case 'daily-report':
      return 'Daily Report Operasional HRD ini disusun dengan sebenarnya sebagai laporan penjabaran pelaksanaan tugas dan bukti dokumentasi kepada atasan langsung.';
    case 'permohonan-cuti':
      return 'Dengan ini saya mengajukan permohonan cuti sesuai rincian di atas. Informasi yang disampaikan adalah benar dan berlaku setelah memperoleh persetujuan dari atasan langsung (tembusan HRGA Departemen).';
    case 'izin-masuk-terlambat':
      return 'Dengan ini saya menyampaikan permohonan izin masuk kerja terlambat sesuai jam perkiraan tiba di atas dan berkomitmen menyelesaikan tanggung jawab pekerjaan sesuai koordinasi dengan atasan langsung.';
    case 'izin-keluar':
      return 'Dengan ini saya mengajukan permohonan izin keluar kantor sesuai rincian waktu di atas dan akan kembali bekerja atau menyelesaikan pekerjaan sesuai jadwal yang telah dikoordinasikan.';
    case 'izin-sakit':
      return 'Dengan ini saya mengajukan permohonan izin tidak masuk kerja karena alasan kesehatan sesuai keterangan di atas serta bersedia melampirkan surat keterangan dokter / bukti pemeriksaan medis apabila dipersyaratkan.';
    case 'izin-tidak-masuk-kerja':
      return 'Dengan ini saya mengajukan permohonan izin tidak masuk kerja sesuai alasan dan tanggal di atas. Keterangan yang saya sampaikan adalah benar dan saya siap melakukan serah terima pekerjaan sesuai koordinasi dengan atasan langsung.';
    case 'pengajuan-tali-asih':
      return 'Dengan ini saya mengajukan permohonan tali asih karyawan sesuai ketentuan sosial perusahaan dan melampirkan bukti pendukung yang sah untuk verifikasi bagian HRGA & Keuangan.';
    case 'lupa-absen':
      return 'Dengan ini saya menyatakan bahwa rincian jam kehadiran aktual di atas adalah benar dan memohon penyesuaian pencatatan absensi sesuai konfirmasi atasan langsung.';
    case 'dispensasi-karyawan':
      return 'Dengan ini saya mengajukan permohonan dispensasi absensi (kurang dari 1 hari) sesuai rincian keterlambatan, pulang lebih cepat, atau lupa absensi di atas atas persetujuan atasan langsung (tembusan HRGA Departemen).';
    case 'surat-perintah':
      return 'Surat perintah kerja ini berlaku sebagai dasar penugasan resmi perusahaan. Karyawan yang ditugaskan wajib melaksanakan instruksi sesuai target dan melaporkan hasilnya kepada pemberi perintah.';
    case 'permohonan-tenaga-kerja':
      return 'Dengan ini diajukan permohonan penambahan atau penggantian tenaga kerja sesuai spesifikasi di atas untuk ditinjau kesesuaian anggaran dan kebutuhan operasional oleh Manajemen dan HRGA.';
    case 'mutasi-demosi':
      return 'Usulan mutasi, promosi, atau penyesuaian jabatan ini diajukan berdasarkan evaluasi kebutuhan organisasi dan kinerja karyawan untuk memperoleh persetujuan pimpinan serta HRGA.';
    case 'surat-peringatan':
      return 'Permintaan penerbitan Surat Peringatan ini dibuat berdasarkan fakta dan kronologi di atas untuk ditindaklanjuti sesuai prosedur pembinaan disiplin kepegawaian perusahaan.';
    case 'surat-pengunduran-diri':
      return 'Surat pengunduran diri ini dibuat atas kemauan sendiri tanpa paksaan dari pihak mana pun sebagai pemberitahuan resmi pengakhiran hubungan kerja karyawan.';
  }
}

export function getDocumentSignatureSlots(
  request: SubmissionRequest,
  supervisorPositionFallback?: string | null,
): PdfSignatureSlot[] {
  const formattedDate = request.requestDate ? formatDateOnlyId(request.requestDate) : '';
  const reqDate = formattedDate ? `Tanggal: ${formattedDate}` : undefined;
  const empName = formatContractPersonName(request.employee.fullName) || undefined;
  const empRole = request.employee.position?.trim() || 'Karyawan';

  switch (request.category) {
    case 'surat-pkwt':
    case 'perjanjian-kerahasiaan':
    case 'pb-kompensasi':
    case 'surat-phk':
    case 'pb-pengakhiran':
    case 'risalah-bipartite':
      return [
        { roleLabel: 'Pihak Pertama (HRGA / Perusahaan)' },
        { roleLabel: 'Pihak Kedua (Karyawan)', signerName: empName, signerCaption: reqDate },
      ];
    case 'surat-offering':
      return [
        { roleLabel: 'Pihak Perusahaan (HRGA)' },
        {
          roleLabel: 'Penerima Penawaran (Kandidat / Karyawan)',
          signerName: empName,
          signerCaption: reqDate,
        },
      ];
    case 'pakta-integritas':
      return [
        { roleLabel: 'Yang Membuat Pernyataan', signerName: empName, signerCaption: reqDate },
        { roleLabel: 'Mengetahui, HRGA / Pimpinan' },
      ];
    case 'sk-kerja':
    case 'surat-referensi':
    case 'surat-teguran':
    case 'surat-umum':
    case 'internal-memo':
    case 'surat-pemberitahuan':
      return [
        {
          roleLabel: 'Diterbitkan Oleh, HRGA',
          signerName: request.details.representativeName
            ? formatContractPersonName(request.details.representativeName)
            : undefined,
        },
      ];
    case 'surat-peringatan-hrga':
      return [
        {
          roleLabel: 'Penerima SP',
          signerName: empName,
        },
        {
          roleLabel: 'Dibuat oleh,',
          signerName: request.details.issuerName
            ? formatContractPersonName(request.details.issuerName)
            : undefined,
        },
      ];
    case 'form-checklist':
      return [
        {
          roleLabel: 'Diverifikasi Oleh, HRGA',
          signerName: request.details.representativeName || undefined,
        },
      ];
    case 'checklist-interview':
      return [
        {
          roleLabel: 'Disiapkan Oleh, Interviewer HR',
          signerName:
            formatContractPersonName(request.details.interviewerName ?? '') || undefined,
          signerCaption: reqDate,
        },
        {
          roleLabel: 'Diketahui Oleh, HRGA SPV',
          signerName:
            formatContractPersonName(request.details.representativeName ?? '') || undefined,
        },
      ];
    case 'checklist-daily':
      return [
        {
          roleLabel: 'Dilaksanakan Oleh (PIC HRD)',
          signerName: empName,
          signerCaption: reqDate,
        },
        {
          roleLabel: 'Diperiksa / Diketahui Oleh, HRGA SPV',
          signerName:
            formatContractPersonName(request.details.representativeName ?? '') || undefined,
        },
      ];
    case 'notulensi':
      return [
        {
          roleLabel: 'Notulis / Pencatat',
          signerName: empName,
          signerCaption: reqDate,
        },
        {
          roleLabel: 'Diketahui Oleh, HRGA SPV',
          signerName:
            formatContractPersonName(request.details.representativeName ?? '') || undefined,
        },
      ];
    case 'daily-report':
      return [
        {
          roleLabel: 'Dilaporkan Oleh (PIC HRD)',
          signerName: empName,
          signerCaption: reqDate,
        },
        {
          roleLabel: 'Diperiksa / Diketahui Oleh, HRGA SPV',
          signerName:
            formatContractPersonName(request.details.representativeName ?? '') || undefined,
        },
      ];
    case 'surat-perintah': {
      const { columns } = resolveCombinedSignatureColumns({
        category: request.category,
        primaryColumns: [
          {
            key: 'primary',
            header: 'Pemberi Tugas',
            signerName: formatContractPersonName(request.details.issuerName) || undefined,
          },
        ],
        signatureConfig: request.signatureConfig,
      });
      return columns.map((col) => ({
        roleLabel: col.roleTitle
          ? `${col.header.replace(/,+$/, '')}, ${col.roleTitle}`
          : col.header.replace(/,+$/, ''),
        signerName: col.signerName,
      }));
    }
    case 'permohonan-tenaga-kerja': {
      const { columns } = resolveCombinedSignatureColumns({
        category: request.category,
        primaryColumns: [
          {
            key: 'primary',
            header: 'Pemohon / Kepala Unit',
            signerName: empName,
          },
        ],
        signatureConfig: request.signatureConfig,
      });
      return columns.map((col, idx) => ({
        roleLabel:
          idx === 0
            ? 'Pemohon / Kepala Unit'
            : col.roleTitle
              ? `${col.header.replace(/,+$/, '')}, ${col.roleTitle}`
              : col.header.replace(/,+$/, ''),
        signerName: col.signerName,
        signerCaption: idx === 0 ? reqDate : undefined,
      }));
    }
    case 'mutasi-demosi': {
      const { columns } = resolveCombinedSignatureColumns({
        category: request.category,
        primaryColumns: [{ key: 'primary', header: 'Pengusul / Atasan Unit' }],
        signatureConfig: request.signatureConfig,
      });
      return columns.map((col, idx) => ({
        roleLabel:
          idx === 0
            ? 'Pengusul / Atasan Unit'
            : col.roleTitle
              ? `${col.header.replace(/,+$/, '')}, ${col.roleTitle}`
              : col.header.replace(/,+$/, ''),
        signerName: col.signerName,
        signerCaption: idx === 0 ? reqDate : undefined,
      }));
    }
    case 'surat-peringatan': {
      const { columns } = resolveCombinedSignatureColumns({
        category: request.category,
        primaryColumns: [
          {
            key: 'primary',
            header: 'Dibuat Oleh, Atasan',
            signerName: request.details.requesterName
              ? formatContractPersonName(request.details.requesterName)
              : undefined,
          },
        ],
        signatureConfig: request.signatureConfig,
      });
      return columns.map((col, idx) => ({
        roleLabel:
          idx === 0
            ? 'Dibuat Oleh, Atasan'
            : idx === 1 && !request.signatureConfig?.approverLabel
              ? 'Diverifikasi, Dept. Head'
              : col.roleTitle
                ? `${col.header.replace(/,+$/, '')}, ${col.roleTitle}`
                : col.header.replace(/,+$/, ''),
        signerName: col.signerName,
        signerCaption: idx === 0 ? reqDate : undefined,
      }));
    }
    case 'surat-pengunduran-diri': {
      const { columns } = resolveCombinedSignatureColumns({
        category: request.category,
        primaryColumns: [
          {
            key: 'primary',
            header: 'Hormat saya,',
            signerName: empName,
          },
        ],
        signatureConfig: request.signatureConfig,
      });
      return columns.map((col, idx) => ({
        roleLabel:
          idx === 0
            ? 'Hormat saya,'
            : col.roleTitle
              ? `${col.header.replace(/,+$/, '')}, ${col.roleTitle}`
              : col.header.replace(/,+$/, ''),
        signerName: col.signerName,
        signerCaption: idx === 0 ? reqDate : undefined,
      }));
    }
    case 'permohonan-cuti':
    case 'izin-masuk-terlambat':
    case 'izin-keluar':
    case 'izin-sakit':
    case 'izin-tidak-masuk-kerja':
    case 'lupa-absen':
    case 'dispensasi-karyawan': {
      const isDispensasi = request.category === 'dispensasi-karyawan';
      const hierarchyApprover = isDispensasi
        ? resolveDispensasiApprover({
            department: request.employee.department,
            position: request.employee.position,
          })
        : null;
      const hrgaSpv = isDispensasi ? resolveHrgaSpvSigner() : null;
      const resolvedSupervisorTitle = isDispensasi
        ? hierarchyApprover?.title ||
          supervisorPositionFallback?.trim() ||
          resolveDefaultSupervisorPosition(request.employee.position)
        : supervisorPositionFallback?.trim() ||
          resolveDefaultSupervisorPosition(request.employee.position);
      const { columns } = resolveCombinedSignatureColumns({
        category: request.category,
        primaryColumns: [
          { key: 'primary', header: `Pemohon, ${empRole}`, signerName: empName },
        ],
        signatureConfig: request.signatureConfig,
        approverFallbackName: isDispensasi
          ? hierarchyApprover?.name || undefined
          : 'supervisorName' in request.details
            ? request.details.supervisorName
            : undefined,
        approverFallbackTitle: resolvedSupervisorTitle,
        ackFallbackName: hrgaSpv?.name || undefined,
        ackFallbackTitle: hrgaSpv?.title || undefined,
      });
      return columns.map((col, idx) => ({
        roleLabel:
          idx === 0
            ? `Pemohon, ${empRole}`
            : col.roleTitle
              ? `${col.header.replace(/,+$/, '')}, ${col.roleTitle}`
              : col.header.replace(/,+$/, ''),
        signerName: col.signerName,
        signerCaption: idx === 0 ? reqDate : undefined,
      }));
    }
    case 'pengajuan-tali-asih': {
      const { columns } = resolveCombinedSignatureColumns({
        category: request.category,
        primaryColumns: [{ key: 'primary', header: 'Dibuat oleh, HRGA Manager' }],
        signatureConfig: request.signatureConfig,
      });
      return columns.map((col, idx) => ({
        roleLabel:
          idx === 0
            ? 'Dibuat oleh, HRGA Manager'
            : col.roleTitle
              ? `${col.header.replace(/,+$/, '')}, ${col.roleTitle}`
              : col.header.replace(/,+$/, ''),
        signerName: col.signerName,
      }));
    }
  }
}

function drawKeyValueTable(
  doc: jsPDF,
  startY: number,
  rows: readonly PreviewDetailRow[],
): number {
  const body: RowInput[] = rows.map((row) => [
    {
      content: toPdfSafeText(row.label),
      styles: {
        textColor: PDF_COLORS.inkMuted,
        fontStyle: 'normal',
      },
    },
    {
      content: toPdfSafeText(row.value),
      styles: {
        textColor: PDF_COLORS.ink,
        fontStyle: row.strong ? 'bold' : 'normal',
      },
    },
  ]);

  autoTable(doc, {
    startY,
    margin: {
      left: A4_LAYOUT.marginLeftMm,
      right: A4_LAYOUT.marginRightMm,
      top: A4_LAYOUT.marginTopMm,
      bottom: A4_LAYOUT.marginBottomMm,
    },
    theme: 'plain',
    tableWidth: A4_LAYOUT.contentWidthMm,
    body,
    columnStyles: {
      0: { cellWidth: 66 },
      1: { cellWidth: A4_LAYOUT.contentWidthMm - 66 },
    },
    styles: {
      font: PDF_FONT_FAMILY,
      fontSize: 9,
      cellPadding: { top: 2.2, right: 2, bottom: 2.2, left: 0 },
      overflow: 'linebreak',
      valign: 'top',
    },
    didDrawCell: (data) => {
      if (data.section === 'body') {
        doc.setDrawColor(...PDF_COLORS.border);
        doc.setLineWidth(0.2);
        doc.line(
          data.cell.x,
          data.cell.y + data.cell.height,
          data.cell.x + data.cell.width,
          data.cell.y + data.cell.height,
        );
      }
    },
  });

  return getLastAutoTableY(doc, startY) + 6;
}

export function buildSubmissionDocumentPdf(payload: SubmissionDocumentPdfPayload): {
  bytes: Uint8Array;
  filename: string;
  pageCount: number;
  title: string;
} {
  const filename = buildSubmissionPdfFilename({
    request: payload.request,
    categoryCatalog: payload.categoryCatalog,
  });

  const hrgaPdf = buildHrgaSubmissionPdf(payload);
  if (hrgaPdf) {
    return {
      ...hrgaPdf,
      filename,
    };
  }

  const umumPdf = buildUmumSubmissionPdf(payload);
  if (umumPdf) {
    return {
      ...umumPdf,
      filename,
    };
  }

  const {
    request,
    categoryCatalog,
    companyName,
    subtypeLabel,
    requiresAttachment = false,
    workWeekSummary,
  } = payload;

  const employeeFullName = formatContractPersonName(request.employee.fullName) || '-';
  const formattedRequestDate = request.requestDate ? formatDateOnlyId(request.requestDate) : '-';

  const doc = createA4PdfDoc({
    title: `${categoryCatalog.printTitle} - ${request.documentNumber}`,
    subject: `${categoryCatalog.label} (${employeeFullName})`,
    author: companyName,
    creator: `${companyName} PDF Generator`,
  });

  let currentY = drawPdfA4Header(doc, {
    companyName,
    title: categoryCatalog.printTitle,
    rightLines: [
      `No. Referensi Lokal: ${request.documentNumber}`,
      `Tanggal Dokumen: ${formattedRequestDate}`,
    ],
  });

  // Section I: Data Karyawan / Pemohon
  const sectionOneTitle =
    request.category === 'permohonan-tenaga-kerja'
      ? 'I. Data Pemohon'
      : 'I. Data Karyawan';
  currentY = drawPdfSectionTitle(doc, currentY, sectionOneTitle);
  currentY = drawKeyValueTable(doc, currentY, [
    { label: 'Nama Lengkap', value: employeeFullName, strong: true },
    {
      label: 'ID / NIK Karyawan',
      value: request.employee.employeeNumber || '-',
      tabular: true,
    },
    { label: 'Jabatan', value: request.employee.position || '-' },
    { label: 'Departemen / Unit Kerja', value: request.employee.department || '-' },
  ]);

  // Section II & Optional Section III
  const sections = buildPreviewSections(
    request,
    subtypeLabel,
    requiresAttachment,
    workWeekSummary,
  );
  currentY = drawPdfSectionTitle(doc, currentY, sections.sectionTitle);
  currentY = drawKeyValueTable(doc, currentY, sections.rows);

  if (sections.extraSectionTitle && sections.extraRows) {
    currentY = drawPdfSectionTitle(doc, currentY, sections.extraSectionTitle);
    currentY = drawKeyValueTable(doc, currentY, sections.extraRows);
  }

  // Declaration & Signatures
  currentY = drawPdfDeclarationAndSignatures(
    doc,
    currentY + 1,
    getDocumentDeclarationText(request),
    getDocumentSignatureSlots(request, payload.supervisorPosition),
  );

  const pageCount = stampPdfA4Footers(
    doc,
    `${companyName} - ${categoryCatalog.printTitle}`,
    `Ref: ${request.documentNumber}`,
  );

  const buffer = doc.output('arraybuffer');

  return {
    bytes: new Uint8Array(buffer),
    filename,
    pageCount,
    title: `${categoryCatalog.printTitle} (${request.documentNumber})`,
  };
}
