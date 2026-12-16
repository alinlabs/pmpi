import autoTable, { type RowInput } from 'jspdf-autotable';
import type {
  LetterBookId,
  LetterNumberRegisterEntry,
} from '../data/schemas/letter-number-register-schema';
import type { SubmissionCategory } from '../data/schemas/submission-type-schema';
import {
  getLetterBookDefinition,
  LETTER_NUMBER_BOOKS,
  resolveRegisterEntryBook,
} from '../features/documents/hrga-letter-number';
import {
  resolveEffectiveBookFormat,
  type LetterNumberFormatSettings,
} from '../features/documents/letter-number-format-settings';
import type { CombinedLetterNumberItem } from '../features/documents/letter-number-register-service';
import { formatDateOnlyId, getTodayDateOnly } from '../lib/date-only';
import { PDF_FONT_FAMILY } from './fonts/register-cambria';
import {
  A4_LAYOUT,
  PDF_COLORS,
  createA4PdfDoc,
  drawPdfA4Header,
  drawPdfMetadataGrid,
  getLastAutoTableY,
  stampPdfA4Footers,
  toPdfSafeText,
  type PdfMetadataItem,
} from './pdf-layout';
import type { LetterRegisterPdfPayload } from './types';

interface NormalizedPdfRegisterRow {
  bookId: LetterBookId;
  sequenceDisplay: string;
  letterNumber: string;
  dateDisplay: string;
  recipientDisplay: string;
  notesDisplay: string;
  year: number;
  seqSort: number;
}

function normalizeFromEntries(
  entries: readonly LetterNumberRegisterEntry[],
  categoryLabelMap: ReadonlyMap<SubmissionCategory, string>,
  formatSettings?: LetterNumberFormatSettings,
): NormalizedPdfRegisterRow[] {
  return entries.map((entry) => {
    const bookId = resolveRegisterEntryBook(entry);
    const bookDef = getLetterBookDefinition(bookId);
    const seqPadding = formatSettings
      ? resolveEffectiveBookFormat(bookId, formatSettings).seqPadding
      : 3;
    const sequenceDisplay =
      entry.sequenceNumber !== undefined
        ? String(entry.sequenceNumber).padStart(seqPadding, '0')
        : '-';
    const dateDisplay = entry.letterDate
      ? formatDateOnlyId(entry.letterDate)
      : `Tahun ${entry.year}`;
    const categoryLabel = categoryLabelMap.get(entry.category) ?? entry.category;
    const noteParts = [
      entry.notes || '',
      bookDef.categories.length > 1 ? categoryLabel : '',
    ].filter(Boolean);

    return {
      bookId,
      sequenceDisplay,
      letterNumber: entry.letterNumber,
      dateDisplay,
      recipientDisplay: entry.recipientName || '-',
      notesDisplay: noteParts.join(' · ') || '-',
      year: entry.year,
      seqSort: entry.sequenceNumber ?? -1,
    };
  });
}

function normalizeFromCombined(
  items: readonly CombinedLetterNumberItem[],
  formatSettings?: LetterNumberFormatSettings,
): NormalizedPdfRegisterRow[] {
  return items.map((item) => {
    const bookDef = getLetterBookDefinition(item.letterBook);
    const seqPadding = formatSettings
      ? resolveEffectiveBookFormat(item.letterBook, formatSettings).seqPadding
      : 3;
    const sequenceDisplay =
      item.sequenceNumber !== undefined
        ? String(item.sequenceNumber).padStart(seqPadding, '0')
        : '-';
    const dateDisplay = item.letterDate
      ? formatDateOnlyId(item.letterDate)
      : `Tahun ${item.year}`;
    const noteParts = [
      item.notes || '',
      bookDef.categories.length > 1 ? item.categoryLabel : '',
      item.source === 'document' ? 'Dokumen Aplikasi' : '',
    ].filter(Boolean);

    return {
      bookId: item.letterBook,
      sequenceDisplay,
      letterNumber: item.letterNumber,
      dateDisplay,
      recipientDisplay: item.recipientName || '-',
      notesDisplay: noteParts.join(' · ') || '-',
      year: item.year,
      seqSort: item.sequenceNumber ?? -1,
    };
  });
}

export function buildLetterRegisterPdf(payload: LetterRegisterPdfPayload): {
  bytes: Uint8Array;
  filename: string;
  pageCount: number;
  title: string;
} {
  const {
    companyName,
    scope,
    activeBook,
    viewMode,
    registerEntries = [],
    combinedItems = [],
    categoryLabelMap = new Map<SubmissionCategory, string>(),
    formatSettings,
    activeFilterLabel,
    printedDateIso,
  } = payload;

  const activeBookDef = getLetterBookDefinition(activeBook);
  const printDate = printedDateIso ?? getTodayDateOnly('Asia/Jakarta');
  const printDateLabel = formatDateOnlyId(printDate);

  const allNormalized =
    viewMode === 'combined'
      ? normalizeFromCombined(combinedItems, formatSettings)
      : normalizeFromEntries(registerEntries, categoryLabelMap, formatSettings);

  const scopedRows =
    scope === 'active'
      ? allNormalized.filter((row) => row.bookId === activeBook)
      : allNormalized;

  const title =
    scope === 'active'
      ? `Register Nomor Surat - ${activeBookDef.label}`
      : 'Register Nomor Surat - Semua Buku (7 Buku)';

  const subtitle =
    scope === 'active'
      ? `${activeBookDef.description} (Format acuan: ${activeBookDef.defaultCode})`
      : 'Rekapitulasi urutan nomor surat resmi pada 7 buku register perusahaan.';

  const doc = createA4PdfDoc({
    title,
    subject: subtitle,
    author: companyName,
    creator: `${companyName} PDF Generator`,
  });

  let currentY = drawPdfA4Header(doc, {
    companyName,
    title: title.toUpperCase(),
    subtitle,
    rightLines: [
      `Dicetak: ${printDateLabel}`,
      `Total Entri: ${scopedRows.length} nomor`,
    ],
  });

  const metadataItems: PdfMetadataItem[] = [
    {
      label: 'Cakupan Buku',
      value: scope === 'active' ? activeBookDef.label : 'Semua Buku (7 Buku)',
    },
    {
      label: 'Sumber Data',
      value: 'Register Nomor Surat',
    },
    {
      label: 'Filter Aktif',
      value: activeFilterLabel?.trim() ? activeFilterLabel : 'Semua Data',
    },
  ];

  currentY = drawPdfMetadataGrid(doc, currentY, metadataItems, 3);

  const tableBody: RowInput[] = [];

  if (scope === 'active') {
    if (scopedRows.length === 0) {
      tableBody.push([
        {
          content: toPdfSafeText(
            `Belum ada entri nomor surat pada buku ${activeBookDef.label}.`,
          ),
          colSpan: 5,
          styles: {
            halign: 'center',
            textColor: PDF_COLORS.inkMuted,
            fontStyle: 'italic',
          },
        },
      ]);
    } else {
      for (const row of scopedRows) {
        tableBody.push([
          { content: toPdfSafeText(row.sequenceDisplay), styles: { halign: 'right' } },
          { content: toPdfSafeText(row.letterNumber), styles: { fontStyle: 'bold' } },
          toPdfSafeText(row.dateDisplay),
          toPdfSafeText(row.recipientDisplay),
          toPdfSafeText(row.notesDisplay),
        ]);
      }
    }
  } else {
    let anyRows = false;
    for (const book of LETTER_NUMBER_BOOKS) {
      const bookRows = scopedRows.filter((row) => row.bookId === book.id);
      if (bookRows.length === 0) continue;
      anyRows = true;

      tableBody.push([
        {
          content: toPdfSafeText(`${book.label} (${book.defaultCode}) — ${bookRows.length} nomor`),
          colSpan: 5,
          styles: {
            fillColor: PDF_COLORS.surfaceHeader,
            textColor: PDF_COLORS.ink,
            fontStyle: 'bold',
            fontSize: 8,
          },
        },
      ]);

      for (const row of bookRows) {
        tableBody.push([
          { content: toPdfSafeText(row.sequenceDisplay), styles: { halign: 'right' } },
          { content: toPdfSafeText(row.letterNumber), styles: { fontStyle: 'bold' } },
          toPdfSafeText(row.dateDisplay),
          toPdfSafeText(row.recipientDisplay),
          toPdfSafeText(row.notesDisplay),
        ]);
      }
    }

    if (!anyRows) {
      tableBody.push([
        {
          content: 'Belum ada entri nomor surat pada register.',
          colSpan: 5,
          styles: {
            halign: 'center',
            textColor: PDF_COLORS.inkMuted,
            fontStyle: 'italic',
          },
        },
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
    rowPageBreak: 'avoid',
    head: [
      [
        { content: 'Urut', styles: { halign: 'right' } },
        'Nomor Surat',
        'Tanggal',
        'Penerima',
        'Keterangan',
      ],
    ],
    body: tableBody,
    headStyles: {
      font: PDF_FONT_FAMILY,
      fillColor: PDF_COLORS.surfaceSubtle,
      textColor: PDF_COLORS.inkSecondary,
      fontStyle: 'bold',
      fontSize: 7.8,
      lineColor: PDF_COLORS.border,
      lineWidth: 0.25,
    },
    bodyStyles: {
      font: PDF_FONT_FAMILY,
      fontSize: 7.5,
      textColor: PDF_COLORS.ink,
      lineColor: PDF_COLORS.border,
      lineWidth: 0.2,
      cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 2 },
      valign: 'top',
    },
    columnStyles: {
      0: { cellWidth: 14 },
      1: { cellWidth: 48 },
      2: { cellWidth: 26 },
      3: { cellWidth: 42 },
      4: { cellWidth: 50 },
    },
  });

  getLastAutoTableY(doc, currentY);

  const pageCount = stampPdfA4Footers(
    doc,
    `${companyName} - ${title}`,
    `Dicetak ${printDateLabel}`,
  );

  const buffer = doc.output('arraybuffer');
  const filename =
    scope === 'active'
      ? `register-nomor-${activeBook}-${printDate}.pdf`
      : `register-nomor-semua-buku-${printDate}.pdf`;

  return {
    bytes: new Uint8Array(buffer),
    filename,
    pageCount,
    title,
  };
}
