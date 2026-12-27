export type SignaturePenType = 'ballpoint' | 'fountain';

export interface StrokePoint {
  x: number;
  y: number;
  time: number;
  /** Normalized stylus/pointer pressure (0..1) when reported by the device. */
  pressure?: number;
}

export type SignatureStrokeMode = 'draw' | 'erase';

export interface SignatureStroke {
  penType: SignaturePenType;
  mode?: SignatureStrokeMode;
  thickness: number;
  points: StrokePoint[];
}

export interface PenThicknessConfig {
  label: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
}

export const PEN_THICKNESS_CONFIG: Record<SignaturePenType, PenThicknessConfig> = {
  ballpoint: {
    label: 'Ballpoint',
    min: 1,
    max: 10,
    step: 0.5,
    defaultValue: 2.5,
  },
  fountain: {
    label: 'Fountain Pen',
    min: 1.5,
    max: 12,
    step: 0.5,
    defaultValue: 4,
  },
};

export const ERASER_THICKNESS_CONFIG: PenThicknessConfig = {
  label: 'Penghapus',
  min: 6,
  max: 44,
  step: 2,
  defaultValue: 18,
};

export const SIGNATURE_INK_COLOR = '#0f172a';

export function clampPenThickness(penType: SignaturePenType, value: number): number {
  const cfg = PEN_THICKNESS_CONFIG[penType];
  if (!Number.isFinite(value)) return cfg.defaultValue;
  const clamped = Math.min(cfg.max, Math.max(cfg.min, value));
  return Math.round(clamped / cfg.step) * cfg.step;
}

export function clampEraserThickness(value: number): number {
  const cfg = ERASER_THICKNESS_CONFIG;
  if (!Number.isFinite(value)) return cfg.defaultValue;
  const clamped = Math.min(cfg.max, Math.max(cfg.min, value));
  return Math.round(clamped / cfg.step) * cfg.step;
}

export function computeStrokeVelocity(prev: StrokePoint, next: StrokePoint): number {
  const dx = next.x - prev.x;
  const dy = next.y - prev.y;
  const distance = Math.hypot(dx, dy);
  const dt = next.time - prev.time;
  if (dt <= 0) return 0;
  return Math.min(6, distance / dt);
}

/**
 * Computes stroke width for a segment based on pen type, base thickness,
 * stroke speed, and optional stylus pressure.
 *
 * - Ballpoint: consistent uniform ink width (slight +/-5% feel only with real stylus pressure).
 * - Fountain pen: calligraphic tapering (slow / firm -> thicker, fast -> crisp hairline).
 */
export function computeStrokeSegmentWidth(params: {
  penType: SignaturePenType;
  baseThickness: number;
  velocity: number;
  pressure?: number;
  prevWidth?: number;
}): number {
  const { penType, velocity, pressure, prevWidth } = params;
  const base = clampPenThickness(penType, params.baseThickness);

  if (penType === 'ballpoint') {
    if (pressure !== undefined && pressure > 0 && pressure !== 0.5) {
      const pressureFactor = 0.9 + Math.min(1, pressure) * 0.2;
      return Math.max(0.75, base * pressureFactor);
    }
    return base;
  }

  // Fountain pen: velocity-sensitive + subtle pressure bias + smoothing
  const speed = Math.max(0, Math.min(3, velocity));
  const speedFactor = 1.28 - (speed / 3) * 0.9; // 1.28 (slow) -> 0.38 (fast)
  const hasRealPressure = pressure !== undefined && pressure > 0 && pressure !== 0.5;
  const pressureFactor = hasRealPressure
    ? 0.72 + Math.min(1, pressure) * 0.58
    : 1;

  const target = Math.max(
    base * 0.32,
    Math.min(base * 1.48, base * speedFactor * pressureFactor),
  );

  if (prevWidth === undefined || !Number.isFinite(prevWidth)) {
    return target;
  }
  return prevWidth * 0.65 + target * 0.35;
}

/**
 * Draws a single stroke onto a 2D canvas context.
 * Uses crisp rounded strokes for ballpoint and angled-nib interpolated dabs
 * for fountain pen so curves stay velvety smooth at any thickness.
 */
export function drawSignatureStroke(
  ctx: CanvasRenderingContext2D,
  stroke: SignatureStroke,
  color: string = SIGNATURE_INK_COLOR,
): void {
  const { points, penType, mode = 'draw' } = stroke;
  if (points.length === 0) return;

  if (mode === 'erase') {
    const eraserSize = clampEraserThickness(stroke.thickness);
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000000';
    ctx.strokeStyle = '#000000';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (points.length === 1) {
      const p = points[0];
      ctx.beginPath();
      ctx.arc(p.x, p.y, eraserSize * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    ctx.lineWidth = eraserSize;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    if (points.length === 2) {
      ctx.lineTo(points[1].x, points[1].y);
    } else {
      for (let i = 1; i < points.length - 1; i += 1) {
        const current = points[i];
        const next = points[i + 1];
        const midX = (current.x + next.x) / 2;
        const midY = (current.y + next.y) / 2;
        ctx.quadraticCurveTo(current.x, current.y, midX, midY);
      }
      const last = points[points.length - 1];
      ctx.lineTo(last.x, last.y);
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  const baseThickness = clampPenThickness(penType, stroke.thickness);
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (points.length === 1) {
    const p = points[0];
    ctx.beginPath();
    if (penType === 'fountain') {
      // Slight calligraphic nib dot angled ~32 deg
      ctx.ellipse(p.x, p.y, baseThickness * 0.62, baseThickness * 0.36, -0.56, 0, Math.PI * 2);
    } else {
      ctx.arc(p.x, p.y, baseThickness * 0.5, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.restore();
    return;
  }

  if (penType === 'ballpoint') {
    ctx.lineWidth = baseThickness;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    if (points.length === 2) {
      ctx.lineTo(points[1].x, points[1].y);
    } else {
      for (let i = 1; i < points.length - 1; i += 1) {
        const current = points[i];
        const next = points[i + 1];
        const midX = (current.x + next.x) / 2;
        const midY = (current.y + next.y) / 2;
        ctx.quadraticCurveTo(current.x, current.y, midX, midY);
      }
      const last = points[points.length - 1];
      ctx.lineTo(last.x, last.y);
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Fountain pen rendering: angled calligraphic nib interpolation along segments
  // Angle ratio biases down-strokes slightly thicker and horizontal/up-right hairlines finer.
  const nibAngle = -Math.PI / 5.5; // ~-32.7 deg
  const nibCos = Math.cos(nibAngle);
  const nibSin = Math.sin(nibAngle);

  let prevWidth = computeStrokeSegmentWidth({
    penType: 'fountain',
    baseThickness,
    velocity: 0,
    pressure: points[0].pressure,
  });

  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    const dx = curr.x - prev.x;
    const dy = curr.y - prev.y;
    const dist = Math.hypot(dx, dy);
    const velocity = computeStrokeVelocity(prev, curr);

    // Subtle directional nib modulation (down-right thicker than diagonal up-right)
    let angleFactor = 1;
    if (dist > 0.01) {
      const ux = dx / dist;
      const uy = dy / dist;
      const alongNib = Math.abs(ux * nibCos + uy * nibSin);
      angleFactor = 1.18 - alongNib * 0.48; // 0.70 (along nib) .. 1.18 (perpendicular to nib)
    }

    const rawWidth = computeStrokeSegmentWidth({
      penType: 'fountain',
      baseThickness,
      velocity,
      pressure: curr.pressure,
      prevWidth,
    });
    const nextWidth = Math.max(
      baseThickness * 0.28,
      Math.min(baseThickness * 1.55, rawWidth * angleFactor),
    );

    const steps = Math.max(1, Math.ceil(dist / 1.5));
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      const x = prev.x + dx * t;
      const y = prev.y + dy * t;
      const w = prevWidth + (nextWidth - prevWidth) * t;
      const rx = w * 0.56;
      const ry = w * 0.34;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, nibAngle, 0, Math.PI * 2);
      ctx.fill();
    }

    prevWidth = rawWidth;
  }

  ctx.restore();
}

export function countDrawnPoints(strokes: ReadonlyArray<SignatureStroke>): number {
  let total = 0;
  for (const stroke of strokes) {
    total += stroke.points.length;
  }
  return total;
}

export function canvasHasVisibleInk(canvas: HTMLCanvasElement): boolean {
  const ctx = canvas.getContext('2d');
  if (!ctx || canvas.width === 0 || canvas.height === 0) return false;
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] > 8) return true;
  }
  return false;
}
