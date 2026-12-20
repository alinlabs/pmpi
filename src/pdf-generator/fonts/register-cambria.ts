import type { jsPDF } from 'jspdf';
import { CAMBRIA_FONT_BASE64 } from './cambria-font-data';

export const PDF_FONT_FAMILY = 'Cambria';

const FONT_FILES = [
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

export function registerCambriaFonts(doc: jsPDF): void {
  const fontList = doc.getFontList() as Record<string, unknown>;
  if (!fontList[PDF_FONT_FAMILY]) {
    for (const font of FONT_FILES) {
      if (!doc.existsFileInVFS(font.vfsName)) {
        doc.addFileToVFS(font.vfsName, font.base64);
      }
      doc.addFont(font.vfsName, PDF_FONT_FAMILY, font.style);
    }
  }
  doc.setFont(PDF_FONT_FAMILY, 'normal');
}
