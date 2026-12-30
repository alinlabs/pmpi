import type { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { PMPI_QR_LOGO_DATA_URL } from './fonts/pmpi-logo-data';

export interface QrMatrixResult {
  size: number;
  get: (row: number, col: number) => boolean;
}

export function createQrMatrix(data: string): QrMatrixResult {
  const normalized = data.trim() || '-';
  const qr = QRCode.create(normalized, { errorCorrectionLevel: 'H' });
  const size = qr.modules.size;
  return {
    size,
    get: (row: number, col: number) => Boolean(qr.modules.get(row, col)),
  };
}

export interface QrCenterLogoWindow {
  matrixSize: number;
  clearRadiusModules: number;
  clearSpanModules: number;
  clearedModulesCount: number;
  totalModulesCount: number;
  clearedAreaRatio: number;
}

export function computeQrCenterLogoWindow(matrixSize: number): QrCenterLogoWindow {
  const clearRadiusModules = Math.max(3, Math.floor(matrixSize * 0.155));
  const clearSpanModules = clearRadiusModules * 2 + 1;
  const clearedModulesCount = clearSpanModules * clearSpanModules;
  const totalModulesCount = matrixSize * matrixSize;
  return {
    matrixSize,
    clearRadiusModules,
    clearSpanModules,
    clearedModulesCount,
    totalModulesCount,
    clearedAreaRatio: clearedModulesCount / totalModulesCount,
  };
}

export function drawPdfQrCode(
  doc: jsPDF,
  params: {
    data: string;
    x: number;
    y: number;
    sizeMm: number;
    quietZoneModules?: number;
    showCenterLogo?: boolean;
  },
): void {
  const matrix = createQrMatrix(params.data);
  const quiet = Math.max(0, params.quietZoneModules ?? 0);
  const totalModules = matrix.size + quiet * 2;
  const cellMm = params.sizeMm / totalModules;
  const showLogo = params.showCenterLogo ?? true;

  const midModule = (matrix.size - 1) / 2;
  const logoWindow = showLogo ? computeQrCenterLogoWindow(matrix.size) : null;
  const clearRadiusModules = logoWindow ? logoWindow.clearRadiusModules : -1;

  // Crisp QR modules without any outer card/border wrapper
  doc.setFillColor(17, 24, 39);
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
      doc.rect(
        params.x + (col + quiet) * cellMm,
        params.y + (row + quiet) * cellMm,
        cellMm + 0.03,
        cellMm + 0.03,
        'F',
      );
    }
  }

  if (logoWindow) {
    const clearSizeMm = logoWindow.clearSpanModules * cellMm;
    const clearX = params.x + (midModule - logoWindow.clearRadiusModules + quiet) * cellMm;
    const clearY = params.y + (midModule - logoWindow.clearRadiusModules + quiet) * cellMm;
    const cornerRadius = Math.min(1.6, clearSizeMm * 0.26);

    doc.setFillColor(255, 255, 255);
    doc.roundedRect(clearX, clearY, clearSizeMm, clearSizeMm, cornerRadius, cornerRadius, 'F');

    const padMm = clearSizeMm * 0.04;
    const logoSizeMm = clearSizeMm - padMm * 2;
    doc.addImage(
      PMPI_QR_LOGO_DATA_URL,
      'PNG',
      clearX + padMm,
      clearY + padMm,
      logoSizeMm,
      logoSizeMm,
    );
  }
}
