import { PDFDocument } from 'pdf-lib';
import type {
  DocumentPaperSize,
  DocumentPrintSettings,
} from '../features/settings/document-print-settings';

const MM_TO_PT = 72 / 25.4;

export const PAPER_SIZE_DIMENSIONS_MM: Readonly<
  Record<DocumentPaperSize, { widthMm: number; heightMm: number }>
> = {
  A4: { widthMm: 210, heightMm: 297 },
  F4: { widthMm: 215, heightMm: 330 },
  Letter: { widthMm: 215.9, heightMm: 279.4 },
  Legal: { widthMm: 215.9, heightMm: 355.6 },
};

export function needsPageLayoutTransform(
  settings: Pick<DocumentPrintSettings, 'paperSize' | 'marginMode'>,
): boolean {
  return settings.paperSize !== 'A4' || settings.marginMode === 'custom';
}

export interface ComputedPagePlacement {
  targetWidthPt: number;
  targetHeightPt: number;
  drawXPt: number;
  drawYPt: number;
  drawWidthPt: number;
  drawHeightPt: number;
  scale: number;
}

export function computePageLayoutPlacement(params: {
  sourceWidthPt: number;
  sourceHeightPt: number;
  settings: Pick<DocumentPrintSettings, 'paperSize' | 'marginMode' | 'marginsMm'>;
}): ComputedPagePlacement {
  const { sourceWidthPt, sourceHeightPt, settings } = params;
  const baseDims = PAPER_SIZE_DIMENSIONS_MM[settings.paperSize];
  const isLandscape = sourceWidthPt > sourceHeightPt;

  const targetWidthMm = isLandscape ? baseDims.heightMm : baseDims.widthMm;
  const targetHeightMm = isLandscape ? baseDims.widthMm : baseDims.heightMm;

  const targetWidthPt = targetWidthMm * MM_TO_PT;
  const targetHeightPt = targetHeightMm * MM_TO_PT;

  const marginLeftPt = settings.marginMode === 'custom' ? settings.marginsMm.left * MM_TO_PT : 0;
  const marginRightPt = settings.marginMode === 'custom' ? settings.marginsMm.right * MM_TO_PT : 0;
  const marginTopPt = settings.marginMode === 'custom' ? settings.marginsMm.top * MM_TO_PT : 0;
  const marginBottomPt =
    settings.marginMode === 'custom' ? settings.marginsMm.bottom * MM_TO_PT : 0;

  const availableW = Math.max(1, targetWidthPt - marginLeftPt - marginRightPt);
  const availableH = Math.max(1, targetHeightPt - marginTopPt - marginBottomPt);

  const scale = Math.min(availableW / Math.max(1, sourceWidthPt), availableH / Math.max(1, sourceHeightPt));
  const drawWidthPt = sourceWidthPt * scale;
  const drawHeightPt = sourceHeightPt * scale;

  // Center horizontally within available margin box and align to top margin for natural document flow
  const drawXPt = marginLeftPt + (availableW - drawWidthPt) / 2;
  const drawYPt = targetHeightPt - marginTopPt - drawHeightPt;

  return {
    targetWidthPt,
    targetHeightPt,
    drawXPt,
    drawYPt,
    drawWidthPt,
    drawHeightPt,
    scale,
  };
}

export async function applyPdfPageLayoutTransform(
  bytes: Uint8Array,
  settings: Pick<DocumentPrintSettings, 'paperSize' | 'marginMode' | 'marginsMm'>,
): Promise<Uint8Array> {
  if (!needsPageLayoutTransform(settings)) {
    return bytes;
  }

  const srcDoc = await PDFDocument.load(bytes);
  const outDoc = await PDFDocument.create();

  const title = srcDoc.getTitle();
  if (title) outDoc.setTitle(title);
  const author = srcDoc.getAuthor();
  if (author) outDoc.setAuthor(author);
  const subject = srcDoc.getSubject();
  if (subject) outDoc.setSubject(subject);
  const creator = srcDoc.getCreator();
  if (creator) outDoc.setCreator(creator);

  const pageIndices = srcDoc.getPageIndices();
  for (const index of pageIndices) {
    const srcPage = srcDoc.getPage(index);
    const { width: sourceWidthPt, height: sourceHeightPt } = srcPage.getSize();
    const placement = computePageLayoutPlacement({
      sourceWidthPt,
      sourceHeightPt,
      settings,
    });

    const embedded = await outDoc.embedPage(srcPage);
    const outPage = outDoc.addPage([placement.targetWidthPt, placement.targetHeightPt]);
    outPage.drawPage(embedded, {
      x: placement.drawXPt,
      y: placement.drawYPt,
      width: placement.drawWidthPt,
      height: placement.drawHeightPt,
    });
  }

  return outDoc.save();
}
