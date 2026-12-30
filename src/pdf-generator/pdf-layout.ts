import { jsPDF } from 'jspdf';
import { PMPI_KOP_LOGO_DATA_URL, PMPI_PKWT_LOGO_DATA_URL } from './fonts/pmpi-logo-data';
import { PDF_FONT_FAMILY, registerCambriaFonts } from './fonts/register-cambria';
import {
  PMPI_LETTERHEAD_IDENTITY,
  resolveEffectiveLetterheadVariant,
  type ConcreteLetterheadVariant,
} from '../features/settings/letterhead-templates';
import {
  PDF_HEADER_CONTENT_GAP_MM,
  PDF_HEADER_TITLE_GAP_MM,
  drawConfiguredFooterRule,
  drawConfiguredHeaderRule,
  getActivePdfChromeOptions,
} from './pdf-chrome-options';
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

/** Margin atas & bawah standar dokumen resmi (3 cm = 30 mm). */
export const OFFICIAL_DOC_MARGIN_TOP_MM = 30;
export const OFFICIAL_DOC_MARGIN_BOTTOM_MM = 30;
export const OFFICIAL_DOC_BOTTOM_LIMIT_MM =
  A4_LAYOUT.heightMm - OFFICIAL_DOC_MARGIN_BOTTOM_MM; // 267 mm

/** Dimensi resmi meterai tempel Rp10.000 (21 mm x 28,95 mm). */
export const OFFICIAL_METERAI_WIDTH_MM = 21;
export const OFFICIAL_METERAI_HEIGHT_MM = 28.95;

/** Tinggi ruang kosong bersih untuk TTD/meterai (~2,4 cm / ~5–6 enter di kertas font 12pt, mengikuti referensi TTD PB Pengakhiran). */
export const SIGNATURE_CLEAR_GAP_MM = 24;

/**
 * Jarak standar dari baseline baris header TTD terakhir ke baseline nama penanda tangan.
 * Mengacu pada ukuran TTD PB Pengakhiran (+1 enter di font 12pt agar meterai & TTD tidak terpotong).
 */
export const SIGNATURE_LINE_GAP_MM = 30.5;

/**
 * Jarak standar dari baseline baris header TTD terakhir ke garis tanda tangan horizontal.
 * Mengacu pada ukuran TTD PB Pengakhiran (tanpa ascender nama).
 */
export const SIGNATURE_RULE_GAP_MM = 27;

/** Tinggi maksimum visual TTD/QR otomatis agar proporsional di dalam slot meterai. */
export const SIGNATURE_VISUAL_MAX_HEIGHT_MM = 19;

/** Jumlah maksimum penanda tangan per baris pada blok TTD tanpa border. */
export const MAX_SIGNATURES_PER_ROW = 3;

/**
 * Memecah daftar penanda tangan menjadi beberapa baris (maksimum 3 kolom per baris)
 * agar jarak lebar antar kolom selalu seimbang.
 */
export function chunkSignatureRows<T>(
  items: readonly T[],
  maxPerRow = MAX_SIGNATURES_PER_ROW,
): T[][] {
  const safeMax = Math.max(1, Math.floor(maxPerRow));
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += safeMax) {
    rows.push(items.slice(i, i + safeMax));
  }
  return rows;
}

/**
 * Menghitung geometri kolom TTD tanpa border dengan lebar kolom sama rata.
 * Saat rata kiri, anchor kolom tepat di `colStartX` (sejajar margin kiri & teks kota).
 * Saat rata kanan, anchor kolom tepat di `colEndX` (sejajar margin kanan & teks kota).
 * Saat rata tengah, anchor kolom tepat di tengah kolom (`colStartX + colW / 2`).
 */
export function resolveBorderlessSignatureColumnGeometry(params: {
  leftX: number;
  rightX: number;
  colCount: number;
  colIndex: number;
  alignment: 'left' | 'center' | 'right';
  wrapInsetMm?: number;
}): {
  colStartX: number;
  colEndX: number;
  colW: number;
  anchorX: number;
  maxTextWidthMm: number;
} {
  const count = Math.max(1, params.colCount);
  const contentW = Math.max(0, params.rightX - params.leftX);
  const colW = contentW / count;
  const colStartX = params.leftX + params.colIndex * colW;
  const colEndX = colStartX + colW;
  const anchorX =
    params.alignment === 'left'
      ? colStartX
      : params.alignment === 'right'
        ? colEndX
        : colStartX + colW / 2;
  const inset = count === 1 ? 0 : Math.max(0, params.wrapInsetMm ?? 3);
  const maxTextWidthMm = Math.max(20, colW - inset);
  return { colStartX, colEndX, colW, anchorX, maxTextWidthMm };
}

/**
 * Menghitung ukuran gambar TTD/QR proporsional yang otomatis membesar mengisi ruang kosong
 * setinggi meterai sambil tetap dibatasi lebar kolom.
 */
export function fitSignatureVisualToMeteraiSlot(params: {
  naturalWidth: number;
  naturalHeight: number;
  maxWidthMm: number;
  maxHeightMm?: number;
}): { widthMm: number; heightMm: number } {
  const targetMaxH = Math.max(8, params.maxHeightMm ?? SIGNATURE_VISUAL_MAX_HEIGHT_MM);
  const targetMaxW = Math.max(8, params.maxWidthMm);
  const natW =
    Number.isFinite(params.naturalWidth) && params.naturalWidth > 0
      ? params.naturalWidth
      : targetMaxH;
  const natH =
    Number.isFinite(params.naturalHeight) && params.naturalHeight > 0
      ? params.naturalHeight
      : targetMaxH;
  const aspect = natW / natH;
  let heightMm = targetMaxH;
  let widthMm = heightMm * aspect;
  if (widthMm > targetMaxW) {
    widthMm = targetMaxW;
    heightMm = widthMm / aspect;
  }
  return { widthMm, heightMm };
}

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
  const maxContentY = options?.bottomLimitMm ?? OFFICIAL_DOC_BOTTOM_LIMIT_MM;
  if (currentY + neededHeightMm > maxContentY) {
    doc.addPage();
    return options?.onNewPage ? options.onNewPage() : OFFICIAL_DOC_MARGIN_TOP_MM;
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
  if (extraSpacePerGap <= 0.0001) {
    let i = 0;
    while (i < tokens.length) {
      const first = tokens[i];
      let runText = first.text;
      let runWidth = first.width;
      let j = i + 1;
      while (
        j < tokens.length &&
        tokens[j].style === first.style &&
        tokens[j].underline === first.underline
      ) {
        runText += tokens[j].text;
        runWidth += tokens[j].width;
        j += 1;
      }

      doc.setFont(PDF_FONT_FAMILY, first.style);
      doc.setFontSize(fontSize);
      if (runText.trim().length > 0) {
        doc.text(runText, cursorX, y);
      }
      if (first.underline) {
        doc.setLineWidth(0.25);
        doc.line(cursorX, y + 0.65, cursorX + runWidth, y + 0.65);
      }
      cursorX += runWidth;
      i = j;
    }
    return;
  }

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
  const bottomLimit = params.bottomLimitMm ?? OFFICIAL_DOC_BOTTOM_LIMIT_MM;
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
      y = params.onNewPage ? params.onNewPage() : OFFICIAL_DOC_MARGIN_TOP_MM;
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

export function drawRichAlignedLine(
  doc: jsPDF,
  params: {
    text: string;
    anchorX: number;
    align: 'left' | 'center' | 'right';
    y: number;
    fontSize?: number;
    color?: [number, number, number];
  },
): void {
  if (params.align === 'center') {
    drawRichCenteredLine(doc, {
      text: params.text,
      centerX: params.anchorX,
      y: params.y,
      fontSize: params.fontSize,
      color: params.color,
    });
    return;
  }
  if (params.align === 'right') {
    drawRichRightLine(doc, {
      text: params.text,
      rightX: params.anchorX,
      y: params.y,
      fontSize: params.fontSize,
      color: params.color,
    });
    return;
  }
  drawRichLeftLine(doc, {
    text: params.text,
    x: params.anchorX,
    y: params.y,
    fontSize: params.fontSize,
    color: params.color,
  });
}

export function drawRichAlignedBlock(
  doc: jsPDF,
  params: {
    text: string;
    anchorX: number;
    align: 'left' | 'center' | 'right';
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
    const startX =
      params.align === 'center'
        ? params.anchorX - lineWidth / 2
        : params.align === 'right'
          ? params.anchorX - lineWidth
          : params.anchorX;
    drawRichLineTokens(doc, lineTokens, startX, params.y + idx * lineHeightMm, fontSize, 0);
  });
  return params.y + lines.length * lineHeightMm;
}

function drawPmpiLetterheadVariant(
  doc: jsPDF,
  variant: ConcreteLetterheadVariant,
  params: {
    topY: number;
    leftX: number;
    rightX: number;
    bottomRuleY: number;
    compact?: boolean;
  },
): void {
  const { topY, leftX, rightX, bottomRuleY, compact = false } = params;
  const contentWidth = rightX - leftX;
  const centerX = leftX + contentWidth / 2;

  if (variant === 'kop-surat') {
    if (compact) {
      const logoW = 92;
      const logoH = logoW / (900 / 135); // ~13.8mm
      doc.addImage(PMPI_KOP_LOGO_DATA_URL, 'PNG', centerX - logoW / 2, topY - 1, logoW, logoH);
      doc.setFont(PDF_FONT_FAMILY, 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(...PDF_COLORS.inkSecondary);
      doc.text(
        PMPI_LETTERHEAD_IDENTITY.compactAddress,
        centerX,
        topY + logoH - 0.5,
        { align: 'center' },
      );
      doc.text(
        PMPI_LETTERHEAD_IDENTITY.compactContact,
        centerX,
        topY + logoH + 2.3,
        { align: 'center' },
      );
      return;
    }

    const logoW = Math.min(160, contentWidth);
    const logoH = logoW / (900 / 135); // 24mm at 160mm width
    const addressCenterX = leftX + logoW * (92 / 160);
    const addrBaseY = topY + logoH - 2.5;
    doc.addImage(PMPI_KOP_LOGO_DATA_URL, 'PNG', leftX, topY, logoW, logoH);

    // Address lines sit centered right underneath "Putra Mandiri Perkasa indonesia"
    let addrY = addrBaseY;
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text(PMPI_LETTERHEAD_IDENTITY.addressLine1, addressCenterX, addrY, {
      align: 'center',
    });
    addrY += 4;
    doc.text(PMPI_LETTERHEAD_IDENTITY.addressLine2, addressCenterX, addrY, {
      align: 'center',
    });
    addrY += 4;
    doc.text(PMPI_LETTERHEAD_IDENTITY.contactLine, addressCenterX, addrY, {
      align: 'center',
    });
    return;
  }

  if (variant === 'logo-kiri') {
    const logoW = compact ? 58 : 74;
    const logoH = logoW / (640 / 136);
    const logoY = compact ? topY : topY + Math.max(0, (bottomRuleY - topY - logoH) / 2 - 1);
    doc.addImage(PMPI_PKWT_LOGO_DATA_URL, 'PNG', leftX, logoY, logoW, logoH);
    return;
  }

  if (variant === 'logo-tengah') {
    const logoW = compact ? 56 : 78;
    const logoH = logoW / (640 / 136);
    const logoY = compact ? topY : topY + Math.max(0, (bottomRuleY - topY - logoH) / 2 - 1);
    doc.addImage(PMPI_PKWT_LOGO_DATA_URL, 'PNG', centerX - logoW / 2, logoY, logoW, logoH);
    return;
  }

  if (variant === 'logo-kiri-alamat') {
    const logoW = compact ? 42 : 58;
    const logoH = logoW / (640 / 136);
    const logoY = compact ? topY + 0.5 : topY + Math.max(0, (bottomRuleY - topY - logoH) / 2 - 1);
    doc.addImage(PMPI_PKWT_LOGO_DATA_URL, 'PNG', leftX, logoY, logoW, logoH);

    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.setFontSize(compact ? 8.2 : 10.5);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text(
      PMPI_LETTERHEAD_IDENTITY.companyName,
      rightX,
      compact ? topY + 4.4 : logoY + 4.2,
      { align: 'right' },
    );

    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(compact ? 6.6 : 8.1);
    doc.setTextColor(...PDF_COLORS.inkSecondary);
    if (compact) {
      doc.text(PMPI_LETTERHEAD_IDENTITY.compactAddress, rightX, topY + 8.0, {
        align: 'right',
      });
      doc.text(PMPI_LETTERHEAD_IDENTITY.compactContact, rightX, topY + 11.2, {
        align: 'right',
      });
    } else {
      doc.text(PMPI_LETTERHEAD_IDENTITY.addressLine1, rightX, logoY + 8.6, {
        align: 'right',
      });
      doc.text(PMPI_LETTERHEAD_IDENTITY.addressLine2, rightX, logoY + 12.2, {
        align: 'right',
      });
      doc.text(PMPI_LETTERHEAD_IDENTITY.contactLine, rightX, logoY + 15.8, {
        align: 'right',
      });
    }
    return;
  }

  // 'minimalis-teks'
  const textStartY = compact ? topY + 4.2 : topY + 10.5;
  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(compact ? 9.5 : 13.5);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text(
    PMPI_LETTERHEAD_IDENTITY.companyName.toUpperCase(),
    leftX,
    textStartY,
  );

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(compact ? 6.8 : 8.3);
  doc.setTextColor(...PDF_COLORS.inkSecondary);
  doc.text(
    compact
      ? `${PMPI_LETTERHEAD_IDENTITY.compactAddress} · ${PMPI_LETTERHEAD_IDENTITY.compactContact}`
      : `${PMPI_LETTERHEAD_IDENTITY.addressLine1}, ${PMPI_LETTERHEAD_IDENTITY.addressLine2}`,
    leftX,
    textStartY + (compact ? 3.8 : 5.2),
  );
  if (!compact) {
    doc.text(PMPI_LETTERHEAD_IDENTITY.contactLine, leftX, textStartY + 9.2);
  }
}

export function drawPmpiKopSurat(
  doc: jsPDF,
  topY = 9,
  options?: { leftX?: number; rightX?: number },
): number {
  const chrome = getActivePdfChromeOptions();
  const leftX = options?.leftX ?? 25;
  const rightX = options?.rightX ?? 185;
  const logoW = Math.min(160, rightX - leftX);
  const logoH = logoW / (900 / 135); // 24mm
  const addrBaseY = topY + logoH - 2.5;
  const ruleY = addrBaseY + 8 + 3.2;

  if (chrome.showHeaderKop) {
    const effectiveVariant = resolveEffectiveLetterheadVariant(
      chrome.headerKopTemplate,
      'kop-surat',
    );
    drawPmpiLetterheadVariant(doc, effectiveVariant, {
      topY,
      leftX,
      rightX,
      bottomRuleY: ruleY,
    });
  }

  drawConfiguredHeaderRule(doc, leftX, ruleY, rightX, {
    primaryColor: PDF_COLORS.inkBlack,
    primaryWidth: 0.55,
    secondaryWidth: 0.22,
    gapMm: 0.9,
  });

  return ruleY + PDF_HEADER_TITLE_GAP_MM;
}

export function drawPmpiPkwtTopLogo(
  doc: jsPDF,
  leftX = 25,
  rightX = 185,
): number {
  const chrome = getActivePdfChromeOptions();
  if (chrome.showHeaderKop) {
    const effectiveVariant = resolveEffectiveLetterheadVariant(
      chrome.headerKopTemplate,
      'logo-kiri',
    );
    drawPmpiLetterheadVariant(doc, effectiveVariant, {
      topY: 8,
      leftX,
      rightX,
      bottomRuleY: 22.5,
      compact: true,
    });
  }
  return 26;
}

export function stampPkwtLogosAndFooters(
  doc: jsPDF,
  leftX = 25,
  rightX = 185,
): number {
  const chrome = getActivePdfChromeOptions();
  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page++) {
    doc.setPage(page);
    drawPmpiPkwtTopLogo(doc, leftX, rightX);
    drawConfiguredFooterRule(doc, leftX, 271.5, rightX, PDF_COLORS.border, 0.25);

    if (chrome.showFooter) {
      doc.setFont(PDF_FONT_FAMILY, 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(...PDF_COLORS.inkBlack);
      doc.text('Paraf Pihak Pertama  .........................', leftX, 276);
      doc.text('Paraf Pihak Kedua     .........................', leftX, 281);

      drawRichRightLine(doc, {
        text: `Halaman **${page}** dari **${totalPages}**`,
        rightX,
        y: 281,
        fontSize: 9.5,
        color: PDF_COLORS.inkBlack,
      });
    }
  }
  return totalPages;
}

export function stampSimplePageXofYFooter(
  doc: jsPDF,
  rightX = 185,
  y = 282,
  leftX = 25,
): number {
  const chrome = getActivePdfChromeOptions();
  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page++) {
    doc.setPage(page);
    drawConfiguredFooterRule(doc, leftX, y - 3.5, rightX, PDF_COLORS.border, 0.25);
    if (chrome.showFooter) {
      drawRichRightLine(doc, {
        text: `Halaman **${page}** dari **${totalPages}**`,
        rightX,
        y,
        fontSize: 9.5,
        color: PDF_COLORS.inkBlack,
      });
    }
  }
  return totalPages;
}

export function stampNdaParafAndPageFooters(
  doc: jsPDF,
  leftX = 25,
  rightX = 185,
): number {
  const chrome = getActivePdfChromeOptions();
  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page++) {
    doc.setPage(page);
    drawConfiguredFooterRule(doc, leftX, 267.5, rightX, PDF_COLORS.border, 0.25);

    if (chrome.showFooter) {
      doc.setFont(PDF_FONT_FAMILY, 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(...PDF_COLORS.inkBlack);
      doc.text('................', rightX - 43, 272, { align: 'center' });
      doc.text('................', rightX - 12, 272, { align: 'center' });

      doc.setFont(PDF_FONT_FAMILY, 'bold');
      doc.setFontSize(7.6);
      doc.text('PIHAK PERTAMA', rightX - 43, 276, { align: 'center' });
      doc.text('PIHAK KEDUA', rightX - 12, 276, { align: 'center' });

      drawRichRightLine(doc, {
        text: `Halaman **${page}** dari **${totalPages}**`,
        rightX,
        y: 284,
        fontSize: 9,
        color: PDF_COLORS.inkBlack,
      });
    }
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
  const chrome = getActivePdfChromeOptions();
  const { marginLeftMm, marginRightMm, marginTopMm, widthMm, contentWidthMm } =
    A4_LAYOUT;
  const rightX = widthMm - marginRightMm;
  const hasRight = params.rightLines.length > 0;
  const titleMaxWidth = hasRight ? 112 : contentWidthMm;
  let leftY = marginTopMm + 4;

  if (chrome.showHeaderKop) {
    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...PDF_COLORS.inkSecondary);
    doc.text(toPdfSafeText(params.companyName), marginLeftMm, leftY);
  }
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
  drawConfiguredHeaderRule(doc, marginLeftMm, ruleY, marginLeftMm + contentWidthMm, {
    primaryColor: PDF_COLORS.borderStrong,
    primaryWidth: 0.5,
    secondaryWidth: 0.22,
    gapMm: 0.9,
  });

  return ruleY + PDF_HEADER_CONTENT_GAP_MM;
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

    const maxContentY = OFFICIAL_DOC_BOTTOM_LIMIT_MM;
    for (const line of lines) {
      if (y + 4.2 > maxContentY) {
        doc.addPage();
        y = OFFICIAL_DOC_MARGIN_TOP_MM;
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
  const maxContentY = OFFICIAL_DOC_BOTTOM_LIMIT_MM;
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
      y = OFFICIAL_DOC_MARGIN_TOP_MM;
    }

    doc.setTextColor(...PDF_COLORS.inkMuted);
    doc.text(marker, marginLeftMm + 1, y);
    doc.setTextColor(...PDF_COLORS.ink);

    for (const line of lines) {
      if (y + 4.1 > maxContentY) {
        doc.addPage();
        y = OFFICIAL_DOC_MARGIN_TOP_MM;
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
  const colCount = Math.max(1, slots.length);
  const isTwoBorderless = colCount === 2;
  const gapMm = isTwoBorderless ? 0 : 4;
  const boxWidth = (contentWidthMm - gapMm * (colCount - 1)) / colCount;

  const measuredLabels = slots.map((slot) => {
    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.setFontSize(8);
    return doc.splitTextToSize(toPdfSafeText(slot.roleLabel), boxWidth - 5) as string[];
  });
  const maxLabelLines = Math.max(1, ...measuredLabels.map((lines) => lines.length));
  const headerTopOffset = 5;
  const labelLineStep = 3.6;
  const signLineOffsetFromTop =
    headerTopOffset + (maxLabelLines - 1) * labelLineStep + SIGNATURE_RULE_GAP_MM;
  const boxHeight = signLineOffsetFromTop + 9.5;
  const totalHeight = declarationHeight + boxHeight + 4;

  let y = ensurePdfPageSpace(doc, currentY, totalHeight);

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...PDF_COLORS.inkSecondary);
  doc.text(declarationLines, marginLeftMm, y);
  y += declarationHeight;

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
    doc.text(measuredLabels[index] ?? [], centerX, y + headerTopOffset, {
      align: 'center',
    });

    const signLineY = y + signLineOffsetFromTop;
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
  const chrome = getActivePdfChromeOptions();
  const totalPages = doc.getNumberOfPages();
  const { marginLeftMm, marginRightMm, widthMm, contentWidthMm, footerYMm } =
    layout;

  for (let page = 1; page <= totalPages; page++) {
    doc.setPage(page);
    drawConfiguredFooterRule(
      doc,
      marginLeftMm,
      footerYMm - 3.5,
      marginLeftMm + contentWidthMm,
      PDF_COLORS.border,
      0.25,
    );

    if (chrome.showFooter) {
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
  }

  return totalPages;
}
