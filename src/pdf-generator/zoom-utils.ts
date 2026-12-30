export const MIN_PDF_ZOOM_PERCENT = 50;
export const MAX_PDF_ZOOM_PERCENT = 150;
export const PDF_ZOOM_PRESET_PERCENTS = [50, 75, 100, 125, 150] as const;

export function clampPdfZoomPercent(value: number): number {
  if (!Number.isFinite(value)) return 100;
  return Math.max(
    MIN_PDF_ZOOM_PERCENT,
    Math.min(MAX_PDF_ZOOM_PERCENT, Math.round(value)),
  );
}

export function zoomRatioToPercent(ratio: number): number {
  return clampPdfZoomPercent(ratio * 100);
}

export function zoomPercentToRatio(percent: number): number {
  return clampPdfZoomPercent(percent) / 100;
}

export function parsePdfZoomInput(rawText: string): number | null {
  const digits = rawText.replace(/[^\d]/g, '');
  if (!digits) return null;
  const parsed = Number.parseInt(digits, 10);
  if (!Number.isFinite(parsed)) return null;
  return clampPdfZoomPercent(parsed);
}

export function stepPdfZoomPercent(currentPercent: number, direction: -1 | 1): number {
  const clamped = clampPdfZoomPercent(currentPercent);
  if (direction === -1) {
    for (let i = PDF_ZOOM_PRESET_PERCENTS.length - 1; i >= 0; i--) {
      if (PDF_ZOOM_PRESET_PERCENTS[i] < clamped) {
        return PDF_ZOOM_PRESET_PERCENTS[i];
      }
    }
    return MIN_PDF_ZOOM_PERCENT;
  }

  for (let i = 0; i < PDF_ZOOM_PRESET_PERCENTS.length; i++) {
    if (PDF_ZOOM_PRESET_PERCENTS[i] > clamped) {
      return PDF_ZOOM_PRESET_PERCENTS[i];
    }
  }
  return MAX_PDF_ZOOM_PERCENT;
}
