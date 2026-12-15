import autoTable, { type RowInput } from 'jspdf-autotable';
import type { KpiRecordEntry } from '../data/schemas/kpi-record-schema';
import {
  computeUnifiedEntryContribution,
  score100ToRating5,
  type KpiSectionScoreSummary,
} from '../features/kpi/kpi-calculator';
import {
  getRecordEvaluation,
  isRecordUsingRatingMode,
} from '../features/kpi/kpi-record-service';
import { formatContractPersonName } from '../features/employees/employee-proper-case';
import { formatDateOnlyId } from '../lib/date-only';
import {
  formatKpiDirectionLabel,
  formatKpiFrequencyLabel,
  formatKpiPeriodTypeLabel,
} from '../lib/formatters';
import { formatRating5Id, formatScore100Id } from '../pages/kpi/components/kpi-rating-input';
import { PDF_FONT_FAMILY } from './fonts/register-cambria';
import {
  A4_LAYOUT,
  PDF_COLORS,
  createA4PdfDoc,
  drawPdfA4Header,
  drawPdfDeclarationAndSignatures,
  drawPdfSectionTitle,
  ensurePdfPageSpace,
  getLastAutoTableY,
  stampPdfA4Footers,
  toPdfSafeText,
} from './pdf-layout';
import type { KpiRecordPdfPayload } from './types';

function formatNumberId(value: number | null): string {
  if (value === null) return '-';
  return value.toLocaleString('id-ID', {
    maximumFractionDigits: 2,
  });
}

function formatScoreId(value: number | null): string {
  if (value === null) return '-';
  return value.toLocaleString('id-ID', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatWeightId(value: number): string {
  return Number.isInteger(value)
    ? `${value}%`
    : `${value.toLocaleString('id-ID', { maximumFractionDigits: 2 })}%`;
}

function buildGroupRows(params: {
  groupTitle: string;
  subtotalLabel: string;
  sharePercent: number;
  contributionScore: number;
  entries: readonly KpiRecordEntry[];
  sectionSummary: KpiSectionScoreSummary;
  useRatingColumns: boolean;
}): RowInput[] {
  const colSpan = params.useRatingColumns ? 5 : 7;
  const colCountBeforeWeight = params.useRatingColumns ? 3 : 5;
  const rows: RowInput[] = [];

  rows.push([
    {
      content: toPdfSafeText(params.groupTitle),
      colSpan,
      styles: {
        fillColor: PDF_COLORS.surfaceHeader,
        textColor: PDF_COLORS.ink,
        fontStyle: 'bold',
        fontSize: 8,
      },
    },
  ]);

  params.entries.forEach((entry, idx) => {
    const entryEval = params.sectionSummary.entries[idx]?.evaluation;
    const achievementLabel =
      entryEval && entryEval.achievementRatio !== null
        ? `${Math.round(entryEval.achievementRatio * 1000) / 10}%`
        : '-';
    const entryRating5 = score100ToRating5(entry.ratingScore ?? null);
    const effectiveWeight =
      params.sectionSummary.totalWeight > 0 &&
      Math.abs(params.sectionSummary.totalWeight - params.sharePercent) > 1e-6
        ? Math.round(
            (entry.weight / params.sectionSummary.totalWeight) * params.sharePercent * 100,
          ) / 100
        : entry.weight;
    const directScore = computeUnifiedEntryContribution({
      weightedScore: entryEval?.weightedScore ?? null,
      sectionTotalWeight: params.sectionSummary.totalWeight,
      sectionSharePercent: params.sharePercent,
    });

    const indicatorDescription = [
      `${entry.code} · ${formatKpiFrequencyLabel(entry.frequency)}`,
      entry.title,
      entry.notes ? `Catatan: ${entry.notes}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    if (params.useRatingColumns) {
      rows.push([
        toPdfSafeText(indicatorDescription),
        {
          content:
            entryRating5 !== null ? `${formatRating5Id(entryRating5)} / 5` : '-',
          styles: { halign: 'right', fontStyle: 'bold' },
        },
        {
          content:
            entry.ratingScore !== null && entry.ratingScore !== undefined
              ? `${formatScore100Id(entry.ratingScore)} / 100`
              : '-',
          styles: { halign: 'right' },
        },
        {
          content: formatWeightId(effectiveWeight),
          styles: { halign: 'right' },
        },
        {
          content: formatScoreId(directScore),
          styles: { halign: 'right', fontStyle: 'bold' },
        },
      ]);
    } else {
      rows.push([
        toPdfSafeText(indicatorDescription),
        toPdfSafeText(`${entry.unit}\n${formatKpiDirectionLabel(entry.direction)}`),
        { content: formatNumberId(entry.targetValue), styles: { halign: 'right' } },
        {
          content: formatNumberId(entry.actualValue),
          styles: { halign: 'right', fontStyle: 'bold' },
        },
        { content: achievementLabel, styles: { halign: 'right' } },
        { content: formatWeightId(effectiveWeight), styles: { halign: 'right' } },
        {
          content: formatScoreId(directScore),
          styles: { halign: 'right', fontStyle: 'bold' },
        },
      ]);
    }
  });

  rows.push([
    {
      content: toPdfSafeText(
        `${params.subtotalLabel} (${params.sectionSummary.evaluatedCount}/${params.sectionSummary.totalCount} indikator terisi)`,
      ),
      colSpan: colCountBeforeWeight,
      styles: {
        halign: 'right',
        fontStyle: 'bold',
        fillColor: PDF_COLORS.surfaceSubtle,
        textColor: PDF_COLORS.ink,
      },
    },
    {
      content: formatWeightId(params.sharePercent),
      styles: {
        halign: 'right',
        fontStyle: 'bold',
        fillColor: PDF_COLORS.surfaceSubtle,
        textColor: PDF_COLORS.ink,
      },
    },
    {
      content: formatScoreId(params.contributionScore),
      styles: {
        halign: 'right',
        fontStyle: 'bold',
        fillColor: PDF_COLORS.surfaceSubtle,
        textColor: PDF_COLORS.ink,
      },
    },
  ]);

  return rows;
}

export function buildKpiRecordPdf(payload: KpiRecordPdfPayload): {
  bytes: Uint8Array;
  filename: string;
  pageCount: number;
  title: string;
} {
  const { record, companyName } = payload;
  const summary = getRecordEvaluation(record);
  const useRatingColumns = isRecordUsingRatingMode(record);
  const hasGeneralEntries =
    summary.generalSharePercent > 0 && record.generalEntries.length > 0;

  const employeeFullName = formatContractPersonName(record.employee.fullName);
  const evaluatorName = formatContractPersonName(record.employee.evaluatorName);

  const doc = createA4PdfDoc({
    title: `Rekaman Penilaian KPI - ${record.roleTitle}`,
    subject: `${employeeFullName} (${record.period.periodLabel})`,
    author: companyName,
    creator: `${companyName} PDF Generator`,
  });

  let currentY = drawPdfA4Header(doc, {
    companyName,
    title: 'REKAMAN PENILAIAN KINERJA (KPI)',
    subtitle: `${record.roleTitle} · Departemen ${record.departmentName}`,
    rightLines: [
      `Periode: ${record.period.periodLabel} (${formatKpiPeriodTypeLabel(record.period.periodType)})`,
      `Tanggal Penilaian: ${formatDateOnlyId(record.period.evaluationDate)}`,
    ],
  });

  // Section I: Identity & Period (2 side-by-side key-value columns)
  currentY = drawPdfSectionTitle(
    doc,
    currentY,
    'I. Identitas Karyawan, Jabatan & Periode Penilaian',
  );

  const identityBody: RowInput[] = [
    [
      'Nama Karyawan',
      { content: toPdfSafeText(employeeFullName), styles: { fontStyle: 'bold' } },
      'Periode Penilaian',
      toPdfSafeText(
        `${record.period.periodLabel} (${formatKpiPeriodTypeLabel(record.period.periodType)})`,
      ),
    ],
    [
      'NIK / ID Karyawan',
      toPdfSafeText(record.employee.employeeNumber || '-'),
      'Penilai / Atasan',
      toPdfSafeText(
        `${evaluatorName}${
          record.employee.evaluatorTitle ? ` (${record.employee.evaluatorTitle})` : ''
        }`,
      ),
    ],
    [
      'Jabatan / Kode',
      toPdfSafeText(`${record.roleTitle} (${record.roleCode})`),
      'Komposisi Bobot',
      toPdfSafeText(
        hasGeneralEntries
          ? `KPI Umum ${summary.generalSharePercent}% + KPI Posisi ${summary.roleSharePercent}% = 100%`
          : `KPI Khusus Posisi ${summary.roleSharePercent}%`,
      ),
    ],
  ];

  autoTable(doc, {
    startY: currentY,
    margin: {
      left: A4_LAYOUT.marginLeftMm,
      right: A4_LAYOUT.marginRightMm,
      top: A4_LAYOUT.marginTopMm,
      bottom: A4_LAYOUT.marginBottomMm,
    },
    theme: 'plain',
    tableWidth: A4_LAYOUT.contentWidthMm,
    body: identityBody,
    columnStyles: {
      0: { cellWidth: 32, textColor: PDF_COLORS.inkMuted },
      1: { cellWidth: 56, textColor: PDF_COLORS.ink },
      2: { cellWidth: 32, textColor: PDF_COLORS.inkMuted },
      3: { cellWidth: 60, textColor: PDF_COLORS.ink },
    },
    styles: {
      font: PDF_FONT_FAMILY,
      fontSize: 8,
      cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 0 },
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

  currentY = getLastAutoTableY(doc, currentY) + 4;

  // Score Summary Box
  currentY = ensurePdfPageSpace(doc, currentY, 18);
  const { marginLeftMm, contentWidthMm } = A4_LAYOUT;
  doc.setFillColor(...PDF_COLORS.surfaceSubtle);
  doc.setDrawColor(...PDF_COLORS.border);
  doc.setLineWidth(0.3);
  doc.rect(marginLeftMm, currentY, contentWidthMm, 15, 'FD');

  const colW = contentWidthMm / 3;
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...PDF_COLORS.inkMuted);
  doc.text('Rincian Skor Gabungan', marginLeftMm + 3.5, currentY + 5);
  doc.text('Total Nilai Akhir KPI (100 / 5)', marginLeftMm + colW + 3.5, currentY + 5);
  doc.text('Predikat Kinerja', marginLeftMm + contentWidthMm - 3.5, currentY + 5, {
    align: 'right',
  });

  const combinedText = hasGeneralEntries
    ? `Umum ${formatScoreId(summary.generalContribution)}/${summary.generalSharePercent} + Posisi ${formatScoreId(
        summary.roleContribution,
      )}/${summary.roleSharePercent}`
    : `Posisi ${formatScoreId(summary.roleContribution)}/${summary.roleSharePercent}`;
  const finalScoreText = `${formatScoreId(summary.finalScore ?? summary.provisionalTotalScore)} / 100 · ${formatRating5Id(
    summary.finalRating5 ?? summary.provisionalRating5,
  )} / 5`;

  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...PDF_COLORS.ink);
  doc.text(toPdfSafeText(combinedText), marginLeftMm + 3.5, currentY + 10.8);

  doc.setFontSize(10.5);
  doc.text(toPdfSafeText(finalScoreText), marginLeftMm + colW + 3.5, currentY + 11);

  doc.setFontSize(9.5);
  doc.text(
    toPdfSafeText(summary.predicateLabel),
    marginLeftMm + contentWidthMm - 3.5,
    currentY + 10.8,
    { align: 'right' },
  );

  currentY += 20;

  // Section II: Unified KPI Evaluation Table
  const shareSummaryLabel = hasGeneralEntries
    ? `Umum ${summary.generalSharePercent}% + Posisi ${summary.roleSharePercent}%`
    : `Posisi ${summary.roleSharePercent}%`;
  currentY = drawPdfSectionTitle(
    doc,
    currentY,
    'II. Rincian Penilaian Skor KPI Staff (100%)',
    shareSummaryLabel,
  );

  const tableHead: RowInput[] = useRatingColumns
    ? [
        [
          'Kode & Indikator',
          { content: 'Rating (/5)', styles: { halign: 'right' } },
          { content: 'Nilai (/100)', styles: { halign: 'right' } },
          { content: 'Bobot', styles: { halign: 'right' } },
          { content: 'Skor', styles: { halign: 'right' } },
        ],
      ]
    : [
        [
          'Kode & Indikator',
          'Satuan & Arah',
          { content: 'Target', styles: { halign: 'right' } },
          { content: 'Realisasi', styles: { halign: 'right' } },
          { content: 'Capaian', styles: { halign: 'right' } },
          { content: 'Bobot', styles: { halign: 'right' } },
          { content: 'Skor', styles: { halign: 'right' } },
        ],
      ];

  const tableBody: RowInput[] = [
    ...(hasGeneralEntries
      ? buildGroupRows({
          groupTitle: `Bagian A · KPI Umum Perusahaan - Standar HRD (Bobot ${summary.generalSharePercent}%)`,
          subtotalLabel: 'Subtotal KPI Umum',
          sharePercent: summary.generalSharePercent,
          contributionScore: summary.generalContribution,
          entries: record.generalEntries,
          sectionSummary: summary.general,
          useRatingColumns,
        })
      : []),
    ...buildGroupRows({
      groupTitle: hasGeneralEntries
        ? `Bagian B · KPI Khusus Posisi - ${record.roleTitle} (Bobot ${summary.roleSharePercent}%)`
        : `KPI Khusus Posisi - ${record.roleTitle} (Bobot ${summary.roleSharePercent}%)`,
      subtotalLabel: 'Subtotal KPI Khusus Posisi',
      sharePercent: summary.roleSharePercent,
      contributionScore: summary.roleContribution,
      entries: record.roleEntries,
      sectionSummary: summary.role,
      useRatingColumns,
    }),
  ];

  const colCountBeforeWeight = useRatingColumns ? 3 : 5;
  const tableFoot: RowInput[] = [
    [
      {
        content: toPdfSafeText(
          `Total Nilai Akhir KPI Staff (${formatRating5Id(
            summary.finalRating5 ?? summary.provisionalRating5,
          )} / 5)`,
        ),
        colSpan: colCountBeforeWeight,
        styles: { halign: 'right' },
      },
      { content: '100%', styles: { halign: 'right' } },
      {
        content: `${formatScoreId(summary.finalScore ?? summary.provisionalTotalScore)} / 100`,
        styles: { halign: 'right' },
      },
    ],
  ];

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
    head: tableHead,
    body: tableBody,
    foot: tableFoot,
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
      fontSize: 7.5,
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
    columnStyles: useRatingColumns
      ? {
          0: { cellWidth: 102 },
          1: { cellWidth: 21 },
          2: { cellWidth: 21 },
          3: { cellWidth: 16 },
          4: { cellWidth: 20 },
        }
      : {
          0: { cellWidth: 72 },
          1: { cellWidth: 28 },
          2: { cellWidth: 17 },
          3: { cellWidth: 17 },
          4: { cellWidth: 16 },
          5: { cellWidth: 14 },
          6: { cellWidth: 16 },
        },
  });

  currentY = getLastAutoTableY(doc, currentY) + 6;

  // Section III: Evaluation Notes
  const notesText = toPdfSafeText(record.summaryNotes || '-');
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8);
  const notesLines = doc.splitTextToSize(notesText, contentWidthMm - 6);
  const notesBoxHeight = Math.max(15, notesLines.length * 3.8 + 6);

  currentY = ensurePdfPageSpace(doc, currentY, notesBoxHeight + 12);
  currentY = drawPdfSectionTitle(
    doc,
    currentY,
    'III. Catatan Evaluasi & Rencana Tindak Lanjut',
  );
  doc.setDrawColor(...PDF_COLORS.border);
  doc.setLineWidth(0.25);
  doc.rect(marginLeftMm, currentY, contentWidthMm, notesBoxHeight, 'S');
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...PDF_COLORS.ink);
  doc.text(notesLines, marginLeftMm + 3, currentY + 4.5);
  currentY += notesBoxHeight + 6;

  // Declaration & Signatures
  const declaration = `Rekaman penilaian kinerja ini disusun berdasarkan data operasional periode terkait sebagai bahan evaluasi kinerja, pembinaan, dan administrasi kepegawaian di ${companyName}.`;
  drawPdfDeclarationAndSignatures(doc, currentY, declaration, [
    {
      roleLabel: 'Karyawan yang Dinilai',
      signerName: employeeFullName,
      signerCaption: `Tanggal: ${formatDateOnlyId(record.period.evaluationDate)}`,
    },
    {
      roleLabel: 'Penilai / Atasan Langsung',
      signerName: evaluatorName,
      signerCaption: record.employee.evaluatorTitle || 'Tanggal: _______________',
    },
    {
      roleLabel: 'Mengetahui, HRD / Berwenang',
    },
  ]);

  const pageCount = stampPdfA4Footers(
    doc,
    `${companyName} - Rekaman Penilaian KPI (${record.roleTitle})`,
    record.period.periodLabel,
  );

  const buffer = doc.output('arraybuffer');
  const safeName = `${record.roleCode}-${record.employee.fullName}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  return {
    bytes: new Uint8Array(buffer),
    filename: `kpi-${safeName || 'record'}.pdf`,
    pageCount,
    title: `Rekaman Penilaian KPI - ${record.roleTitle}`,
  };
}
