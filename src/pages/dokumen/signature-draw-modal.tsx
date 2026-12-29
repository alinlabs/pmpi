import {
  Check,
  Crop,
  Eraser,
  Feather,
  Move,
  PenLine,
  RotateCcw,
  Settings,
  Undo2,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import { Button } from '../../components/button';
import { FloatingPopover } from '../../components/floating-popover';
import { Modal } from '../../components/modal';
import {
  prepareAutoSignSourceFromDataUrl,
  renderPreparedAutoSignToCanvas,
  type AutoSignScanParams,
  type PreparedAutoSignSource,
} from '../../features/documents/auto-sign-extractor';
import {
  SIGNATURE_LANDSCAPE_ASPECT_RATIO,
  fitSignatureDimensions,
  processSignatureCanvasToPng,
  type ProcessedSignatureImage,
} from '../../features/documents/employee-signature-store';
import {
  ERASER_THICKNESS_CONFIG,
  PEN_THICKNESS_CONFIG,
  SIGNATURE_INK_COLOR,
  canvasHasVisibleInk,
  clampEraserThickness,
  clampPenThickness,
  drawSignatureStroke,
  type SignaturePenType,
  type SignatureStroke,
  type StrokePoint,
} from '../../features/documents/signature-stroke-utils';
import {
  FULL_NORMALIZED_CROP,
  clampBoxWithinBounds,
  composeNormalizedCrop,
  hasActiveCropChange,
  panCropRect,
  resizeRectFromHandle8,
  updateCropFromHandle8,
  type BoxHandle8,
  type BoxRect,
  type NormalizedCropRect,
} from '../../features/documents/signature-transform-utils';

export interface SignatureDrawModalProps {
  open: boolean;
  signerName?: string;
  /** Raw normalized uploaded image data URL (enables import mode: tight auto-trim, 8-handle move/resize, 8-handle crop, and live scan/transparency gear controls). */
  initialImage?: ProcessedSignatureImage | null;
  onClose: () => void;
  onSave: (processed: ProcessedSignatureImage) => void;
}

type ActiveTool = 'move' | 'crop' | 'pen' | 'eraser';

interface ImageTransform {
  cx: number;
  cy: number;
  scaleX: number;
  scaleY: number;
}

interface MoveResizeDragState {
  kind: 'move' | 'resize';
  handle?: BoxHandle8;
  startClientX: number;
  startClientY: number;
  startTransform: ImageTransform;
  startRect: BoxRect;
}

interface CropDragState {
  kind: 'handle' | 'pan';
  handle?: BoxHandle8;
  startClientX: number;
  startClientY: number;
  startCrop: NormalizedCropRect;
  boxWidth: number;
  boxHeight: number;
}

const PEN_OPTIONS: ReadonlyArray<{
  value: SignaturePenType;
  label: string;
}> = [
  { value: 'ballpoint', label: 'Ballpoint' },
  { value: 'fountain', label: 'Fountain Pen' },
];

const DEFAULT_SCAN_PARAMS: AutoSignScanParams = {
  threshold: 55,
  contrast: 88,
  transparency: 92,
  feather: 30,
};

const HANDLE_8_CONFIG: ReadonlyArray<{
  handle: BoxHandle8;
  posCls: string;
  cursorCls: string;
}> = [
  { handle: 'nw', posCls: '-top-[6px] -left-[6px]', cursorCls: 'cursor-nwse-resize' },
  {
    handle: 'n',
    posCls: '-top-[6px] left-1/2 -translate-x-1/2',
    cursorCls: 'cursor-ns-resize',
  },
  { handle: 'ne', posCls: '-top-[6px] -right-[6px]', cursorCls: 'cursor-nesw-resize' },
  {
    handle: 'e',
    posCls: 'top-1/2 -translate-y-1/2 -right-[6px]',
    cursorCls: 'cursor-ew-resize',
  },
  { handle: 'se', posCls: '-bottom-[6px] -right-[6px]', cursorCls: 'cursor-nwse-resize' },
  {
    handle: 's',
    posCls: '-bottom-[6px] left-1/2 -translate-x-1/2',
    cursorCls: 'cursor-ns-resize',
  },
  { handle: 'sw', posCls: '-bottom-[6px] -left-[6px]', cursorCls: 'cursor-nesw-resize' },
  {
    handle: 'w',
    posCls: 'top-1/2 -translate-y-1/2 -left-[6px]',
    cursorCls: 'cursor-ew-resize',
  },
];

const MIN_IMAGE_SCALE = 0.15;
const MAX_IMAGE_SCALE = 5.0;
const INITIAL_FIT_FILL = 0.90;
const CANVAS_BOX_PADDING = 7;

function sliceCanvasByNormalizedCrop(
  sourceCanvas: HTMLCanvasElement,
  crop: NormalizedCropRect,
): HTMLCanvasElement {
  if (!hasActiveCropChange(crop)) {
    return sourceCanvas;
  }
  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  const cropX = Math.max(0, Math.min(srcW - 1, Math.round(crop.x0 * srcW)));
  const cropY = Math.max(0, Math.min(srcH - 1, Math.round(crop.y0 * srcH)));
  const cropW = Math.max(1, Math.min(srcW - cropX, Math.round((crop.x1 - crop.x0) * srcW)));
  const cropH = Math.max(1, Math.min(srcH - cropY, Math.round((crop.y1 - crop.y0) * srcH)));

  const sliced = document.createElement('canvas');
  sliced.width = cropW;
  sliced.height = cropH;
  const ctx = sliced.getContext('2d');
  if (ctx) {
    ctx.drawImage(sourceCanvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
  }
  return sliced;
}

export function SignatureDrawModal({
  open,
  initialImage = null,
  onClose,
  onSave,
}: SignatureDrawModalProps) {
  const titleId = useId();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const penBtnRef = useRef<HTMLButtonElement | null>(null);
  const gearBtnRef = useRef<HTMLButtonElement | null>(null);

  const preparedSourceRef = useRef<PreparedAutoSignSource | null>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageRectRef = useRef<BoxRect | null>(null);
  const moveResizeDragRef = useRef<MoveResizeDragState | null>(null);
  const cropDragRef = useRef<CropDragState | null>(null);
  const activeStrokeRef = useRef<SignatureStroke | null>(null);
  const strokesRef = useRef<SignatureStroke[]>([]);
  const scanRafRef = useRef<number | null>(null);
  const appliedCropRef = useRef<NormalizedCropRect>(FULL_NORMALIZED_CROP);
  const pendingCropRef = useRef<NormalizedCropRect>(FULL_NORMALIZED_CROP);
  const canvasLogicalSizeRef = useRef<{ width: number; height: number }>({
    width: 480,
    height: 360,
  });

  const isImportMode = Boolean(initialImage?.dataUrl);

  const [activeTool, setActiveTool] = useState<ActiveTool>('pen');
  const [penType, setPenType] = useState<SignaturePenType>('ballpoint');
  const [thicknessByPen, setThicknessByPen] = useState<Record<SignaturePenType, number>>({
    ballpoint: PEN_THICKNESS_CONFIG.ballpoint.defaultValue,
    fountain: PEN_THICKNESS_CONFIG.fountain.defaultValue,
  });
  const [eraserThickness, setEraserThickness] = useState<number>(
    ERASER_THICKNESS_CONFIG.defaultValue,
  );
  const [scanParams, setScanParams] = useState<AutoSignScanParams>(DEFAULT_SCAN_PARAMS);
  const [defaultScanParams, setDefaultScanParams] =
    useState<AutoSignScanParams>(DEFAULT_SCAN_PARAMS);
  const [imageTransform, setImageTransform] = useState<ImageTransform>({
    cx: 0.5,
    cy: 0.5,
    scaleX: 1,
    scaleY: 1,
  });
  const [pendingCrop, setPendingCrop] = useState<NormalizedCropRect>(FULL_NORMALIZED_CROP);
  const [displayImageRect, setDisplayImageRect] = useState<BoxRect | null>(null);

  const [penMenuOpen, setPenMenuOpen] = useState(false);
  const [gearMenuOpen, setGearMenuOpen] = useState(false);
  const [eraserCursor, setEraserCursor] = useState<{ x: number; y: number } | null>(null);
  const [hasBaseImage, setHasBaseImage] = useState(false);
  const [importLoading, setImportLoading] = useState(false);
  const [strokeCount, setStrokeCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const imageTransformRef = useRef<ImageTransform>(imageTransform);
  imageTransformRef.current = imageTransform;
  pendingCropRef.current = pendingCrop;

  const isMove = activeTool === 'move';
  const isCrop = activeTool === 'crop';
  const isEraser = activeTool === 'eraser';
  const isPen = activeTool === 'pen';
  const activeConfig = isEraser ? ERASER_THICKNESS_CONFIG : PEN_THICKNESS_CONFIG[penType];
  const activeThickness = isEraser ? eraserThickness : thicknessByPen[penType];
  const hasStrokes = strokeCount > 0;
  const hasContent = hasStrokes || hasBaseImage;
  const ActivePenIcon = penType === 'ballpoint' ? PenLine : Feather;

  const computeBaseDrawRect = useCallback(
    (
      sourceW: number,
      sourceH: number,
      canvasW: number,
      canvasH: number,
      transform: ImageTransform,
    ): BoxRect => {
      const fitted = fitSignatureDimensions(
        sourceW,
        sourceH,
        canvasW * INITIAL_FIT_FILL,
        canvasH * INITIAL_FIT_FILL,
      );
      const drawW = fitted.width * transform.scaleX;
      const drawH = fitted.height * transform.scaleY;
      return clampBoxWithinBounds(
        {
          x: transform.cx * canvasW - drawW / 2,
          y: transform.cy * canvasH - drawH / 2,
          width: drawW,
          height: drawH,
        },
        canvasW,
        canvasH,
        CANVAS_BOX_PADDING,
      );
    },
    [],
  );

  const transformFromScreenRect = useCallback(
    (targetRect: BoxRect, srcW: number, srcH: number): ImageTransform => {
      const { width: canvasW, height: canvasH } = canvasLogicalSizeRef.current;
      const fitted = fitSignatureDimensions(
        srcW,
        srcH,
        canvasW * INITIAL_FIT_FILL,
        canvasH * INITIAL_FIT_FILL,
      );
      const scaleX = Math.min(
        MAX_IMAGE_SCALE,
        Math.max(MIN_IMAGE_SCALE, targetRect.width / Math.max(1, fitted.width)),
      );
      const scaleY = Math.min(
        MAX_IMAGE_SCALE,
        Math.max(MIN_IMAGE_SCALE, targetRect.height / Math.max(1, fitted.height)),
      );
      return {
        cx: (targetRect.x + targetRect.width / 2) / Math.max(1, canvasW),
        cy: (targetRect.y + targetRect.height / 2) / Math.max(1, canvasH),
        scaleX,
        scaleY,
      };
    },
    [],
  );

  const redrawAllStrokes = useCallback(
    (transformOverride?: ImageTransform) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      const { width, height } = canvasLogicalSizeRef.current;
      ctx.clearRect(0, 0, width, height);

      const activeTransform = transformOverride ?? imageTransformRef.current;
      const baseDrawable = baseCanvasRef.current;
      if (baseDrawable && baseDrawable.width > 0 && baseDrawable.height > 0) {
        const rect = computeBaseDrawRect(
          baseDrawable.width,
          baseDrawable.height,
          width,
          height,
          activeTransform,
        );
        imageRectRef.current = rect;
        ctx.drawImage(baseDrawable, rect.x, rect.y, rect.width, rect.height);
        setDisplayImageRect((prev) => {
          if (
            prev &&
            Math.abs(prev.x - rect.x) < 0.25 &&
            Math.abs(prev.y - rect.y) < 0.25 &&
            Math.abs(prev.width - rect.width) < 0.25 &&
            Math.abs(prev.height - rect.height) < 0.25
          ) {
            return prev;
          }
          return rect;
        });
      } else {
        imageRectRef.current = null;
        setDisplayImageRect(null);
      }

      for (const stroke of strokesRef.current) {
        drawSignatureStroke(ctx, stroke, SIGNATURE_INK_COLOR);
      }
      if (activeStrokeRef.current) {
        drawSignatureStroke(ctx, activeStrokeRef.current, SIGNATURE_INK_COLOR);
      }
    },
    [computeBaseDrawRect],
  );

  const syncCanvasResolution = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const rect = container.getBoundingClientRect();
    const width = Math.max(240, Math.round(rect.width));
    const height = Math.max(180, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

    const prev = canvasLogicalSizeRef.current;
    if (
      strokesRef.current.length > 0 &&
      prev.width > 0 &&
      prev.height > 0 &&
      (prev.width !== width || prev.height !== height)
    ) {
      const scaleX = width / prev.width;
      const scaleY = height / prev.height;
      const scaleStroke = (scaleX + scaleY) / 2;
      strokesRef.current = strokesRef.current.map((stroke) => ({
        ...stroke,
        thickness:
          stroke.mode === 'erase' ? stroke.thickness * scaleStroke : stroke.thickness,
        points: stroke.points.map((point) => ({
          ...point,
          x: point.x * scaleX,
          y: point.y * scaleY,
        })),
      }));
    }

    canvasLogicalSizeRef.current = { width, height };
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    redrawAllStrokes();
  }, [redrawAllStrokes]);

  const applyLiveScanParams = useCallback(
    (nextParams: AutoSignScanParams) => {
      const prepared = preparedSourceRef.current;
      if (!prepared) return;
      if (scanRafRef.current !== null) {
        cancelAnimationFrame(scanRafRef.current);
      }
      scanRafRef.current = requestAnimationFrame(() => {
        scanRafRef.current = null;
        const trimmed = renderPreparedAutoSignToCanvas(prepared, nextParams);
        if (!trimmed) return;
        baseCanvasRef.current = sliceCanvasByNormalizedCrop(
          trimmed,
          appliedCropRef.current,
        );
        setHasBaseImage(true);
        redrawAllStrokes();
      });
    },
    [redrawAllStrokes],
  );

  /**
   * Commits any pending crop box onto the image so the trimmed area disappears
   * and the kept region stays cleanly at its exact on-canvas screen position.
   */
  const commitPendingCrop = useCallback(() => {
    const pending = pendingCropRef.current;
    const base = baseCanvasRef.current;
    const imgRect = imageRectRef.current;

    if (base && hasActiveCropChange(pending)) {
      const nextApplied = composeNormalizedCrop(appliedCropRef.current, pending);
      appliedCropRef.current = nextApplied;

      const sliced = sliceCanvasByNormalizedCrop(base, pending);
      baseCanvasRef.current = sliced;

      if (imgRect) {
        const targetRect: BoxRect = {
          x: imgRect.x + pending.x0 * imgRect.width,
          y: imgRect.y + pending.y0 * imgRect.height,
          width: Math.max(12, (pending.x1 - pending.x0) * imgRect.width),
          height: Math.max(12, (pending.y1 - pending.y0) * imgRect.height),
        };
        const nextTransform = transformFromScreenRect(
          targetRect,
          sliced.width,
          sliced.height,
        );
        imageTransformRef.current = nextTransform;
        setImageTransform(nextTransform);
        pendingCropRef.current = FULL_NORMALIZED_CROP;
        setPendingCrop(FULL_NORMALIZED_CROP);
        redrawAllStrokes(nextTransform);
        return;
      }
    }

    pendingCropRef.current = FULL_NORMALIZED_CROP;
    setPendingCrop(FULL_NORMALIZED_CROP);
  }, [redrawAllStrokes, transformFromScreenRect]);

  // Reset modal state & decode optional imported image
  useEffect(() => {
    if (!open) {
      preparedSourceRef.current = null;
      baseCanvasRef.current = null;
      imageRectRef.current = null;
      moveResizeDragRef.current = null;
      cropDragRef.current = null;
      appliedCropRef.current = FULL_NORMALIZED_CROP;
      pendingCropRef.current = FULL_NORMALIZED_CROP;
      if (scanRafRef.current !== null) {
        cancelAnimationFrame(scanRafRef.current);
        scanRafRef.current = null;
      }
      setHasBaseImage(false);
      setImportLoading(false);
      setDisplayImageRect(null);
      setPendingCrop(FULL_NORMALIZED_CROP);
      setPenMenuOpen(false);
      setGearMenuOpen(false);
      setEraserCursor(null);
      return;
    }

    let cancelled = false;
    strokesRef.current = [];
    activeStrokeRef.current = null;
    preparedSourceRef.current = null;
    baseCanvasRef.current = null;
    imageRectRef.current = null;
    moveResizeDragRef.current = null;
    cropDragRef.current = null;
    appliedCropRef.current = FULL_NORMALIZED_CROP;
    pendingCropRef.current = FULL_NORMALIZED_CROP;

    const initialTransform: ImageTransform = {
      cx: 0.5,
      cy: 0.5,
      scaleX: 1,
      scaleY: 1,
    };
    imageTransformRef.current = initialTransform;
    setImageTransform(initialTransform);
    setPendingCrop(FULL_NORMALIZED_CROP);
    setDisplayImageRect(null);
    setHasBaseImage(false);
    setStrokeCount(0);
    setActiveTool(initialImage?.dataUrl ? 'move' : 'pen');
    setError(null);
    setPenMenuOpen(false);
    setGearMenuOpen(false);
    setEraserCursor(null);

    if (initialImage?.dataUrl) {
      setImportLoading(true);
      prepareAutoSignSourceFromDataUrl(initialImage.dataUrl, 1200)
        .then((prepared) => {
          if (cancelled) return;
          preparedSourceRef.current = prepared;
          setDefaultScanParams(prepared.defaultParams);
          setScanParams(prepared.defaultParams);
          const trimmed = renderPreparedAutoSignToCanvas(
            prepared,
            prepared.defaultParams,
          );
          if (trimmed) {
            baseCanvasRef.current = trimmed;
            setHasBaseImage(true);
          }
          setImportLoading(false);
          syncCanvasResolution();
        })
        .catch(() => {
          if (cancelled) return;
          setImportLoading(false);
          setError('Gagal memproses gambar tanda tangan.');
        });
    }

    const rafId = requestAnimationFrame(() => {
      syncCanvasResolution();
    });

    let observer: ResizeObserver | null = null;
    const container = containerRef.current;
    if (container && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => syncCanvasResolution());
      observer.observe(container);
    }

    const onResize = () => syncCanvasResolution();
    window.addEventListener('resize', onResize);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (scanRafRef.current !== null) {
        cancelAnimationFrame(scanRafRef.current);
        scanRafRef.current = null;
      }
      observer?.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [open, initialImage?.dataUrl, syncCanvasResolution]);

  function getPointFromEvent(event: ReactPointerEvent<HTMLElement>): StrokePoint {
    const canvas = canvasRef.current;
    if (!canvas) {
      return { x: 0, y: 0, time: performance.now(), pressure: event.pressure };
    }
    const rect = canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
      time: performance.now(),
      pressure: event.pressure,
    };
  }

  function closeAllPopovers() {
    setPenMenuOpen(false);
    setGearMenuOpen(false);
  }

  function selectTool(nextTool: ActiveTool) {
    closeAllPopovers();
    if (isCrop && nextTool !== 'crop') {
      commitPendingCrop();
    }
    if (nextTool === 'crop' && !isCrop) {
      pendingCropRef.current = FULL_NORMALIZED_CROP;
      setPendingCrop(FULL_NORMALIZED_CROP);
    }
    if (nextTool !== 'eraser') {
      setEraserCursor(null);
    }
    setActiveTool(nextTool);
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    event.preventDefault();
    closeAllPopovers();
    setError(null);

    if (isMove) {
      const rect = imageRectRef.current;
      if (!rect || !hasBaseImage) return;
      const point = getPointFromEvent(event);
      const hitPad = 10;
      const inside =
        point.x >= rect.x - hitPad &&
        point.x <= rect.x + rect.width + hitPad &&
        point.y >= rect.y - hitPad &&
        point.y <= rect.y + rect.height + hitPad;
      if (!inside) return;

      event.currentTarget.setPointerCapture(event.pointerId);
      moveResizeDragRef.current = {
        kind: 'move',
        startClientX: event.clientX,
        startClientY: event.clientY,
        startTransform: { ...imageTransformRef.current },
        startRect: { ...rect },
      };
      return;
    }

    if (isCrop) {
      const rect = imageRectRef.current;
      if (!rect || !hasBaseImage) return;
      const crop = pendingCropRef.current;
      const point = getPointFromEvent(event);
      const cropX0 = rect.x + crop.x0 * rect.width;
      const cropY0 = rect.y + crop.y0 * rect.height;
      const cropX1 = rect.x + crop.x1 * rect.width;
      const cropY1 = rect.y + crop.y1 * rect.height;
      const insideCrop =
        point.x >= cropX0 && point.x <= cropX1 && point.y >= cropY0 && point.y <= cropY1;
      if (!insideCrop) {
        selectTool('move');
        return;
      }

      event.currentTarget.setPointerCapture(event.pointerId);
      cropDragRef.current = {
        kind: 'pan',
        startClientX: event.clientX,
        startClientY: event.clientY,
        startCrop: { ...crop },
        boxWidth: Math.max(1, rect.width),
        boxHeight: Math.max(1, rect.height),
      };
      return;
    }

    event.currentTarget.setPointerCapture(event.pointerId);
    const point = getPointFromEvent(event);
    if (isEraser) {
      setEraserCursor({ x: point.x, y: point.y });
    }
    const nextStroke: SignatureStroke = {
      penType,
      mode: isEraser ? 'erase' : 'draw',
      thickness: activeThickness,
      points: [point],
    };
    activeStrokeRef.current = nextStroke;
    setStrokeCount((prev) => Math.max(prev, strokesRef.current.length + 1));
    redrawAllStrokes();
  }

  function updateMoveOrResizeFromDrag(
    drag: MoveResizeDragState,
    clientX: number,
    clientY: number,
  ) {
    const { width, height } = canvasLogicalSizeRef.current;
    const base = baseCanvasRef.current;
    if (width <= 0 || height <= 0 || !base) return;

    const dx = clientX - drag.startClientX;
    const dy = clientY - drag.startClientY;

    if (drag.kind === 'move') {
      const clampedRect = clampBoxWithinBounds(
        {
          x: drag.startRect.x + dx,
          y: drag.startRect.y + dy,
          width: drag.startRect.width,
          height: drag.startRect.height,
        },
        width,
        height,
        CANVAS_BOX_PADDING,
      );
      const next = transformFromScreenRect(clampedRect, base.width, base.height);
      imageTransformRef.current = next;
      setImageTransform(next);
      redrawAllStrokes(next);
      return;
    }

    if (!drag.handle) return;
    const nextRect = resizeRectFromHandle8(
      drag.startRect,
      drag.handle,
      dx,
      dy,
      24,
      width,
      height,
      { width, height, padding: CANVAS_BOX_PADDING },
    );
    const nextTransform = transformFromScreenRect(nextRect, base.width, base.height);
    imageTransformRef.current = nextTransform;
    setImageTransform(nextTransform);
    redrawAllStrokes(nextTransform);
  }

  function updateCropFromDrag(drag: CropDragState, clientX: number, clientY: number) {
    const dxNorm = (clientX - drag.startClientX) / drag.boxWidth;
    const dyNorm = (clientY - drag.startClientY) / drag.boxHeight;

    const nextCrop =
      drag.kind === 'pan'
        ? panCropRect(drag.startCrop, dxNorm, dyNorm)
        : updateCropFromHandle8(
            drag.startCrop,
            drag.handle!,
            dxNorm,
            dyNorm,
            Math.min(0.85, 18 / drag.boxWidth),
            Math.min(0.85, 18 / drag.boxHeight),
          );

    pendingCropRef.current = nextCrop;
    setPendingCrop(nextCrop);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLCanvasElement>) {
    const moveDrag = moveResizeDragRef.current;
    if (moveDrag) {
      event.preventDefault();
      updateMoveOrResizeFromDrag(moveDrag, event.clientX, event.clientY);
      return;
    }

    const cropDrag = cropDragRef.current;
    if (cropDrag) {
      event.preventDefault();
      updateCropFromDrag(cropDrag, event.clientX, event.clientY);
      return;
    }

    const point = getPointFromEvent(event);
    if (isEraser && event.pointerType !== 'touch') {
      setEraserCursor({ x: point.x, y: point.y });
    } else if (isEraser && activeStrokeRef.current) {
      setEraserCursor({ x: point.x, y: point.y });
    }

    const active = activeStrokeRef.current;
    if (!active) return;
    event.preventDefault();

    const prev = active.points[active.points.length - 1];
    if (prev && Math.hypot(point.x - prev.x, point.y - prev.y) < 0.75) {
      return;
    }
    active.points.push(point);
    redrawAllStrokes();
  }

  function finishActiveStroke(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (moveResizeDragRef.current) {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      moveResizeDragRef.current = null;
      return;
    }

    if (cropDragRef.current) {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      cropDragRef.current = null;
      return;
    }

    const active = activeStrokeRef.current;
    if (event.pointerType === 'touch') {
      setEraserCursor(null);
    }
    if (!active) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    strokesRef.current = [...strokesRef.current, active];
    activeStrokeRef.current = null;
    setStrokeCount(strokesRef.current.length);
    redrawAllStrokes();
  }

  function handleMoveHandlePointerDown(
    handle: BoxHandle8,
    event: ReactPointerEvent<HTMLButtonElement>,
  ) {
    event.stopPropagation();
    event.preventDefault();
    closeAllPopovers();
    const rect = imageRectRef.current;
    if (!rect) return;

    event.currentTarget.setPointerCapture(event.pointerId);
    moveResizeDragRef.current = {
      kind: 'resize',
      handle,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startTransform: { ...imageTransformRef.current },
      startRect: { ...rect },
    };
  }

  function handleMoveHandlePointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = moveResizeDragRef.current;
    if (!drag || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    event.preventDefault();
    updateMoveOrResizeFromDrag(drag, event.clientX, event.clientY);
  }

  function handleMoveHandlePointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    moveResizeDragRef.current = null;
  }

  function handleCropHandlePointerDown(
    handle: BoxHandle8,
    event: ReactPointerEvent<HTMLButtonElement>,
  ) {
    event.stopPropagation();
    event.preventDefault();
    closeAllPopovers();
    const rect = imageRectRef.current;
    if (!rect) return;

    event.currentTarget.setPointerCapture(event.pointerId);
    cropDragRef.current = {
      kind: 'handle',
      handle,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startCrop: { ...pendingCropRef.current },
      boxWidth: Math.max(1, rect.width),
      boxHeight: Math.max(1, rect.height),
    };
  }

  function handleCropHandlePointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = cropDragRef.current;
    if (!drag || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    event.preventDefault();
    updateCropFromDrag(drag, event.clientX, event.clientY);
  }

  function handleCropHandlePointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    cropDragRef.current = null;
  }

  function handleCanvasWheel(event: ReactWheelEvent<HTMLCanvasElement>) {
    if (!isMove || !hasBaseImage) return;
    const base = baseCanvasRef.current;
    const rect = imageRectRef.current;
    const { width, height } = canvasLogicalSizeRef.current;
    if (!base || !rect || width <= 0 || height <= 0) return;

    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.08 : 0.92;
    const availW = Math.max(24, width - CANVAS_BOX_PADDING * 2);
    const availH = Math.max(24, height - CANVAS_BOX_PADDING * 2);
    const aspect = rect.width / Math.max(1, rect.height);

    let nextW = Math.max(24, rect.width * factor);
    let nextH = nextW / Math.max(0.05, aspect);
    if (nextW > availW) {
      nextW = availW;
      nextH = nextW / Math.max(0.05, aspect);
    }
    if (nextH > availH) {
      nextH = availH;
      nextW = nextH * aspect;
    }

    const centerX = rect.x + rect.width / 2;
    const centerY = rect.y + rect.height / 2;
    const clamped = clampBoxWithinBounds(
      {
        x: centerX - nextW / 2,
        y: centerY - nextH / 2,
        width: nextW,
        height: nextH,
      },
      width,
      height,
      CANVAS_BOX_PADDING,
    );
    const next = transformFromScreenRect(clamped, base.width, base.height);
    imageTransformRef.current = next;
    setImageTransform(next);
    redrawAllStrokes(next);
  }

  function handlePointerLeave() {
    if (!activeStrokeRef.current) {
      setEraserCursor(null);
    }
  }

  function handleUndo() {
    if (strokesRef.current.length === 0) return;
    strokesRef.current = strokesRef.current.slice(0, -1);
    activeStrokeRef.current = null;
    setStrokeCount(strokesRef.current.length);
    setError(null);
    redrawAllStrokes();
  }

  function handleToggleEraser() {
    selectTool(isEraser ? 'pen' : 'eraser');
  }

  function setThicknessValue(nextRaw: number) {
    if (isEraser) {
      setEraserThickness(clampEraserThickness(nextRaw));
      return;
    }
    setThicknessByPen((prev) => ({
      ...prev,
      [penType]: clampPenThickness(penType, nextRaw),
    }));
  }

  function updateScanParam<K extends keyof AutoSignScanParams>(
    key: K,
    value: AutoSignScanParams[K],
  ) {
    setScanParams((prev) => {
      const next = { ...prev, [key]: value };
      applyLiveScanParams(next);
      return next;
    });
  }

  function handleResetScanParams() {
    appliedCropRef.current = FULL_NORMALIZED_CROP;
    pendingCropRef.current = FULL_NORMALIZED_CROP;
    setPendingCrop(FULL_NORMALIZED_CROP);
    setScanParams(defaultScanParams);
    applyLiveScanParams(defaultScanParams);
    const resetTransform: ImageTransform = {
      cx: 0.5,
      cy: 0.5,
      scaleX: 1,
      scaleY: 1,
    };
    imageTransformRef.current = resetTransform;
    setImageTransform(resetTransform);
    redrawAllStrokes(resetTransform);
  }

  function handleSave() {
    if (isCrop) {
      commitPendingCrop();
    }
    const canvas = canvasRef.current;
    if (!canvas || !hasContent || !canvasHasVisibleInk(canvas)) {
      setError('Silakan gambar tanda tangan terlebih dahulu.');
      return;
    }
    const processed = processSignatureCanvasToPng(canvas, {
      removeLightBackground: false,
      maxWidth: 640,
      maxHeight: 480,
      aspectRatio: SIGNATURE_LANDSCAPE_ASPECT_RATIO,
    });
    onSave(processed);
    onClose();
  }

  const bulletSize = isEraser
    ? Math.min(18, Math.max(6, activeThickness * 0.42))
    : Math.min(18, Math.max(4, activeThickness * 1.45));
  const bulletHeight =
    !isEraser && penType === 'fountain'
      ? Math.min(12, Math.max(3, activeThickness * 0.9))
      : bulletSize;

  const toolBtnBase =
    'inline-flex items-center justify-center w-9 h-9 rounded-lg transition-colors duration-150 shrink-0 cursor-pointer hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring';

  const cropBoxPx =
    isCrop && displayImageRect
      ? {
          left: pendingCrop.x0 * displayImageRect.width,
          top: pendingCrop.y0 * displayImageRect.height,
          width: (pendingCrop.x1 - pendingCrop.x0) * displayImageRect.width,
          height: (pendingCrop.y1 - pendingCrop.y0) * displayImageRect.height,
        }
      : null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      titleId={titleId}
      closeOnBackdropClick={true}
      bodyClassName="p-4 sm:p-5"
      header={
        <div className="px-4 sm:px-6 py-3 sm:py-3.5 border-b border-border-base flex items-center justify-between gap-2 shrink-0 bg-surface">
          <h2
            id={titleId}
            className="text-sm sm:text-base font-semibold text-ink truncate"
          >
            Tanda Tangan Digital
          </h2>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Gear icon (ONLY for imported image mode, immediately left of X close button) */}
            {isImportMode ? (
              <>
                <button
                  ref={gearBtnRef}
                  type="button"
                  aria-label="Pengaturan scan dan transparansi gambar"
                  aria-haspopup="dialog"
                  aria-expanded={gearMenuOpen}
                  data-testid="sig-import-gear-btn"
                  onClick={() => {
                    setPenMenuOpen(false);
                    setGearMenuOpen((prev) => !prev);
                  }}
                  className={`inline-flex items-center justify-center w-8 h-8 rounded-lg transition-colors duration-150 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring ${
                    gearMenuOpen
                      ? 'bg-brand-soft text-brand'
                      : 'text-ink-secondary hover:text-ink hover:bg-surface-subtle'
                  }`}
                >
                  <Settings className="w-4 h-4" aria-hidden="true" />
                </button>

                <FloatingPopover
                  open={gearMenuOpen}
                  anchorRef={gearBtnRef}
                  onClose={() => setGearMenuOpen(false)}
                  align="end"
                  preferredPlacement="bottom"
                  minWidth={256}
                  maxWidth={280}
                  estimatedHeight={284}
                  className="overflow-hidden"
                >
                  <div
                    data-testid="sig-import-settings-popover"
                    className="p-3.5 space-y-3.5 select-none"
                  >
                    <div className="space-y-2.5">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-secondary">
                        Efek Scan (Hitam–Putih)
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <label htmlFor="sig-scan-threshold" className="text-ink">
                            Ambang Batas
                          </label>
                          <span
                            data-testid="sig-scan-threshold-value"
                            className="font-medium text-ink tabular-nums"
                          >
                            {scanParams.threshold}%
                          </span>
                        </div>
                        <input
                          id="sig-scan-threshold"
                          data-testid="sig-scan-threshold-slider"
                          type="range"
                          min={15}
                          max={90}
                          step={1}
                          value={scanParams.threshold}
                          onChange={(event) =>
                            updateScanParam(
                              'threshold',
                              Number.parseInt(event.target.value, 10),
                            )
                          }
                          className="w-full h-1.5 rounded-full bg-border-strong accent-brand cursor-pointer"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <label htmlFor="sig-scan-contrast" className="text-ink">
                            Kontras
                          </label>
                          <span className="font-medium text-ink tabular-nums">
                            {scanParams.contrast}%
                          </span>
                        </div>
                        <input
                          id="sig-scan-contrast"
                          data-testid="sig-scan-contrast-slider"
                          type="range"
                          min={10}
                          max={100}
                          step={1}
                          value={scanParams.contrast}
                          onChange={(event) =>
                            updateScanParam(
                              'contrast',
                              Number.parseInt(event.target.value, 10),
                            )
                          }
                          className="w-full h-1.5 rounded-full bg-border-strong accent-brand cursor-pointer"
                        />
                      </div>
                    </div>

                    <div className="border-t border-border-base pt-3 space-y-2.5">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-secondary">
                        Transparansi Latar
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <label htmlFor="sig-transparency-level" className="text-ink">
                            Transparan
                          </label>
                          <span
                            data-testid="sig-transparency-value"
                            className="font-medium text-ink tabular-nums"
                          >
                            {scanParams.transparency}%
                          </span>
                        </div>
                        <input
                          id="sig-transparency-level"
                          data-testid="sig-transparency-slider"
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={scanParams.transparency}
                          onChange={(event) =>
                            updateScanParam(
                              'transparency',
                              Number.parseInt(event.target.value, 10),
                            )
                          }
                          className="w-full h-1.5 rounded-full bg-border-strong accent-brand cursor-pointer"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <label htmlFor="sig-feather-level" className="text-ink">
                            Halus Tepi
                          </label>
                          <span className="font-medium text-ink tabular-nums">
                            {scanParams.feather}%
                          </span>
                        </div>
                        <input
                          id="sig-feather-level"
                          data-testid="sig-feather-slider"
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={scanParams.feather}
                          onChange={(event) =>
                            updateScanParam(
                              'feather',
                              Number.parseInt(event.target.value, 10),
                            )
                          }
                          className="w-full h-1.5 rounded-full bg-border-strong accent-brand cursor-pointer"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      data-testid="sig-import-reset-btn"
                      onClick={handleResetScanParams}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-border-base bg-surface-subtle hover:bg-surface px-3 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Reset Otomatis</span>
                    </button>
                  </div>
                </FloatingPopover>
              </>
            ) : null}

            {/* Close X icon (NOT wrapped in card) */}
            <button
              type="button"
              aria-label="Tutup modal"
              onClick={onClose}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors duration-150 shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      }
      footer={
        <Button
          type="button"
          variant="primary"
          size="md"
          disabled={!hasContent}
          data-testid="sig-draw-save-btn"
          onClick={handleSave}
          className="w-full"
        >
          Simpan Tanda Tangan
        </Button>
      }
    >
      {/* 4:3 landscape drawing canvas + unified bottom toolbar card */}
      <div
        className="space-y-3"
        onPointerDown={(event) => {
          if (!isCrop) return;
          const target = event.target as Node | null;
          if (target && containerRef.current?.contains(target)) return;
          if (
            target instanceof Element &&
            target.closest('[data-testid="sig-bottom-toolbar-card"]')
          ) {
            return;
          }
          selectTool('move');
        }}
      >
        <div
          ref={containerRef}
          data-testid="sig-canvas-container"
          className="relative w-full aspect-[4/3] rounded-xl border border-dashed border-border-strong bg-white bg-[linear-gradient(to_right,rgba(15,23,42,0.06)_1px,transparent_1px),linear-gradient(to_bottom,rgba(15,23,42,0.06)_1px,transparent_1px)] bg-[length:16px_16px] overflow-hidden select-none"
        >
          {importLoading ? (
            <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-white/75">
              <span className="text-xs font-medium text-ink-secondary">
                Memindai tanda tangan...
              </span>
            </div>
          ) : !hasContent ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 text-ink-muted/70 px-4 text-center"
            >
              <span className="text-sm font-medium">Tanda tangan di sini</span>
              <span className="text-xs">
                Gunakan mouse, trackpad, atau sentuhan jari
              </span>
            </div>
          ) : null}

          {/* 8-handle Move / Resize box for imported image */}
          {isMove && hasBaseImage && displayImageRect ? (
            <div
              data-testid="sig-image-transform-box"
              style={{
                left: `${displayImageRect.x}px`,
                top: `${displayImageRect.y}px`,
                width: `${displayImageRect.width}px`,
                height: `${displayImageRect.height}px`,
              }}
              className="pointer-events-none absolute z-20 rounded-sm border border-dashed border-brand/85"
            >
              {HANDLE_8_CONFIG.map(({ handle, posCls, cursorCls }) => (
                <button
                  key={handle}
                  type="button"
                  data-testid={`sig-resize-handle-${handle}`}
                  aria-label="Tarik untuk mengubah ukuran tanda tangan"
                  onPointerDown={(e) => handleMoveHandlePointerDown(handle, e)}
                  onPointerMove={handleMoveHandlePointerMove}
                  onPointerUp={handleMoveHandlePointerUp}
                  onPointerCancel={handleMoveHandlePointerUp}
                  className={`pointer-events-auto absolute w-3 h-3 rounded-full bg-surface border-2 border-brand shadow-sm touch-none ${posCls} ${cursorCls}`}
                />
              ))}
            </div>
          ) : null}

          {/* 8-handle Crop box with shaded outside mask */}
          {isCrop && hasBaseImage && displayImageRect && cropBoxPx ? (
            <div
              data-testid="sig-crop-overlay"
              style={{
                left: `${displayImageRect.x}px`,
                top: `${displayImageRect.y}px`,
                width: `${displayImageRect.width}px`,
                height: `${displayImageRect.height}px`,
              }}
              className="pointer-events-none absolute z-20"
            >
              {/* Dark dimmed strips showing portions to be cropped out */}
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 bg-slate-900/40"
                style={{ height: `${Math.max(0, cropBoxPx.top)}px` }}
              />
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 bg-slate-900/40"
                style={{
                  top: `${cropBoxPx.top + cropBoxPx.height}px`,
                }}
              />
              <div
                aria-hidden="true"
                className="absolute left-0 bg-slate-900/40"
                style={{
                  top: `${cropBoxPx.top}px`,
                  height: `${cropBoxPx.height}px`,
                  width: `${Math.max(0, cropBoxPx.left)}px`,
                }}
              />
              <div
                aria-hidden="true"
                className="absolute right-0 bg-slate-900/40"
                style={{
                  top: `${cropBoxPx.top}px`,
                  height: `${cropBoxPx.height}px`,
                  left: `${cropBoxPx.left + cropBoxPx.width}px`,
                }}
              />

              {/* Kept crop rectangle with 8 handles */}
              <div
                data-testid="sig-crop-box"
                style={{
                  left: `${cropBoxPx.left}px`,
                  top: `${cropBoxPx.top}px`,
                  width: `${cropBoxPx.width}px`,
                  height: `${cropBoxPx.height}px`,
                }}
                className="pointer-events-none absolute border-2 border-brand shadow-[0_0_0_1px_rgba(255,255,255,0.85)]"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-1/3 border-l border-white/40"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-2/3 border-l border-white/40"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-1/3 border-t border-white/40"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-2/3 border-t border-white/40"
                />

                {HANDLE_8_CONFIG.map(({ handle, posCls, cursorCls }) => (
                  <button
                    key={handle}
                    type="button"
                    data-testid={`sig-crop-handle-${handle}`}
                    aria-label="Tarik untuk memotong area gambar tanda tangan"
                    onPointerDown={(e) => handleCropHandlePointerDown(handle, e)}
                    onPointerMove={handleCropHandlePointerMove}
                    onPointerUp={handleCropHandlePointerUp}
                    onPointerCancel={handleCropHandlePointerUp}
                    className={`pointer-events-auto absolute w-3 h-3 rounded-sm bg-brand border-[1.5px] border-white shadow-sm touch-none ${posCls} ${cursorCls}`}
                  />
                ))}
              </div>
            </div>
          ) : null}

          {isEraser && eraserCursor ? (
            <div
              aria-hidden="true"
              data-testid="sig-eraser-cursor"
              className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-ink/75 bg-white/45 shadow-[0_0_0_1px_rgba(255,255,255,0.85)]"
              style={{
                left: `${eraserCursor.x}px`,
                top: `${eraserCursor.y}px`,
                width: `${eraserThickness}px`,
                height: `${eraserThickness}px`,
              }}
            />
          ) : null}

          <canvas
            ref={canvasRef}
            data-testid="sig-draw-canvas"
            aria-label={
              isMove
                ? 'Kanvas geser dan ubah ukuran tanda tangan'
                : isCrop
                  ? 'Kanvas potong gambar tanda tangan'
                  : isEraser
                    ? 'Kanvas mode penghapus tanda tangan'
                    : 'Kanvas tanda tangan'
            }
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishActiveStroke}
            onPointerCancel={finishActiveStroke}
            onPointerLeave={handlePointerLeave}
            onWheel={handleCanvasWheel}
            className={`relative z-10 block h-full w-full touch-none ${
              isMove || isCrop
                ? 'cursor-move'
                : isEraser && eraserCursor
                  ? 'cursor-none'
                  : 'cursor-crosshair'
            }`}
          />
        </div>

        {/* Bottom unified toolbar card centered beneath canvas */}
        <div className="flex justify-center">
          <div
            role="toolbar"
            aria-label="Alat tanda tangan"
            data-testid="sig-bottom-toolbar-card"
            className="inline-flex items-center rounded-xl border border-border-base bg-surface-subtle p-1 gap-1 shadow-xs"
          >
            {isImportMode ? (
              <>
                <button
                  type="button"
                  aria-pressed={isMove}
                  data-testid="sig-tool-move-btn"
                  onClick={() => selectTool('move')}
                  aria-label="Geser, ubah ukuran, dan terapkan potongan"
                  title="Geser / Terapkan Potongan"
                  className={`${toolBtnBase} ${
                    isMove
                      ? 'bg-surface text-brand shadow-xs ring-1 ring-brand/40'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  <Move className="w-4 h-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  aria-pressed={isCrop}
                  data-testid="sig-tool-crop-btn"
                  onClick={() => selectTool(isCrop ? 'move' : 'crop')}
                  aria-label="Potong area gambar tanda tangan"
                  title="Potong Gambar"
                  className={`${toolBtnBase} ${
                    isCrop
                      ? 'bg-surface text-brand shadow-xs ring-1 ring-brand/40'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  <Crop className="w-4 h-4" aria-hidden="true" />
                </button>

                <span
                  aria-hidden="true"
                  className="mx-0.5 h-5 w-px bg-border-base shrink-0"
                />
              </>
            ) : null}

            {/* Undo stroke button */}
            <button
              type="button"
              disabled={!hasStrokes}
              data-testid="sig-draw-undo-btn"
              onClick={handleUndo}
              aria-label="Urungkan goresan terakhir"
              title="Urungkan"
              className={`${toolBtnBase} text-ink-secondary hover:text-ink disabled:opacity-35 disabled:cursor-not-allowed`}
            >
              <Undo2 className="w-4 h-4" aria-hidden="true" />
            </button>

            {/* Pen type selector button */}
            <button
              ref={penBtnRef}
              type="button"
              aria-label={`Jenis pena: ${PEN_THICKNESS_CONFIG[penType].label}`}
              aria-haspopup="menu"
              aria-expanded={penMenuOpen}
              aria-pressed={isPen}
              data-testid="sig-pen-trigger"
              onClick={() => {
                setGearMenuOpen(false);
                const wasPen = isPen;
                if (!wasPen) {
                  selectTool('pen');
                }
                setPenMenuOpen((prev) => (!wasPen ? true : !prev));
              }}
              className={`${toolBtnBase} ${
                isPen
                  ? penMenuOpen
                    ? 'bg-surface text-brand shadow-xs ring-1 ring-brand/40'
                    : 'bg-surface text-brand shadow-xs'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <ActivePenIcon className="w-4 h-4" aria-hidden="true" />
            </button>

            <FloatingPopover
              open={penMenuOpen}
              anchorRef={penBtnRef}
              onClose={() => setPenMenuOpen(false)}
              align="end"
              preferredPlacement="top"
              minWidth={192}
              maxWidth={220}
              estimatedHeight={104}
              className="overflow-hidden"
            >
              <div
                role="menu"
                aria-label="Pilihan jenis pulpen"
                data-testid="sig-pen-menu"
                className="p-1.5 space-y-0.5"
              >
                {PEN_OPTIONS.map((option) => {
                  const active = penType === option.value && isPen;
                  const Icon = option.value === 'ballpoint' ? PenLine : Feather;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      data-testid={`sig-pen-${option.value}`}
                      onClick={() => {
                        setPenType(option.value);
                        selectTool('pen');
                        setPenMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:bg-surface-subtle ${
                        active
                          ? 'bg-brand-soft/60 text-brand font-medium'
                          : 'text-ink hover:bg-surface-subtle'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5 min-w-0">
                        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{option.label}</span>
                      </span>
                      {active ? (
                        <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </FloatingPopover>

            {/* Eraser tool toggle button */}
            <button
              type="button"
              aria-pressed={isEraser}
              data-testid="sig-draw-eraser-btn"
              onClick={handleToggleEraser}
              aria-label={
                isEraser ? 'Matikan mode penghapus' : 'Gunakan penghapus sebagian'
              }
              title="Penghapus"
              className={`${toolBtnBase} ${
                isEraser
                  ? 'bg-surface text-brand shadow-xs ring-1 ring-brand/40'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <Eraser className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Direct horizontal thickness seekbar (visible whenever Pen or Eraser tool is active) */}
        {isPen || isEraser ? (
          <div
            data-testid="sig-thickness-inline"
            className="mx-auto flex w-full max-w-xs items-center gap-3 px-1 py-0.5 select-none"
          >
            <span
              aria-hidden="true"
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                isEraser ? 'border border-ink-muted bg-surface' : 'bg-ink-muted'
              }`}
            />

            <input
              type="range"
              data-testid="sig-thickness-slider"
              aria-label={`Ukuran ${activeConfig.label}`}
              min={activeConfig.min}
              max={activeConfig.max}
              step={activeConfig.step}
              value={activeThickness}
              onChange={(event) =>
                setThicknessValue(Number.parseFloat(event.target.value))
              }
              className="w-full h-1.5 rounded-full bg-border-strong accent-brand cursor-pointer"
            />

            <span className="inline-flex items-center justify-center w-5 h-5 shrink-0">
              <span
                data-testid="sig-thickness-preview"
                aria-hidden="true"
                className={`rounded-full block transition-all duration-100 ${
                  isEraser ? 'border-[1.5px] border-ink bg-surface' : 'bg-ink'
                }`}
                style={{
                  width: `${bulletSize}px`,
                  height: `${bulletHeight}px`,
                  transform:
                    !isEraser && penType === 'fountain' ? 'rotate(-32deg)' : undefined,
                }}
              />
            </span>
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="text-xs text-danger leading-snug">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
