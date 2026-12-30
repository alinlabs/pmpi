import type { jsPDF } from 'jspdf';
import type { LetterheadTemplateId } from '../features/settings/letterhead-templates';

export type PdfHeaderLineStyle = 'single' | 'double';

export interface PdfChromeOptions {
  showHeaderKop: boolean;
  headerKopTemplate: LetterheadTemplateId;
  showHeaderLine: boolean;
  headerLineStyle: PdfHeaderLineStyle;
  showFooter: boolean;
  showFooterLine: boolean;
}

export const DEFAULT_PDF_CHROME_OPTIONS: PdfChromeOptions = {
  showHeaderKop: true,
  headerKopTemplate: 'default',
  showHeaderLine: true,
  headerLineStyle: 'double',
  showFooter: true,
  showFooterLine: true,
};

/** Baseline offset from header ruleY to a centered/left document title (~1 blank line below double rule). */
export const PDF_HEADER_TITLE_GAP_MM = 11.4;

/** Offset from header ruleY to the start of body/table content when title sits above the rule. */
export const PDF_HEADER_CONTENT_GAP_MM = 8.5;

let activeChromeOptions: PdfChromeOptions = { ...DEFAULT_PDF_CHROME_OPTIONS };

export function getActivePdfChromeOptions(): PdfChromeOptions {
  return activeChromeOptions;
}

export function withPdfChromeOptions<T>(
  options: Partial<PdfChromeOptions> | undefined,
  fn: () => T,
): T {
  const previous = activeChromeOptions;
  activeChromeOptions = {
    showHeaderKop: options?.showHeaderKop ?? DEFAULT_PDF_CHROME_OPTIONS.showHeaderKop,
    headerKopTemplate:
      options?.headerKopTemplate ?? DEFAULT_PDF_CHROME_OPTIONS.headerKopTemplate,
    showHeaderLine: options?.showHeaderLine ?? DEFAULT_PDF_CHROME_OPTIONS.showHeaderLine,
    headerLineStyle: options?.headerLineStyle ?? DEFAULT_PDF_CHROME_OPTIONS.headerLineStyle,
    showFooter: options?.showFooter ?? DEFAULT_PDF_CHROME_OPTIONS.showFooter,
    showFooterLine: options?.showFooterLine ?? DEFAULT_PDF_CHROME_OPTIONS.showFooterLine,
  };
  try {
    return fn();
  } finally {
    activeChromeOptions = previous;
  }
}

export function drawConfiguredHeaderRule(
  doc: jsPDF,
  x1: number,
  y: number,
  x2: number,
  options?: {
    primaryColor?: [number, number, number];
    secondaryColor?: [number, number, number];
    primaryWidth?: number;
    secondaryWidth?: number;
    gapMm?: number;
  },
): void {
  const chrome = getActivePdfChromeOptions();
  if (!chrome.showHeaderLine) {
    return;
  }

  const primaryColor = options?.primaryColor ?? [0, 0, 0];
  const secondaryColor = options?.secondaryColor ?? primaryColor;
  const primaryWidth = options?.primaryWidth ?? 0.5;
  const secondaryWidth = options?.secondaryWidth ?? 0.22;
  const gapMm = options?.gapMm ?? 0.9;

  doc.setDrawColor(...primaryColor);
  doc.setLineWidth(primaryWidth);
  doc.line(x1, y, x2, y);

  if (chrome.headerLineStyle === 'double') {
    doc.setDrawColor(...secondaryColor);
    doc.setLineWidth(secondaryWidth);
    doc.line(x1, y + gapMm, x2, y + gapMm);
  }
}

export function drawConfiguredFooterRule(
  doc: jsPDF,
  x1: number,
  y: number,
  x2: number,
  color: [number, number, number] = [209, 213, 219],
  lineWidth = 0.25,
): void {
  const chrome = getActivePdfChromeOptions();
  if (!chrome.showFooterLine) {
    return;
  }

  doc.setDrawColor(...color);
  doc.setLineWidth(lineWidth);
  doc.line(x1, y, x2, y);
}
