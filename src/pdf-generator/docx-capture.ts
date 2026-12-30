import type { jsPDF } from 'jspdf';

export type CapturedImageFormat = 'PNG' | 'JPEG';

export interface CapturedTextSpan {
  kind: 'text';
  text: string;
  xMm: number;
  yMm: number; // baseline Y in mm from top of page
  widthMm: number;
  fontSizePt: number;
  bold: boolean;
  italic: boolean;
  colorHex: string; // e.g. '000000'
  align: 'left' | 'center' | 'right' | 'justify';
  rawAnchorXMm: number;
}

export interface CapturedLineSegment {
  kind: 'line';
  x1Mm: number;
  y1Mm: number;
  x2Mm: number;
  y2Mm: number;
  colorHex: string;
  lineWidthMm: number;
}

export interface CapturedRect {
  kind: 'rect';
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  style: 'S' | 'F' | 'FD' | 'DF';
  strokeColorHex: string;
  fillColorHex: string;
  lineWidthMm: number;
}

export interface CapturedImage {
  kind: 'image';
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  format: CapturedImageFormat;
  bytes: Uint8Array;
}

export interface CapturedPage {
  widthMm: number;
  heightMm: number;
  orientation: 'portrait' | 'landscape';
  texts: CapturedTextSpan[];
  lines: CapturedLineSegment[];
  rects: CapturedRect[];
  images: CapturedImage[];
}

export interface CapturedPdfDocument {
  pages: CapturedPage[];
  title?: string;
}

interface CaptureSession {
  pages: CapturedPage[];
  title?: string;
}

interface DrawState {
  bold: boolean;
  italic: boolean;
  fontSizePt: number;
  textColorHex: string;
  drawColorHex: string;
  fillColorHex: string;
  lineWidthMm: number;
}

const MM_PER_PT = 25.4 / 72;

let activeCaptureSession: CaptureSession | null = null;
const capturedDocs = new WeakSet<jsPDF>();

export function isDocxCaptureActive(): boolean {
  return activeCaptureSession !== null;
}

export function withDocxCapture<T>(fn: () => T): { result: T; captured: CapturedPdfDocument } {
  const previous = activeCaptureSession;
  const session: CaptureSession = { pages: [] };
  activeCaptureSession = session;
  try {
    const result = fn();
    return {
      result,
      captured: {
        pages: session.pages,
        title: session.title,
      },
    };
  } finally {
    activeCaptureSession = previous;
  }
}

export async function withDocxCaptureAsync<T>(
  fn: () => Promise<T>,
): Promise<{ result: T; captured: CapturedPdfDocument }> {
  const previous = activeCaptureSession;
  const session: CaptureSession = { pages: [] };
  activeCaptureSession = session;
  try {
    const result = await fn();
    return {
      result,
      captured: {
        pages: session.pages,
        title: session.title,
      },
    };
  } finally {
    activeCaptureSession = previous;
  }
}

function clampByte(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(255, Math.round(n)));
}

function byteToHex(n: number): string {
  return clampByte(n).toString(16).padStart(2, '0').toUpperCase();
}

function normalizeColorArgs(args: unknown[], fallback: string): string {
  if (args.length === 0) return fallback;
  const first = args[0];

  if (typeof first === 'string') {
    const trimmed = first.trim();
    const hexMatch = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(trimmed);
    if (hexMatch) {
      const h = hexMatch[1];
      if (h.length === 3) {
        return `${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`.toUpperCase();
      }
      return h.toUpperCase();
    }
    const num = Number(trimmed);
    if (Number.isFinite(num)) {
      const g = byteToHex(num);
      return `${g}${g}${g}`;
    }
    return fallback;
  }

  if (typeof first === 'number') {
    if (args.length >= 4 && typeof args[1] === 'number' && typeof args[2] === 'number' && typeof args[3] === 'number') {
      const c = first;
      const m = args[1];
      const y = args[2];
      const k = args[3];
      const r = 255 * (1 - c) * (1 - k);
      const g = 255 * (1 - m) * (1 - k);
      const b = 255 * (1 - y) * (1 - k);
      return `${byteToHex(r)}${byteToHex(g)}${byteToHex(b)}`;
    }
    if (args.length >= 3 && typeof args[1] === 'number' && typeof args[2] === 'number') {
      return `${byteToHex(first)}${byteToHex(args[1])}${byteToHex(args[2])}`;
    }
    const g = byteToHex(first);
    return `${g}${g}${g}`;
  }

  return fallback;
}

function parseFontStyleFlags(
  fontStyle: unknown,
  fontWeight?: unknown,
): { bold: boolean; italic: boolean } {
  const styleStr = typeof fontStyle === 'string' ? fontStyle.toLowerCase() : '';
  const weightNum = typeof fontWeight === 'number' ? fontWeight : Number(fontWeight);
  const weightBold =
    (typeof fontWeight === 'string' && fontWeight.toLowerCase() === 'bold') ||
    (Number.isFinite(weightNum) && weightNum >= 600);

  return {
    bold: styleStr.includes('bold') || weightBold,
    italic: styleStr.includes('italic') || styleStr.includes('oblique'),
  };
}

function normalizeRectStyle(raw: unknown): 'S' | 'F' | 'FD' | 'DF' {
  if (raw === 'F' || raw === 'FD' || raw === 'DF' || raw === 'S') return raw;
  if (raw === 'f') return 'F';
  if (raw === 'f*' || raw === 'F*') return 'F';
  if (raw === 'B' || raw === 'B*') return 'FD';
  return 'S';
}

function decodeBase64ToBytes(base64: string): Uint8Array | null {
  const cleaned = base64.replace(/\s+/g, '');
  if (!cleaned) return null;
  try {
    if (typeof atob === 'function') {
      const bin = atob(cleaned);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) {
        out[i] = bin.charCodeAt(i);
      }
      return out;
    }
    if (typeof Buffer !== 'undefined') {
      return new Uint8Array(Buffer.from(cleaned, 'base64'));
    }
    return null;
  } catch {
    return null;
  }
}

function detectImageFormat(bytes: Uint8Array, hint?: string): CapturedImageFormat {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    return 'JPEG';
  }
  if (bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'PNG';
  }
  const normalized = (hint ?? '').toUpperCase();
  if (normalized === 'JPG' || normalized === 'JPEG') return 'JPEG';
  return 'PNG';
}

function extractImagePayload(
  source: unknown,
  formatHint?: string,
): { bytes: Uint8Array; format: CapturedImageFormat } | null {
  if (source instanceof Uint8Array) {
    return { bytes: source.slice(), format: detectImageFormat(source, formatHint) };
  }

  if (typeof source === 'string') {
    const trimmed = source.trim();
    const dataUrlMatch = /^data:image\/([a-zA-Z0-9+.-]+);base64,([\s\S]+)$/i.exec(trimmed);
    if (dataUrlMatch) {
      const mimeSub = dataUrlMatch[1].toUpperCase();
      const bytes = decodeBase64ToBytes(dataUrlMatch[2]);
      if (!bytes) return null;
      return { bytes, format: detectImageFormat(bytes, mimeSub) };
    }
    // Plain base64 string fallback
    if (trimmed.length > 64 && !trimmed.includes(' ') && !trimmed.startsWith('http')) {
      const bytes = decodeBase64ToBytes(trimmed);
      if (bytes) {
        return { bytes, format: detectImageFormat(bytes, formatHint) };
      }
    }
    return null;
  }

  // Handle HTMLCanvasElement / HTMLImageElement in browser
  if (typeof document !== 'undefined' && source && typeof source === 'object') {
    if ('toDataURL' in source && typeof (source as HTMLCanvasElement).toDataURL === 'function') {
      try {
        const dataUrl = (source as HTMLCanvasElement).toDataURL('image/png');
        return extractImagePayload(dataUrl, 'PNG');
      } catch {
        return null;
      }
    }
    if (
      'naturalWidth' in source &&
      typeof (source as HTMLImageElement).naturalWidth === 'number' &&
      (source as HTMLImageElement).naturalWidth > 0
    ) {
      try {
        const img = source as HTMLImageElement;
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        ctx.drawImage(img, 0, 0);
        const dataUrl = canvas.toDataURL('image/png');
        return extractImagePayload(dataUrl, 'PNG');
      } catch {
        return null;
      }
    }
  }

  return null;
}

function createEmptyPage(doc: jsPDF): CapturedPage {
  const widthMm = doc.internal.pageSize.getWidth();
  const heightMm = doc.internal.pageSize.getHeight();
  return {
    widthMm,
    heightMm,
    orientation: widthMm > heightMm ? 'landscape' : 'portrait',
    texts: [],
    lines: [],
    rects: [],
    images: [],
  };
}

export function attachDocxCaptureIfActive(doc: jsPDF): void {
  const session = activeCaptureSession;
  if (!session || capturedDocs.has(doc)) {
    return;
  }
  capturedDocs.add(doc);

  const state: DrawState = {
    bold: false,
    italic: false,
    fontSizePt: doc.getFontSize() || 10,
    textColorHex: '000000',
    drawColorHex: '000000',
    fillColorHex: 'FFFFFF',
    lineWidthMm: 0.2,
  };

  const docPageIndices: number[] = [];
  const firstPage = createEmptyPage(doc);
  docPageIndices.push(session.pages.length);
  session.pages.push(firstPage);
  let currentLocalPageIndex = 0;

  let reentrancyDepth = 0;

  const getCurrentPage = (): CapturedPage => {
    const globalIdx = docPageIndices[currentLocalPageIndex];
    if (globalIdx !== undefined && session.pages[globalIdx]) {
      return session.pages[globalIdx];
    }
    return firstPage;
  };

  const origSetFont = doc.setFont.bind(doc);
  const origSetFontSize = doc.setFontSize.bind(doc);
  const origSetTextColor = doc.setTextColor.bind(doc);
  const origSetDrawColor = doc.setDrawColor.bind(doc);
  const origSetFillColor = doc.setFillColor.bind(doc);
  const origSetLineWidth = doc.setLineWidth.bind(doc);
  const origSetProperties = doc.setProperties.bind(doc);
  const origAddPage = doc.addPage.bind(doc);
  const origSetPage = doc.setPage.bind(doc);
  const origText = doc.text.bind(doc);
  const origLine = doc.line.bind(doc);
  const origLines = doc.lines.bind(doc);
  const origRect = doc.rect.bind(doc);
  const origRoundedRect = doc.roundedRect.bind(doc);
  const origAddImage = doc.addImage.bind(doc);

  doc.setFont = (fontName: string, fontStyle?: string, fontWeight?: string | number) => {
    const flags = parseFontStyleFlags(fontStyle, fontWeight);
    state.bold = flags.bold;
    state.italic = flags.italic;
    return origSetFont(fontName, fontStyle, fontWeight);
  };

  doc.setFontSize = (size: number) => {
    if (Number.isFinite(size) && size > 0) {
      state.fontSizePt = size;
    }
    return origSetFontSize(size);
  };

  doc.setTextColor = (...args: unknown[]) => {
    state.textColorHex = normalizeColorArgs(args, state.textColorHex);
    return (origSetTextColor as (...a: unknown[]) => jsPDF)(...args);
  };

  doc.setDrawColor = (...args: unknown[]) => {
    state.drawColorHex = normalizeColorArgs(args, state.drawColorHex);
    return (origSetDrawColor as (...a: unknown[]) => jsPDF)(...args);
  };

  doc.setFillColor = (...args: unknown[]) => {
    state.fillColorHex = normalizeColorArgs(args, state.fillColorHex);
    return (origSetFillColor as (...a: unknown[]) => jsPDF)(...args);
  };

  doc.setLineWidth = (width: number) => {
    if (Number.isFinite(width) && width >= 0) {
      state.lineWidthMm = width;
    }
    return origSetLineWidth(width);
  };

  doc.setProperties = (properties: Parameters<jsPDF['setProperties']>[0]) => {
    if (properties && typeof properties.title === 'string' && properties.title.trim()) {
      session.title = properties.title.trim();
    }
    return origSetProperties(properties);
  };

  doc.addPage = (...args: unknown[]) => {
    reentrancyDepth += 1;
    try {
      const ret = (origAddPage as (...a: unknown[]) => jsPDF)(...args);
      const page = createEmptyPage(doc);
      docPageIndices.push(session.pages.length);
      session.pages.push(page);
      currentLocalPageIndex = docPageIndices.length - 1;
      return ret;
    } finally {
      reentrancyDepth -= 1;
    }
  };

  doc.setPage = (pageNumber: number) => {
    reentrancyDepth += 1;
    try {
      const ret = origSetPage(pageNumber);
      const clamped = Math.max(0, Math.min(docPageIndices.length - 1, Math.floor(pageNumber) - 1));
      currentLocalPageIndex = clamped;
      return ret;
    } finally {
      reentrancyDepth -= 1;
    }
  };

  doc.text = (...args: unknown[]) => {
    const rawText = args[0];
    const x = typeof args[1] === 'number' ? args[1] : 0;
    const y = typeof args[2] === 'number' ? args[2] : 0;
    const options =
      args[3] && typeof args[3] === 'object'
        ? (args[3] as {
            align?: 'left' | 'center' | 'right' | 'justify';
            baseline?: 'alphabetic' | 'ideographic' | 'bottom' | 'top' | 'middle' | 'hanging';
            maxWidth?: number;
            lineHeightFactor?: number;
            angle?: number;
          })
        : undefined;

    if (reentrancyDepth === 0 && (!options?.angle || Math.abs(options.angle) < 1)) {
      const align = options?.align ?? 'left';
      const lineFactor =
        typeof options?.lineHeightFactor === 'number' && options.lineHeightFactor > 0
          ? options.lineHeightFactor
          : doc.getLineHeightFactor() || 1.15;
      const lineStepMm = state.fontSizePt * MM_PER_PT * lineFactor;

      let lines: string[] = [];
      if (Array.isArray(rawText)) {
        for (const entry of rawText) {
          const str = String(entry ?? '');
          if (options?.maxWidth && options.maxWidth > 0) {
            lines.push(...(doc.splitTextToSize(str, options.maxWidth) as string[]));
          } else {
            lines.push(...str.split(/\r?\n/));
          }
        }
      } else if (typeof rawText === 'string') {
        if (options?.maxWidth && options.maxWidth > 0) {
          lines = doc.splitTextToSize(rawText, options.maxWidth) as string[];
        } else {
          lines = rawText.split(/\r?\n/);
        }
      }

      // Normalize baseline offset into alphabetic baseline
      const fontHeightMm = state.fontSizePt * MM_PER_PT;
      let baselineShiftMm = 0;
      switch (options?.baseline) {
        case 'top':
          baselineShiftMm = fontHeightMm * 0.78;
          break;
        case 'hanging':
          baselineShiftMm = fontHeightMm * 0.65;
          break;
        case 'middle':
          baselineShiftMm = fontHeightMm * 0.34;
          break;
        case 'bottom':
          baselineShiftMm = -fontHeightMm * 0.16;
          break;
        default:
          baselineShiftMm = 0;
      }

      const page = getCurrentPage();
      lines.forEach((lineStr, idx) => {
        if (!lineStr) return;
        const widthMm = doc.getTextWidth(lineStr);
        let resolvedX = x;
        if (align === 'center') {
          resolvedX = x - widthMm / 2;
        } else if (align === 'right') {
          resolvedX = x - widthMm;
        }
        page.texts.push({
          kind: 'text',
          text: lineStr,
          xMm: resolvedX,
          yMm: y + baselineShiftMm + idx * lineStepMm,
          widthMm,
          fontSizePt: state.fontSizePt,
          bold: state.bold,
          italic: state.italic,
          colorHex: state.textColorHex,
          align,
          rawAnchorXMm: x,
        });
      });
    }

    reentrancyDepth += 1;
    try {
      return (origText as (...a: unknown[]) => jsPDF)(...args);
    } finally {
      reentrancyDepth -= 1;
    }
  };

  doc.line = (...args: unknown[]) => {
    const x1 = typeof args[0] === 'number' ? args[0] : 0;
    const y1 = typeof args[1] === 'number' ? args[1] : 0;
    const x2 = typeof args[2] === 'number' ? args[2] : 0;
    const y2 = typeof args[3] === 'number' ? args[3] : 0;

    if (reentrancyDepth === 0) {
      getCurrentPage().lines.push({
        kind: 'line',
        x1Mm: x1,
        y1Mm: y1,
        x2Mm: x2,
        y2Mm: y2,
        colorHex: state.drawColorHex,
        lineWidthMm: state.lineWidthMm,
      });
    }

    reentrancyDepth += 1;
    try {
      return (origLine as (...a: unknown[]) => jsPDF)(...args);
    } finally {
      reentrancyDepth -= 1;
    }
  };

  doc.lines = (...args: unknown[]) => {
    const vectors = args[0] as number[][] | undefined;
    const startX = typeof args[1] === 'number' ? args[1] : 0;
    const startY = typeof args[2] === 'number' ? args[2] : 0;
    const scale = Array.isArray(args[3]) ? (args[3] as [number, number]) : [1, 1];
    const style = normalizeRectStyle(args[4]);
    const closed = Boolean(args[5]);

    if (reentrancyDepth === 0 && Array.isArray(vectors) && style !== 'F') {
      const page = getCurrentPage();
      const sx = typeof scale[0] === 'number' ? scale[0] : 1;
      const sy = typeof scale[1] === 'number' ? scale[1] : 1;
      let cx = startX;
      let cy = startY;
      for (const seg of vectors) {
        if (Array.isArray(seg) && seg.length === 2) {
          const nx = cx + seg[0] * sx;
          const ny = cy + seg[1] * sy;
          page.lines.push({
            kind: 'line',
            x1Mm: cx,
            y1Mm: cy,
            x2Mm: nx,
            y2Mm: ny,
            colorHex: state.drawColorHex,
            lineWidthMm: state.lineWidthMm,
          });
          cx = nx;
          cy = ny;
        }
      }
      if (closed && (cx !== startX || cy !== startY)) {
        page.lines.push({
          kind: 'line',
          x1Mm: cx,
          y1Mm: cy,
          x2Mm: startX,
          y2Mm: startY,
          colorHex: state.drawColorHex,
          lineWidthMm: state.lineWidthMm,
        });
      }
    }

    reentrancyDepth += 1;
    try {
      return (origLines as (...a: unknown[]) => jsPDF)(...args);
    } finally {
      reentrancyDepth -= 1;
    }
  };

  doc.rect = (...args: unknown[]) => {
    const x = typeof args[0] === 'number' ? args[0] : 0;
    const y = typeof args[1] === 'number' ? args[1] : 0;
    const w = typeof args[2] === 'number' ? args[2] : 0;
    const h = typeof args[3] === 'number' ? args[3] : 0;
    const style = normalizeRectStyle(args[4]);

    if (reentrancyDepth === 0 && w > 0 && h > 0) {
      getCurrentPage().rects.push({
        kind: 'rect',
        xMm: x,
        yMm: y,
        widthMm: w,
        heightMm: h,
        style,
        strokeColorHex: state.drawColorHex,
        fillColorHex: state.fillColorHex,
        lineWidthMm: state.lineWidthMm,
      });
    }

    reentrancyDepth += 1;
    try {
      return (origRect as (...a: unknown[]) => jsPDF)(...args);
    } finally {
      reentrancyDepth -= 1;
    }
  };

  doc.roundedRect = (...args: unknown[]) => {
    const x = typeof args[0] === 'number' ? args[0] : 0;
    const y = typeof args[1] === 'number' ? args[1] : 0;
    const w = typeof args[2] === 'number' ? args[2] : 0;
    const h = typeof args[3] === 'number' ? args[3] : 0;
    const style = normalizeRectStyle(args[6]);

    if (reentrancyDepth === 0 && w > 0 && h > 0) {
      getCurrentPage().rects.push({
        kind: 'rect',
        xMm: x,
        yMm: y,
        widthMm: w,
        heightMm: h,
        style,
        strokeColorHex: state.drawColorHex,
        fillColorHex: state.fillColorHex,
        lineWidthMm: state.lineWidthMm,
      });
    }

    reentrancyDepth += 1;
    try {
      return (origRoundedRect as (...a: unknown[]) => jsPDF)(...args);
    } finally {
      reentrancyDepth -= 1;
    }
  };

  doc.addImage = (...args: unknown[]) => {
    if (reentrancyDepth === 0) {
      const first = args[0];
      let formatHint: string | undefined;
      let x = 0;
      let y = 0;
      let w = 0;
      let h = 0;

      if (typeof args[1] === 'string') {
        formatHint = args[1];
        x = typeof args[2] === 'number' ? args[2] : 0;
        y = typeof args[3] === 'number' ? args[3] : 0;
        w = typeof args[4] === 'number' ? args[4] : 0;
        h = typeof args[5] === 'number' ? args[5] : 0;
      } else {
        x = typeof args[1] === 'number' ? args[1] : 0;
        y = typeof args[2] === 'number' ? args[2] : 0;
        w = typeof args[3] === 'number' ? args[3] : 0;
        h = typeof args[4] === 'number' ? args[4] : 0;
      }

      if (w > 0 && h > 0) {
        const extracted = extractImagePayload(first, formatHint);
        if (extracted) {
          getCurrentPage().images.push({
            kind: 'image',
            xMm: x,
            yMm: y,
            widthMm: w,
            heightMm: h,
            format: extracted.format,
            bytes: extracted.bytes,
          });
        }
      }
    }

    reentrancyDepth += 1;
    try {
      return (origAddImage as (...a: unknown[]) => jsPDF)(...args);
    } finally {
      reentrancyDepth -= 1;
    }
  };
}
