import { jsPDF } from 'jspdf';
import { PMPI_KOP_LOGO_DATA_URL, PMPI_PKWT_LOGO_DATA_URL } from './fonts/pmpi-logo-data';
import { PDF_FONT_FAMILY, registerCambriaFonts } from './fonts/register-cambria';
import { abbreviateFinanceDepartmentForPdf } from './pdf-text-abbreviations';

export { abbreviateFinanceDepartmentForPdf };

export const A4_LAYOUT = {
  widthMm: 210,
  heightMm: 297,
  marginLeftMm: 15,
  marginRightMm: 15,
  marginTopMm: 14,
  marginBottomMm: 16,
  contentWidthMm: 180,
  footerYMm: 286,
} as const;

export const FORM_A4_LAYOUT = {
  widthMm: 210,
  heightMm: 297,
  marginLeftMm: 40, // 4 cm kiri (area binder)
  marginRightMm: 30, // 3 cm kanan
  marginTopMm: 14,
  marginBottomMm: 16,
  contentWidthMm: 140, // 210 - 40 - 30
  leftX: 40,
  rightX: 180,
  centerX: 110,
  footerYMm: 286,
} as const;

export const PDF_COLORS = {
  ink: [17, 24, 39] as [number, number, number],
  inkBlack: [0, 0, 0] as [number, number, number],
  inkSecondary: [55, 65, 81] as [number, number, number],
  inkMuted: [75, 85, 99] as [number, number, number],
  border: [209, 213, 219] as [number, number, number],
  borderStrong: [31, 41, 55] as [number, number, number],
  surfaceSubtle: [249, 250, 251] as [number, number, number],
  surfaceHeader: [243, 244, 246] as [number, number, number],
  white: [255, 255, 255] as [number, number, number],
};

export interface PdfSignatureSlot {
  roleLabel: string;
  signerName?: string;
  signerCaption?: string;
}

export interface PdfMetadataItem {
  label: string;
  value: string;
}

export type PdfFontStyle = 'normal' | 'bold' | 'italic' | 'bolditalic';

export interface RichTextSegment {
  text: string;
  style: PdfFontStyle;
  underline: boolean;
}

export function createA4PdfDoc(properties?: {
  title?: string;
  subject?: string;
  author?: string;
  creator?: string;
}): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  registerCambriaFonts(doc);
  if (properties) {
    doc.setProperties(properties);
  }
  return doc;
}

export function toPdfSafeText(input: string | null | undefined): string {
  if (!input) return '';
  return abbreviateFinanceDepartmentForPdf(input)
    .replace(/\u2265/g, '>=')
    .replace(/\u2264/g, '<=')
    .replace(/\u2192/g, '->')
    .replace(/[^\u0009\u000A\u000D\u0020-\u00FF\u2013-\u2026]/g, '');
}

export function getLastAutoTableY(doc: jsPDF, fallbackY: number): number {
  const candidate = (doc as unknown as { lastAutoTable?: { finalY?: number } })
    .lastAutoTable?.finalY;
  return typeof candidate === 'number' && Number.isFinite(candidate)
    ? candidate
    : fallbackY;
}

export function ensurePdfPageSpace(
  doc: jsPDF,
  currentY: number,
  neededHeightMm: number,
  options?: {
    bottomLimitMm?: number;
    onNewPage?: () => number;
  },
): number {
  const maxContentY =
    options?.bottomLimitMm ?? A4_LAYOUT.heightMm - A4_LAYOUT.marginBottomMm - 8;
  if (currentY + neededHeightMm > maxContentY) {
    doc.addPage();
    return options?.onNewPage ? options.onNewPage() : A4_LAYOUT.marginTopMm;
  }
  return currentY;
}

/**
 * Parses lightweight inline markdown markers:
 * - ***bold italic***
 * - **__bold underline__** or __**bold underline**__
 * - **bold**
 * - __underline__
 * - *italic*
 */
export function parseRichTokens(rawInput: string): RichTextSegment[] {
  const input = toPdfSafeText(rawInput);
  if (!input) return [];

  const tokenRegex =
    /(\*\*\*[^*]+\*\*\*|\*\*__[^_]+__\*\*|__\*\*[^*]+\*\*__|\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*)/g;
  const segments: RichTextSegment[] = [];
  let cursor = 0;

  for (const match of input.matchAll(tokenRegex)) {
    const idx = match.index ?? 0;
    if (idx > cursor) {
      segments.push({
        text: input.slice(cursor, idx),
        style: 'normal',
        underline: false,
      });
    }

    const token = match[0];
    if (token.startsWith('***') && token.endsWith('***')) {
      segments.push({
        text: token.slice(3, -3),
        style: 'bolditalic',
        underline: false,
      });
    } else if (token.startsWith('**__') && token.endsWith('__**')) {
      segments.push({
        text: token.slice(4, -4),
        style: 'bold',
        underline: true,
      });
    } else if (token.startsWith('__**') && token.endsWith('**__')) {
      segments.push({
        text: token.slice(4, -4),
        style: 'bold',
        underline: true,
      });
    } else if (token.startsWith('**') && token.endsWith('**')) {
      segments.push({
        text: token.slice(2, -2),
        style: 'bold',
        underline: false,
      });
    } else if (token.startsWith('__') && token.endsWith('__')) {
      segments.push({
        text: token.slice(2, -2),
        style: 'normal',
        underline: true,
      });
    } else if (token.startsWith('*') && token.endsWith('*')) {
      segments.push({
        text: token.slice(1, -1),
        style: 'italic',
        underline: false,
      });
    }

    cursor = idx + token.length;
  }

  if (cursor < input.length) {
    segments.push({
      text: input.slice(cursor),
      style: 'normal',
      underline: false,
    });
  }

  return segments;
}

interface RichWordPiece {
  text: string;
  isSpace: boolean;
  style: PdfFontStyle;
  underline: boolean;
  width: number;
}

function measureRichLines(
  doc: jsPDF,
  text: string,
  fontSize: number,
  maxWidthMm: number,
  firstLineMaxWidthMm = maxWidthMm,
): RichWordPiece[][] {
  const segments = parseRichTokens(text);
  const rawWords: RichWordPiece[] = [];

  for (const seg of segments) {
    doc.setFont(PDF_FONT_FAMILY, seg.style);
    doc.setFontSize(fontSize);
    const parts = seg.text.split(/(\s+)/);
    for (const part of parts) {
      if (!part) continue;
      const isSpace = /^\s+$/.test(part);
      rawWords.push({
        text: isSpace ? ' ' : part,
        isSpace,
        style: seg.style,
        underline: seg.underline,
        width: doc.getTextWidth(isSpace ? ' ' : part),
      });
    }
  }

  const lines: RichWordPiece[][] = [];
  let currentLine: RichWordPiece[] = [];
  let currentWidth = 0;

  for (const piece of rawWords) {
    const activeMaxWidth = lines.length === 0 ? firstLineMaxWidthMm : maxWidthMm;
    if (piece.isSpace) {
      if (currentLine.length === 0) continue;
      if (currentWidth + piece.width <= activeMaxWidth) {
        currentLine.push(piece);
        currentWidth += piece.width;
      } else {
        lines.push(currentLine);
        currentLine = [];
        currentWidth = 0;
      }
      continue;
    }

    if (currentWidth + piece.width <= activeMaxWidth || currentLine.length === 0) {
      currentLine.push(piece);
      currentWidth += piece.width;
      continue;
    }

    // Trim trailing space before breaking line
    while (currentLine.length > 0 && currentLine[currentLine.length - 1].isSpace) {
      const removed = currentLine.pop();
      if (removed) currentWidth -= removed.width;
    }
    if (currentLine.length > 0) {
      lines.push(currentLine);
    }
    currentLine = [piece];
    currentWidth = piece.width;
  }

  while (currentLine.length > 0 && currentLine[currentLine.length - 1].isSpace) {
    currentLine.pop();
  }
  if (currentLine.length > 0) {
    lines.push(currentLine);
  }

  return lines;
}

function drawRichLineTokens(
  doc: jsPDF,
  tokens: readonly RichWordPiece[],
  startX: number,
  y: number,
  fontSize: number,
  extraSpacePerGap = 0,
): void {
  let cursorX = startX;
  for (let i = 0; i < tokens.length; i++) {
    const piece = tokens[i];
    if (piece.isSpace) {
      const spaceAdvance = piece.width + extraSpacePerGap;
      if (piece.underline) {
        doc.setLineWidth(0.25);
        doc.line(cursorX, y + 0.65, cursorX + spaceAdvance, y + 0.65);
      }
      cursorX += spaceAdvance;
      continue;
    }

    doc.setFont(PDF_FONT_FAMILY, piece.style);
    doc.setFontSize(fontSize);
    doc.text(piece.text, cursorX, y);
    if (piece.underline) {
      doc.setLineWidth(0.25);
      doc.line(cursorX, y + 0.65, cursorX + piece.width, y + 0.65);
    }
    cursorX += piece.width;
  }
}

export function drawRichParagraph(
  doc: jsPDF,
  params: {
    text: string;
    x: number;
    y: number;
    maxWidthMm: number;
    fontSize?: number;
    lineHeightMm?: number;
    align?: 'left' | 'justify';
    prefix?: string;
    prefixStyle?: PdfFontStyle;
    hangingIndentMm?: number;
    firstLineIndentMm?: number;
    color?: [number, number, number];
    bottomLimitMm?: number;
    onNewPage?: () => number;
    spaceAfterMm?: number;
    justifyMaxSlackRatio?: number;
  },
): number {
  const fontSize = params.fontSize ?? 10;
  const lineHeightMm = params.lineHeightMm ?? 4.6;
  const hangingIndent = params.prefix ? (params.hangingIndentMm ?? 7) : 0;
  const firstLineIndent = !params.prefix ? (params.firstLineIndentMm ?? 0) : 0;
  const textX = params.x + hangingIndent;
  const textMaxWidth = params.maxWidthMm - hangingIndent;
  const firstLineMaxWidth = Math.max(20, textMaxWidth - firstLineIndent);
  const bottomLimit = params.bottomLimitMm ?? A4_LAYOUT.heightMm - 24;
  const maxSlackRatio = params.justifyMaxSlackRatio ?? 0.42;

  doc.setTextColor(...(params.color ?? PDF_COLORS.inkBlack));
  const lines = measureRichLines(
    doc,
    params.text,
    fontSize,
    textMaxWidth,
    firstLineMaxWidth,
  );
  if (lines.length === 0) return params.y;

  let y = ensurePdfPageSpace(doc, params.y, lineHeightMm, {
    bottomLimitMm: bottomLimit,
    onNewPage: params.onNewPage,
  });

  if (params.prefix) {
    doc.setFont(PDF_FONT_FAMILY, params.prefixStyle ?? 'normal');
    doc.setFontSize(fontSize);
    doc.text(toPdfSafeText(params.prefix), params.x, y);
  }

  lines.forEach((lineTokens, lineIdx) => {
    if (lineIdx > 0 && y + lineHeightMm > bottomLimit) {
      doc.addPage();
      y = params.onNewPage ? params.onNewPage() : A4_LAYOUT.marginTopMm;
    }

    const activeIndent = lineIdx === 0 ? firstLineIndent : 0;
    const lineStartX = textX + activeIndent;
    const activeAvailableWidth = textMaxWidth - activeIndent;
    const isLastLine = lineIdx === lines.length - 1;
    let extraPerGap = 0;
    if (params.align === 'justify' && !isLastLine) {
      const spaceCount = lineTokens.filter((t) => t.isSpace).length;
      const lineNaturalWidth = lineTokens.reduce((sum, t) => sum + t.width, 0);
      if (
        spaceCount > 0 &&
        activeAvailableWidth - lineNaturalWidth < activeAvailableWidth * maxSlackRatio
      ) {
        extraPerGap = Math.max(
          0,
          (activeAvailableWidth - lineNaturalWidth) / spaceCount,
        );
      }
    }

    doc.setTextColor(...(params.color ?? PDF_COLORS.inkBlack));
    drawRichLineTokens(doc, lineTokens, lineStartX, y, fontSize, extraPerGap);
    y += lineHeightMm;
  });

  return y + (params.spaceAfterMm ?? 0);
}

export function drawRichCenteredLine(
  doc: jsPDF,
  params: {
    text: string;
    centerX?: number;
    y: number;
    fontSize?: number;
    color?: [number, number, number];
  },
): void {
  const fontSize = params.fontSize ?? 10;
  const centerX = params.centerX ?? A4_LAYOUT.widthMm / 2;
  const tokens = measureRichLines(doc, params.text, fontSize, 190).flat();
  const totalWidth = tokens.reduce((sum, item) => sum + item.width, 0);
  const startX = centerX - totalWidth / 2;
  doc.setTextColor(...(params.color ?? PDF_COLORS.inkBlack));
  doc.setDrawColor(...(params.color ?? PDF_COLORS.inkBlack));
  drawRichLineTokens(doc, tokens, startX, params.y, fontSize, 0);
}

export function drawRichCenteredBlock(
  doc: jsPDF,
  params: {
    text: string;
    centerX: number;
    y: number;
    maxWidthMm: number;
    fontSize?: number;
    lineHeightMm?: number;
    color?: [number, number, number];
  },
): number {
  const fontSize = params.fontSize ?? 10;
  const lineHeightMm = params.lineHeightMm ?? 4.3;
  const lines = measureRichLines(doc, params.text, fontSize, Math.max(12, params.maxWidthMm));
  if (lines.length === 0) return params.y;

  doc.setTextColor(...(params.color ?? PDF_COLORS.inkBlack));
  doc.setDrawColor(...(params.color ?? PDF_COLORS.inkBlack));
  lines.forEach((lineTokens, idx) => {
    const lineWidth = lineTokens.reduce((sum, item) => sum + item.width, 0);
    const startX = params.centerX - lineWidth / 2;
    drawRichLineTokens(doc, lineTokens, startX, params.y + idx * lineHeightMm, fontSize, 0);
  });
  return params.y + lines.length * lineHeightMm;
}

export function drawRichLeftLine(
  doc: jsPDF,
  params: {
    text: string;
    x: number;
    y: number;
    fontSize?: number;
    color?: [number, number, number];
  },
): void {
  const fontSize = params.fontSize ?? 10;
  const tokens = measureRichLines(doc, params.text, fontSize, 190).flat();
  doc.setTextColor(...(params.color ?? PDF_COLORS.inkBlack));
  doc.setDrawColor(...(params.color ?? PDF_COLORS.inkBlack));
  drawRichLineTokens(doc, tokens, params.x, params.y, fontSize, 0);
}

export function drawRichRightLine(
  doc: jsPDF,
  params: {
    text: string;
    rightX: number;
    y: number;
    fontSize?: number;
    color?: [number, number, number];
  },
): void {
  const fontSize = params.fontSize ?? 10;
  const tokens = measureRichLines(doc, params.text, fontSize, 190).flat();
  const totalWidth = tokens.reduce((sum, item) => sum + item.width, 0);
  doc.setTextColor(...(params.color ?? PDF_COLORS.inkBlack));
  doc.setDrawColor(...(params.color ?? PDF_COLORS.inkBlack));
  drawRichLineTokens(doc, tokens, params.rightX - totalWidth, params.y, fontSize, 0);
}

export function drawPmpiKopSurat(doc: jsPDF, topY = 9): number {
  const logoX = 20;
  const logoW = 160;
  const logoH = logoW / (900 / 135); // 24mm
  doc.addImage(PMPI_KOP_LOGO_DATA_URL, 'PNG', logoX, topY, logoW, logoH);

  // Address lines sit centered right underneath "Putra Mandiri Perkasa indonesia"
  const addressCenterX = 112;
  let addrY = topY + logoH - 2.5;
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text(
    'Komplek Rukan Puri Mutiara, Jl. Griya Utama Blok A19, Sunter Agung',
    addressCenterX,
    addrY,
    { align: 'center' },
  );
  addrY += 4;
  doc.text('Tanjung Priok, Jakarta Utara, DKI Jakarta', addressCenterX, addrY, {
    align: 'center',
  });
  addrY += 4;
  doc.text(
    'Telp: (021) 65310892 / 65310893 / 65310894, Fax: (021) 65310895',
    addressCenterX,
    addrY,
    { align: 'center' },
  );

  const ruleY = addrY + 3.2;
  doc.setDrawColor(...PDF_COLORS.inkBlack);
  doc.setLineWidth(0.55);
  doc.line(20, ruleY, 190, ruleY);

  return ruleY + 8;
}

export function drawPmpiPkwtTopLogo(doc: jsPDF): number {
  const logoX = 20;
  const logoY = 8;
  const logoW = 58;
  const logoH = logoW / (640 / 136); // ~12.32mm
  doc.addImage(PMPI_PKWT_LOGO_DATA_URL, 'PNG', logoX, logoY, logoW, logoH);
  return 26;
}

export function stampPkwtLogosAndFooters(doc: jsPDF): number {
  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page++) {
    doc.setPage(page);
    drawPmpiPkwtTopLogo(doc);

    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text('Paraf Pihak Pertama  .........................', 22, 276);
    doc.text('Paraf Pihak Kedua     .........................', 22, 281);

    drawRichRightLine(doc, {
      text: `Halaman **${page}** dari **${totalPages}**`,
      rightX: 188,
      y: 281,
      fontSize: 9.5,
      color: PDF_COLORS.inkBlack,
    });
  }
  return totalPages;
}

export function stampSimplePageXofYFooter(doc: jsPDF, rightX = 188, y = 282): number {
  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page++) {
    doc.setPage(page);
    drawRichRightLine(doc, {
      text: `Halaman **${page}** dari **${totalPages}**`,
      rightX,
      y,
      fontSize: 9.5,
      color: PDF_COLORS.inkBlack,
    });
  }
  return totalPages;
}

export function stampNdaParafAndPageFooters(doc: jsPDF): number {
  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page++) {
    doc.setPage(page);
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text('................', 145, 272, { align: 'center' });
    doc.text('................', 176, 272, { align: 'center' });

    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.setFontSize(7.6);
    doc.text('PIHAK PERTAMA', 145, 276, { align: 'center' });
    doc.text('PIHAK KEDUA', 176, 276, { align: 'center' });

    drawRichRightLine(doc, {
      text: `Halaman **${page}** dari **${totalPages}**`,
      rightX: 188,
      y: 284,
      fontSize: 9,
      color: PDF_COLORS.inkBlack,
    });
  }
  return totalPages;
}

export function drawPdfA4Header(
  doc: jsPDF,
  params: {
    companyName: string;
    title: string;
    subtitle?: string;
    rightLines: readonly string[];
  },
): number {
  const { marginLeftMm, marginRightMm, marginTopMm, widthMm, contentWidthMm } =
    A4_LAYOUT;
  const rightX = widthMm - marginRightMm;
  const hasRight = params.rightLines.length > 0;
  const titleMaxWidth = hasRight ? 112 : contentWidthMm;
  let leftY = marginTopMm + 4;

  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...PDF_COLORS.inkSecondary);
  doc.text(toPdfSafeText(params.companyName), marginLeftMm, leftY);
  leftY += 6;

  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...PDF_COLORS.ink);
  const titleLines = doc.splitTextToSize(toPdfSafeText(params.title), titleMaxWidth);
  doc.text(titleLines, marginLeftMm, leftY);
  leftY += titleLines.length * 5.4;

  if (params.subtitle) {
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...PDF_COLORS.inkMuted);
    const subLines = doc.splitTextToSize(toPdfSafeText(params.subtitle), titleMaxWidth);
    doc.text(subLines, marginLeftMm, leftY);
    leftY += subLines.length * 4;
  }

  let rightY = marginTopMm + 9;
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...PDF_COLORS.inkSecondary);
  for (const line of params.rightLines) {
    doc.text(toPdfSafeText(line), rightX, rightY, { align: 'right' });
    rightY += 4.5;
  }

  const ruleY = Math.max(leftY, rightY) + 2;
  doc.setDrawColor(...PDF_COLORS.borderStrong);
  doc.setLineWidth(0.5);
  doc.line(marginLeftMm, ruleY, marginLeftMm + contentWidthMm, ruleY);

  return ruleY + 6;
}

export function drawPdfSectionTitle(
  doc: jsPDF,
  currentY: number,
  title: string,
  rightNote?: string,
): number {
  const { marginLeftMm, marginRightMm, widthMm, contentWidthMm } = A4_LAYOUT;
  const y = ensurePdfPageSpace(doc, currentY, 14);

  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...PDF_COLORS.ink);
  doc.text(toPdfSafeText(title), marginLeftMm, y);

  if (rightNote) {
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...PDF_COLORS.inkSecondary);
    doc.text(toPdfSafeText(rightNote), widthMm - marginRightMm, y, { align: 'right' });
  }

  const lineY = y + 2;
  doc.setDrawColor(...PDF_COLORS.border);
  doc.setLineWidth(0.3);
  doc.line(marginLeftMm, lineY, marginLeftMm + contentWidthMm, lineY);

  return lineY + 3.5;
}

export function drawPdfMetadataGrid(
  doc: jsPDF,
  currentY: number,
  items: readonly PdfMetadataItem[],
  columns: 2 | 3 | 4 = 3,
): number {
  if (items.length === 0) return currentY;

  const { marginLeftMm, contentWidthMm } = A4_LAYOUT;
  const colGap = 4;
  const colWidth = (contentWidthMm - colGap * (columns - 1)) / columns;
  const rows: PdfMetadataItem[][] = [];

  for (let i = 0; i < items.length; i += columns) {
    rows.push(items.slice(i, i + columns));
  }

  let y = currentY;
  for (const row of rows) {
    const measuredCells = row.map((item) => {
      doc.setFont(PDF_FONT_FAMILY, 'bold');
      doc.setFontSize(8.5);
      const valueLines = doc.splitTextToSize(toPdfSafeText(item.value), colWidth - 4);
      const cellHeight = 4.2 + valueLines.length * 3.8 + 2.5;
      return { item, valueLines, cellHeight };
    });

    const rowHeight = Math.max(...measuredCells.map((c) => c.cellHeight), 11);
    y = ensurePdfPageSpace(doc, y, rowHeight + 2);

    measuredCells.forEach((cell, idx) => {
      const x = marginLeftMm + idx * (colWidth + colGap);
      doc.setFillColor(...PDF_COLORS.surfaceSubtle);
      doc.setDrawColor(...PDF_COLORS.border);
      doc.setLineWidth(0.2);
      doc.rect(x, y, colWidth, rowHeight, 'FD');

      doc.setFont(PDF_FONT_FAMILY, 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(...PDF_COLORS.inkMuted);
      doc.text(toPdfSafeText(cell.item.label), x + 2.2, y + 3.8);

      doc.setFont(PDF_FONT_FAMILY, 'bold');
      doc.setFontSize(8.3);
      doc.setTextColor(...PDF_COLORS.ink);
      doc.text(cell.valueLines, x + 2.2, y + 7.8);
    });

    y += rowHeight + 2.5;
  }

  return y + 2;
}

export function drawPdfCalloutNotice(
  doc: jsPDF,
  currentY: number,
  text: string,
): number {
  const { marginLeftMm, contentWidthMm } = A4_LAYOUT;
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.2);
  const lines = doc.splitTextToSize(toPdfSafeText(text), contentWidthMm - 6);
  const boxHeight = lines.length * 3.9 + 5;
  const y = ensurePdfPageSpace(doc, currentY, boxHeight + 4);

  doc.setFillColor(...PDF_COLORS.surfaceSubtle);
  doc.setDrawColor(...PDF_COLORS.border);
  doc.setLineWidth(0.25);
  doc.rect(marginLeftMm, y, contentWidthMm, boxHeight, 'FD');

  doc.setTextColor(...PDF_COLORS.inkSecondary);
  doc.text(lines, marginLeftMm + 3, y + 4.4);

  return y + boxHeight + 5;
}

export function drawPdfParagraphs(
  doc: jsPDF,
  currentY: number,
  paragraphs: readonly string[],
): number {
  const { marginLeftMm, contentWidthMm } = A4_LAYOUT;
  let y = currentY;

  for (const paragraph of paragraphs) {
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...PDF_COLORS.ink);
    const lines = doc.splitTextToSize(toPdfSafeText(paragraph), contentWidthMm);
    const blockHeight = lines.length * 4.2 + 2;
    y = ensurePdfPageSpace(doc, y, Math.min(blockHeight, 24));

    const maxContentY = A4_LAYOUT.heightMm - A4_LAYOUT.marginBottomMm - 8;
    for (const line of lines) {
      if (y + 4.2 > maxContentY) {
        doc.addPage();
        y = A4_LAYOUT.marginTopMm;
      }
      doc.text(line, marginLeftMm, y);
      y += 4.2;
    }
    y += 1.8;
  }

  return y;
}

export function drawPdfListItems(
  doc: jsPDF,
  currentY: number,
  items: readonly string[],
  ordered: boolean,
): number {
  const { marginLeftMm, contentWidthMm } = A4_LAYOUT;
  const maxContentY = A4_LAYOUT.heightMm - A4_LAYOUT.marginBottomMm - 8;
  const textIndent = 6.5;
  let y = currentY;

  items.forEach((item, index) => {
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(8.8);
    const marker = ordered ? `${index + 1}.` : '-';
    const lines = doc.splitTextToSize(toPdfSafeText(item), contentWidthMm - textIndent);
    const itemHeight = lines.length * 4.1 + 1.5;

    if (y + Math.min(itemHeight, 12) > maxContentY) {
      doc.addPage();
      y = A4_LAYOUT.marginTopMm;
    }

    doc.setTextColor(...PDF_COLORS.inkMuted);
    doc.text(marker, marginLeftMm + 1, y);
    doc.setTextColor(...PDF_COLORS.ink);

    for (const line of lines) {
      if (y + 4.1 > maxContentY) {
        doc.addPage();
        y = A4_LAYOUT.marginTopMm;
      }
      doc.text(line, marginLeftMm + textIndent, y);
      y += 4.1;
    }
    y += 1.4;
  });

  return y + 1;
}

export function drawPdfDeclarationAndSignatures(
  doc: jsPDF,
  currentY: number,
  declarationText: string,
  slots: readonly PdfSignatureSlot[],
): number {
  const { marginLeftMm, contentWidthMm } = A4_LAYOUT;
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.5);
  const declarationLines = doc.splitTextToSize(
    toPdfSafeText(declarationText),
    contentWidthMm,
  );
  const declarationHeight = declarationLines.length * 4 + 4;
  const boxHeight = 31;
  const totalHeight = declarationHeight + boxHeight + 4;

  let y = ensurePdfPageSpace(doc, currentY, totalHeight);

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...PDF_COLORS.inkSecondary);
  doc.text(declarationLines, marginLeftMm, y);
  y += declarationHeight;

  const colCount = Math.max(1, slots.length);
  const isTwoBorderless = colCount === 2;
  const gapMm = isTwoBorderless ? 0 : 4;
  const boxWidth = (contentWidthMm - gapMm * (colCount - 1)) / colCount;

  slots.forEach((slot, index) => {
    const boxX = marginLeftMm + index * (boxWidth + gapMm);
    if (!isTwoBorderless) {
      doc.setDrawColor(...PDF_COLORS.border);
      doc.setLineWidth(0.25);
      doc.rect(boxX, y, boxWidth, boxHeight, 'S');
    }

    const centerX = boxX + boxWidth / 2;
    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...PDF_COLORS.ink);
    const labelLines = doc.splitTextToSize(toPdfSafeText(slot.roleLabel), boxWidth - 5);
    doc.text(labelLines, centerX, y + 5, { align: 'center' });

    const signLineY = y + boxHeight - 9.5;
    if (!isTwoBorderless) {
      doc.setDrawColor(...PDF_COLORS.inkMuted);
      doc.setLineWidth(0.25);
      doc.line(boxX + 4, signLineY, boxX + boxWidth - 4, signLineY);
    }

    doc.setFont(PDF_FONT_FAMILY, slot.signerName ? 'bold' : 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...(slot.signerName ? PDF_COLORS.ink : PDF_COLORS.inkMuted));
    const nameText = toPdfSafeText(slot.signerName ?? '( Nama & Tanda Tangan )');
    const nameLines = doc.splitTextToSize(nameText, boxWidth - 6);
    doc.text(nameLines[0] ?? nameText, centerX, signLineY + 3.8, { align: 'center' });

    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...PDF_COLORS.inkMuted);
    doc.text(
      toPdfSafeText(slot.signerCaption ?? 'Tanggal: _______________'),
      centerX,
      signLineY + 7.5,
      { align: 'center' },
    );
  });

  return y + boxHeight + 4;
}

export function stampPdfA4Footers(
  doc: jsPDF,
  leftFooter: string,
  rightReference?: string,
  layout: {
    marginLeftMm: number;
    marginRightMm: number;
    widthMm: number;
    contentWidthMm: number;
    footerYMm: number;
  } = A4_LAYOUT,
): number {
  const totalPages = doc.getNumberOfPages();
  const { marginLeftMm, marginRightMm, widthMm, contentWidthMm, footerYMm } =
    layout;

  for (let page = 1; page <= totalPages; page++) {
    doc.setPage(page);
    doc.setDrawColor(...PDF_COLORS.border);
    doc.setLineWidth(0.25);
    doc.line(marginLeftMm, footerYMm - 3.5, marginLeftMm + contentWidthMm, footerYMm - 3.5);

    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...PDF_COLORS.inkMuted);
    doc.text(toPdfSafeText(leftFooter), marginLeftMm, footerYMm);

    const pageText = rightReference
      ? `${rightReference} · Halaman ${page} dari ${totalPages}`
      : `Halaman ${page} dari ${totalPages}`;
    doc.text(toPdfSafeText(pageText), widthMm - marginRightMm, footerYMm, {
      align: 'right',
    });
  }

  return totalPages;
}
