import autoTable, { type RowInput } from 'jspdf-autotable';
import {
  formatContentStatusLabel,
  formatKpiDirectionLabel,
  formatKpiFrequencyLabel,
} from '../lib/formatters';
import { PDF_FONT_FAMILY } from './fonts/register-cambria';
import {
  A4_LAYOUT,
  PDF_COLORS,
  createA4PdfDoc,
  drawPdfA4Header,
  drawPdfCalloutNotice,
  drawPdfListItems,
  drawPdfMetadataGrid,
  drawPdfParagraphs,
  drawPdfSectionTitle,
  getLastAutoTableY,
  stampPdfA4Footers,
  toPdfSafeText,
  type PdfMetadataItem,
} from './pdf-layout';
import type { JobDeskPdfPayload, KpiScorecardPdfPayload } from './types';

function formatPercentValue(value: number): string {
  return Number.isInteger(value)
    ? `${value}%`
    : `${value.toLocaleString('id-ID', { maximumFractionDigits: 2 })}%`;
}

export function buildJobDeskPdf(payload: JobDeskPdfPayload): {
  bytes: Uint8Array;
  filename: string;
  pageCount: number;
  title: string;
} {
  const { role, companyName, supervisorTitle, subordinateTitles = [] } = payload;

  const doc = createA4PdfDoc({
    title: `Uraian Jabatan - ${role.title}`,
    subject: `${role.department} (${role.code})`,
    author: companyName,
    creator: `${companyName} PDF Generator`,
  });

  let currentY = drawPdfA4Header(doc, {
    companyName,
    title: `URAIAN JABATAN: ${role.title.toUpperCase()}`,
    subtitle: `Acuan peran kerja fungsional Departemen ${role.department}`,
    rightLines: [
      `Kode Jabatan: ${role.code}`,
      `Status: ${formatContentStatusLabel(role.contentStatus)}`,
    ],
  });

  const metadataItems: PdfMetadataItem[] = [
    { label: 'Departemen', value: role.department },
    { label: 'Kode Jabatan', value: role.code },
    { label: 'Atasan Langsung', value: supervisorTitle || 'Puncak Struktur (Direksi)' },
    { label: 'Status Dokumen', value: formatContentStatusLabel(role.contentStatus) },
  ];

  currentY = drawPdfMetadataGrid(doc, currentY, metadataItems, 2);

  if (subordinateTitles.length > 0) {
    currentY = drawPdfMetadataGrid(
      doc,
      currentY - 1,
      [
        {
          label: `Membawahi Langsung (${subordinateTitles.length} posisi)`,
          value: subordinateTitles.join(', '),
        },
      ],
      2,
    );
  }

  if (role.contentStatus === 'proposed-draft') {
    currentY = drawPdfCalloutNotice(
      doc,
      currentY,
      `Catatan: Uraian jabatan ini merupakan draf usulan awal sebagai referensi umum dan belum menjadi ketetapan struktur organisasi resmi ${companyName} sebelum ditinjau dan disahkan oleh manajemen.`,
    );
  }

  currentY = drawPdfSectionTitle(doc, currentY, '1. Tujuan Jabatan');
  currentY = drawPdfParagraphs(doc, currentY, [role.purpose]);

  currentY = drawPdfSectionTitle(doc, currentY + 1, '2. Tanggung Jawab Utama');
  currentY = drawPdfListItems(doc, currentY, role.responsibilities, true);

  currentY = drawPdfSectionTitle(doc, currentY + 1, '3. Aktivitas Rutin');
  currentY = drawPdfListItems(doc, currentY, role.recurringActivities, false);

  currentY = drawPdfSectionTitle(doc, currentY + 1, '4. Wewenang dan Ruang Keputusan');
  currentY = drawPdfListItems(doc, currentY, role.authority, false);

  currentY = drawPdfSectionTitle(doc, currentY + 1, '5. Koordinasi Internal dan Eksternal');
  currentY = drawPdfParagraphs(doc, currentY, ['Koordinasi Internal:']);
  currentY = drawPdfListItems(doc, currentY - 1, role.coordination.internal, false);

  currentY = drawPdfParagraphs(doc, currentY, ['Koordinasi Eksternal:']);
  if (role.coordination.external?.length) {
    currentY = drawPdfListItems(doc, currentY - 1, role.coordination.external, false);
  } else {
    currentY = drawPdfParagraphs(doc, currentY - 1, [
      'Belum ada koordinasi eksternal khusus yang ditetapkan pada draf awal ini.',
    ]);
  }

  currentY = drawPdfSectionTitle(doc, currentY + 1, '6. Persyaratan dan Kompetensi');
  currentY = drawPdfListItems(doc, currentY, role.requirements, false);

  currentY = drawPdfSectionTitle(doc, currentY + 1, '7. Output dan Deliverables');
  drawPdfListItems(doc, currentY, role.deliverables, false);

  const pageCount = stampPdfA4Footers(
    doc,
    `${companyName} - Uraian Jabatan (${role.title})`,
    `Kode: ${role.code}`,
  );

  const buffer = doc.output('arraybuffer');
  const safeSlug = role.slug.replace(/[^a-z0-9-]+/gi, '-').replace(/^-|-$/g, '');

  return {
    bytes: new Uint8Array(buffer),
    filename: `jobdesk-${safeSlug || role.code.toLowerCase()}.pdf`,
    pageCount,
    title: `Uraian Jabatan - ${role.title}`,
  };
}

export function buildKpiScorecardPdf(payload: KpiScorecardPdfPayload): {
  bytes: Uint8Array;
  filename: string;
  pageCount: number;
  title: string;
} {
  const { scorecard, generalConfig, companyName } = payload;
  const { role, items, weightSummary } = scorecard;

  const activeGeneralItems = generalConfig
    ? generalConfig.items.filter((item) => item.active)
    : [];
  const generalSharePercent =
    generalConfig && activeGeneralItems.length > 0 ? generalConfig.generalSharePercent : 0;
  const roleSharePercent = Math.round((100 - generalSharePercent) * 100) / 100;

  const rawGeneralSum = activeGeneralItems.reduce((sum, item) => sum + item.weight, 0);
  const generalRows =
    generalSharePercent > 0
      ? activeGeneralItems.map((item) => ({
          group: 'general' as const,
          code: item.code,
          title: item.title,
          outcome: item.outcome,
          formulaDescription: item.formulaDescription,
          dataSource: item.dataSource,
          unit: item.unit,
          direction: item.direction,
          frequency: item.frequency,
          targetLabel:
            item.suggestedTarget !== null
              ? `${item.suggestedTarget} ${item.unit}`
              : 'Ditetapkan HRD',
          weight:
            rawGeneralSum > 0 && Math.abs(rawGeneralSum - generalSharePercent) > 1e-6
              ? Math.round((item.weight / rawGeneralSum) * generalSharePercent * 100) / 100
              : item.weight,
        }))
      : [];

  const rawRoleSum = weightSummary.totalWeight;
  const roleRows = items.map((item) => ({
    group: 'role' as const,
    code: item.code,
    title: item.title,
    outcome: item.outcome,
    formulaDescription: item.formulaDescription,
    dataSource: item.dataSource,
    unit: item.unit,
    direction: item.direction,
    frequency: item.frequency,
    targetLabel:
      item.suggestedTarget !== null
        ? `${item.suggestedTarget} ${item.unit}`
        : 'Mengacu target periode',
    weight:
      rawRoleSum > 0 && Math.abs(rawRoleSum - roleSharePercent) > 1e-6
        ? Math.round((item.weight / rawRoleSum) * roleSharePercent * 100) / 100
        : item.weight,
  }));

  const generalTotalWeight =
    Math.round(generalRows.reduce((acc, item) => acc + item.weight, 0) * 100) / 100;
  const roleTotalWeight =
    Math.round(roleRows.reduce((acc, item) => acc + item.weight, 0) * 100) / 100;
  const combinedTotalWeight = Math.round((generalTotalWeight + roleTotalWeight) * 100) / 100;

  const doc = createA4PdfDoc({
    title: `Standar & Kartu Skor KPI - ${role.title}`,
    subject: `${role.department} (${role.code})`,
    author: companyName,
    creator: `${companyName} PDF Generator`,
  });

  let currentY = drawPdfA4Header(doc, {
    companyName,
    title: `STANDAR & KARTU SKOR KPI - ${role.title.toUpperCase()}`,
    subtitle: `Acuan penilaian kinerja staff (${formatPercentValue(generalSharePercent)} KPI Umum + ${formatPercentValue(roleSharePercent)} KPI Posisi)`,
    rightLines: [
      `Departemen: ${role.department}`,
      `Kode Jabatan: ${role.code}`,
    ],
  });

  currentY = drawPdfMetadataGrid(
    doc,
    currentY,
    [
      { label: 'Departemen & Kode', value: `${role.department} · ${role.code}` },
      {
        label: 'KPI Umum (HRD)',
        value: `${generalRows.length} KPI · ${formatPercentValue(generalTotalWeight)}`,
      },
      {
        label: 'KPI Khusus Posisi',
        value: `${roleRows.length} KPI · ${formatPercentValue(roleTotalWeight)}`,
      },
    ],
    3,
  );

  const hasDraftItems = items.some((item) => item.contentStatus === 'proposed-draft');
  if (hasDraftItems || role.contentStatus === 'proposed-draft') {
    currentY = drawPdfCalloutNotice(
      doc,
      currentY,
      `Catatan: Acuan indikator ini merupakan model usulan awal untuk ditinjau manajemen ${companyName}. Bobot KPI Umum (${formatPercentValue(generalSharePercent)}) dan KPI Khusus Posisi (${formatPercentValue(roleSharePercent)}) dijumlahkan menjadi ${formatPercentValue(combinedTotalWeight)}.`,
    );
  }

  currentY = drawPdfSectionTitle(
    doc,
    currentY,
    `Daftar Indikator Penilaian Staff (${generalRows.length + roleRows.length} KPI)`,
    `Total Bobot ${formatPercentValue(combinedTotalWeight)}`,
  );

  const tableBody: RowInput[] = [];

  if (generalRows.length > 0) {
    tableBody.push([
      {
        content: toPdfSafeText('Bagian A · KPI Umum Perusahaan (Standar HRD)'),
        colSpan: 4,
        styles: {
          fillColor: PDF_COLORS.surfaceHeader,
          textColor: PDF_COLORS.ink,
          fontStyle: 'bold',
          fontSize: 8,
        },
      },
      {
        content: formatPercentValue(generalTotalWeight),
        styles: {
          fillColor: PDF_COLORS.surfaceHeader,
          textColor: PDF_COLORS.ink,
          fontStyle: 'bold',
          fontSize: 8,
          halign: 'right',
        },
      },
    ]);

    for (const item of generalRows) {
      tableBody.push([
        toPdfSafeText(`${item.code}\n${item.title}\nHasil: ${item.outcome}`),
        toPdfSafeText(`${item.formulaDescription}\nSumber: ${item.dataSource}`),
        toPdfSafeText(
          `${item.unit}\n${formatKpiDirectionLabel(item.direction)}\n${formatKpiFrequencyLabel(item.frequency)}`,
        ),
        toPdfSafeText(item.targetLabel),
        { content: formatPercentValue(item.weight), styles: { halign: 'right', fontStyle: 'bold' } },
      ]);
    }
  }

  if (roleRows.length > 0) {
    tableBody.push([
      {
        content: toPdfSafeText(`Bagian B · KPI Khusus Posisi (${role.title})`),
        colSpan: 4,
        styles: {
          fillColor: PDF_COLORS.surfaceHeader,
          textColor: PDF_COLORS.ink,
          fontStyle: 'bold',
          fontSize: 8,
        },
      },
      {
        content: formatPercentValue(roleTotalWeight),
        styles: {
          fillColor: PDF_COLORS.surfaceHeader,
          textColor: PDF_COLORS.ink,
          fontStyle: 'bold',
          fontSize: 8,
          halign: 'right',
        },
      },
    ]);

    for (const item of roleRows) {
      tableBody.push([
        toPdfSafeText(`${item.code}\n${item.title}\nHasil: ${item.outcome}`),
        toPdfSafeText(`${item.formulaDescription}\nSumber: ${item.dataSource}`),
        toPdfSafeText(
          `${item.unit}\n${formatKpiDirectionLabel(item.direction)}\n${formatKpiFrequencyLabel(item.frequency)}`,
        ),
        toPdfSafeText(item.targetLabel),
        { content: formatPercentValue(item.weight), styles: { halign: 'right', fontStyle: 'bold' } },
      ]);
    }
  }

  autoTable(doc, {
    startY: currentY,
    margin: {
      left: A4_LAYOUT.marginLeftMm,
      right: A4_LAYOUT.marginRightMm,
      top: A4_LAYOUT.marginTopMm,
      bottom: A4_LAYOUT.marginBottomMm,
    },
    theme: 'grid',
    tableWidth: A4_LAYOUT.contentWidthMm,
    showHead: 'everyPage',
    showFoot: 'lastPage',
    rowPageBreak: 'avoid',
    head: [
      [
        'Kode & Indikator',
        'Rumus & Sumber Data',
        'Satuan & Frekuensi',
        'Target',
        { content: 'Bobot', styles: { halign: 'right' } },
      ],
    ],
    body: tableBody,
    foot: [
      [
        {
          content: toPdfSafeText(
            `Total Bobot Skor KPI Staff (Umum ${formatPercentValue(generalTotalWeight)} + Posisi ${formatPercentValue(roleTotalWeight)})`,
          ),
          colSpan: 4,
          styles: { halign: 'right' },
        },
        { content: formatPercentValue(combinedTotalWeight), styles: { halign: 'right' } },
      ],
    ],
    headStyles: {
      font: PDF_FONT_FAMILY,
      fillColor: PDF_COLORS.surfaceSubtle,
      textColor: PDF_COLORS.inkSecondary,
      fontStyle: 'bold',
      fontSize: 7.5,
      lineColor: PDF_COLORS.border,
      lineWidth: 0.25,
    },
    bodyStyles: {
      font: PDF_FONT_FAMILY,
      fontSize: 7.3,
      textColor: PDF_COLORS.ink,
      lineColor: PDF_COLORS.border,
      lineWidth: 0.2,
      cellPadding: { top: 2, right: 2, bottom: 2, left: 2 },
      valign: 'top',
    },
    footStyles: {
      font: PDF_FONT_FAMILY,
      fillColor: PDF_COLORS.surfaceSubtle,
      textColor: PDF_COLORS.ink,
      fontStyle: 'bold',
      fontSize: 8,
      lineColor: PDF_COLORS.borderStrong,
      lineWidth: 0.35,
    },
    columnStyles: {
      0: { cellWidth: 48 },
      1: { cellWidth: 58 },
      2: { cellWidth: 32 },
      3: { cellWidth: 26 },
      4: { cellWidth: 16 },
    },
  });

  getLastAutoTableY(doc, currentY);

  const pageCount = stampPdfA4Footers(
    doc,
    `${companyName} - Standar KPI (${role.title})`,
    `Kode: ${role.code}`,
  );

  const buffer = doc.output('arraybuffer');
  const safeSlug = role.slug.replace(/[^a-z0-9-]+/gi, '-').replace(/^-|-$/g, '');

  return {
    bytes: new Uint8Array(buffer),
    filename: `standar-kpi-${safeSlug || role.code.toLowerCase()}.pdf`,
    pageCount,
    title: `Standar & Kartu Skor KPI - ${role.title}`,
  };
}
