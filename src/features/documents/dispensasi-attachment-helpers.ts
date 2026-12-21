export const MAX_ATTACHMENT_IMAGE_DATA_URL_LENGTH = 1_200_000;

const SAFE_ATTACHMENT_IMAGE_DATA_URL_REGEX =
  /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

/**
 * Default minimum width-to-height ratio (width / height) for Dispensasi attachment images.
 * Images taller than this (e.g. tall phone screenshots) are center-cropped vertically so
 * the image remains large, legible, and always fits on the same single A4 page.
 */
export const DISPENSASI_ATTACHMENT_MIN_ASPECT_RATIO = 1.05;

export function isSafeAttachmentImageDataUrl(value?: string | null): value is string {
  const clean = value?.trim() ?? '';
  if (!clean) return false;
  if (clean.length > MAX_ATTACHMENT_IMAGE_DATA_URL_LENGTH) return false;
  return SAFE_ATTACHMENT_IMAGE_DATA_URL_REGEX.test(clean);
}

export interface AttachmentCropAndFitResult {
  cropX: number;
  cropY: number;
  cropWidth: number;
  cropHeight: number;
  drawWidthMm: number;
  drawHeightMm: number;
  cropped: boolean;
}

/**
 * Computes source crop rectangle and PDF draw dimensions for a Dispensasi attachment image.
 * - If the image fits comfortably within maxWidthMm × maxHeightMm, it is scaled proportionally
 *   without cropping.
 * - If the image is too tall (naturalRatio < boxRatio), it is center-cropped vertically so
 *   it fills the right-hand attachment area cleanly and never pushes content to page 2.
 */
export function computeAttachmentCropAndFit(params: {
  naturalWidth: number;
  naturalHeight: number;
  maxWidthMm: number;
  maxHeightMm: number;
}): AttachmentCropAndFitResult {
  const { naturalWidth, naturalHeight, maxWidthMm, maxHeightMm } = params;
  const safeMaxW = Math.max(10, maxWidthMm);
  const safeMaxH = Math.max(10, maxHeightMm);

  if (
    !Number.isFinite(naturalWidth) ||
    !Number.isFinite(naturalHeight) ||
    naturalWidth <= 0 ||
    naturalHeight <= 0
  ) {
    return {
      cropX: 0,
      cropY: 0,
      cropWidth: 0,
      cropHeight: 0,
      drawWidthMm: safeMaxW,
      drawHeightMm: safeMaxH,
      cropped: false,
    };
  }

  const boxRatio = safeMaxW / safeMaxH;
  const imgRatio = naturalWidth / naturalHeight;

  if (imgRatio < boxRatio) {
    // Too tall for the remaining page height -> center-crop vertically
    const cropWidth = naturalWidth;
    const cropHeight = naturalWidth / boxRatio;
    const cropY = Math.max(0, (naturalHeight - cropHeight) / 2);
    return {
      cropX: 0,
      cropY,
      cropWidth,
      cropHeight,
      drawWidthMm: safeMaxW,
      drawHeightMm: safeMaxH,
      cropped: true,
    };
  }

  // Landscape or comfortably proportioned -> fit within maxWidthMm × maxHeightMm without cropping
  const drawWidthMm = safeMaxW;
  const drawHeightMm = safeMaxW / imgRatio;
  return {
    cropX: 0,
    cropY: 0,
    cropWidth: naturalWidth,
    cropHeight: naturalHeight,
    drawWidthMm,
    drawHeightMm,
    cropped: false,
  };
}

export interface ProcessedAttachmentImage {
  dataUrl: string;
  width: number;
  height: number;
  cropped: boolean;
}

/**
 * Browser helper: decodes an uploaded attachment image file, auto-crops vertically if it is
 * taller than the single-page aspect cap, and compresses it to a crisp JPEG/PNG data URL.
 */
export async function processDispensasiAttachmentFile(
  file: File,
  options?: {
    maxWidthPx?: number;
    minAspectRatio?: number;
    jpegQuality?: number;
  },
): Promise<ProcessedAttachmentImage> {
  if (!file.type || !file.type.startsWith('image/')) {
    throw new Error('Format file lampiran harus berupa gambar (PNG, JPG, atau WebP).');
  }

  const maxWidthPx = options?.maxWidthPx ?? 1000;
  const minAspectRatio = options?.minAspectRatio ?? DISPENSASI_ATTACHMENT_MIN_ASPECT_RATIO;
  const jpegQuality = options?.jpegQuality ?? 0.84;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca gambar lampiran.'));
      el.src = objectUrl;
    });

    const natW = Math.max(1, img.naturalWidth || 1);
    const natH = Math.max(1, img.naturalHeight || 1);
    const natRatio = natW / natH;

    let cropX = 0;
    let cropY = 0;
    let cropW = natW;
    let cropH = natH;
    let cropped = false;

    if (natRatio < minAspectRatio) {
      cropH = Math.max(1, Math.round(natW / minAspectRatio));
      cropY = Math.max(0, Math.round((natH - cropH) / 2));
      cropped = true;
    }

    const scale = Math.min(1, maxWidthPx / cropW);
    const outW = Math.max(1, Math.round(cropW * scale));
    const outH = Math.max(1, Math.round(cropH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas tidak tersedia di browser ini.');
    }

    // Paint clean white backing before drawing JPEG so transparent PNGs stay crisp
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outW, outH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, outW, outH);

    let dataUrl = canvas.toDataURL('image/jpeg', jpegQuality);
    if (dataUrl.length > MAX_ATTACHMENT_IMAGE_DATA_URL_LENGTH) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.68);
    }
    if (!isSafeAttachmentImageDataUrl(dataUrl)) {
      throw new Error('Ukuran gambar lampiran terlalu besar setelah dikompres.');
    }

    return {
      dataUrl,
      width: outW,
      height: outH,
      cropped,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
