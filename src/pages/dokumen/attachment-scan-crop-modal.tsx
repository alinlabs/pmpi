import { Check, Crop, Loader2, RotateCcw, ScanLine, Sparkles } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Button } from '../../components/button';
import { Modal, ModalHeader } from '../../components/modal';
import {
  computePixelCropRect,
  createOriginalAttachmentScanParams,
  exportPreparedDocumentAttachment,
  normalizeAttachmentDisplayName,
  prepareDocumentScanSourceFromDataUrl,
  prepareDocumentScanSourceFromFile,
  rebuildPreparedDocumentScanSourceWithQuad,
  renderOriginalSourceToCanvas,
  renderPreparedDocumentToCanvas,
  stripAttachmentImageExtension,
  type DocumentAttachmentScanParams,
  type DocumentScanMode,
  type PreparedDocumentScanSource,
  type RenderedDocumentAttachmentResult,
} from '../../features/documents/document-attachment-scan';
import {
  autoDetectDocumentQuad,
  clampNormalizedQuad,
  FULL_NORMALIZED_QUAD,
  hasActivePerspectiveWarp,
  orderQuadCorners,
  type NormalizedQuad,
  type Point2D,
} from '../../features/documents/document-perspective-scanner';
import {
  FULL_NORMALIZED_CROP,
  composeNormalizedCrop,
  hasActiveCropChange,
  panCropRect,
  updateCropFromHandle8,
  type BoxHandle8,
  type NormalizedCropRect,
} from '../../features/documents/signature-transform-utils';

export type AttachmentScanSourceInput =
  | { kind: 'file'; file: File; name: string }
  | { kind: 'data-url'; dataUrl: string; name: string };

export interface AttachmentScanCropModalProps {
  open: boolean;
  source: AttachmentScanSourceInput | null;
  maxSidePx?: number;
  maxDataUrlLength?: number;
  title?: string;
  initialName?: string;
  nameLabel?: string;
  namePlaceholder?: string;
  allowEmptyName?: boolean;
  onClose: () => void;
  onSave: (result: RenderedDocumentAttachmentResult, fileName: string) => void;
}

type EditorMode = 'preview' | 'crop' | 'corners';
type CornerKey = 'topLeft' | 'topRight' | 'bottomRight' | 'bottomLeft';

interface CropDragState {
  kind: 'handle' | 'pan';
  handle?: BoxHandle8;
  startClientX: number;
  startClientY: number;
  startCrop: NormalizedCropRect;
  boxWidth: number;
  boxHeight: number;
}

interface CornerDragState {
  corner: CornerKey;
  frameRect: DOMRect;
}

const SCAN_MODE_OPTIONS: ReadonlyArray<{ value: DocumentScanMode; label: string }> = [
  { value: 'original', label: 'Asli' },
  { value: 'scan-bw', label: 'Scan B&W' },
  { value: 'scan-color', label: 'Scan Warna' },
];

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

const CORNER_HANDLES: ReadonlyArray<{ key: CornerKey; testId: string; label: string }> = [
  { key: 'topLeft', testId: 'att-corner-handle-tl', label: 'Sudut kiri atas' },
  { key: 'topRight', testId: 'att-corner-handle-tr', label: 'Sudut kanan atas' },
  { key: 'bottomRight', testId: 'att-corner-handle-br', label: 'Sudut kanan bawah' },
  { key: 'bottomLeft', testId: 'att-corner-handle-bl', label: 'Sudut kiri bawah' },
];

const DEFAULT_FALLBACK_SCAN_PARAMS: DocumentAttachmentScanParams = {
  mode: 'original',
  threshold: 52,
  contrast: 84,
  backgroundBoost: 78,
  feather: 35,
};

function cloneQuad(quad: NormalizedQuad): NormalizedQuad {
  return {
    topLeft: { ...quad.topLeft },
    topRight: { ...quad.topRight },
    bottomRight: { ...quad.bottomRight },
    bottomLeft: { ...quad.bottomLeft },
  };
}

function areQuadsEqual(a: NormalizedQuad, b: NormalizedQuad, eps: number = 0.002): boolean {
  return (
    Math.hypot(a.topLeft.x - b.topLeft.x, a.topLeft.y - b.topLeft.y) <= eps &&
    Math.hypot(a.topRight.x - b.topRight.x, a.topRight.y - b.topRight.y) <= eps &&
    Math.hypot(a.bottomRight.x - b.bottomRight.x, a.bottomRight.y - b.bottomRight.y) <= eps &&
    Math.hypot(a.bottomLeft.x - b.bottomLeft.x, a.bottomLeft.y - b.bottomLeft.y) <= eps
  );
}

export function AttachmentScanCropModal({
  open,
  source,
  maxSidePx = 1400,
  maxDataUrlLength = 1_600_000,
  title = 'Crop & Efek Scan Lampiran',
  initialName,
  nameLabel = 'Nama Lampiran',
  namePlaceholder = 'Contoh: Surat Keterangan Dokter',
  allowEmptyName = false,
  onClose,
  onSave,
}: AttachmentScanCropModalProps) {
  const titleId = useId();
  const nameInputId = useId();
  const maskId = useId();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const preparedRef = useRef<PreparedDocumentScanSource | null>(null);
  const fullProcessedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const appliedCropRef = useRef<NormalizedCropRect>(FULL_NORMALIZED_CROP);
  const pendingCropRef = useRef<NormalizedCropRect>(FULL_NORMALIZED_CROP);
  const pendingQuadRef = useRef<NormalizedQuad>(cloneQuad(FULL_NORMALIZED_QUAD));
  const cropDragRef = useRef<CropDragState | null>(null);
  const cornerDragRef = useRef<CornerDragState | null>(null);
  const renderRafRef = useRef<number | null>(null);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scanParams, setScanParams] =
    useState<DocumentAttachmentScanParams>(DEFAULT_FALLBACK_SCAN_PARAMS);
  const [defaultParams, setDefaultParams] =
    useState<DocumentAttachmentScanParams>(DEFAULT_FALLBACK_SCAN_PARAMS);
  const [editorMode, setEditorMode] = useState<EditorMode>('preview');
  const [appliedCrop, setAppliedCrop] = useState<NormalizedCropRect>(FULL_NORMALIZED_CROP);
  const [pendingCrop, setPendingCrop] = useState<NormalizedCropRect>(FULL_NORMALIZED_CROP);
  const [appliedQuad, setAppliedQuad] = useState<NormalizedQuad>(
    cloneQuad(FULL_NORMALIZED_QUAD),
  );
  const [pendingQuad, setPendingQuad] = useState<NormalizedQuad>(
    cloneQuad(FULL_NORMALIZED_QUAD),
  );
  const [autoDetected, setAutoDetected] = useState(false);
  const [manualCornersEdited, setManualCornersEdited] = useState(false);
  const [previewDims, setPreviewDims] = useState<{ width: number; height: number } | null>(
    null,
  );
  const [editedName, setEditedName] = useState('');
  const [sourceReadyVersion, setSourceReadyVersion] = useState(0);

  appliedCropRef.current = appliedCrop;
  pendingCropRef.current = pendingCrop;
  pendingQuadRef.current = pendingQuad;

  const paintPreviewCanvas = useCallback((cropOverride?: NormalizedCropRect) => {
    const canvas = canvasRef.current;
    const fullCanvas = fullProcessedCanvasRef.current;
    if (!canvas || !fullCanvas) return;

    const activeCrop = cropOverride ?? appliedCropRef.current;
    const pixelRect = computePixelCropRect(
      fullCanvas.width,
      fullCanvas.height,
      activeCrop,
    );

    canvas.width = pixelRect.sw;
    canvas.height = pixelRect.sh;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, pixelRect.sw, pixelRect.sh);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      fullCanvas,
      pixelRect.sx,
      pixelRect.sy,
      pixelRect.sw,
      pixelRect.sh,
      0,
      0,
      pixelRect.sw,
      pixelRect.sh,
    );
    setPreviewDims({ width: pixelRect.sw, height: pixelRect.sh });
  }, []);

  const paintOriginalSourceCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const prepared = preparedRef.current;
    if (!canvas || !prepared) return;

    const origCanvas = renderOriginalSourceToCanvas(prepared);
    if (!origCanvas) return;
    canvas.width = origCanvas.width;
    canvas.height = origCanvas.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, origCanvas.width, origCanvas.height);
    ctx.drawImage(origCanvas, 0, 0);
  }, []);

  const rerenderProcessedSource = useCallback(
    (nextParams: DocumentAttachmentScanParams, cropOverride?: NormalizedCropRect) => {
      const prepared = preparedRef.current;
      if (!prepared) return;
      if (renderRafRef.current !== null) {
        cancelAnimationFrame(renderRafRef.current);
      }
      renderRafRef.current = requestAnimationFrame(() => {
        renderRafRef.current = null;
        const processed = renderPreparedDocumentToCanvas(prepared, nextParams);
        if (!processed) return;
        fullProcessedCanvasRef.current = processed;
        paintPreviewCanvas(cropOverride);
      });
    },
    [paintPreviewCanvas],
  );

  useEffect(() => {
    if (!open || !source) {
      preparedRef.current = null;
      fullProcessedCanvasRef.current = null;
      cropDragRef.current = null;
      cornerDragRef.current = null;
      if (renderRafRef.current !== null) {
        cancelAnimationFrame(renderRafRef.current);
        renderRafRef.current = null;
      }
      setLoading(false);
      setSaving(false);
      setError(null);
      setEditorMode('preview');
      setAppliedCrop(FULL_NORMALIZED_CROP);
      setPendingCrop(FULL_NORMALIZED_CROP);
      setAppliedQuad(cloneQuad(FULL_NORMALIZED_QUAD));
      setPendingQuad(cloneQuad(FULL_NORMALIZED_QUAD));
      setAutoDetected(false);
      setManualCornersEdited(false);
      setPreviewDims(null);
      setSourceReadyVersion(0);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setSaving(false);
    setError(null);
    setEditorMode('preview');
    setAppliedCrop(FULL_NORMALIZED_CROP);
    setPendingCrop(FULL_NORMALIZED_CROP);
    appliedCropRef.current = FULL_NORMALIZED_CROP;
    pendingCropRef.current = FULL_NORMALIZED_CROP;
    setAppliedQuad(cloneQuad(FULL_NORMALIZED_QUAD));
    setPendingQuad(cloneQuad(FULL_NORMALIZED_QUAD));
    pendingQuadRef.current = cloneQuad(FULL_NORMALIZED_QUAD);
    setAutoDetected(false);
    setManualCornersEdited(false);
    setPreviewDims(null);
    setSourceReadyVersion(0);
    setEditedName(
      initialName !== undefined
        ? initialName
        : stripAttachmentImageExtension(source.name),
    );

    const loadPromise =
      source.kind === 'file'
        ? prepareDocumentScanSourceFromFile(source.file, 1400, { autoDetect: false })
        : prepareDocumentScanSourceFromDataUrl(source.dataUrl, 1400, { autoDetect: false });

    loadPromise
      .then((prepared) => {
        if (cancelled) return;
        preparedRef.current = prepared;
        const initialParams: DocumentAttachmentScanParams =
          createOriginalAttachmentScanParams(prepared.defaultParams);
        setDefaultParams(prepared.defaultParams);
        setScanParams(initialParams);
        setAutoDetected(prepared.autoDetected);
        setAppliedQuad(cloneQuad(prepared.activeQuad));
        setPendingQuad(cloneQuad(prepared.activeQuad));
        pendingQuadRef.current = cloneQuad(prepared.activeQuad);

        const processed = renderPreparedDocumentToCanvas(prepared, initialParams);
        if (processed) {
          fullProcessedCanvasRef.current = processed;
          setLoading(false);
          setSourceReadyVersion((prev) => prev + 1);
        } else {
          setLoading(false);
          setError('Gagal merender pratinjau lampiran.');
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setLoading(false);
        setError(
          err instanceof Error ? err.message : 'Gagal memuat gambar lampiran.',
        );
      });

    return () => {
      cancelled = true;
      if (renderRafRef.current !== null) {
        cancelAnimationFrame(renderRafRef.current);
        renderRafRef.current = null;
      }
    };
  }, [open, source, initialName]);

  // Guaranteed post-commit paint whenever canvas mounts or mode switches between original (corners) & warped preview
  useEffect(() => {
    if (!open || loading || sourceReadyVersion === 0) return;
    if (editorMode === 'corners') {
      paintOriginalSourceCanvas();
    } else {
      paintPreviewCanvas(appliedCropRef.current);
    }
  }, [open, loading, sourceReadyVersion, editorMode, paintOriginalSourceCanvas, paintPreviewCanvas]);

  const updateParam = <K extends keyof DocumentAttachmentScanParams>(
    key: K,
    value: DocumentAttachmentScanParams[K],
  ) => {
    setError(null);
    setScanParams((prev) => {
      const next = { ...prev, [key]: value };
      rerenderProcessedSource(next);
      return next;
    });
  };

  const applyQuadAndRebuild = useCallback(
    (nextQuadRaw: NormalizedQuad, opts?: { markManual?: boolean }) => {
      const prepared = preparedRef.current;
      if (!prepared) return null;

      const ordered = orderQuadCorners([
        nextQuadRaw.topLeft,
        nextQuadRaw.topRight,
        nextQuadRaw.bottomRight,
        nextQuadRaw.bottomLeft,
      ]);
      const clamped = clampNormalizedQuad(ordered);
      const rebuilt = rebuildPreparedDocumentScanSourceWithQuad(prepared, clamped, 1400);
      preparedRef.current = rebuilt;

      // Preserve user's chosen scan mode (B&W / Warna / Asli), update adaptive threshold on newly warped interior
      const nextScanParams: DocumentAttachmentScanParams = {
        ...rebuilt.defaultParams,
        mode: scanParams.mode,
      };
      setDefaultParams(rebuilt.defaultParams);
      setScanParams(nextScanParams);
      setAppliedQuad(cloneQuad(clamped));
      setPendingQuad(cloneQuad(clamped));
      pendingQuadRef.current = cloneQuad(clamped);
      if (opts?.markManual) {
        setManualCornersEdited(!areQuadsEqual(clamped, rebuilt.detectedQuad));
      }

      // Reset fine rectangular crop after changing perspective geometry
      appliedCropRef.current = FULL_NORMALIZED_CROP;
      pendingCropRef.current = FULL_NORMALIZED_CROP;
      setAppliedCrop(FULL_NORMALIZED_CROP);
      setPendingCrop(FULL_NORMALIZED_CROP);

      const processed = renderPreparedDocumentToCanvas(rebuilt, nextScanParams);
      if (processed) {
        fullProcessedCanvasRef.current = processed;
      }
      setEditorMode('preview');
      setSourceReadyVersion((prev) => prev + 1);
      return rebuilt;
    },
    [scanParams.mode],
  );

  const commitPendingCrop = useCallback((): NormalizedCropRect => {
    const pending = pendingCropRef.current;
    const currentApplied = appliedCropRef.current;
    const nextApplied = hasActiveCropChange(pending)
      ? composeNormalizedCrop(currentApplied, pending)
      : currentApplied;

    appliedCropRef.current = nextApplied;
    pendingCropRef.current = FULL_NORMALIZED_CROP;
    setAppliedCrop(nextApplied);
    setPendingCrop(FULL_NORMALIZED_CROP);
    setEditorMode('preview');
    paintPreviewCanvas(nextApplied);
    return nextApplied;
  }, [paintPreviewCanvas]);

  const handleToggleCrop = () => {
    setError(null);
    if (editorMode === 'crop') {
      commitPendingCrop();
      return;
    }
    if (editorMode === 'corners') {
      applyQuadAndRebuild(pendingQuadRef.current, { markManual: true });
    }
    pendingCropRef.current = FULL_NORMALIZED_CROP;
    setPendingCrop(FULL_NORMALIZED_CROP);
    setEditorMode('crop');
  };

  const handleToggleCorners = () => {
    setError(null);
    if (editorMode === 'corners') {
      applyQuadAndRebuild(pendingQuadRef.current, { markManual: true });
      return;
    }
    if (editorMode === 'crop') {
      commitPendingCrop();
    }
    pendingQuadRef.current = cloneQuad(appliedQuad);
    setPendingQuad(cloneQuad(appliedQuad));
    setEditorMode('corners');
  };

  const handleRedetectCorners = () => {
    const prepared = preparedRef.current;
    if (!prepared) return;
    setError(null);
    const detection = autoDetectDocumentQuad(
      prepared.sourceRgba,
      prepared.sourceWidth,
      prepared.sourceHeight,
    );
    const next = cloneQuad(detection.quad);
    preparedRef.current = {
      ...prepared,
      detectedQuad: next,
      autoDetected: detection.detected,
      detectionConfidence: detection.confidence,
    };
    setAutoDetected(detection.detected);
    setManualCornersEdited(false);
    pendingQuadRef.current = next;
    setPendingQuad(next);
  };

  const handleResetCornersToFull = () => {
    setError(null);
    if (editorMode === 'corners') {
      const full = cloneQuad(FULL_NORMALIZED_QUAD);
      pendingQuadRef.current = full;
      setPendingQuad(full);
      setManualCornersEdited(false);
      return;
    }
    applyQuadAndRebuild(FULL_NORMALIZED_QUAD, { markManual: true });
  };

  const handleResetAll = () => {
    setError(null);
    const prepared = preparedRef.current;
    if (prepared) {
      const resetQuad = cloneQuad(FULL_NORMALIZED_QUAD);
      const rebuilt = rebuildPreparedDocumentScanSourceWithQuad(prepared, resetQuad, 1400);
      preparedRef.current = rebuilt;
      const resetParams = createOriginalAttachmentScanParams(rebuilt.defaultParams);
      setDefaultParams(rebuilt.defaultParams);
      setScanParams(resetParams);
      setAppliedQuad(resetQuad);
      setPendingQuad(resetQuad);
      pendingQuadRef.current = resetQuad;
      setAutoDetected(false);
      setManualCornersEdited(false);
      const processed = renderPreparedDocumentToCanvas(rebuilt, resetParams);
      if (processed) {
        fullProcessedCanvasRef.current = processed;
      }
    } else {
      setScanParams(createOriginalAttachmentScanParams(defaultParams));
    }
    appliedCropRef.current = FULL_NORMALIZED_CROP;
    pendingCropRef.current = FULL_NORMALIZED_CROP;
    setAppliedCrop(FULL_NORMALIZED_CROP);
    setPendingCrop(FULL_NORMALIZED_CROP);
    setEditorMode('preview');
    setSourceReadyVersion((prev) => prev + 1);
  };

  const updateCropFromDrag = (drag: CropDragState, clientX: number, clientY: number) => {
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
            Math.min(0.85, 24 / drag.boxWidth),
            Math.min(0.85, 24 / drag.boxHeight),
          );
    pendingCropRef.current = nextCrop;
    setPendingCrop(nextCrop);
  };

  const handleCropBoxPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (editorMode !== 'crop' || !frameRef.current) return;
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    event.preventDefault();
    const rect = frameRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    cropDragRef.current = {
      kind: 'pan',
      startClientX: event.clientX,
      startClientY: event.clientY,
      startCrop: { ...pendingCropRef.current },
      boxWidth: rect.width,
      boxHeight: rect.height,
    };
  };

  const handleHandlePointerDown = (
    handle: BoxHandle8,
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => {
    if (!frameRef.current) return;
    event.stopPropagation();
    event.preventDefault();
    const rect = frameRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    cropDragRef.current = {
      kind: 'handle',
      handle,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startCrop: { ...pendingCropRef.current },
      boxWidth: rect.width,
      boxHeight: rect.height,
    };
  };

  const handleCropDragMove = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = cropDragRef.current;
    if (!drag || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    event.preventDefault();
    updateCropFromDrag(drag, event.clientX, event.clientY);
  };

  const handleCropDragEnd = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    cropDragRef.current = null;
  };

  const handleCornerPointerDown = (
    corner: CornerKey,
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => {
    if (!frameRef.current) return;
    event.stopPropagation();
    event.preventDefault();
    const rect = frameRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    cornerDragRef.current = { corner, frameRect: rect };
  };

  const handleCornerPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = cornerDragRef.current;
    if (!drag || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    event.preventDefault();
    const nx = Math.min(1, Math.max(0, (event.clientX - drag.frameRect.left) / drag.frameRect.width));
    const ny = Math.min(1, Math.max(0, (event.clientY - drag.frameRect.top) / drag.frameRect.height));
    const nextPoint: Point2D = { x: nx, y: ny };
    setPendingQuad((prev) => {
      const updated: NormalizedQuad = { ...prev, [drag.corner]: nextPoint };
      pendingQuadRef.current = updated;
      return updated;
    });
  };

  const handleCornerPointerEnd = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    cornerDragRef.current = null;
  };

  const handleSave = () => {
    let activePrepared = preparedRef.current;
    if (!activePrepared || !source) return;

    setSaving(true);
    setError(null);
    try {
      let activeScanParams = scanParams;
      let effectiveCrop = appliedCropRef.current;

      if (editorMode === 'corners') {
        const ordered = orderQuadCorners([
          pendingQuadRef.current.topLeft,
          pendingQuadRef.current.topRight,
          pendingQuadRef.current.bottomRight,
          pendingQuadRef.current.bottomLeft,
        ]);
        activePrepared = rebuildPreparedDocumentScanSourceWithQuad(
          activePrepared,
          ordered,
          1400,
        );
        preparedRef.current = activePrepared;
        activeScanParams = {
          ...activePrepared.defaultParams,
          mode: scanParams.mode,
        };
        effectiveCrop = FULL_NORMALIZED_CROP;
      } else if (editorMode === 'crop') {
        effectiveCrop = composeNormalizedCrop(
          appliedCropRef.current,
          pendingCropRef.current,
        );
      }

      const result = exportPreparedDocumentAttachment({
        source: activePrepared,
        scanParams: activeScanParams,
        crop: effectiveCrop,
        maxSidePx,
        maxDataUrlLength,
      });
      const fallbackName = allowEmptyName
        ? ''
        : stripAttachmentImageExtension(source.name) || source.name;
      const finalName = allowEmptyName
        ? editedName.replace(/\s+/g, ' ').trim().slice(0, 140)
        : normalizeAttachmentDisplayName(editedName, fallbackName);
      onSave(result, finalName);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan gambar lampiran.',
      );
      setSaving(false);
    }
  };

  const isCropped = hasActiveCropChange(appliedCrop);
  const isWarped = hasActivePerspectiveWarp(appliedQuad);
  const hasPendingCrop = editorMode === 'crop' && hasActiveCropChange(pendingCrop);

  const statusTags: string[] = [];
  if (previewDims) {
    statusTags.push(`${previewDims.width} × ${previewDims.height} px`);
  }
  if (isWarped) {
    statusTags.push(
      manualCornersEdited
        ? 'Sudut disesuaikan'
        : autoDetected
          ? 'Otomatis diluruskan'
          : 'Diluruskan',
    );
  }
  if (isCropped) {
    statusTags.push('Dipotong');
  }
  const subtitle = source
    ? statusTags.length > 0
      ? `${source.name} · ${statusTags.join(' · ')}`
      : source.name
    : undefined;

  const polygonPointsAttr = [
    pendingQuad.topLeft,
    pendingQuad.topRight,
    pendingQuad.bottomRight,
    pendingQuad.bottomLeft,
  ]
    .map((p) => `${(p.x * 100).toFixed(2)},${(p.y * 100).toFixed(2)}`)
    .join(' ');

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      titleId={titleId}
      closeOnBackdropClick={false}
      bodyClassName="p-4 space-y-3"
      header={
        <ModalHeader
          title={title}
          titleId={titleId}
          subtitle={subtitle}
          onClose={onClose}
          closeDisabled={saving}
        />
      }
      footer={
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 w-full">
          <p className="text-xs text-ink-muted leading-snug">
            {editorMode === 'corners'
              ? 'Geser 4 titik sudut ke tepi kertas, atau tekan Deteksi Otomatis, lalu tekan Terapkan Sudut.'
              : scanParams.mode === 'original'
                ? 'Gambar asli siap disimpan. Pilih Scan B&W, Scan Warna, Sudut Kertas, atau Potong jika perlu diedit.'
                : 'Latar putih solid tanpa transparansi agar teks jelas.'}
          </p>
          <div className="flex items-center justify-end gap-2 shrink-0">
            <Button
              type="button"
              variant="tertiary"
              size="sm"
              disabled={saving}
              onClick={onClose}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              data-testid="att-editor-save-btn"
              disabled={loading || saving || !previewDims}
              onClick={handleSave}
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{saving ? 'Menyimpan...' : 'Simpan Lampiran'}</span>
            </Button>
          </div>
        </div>
      }
    >
      {/* Preview stage — solid neutral backdrop (never transparency checkerboard) */}
      <div
        data-testid="att-editor-stage"
        className="relative w-full min-h-[220px] max-h-[42vh] rounded-lg border border-border-base bg-surface-subtle p-2.5 sm:p-3 flex items-center justify-center overflow-hidden select-none"
      >
        {loading ? (
          <div className="flex flex-col items-center gap-2 py-10 text-ink-secondary">
            <Loader2 className="w-6 h-6 animate-spin text-brand" aria-hidden="true" />
            <span className="text-xs font-medium">
              Memuat gambar lampiran...
            </span>
          </div>
        ) : (
          <div
            ref={frameRef}
            data-testid="att-editor-frame"
            className="relative inline-flex max-w-full max-h-[38vh] bg-white shadow-sm ring-1 ring-border-base"
          >
            <canvas
              ref={canvasRef}
              data-testid="att-editor-canvas"
              className="block max-w-full max-h-[38vh] w-auto h-auto"
            />

            {editorMode === 'corners' ? (
              <div
                data-testid="att-editor-corners-overlay"
                className="absolute inset-0 z-20"
              >
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  <defs>
                    <mask id={maskId}>
                      <rect x="0" y="0" width="100" height="100" fill="white" />
                      <polygon points={polygonPointsAttr} fill="black" />
                    </mask>
                  </defs>
                  <rect
                    x="0"
                    y="0"
                    width="100"
                    height="100"
                    fill="rgba(15, 23, 42, 0.45)"
                    mask={`url(#${maskId})`}
                  />
                  <polygon
                    points={polygonPointsAttr}
                    fill="none"
                    stroke="rgba(255,255,255,0.9)"
                    strokeWidth="1.2"
                    vectorEffect="non-scaling-stroke"
                  />
                  <polygon
                    points={polygonPointsAttr}
                    fill="none"
                    stroke="#2563eb"
                    strokeWidth="2.2"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>

                {CORNER_HANDLES.map(({ key, testId, label }) => {
                  const pt = pendingQuad[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      data-testid={testId}
                      aria-label={`${label} dokumen`}
                      onPointerDown={(event) => handleCornerPointerDown(key, event)}
                      onPointerMove={handleCornerPointerMove}
                      onPointerUp={handleCornerPointerEnd}
                      onPointerCancel={handleCornerPointerEnd}
                      style={{
                        left: `${pt.x * 100}%`,
                        top: `${pt.y * 100}%`,
                      }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-brand border-2 border-white shadow-md flex items-center justify-center cursor-grab active:cursor-grabbing touch-none focus:outline-none focus:ring-2 focus:ring-focus-ring"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-white" />
                    </button>
                  );
                })}
              </div>
            ) : null}

            {editorMode === 'crop' ? (
              <div
                data-testid="att-editor-crop-overlay"
                className="absolute inset-0 z-20"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 bg-slate-900/45"
                  style={{ height: `${pendingCrop.y0 * 100}%` }}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 bg-slate-900/45"
                  style={{ height: `${(1 - pendingCrop.y1) * 100}%` }}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-0 bg-slate-900/45"
                  style={{
                    top: `${pendingCrop.y0 * 100}%`,
                    height: `${(pendingCrop.y1 - pendingCrop.y0) * 100}%`,
                    width: `${pendingCrop.x0 * 100}%`,
                  }}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute right-0 bg-slate-900/45"
                  style={{
                    top: `${pendingCrop.y0 * 100}%`,
                    height: `${(pendingCrop.y1 - pendingCrop.y0) * 100}%`,
                    width: `${(1 - pendingCrop.x1) * 100}%`,
                  }}
                />

                <div
                  data-testid="att-editor-crop-box"
                  onPointerDown={handleCropBoxPointerDown}
                  onPointerMove={handleCropDragMove}
                  onPointerUp={handleCropDragEnd}
                  onPointerCancel={handleCropDragEnd}
                  style={{
                    left: `${pendingCrop.x0 * 100}%`,
                    top: `${pendingCrop.y0 * 100}%`,
                    width: `${(pendingCrop.x1 - pendingCrop.x0) * 100}%`,
                    height: `${(pendingCrop.y1 - pendingCrop.y0) * 100}%`,
                  }}
                  className="absolute border-2 border-brand shadow-[0_0_0_1px_rgba(255,255,255,0.85)] cursor-move touch-none"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-1/3 border-l border-white/50"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-2/3 border-l border-white/50"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-1/3 border-t border-white/50"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-2/3 border-t border-white/50"
                  />

                  {HANDLE_8_CONFIG.map(({ handle, posCls, cursorCls }) => (
                    <button
                      key={handle}
                      type="button"
                      data-testid={`att-crop-handle-${handle}`}
                      aria-label="Tarik untuk memotong area gambar lampiran"
                      onPointerDown={(event) => handleHandlePointerDown(handle, event)}
                      onPointerMove={handleCropDragMove}
                      onPointerUp={handleCropDragEnd}
                      onPointerCancel={handleCropDragEnd}
                      className={`absolute w-3.5 h-3.5 rounded-sm bg-brand border-2 border-white shadow-sm touch-none ${posCls} ${cursorCls}`}
                    />
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* Editable attachment display name */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3">
        <label
          htmlFor={nameInputId}
          className="text-xs font-medium text-ink-secondary shrink-0 whitespace-nowrap"
        >
          {nameLabel}
        </label>
        <input
          id={nameInputId}
          type="text"
          maxLength={140}
          data-testid="att-editor-name-input"
          value={editedName}
          placeholder={namePlaceholder}
          disabled={loading || saving}
          onChange={(event) => setEditedName(event.target.value)}
          className="w-full h-9 rounded-lg border border-border-base bg-surface px-3 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-brand focus:ring-2 focus:ring-focus-ring/40 disabled:opacity-60"
        />
      </div>

      {/* Mode selector + Perspective Corners + Crop controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Mode tampilan lampiran"
          className="inline-flex items-center rounded-lg border border-border-base bg-surface-subtle p-1 gap-0.5"
        >
          {SCAN_MODE_OPTIONS.map((opt) => {
            const active = scanParams.mode === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                data-testid={`att-mode-${opt.value}`}
                disabled={loading || saving || editorMode === 'corners'}
                onClick={() => updateParam('mode', opt.value)}
                className={`px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                  active
                    ? 'bg-surface text-brand shadow-xs ring-1 ring-border-base'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant={editorMode === 'corners' ? 'primary' : 'secondary'}
            size="sm"
            data-testid="att-editor-corners-toggle"
            disabled={loading || saving || !previewDims}
            onClick={handleToggleCorners}
          >
            {editorMode === 'corners' ? (
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ScanLine className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{editorMode === 'corners' ? 'Terapkan Sudut' : 'Sudut Kertas'}</span>
          </Button>

          {editorMode === 'corners' ? (
            <>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                data-testid="att-editor-redetect-btn"
                disabled={loading || saving}
                onClick={handleRedetectCorners}
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{autoDetected ? 'Deteksi Ulang' : 'Deteksi Otomatis'}</span>
              </Button>
              <Button
                type="button"
                variant="tertiary"
                size="sm"
                data-testid="att-editor-reset-corners"
                disabled={loading || saving}
                onClick={handleResetCornersToFull}
              >
                <span>Penuh</span>
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant={editorMode === 'crop' ? 'primary' : 'secondary'}
                size="sm"
                data-testid="att-editor-crop-toggle"
                disabled={loading || saving || !previewDims}
                onClick={handleToggleCrop}
              >
                {editorMode === 'crop' ? (
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Crop className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>
                  {editorMode === 'crop'
                    ? hasPendingCrop
                      ? 'Terapkan Potongan'
                      : 'Selesai Potong'
                    : 'Potong'}
                </span>
              </Button>

              <Button
                type="button"
                variant="tertiary"
                size="sm"
                data-testid="att-editor-reset-all"
                disabled={loading || saving}
                onClick={handleResetAll}
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Scan enhancement sliders — NO transparency slider */}
      {editorMode !== 'corners' && scanParams.mode !== 'original' ? (
        <div
          data-testid="att-editor-scan-controls"
          className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 rounded-lg border border-border-base bg-surface-subtle/60 px-3.5 py-2.5"
        >
          {scanParams.mode === 'scan-bw' ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="att-scan-threshold" className="font-medium text-ink">
                  Ambang Batas
                </label>
                <span
                  data-testid="att-scan-threshold-value"
                  className="text-ink-secondary tabular-nums"
                >
                  {scanParams.threshold}%
                </span>
              </div>
              <input
                id="att-scan-threshold"
                data-testid="att-scan-threshold-slider"
                type="range"
                min={15}
                max={90}
                step={1}
                disabled={loading || saving}
                value={scanParams.threshold}
                onChange={(event) =>
                  updateParam('threshold', Number.parseInt(event.target.value, 10))
                }
                className="w-full h-1.5 rounded-full bg-border-strong accent-brand cursor-pointer"
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="att-scan-bg-boost" className="font-medium text-ink">
                  Bersihkan Latar
                </label>
                <span
                  data-testid="att-scan-bg-boost-value"
                  className="text-ink-secondary tabular-nums"
                >
                  {scanParams.backgroundBoost}%
                </span>
              </div>
              <input
                id="att-scan-bg-boost"
                data-testid="att-scan-bg-boost-slider"
                type="range"
                min={0}
                max={100}
                step={1}
                disabled={loading || saving}
                value={scanParams.backgroundBoost}
                onChange={(event) =>
                  updateParam(
                    'backgroundBoost',
                    Number.parseInt(event.target.value, 10),
                  )
                }
                className="w-full h-1.5 rounded-full bg-border-strong accent-brand cursor-pointer"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="att-scan-contrast" className="font-medium text-ink">
                Kontras
              </label>
              <span
                data-testid="att-scan-contrast-value"
                className="text-ink-secondary tabular-nums"
              >
                {scanParams.contrast}%
              </span>
            </div>
            <input
              id="att-scan-contrast"
              data-testid="att-scan-contrast-slider"
              type="range"
              min={10}
              max={100}
              step={1}
              disabled={loading || saving}
              value={scanParams.contrast}
              onChange={(event) =>
                updateParam('contrast', Number.parseInt(event.target.value, 10))
              }
              className="w-full h-1.5 rounded-full bg-border-strong accent-brand cursor-pointer"
            />
          </div>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-xs text-danger leading-snug">
          {error}
        </p>
      ) : null}
    </Modal>
  );
}
