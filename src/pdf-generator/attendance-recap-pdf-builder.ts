import type { jsPDF } from 'jspdf';
import autoTable, { type RowInput } from 'jspdf-autotable';
import {
  ATTENDANCE_ABSENCE_TYPES,
  ATTENDANCE_PRESENT_STATUS,
  normalizeAttendanceStatusLabel,
  type AttendanceNoteItem,
  type AttendanceRecapEntry,
} from '../data/schemas/attendance-recap-schema';
import {
  buildAttendanceStatusCardStats,
  formatAttendanceDateWithDay,
  formatAttendanceNoteItemsText,
  formatAttendanceSectionCodeLabel,
  formatAttendanceSectionHeading,
  isAttendancePresentStatus,
  type AttendanceStatusStatCard,
} from '../features/attendance/attendance-recap-service';
import { formatDateOnlyId, getTodayDateOnly } from '../lib/date-only';
import { PMPI_PKWT_LOGO_DATA_URL } from './fonts/pmpi-logo-data';
import { PDF_FONT_FAMILY } from './fonts/register-cambria';
import {
  PDF_HEADER_TITLE_GAP_MM,
  drawConfiguredHeaderRule,
  getActivePdfChromeOptions,
} from './pdf-chrome-options';
import {
  A4_LAYOUT,
  PDF_COLORS,
  createA4PdfDoc,
  ensurePdfPageSpace,
  getLastAutoTableY,
  stampPdfA4Footers,
  toPdfSafeText,
} from './pdf-layout';

export interface AttendanceRecapPdfPayload {
  companyName: string;
  date: string;
  entries: readonly AttendanceRecapEntry[];
  generalNotes: string;
  noteItems?: readonly AttendanceNoteItem[];
  totalActiveEmployees?: number;
  printedDateIso?: string;
}

const CONTENT_LEFT = A4_LAYOUT.marginLeftMm;
const CONTENT_RIGHT = A4_LAYOUT.widthMm - A4_LAYOUT.marginRightMm;
const CONTENT_WIDTH = A4_LAYOUT.contentWidthMm; // 180 mm
const CENTER_X = A4_LAYOUT.widthMm / 2;
const PORTRAIT_BOTTOM_LIMIT_MM = A4_LAYOUT.heightMm - A4_LAYOUT.marginBottomMm; // 281 mm
const CONTINUATION_TOP_Y = A4_LAYOUT.marginTopMm + 2;

const RECAP_PALETTE = {
  headerBlue: [29, 78, 216] as [number, number, number],
  headerBlueLine: [30, 64, 175] as [number, number, number],
  border: [186, 198, 212] as [number, number, number],
  totalInk: [29, 78, 216] as [number, number, number],
  greenInk: [21, 128, 61] as [number, number, number],
  orangeInk: [217, 119, 6] as [number, number, number],
  redInk: [153, 27, 27] as [number, number, number],
} as const;

interface NormalizedRosterRow {
  employeeCode: string;
  employeeName: string;
  departmentLabel: string;
  positionLabel: string;
  statusLabel: string;
  notes: string;
  isPresent: boolean;
}

export interface AttendanceRecapCellText {
  nameTop: string;
  nameBottom: string;
  positionTop: string;
  positionBottom: string;
}

/**
 * Resolves the two-line display strings for the NAMA KARYAWAN and POSISI PDF columns.
 * - NAMA KARYAWAN: [ID Karyawan] (small thin) / [Nama Karyawan] (bold larger)
 * - POSISI: [Departemen] (small thin) / [Posisi] (bold larger)
 */
export function resolveAttendanceRecapCellText(
  entry: Pick<AttendanceRecapEntry, 'employeeCode' | 'employeeName' | 'department' | 'position'>,
): AttendanceRecapCellText {
  const employeeCode = entry.employeeCode?.trim() || '';
  const employeeName = entry.employeeName.trim() || '—';
  const department = entry.department?.trim() || '';
  const position = entry.position?.trim() || '';

  return {
    nameTop: employeeCode,
    nameBottom: employeeName,
    positionTop: department,
    positionBottom: position || (!department ? '—' : ''),
  };
}

export function resolveAttendanceRecapNoteText(
  isPresent: boolean,
  notes: string,
): { text: string; isMuted: boolean } {
  const trimmed = notes.trim();
  if (trimmed) {
    return { text: trimmed, isMuted: false };
  }
  if (isPresent) {
    return { text: 'Sesuai Jadwal', isMuted: false };
  }
  return { text: '—', isMuted: true };
}

export function resolveAttendanceStatCardColors(card: AttendanceStatusStatCard): {
  border: [number, number, number];
  valueColor: [number, number, number];
} {
  switch (card.tone) {
    case 'total':
      return { border: RECAP_PALETTE.border, valueColor: RECAP_PALETTE.totalInk };
    case 'green':
      return { border: RECAP_PALETTE.border, valueColor: RECAP_PALETTE.greenInk };
    case 'orange':
      return { border: RECAP_PALETTE.border, valueColor: RECAP_PALETTE.orangeInk };
    case 'red':
      return { border: RECAP_PALETTE.border, valueColor: RECAP_PALETTE.redInk };
    default:
      return { border: RECAP_PALETTE.border, valueColor: PDF_COLORS.ink };
  }
}

function drawFirstPageHeader(
  doc: jsPDF,
  params: {
    companyName: string;
    dateLabel: string;
    printDateLabel: string;
    title: string;
    subtitle: string;
  },
): number {
  const chrome = getActivePdfChromeOptions();
  const topY = 12;
  const logoW = 34;
  const logoH = logoW / (640 / 136);
  if (chrome.showHeaderKop) {
    doc.addImage(PMPI_PKWT_LOGO_DATA_URL, 'PNG', CONTENT_LEFT, topY, logoW, logoH);

    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(...PDF_COLORS.inkSecondary);
    doc.text(
      toPdfSafeText(`${params.companyName} · Divisi HRGA`),
      CONTENT_LEFT,
      topY + logoH + 3.0,
    );
  }

  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text(toPdfSafeText(`Tanggal: ${params.dateLabel}`), CONTENT_RIGHT, topY + 2.8, {
    align: 'right',
  });

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(7.1);
  doc.setTextColor(...PDF_COLORS.inkSecondary);
  doc.text(toPdfSafeText(`Dicetak: ${params.printDateLabel}`), CONTENT_RIGHT, topY + 6.4, {
    align: 'right',
  });

  const ruleY = topY + Math.max(logoH + 4.8, 12.2);
  drawConfiguredHeaderRule(doc, CONTENT_LEFT, ruleY, CONTENT_RIGHT, {
    primaryColor: PDF_COLORS.inkBlack,
    primaryWidth: 0.5,
    secondaryWidth: 0.22,
    gapMm: 0.9,
  });

  let y = ruleY + PDF_HEADER_TITLE_GAP_MM;
  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text(toPdfSafeText(params.title), CENTER_X, y, { align: 'center' });

  y += 4.2;
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...PDF_COLORS.inkSecondary);
  doc.text(toPdfSafeText(params.subtitle), CENTER_X, y, { align: 'center' });

  return y + 4.8;
}

function drawSectionHeading(
  doc: jsPDF,
  y: number,
  leftTitle: string,
  rightText: string,
): number {
  const baselineY = y + 3.4;
  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(8.6);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text(toPdfSafeText(leftTitle), CONTENT_LEFT, baselineY);

  if (rightText.trim()) {
    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...PDF_COLORS.ink);
    doc.text(toPdfSafeText(rightText), CONTENT_RIGHT, baselineY, { align: 'right' });
  }

  return y + 5.2;
}

function drawSummaryCardsSection(
  doc: jsPDF,
  startY: number,
  cards: readonly AttendanceStatusStatCard[],
  totalCount: number,
): number {
  let y = drawSectionHeading(doc, startY, 'RINGKASAN', `${totalCount} Karyawan`);

  const cols = 4;
  const gapX = 2.6;
  const gapY = 2.4;
  const boxW = (CONTENT_WIDTH - gapX * (cols - 1)) / cols;
  const boxH = 12.8;

  cards.forEach((card, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const x = CONTENT_LEFT + col * (boxW + gapX);
    const cardY = y + row * (boxH + gapY);
    const colors = resolveAttendanceStatCardColors(card);

    doc.setDrawColor(...colors.border);
    doc.setLineWidth(0.24);
    doc.roundedRect(x, cardY, boxW, boxH, 1.2, 1.2, 'S');

    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...PDF_COLORS.inkSecondary);
    doc.text(toPdfSafeText(card.label), x + 2.8, cardY + 4.3, {
      maxWidth: boxW - 5.6,
    });

    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.setFontSize(10.2);
    doc.setTextColor(...colors.valueColor);
    doc.text(String(card.count), x + 2.8, cardY + 10.1);
  });

  const rowsCount = Math.ceil(cards.length / cols);
  return y + rowsCount * boxH + Math.max(0, rowsCount - 1) * gapY + 5.6;
}

interface PreparedStackedCell {
  topLines: string[];
  bottomLines: string[];
  bottomIsPlaceholder: boolean;
  minCellHeight: number;
}

const STACKED_CELL_PAD_X = 2.6;
const STACKED_CELL_PAD_Y = 2.1;
const STACKED_TOP_FONT_SIZE = 6.8;
const STACKED_TOP_LINE_STEP = 2.85;
const STACKED_TOP_BASELINE = 2.05;
const STACKED_GAP_MM = 0.85;
const STACKED_BOTTOM_FONT_SIZE = 8.3;
const STACKED_BOTTOM_LINE_STEP = 3.5;
const STACKED_BOTTOM_BASELINE = 2.55;

function prepareStackedCellLayout(
  doc: jsPDF,
  topText: string,
  bottomText: string,
  colWidthMm: number,
): PreparedStackedCell {
  const maxTextW = Math.max(18, colWidthMm - STACKED_CELL_PAD_X * 2);
  const safeTop = toPdfSafeText(topText.trim());
  const safeBottom = toPdfSafeText(bottomText.trim());

  let topLines: string[] = [];
  if (safeTop) {
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(STACKED_TOP_FONT_SIZE);
    topLines = doc.splitTextToSize(safeTop, maxTextW) as string[];
  }

  let bottomLines: string[] = [];
  if (safeBottom) {
    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.setFontSize(STACKED_BOTTOM_FONT_SIZE);
    bottomLines = doc.splitTextToSize(safeBottom, maxTextW) as string[];
  }

  const topBlockH =
    topLines.length > 0
      ? topLines.length * STACKED_TOP_LINE_STEP + (bottomLines.length > 0 ? STACKED_GAP_MM : 0)
      : 0;
  const bottomBlockH = bottomLines.length > 0 ? bottomLines.length * STACKED_BOTTOM_LINE_STEP : 0;
  const minCellHeight = Math.max(8.8, STACKED_CELL_PAD_Y * 2 + topBlockH + bottomBlockH);

  return {
    topLines,
    bottomLines,
    bottomIsPlaceholder: safeBottom === '—',
    minCellHeight,
  };
}

function drawStackedCell(
  doc: jsPDF,
  cell: { x: number; y: number },
  prepared: PreparedStackedCell,
): void {
  const textX = cell.x + STACKED_CELL_PAD_X;
  let textY = cell.y + STACKED_CELL_PAD_Y;

  if (prepared.topLines.length > 0) {
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(STACKED_TOP_FONT_SIZE);
    doc.setTextColor(...PDF_COLORS.inkMuted);
    prepared.topLines.forEach((line, lineIdx) => {
      doc.text(line, textX, textY + STACKED_TOP_BASELINE + lineIdx * STACKED_TOP_LINE_STEP);
    });
    textY +=
      prepared.topLines.length * STACKED_TOP_LINE_STEP +
      (prepared.bottomLines.length > 0 ? STACKED_GAP_MM : 0);
  }

  if (prepared.bottomLines.length > 0) {
    doc.setFont(PDF_FONT_FAMILY, prepared.bottomIsPlaceholder ? 'normal' : 'bold');
    doc.setFontSize(STACKED_BOTTOM_FONT_SIZE);
    doc.setTextColor(
      ...(prepared.bottomIsPlaceholder ? PDF_COLORS.inkMuted : PDF_COLORS.ink),
    );
    prepared.bottomLines.forEach((line, lineIdx) => {
      doc.text(
        line,
        textX,
        textY + STACKED_BOTTOM_BASELINE + lineIdx * STACKED_BOTTOM_LINE_STEP,
      );
    });
  }
}

export function buildAttendanceRecapPdf(payload: AttendanceRecapPdfPayload): {
  bytes: Uint8Array;
  filename: string;
  pageCount: number;
  title: string;
} {
  const {
    companyName,
    date,
    entries,
    generalNotes,
    noteItems,
    totalActiveEmployees = 0,
    printedDateIso,
  } = payload;

  const cleanDate = date.trim();
  const printDate = printedDateIso ?? getTodayDateOnly('Asia/Jakarta');
  const dateLabel = formatAttendanceDateWithDay(cleanDate);
  const printDateLabel = formatDateOnlyId(printDate);

  // Preserve ALL employees (both exceptions and Hadir)
  const rosterRows: NormalizedRosterRow[] = entries
    .map((entry) => {
      const rawStatus = normalizeAttendanceStatusLabel(entry.absenceType);
      const isPresent = isAttendancePresentStatus(rawStatus);
      return {
        employeeCode: entry.employeeCode?.trim() || '',
        employeeName: entry.employeeName.trim(),
        departmentLabel: entry.department?.trim() || '',
        positionLabel: entry.position?.trim() || '',
        statusLabel: isPresent ? ATTENDANCE_PRESENT_STATUS : rawStatus,
        notes: entry.notes.trim(),
        isPresent,
      };
    })
    .filter(
      (row) =>
        row.employeeName.length > 0 || row.notes.length > 0 || !row.isPresent,
    )
    .sort((a, b) => a.employeeName.localeCompare(b.employeeName, 'id-ID'));

  const groupedMap = new Map<string, NormalizedRosterRow[]>();

  for (const row of rosterRows) {
    const bucket = groupedMap.get(row.statusLabel) ?? [];
    bucket.push(row);
    groupedMap.set(row.statusLabel, bucket);
  }

  // Build ordered non-empty sections:
  // 1) All absence types in canonical ATTENDANCE_ABSENCE_TYPES order
  // 2) Any custom non-Hadir status not in ATTENDANCE_ABSENCE_TYPES
  // 3) Complete Hadir roster at the end
  const orderedSections: Array<{
    title: string;
    isPresent: boolean;
    rows: NormalizedRosterRow[];
  }> = [];

  for (const typeLabel of ATTENDANCE_ABSENCE_TYPES) {
    const items = groupedMap.get(typeLabel);
    if (items && items.length > 0) {
      orderedSections.push({ title: typeLabel, isPresent: false, rows: items });
      groupedMap.delete(typeLabel);
    }
  }

  const remainingKeys = Array.from(groupedMap.keys()).filter(
    (key) => key !== ATTENDANCE_PRESENT_STATUS,
  );
  remainingKeys.sort((a, b) => a.localeCompare(b, 'id-ID'));
  for (const customKey of remainingKeys) {
    const items = groupedMap.get(customKey);
    if (items && items.length > 0) {
      orderedSections.push({ title: customKey, isPresent: false, rows: items });
    }
  }

  const presentRows = groupedMap.get(ATTENDANCE_PRESENT_STATUS);
  if (presentRows && presentRows.length > 0) {
    orderedSections.push({
      title: ATTENDANCE_PRESENT_STATUS,
      isPresent: true,
      rows: presentRows,
    });
  }

  const totalRosterCount = Math.max(rosterRows.length, totalActiveEmployees);

  const rawNotesText =
    noteItems !== undefined ? formatAttendanceNoteItemsText(noteItems) : generalNotes;
  const noteLines = rawNotesText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => line.replace(/^[-•*]\s+/, ''));

  const title = `Rekap Presensi Harian - ${dateLabel}`;
  const subtitle = 'Daftar kehadiran lengkap karyawan berdasarkan status presensi harian.';

  const doc = createA4PdfDoc({
    title,
    subject: subtitle,
    author: companyName,
    creator: `${companyName} PDF Generator`,
  });

  let currentY = drawFirstPageHeader(doc, {
    companyName,
    dateLabel,
    printDateLabel,
    title: 'REKAP PRESENSI HARIAN',
    subtitle,
  });

  const summaryCards = buildAttendanceStatusCardStats(entries, totalActiveEmployees);

  currentY = drawSummaryCardsSection(doc, currentY, summaryCards, totalRosterCount);

  // Column widths sum to exactly 180 mm (A4_LAYOUT.contentWidthMm):
  // NO (9) + NAMA KARYAWAN (55) + POSISI (52) + KETERANGAN (64) = 180 mm
  const COL_NO_W = 9;
  const COL_NAME_W = 55;
  const COL_POS_W = 52;
  const COL_NOTE_W = 64;

  const sharedHeadStyles = {
    font: PDF_FONT_FAMILY,
    fillColor: RECAP_PALETTE.headerBlue,
    textColor: PDF_COLORS.white,
    fontStyle: 'bold' as const,
    fontSize: 7.5,
    lineColor: RECAP_PALETTE.headerBlueLine,
    lineWidth: 0.22,
    cellPadding: { top: 2.0, right: 2.0, bottom: 2.0, left: 2.0 },
  };

  if (orderedSections.length === 0) {
    autoTable(doc, {
      startY: currentY,
      margin: {
        left: A4_LAYOUT.marginLeftMm,
        right: A4_LAYOUT.marginRightMm,
        top: CONTINUATION_TOP_Y,
        bottom: A4_LAYOUT.marginBottomMm,
      },
      theme: 'grid',
      tableWidth: CONTENT_WIDTH,
      head: [
        [
          {
            content: 'NO',
            styles: { halign: 'center', cellPadding: { top: 2.0, right: 1.0, bottom: 2.0, left: 1.0 } },
          },
          'NAMA KARYAWAN',
          'POSISI',
          'KETERANGAN',
        ],
      ],
      body: [
        [
          {
            content: 'Belum ada data presensi karyawan untuk tanggal ini.',
            colSpan: 4,
            styles: {
              halign: 'center',
              textColor: PDF_COLORS.inkMuted,
              fontStyle: 'italic',
              cellPadding: { top: 4, right: 3, bottom: 4, left: 3 },
            },
          },
        ],
      ],
      headStyles: sharedHeadStyles,
      bodyStyles: {
        font: PDF_FONT_FAMILY,
        fontSize: 8,
        textColor: PDF_COLORS.ink,
        lineColor: RECAP_PALETTE.border,
        lineWidth: 0.2,
      },
      columnStyles: {
        0: { cellWidth: COL_NO_W },
        1: { cellWidth: COL_NAME_W },
        2: { cellWidth: COL_POS_W },
        3: { cellWidth: COL_NOTE_W },
      },
    });
    currentY = getLastAutoTableY(doc, currentY) + 5;
  } else {
    for (const section of orderedSections) {
      const preparedRows = section.rows.map((row) => {
        const cellText = resolveAttendanceRecapCellText({
          employeeCode: row.employeeCode,
          employeeName: row.employeeName,
          department: row.departmentLabel,
          position: row.positionLabel,
        });
        const nameCell = prepareStackedCellLayout(
          doc,
          cellText.nameTop,
          cellText.nameBottom,
          COL_NAME_W,
        );
        const posCell = prepareStackedCellLayout(
          doc,
          cellText.positionTop,
          cellText.positionBottom,
          COL_POS_W,
        );
        return {
          nameCell,
          posCell,
          minCellHeight: Math.max(nameCell.minCellHeight, posCell.minCellHeight),
        };
      });
      const firstRowH = preparedRows[0]?.minCellHeight ?? 10;
      const neededForSectionStart = 5.2 + 7.5 + firstRowH + 2;

      currentY = ensurePdfPageSpace(doc, currentY, neededForSectionStart, {
        bottomLimitMm: PORTRAIT_BOTTOM_LIMIT_MM,
        onNewPage: () => CONTINUATION_TOP_Y,
      });

      currentY = drawSectionHeading(
        doc,
        currentY,
        formatAttendanceSectionHeading(section.title, section.rows.length),
        formatAttendanceSectionCodeLabel(section.title),
      );

      const bodyRows: RowInput[] = section.rows.map((row, idx) => {
        const prepared = preparedRows[idx];
        const minCellHeight = prepared?.minCellHeight ?? 9.5;
        return [
          {
            content: String(idx + 1),
            styles: {
              halign: 'center',
              valign: 'middle',
              minCellHeight,
              cellPadding: { top: STACKED_CELL_PAD_Y, right: 1.0, bottom: STACKED_CELL_PAD_Y, left: 1.0 },
            },
          },
          {
            content: '',
            styles: {
              minCellHeight,
              valign: 'top',
            },
          },
          {
            content: '',
            styles: {
              minCellHeight,
              valign: 'top',
            },
          },
          {
            content: toPdfSafeText(
              resolveAttendanceRecapNoteText(row.isPresent, row.notes).text,
            ),
            styles: {
              valign: 'middle',
              minCellHeight,
              textColor: resolveAttendanceRecapNoteText(row.isPresent, row.notes).isMuted
                ? PDF_COLORS.inkMuted
                : PDF_COLORS.ink,
            },
          },
        ];
      });

      autoTable(doc, {
        startY: currentY,
        margin: {
          left: A4_LAYOUT.marginLeftMm,
          right: A4_LAYOUT.marginRightMm,
          top: CONTINUATION_TOP_Y,
          bottom: A4_LAYOUT.marginBottomMm,
        },
        theme: 'grid',
        tableWidth: CONTENT_WIDTH,
        showHead: 'firstPage',
        rowPageBreak: 'avoid',
        head: [
          [
            {
              content: 'NO',
              styles: { halign: 'center', cellPadding: { top: 2.0, right: 1.0, bottom: 2.0, left: 1.0 } },
            },
            'NAMA KARYAWAN',
            'POSISI',
            'KETERANGAN',
          ],
        ],
        body: bodyRows,
        headStyles: sharedHeadStyles,
        bodyStyles: {
          font: PDF_FONT_FAMILY,
          fontSize: 8.0,
          textColor: PDF_COLORS.ink,
          lineColor: RECAP_PALETTE.border,
          lineWidth: 0.18,
          cellPadding: { top: STACKED_CELL_PAD_Y, right: STACKED_CELL_PAD_X, bottom: STACKED_CELL_PAD_Y, left: STACKED_CELL_PAD_X },
          valign: 'top',
        },
        columnStyles: {
          0: { cellWidth: COL_NO_W },
          1: { cellWidth: COL_NAME_W },
          2: { cellWidth: COL_POS_W },
          3: { cellWidth: COL_NOTE_W },
        },
        didDrawCell: (data) => {
          if (data.section !== 'body') return;
          const prepared = preparedRows[data.row.index];
          if (!prepared) return;

          if (data.column.index === 1) {
            drawStackedCell(doc, data.cell, prepared.nameCell);
          } else if (data.column.index === 2) {
            drawStackedCell(doc, data.cell, prepared.posCell);
          }
        },
      });

      currentY = getLastAutoTableY(doc, currentY) + 5.0;
    }
  }

  if (noteLines.length > 0) {
    const neededNotesH = 5.2 + 7.5 + 10;
    currentY = ensurePdfPageSpace(doc, currentY, neededNotesH, {
      bottomLimitMm: PORTRAIT_BOTTOM_LIMIT_MM,
      onNewPage: () => CONTINUATION_TOP_Y,
    });

    currentY = drawSectionHeading(
      doc,
      currentY,
      'CATATAN LAINNYA / DAILY REPORT',
      String(noteLines.length),
    );

    autoTable(doc, {
      startY: currentY,
      margin: {
        left: A4_LAYOUT.marginLeftMm,
        right: A4_LAYOUT.marginRightMm,
        top: CONTINUATION_TOP_Y,
        bottom: A4_LAYOUT.marginBottomMm,
      },
      theme: 'grid',
      tableWidth: CONTENT_WIDTH,
      showHead: 'firstPage',
      rowPageBreak: 'avoid',
      head: [
        [
          {
            content: 'NO',
            styles: { halign: 'center', cellPadding: { top: 2.0, right: 1.0, bottom: 2.0, left: 1.0 } },
          },
          'CATATAN',
        ],
      ],
      body: noteLines.map((line, idx) => [
        {
          content: String(idx + 1),
          styles: { halign: 'center', valign: 'middle', cellPadding: { top: 2.0, right: 1.0, bottom: 2.0, left: 1.0 } },
        },
        toPdfSafeText(line),
      ]),
      headStyles: sharedHeadStyles,
      bodyStyles: {
        font: PDF_FONT_FAMILY,
        fontSize: 8,
        textColor: PDF_COLORS.ink,
        lineColor: RECAP_PALETTE.border,
        lineWidth: 0.18,
        cellPadding: { top: 2.0, right: 2.6, bottom: 2.0, left: 2.6 },
        valign: 'top',
      },
      columnStyles: {
        0: { cellWidth: COL_NO_W },
        1: { cellWidth: CONTENT_WIDTH - COL_NO_W },
      },
    });
  }

  const pageCount = stampPdfA4Footers(
    doc,
    `${companyName} - Rekap Presensi Harian`,
    `Dicetak ${printDateLabel}`,
  );

  const buffer = doc.output('arraybuffer');
  const filename = `rekap-presensi-${cleanDate}.pdf`;

  return {
    bytes: new Uint8Array(buffer),
    filename,
    pageCount,
    title,
  };
}
