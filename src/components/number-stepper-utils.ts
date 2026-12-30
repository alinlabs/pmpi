export interface IntegerStepperBounds {
  min: number;
  max: number;
  step?: number;
}

export function sanitizeIntegerStepperInput(rawValue: string): string {
  return rawValue.replace(/\D+/g, '');
}

export function parseIntegerStepperValue(rawValue: string): number | null {
  const trimmed = rawValue.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function canStepIntegerValue(
  rawValue: string,
  delta: -1 | 1,
  bounds: IntegerStepperBounds,
): boolean {
  const parsed = parseIntegerStepperValue(rawValue);
  if (parsed === null) {
    return delta > 0;
  }
  return delta > 0 ? parsed < bounds.max : parsed > bounds.min;
}

export function stepIntegerValue(
  rawValue: string,
  delta: -1 | 1,
  bounds: IntegerStepperBounds,
): string {
  const step = bounds.step ?? 1;
  const parsed = parseIntegerStepperValue(rawValue);
  if (parsed === null) {
    return delta > 0 ? String(bounds.min) : rawValue;
  }
  const next = parsed + delta * step;
  const clamped = Math.min(bounds.max, Math.max(bounds.min, next));
  return String(clamped);
}
