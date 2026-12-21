export interface TextareaMetricsInput {
  scrollHeight: number;
  valueLength: number;
  lineHeight: number;
  paddingY: number;
  borderY: number;
  minLines?: number;
  maxLines?: number;
}

export interface TextareaMetrics {
  heightPx: number;
  minHeightPx: number;
  maxHeightPx: number;
  overflowY: 'hidden' | 'auto';
}

export function parsePx(raw: string | null | undefined, fallback = 0): number {
  if (!raw) return fallback;
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

export function parseLineHeightPx(
  rawLineHeight: string | null | undefined,
  rawFontSize?: string | null,
): number {
  const parsed = rawLineHeight ? Number.parseFloat(rawLineHeight) : Number.NaN;
  if (Number.isFinite(parsed) && parsed > 0) {
    return parsed;
  }

  const fontSize = parsePx(rawFontSize, 14);
  return Math.max(18, Math.round(fontSize * 1.55));
}

export function computeTextareaMetrics({
  scrollHeight,
  valueLength,
  lineHeight,
  paddingY,
  borderY,
  minLines = 1,
  maxLines = 3,
}: TextareaMetricsInput): TextareaMetrics {
  const safeLineHeight = Number.isFinite(lineHeight) && lineHeight > 0 ? lineHeight : 22;
  const safePaddingY = Number.isFinite(paddingY) && paddingY >= 0 ? paddingY : 0;
  const safeBorderY = Number.isFinite(borderY) && borderY >= 0 ? borderY : 0;
  const safeMinLines = Math.max(1, Math.floor(minLines));
  const safeMaxLines = Math.max(safeMinLines, Math.floor(maxLines));

  const minHeightPx = Math.ceil(safeLineHeight * safeMinLines + safePaddingY + safeBorderY);
  const maxHeightPx = Math.ceil(safeLineHeight * safeMaxLines + safePaddingY + safeBorderY);

  if (valueLength <= 0) {
    return {
      heightPx: minHeightPx,
      minHeightPx,
      maxHeightPx,
      overflowY: 'hidden',
    };
  }

  const desiredHeightPx = Math.ceil(Math.max(0, scrollHeight) + safeBorderY);
  const heightPx = Math.min(maxHeightPx, Math.max(minHeightPx, desiredHeightPx));
  const overflowY = desiredHeightPx > maxHeightPx + 1 ? 'auto' : 'hidden';

  return {
    heightPx,
    minHeightPx,
    maxHeightPx,
    overflowY,
  };
}

export function syncTextareaHeight(
  el: HTMLTextAreaElement,
  minLines = 1,
  maxLines = 3,
): TextareaMetrics {
  const computed = window.getComputedStyle(el);
  const lineHeight = parseLineHeightPx(computed.lineHeight, computed.fontSize);
  const paddingY = parsePx(computed.paddingTop) + parsePx(computed.paddingBottom);
  const borderY = parsePx(computed.borderTopWidth) + parsePx(computed.borderBottomWidth);
  const valueLength = el.value.length;

  const baseMetrics = computeTextareaMetrics({
    scrollHeight: 0,
    valueLength: 0,
    lineHeight,
    paddingY,
    borderY,
    minLines,
    maxLines,
  });

  if (valueLength <= 0) {
    el.style.minHeight = `${baseMetrics.minHeightPx}px`;
    el.style.maxHeight = `${baseMetrics.maxHeightPx}px`;
    el.style.height = `${baseMetrics.minHeightPx}px`;
    el.style.overflowY = 'hidden';
    return baseMetrics;
  }

  const prevScrollTop = el.scrollTop;
  el.style.minHeight = '0px';
  el.style.maxHeight = 'none';
  el.style.height = `${baseMetrics.minHeightPx}px`;
  el.style.overflowY = 'hidden';

  const scrollHeight = el.scrollHeight;
  const metrics = computeTextareaMetrics({
    scrollHeight,
    valueLength,
    lineHeight,
    paddingY,
    borderY,
    minLines,
    maxLines,
  });

  el.style.minHeight = `${metrics.minHeightPx}px`;
  el.style.maxHeight = `${metrics.maxHeightPx}px`;
  el.style.height = `${metrics.heightPx}px`;
  el.style.overflowY = metrics.overflowY;

  if (metrics.overflowY === 'auto') {
    el.scrollTop = prevScrollTop;
  }

  return metrics;
}
