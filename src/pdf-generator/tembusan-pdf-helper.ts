import type { jsPDF } from 'jspdf';
import { PDF_FONT_FAMILY } from './fonts/register-cambria';
import {
  OFFICIAL_DOC_BOTTOM_LIMIT_MM,
  OFFICIAL_DOC_MARGIN_TOP_MM,
  PDF_COLORS,
  toPdfSafeText,
} from './pdf-layout';

export const TEMBUSAN_POINT_INDENT_MM = 6; // ~0,6 cm (rapi & tidak terlalu jauh)

export function drawDocumentTembusanPdf(
  doc: jsPDF,
  params: {
    lines: readonly string[];
    leftX: number;
    startY: number;
    maxWidthMm: number;
    bottomLimitMm?: number;
    newPageTopY?: number;
    fontSize?: number;
    lineHeightMm?: number;
  },
): number {
  if (params.lines.length === 0) return params.startY;

  const fontSize = params.fontSize ?? 9.5;
  const lineHeightMm = params.lineHeightMm ?? 4.4;
  const bottomLimit = params.bottomLimitMm ?? OFFICIAL_DOC_BOTTOM_LIMIT_MM;
  const newPageTopY = params.newPageTopY ?? OFFICIAL_DOC_MARGIN_TOP_MM;

  let y = params.startY;
  const estimatedMinHeight = lineHeightMm * (1 + Math.min(2, params.lines.length));
  if (y + estimatedMinHeight > bottomLimit) {
    doc.addPage();
    y = newPageTopY;
  }

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(fontSize);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text('Tembusan :', params.leftX, y);
  y += lineHeightMm;

  const itemMaxW = Math.max(30, params.maxWidthMm - TEMBUSAN_POINT_INDENT_MM);
  for (const rawLine of params.lines) {
    const cleanLine = rawLine.replace(/\*\*/g, '').trim();
    if (!cleanLine) continue;
    const wrapped = doc.splitTextToSize(toPdfSafeText(cleanLine), itemMaxW) as string[];
    for (const part of wrapped) {
      if (y + lineHeightMm > bottomLimit) {
        doc.addPage();
        y = newPageTopY;
        doc.setFont(PDF_FONT_FAMILY, 'normal');
        doc.setFontSize(fontSize);
        doc.setTextColor(...PDF_COLORS.inkBlack);
      }
      doc.text(part, params.leftX + TEMBUSAN_POINT_INDENT_MM, y);
      y += lineHeightMm;
    }
  }

  return y;
}
