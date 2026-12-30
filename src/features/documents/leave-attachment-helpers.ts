import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

export type LeaveAttachmentMimeType =
  | 'image/png'
  | 'image/jpeg'
  | 'image/webp'
  | 'application/pdf';

export interface LeaveAttachmentItem {
  id: string;
  name: string;
  mimeType: LeaveAttachmentMimeType;
  sizeBytes: number;
  dataUrl: string;
  width?: number;
  height?: number;
  pageCount?: number;
}

export const MAX_LEAVE_ATTACHMENTS = 10;
export const MAX_LEAVE_ATTACHMENT_PDF_BYTES = 2_500_000;
export const MAX_LEAVE_ATTACHMENT_DATA_URL_LENGTH = 3_600_000;
export const MAX_LEAVE_ATTACHMENT_IMAGE_SIDE_PX = 1400;

const SAFE_LEAVE_ATTACHMENT_DATA_URL_REGEX =
  /^data:(?:image\/(?:png|jpeg|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/;

export function isSafeLeaveAttachmentDataUrl(
  value?: string | null,
): value is string {
  const clean = value?.trim() ?? '';
  if (!clean || clean.length > MAX_LEAVE_ATTACHMENT_DATA_URL_LENGTH) return false;
  return SAFE_LEAVE_ATTACHMENT_DATA_URL_REGEX.test(clean);
}

export function formatAttachmentFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function isPdfAttachment(item: Pick<LeaveAttachmentItem, 'mimeType'>): boolean {
  return item.mimeType === 'application/pdf';
}

function generateAttachmentId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `att-${crypto.randomUUID()}`;
  }
  return `att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function decodeBase64DataUrlToBytes(dataUrl: string): Uint8Array | null {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return null;
  const base64 = dataUrl.slice(commaIdx + 1);
  if (typeof atob === 'function') {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(base64, 'base64'));
  }
  return null;
}

function encodeBytesToBase64(bytes: Uint8Array): string {
  if (typeof btoa === 'function') {
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  throw new Error('Base64 encoder tidak tersedia.');
}

function hasPdfMagicHeader(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 5 &&
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2d // -
  );
}

/**
 * Browser helper: processes an uploaded image (PNG/JPG/WebP) or PDF file into a
 * stored LeaveAttachmentItem without cropping document photos.
 */
export async function processLeaveAttachmentFile(
  file: File,
): Promise<LeaveAttachmentItem> {
  const rawName = (file.name || 'lampiran').trim();
  const lowerName = rawName.toLowerCase();
  const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
  const isImage =
    file.type === 'image/png' ||
    file.type === 'image/jpeg' ||
    file.type === 'image/webp' ||
    /\.(png|jpe?g|webp)$/i.test(lowerName);

  if (!isPdf && !isImage) {
    throw new Error(
      'Format file lampiran harus berupa gambar (PNG, JPG, WebP) atau dokumen PDF.',
    );
  }

  if (isPdf) {
    if (file.size > MAX_LEAVE_ATTACHMENT_PDF_BYTES) {
      throw new Error(
        `Ukuran file PDF "${rawName}" melebihi batas maksimal 2,5 MB. Silakan kompres terlebih dahulu.`,
      );
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!hasPdfMagicHeader(bytes)) {
      throw new Error(`File "${rawName}" bukan dokumen PDF yang valid.`);
    }
    let pageCount = 1;
    try {
      const parsed = await PDFDocument.load(bytes, { ignoreEncryption: true });
      pageCount = parsed.getPageCount();
    } catch {
      throw new Error(`Dokumen PDF "${rawName}" rusak atau tidak dapat dibaca.`);
    }
    const dataUrl = `data:application/pdf;base64,${encodeBytesToBase64(bytes)}`;
    if (!isSafeLeaveAttachmentDataUrl(dataUrl)) {
      throw new Error(`Ukuran file PDF "${rawName}" terlalu besar untuk disimpan.`);
    }
    return {
      id: generateAttachmentId(),
      name: rawName.slice(0, 140),
      mimeType: 'application/pdf',
      sizeBytes: bytes.byteLength,
      dataUrl,
      pageCount,
    };
  }

  // Image processing — preserve full document frame (NO aggressive cropping)
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(new Error(`Gagal membaca gambar "${rawName}".`));
      el.src = objectUrl;
    });

    const natW = Math.max(1, img.naturalWidth || 1);
    const natH = Math.max(1, img.naturalHeight || 1);
    const longestSide = Math.max(natW, natH);
    const scale = Math.min(1, MAX_LEAVE_ATTACHMENT_IMAGE_SIDE_PX / longestSide);
    const outW = Math.max(1, Math.round(natW * scale));
    const outH = Math.max(1, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas tidak tersedia di browser ini.');
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outW, outH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, outW, outH);

    let dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    if (dataUrl.length > 1_600_000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.68);
    }
    if (!isSafeLeaveAttachmentDataUrl(dataUrl)) {
      throw new Error(`Ukuran gambar "${rawName}" terlalu besar setelah dikompres.`);
    }

    const base64Bytes = decodeBase64DataUrlToBytes(dataUrl);
    return {
      id: generateAttachmentId(),
      name: rawName.slice(0, 140),
      mimeType: 'image/jpeg',
      sizeBytes: base64Bytes?.byteLength ?? file.size,
      dataUrl,
      width: outW,
      height: outH,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Creates a safe Blob URL for previewing a stored PDF attachment in-app.
 */
export function createLeaveAttachmentBlobUrl(item: LeaveAttachmentItem): string | null {
  const bytes = decodeBase64DataUrlToBytes(item.dataUrl);
  if (!bytes) return null;
  const buffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
  return URL.createObjectURL(new Blob([buffer], { type: item.mimeType }));
}

function sanitizePdfTextAscii(text: string): string {
  return text.replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Appends all image and PDF leave attachments as trailing pages onto the
 * rendered PMPI-HRD-FRM-01-001 PDF document using pdf-lib.
 */
export async function appendLeaveAttachmentsToPdfBytes(
  basePdfBytes: Uint8Array,
  attachments?: readonly LeaveAttachmentItem[] | null,
): Promise<Uint8Array> {
  if (!attachments || attachments.length === 0) {
    return basePdfBytes;
  }

  const merged = await PDFDocument.load(basePdfBytes);
  const labelFont = await merged.embedFont(StandardFonts.HelveticaBold);
  const subFont = await merged.embedFont(StandardFonts.Helvetica);

  // Standard A4 portrait in points (210 × 297 mm)
  const A4_W = 595.28;
  const A4_H = 841.89;
  const MARGIN_X = 42;
  const MARGIN_TOP = 42;
  const MARGIN_BOTTOM = 42;
  const HEADER_H = 34;

  let modified = false;

  for (let i = 0; i < attachments.length; i += 1) {
    const att = attachments[i];
    if (!isSafeLeaveAttachmentDataUrl(att.dataUrl)) continue;
    const rawBytes = decodeBase64DataUrlToBytes(att.dataUrl);
    if (!rawBytes) continue;

    if (att.mimeType === 'application/pdf') {
      try {
        const srcPdf = await PDFDocument.load(rawBytes, { ignoreEncryption: true });
        const copiedPages = await merged.copyPages(srcPdf, srcPdf.getPageIndices());
        for (const copied of copiedPages) {
          merged.addPage(copied);
          modified = true;
        }
      } catch {
        // Fallback: skip unreadable PDF attachment without crashing main form preview
      }
      continue;
    }

    // Image attachment -> dedicated full A4 page with caption header
    try {
      const embedded =
        att.mimeType === 'image/png'
          ? await merged.embedPng(rawBytes)
          : await merged.embedJpg(rawBytes);
      const page = merged.addPage([A4_W, A4_H]);

      const titleText = sanitizePdfTextAscii(`Lampiran ${i + 1}: ${att.name}`);
      page.drawText(titleText.slice(0, 95), {
        x: MARGIN_X,
        y: A4_H - MARGIN_TOP - 10,
        size: 11,
        font: labelFont,
        color: rgb(0.08, 0.1, 0.14),
      });
      page.drawText('Dokumen pendukung permohonan cuti / izin', {
        x: MARGIN_X,
        y: A4_H - MARGIN_TOP - 23,
        size: 8.5,
        font: subFont,
        color: rgb(0.38, 0.42, 0.48),
      });
      page.drawLine({
        start: { x: MARGIN_X, y: A4_H - MARGIN_TOP - 30 },
        end: { x: A4_W - MARGIN_X, y: A4_H - MARGIN_TOP - 30 },
        thickness: 0.75,
        color: rgb(0.82, 0.85, 0.89),
      });

      const boxW = A4_W - MARGIN_X * 2;
      const boxH = A4_H - MARGIN_TOP - MARGIN_BOTTOM - HEADER_H - 8;
      const scale = Math.min(boxW / embedded.width, boxH / embedded.height, 1);
      const drawW = embedded.width * scale;
      const drawH = embedded.height * scale;
      const drawX = MARGIN_X + (boxW - drawW) / 2;
      const drawY = MARGIN_BOTTOM + (boxH - drawH) / 2;

      page.drawImage(embedded, {
        x: drawX,
        y: drawY,
        width: drawW,
        height: drawH,
      });
      modified = true;
    } catch {
      // Skip unsupported/corrupt image without breaking base PDF
    }
  }

  if (!modified) {
    return basePdfBytes;
  }
  return merged.save();
}
