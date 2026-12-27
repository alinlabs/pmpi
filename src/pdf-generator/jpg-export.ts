import type * as pdfjsLib from 'pdfjs-dist';

export const JPG_EXPORT_SCALE = 2.2;
export const JPG_EXPORT_QUALITY = 0.9;
export const JPG_EXPORT_MIME = 'image/jpeg';

export interface ExportedJpgPageFile {
  blob: Blob;
  filename: string;
  pageNumber: number;
  totalPages: number;
}

/**
 * Derives a clean .jpg filename from a PDF filename.
 * Single-page documents keep `<name>.jpg`; multi-page documents append `-hal-<n>`.
 */
export function buildJpgFilename(
  pdfFilename: string,
  pageNumber = 1,
  totalPages = 1,
): string {
  const trimmed = pdfFilename.trim();
  const baseName = trimmed.replace(/\.pdf$/i, '').trim() || 'dokumen';
  if (totalPages > 1) {
    return `${baseName}-hal-${pageNumber}.jpg`;
  }
  return `${baseName}.jpg`;
}

function canvasToJpgBlob(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
          return;
        }
        reject(new Error('Gagal mengonversi halaman dokumen ke gambar JPG.'));
      },
      JPG_EXPORT_MIME,
      quality,
    );
  });
}

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function renderPdfDocToJpgFiles(
  pdfDoc: pdfjsLib.PDFDocumentProxy,
  pdfFilename: string,
  options?: {
    scale?: number;
    quality?: number;
    multiPageDelayMs?: number;
    onPageReady?: (file: ExportedJpgPageFile) => void;
  },
): Promise<ExportedJpgPageFile[]> {
  if (typeof document === 'undefined') {
    throw new Error('Ekspor JPG hanya tersedia pada browser.');
  }

  const scale = options?.scale ?? JPG_EXPORT_SCALE;
  const quality = options?.quality ?? JPG_EXPORT_QUALITY;
  const multiPageDelayMs = options?.multiPageDelayMs ?? 140;
  const totalPages = pdfDoc.numPages;
  const files: ExportedJpgPageFile[] = [];

  for (let pageNumber = 1; pageNumber <= totalPages; pageNumber++) {
    const page = await pdfDoc.getPage(pageNumber);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context tidak tersedia untuk ekspor JPG.');
    }

    // JPEG has no alpha channel; paint white paper background first.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvas,
      canvasContext: ctx,
      viewport,
    }).promise;

    const blob = await canvasToJpgBlob(canvas, quality);
    canvas.width = 0;
    canvas.height = 0;

    const file: ExportedJpgPageFile = {
      blob,
      filename: buildJpgFilename(pdfFilename, pageNumber, totalPages),
      pageNumber,
      totalPages,
    };
    files.push(file);
    options?.onPageReady?.(file);

    if (pageNumber < totalPages && multiPageDelayMs > 0) {
      await delayMs(multiPageDelayMs);
    }
  }

  return files;
}
