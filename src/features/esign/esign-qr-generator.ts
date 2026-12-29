import { PMPI_QR_LOGO_DATA_URL } from '../../pdf-generator/fonts/pmpi-logo-data';
import {
  computeQrCenterLogoWindow,
  createQrMatrix,
} from '../../pdf-generator/qr-code-helper';
import type { ProcessedSignatureImage } from '../documents/employee-signature-store';

let cachedLogoImagePromise: Promise<HTMLImageElement | null> | null = null;

function loadCenterLogoImage(): Promise<HTMLImageElement | null> {
  if (typeof Image === 'undefined') {
    return Promise.resolve(null);
  }
  if (!cachedLogoImagePromise) {
    cachedLogoImagePromise = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = PMPI_QR_LOGO_DATA_URL;
    });
  }
  return cachedLogoImagePromise;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

/**
 * Generates a high-DPI PNG data URL QR code with the official PMPI logo centered inside.
 * Reuses Level-H error correction and the exact same center-window ratio as PDF QR codes
 * so scanners read reliably on both screen and print.
 */
export async function generateBrandedQrSignaturePng(
  data: string,
  options?: {
    sizePx?: number;
    quietZoneModules?: number;
    showCenterLogo?: boolean;
  },
): Promise<ProcessedSignatureImage> {
  const sizePx = Math.max(256, Math.min(1024, Math.round(options?.sizePx ?? 512)));
  const quiet = Math.max(0, options?.quietZoneModules ?? 2);
  const showLogo = options?.showCenterLogo ?? true;

  const matrix = createQrMatrix(data);
  const totalModules = matrix.size + quiet * 2;
  const cellPx = sizePx / totalModules;
  const midModule = (matrix.size - 1) / 2;
  const logoWindow = showLogo ? computeQrCenterLogoWindow(matrix.size) : null;
  const clearRadiusModules = logoWindow ? logoWindow.clearRadiusModules : -1;

  const canvas = document.createElement('canvas');
  canvas.width = sizePx;
  canvas.height = sizePx;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas tidak tersedia untuk membuat QR Code.');
  }

  // Crisp pure white background for reliable scanning in print & preview
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sizePx, sizePx);

  ctx.fillStyle = '#111827';
  for (let row = 0; row < matrix.size; row += 1) {
    for (let col = 0; col < matrix.size; col += 1) {
      if (!matrix.get(row, col)) continue;
      if (
        showLogo &&
        Math.abs(row - midModule) <= clearRadiusModules &&
        Math.abs(col - midModule) <= clearRadiusModules
      ) {
        continue;
      }
      const x = Math.floor((col + quiet) * cellPx);
      const y = Math.floor((row + quiet) * cellPx);
      const w = Math.ceil((col + quiet + 1) * cellPx) - x;
      const h = Math.ceil((row + quiet + 1) * cellPx) - y;
      ctx.fillRect(x, y, w, h);
    }
  }

  if (logoWindow) {
    const clearSizePx = logoWindow.clearSpanModules * cellPx;
    const clearX = (midModule - logoWindow.clearRadiusModules + quiet) * cellPx;
    const clearY = (midModule - logoWindow.clearRadiusModules + quiet) * cellPx;
    const radius = Math.min(clearSizePx * 0.24, 18);

    ctx.fillStyle = '#ffffff';
    drawRoundedRectPath(ctx, clearX, clearY, clearSizePx, clearSizePx, radius);
    ctx.fill();

    const logoImg = await loadCenterLogoImage();
    if (logoImg) {
      const padPx = clearSizePx * 0.08;
      const innerSize = clearSizePx - padPx * 2;
      const naturalW = logoImg.naturalWidth || 1;
      const naturalH = logoImg.naturalHeight || 1;
      const scale = Math.min(innerSize / naturalW, innerSize / naturalH);
      const drawW = naturalW * scale;
      const drawH = naturalH * scale;
      const drawX = clearX + (clearSizePx - drawW) / 2;
      const drawY = clearY + (clearSizePx - drawH) / 2;
      ctx.drawImage(logoImg, drawX, drawY, drawW, drawH);
    }
  }

  const dataUrl = canvas.toDataURL('image/png');
  return {
    dataUrl,
    width: sizePx,
    height: sizePx,
  };
}
