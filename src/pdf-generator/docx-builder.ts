import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeightRule,
  ImageRun,
  LineRuleType,
  Packer,
  PageNumber,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  UnderlineType,
  VerticalAlign,
  WidthType,
  type IBorderOptions,
  type ITableBordersOptions,
  type ParagraphChild,
} from 'docx';
import type { DocumentFontFamily } from '../data/schemas/document-detail-schemas';
import type { DocumentPrintSettings } from '../features/settings/document-print-settings';
import type {
  CapturedImage,
  CapturedLineSegment,
  CapturedPage,
  CapturedPdfDocument,
  CapturedRect,
  CapturedTextSpan,
} from './docx-capture';
import { PAPER_SIZE_DIMENSIONS_MM } from './page-layout-transform';

export const MM_TO_TWIPS = 1440 / 25.4;
export const MM_TO_PX_96 = 96 / 25.4;
export const PT_TO_HALF_PT = 2;
export const PT_TO_TWIPS = 20;

export function mmToTwips(mm: number): number {
  return Math.max(0, Math.round(mm * MM_TO_TWIPS));
}

export function mmToPx(mm: number): number {
  return Math.max(1, Math.round(mm * MM_TO_PX_96));
}

export function mapDocumentFontToWordFont(fontFamily: DocumentFontFamily): string {
  switch (fontFamily) {
    case 'times':
      return 'Times New Roman';
    case 'cambria':
      return 'Cambria';
    case 'plus-jakarta-sans':
      return 'Plus Jakarta Sans';
    case 'inter':
      return 'Inter';
    case 'arial':
      return 'Arial';
    case 'helvetica':
      return 'Helvetica';
    case 'sans-narrow':
      return 'Arial Narrow';
    case 'courier':
      return 'Courier New';
    default:
      return 'Times New Roman';
  }
}

export function buildDocxFilename(pdfFilename: string): string {
  const trimmed = pdfFilename.trim();
  const base = trimmed.replace(/\.(pdf|docx?)$/i, '').trim() || 'dokumen';
  return `${base}.docx`;
}

export interface DocxPageMetrics {
  orientation: 'portrait' | 'landscape';
  pageWidthMm: number;
  pageHeightMm: number;
  shortSideMm: number;
  longSideMm: number;
  marginTopMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  marginRightMm: number;
  contentWidthMm: number;
  sourceContentLeftMm: number;
  sourceContentRightMm: number;
  sourceContentWidthMm: number;
  scaleX: number;
}

function isWideRuleLine(line: CapturedLineSegment, minWidthMm: number): boolean {
  return (
    Math.abs(line.y2Mm - line.y1Mm) <= 0.4 &&
    Math.abs(line.x2Mm - line.x1Mm) >= minWidthMm
  );
}

function detectNaturalPageBounds(page: CapturedPage): {
  leftMm: number;
  rightMm: number;
  topMm: number;
  bottomMm: number;
} {
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;

  for (const t of page.texts) {
    if (!t.text.trim()) continue;
    // Ignore tiny footer page counters when measuring content top/bottom
    const isFooterCounter =
      t.yMm > page.heightMm - 22 &&
      /^(halaman|page)\s+\d+\s*(dari|of)\s+\d+/i.test(t.text.trim());
    left = Math.min(left, t.xMm);
    right = Math.max(right, t.xMm + Math.max(1, t.widthMm));
    top = Math.min(top, t.yMm - t.fontSizePt * (25.4 / 72) * 0.8);
    if (!isFooterCounter) {
      bottom = Math.max(bottom, t.yMm + 2);
    }
  }

  for (const img of page.images) {
    left = Math.min(left, img.xMm);
    right = Math.max(right, img.xMm + img.widthMm);
    top = Math.min(top, img.yMm);
    bottom = Math.max(bottom, img.yMm + img.heightMm);
  }

  for (const r of page.rects) {
    if (r.widthMm < page.widthMm * 0.98) {
      left = Math.min(left, r.xMm);
      right = Math.max(right, r.xMm + r.widthMm);
      top = Math.min(top, r.yMm);
      bottom = Math.max(bottom, r.yMm + r.heightMm);
    }
  }

  for (const l of page.lines) {
    if (Math.abs(l.x2Mm - l.x1Mm) > 2 || Math.abs(l.y2Mm - l.y1Mm) > 2) {
      left = Math.min(left, l.x1Mm, l.x2Mm);
      right = Math.max(right, l.x1Mm, l.x2Mm);
      top = Math.min(top, l.y1Mm, l.y2Mm);
      bottom = Math.max(bottom, l.y1Mm, l.y2Mm);
    }
  }

  if (!Number.isFinite(left) || !Number.isFinite(right) || right <= left) {
    return {
      leftMm: 25,
      rightMm: page.widthMm - 25,
      topMm: 20,
      bottomMm: page.heightMm - 25,
    };
  }

  return {
    leftMm: Math.max(6, Math.min(left, page.widthMm * 0.3)),
    rightMm: Math.min(page.widthMm - 6, Math.max(right, page.widthMm * 0.7)),
    topMm: Math.max(6, Math.min(top, 45)),
    bottomMm: Math.min(page.heightMm - 8, Math.max(bottom, 40)),
  };
}

export function resolveDocxPageMetrics(
  page: CapturedPage,
  settings: Pick<DocumentPrintSettings, 'paperSize' | 'marginMode' | 'marginsMm'>,
): DocxPageMetrics {
  const baseDims = PAPER_SIZE_DIMENSIONS_MM[settings.paperSize] ?? PAPER_SIZE_DIMENSIONS_MM.A4;
  const orientation: 'portrait' | 'landscape' =
    page.orientation === 'landscape' || page.widthMm > page.heightMm
      ? 'landscape'
      : 'portrait';
  const shortSideMm = Math.min(baseDims.widthMm, baseDims.heightMm);
  const longSideMm = Math.max(baseDims.widthMm, baseDims.heightMm);
  const pageWidthMm = orientation === 'landscape' ? longSideMm : shortSideMm;
  const pageHeightMm = orientation === 'landscape' ? shortSideMm : longSideMm;

  const natural = detectNaturalPageBounds(page);
  const sourceContentLeftMm = natural.leftMm;
  const sourceContentRightMm = natural.rightMm;
  const sourceContentWidthMm = Math.max(40, sourceContentRightMm - sourceContentLeftMm);

  let marginTopMm: number;
  let marginBottomMm: number;
  let marginLeftMm: number;
  let marginRightMm: number;

  if (settings.marginMode === 'custom') {
    marginTopMm = settings.marginsMm.top;
    marginBottomMm = settings.marginsMm.bottom;
    marginLeftMm = settings.marginsMm.left;
    marginRightMm = settings.marginsMm.right;
  } else {
    marginLeftMm = Math.round(Math.max(10, Math.min(42, sourceContentLeftMm)) * 10) / 10;
    marginRightMm =
      Math.round(Math.max(10, Math.min(35, page.widthMm - sourceContentRightMm)) * 10) / 10;
    marginTopMm = Math.round(Math.max(8, Math.min(30, natural.topMm)) * 10) / 10;
    marginBottomMm = Math.round(Math.max(12, Math.min(30, page.heightMm - natural.bottomMm)) * 10) / 10;
  }

  const contentWidthMm = Math.max(40, pageWidthMm - marginLeftMm - marginRightMm);
  const scaleX = Math.min(1, contentWidthMm / sourceContentWidthMm);

  return {
    orientation,
    pageWidthMm,
    pageHeightMm,
    shortSideMm,
    longSideMm,
    marginTopMm,
    marginBottomMm,
    marginLeftMm,
    marginRightMm,
    contentWidthMm,
    sourceContentLeftMm,
    sourceContentRightMm,
    sourceContentWidthMm,
    scaleX,
  };
}

interface RichRun {
  text: string;
  xMm: number;
  yMm: number;
  widthMm: number;
  fontSizePt: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  colorHex: string;
}

interface HorizontalRuleBand {
  kind: 'rule';
  x1Mm: number;
  x2Mm: number;
  yMm: number;
  bottomYMm: number;
  isDouble: boolean;
  colorHex: string;
  thicknessMm: number;
}

interface TableRegion {
  kind: 'table';
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  colEdges: number[];
  rowEdges: number[];
  rects: CapturedRect[];
  hLines: CapturedLineSegment[];
  vLines: CapturedLineSegment[];
  texts: RichRun[];
  images: CapturedImage[];
}

interface TextLine {
  kind: 'line';
  yMm: number;
  xMin: number;
  xMax: number;
  fontSizePt: number;
  runs: RichRun[];
}

interface ImageItem {
  kind: 'image';
  image: CapturedImage;
  yMm: number;
  bottomYMm: number;
}

interface DetectedFooterInfo {
  pageText?: string;
  prefixText?: string;
  yMm: number;
  hasRuleAbove: boolean;
  ruleColorHex: string;
  align: 'left' | 'center' | 'right';
}

const NO_BORDER: IBorderOptions = {
  style: BorderStyle.NONE,
  size: 0,
  color: 'FFFFFF',
};

const NO_TABLE_BORDERS: ITableBordersOptions = {
  top: NO_BORDER,
  bottom: NO_BORDER,
  left: NO_BORDER,
  right: NO_BORDER,
  insideHorizontal: NO_BORDER,
  insideVertical: NO_BORDER,
};

function makeSolidBorder(colorHex: string, lineWidthMm: number): IBorderOptions {
  // Word border size is in eighths of a point: 1 mm = 2.8346 pt = 22.68 eighths
  const size = Math.max(2, Math.min(24, Math.round(lineWidthMm * (72 / 25.4) * 8)));
  return {
    style: BorderStyle.SINGLE,
    size,
    color: normalizeHex(colorHex, '000000'),
  };
}

function normalizeHex(hex: string, fallback: string): string {
  const cleaned = hex.replace(/^#/, '').trim().toUpperCase();
  return /^[0-9A-F]{6}$/.test(cleaned) ? cleaned : fallback;
}

function isLightFill(hex: string): boolean {
  const h = normalizeHex(hex, 'FFFFFF');
  return h === 'FFFFFF' || h === 'FEFEFE';
}

function clusterValues(values: number[], tolerance: number): number[] {
  if (values.length === 0) return [];
  const sorted = [...values].sort((a, b) => a - b);
  const clusters: number[][] = [[sorted[0]]];
  for (let i = 1; i < sorted.length; i += 1) {
    const last = clusters[clusters.length - 1];
    if (sorted[i] - last[last.length - 1] <= tolerance) {
      last.push(sorted[i]);
    } else {
      clusters.push([sorted[i]]);
    }
  }
  return clusters.map((group) => group.reduce((s, v) => s + v, 0) / group.length);
}

function attachUnderlinesToTexts(
  texts: readonly CapturedTextSpan[],
  lines: readonly CapturedLineSegment[],
): { runs: RichRun[]; remainingLines: CapturedLineSegment[] } {
  const runs: RichRun[] = texts.map((t) => ({
    text: t.text,
    xMm: t.xMm,
    yMm: t.yMm,
    widthMm: t.widthMm,
    fontSizePt: t.fontSizePt,
    bold: t.bold,
    italic: t.italic,
    underline: false,
    colorHex: t.colorHex,
  }));

  const usedLineIndices = new Set<number>();

  for (let li = 0; li < lines.length; li += 1) {
    const line = lines[li];
    if (Math.abs(line.y2Mm - line.y1Mm) > 0.35) continue;
    const lx1 = Math.min(line.x1Mm, line.x2Mm);
    const lx2 = Math.max(line.x1Mm, line.x2Mm);
    const len = lx2 - lx1;
    if (len < 1.5 || line.lineWidthMm > 0.8) continue;

    // Never treat a full-width header/footer rule as an underline
    if (len >= 120) continue;

    const ly = (line.y1Mm + line.y2Mm) / 2;
    let matchedAny = false;
    for (const run of runs) {
      if (!run.text.trim()) continue;
      const dy = ly - run.yMm;
      if (dy < 0.15 || dy > 2.2) continue;
      const rx1 = run.xMm;
      const rx2 = run.xMm + Math.max(1, run.widthMm);
      const overlap = Math.min(lx2, rx2) - Math.max(lx1, rx1);
      if (overlap >= Math.min(len, run.widthMm) * 0.45 && overlap >= 1.2) {
        run.underline = true;
        matchedAny = true;
      }
    }
    if (matchedAny) {
      usedLineIndices.add(li);
    }
  }

  const remainingLines = lines.filter((_, idx) => !usedLineIndices.has(idx));
  return { runs, remainingLines };
}

function groupIntoRuleBands(
  lines: readonly CapturedLineSegment[],
  sourceContentWidthMm: number,
): { rules: HorizontalRuleBand[]; unusedLines: CapturedLineSegment[] } {
  const wideLines: Array<{ idx: number; line: CapturedLineSegment; y: number; x1: number; x2: number }> = [];
  const unusedLines: CapturedLineSegment[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const l = lines[i];
    if (isWideRuleLine(l, Math.min(100, sourceContentWidthMm * 0.65))) {
      wideLines.push({
        idx: i,
        line: l,
        y: (l.y1Mm + l.y2Mm) / 2,
        x1: Math.min(l.x1Mm, l.x2Mm),
        x2: Math.max(l.x1Mm, l.x2Mm),
      });
    } else {
      unusedLines.push(l);
    }
  }

  wideLines.sort((a, b) => a.y - b.y);
  const rules: HorizontalRuleBand[] = [];
  let i = 0;
  while (i < wideLines.length) {
    const first = wideLines[i];
    const next = wideLines[i + 1];
    if (
      next &&
      next.y - first.y <= 2.4 &&
      Math.abs(next.x1 - first.x1) <= 6 &&
      Math.abs(next.x2 - first.x2) <= 6
    ) {
      rules.push({
        kind: 'rule',
        x1Mm: Math.min(first.x1, next.x1),
        x2Mm: Math.max(first.x2, next.x2),
        yMm: first.y,
        bottomYMm: next.y,
        isDouble: true,
        colorHex: first.line.colorHex,
        thicknessMm: Math.max(first.line.lineWidthMm, next.line.lineWidthMm),
      });
      i += 2;
    } else {
      rules.push({
        kind: 'rule',
        x1Mm: first.x1,
        x2Mm: first.x2,
        yMm: first.y,
        bottomYMm: first.y,
        isDouble: false,
        colorHex: first.line.colorHex,
        thicknessMm: first.line.lineWidthMm,
      });
      i += 1;
    }
  }

  return { rules, unusedLines };
}

function detectTableRegions(
  rects: readonly CapturedRect[],
  lines: readonly CapturedLineSegment[],
): { tables: TableRegion[]; remainingRects: CapturedRect[]; remainingLines: CapturedLineSegment[] } {
  // Collect all axis-aligned segments from rects (stroked) and lines
  const hSegs: CapturedLineSegment[] = [];
  const vSegs: CapturedLineSegment[] = [];
  const structuralRects: CapturedRect[] = [];
  const remainingRects: CapturedRect[] = [];
  const remainingLines: CapturedLineSegment[] = [];

  for (const r of rects) {
    if (r.widthMm >= 12 && r.heightMm >= 2.5 && r.heightMm <= 240) {
      structuralRects.push(r);
      if (r.style === 'S' || r.style === 'FD' || r.style === 'DF') {
        hSegs.push(
          { kind: 'line', x1Mm: r.xMm, y1Mm: r.yMm, x2Mm: r.xMm + r.widthMm, y2Mm: r.yMm, colorHex: r.strokeColorHex, lineWidthMm: r.lineWidthMm },
          { kind: 'line', x1Mm: r.xMm, y1Mm: r.yMm + r.heightMm, x2Mm: r.xMm + r.widthMm, y2Mm: r.yMm + r.heightMm, colorHex: r.strokeColorHex, lineWidthMm: r.lineWidthMm },
        );
        vSegs.push(
          { kind: 'line', x1Mm: r.xMm, y1Mm: r.yMm, x2Mm: r.xMm, y2Mm: r.yMm + r.heightMm, colorHex: r.strokeColorHex, lineWidthMm: r.lineWidthMm },
          { kind: 'line', x1Mm: r.xMm + r.widthMm, y1Mm: r.yMm, x2Mm: r.xMm + r.widthMm, y2Mm: r.yMm + r.heightMm, colorHex: r.strokeColorHex, lineWidthMm: r.lineWidthMm },
        );
      }
    } else {
      remainingRects.push(r);
    }
  }

  for (const l of lines) {
    const dx = Math.abs(l.x2Mm - l.x1Mm);
    const dy = Math.abs(l.y2Mm - l.y1Mm);
    if (dy <= 0.4 && dx >= 6) {
      hSegs.push(l);
    } else if (dx <= 0.4 && dy >= 2.8) {
      vSegs.push(l);
    } else {
      remainingLines.push(l);
    }
  }

  // Group overlapping / adjacent stroked rects & vertical segments into connected Y-bands
  const boxItems: Array<{ x1: number; x2: number; y1: number; y2: number }> = [];
  for (const r of structuralRects) {
    if (r.style === 'S' || r.style === 'FD' || r.style === 'DF' || !isLightFill(r.fillColorHex)) {
      boxItems.push({ x1: r.xMm, x2: r.xMm + r.widthMm, y1: r.yMm, y2: r.yMm + r.heightMm });
    }
  }
  for (const v of vSegs) {
    boxItems.push({
      x1: Math.min(v.x1Mm, v.x2Mm),
      x2: Math.max(v.x1Mm, v.x2Mm),
      y1: Math.min(v.y1Mm, v.y2Mm),
      y2: Math.max(v.y1Mm, v.y2Mm),
    });
  }

  // Require at least 2 distinct vertical edges to form a real grid/table box
  if (boxItems.length < 2) {
    return { tables: [], remainingRects: [...rects], remainingLines: [...lines] };
  }

  boxItems.sort((a, b) => a.y1 - b.y1);
  const clusters: Array<{ x1: number; x2: number; y1: number; y2: number }> = [];
  for (const item of boxItems) {
    const hit = clusters.find(
      (c) => item.y1 <= c.y2 + 1.8 && item.y2 >= c.y1 - 1.8 && item.x1 <= c.x2 + 2.5 && item.x2 >= c.x1 - 2.5,
    );
    if (hit) {
      hit.x1 = Math.min(hit.x1, item.x1);
      hit.x2 = Math.max(hit.x2, item.x2);
      hit.y1 = Math.min(hit.y1, item.y1);
      hit.y2 = Math.max(hit.y2, item.y2);
    } else {
      clusters.push({ ...item });
    }
  }

  // Merge transitively overlapping clusters
  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 0; i < clusters.length; i += 1) {
      for (let j = i + 1; j < clusters.length; j += 1) {
        const a = clusters[i];
        const b = clusters[j];
        if (b.y1 <= a.y2 + 1.8 && b.y2 >= a.y1 - 1.8 && b.x1 <= a.x2 + 2.5 && b.x2 >= a.x1 - 2.5) {
          a.x1 = Math.min(a.x1, b.x1);
          a.x2 = Math.max(a.x2, b.x2);
          a.y1 = Math.min(a.y1, b.y1);
          a.y2 = Math.max(a.y2, b.y2);
          clusters.splice(j, 1);
          merged = true;
          break;
        }
      }
      if (merged) break;
    }
  }

  const tables: TableRegion[] = [];
  const usedRectSet = new Set<CapturedRect>();
  const usedLineSet = new Set<CapturedLineSegment>();

  for (const c of clusters) {
    const insideH = hSegs.filter((s) => {
      const sy = (s.y1Mm + s.y2Mm) / 2;
      const sx1 = Math.min(s.x1Mm, s.x2Mm);
      const sx2 = Math.max(s.x1Mm, s.x2Mm);
      return sy >= c.y1 - 1.2 && sy <= c.y2 + 1.2 && sx2 >= c.x1 - 1.2 && sx1 <= c.x2 + 1.2;
    });
    const insideV = vSegs.filter((s) => {
      const sx = (s.x1Mm + s.x2Mm) / 2;
      const sy1 = Math.min(s.y1Mm, s.y2Mm);
      const sy2 = Math.max(s.y1Mm, s.y2Mm);
      return sx >= c.x1 - 1.2 && sx <= c.x2 + 1.2 && sy2 >= c.y1 - 1.2 && sy1 <= c.y2 + 1.2;
    });
    const insideRects = structuralRects.filter(
      (r) =>
        r.xMm >= c.x1 - 1.5 &&
        r.xMm + r.widthMm <= c.x2 + 1.5 &&
        r.yMm >= c.y1 - 1.5 &&
        r.yMm + r.heightMm <= c.y2 + 1.5,
    );

    const rawXEdges: number[] = [];
    const rawYEdges: number[] = [];
    for (const v of insideV) rawXEdges.push((v.x1Mm + v.x2Mm) / 2);
    for (const h of insideH) rawYEdges.push((h.y1Mm + h.y2Mm) / 2);
    for (const r of insideRects) {
      rawXEdges.push(r.xMm, r.xMm + r.widthMm);
      rawYEdges.push(r.yMm, r.yMm + r.heightMm);
    }

    const colEdges = clusterValues(rawXEdges, 1.5);
    const rowEdges = clusterValues(rawYEdges, 1.5);

    // Require genuine table/box grid: >= 2 columns & >= 2 rows AND reasonable size
    const width = colEdges.length >= 2 ? colEdges[colEdges.length - 1] - colEdges[0] : 0;
    const height = rowEdges.length >= 2 ? rowEdges[rowEdges.length - 1] - rowEdges[0] : 0;
    if (
      colEdges.length >= 2 &&
      rowEdges.length >= 2 &&
      colEdges.length <= 42 &&
      rowEdges.length <= 120 &&
      width >= 20 &&
      height >= 4
    ) {
      // Skip giant single outer page-border frame (1 cell enclosing entire page)
      const isSinglePageFrame =
        colEdges.length === 2 && rowEdges.length === 2 && height > 180;
      if (isSinglePageFrame) continue;

      for (const r of insideRects) usedRectSet.add(r);
      for (const h of insideH) usedLineSet.add(h);
      for (const v of insideV) usedLineSet.add(v);

      tables.push({
        kind: 'table',
        xMin: colEdges[0],
        xMax: colEdges[colEdges.length - 1],
        yMin: rowEdges[0],
        yMax: rowEdges[rowEdges.length - 1],
        colEdges,
        rowEdges,
        rects: insideRects,
        hLines: insideH,
        vLines: insideV,
        texts: [],
        images: [],
      });
    }
  }

  // Anything not consumed by a table goes back cleanly
  for (const r of structuralRects) {
    if (!usedRectSet.has(r)) remainingRects.push(r);
  }
  for (const h of hSegs) {
    if (!usedLineSet.has(h) && lines.includes(h)) remainingLines.push(h);
  }
  for (const v of vSegs) {
    if (!usedLineSet.has(v) && lines.includes(v)) remainingLines.push(v);
  }

  return { tables, remainingRects, remainingLines };
}

function groupRunsIntoTextLines(runs: readonly RichRun[]): TextLine[] {
  const nonEmpty = runs.filter((r) => r.text.length > 0);
  if (nonEmpty.length === 0) return [];
  const sorted = [...nonEmpty].sort((a, b) => a.yMm - b.yMm || a.xMm - b.xMm);

  const lines: RichRun[][] = [];
  for (const run of sorted) {
    const tol = Math.max(1.15, run.fontSizePt * (25.4 / 72) * 0.42);
    const lastLine = lines[lines.length - 1];
    if (lastLine && Math.abs(run.yMm - lastLine[0].yMm) <= tol) {
      lastLine.push(run);
    } else {
      lines.push([run]);
    }
  }

  return lines.map((lineRuns) => {
    lineRuns.sort((a, b) => a.xMm - b.xMm);
    const avgY = lineRuns.reduce((s, r) => s + r.yMm, 0) / lineRuns.length;
    const xMin = Math.min(...lineRuns.map((r) => r.xMm));
    const xMax = Math.max(...lineRuns.map((r) => r.xMm + Math.max(0.5, r.widthMm)));
    const maxFontPt = Math.max(...lineRuns.map((r) => r.fontSizePt));
    return {
      kind: 'line',
      yMm: avgY,
      xMin,
      xMax,
      fontSizePt: maxFontPt,
      runs: lineRuns,
    };
  });
}

function splitLineIntoColumns(lineRuns: readonly RichRun[], gapThresholdMm = 5.5): RichRun[][] {
  if (lineRuns.length === 0) return [];
  const sorted = [...lineRuns].sort((a, b) => a.xMm - b.xMm);
  const cols: RichRun[][] = [[sorted[0]]];
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = cols[cols.length - 1][cols[cols.length - 1].length - 1];
    const curr = sorted[i];
    const gap = curr.xMm - (prev.xMm + prev.widthMm);
    if (gap >= gapThresholdMm) {
      cols.push([curr]);
    } else {
      cols[cols.length - 1].push(curr);
    }
  }
  return cols;
}

function mergeRunsToWordTextRuns(
  runs: readonly RichRun[],
  wordFont: string,
  sizeScale = 1,
): TextRun[] {
  if (runs.length === 0) return [];
  const sorted = [...runs].sort((a, b) => a.xMm - b.xMm);
  const merged: Array<{
    text: string;
    fontSizePt: number;
    bold: boolean;
    italic: boolean;
    underline: boolean;
    colorHex: string;
  }> = [];

  for (let i = 0; i < sorted.length; i += 1) {
    const run = sorted[i];
    let prefixSpace = '';
    if (i > 0) {
      const prev = sorted[i - 1];
      const gap = run.xMm - (prev.xMm + prev.widthMm);
      const approxSpace = Math.max(0.55, prev.fontSizePt * (25.4 / 72) * 0.24);
      const prevEndsSpace = /\s$/.test(prev.text);
      const currStartsSpace = /^\s/.test(run.text);
      if (!prevEndsSpace && !currStartsSpace && gap >= approxSpace * 0.45) {
        prefixSpace = ' ';
      }
    }

    const text = prefixSpace + run.text;
    if (!text) continue;
    const prevMerged = merged[merged.length - 1];
    if (
      prevMerged &&
      prevMerged.bold === run.bold &&
      prevMerged.italic === run.italic &&
      prevMerged.underline === run.underline &&
      prevMerged.colorHex === run.colorHex &&
      Math.abs(prevMerged.fontSizePt - run.fontSizePt) <= 0.3
    ) {
      prevMerged.text += text;
    } else {
      merged.push({
        text,
        fontSizePt: run.fontSizePt,
        bold: run.bold,
        italic: run.italic,
        underline: run.underline,
        colorHex: run.colorHex,
      });
    }
  }

  return merged.map((seg) => {
    const halfPts = Math.max(10, Math.round(seg.fontSizePt * sizeScale * PT_TO_HALF_PT));
    return new TextRun({
      text: seg.text,
      font: wordFont,
      size: halfPts,
      bold: seg.bold,
      italics: seg.italic,
      underline: seg.underline ? { type: UnderlineType.SINGLE } : undefined,
      color: normalizeHex(seg.colorHex, '000000'),
    });
  });
}

function getLinePlainText(runs: readonly RichRun[]): string {
  let out = '';
  const sorted = [...runs].sort((a, b) => a.xMm - b.xMm);
  for (let i = 0; i < sorted.length; i += 1) {
    const run = sorted[i];
    if (i > 0) {
      const prev = sorted[i - 1];
      const gap = run.xMm - (prev.xMm + prev.widthMm);
      const approxSpace = Math.max(0.55, prev.fontSizePt * (25.4 / 72) * 0.24);
      if (!/\s$/.test(prev.text) && !/^\s/.test(run.text) && gap >= approxSpace * 0.45) {
        out += ' ';
      }
    }
    out += run.text;
  }
  return out.trim();
}

function isListStartText(text: string): boolean {
  return /^((\d{1,2}|[a-zA-Z]|[IVXivx]{1,4})[.)]|[•\-–])\s+/.test(text.trim());
}

function detectHorizontalAlign(
  xMin: number,
  xMax: number,
  metrics: DocxPageMetrics,
  sourcePageWidthMm: number,
): 'left' | 'center' | 'right' {
  const lineCenter = (xMin + xMax) / 2;
  const pageCenter = sourcePageWidthMm / 2;
  const contentCenter = (metrics.sourceContentLeftMm + metrics.sourceContentRightMm) / 2;
  const width = xMax - xMin;
  const leftDist = Math.abs(xMin - metrics.sourceContentLeftMm);
  const rightDist = Math.abs(metrics.sourceContentRightMm - xMax);

  if (width >= metrics.sourceContentWidthMm * 0.85) {
    return 'left';
  }
  if (
    Math.min(Math.abs(lineCenter - pageCenter), Math.abs(lineCenter - contentCenter)) <= 3.5 &&
    leftDist > 4 &&
    rightDist > 4
  ) {
    return 'center';
  }
  if (rightDist <= 4.5 && leftDist > metrics.sourceContentWidthMm * 0.28) {
    return 'right';
  }
  return 'left';
}

function wordAlignFromKey(key: 'left' | 'center' | 'right' | 'justify') {
  switch (key) {
    case 'center':
      return AlignmentType.CENTER;
    case 'right':
      return AlignmentType.RIGHT;
    case 'justify':
      return AlignmentType.JUSTIFIED;
    default:
      return AlignmentType.LEFT;
  }
}

function buildWordTableFromRegion(
  region: TableRegion,
  metrics: DocxPageMetrics,
  wordFont: string,
  spacingBeforeTwips: number,
): Table {
  const { colEdges, rowEdges, rects, hLines, vLines, texts, images } = region;
  const colCount = Math.max(1, colEdges.length - 1);
  const rowCount = Math.max(1, rowEdges.length - 1);
  const totalSourceW = Math.max(1, colEdges[colEdges.length - 1] - colEdges[0]);
  const tableTargetW = Math.min(metrics.contentWidthMm, totalSourceW * metrics.scaleX);
  const widthRatio = tableTargetW / totalSourceW;
  const colWidthsTwips = Array.from({ length: colCount }, (_, ci) =>
    Math.max(180, mmToTwips((colEdges[ci + 1] - colEdges[ci]) * widthRatio)),
  );
  const totalWidthTwips = colWidthsTwips.reduce((s, w) => s + w, 0);

  const hasBorderAt = (
    kind: 'top' | 'bottom' | 'left' | 'right',
    y1: number,
    y2: number,
    x1: number,
    x2: number,
  ): IBorderOptions => {
    const tol = 1.6;
    if (kind === 'top' || kind === 'bottom') {
      const targetY = kind === 'top' ? y1 : y2;
      const seg = hLines.find(
        (l) =>
          Math.abs((l.y1Mm + l.y2Mm) / 2 - targetY) <= tol &&
          Math.min(l.x1Mm, l.x2Mm) <= x1 + tol &&
          Math.max(l.x1Mm, l.x2Mm) >= x2 - tol,
      );
      if (seg) return makeSolidBorder(seg.colorHex, seg.lineWidthMm);
      const rectHit = rects.find(
        (r) =>
          (r.style === 'S' || r.style === 'FD' || r.style === 'DF') &&
          (Math.abs(r.yMm - targetY) <= tol || Math.abs(r.yMm + r.heightMm - targetY) <= tol) &&
          r.xMm <= x1 + tol &&
          r.xMm + r.widthMm >= x2 - tol,
      );
      if (rectHit) return makeSolidBorder(rectHit.strokeColorHex, rectHit.lineWidthMm);
      return NO_BORDER;
    }

    const targetX = kind === 'left' ? x1 : x2;
    const seg = vLines.find(
      (l) =>
        Math.abs((l.x1Mm + l.x2Mm) / 2 - targetX) <= tol &&
        Math.min(l.y1Mm, l.y2Mm) <= y1 + tol &&
        Math.max(l.y1Mm, l.y2Mm) >= y2 - tol,
    );
    if (seg) return makeSolidBorder(seg.colorHex, seg.lineWidthMm);
    const rectHit = rects.find(
      (r) =>
        (r.style === 'S' || r.style === 'FD' || r.style === 'DF') &&
        (Math.abs(r.xMm - targetX) <= tol || Math.abs(r.xMm + r.widthMm - targetX) <= tol) &&
        r.yMm <= y1 + tol &&
        r.yMm + r.heightMm >= y2 - tol,
    );
    if (rectHit) return makeSolidBorder(rectHit.strokeColorHex, rectHit.lineWidthMm);
    return NO_BORDER;
  };

  const rows: TableRow[] = [];
  for (let ri = 0; ri < rowCount; ri += 1) {
    const ry1 = rowEdges[ri];
    const ry2 = rowEdges[ri + 1];
    const rowHeightMm = Math.max(3.5, ry2 - ry1);
    const cells: TableCell[] = [];

    for (let ci = 0; ci < colCount; ci += 1) {
      const cx1 = colEdges[ci];
      const cx2 = colEdges[ci + 1];
      const cellMidX = (cx1 + cx2) / 2;
      const cellMidY = (ry1 + ry2) / 2;

      const fillRect = rects.find(
        (r) =>
          (r.style === 'F' || r.style === 'FD' || r.style === 'DF') &&
          !isLightFill(r.fillColorHex) &&
          r.xMm <= cellMidX &&
          r.xMm + r.widthMm >= cellMidX &&
          r.yMm <= cellMidY &&
          r.yMm + r.heightMm >= cellMidY,
      );

      const cellTexts = texts.filter((t) => {
        const tx = t.xMm + Math.min(t.widthMm / 2, 4);
        const ty = t.yMm - t.fontSizePt * (25.4 / 72) * 0.25;
        return tx >= cx1 - 0.8 && tx <= cx2 + 0.8 && ty >= ry1 - 1.0 && ty <= ry2 + 0.8;
      });
      const cellImages = images.filter((img) => {
        const ix = img.xMm + img.widthMm / 2;
        const iy = img.yMm + img.heightMm / 2;
        return ix >= cx1 - 0.8 && ix <= cx2 + 0.8 && iy >= ry1 - 0.8 && iy <= ry2 + 0.8;
      });

      const cellLines = groupRunsIntoTextLines(cellTexts);
      const cellParagraphs: Paragraph[] = [];

      for (const img of cellImages) {
        const imgW = Math.min((cx2 - cx1) * widthRatio - 1, img.widthMm * metrics.scaleX);
        const aspect = img.heightMm / Math.max(0.1, img.widthMm);
        const imgH = imgW * aspect;
        cellParagraphs.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
            children: [
              new ImageRun({
                type: img.format === 'JPEG' ? 'jpg' : 'png',
                data: img.bytes,
                transformation: { width: mmToPx(imgW), height: mmToPx(imgH) },
              }),
            ],
          }),
        );
      }

      for (const cl of cellLines) {
        const cellW = cx2 - cx1;
        const distL = cl.xMin - cx1;
        const distR = cx2 - cl.xMax;
        let align: 'left' | 'center' | 'right' = 'left';
        if (Math.abs(distL - distR) <= 2.2 && distL > 1.5 && distR > 1.5) {
          align = 'center';
        } else if (distR <= 2.5 && distL > cellW * 0.35) {
          align = 'right';
        }
        cellParagraphs.push(
          new Paragraph({
            alignment: wordAlignFromKey(align),
            spacing: { before: 0, after: 20, line: Math.round(cl.fontSizePt * 1.15 * PT_TO_TWIPS), lineRule: LineRuleType.AUTO },
            children: mergeRunsToWordTextRuns(cl.runs, wordFont, metrics.scaleX),
          }),
        );
      }

      if (cellParagraphs.length === 0) {
        cellParagraphs.push(
          new Paragraph({
            spacing: { before: 0, after: 0 },
            children: [],
          }),
        );
      }

      cells.push(
        new TableCell({
          width: { size: colWidthsTwips[ci], type: WidthType.DXA },
          verticalAlign: rowHeightMm <= 14 ? VerticalAlign.CENTER : VerticalAlign.TOP,
          shading: fillRect
            ? { type: ShadingType.CLEAR, fill: normalizeHex(fillRect.fillColorHex, 'FFFFFF'), color: 'auto' }
            : undefined,
          borders: {
            top: hasBorderAt('top', ry1, ry2, cx1, cx2),
            bottom: hasBorderAt('bottom', ry1, ry2, cx1, cx2),
            left: hasBorderAt('left', ry1, ry2, cx1, cx2),
            right: hasBorderAt('right', ry1, ry2, cx1, cx2),
          },
          margins: {
            top: 40,
            bottom: 40,
            left: 70,
            right: 70,
          },
          children: cellParagraphs,
        }),
      );
    }

    rows.push(
      new TableRow({
        height: { value: mmToTwips(rowHeightMm), rule: HeightRule.ATLEAST },
        children: cells,
      }),
    );
  }

  return new Table({
    width: { size: totalWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: colWidthsTwips,
    indent:
      spacingBeforeTwips >= 0
        ? {
            size: Math.max(
              0,
              mmToTwips((region.xMin - metrics.sourceContentLeftMm) * metrics.scaleX),
            ),
            type: WidthType.DXA,
          }
        : undefined,
    borders: NO_TABLE_BORDERS,
    rows,
  });
}

function buildBorderlessMultiColumnTable(params: {
  rowsData: Array<{
    yMm: number;
    cols: Array<{ runs: RichRun[]; xMin: number; xMax: number }>;
  }>;
  metrics: DocxPageMetrics;
  wordFont: string;
  sourcePageWidthMm: number;
  columnAnchors?: number[];
}): Table {
  const { rowsData, metrics, wordFont } = params;
  const totalWidthTwips = mmToTwips(metrics.contentWidthMm);

  // Compute column boundaries from clusters of column start X positions
  const allColStarts = rowsData.flatMap((r) => r.cols.map((c) => c.xMin));
  const rawAnchors = params.columnAnchors ?? clusterValues(allColStarts, 8);
  const colStarts = rawAnchors.sort((a, b) => a - b);
  const colCount = Math.max(2, colStarts.length);

  // Determine exact column boundaries in source mm
  const colLeftMm = metrics.sourceContentLeftMm;
  const colRightMm = metrics.sourceContentRightMm;
  const colBoundsMm: number[] = [colLeftMm];
  for (let i = 1; i < colCount; i += 1) {
    const prevStart = colStarts[i - 1];
    const currStart = colStarts[i];
    const mid = Math.max(colBoundsMm[i - 1] + 6, Math.min(colRightMm - 6, (prevStart + currStart) / 2));
    // Prefer exact colon column width when current column starts with ':'
    const isColonCol = rowsData.some((r) =>
      r.cols.some((c) => Math.abs(c.xMin - currStart) <= 8 && getLinePlainText(c.runs).startsWith(':')),
    );
    colBoundsMm.push(isColonCol ? Math.max(colBoundsMm[i - 1] + 6, currStart - 1.5) : mid);
  }
  colBoundsMm.push(Math.max(colBoundsMm[colBoundsMm.length - 1] + 10, colRightMm));

  // If this is a 2-column balanced signature/roster table, split symmetrically for crisp centering
  const isBalancedTwoCol =
    colCount === 2 &&
    !rowsData.some((r) =>
      r.cols.some((c) => getLinePlainText(c.runs).startsWith(':')),
    ) &&
    rowsData.every((r) => r.cols.length <= 2) &&
    Math.abs(
      (colStarts[0] + 20) - (colLeftMm + metrics.sourceContentWidthMm * 0.25),
    ) <= 22;

  const finalBoundsMm = isBalancedTwoCol
    ? [colLeftMm, colLeftMm + metrics.sourceContentWidthMm / 2, colRightMm]
    : colBoundsMm;

  const totalSourceSpan = Math.max(1, finalBoundsMm[finalBoundsMm.length - 1] - finalBoundsMm[0]);
  const colWidthsTwips = Array.from({ length: finalBoundsMm.length - 1 }, (_, ci) =>
    Math.max(240, Math.round(((finalBoundsMm[ci + 1] - finalBoundsMm[ci]) / totalSourceSpan) * totalWidthTwips)),
  );
  // Adjust last column so sum matches totalWidthTwips exactly
  const diff = totalWidthTwips - colWidthsTwips.reduce((s, w) => s + w, 0);
  if (colWidthsTwips.length > 0) colWidthsTwips[colWidthsTwips.length - 1] += diff;

  const tableRows: TableRow[] = [];
  let prevRowY = rowsData[0]?.yMm ?? 0;

  rowsData.forEach((row, rIdx) => {
    const gapMm = rIdx === 0 ? 0 : Math.max(0, row.yMm - prevRowY);
    prevRowY = row.yMm;
    const extraBeforeTwips =
      rIdx > 0 && gapMm > 7.2
        ? Math.min(2000, mmToTwips(gapMm - 4.5))
        : 0;

    const singleSpanCol =
      row.cols.length === 1 &&
      colWidthsTwips.length > 1 &&
      row.cols[0].xMax > finalBoundsMm[1] + 2
        ? row.cols[0]
        : null;

    if (singleSpanCol) {
      const runs = singleSpanCol.runs;
      const maxFontPt = runs.length > 0 ? Math.max(...runs.map((r) => r.fontSizePt)) : 12;
      const leftIndentTwips = Math.max(
        0,
        mmToTwips((singleSpanCol.xMin - finalBoundsMm[0]) * metrics.scaleX),
      );
      tableRows.push(
        new TableRow({
          children: [
            new TableCell({
              columnSpan: colWidthsTwips.length,
              width: { size: totalWidthTwips, type: WidthType.DXA },
              borders: NO_TABLE_BORDERS,
              verticalAlign: VerticalAlign.TOP,
              margins: { top: 0, bottom: 20, left: 0, right: 20 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.LEFT,
                  indent: leftIndentTwips > 40 ? { left: leftIndentTwips } : undefined,
                  spacing: {
                    before: extraBeforeTwips,
                    after: 0,
                    line: Math.round(maxFontPt * 1.15 * PT_TO_TWIPS),
                    lineRule: LineRuleType.AUTO,
                  },
                  children: runs.length > 0 ? mergeRunsToWordTextRuns(runs, wordFont, metrics.scaleX) : [],
                }),
              ],
            }),
          ],
        }),
      );
      return;
    }

    const bucketRuns: RichRun[][] = Array.from({ length: colWidthsTwips.length }, () => []);
    for (const col of row.cols) {
      const colCenter = (col.xMin + col.xMax) / 2;
      const probeX = isBalancedTwoCol ? colCenter : col.xMin;
      let bestIdx = 0;
      for (let ci = 0; ci < colWidthsTwips.length; ci += 1) {
        const isFirst = ci === 0;
        const isLast = ci === colWidthsTwips.length - 1;
        const lower = isFirst ? -Infinity : finalBoundsMm[ci] - (isBalancedTwoCol ? 0 : 0.5);
        const upper = isLast ? Infinity : finalBoundsMm[ci + 1] - (isBalancedTwoCol ? 0 : 0.5);
        if (probeX >= lower && probeX < upper) {
          bestIdx = ci;
          break;
        }
      }
      bucketRuns[bestIdx].push(...col.runs);
    }

    const cells = bucketRuns.map((runs, ci) => {
      let align: 'left' | 'center' | 'right' = 'left';
      if (runs.length > 0) {
        const b1 = finalBoundsMm[ci];
        const b2 = finalBoundsMm[ci + 1];
        const rx1 = Math.min(...runs.map((r) => r.xMm));
        const rx2 = Math.max(...runs.map((r) => r.xMm + r.widthMm));
        const cellMid = (b1 + b2) / 2;
        const runMid = (rx1 + rx2) / 2;
        const plain = getLinePlainText(runs);
        if (isBalancedTwoCol) {
          align = Math.abs(runMid - cellMid) <= 10 ? 'center' : 'left';
        } else if (!plain.startsWith(':') && Math.abs(runMid - cellMid) <= 5 && rx1 - b1 > 4 && b2 - rx2 > 4) {
          align = 'center';
        } else if (b2 - rx2 <= 4 && rx1 - b1 > (b2 - b1) * 0.35) {
          align = 'right';
        }
      }

      const maxFontPt = runs.length > 0 ? Math.max(...runs.map((r) => r.fontSizePt)) : 12;
      return new TableCell({
        width: { size: colWidthsTwips[ci], type: WidthType.DXA },
        borders: NO_TABLE_BORDERS,
        verticalAlign: VerticalAlign.TOP,
        margins: { top: 0, bottom: 20, left: ci === 0 ? 0 : 40, right: 20 },
        children: [
          new Paragraph({
            alignment: wordAlignFromKey(align),
            spacing: {
              before: extraBeforeTwips,
              after: 0,
              line: Math.round(maxFontPt * 1.15 * PT_TO_TWIPS),
              lineRule: LineRuleType.AUTO,
            },
            children: runs.length > 0 ? mergeRunsToWordTextRuns(runs, wordFont, metrics.scaleX) : [],
          }),
        ],
      });
    });

    tableRows.push(new TableRow({ children: cells }));
  });

  return new Table({
    width: { size: totalWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: colWidthsTwips,
    borders: NO_TABLE_BORDERS,
    rows: tableRows,
  });
}

function buildKopHeaderTable(params: {
  logo: CapturedImage;
  textLines: TextLine[];
  metrics: DocxPageMetrics;
  wordFont: string;
  ruleAfter?: HorizontalRuleBand;
  showHeaderLine: boolean;
  headerLineStyle: 'single' | 'double';
}): Table {
  const { logo, textLines, metrics, wordFont, ruleAfter, showHeaderLine, headerLineStyle } = params;
  const totalWidthTwips = mmToTwips(metrics.contentWidthMm);
  const logoColMm = Math.min(metrics.contentWidthMm * 0.35, Math.max(20, (logo.widthMm + 4) * metrics.scaleX));
  const logoColTwips = mmToTwips(logoColMm);
  const textColTwips = Math.max(400, totalWidthTwips - logoColTwips);

  const imgW = Math.min(logoColMm - 2, logo.widthMm * metrics.scaleX);
  const imgH = imgW * (logo.heightMm / Math.max(0.1, logo.widthMm));

  const bottomBorder: IBorderOptions =
    ruleAfter && showHeaderLine
      ? {
          style:
            headerLineStyle === 'double' || ruleAfter.isDouble
              ? BorderStyle.DOUBLE
              : BorderStyle.SINGLE,
          size: Math.max(4, Math.min(18, Math.round(ruleAfter.thicknessMm * (72 / 25.4) * 8))),
          space: 4,
          color: normalizeHex(ruleAfter.colorHex, '000000'),
        }
      : NO_BORDER;

  const textParagraphs = textLines.map((tl, idx) => {
    const lineCenter = (tl.xMin + tl.xMax) / 2;
    const rightAreaCenter = logo.xMm + logo.widthMm + (metrics.sourceContentRightMm - (logo.xMm + logo.widthMm)) / 2;
    const isCentered = Math.abs(lineCenter - rightAreaCenter) <= 14;
    return new Paragraph({
      alignment: isCentered ? AlignmentType.CENTER : AlignmentType.LEFT,
      spacing: {
        before: 0,
        after: idx === textLines.length - 1 ? 60 : 10,
        line: Math.round(tl.fontSizePt * 1.15 * PT_TO_TWIPS),
        lineRule: LineRuleType.AUTO,
      },
      children: mergeRunsToWordTextRuns(tl.runs, wordFont, metrics.scaleX),
    });
  });

  return new Table({
    width: { size: totalWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [logoColTwips, textColTwips],
    borders: {
      top: NO_BORDER,
      left: NO_BORDER,
      right: NO_BORDER,
      insideHorizontal: NO_BORDER,
      insideVertical: NO_BORDER,
      bottom: bottomBorder,
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: logoColTwips, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: NO_TABLE_BORDERS,
            margins: { top: 0, bottom: 40, left: 0, right: 60 },
            children: [
              new Paragraph({
                alignment: AlignmentType.LEFT,
                spacing: { before: 0, after: 0 },
                children: [
                  new ImageRun({
                    type: logo.format === 'JPEG' ? 'jpg' : 'png',
                    data: logo.bytes,
                    transformation: { width: mmToPx(imgW), height: mmToPx(imgH) },
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: textColTwips, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            borders: NO_TABLE_BORDERS,
            margins: { top: 0, bottom: 40, left: 40, right: 0 },
            children: textParagraphs,
          }),
        ],
      }),
    ],
  });
}

function extractFooterInfo(
  page: CapturedPage,
  textLines: TextLine[],
  rules: HorizontalRuleBand[],
): { footer: DetectedFooterInfo | null; remainingLines: TextLine[]; remainingRules: HorizontalRuleBand[] } {
  const footerThresholdY = page.heightMm - 22;
  const footerLines = textLines.filter((l) => l.yMm >= footerThresholdY);
  if (footerLines.length === 0) {
    return { footer: null, remainingLines: textLines, remainingRules: rules };
  }

  const pageCounterLine = footerLines.find((l) =>
    /^(halaman|page)\s+\d+\s*(dari|of)\s+\d+/i.test(getLinePlainText(l.runs)),
  );
  if (!pageCounterLine) {
    return { footer: null, remainingLines: textLines, remainingRules: rules };
  }

  const remainingLines = textLines.filter((l) => l !== pageCounterLine);
  const footerRule = rules.find((r) => r.yMm >= page.heightMm - 28 && r.yMm < pageCounterLine.yMm);
  const remainingRules = footerRule ? rules.filter((r) => r !== footerRule) : rules;

  const plain = getLinePlainText(pageCounterLine.runs);
  const isEnglish = /^page\s+/i.test(plain);
  const center = (pageCounterLine.xMin + pageCounterLine.xMax) / 2;
  let align: 'left' | 'center' | 'right' = 'right';
  if (Math.abs(center - page.widthMm / 2) <= 15) align = 'center';
  else if (pageCounterLine.xMin <= 45) align = 'left';

  return {
    footer: {
      pageText: isEnglish ? 'Page ' : 'Halaman ',
      prefixText: isEnglish ? ' of ' : ' dari ',
      yMm: pageCounterLine.yMm,
      hasRuleAbove: Boolean(footerRule),
      ruleColorHex: footerRule?.colorHex ?? 'D1D5DB',
      align,
    },
    remainingLines,
    remainingRules,
  };
}

function buildSectionBody(
  page: CapturedPage,
  metrics: DocxPageMetrics,
  settings: DocumentPrintSettings,
  wordFont: string,
  isFirstPageInSection: boolean,
): { children: Array<Paragraph | Table>; footer: DetectedFooterInfo | null } {
  const { runs, remainingLines: linesAfterUnderline } = attachUnderlinesToTexts(
    page.texts,
    page.lines,
  );
  const { tables, remainingRects, remainingLines: linesAfterTables } = detectTableRegions(
    page.rects,
    linesAfterUnderline,
  );
  const { rules } = groupIntoRuleBands(linesAfterTables, metrics.sourceContentWidthMm);

  // Assign texts & images inside detected table regions
  const assignedTextSet = new Set<RichRun>();
  const assignedImageSet = new Set<CapturedImage>();
  for (const t of tables) {
    for (const r of runs) {
      const tx = r.xMm + Math.min(r.widthMm / 2, 4);
      const ty = r.yMm - r.fontSizePt * (25.4 / 72) * 0.25;
      if (tx >= t.xMin - 0.8 && tx <= t.xMax + 0.8 && ty >= t.yMin - 1.0 && ty <= t.yMax + 0.8) {
        t.texts.push(r);
        assignedTextSet.add(r);
      }
    }
    for (const img of page.images) {
      const ix = img.xMm + img.widthMm / 2;
      const iy = img.yMm + img.heightMm / 2;
      if (ix >= t.xMin - 0.8 && ix <= t.xMax + 0.8 && iy >= t.yMin - 0.8 && iy <= t.yMax + 0.8) {
        t.images.push(img);
        assignedImageSet.add(img);
      }
    }
  }

  const freeRuns = runs.filter((r) => !assignedTextSet.has(r));
  const freeImages = page.images.filter((img) => !assignedImageSet.has(img));
  let textLines = groupRunsIntoTextLines(freeRuns);

  // Promote repeating bottom page counter into dynamic Word Footer
  const footerExtracted = extractFooterInfo(page, textLines, rules);
  textLines = footerExtracted.remainingLines;
  const activeRules = footerExtracted.remainingRules;

  // Detect optional top kop-surat (logo image alongside company title/address text)
  const consumedLines = new Set<TextLine>();
  const consumedImages = new Set<CapturedImage>();
  const consumedRules = new Set<HorizontalRuleBand>();

  type FlowItem =
    | { yMm: number; bottomYMm: number; kind: 'kop'; table: Table }
    | { yMm: number; bottomYMm: number; kind: 'table'; region: TableRegion }
    | { yMm: number; bottomYMm: number; kind: 'rule'; rule: HorizontalRuleBand }
    | { yMm: number; bottomYMm: number; kind: 'image'; item: ImageItem }
    | { yMm: number; bottomYMm: number; kind: 'line'; line: TextLine };

  const flow: FlowItem[] = [];

  // Check for top kop logo paired with company text lines
  const topLogo = freeImages.find((img) => img.yMm <= 36 && img.xMm <= 50 && img.widthMm <= 65);
  if (topLogo && settings.showHeaderKop) {
    const logoBottom = topLogo.yMm + topLogo.heightMm;
    const kopLines = textLines.filter(
      (l) =>
        l.yMm >= topLogo.yMm - 2 &&
        l.yMm <= logoBottom + 8 &&
        l.xMin >= topLogo.xMm + topLogo.widthMm - 4,
    );
    if (kopLines.length >= 2) {
      const ruleAfter = activeRules.find(
        (r) => r.yMm >= Math.max(logoBottom, kopLines[kopLines.length - 1].yMm) - 1 && r.yMm <= 50,
      );
      kopLines.forEach((l) => consumedLines.add(l));
      consumedImages.add(topLogo);
      if (ruleAfter) consumedRules.add(ruleAfter);
      flow.push({
        yMm: topLogo.yMm,
        bottomYMm: ruleAfter ? ruleAfter.bottomYMm : Math.max(logoBottom, kopLines[kopLines.length - 1].yMm),
        kind: 'kop',
        table: buildKopHeaderTable({
          logo: topLogo,
          textLines: kopLines,
          metrics,
          wordFont,
          ruleAfter,
          showHeaderLine: settings.showHeaderLine,
          headerLineStyle: settings.headerLineStyle,
        }),
      });
    }
  }

  for (const t of tables) {
    flow.push({ yMm: t.yMin, bottomYMm: t.yMax, kind: 'table', region: t });
  }
  for (const r of activeRules) {
    if (!consumedRules.has(r)) {
      flow.push({ yMm: r.yMm, bottomYMm: r.bottomYMm, kind: 'rule', rule: r });
    }
  }
  for (const img of freeImages) {
    if (!consumedImages.has(img)) {
      flow.push({
        yMm: img.yMm,
        bottomYMm: img.yMm + img.heightMm,
        kind: 'image',
        item: { kind: 'image', image: img, yMm: img.yMm, bottomYMm: img.yMm + img.heightMm },
      });
    }
  }
  for (const line of textLines) {
    if (!consumedLines.has(line)) {
      flow.push({ yMm: line.yMm, bottomYMm: line.yMm + 1.5, kind: 'line', line });
    }
  }

  // Silence unused variable warning; remainingRects kept for future callout box support
  void remainingRects;

  flow.sort((a, b) => a.yMm - b.yMm);

  const children: Array<Paragraph | Table> = [];
  let prevBottomY = metrics.marginTopMm;
  let emittedFirstElement = false;

  const consumePageBreak = () => {
    const needBreak = !isFirstPageInSection && !emittedFirstElement;
    emittedFirstElement = true;
    return needBreak;
  };

  let idx = 0;
  while (idx < flow.length) {
    const curr = flow[idx];
    const gapMm = emittedFirstElement ? Math.max(0, curr.yMm - prevBottomY) : 0;
    const beforeTwips = gapMm > 1.8 ? Math.min(2200, mmToTwips(gapMm - 0.8)) : 0;

    if (curr.kind === 'kop') {
      consumePageBreak();
      children.push(curr.table);
      prevBottomY = curr.bottomYMm;
      idx += 1;
      continue;
    }

    if (curr.kind === 'table') {
      consumePageBreak();
      if (beforeTwips >= 180) {
        children.push(
          new Paragraph({
            spacing: { before: beforeTwips, after: 0, line: 20, lineRule: LineRuleType.EXACT },
            children: [],
          }),
        );
      }
      children.push(buildWordTableFromRegion(curr.region, metrics, wordFont, beforeTwips));
      prevBottomY = curr.bottomYMm;
      idx += 1;
      continue;
    }

    if (curr.kind === 'rule') {
      const pageBreakBefore = consumePageBreak();
      children.push(
        new Paragraph({
          pageBreakBefore: pageBreakBefore || undefined,
          spacing: { before: Math.min(180, beforeTwips), after: 80, line: 40, lineRule: LineRuleType.EXACT },
          border: {
            bottom: {
              style: curr.rule.isDouble ? BorderStyle.DOUBLE : BorderStyle.SINGLE,
              size: Math.max(4, Math.min(18, Math.round(curr.rule.thicknessMm * (72 / 25.4) * 8))),
              color: normalizeHex(curr.rule.colorHex, '000000'),
              space: 1,
            },
          },
          children: [],
        }),
      );
      prevBottomY = curr.bottomYMm;
      idx += 1;
      continue;
    }

    if (curr.kind === 'image') {
      const pageBreakBefore = consumePageBreak();
      const img = curr.item.image;
      const imgW = Math.min(metrics.contentWidthMm, img.widthMm * metrics.scaleX);
      const imgH = imgW * (img.heightMm / Math.max(0.1, img.widthMm));
      const align = detectHorizontalAlign(img.xMm, img.xMm + img.widthMm, metrics, page.widthMm);
      const indentLeftTwips =
        align === 'left'
          ? Math.max(0, mmToTwips((img.xMm - metrics.sourceContentLeftMm) * metrics.scaleX))
          : 0;
      children.push(
        new Paragraph({
          pageBreakBefore: pageBreakBefore || undefined,
          alignment: wordAlignFromKey(align),
          indent: indentLeftTwips > 40 ? { left: indentLeftTwips } : undefined,
          spacing: { before: beforeTwips, after: 0 },
          children: [
            new ImageRun({
              type: img.format === 'JPEG' ? 'jpg' : 'png',
              data: img.bytes,
              transformation: { width: mmToPx(imgW), height: mmToPx(imgH) },
            }),
          ],
        }),
      );
      prevBottomY = curr.bottomYMm;
      idx += 1;
      continue;
    }

    // Text line: check for multi-column block (key-value colon rows, 2-col signatures, etc.)
    const cols = splitLineIntoColumns(curr.line.runs, 5.5);
    if (cols.length >= 2) {
      const groupRows: Array<{
        yMm: number;
        cols: Array<{ runs: RichRun[]; xMin: number; xMax: number }>;
      }> = [];
      let lastGroupY = curr.yMm;
      let j = idx;
      while (j < flow.length) {
        const nextItem = flow[j];
        if (nextItem.kind !== 'line') break;
        const nextCols = splitLineIntoColumns(nextItem.line.runs, 5.5);
        const yDelta = nextItem.yMm - lastGroupY;
        const allowSignatureGap =
          groupRows.length > 0 && yDelta <= 34 && nextCols.length >= 2;
        const allowSingleContinuation =
          groupRows.length > 0 && yDelta <= 10 && nextCols.length === 1;
        if (j > idx && yDelta > 8.5 && !allowSignatureGap) break;
        if (nextCols.length < 2 && !allowSingleContinuation) break;
        groupRows.push({
          yMm: nextItem.yMm,
          cols: nextCols.map((cRuns) => ({
            runs: cRuns,
            xMin: Math.min(...cRuns.map((r) => r.xMm)),
            xMax: Math.max(...cRuns.map((r) => r.xMm + r.widthMm)),
          })),
        });
        lastGroupY = nextItem.yMm;
        j += 1;
      }

      consumePageBreak();
      if (beforeTwips >= 120) {
        children.push(
          new Paragraph({
            spacing: { before: beforeTwips, after: 0, line: 20, lineRule: LineRuleType.EXACT },
            children: [],
          }),
        );
      }
      children.push(
        buildBorderlessMultiColumnTable({
          rowsData: groupRows,
          metrics,
          wordFont,
          sourcePageWidthMm: page.widthMm,
        }),
      );
      prevBottomY = lastGroupY + 1.5;
      idx = j;
      continue;
    }

    // Single-column text line: merge consecutive wrapped prose lines into one editable paragraph
    const firstLine = curr.line;
    const align = detectHorizontalAlign(firstLine.xMin, firstLine.xMax, metrics, page.widthMm);
    const mergedRuns: RichRun[] = [...firstLine.runs];
    const firstIndentMm = Math.max(0, firstLine.xMin - metrics.sourceContentLeftMm);
    const firstPlain = getLinePlainText(firstLine.runs);
    const isList = isListStartText(firstPlain);
    let lastLineY = firstLine.yMm;
    let lastLineXMax = firstLine.xMax;
    let lineDeltas: number[] = [];
    let j = idx + 1;

    while (j < flow.length) {
      const nextItem = flow[j];
      if (nextItem.kind !== 'line') break;
      const nextCols = splitLineIntoColumns(nextItem.line.runs, 5.5);
      if (nextCols.length >= 2) break;
      const nl = nextItem.line;
      const nlAlign = detectHorizontalAlign(nl.xMin, nl.xMax, metrics, page.widthMm);
      const nlPlain = getLinePlainText(nl.runs);
      const deltaY = nl.yMm - lastLineY;
      const expectedLineMm = firstLine.fontSizePt * (25.4 / 72) * 1.15;
      const prevReachedRight =
        lastLineXMax >= metrics.sourceContentRightMm - 18 ||
        lastLineXMax - firstLine.xMin >= metrics.sourceContentWidthMm * 0.78;
      const sameFontScale = Math.abs(nl.fontSizePt - firstLine.fontSizePt) <= 0.6;
      const isCenteredHeading = align === 'center';
      const isIndentMatch =
        isList
          ? Math.abs(nl.xMin - firstLine.xMin) <= 12
          : Math.abs(nl.xMin - firstLine.xMin) <= 2.2;

      if (
        !isCenteredHeading &&
        align === nlAlign &&
        sameFontScale &&
        isIndentMatch &&
        prevReachedRight &&
        deltaY > 1.5 &&
        deltaY <= expectedLineMm * 1.55 &&
        !isListStartText(nlPlain)
      ) {
        // Append next wrapped line with synthetic space gap so mergeRuns inserts one clean space
        const lastPrev = mergedRuns[mergedRuns.length - 1];
        const synthStartX = lastPrev.xMm + lastPrev.widthMm + 2.5;
        let offset = 0;
        for (const nr of nl.runs) {
          mergedRuns.push({ ...nr, xMm: synthStartX + offset });
          offset += nr.widthMm + 0.8;
        }
        lineDeltas.push(deltaY);
        lastLineY = nl.yMm;
        lastLineXMax = nl.xMax;
        j += 1;
      } else {
        break;
      }
    }

    const lineCount = lineDeltas.length + 1;
    const isJustified =
      lineCount >= 2 &&
      align === 'left' &&
      firstLine.xMax >= metrics.sourceContentRightMm - 14;
    const finalAlign = isJustified ? 'justify' : align;
    const avgDeltaMm =
      lineDeltas.length > 0
        ? lineDeltas.reduce((s, d) => s + d, 0) / lineDeltas.length
        : firstLine.fontSizePt * (25.4 / 72) * 1.15;
    const lineTwips = Math.max(
      Math.round(firstLine.fontSizePt * 1.08 * PT_TO_TWIPS),
      Math.min(480, mmToTwips(avgDeltaMm)),
    );

    const indentTwips =
      finalAlign === 'left' || finalAlign === 'justify'
        ? Math.max(0, mmToTwips(firstIndentMm * metrics.scaleX))
        : 0;

    const pageBreakBefore = consumePageBreak();
    const wordRuns: ParagraphChild[] = mergeRunsToWordTextRuns(
      mergedRuns,
      wordFont,
      metrics.scaleX,
    );

    // Check if an underline rule directly follows on next line (rare standalone underline)
    let bottomBorder: IBorderOptions | undefined;
    if (
      j < flow.length &&
      flow[j].kind === 'rule' &&
      (flow[j] as { yMm: number }).yMm - lastLineY <= 4.2 &&
      firstLine.yMm <= 55
    ) {
      const ruleItem = flow[j] as { rule: HorizontalRuleBand };
      bottomBorder = {
        style: ruleItem.rule.isDouble ? BorderStyle.DOUBLE : BorderStyle.SINGLE,
        size: Math.max(4, Math.min(18, Math.round(ruleItem.rule.thicknessMm * (72 / 25.4) * 8))),
        color: normalizeHex(ruleItem.rule.colorHex, '000000'),
        space: 2,
      };
      j += 1;
    }

    children.push(
      new Paragraph({
        pageBreakBefore: pageBreakBefore || undefined,
        alignment: wordAlignFromKey(finalAlign),
        indent: indentTwips > 40 ? { left: indentTwips } : undefined,
        spacing: {
          before: beforeTwips,
          after: 0,
          line: lineTwips,
          lineRule: LineRuleType.AUTO,
        },
        border: bottomBorder ? { bottom: bottomBorder } : undefined,
        children: wordRuns,
      }),
    );
    prevBottomY = lastLineY + 1.5;
    idx = j;
  }

  return { children, footer: footerExtracted.footer };
}

function buildWordFooter(
  footerInfo: DetectedFooterInfo,
  settings: DocumentPrintSettings,
  wordFont: string,
): Footer | undefined {
  if (!settings.showFooter) return undefined;
  return new Footer({
    children: [
      new Paragraph({
        alignment: wordAlignFromKey(footerInfo.align),
        border:
          footerInfo.hasRuleAbove && settings.showFooterLine
            ? {
                top: {
                  style: BorderStyle.SINGLE,
                  size: 4,
                  space: 4,
                  color: normalizeHex(footerInfo.ruleColorHex, 'D1D5DB'),
                },
              }
            : undefined,
        spacing: { before: 40, after: 0 },
        children: [
          new TextRun({
            text: footerInfo.pageText ?? 'Halaman ',
            font: wordFont,
            size: 16,
            color: '4B5563',
          }),
          new TextRun({
            children: [PageNumber.CURRENT],
            font: wordFont,
            size: 16,
            bold: true,
            color: '111827',
          }),
          new TextRun({
            text: footerInfo.prefixText ?? ' dari ',
            font: wordFont,
            size: 16,
            color: '4B5563',
          }),
          new TextRun({
            children: [PageNumber.TOTAL_PAGES],
            font: wordFont,
            size: 16,
            bold: true,
            color: '111827',
          }),
        ],
      }),
    ],
  });
}

export function buildWordDocumentFromCaptured(params: {
  captured: CapturedPdfDocument;
  settings: DocumentPrintSettings;
  title?: string;
}): Document {
  const { captured, settings, title } = params;
  const wordFont = mapDocumentFontToWordFont(settings.fontFamily);
  const pages = captured.pages.length > 0 ? captured.pages : [];

  // Group contiguous pages sharing the same orientation into Word Sections
  interface SectionGroup {
    orientation: 'portrait' | 'landscape';
    metrics: DocxPageMetrics;
    children: Array<Paragraph | Table>;
    footerInfo: DetectedFooterInfo | null;
  }

  const sections: SectionGroup[] = [];

  for (const page of pages) {
    const metrics = resolveDocxPageMetrics(page, settings);
    const currentGroup = sections[sections.length - 1];
    const isSameGroup = currentGroup && currentGroup.orientation === metrics.orientation;
    const built = buildSectionBody(page, metrics, settings, wordFont, !isSameGroup);

    if (isSameGroup) {
      currentGroup.children.push(...built.children);
      if (!currentGroup.footerInfo && built.footer) {
        currentGroup.footerInfo = built.footer;
      }
    } else {
      sections.push({
        orientation: metrics.orientation,
        metrics,
        children: built.children,
        footerInfo: built.footer,
      });
    }
  }

  if (sections.length === 0) {
    const baseDims = PAPER_SIZE_DIMENSIONS_MM[settings.paperSize] ?? PAPER_SIZE_DIMENSIONS_MM.A4;
    sections.push({
      orientation: 'portrait',
      metrics: {
        orientation: 'portrait',
        pageWidthMm: baseDims.widthMm,
        pageHeightMm: baseDims.heightMm,
        shortSideMm: Math.min(baseDims.widthMm, baseDims.heightMm),
        longSideMm: Math.max(baseDims.widthMm, baseDims.heightMm),
        marginTopMm: settings.marginsMm.top,
        marginBottomMm: settings.marginsMm.bottom,
        marginLeftMm: settings.marginsMm.left,
        marginRightMm: settings.marginsMm.right,
        contentWidthMm: baseDims.widthMm - settings.marginsMm.left - settings.marginsMm.right,
        sourceContentLeftMm: 25,
        sourceContentRightMm: baseDims.widthMm - 25,
        sourceContentWidthMm: baseDims.widthMm - 50,
        scaleX: 1,
      },
      children: [new Paragraph({ children: [] })],
      footerInfo: null,
    });
  }

  return new Document({
    title: title || captured.title || 'Dokumen',
    creator: 'PT Putra Mandiri Perkasa Indonesia',
    styles: {
      default: {
        document: {
          run: {
            font: wordFont,
            size: 24, // 12pt default
          },
        },
      },
    },
    sections: sections.map((sec) => {
      const footer = sec.footerInfo
        ? buildWordFooter(sec.footerInfo, settings, wordFont)
        : undefined;
      return {
        properties: {
          page: {
            size: {
              width: mmToTwips(sec.metrics.shortSideMm),
              height: mmToTwips(sec.metrics.longSideMm),
              orientation:
                sec.orientation === 'landscape'
                  ? PageOrientation.LANDSCAPE
                  : PageOrientation.PORTRAIT,
            },
            margin: {
              top: mmToTwips(sec.metrics.marginTopMm),
              bottom: mmToTwips(sec.metrics.marginBottomMm),
              left: mmToTwips(sec.metrics.marginLeftMm),
              right: mmToTwips(sec.metrics.marginRightMm),
              header: mmToTwips(10),
              footer: mmToTwips(10),
            },
          },
        },
        footers: footer ? { default: footer } : undefined,
        children: sec.children.length > 0 ? sec.children : [new Paragraph({ children: [] })],
      };
    }),
  });
}

export async function packDocxToBlob(doc: Document): Promise<Blob> {
  return Packer.toBlob(doc);
}

export async function packDocxToUint8Array(doc: Document): Promise<Uint8Array> {
  const buf = await Packer.toBuffer(doc);
  return new Uint8Array(buf);
}
