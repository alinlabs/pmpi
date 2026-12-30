import type { jsPDF } from 'jspdf';
import {
  DEFAULT_DOCUMENT_FONT_FAMILY,
  type DocumentFontFamily,
} from '../../data/schemas/document-detail-schemas';
import { ARIAL_FONT_BASE64 } from './arial-font-data';
import { CAMBRIA_FONT_BASE64 } from './cambria-font-data';
import { INTER_FONT_BASE64 } from './inter-font-data';
import { PLUS_JAKARTA_SANS_FONT_BASE64 } from './plus-jakarta-sans-font-data';
import { SANS_NARROW_FONT_BASE64 } from './sans-narrow-font-data';
import { attachDocxCaptureIfActive } from '../docx-capture';

export const PDF_FONT_FAMILY = 'Cambria';
const SANS_NARROW_PDF_FONT_NAME = 'ArialNarrow';
const ARIAL_PDF_FONT_NAME = 'ArialEmbedded';
const PLUS_JAKARTA_SANS_PDF_FONT_NAME = 'PlusJakartaSans';
const INTER_PDF_FONT_NAME = 'InterEmbedded';

const CAMBRIA_FONT_FILES = [
  {
    vfsName: 'Cambria-Regular.ttf',
    style: 'normal',
    base64: CAMBRIA_FONT_BASE64.regular,
  },
  {
    vfsName: 'Cambria-Bold.ttf',
    style: 'bold',
    base64: CAMBRIA_FONT_BASE64.bold,
  },
  {
    vfsName: 'Cambria-Italic.ttf',
    style: 'italic',
    base64: CAMBRIA_FONT_BASE64.italic,
  },
  {
    vfsName: 'Cambria-BoldItalic.ttf',
    style: 'bolditalic',
    base64: CAMBRIA_FONT_BASE64.bolditalic,
  },
] as const;

const SANS_NARROW_FONT_FILES = [
  {
    vfsName: 'LiberationSansNarrow-Regular.ttf',
    style: 'normal',
    base64: SANS_NARROW_FONT_BASE64.regular,
  },
  {
    vfsName: 'LiberationSansNarrow-Bold.ttf',
    style: 'bold',
    base64: SANS_NARROW_FONT_BASE64.bold,
  },
  {
    vfsName: 'LiberationSansNarrow-Italic.ttf',
    style: 'italic',
    base64: SANS_NARROW_FONT_BASE64.italic,
  },
  {
    vfsName: 'LiberationSansNarrow-BoldItalic.ttf',
    style: 'bolditalic',
    base64: SANS_NARROW_FONT_BASE64.bolditalic,
  },
] as const;

const ARIAL_FONT_FILES = [
  {
    vfsName: 'Arial-LiberationSans-Regular.ttf',
    style: 'normal',
    base64: ARIAL_FONT_BASE64.regular,
  },
  {
    vfsName: 'Arial-LiberationSans-Bold.ttf',
    style: 'bold',
    base64: ARIAL_FONT_BASE64.bold,
  },
  {
    vfsName: 'Arial-LiberationSans-Italic.ttf',
    style: 'italic',
    base64: ARIAL_FONT_BASE64.italic,
  },
  {
    vfsName: 'Arial-LiberationSans-BoldItalic.ttf',
    style: 'bolditalic',
    base64: ARIAL_FONT_BASE64.bolditalic,
  },
] as const;

const PLUS_JAKARTA_SANS_FONT_FILES = [
  {
    vfsName: 'PlusJakartaSans-Regular.ttf',
    style: 'normal',
    base64: PLUS_JAKARTA_SANS_FONT_BASE64.regular,
  },
  {
    vfsName: 'PlusJakartaSans-Bold.ttf',
    style: 'bold',
    base64: PLUS_JAKARTA_SANS_FONT_BASE64.bold,
  },
  {
    vfsName: 'PlusJakartaSans-Italic.ttf',
    style: 'italic',
    base64: PLUS_JAKARTA_SANS_FONT_BASE64.italic,
  },
  {
    vfsName: 'PlusJakartaSans-BoldItalic.ttf',
    style: 'bolditalic',
    base64: PLUS_JAKARTA_SANS_FONT_BASE64.bolditalic,
  },
] as const;

const INTER_FONT_FILES = [
  {
    vfsName: 'Inter-Regular.ttf',
    style: 'normal',
    base64: INTER_FONT_BASE64.regular,
  },
  {
    vfsName: 'Inter-Bold.ttf',
    style: 'bold',
    base64: INTER_FONT_BASE64.bold,
  },
  {
    vfsName: 'Inter-Italic.ttf',
    style: 'italic',
    base64: INTER_FONT_BASE64.italic,
  },
  {
    vfsName: 'Inter-BoldItalic.ttf',
    style: 'bolditalic',
    base64: INTER_FONT_BASE64.bolditalic,
  },
] as const;

let activeDocumentFont: DocumentFontFamily = DEFAULT_DOCUMENT_FONT_FAMILY;
const patchedDocs = new WeakSet<jsPDF>();

export function getActivePdfFontFamily(): DocumentFontFamily {
  return activeDocumentFont;
}

export function withPdfFontFamily<T>(
  fontFamily: DocumentFontFamily | undefined,
  fn: () => T,
): T {
  const previous = activeDocumentFont;
  activeDocumentFont = fontFamily ?? DEFAULT_DOCUMENT_FONT_FAMILY;
  try {
    return fn();
  } finally {
    activeDocumentFont = previous;
  }
}

function registerFontFiles(
  doc: jsPDF,
  fontName: string,
  files: ReadonlyArray<{ vfsName: string; style: string; base64: string }>,
): void {
  const fontList = doc.getFontList() as Record<string, unknown>;
  if (!fontList[fontName]) {
    for (const font of files) {
      if (!doc.existsFileInVFS(font.vfsName)) {
        doc.addFileToVFS(font.vfsName, font.base64);
      }
      doc.addFont(font.vfsName, fontName, font.style);
    }
  }
}

function installCambriaAlias(doc: jsPDF, mappedFontName: string): void {
  if (!patchedDocs.has(doc)) {
    patchedDocs.add(doc);
    const originalSetFont = doc.setFont.bind(doc);
    const originalGetFontList = doc.getFontList.bind(doc);

    doc.getFontList = () => {
      const list = originalGetFontList() as Record<string, string[]>;
      if (!list[PDF_FONT_FAMILY]) {
        return {
          ...list,
          [PDF_FONT_FAMILY]: ['normal', 'bold', 'italic', 'bolditalic'],
        };
      }
      return list;
    };

    doc.setFont = (fontName: string, fontStyle?: string, fontWeight?: string | number) => {
      const normalized = fontName?.trim().toLowerCase();
      const target =
        !normalized || normalized === PDF_FONT_FAMILY.toLowerCase()
          ? mappedFontName
          : fontName;
      return originalSetFont(target, fontStyle, fontWeight);
    };
  }

  doc.setFont(mappedFontName, 'normal');
}

export function registerCambriaFonts(
  doc: jsPDF,
  fontOverride?: DocumentFontFamily,
): void {
  const targetFont = fontOverride ?? activeDocumentFont;

  if (targetFont === 'cambria') {
    registerFontFiles(doc, PDF_FONT_FAMILY, CAMBRIA_FONT_FILES);
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    attachDocxCaptureIfActive(doc);
    return;
  }

  if (targetFont === 'sans-narrow') {
    registerFontFiles(doc, SANS_NARROW_PDF_FONT_NAME, SANS_NARROW_FONT_FILES);
    installCambriaAlias(doc, SANS_NARROW_PDF_FONT_NAME);
    attachDocxCaptureIfActive(doc);
    return;
  }

  if (targetFont === 'arial') {
    registerFontFiles(doc, ARIAL_PDF_FONT_NAME, ARIAL_FONT_FILES);
    installCambriaAlias(doc, ARIAL_PDF_FONT_NAME);
    attachDocxCaptureIfActive(doc);
    return;
  }

  if (targetFont === 'plus-jakarta-sans') {
    registerFontFiles(doc, PLUS_JAKARTA_SANS_PDF_FONT_NAME, PLUS_JAKARTA_SANS_FONT_FILES);
    installCambriaAlias(doc, PLUS_JAKARTA_SANS_PDF_FONT_NAME);
    attachDocxCaptureIfActive(doc);
    return;
  }

  if (targetFont === 'inter') {
    registerFontFiles(doc, INTER_PDF_FONT_NAME, INTER_FONT_FILES);
    installCambriaAlias(doc, INTER_PDF_FONT_NAME);
    attachDocxCaptureIfActive(doc);
    return;
  }

  // Standard built-in PDF fonts: times (Times New Roman), helvetica (distinct from embedded Arial TTF), courier (Courier New)
  installCambriaAlias(doc, targetFont);
  attachDocxCaptureIfActive(doc);
}
