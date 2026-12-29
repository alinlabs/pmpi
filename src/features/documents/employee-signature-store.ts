import { parseDateOnly } from '../../lib/date-only';
import { calculateLateMinutesFromTimes } from './surat-teguran-helpers';

export const EMPLOYEE_SIGNATURE_STORAGE_KEY = 'hr-pmpi-employee-signatures-v1';

const SAFE_SIGNATURE_DATA_URL_REGEX =
  /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

export const MAX_SIGNATURE_DATA_URL_LENGTH = 700_000;

export interface SavedEmployeeSignatureEntry {
  dataUrl: string;
  width: number;
  height: number;
  employeeName: string;
  employeeCode?: string;
  updatedAt: string;
}

export type DispensasiCheckboxGroup = {
  icc: boolean;
  lt: boolean;
  le: boolean;
};

export function isSafeSignatureDataUrl(value?: string | null): value is string {
  const clean = value?.trim() ?? '';
  if (!clean) return false;
  if (clean.length > MAX_SIGNATURE_DATA_URL_LENGTH) return false;
  return SAFE_SIGNATURE_DATA_URL_REGEX.test(clean);
}

export function normalizeEmployeeSignatureKey(params: {
  employeeCode?: string | null;
  fullName?: string | null;
}): string | null {
  const code = (params.employeeCode ?? '')
    .split('/')[0]
    ?.trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (code && !/^\d{16}$/.test(code)) {
    return `code:${code}`;
  }

  const name = (params.fullName ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (name) {
    return `name:${name}`;
  }

  return null;
}

export function fitSignatureDimensions(
  naturalWidth: number,
  naturalHeight: number,
  maxWidth: number,
  maxHeight: number,
): { width: number; height: number } {
  if (
    !Number.isFinite(naturalWidth) ||
    !Number.isFinite(naturalHeight) ||
    naturalWidth <= 0 ||
    naturalHeight <= 0
  ) {
    return {
      width: Math.min(maxWidth, maxHeight * 2.2),
      height: Math.min(maxHeight, maxWidth / 2.2),
    };
  }
  const scale = Math.min(maxWidth / naturalWidth, maxHeight / naturalHeight);
  return {
    width: naturalWidth * scale,
    height: naturalHeight * scale,
  };
}

export const SIGNATURE_LANDSCAPE_ASPECT_RATIO = 4 / 3;

export function fitCropIntoAspectBox(params: {
  cropWidth: number;
  cropHeight: number;
  maxWidth: number;
  maxHeight: number;
  aspectRatio: number;
}): {
  outWidth: number;
  outHeight: number;
  drawWidth: number;
  drawHeight: number;
  drawX: number;
  drawY: number;
} {
  const safeCropW = Math.max(1, params.cropWidth);
  const safeCropH = Math.max(1, params.cropHeight);
  const ratio =
    Number.isFinite(params.aspectRatio) && params.aspectRatio > 0
      ? params.aspectRatio
      : SIGNATURE_LANDSCAPE_ASPECT_RATIO;

  let outWidth = params.maxWidth;
  let outHeight = outWidth / ratio;
  if (outHeight > params.maxHeight) {
    outHeight = params.maxHeight;
    outWidth = outHeight * ratio;
  }
  outWidth = Math.max(4, Math.round(outWidth));
  outHeight = Math.max(3, Math.round(outWidth / ratio));

  const padScale = 0.9;
  const fitted = fitSignatureDimensions(
    safeCropW,
    safeCropH,
    outWidth * padScale,
    outHeight * padScale,
  );
  const drawWidth = Math.max(1, Math.round(fitted.width));
  const drawHeight = Math.max(1, Math.round(fitted.height));
  const drawX = Math.round((outWidth - drawWidth) / 2);
  const drawY = Math.round((outHeight - drawHeight) / 2);

  return { outWidth, outHeight, drawWidth, drawHeight, drawX, drawY };
}

export function resolveDispensasiCheckboxState(
  typeCode?: string | null,
): DispensasiCheckboxGroup {
  switch (typeCode) {
    case 'DISPENSASI_LUPA_ABSEN':
    case 'DISPENSASI_LUPA_ABSEN_MASUK':
    case 'DISPENSASI_LUPA_ABSEN_PULANG':
    case 'DISPENSASI_TIDAK_BISA_ABSEN':
    case 'DISPENSASI_TIDAK_BISA_ABSEN_MASUK':
    case 'DISPENSASI_TIDAK_BISA_ABSEN_PULANG':
      return { icc: true, lt: false, le: false };
    case 'DISPENSASI_TERLAMBAT_DATANG':
      return { icc: false, lt: true, le: false };
    case 'DISPENSASI_PULANG_CEPAT':
      return { icc: false, lt: false, le: true };
    default:
      return { icc: false, lt: false, le: false };
  }
}

export function resolveDispensasiIccCheckboxLabel(typeCode?: string | null): string {
  switch (typeCode) {
    case 'DISPENSASI_LUPA_ABSEN_PULANG':
      return 'Lupa Melakukan Absensi Pulang (ICC)';
    case 'DISPENSASI_LUPA_ABSEN_MASUK':
      return 'Lupa Melakukan Absensi Masuk (ICC)';
    default:
      return 'Lupa Melakukan Absensi Masuk/Pulang (ICC)';
  }
}

export function resolveDispensasiTypeHeading(typeCode?: string | null): string | null {
  switch (typeCode) {
    case 'DISPENSASI_TERLAMBAT_DATANG':
      return 'TERLAMBAT MASUK';
    case 'DISPENSASI_PULANG_CEPAT':
      return 'PULANG CEPAT';
    case 'DISPENSASI_LUPA_ABSEN_MASUK':
      return 'LUPA PRESENSI MASUK';
    case 'DISPENSASI_LUPA_ABSEN_PULANG':
      return 'LUPA PRESENSI PULANG';
    case 'DISPENSASI_TIDAK_BISA_ABSEN_MASUK':
      return 'TIDAK BISA PRESENSI MASUK';
    case 'DISPENSASI_TIDAK_BISA_ABSEN_PULANG':
      return 'TIDAK BISA PRESENSI PULANG';
    case 'DISPENSASI_LUPA_ABSEN':
      return 'LUPA ABSENSI MASUK/PULANG';
    case 'DISPENSASI_TIDAK_BISA_ABSEN':
      return 'TIDAK BISA ABSENSI';
    default:
      return null;
  }
}

export interface DispensasiDetailTableColumn {
  header: string;
  value: string;
  widthRatio: number;
  align: 'left' | 'center';
}

export const DEFAULT_DISPENSASI_WORK_START = '08:00';
export const DEFAULT_DISPENSASI_WORK_END = '17:00';

export function formatDispensasiDurationMinutes(minutes?: number | null): string {
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes < 0) {
    return '';
  }
  const rounded = Math.round(minutes);
  return `${rounded} menit`;
}

const DISPENSASI_SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

export function formatDispensasiTableDate(dateValue?: string | null): string {
  const clean = dateValue?.trim() ?? '';
  if (!clean) return '';
  const parts = parseDateOnly(clean);
  if (!parts) return clean;
  const dayPadded = String(parts.day).padStart(2, '0');
  const monthShort = DISPENSASI_SHORT_MONTHS[parts.month - 1];
  return `${dayPadded} ${monthShort} ${parts.year}`;
}

export function buildDispensasiDetailTable(params: {
  typeCode?: string | null;
  date?: string | null;
  actualInTime?: string | null;
  actualOutTime?: string | null;
  reason?: string | null;
  manualPresensiType?: string | null;
  witnessName?: string | null;
  scheduledStartTime?: string;
  scheduledEndTime?: string;
}): DispensasiDetailTableColumn[] {
  const dateDisplay = formatDispensasiTableDate(params.date);
  const inDot = formatDispensasiTimeDot(params.actualInTime);
  const outDot = formatDispensasiTimeDot(params.actualOutTime);
  const inDisplay = inDot ? `${inDot} WIB` : '';
  const outDisplay = outDot ? `${outDot} WIB` : '';

  const noteParts: string[] = [];
  if (params.manualPresensiType?.trim()) {
    noteParts.push(params.manualPresensiType.trim());
  }
  if (params.reason?.trim()) {
    noteParts.push(params.reason.trim());
  }
  const keteranganDisplay = noteParts.join(' ').trim();

  if (params.typeCode === 'DISPENSASI_TERLAMBAT_DATANG') {
    const lateMinutes = calculateLateMinutesFromTimes(
      params.scheduledStartTime ?? DEFAULT_DISPENSASI_WORK_START,
      params.actualInTime,
    );
    return [
      {
        header: 'Tanggal',
        value: dateDisplay,
        widthRatio: 0.17,
        align: 'center',
      },
      {
        header: 'Masuk Tercatat',
        value: inDisplay,
        widthRatio: 0.21,
        align: 'center',
      },
      {
        header: 'Keterlambatan',
        value: formatDispensasiDurationMinutes(lateMinutes),
        widthRatio: 0.2,
        align: 'center',
      },
      {
        header: 'Keterangan',
        value: keteranganDisplay,
        widthRatio: 0.42,
        align: 'left',
      },
    ];
  }

  if (params.typeCode === 'DISPENSASI_PULANG_CEPAT') {
    const earlyMinutes = calculateLateMinutesFromTimes(
      params.actualOutTime,
      params.scheduledEndTime ?? DEFAULT_DISPENSASI_WORK_END,
    );
    return [
      {
        header: 'Tanggal',
        value: dateDisplay,
        widthRatio: 0.17,
        align: 'center',
      },
      {
        header: 'Pulang Tercatat',
        value: outDisplay,
        widthRatio: 0.21,
        align: 'center',
      },
      {
        header: 'Sisa Waktu',
        value: formatDispensasiDurationMinutes(earlyMinutes),
        widthRatio: 0.2,
        align: 'center',
      },
      {
        header: 'Keterangan',
        value: keteranganDisplay,
        widthRatio: 0.42,
        align: 'left',
      },
    ];
  }

  if (
    params.typeCode === 'DISPENSASI_LUPA_ABSEN_MASUK' ||
    params.typeCode === 'DISPENSASI_TIDAK_BISA_ABSEN_MASUK'
  ) {
    return [
      {
        header: 'Tanggal',
        value: dateDisplay,
        widthRatio: 0.19,
        align: 'center',
      },
      {
        header: 'Masuk Tercatat',
        value: inDisplay,
        widthRatio: 0.23,
        align: 'center',
      },
      {
        header: 'Keterangan',
        value: keteranganDisplay,
        widthRatio: 0.58,
        align: 'left',
      },
    ];
  }

  if (
    params.typeCode === 'DISPENSASI_LUPA_ABSEN_PULANG' ||
    params.typeCode === 'DISPENSASI_TIDAK_BISA_ABSEN_PULANG'
  ) {
    return [
      {
        header: 'Tanggal',
        value: dateDisplay,
        widthRatio: 0.19,
        align: 'center',
      },
      {
        header: 'Pulang Tercatat',
        value: outDisplay,
        widthRatio: 0.23,
        align: 'center',
      },
      {
        header: 'Keterangan',
        value: keteranganDisplay,
        widthRatio: 0.58,
        align: 'left',
      },
    ];
  }

  return [
    {
      header: 'Tanggal',
      value: dateDisplay,
      widthRatio: 0.18,
      align: 'center',
    },
    {
      header: 'Jam Masuk',
      value: inDisplay,
      widthRatio: 0.19,
      align: 'center',
    },
    {
      header: 'Jam Pulang',
      value: outDisplay,
      widthRatio: 0.19,
      align: 'center',
    },
    {
      header: 'Keterangan',
      value: keteranganDisplay,
      widthRatio: 0.44,
      align: 'left',
    },
  ];
}

export function formatDispensasiTimeDot(timeValue?: string | null): string {
  const clean = timeValue?.trim() ?? '';
  if (!clean) return '';
  return clean.replace(':', '.');
}

export function buildDispensasiReasonDisplayText(params: {
  reason?: string | null;
  actualInTime?: string | null;
  actualOutTime?: string | null;
  manualPresensiType?: string | null;
  witnessName?: string | null;
  attachmentNote?: string | null;
}): string {
  const parts: string[] = [];
  const mainReason = params.reason?.trim() ?? '';
  if (mainReason) {
    parts.push(mainReason);
  }

  const metaParts: string[] = [];
  if (params.manualPresensiType?.trim()) {
    metaParts.push(params.manualPresensiType.trim());
  }
  const inDot = formatDispensasiTimeDot(params.actualInTime);
  const outDot = formatDispensasiTimeDot(params.actualOutTime);
  if (inDot && outDot) {
    metaParts.push(`Jam masuk ${inDot} WIB, pulang ${outDot} WIB`);
  } else if (inDot) {
    metaParts.push(`Jam masuk ${inDot} WIB`);
  } else if (outDot) {
    metaParts.push(`Jam pulang ${outDot} WIB`);
  }
  if (params.witnessName?.trim()) {
    metaParts.push(`Saksi: ${params.witnessName.trim()}`);
  }
  if (params.attachmentNote?.trim()) {
    metaParts.push(`Lampiran: ${params.attachmentNote.trim()}`);
  }

  if (metaParts.length > 0) {
    if (parts.length > 0) {
      parts.push(`(${metaParts.join(' · ')})`);
    } else {
      parts.push(metaParts.join(' · '));
    }
  }

  return parts.join(' ').trim();
}

export function detectImageDataUrlFormat(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' {
  if (dataUrl.startsWith('data:image/jpeg')) return 'JPEG';
  if (dataUrl.startsWith('data:image/webp')) return 'WEBP';
  return 'PNG';
}

function readStoreMap(): Record<string, SavedEmployeeSignatureEntry> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(EMPLOYEE_SIGNATURE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, SavedEmployeeSignatureEntry>;
  } catch {
    return {};
  }
}

function writeStoreMap(map: Record<string, SavedEmployeeSignatureEntry>): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    window.localStorage.setItem(EMPLOYEE_SIGNATURE_STORAGE_KEY, JSON.stringify(map));
    return true;
  } catch {
    return false;
  }
}

export function loadSavedEmployeeSignature(params: {
  employeeCode?: string | null;
  fullName?: string | null;
}): SavedEmployeeSignatureEntry | null {
  const map = readStoreMap();
  const primaryKey = normalizeEmployeeSignatureKey(params);
  if (primaryKey && map[primaryKey] && isSafeSignatureDataUrl(map[primaryKey].dataUrl)) {
    return map[primaryKey];
  }
  // Fallback lookup by full name if record was previously saved without employee code
  const nameKey = normalizeEmployeeSignatureKey({ fullName: params.fullName });
  if (nameKey && map[nameKey] && isSafeSignatureDataUrl(map[nameKey].dataUrl)) {
    return map[nameKey];
  }
  return null;
}

export function saveEmployeeSignature(params: {
  employeeCode?: string | null;
  fullName?: string | null;
  dataUrl: string;
  width?: number;
  height?: number;
}): boolean {
  if (!isSafeSignatureDataUrl(params.dataUrl)) return false;
  const key = normalizeEmployeeSignatureKey(params);
  if (!key) return false;
  const map = readStoreMap();
  map[key] = {
    dataUrl: params.dataUrl,
    width: params.width && params.width > 0 ? params.width : 300,
    height: params.height && params.height > 0 ? params.height : 120,
    employeeName: params.fullName?.trim() || '',
    employeeCode: params.employeeCode?.trim() || undefined,
    updatedAt: new Date().toISOString(),
  };
  return writeStoreMap(map);
}

export function removeSavedEmployeeSignature(params: {
  employeeCode?: string | null;
  fullName?: string | null;
}): boolean {
  const map = readStoreMap();
  const primaryKey = normalizeEmployeeSignatureKey(params);
  const nameKey = normalizeEmployeeSignatureKey({ fullName: params.fullName });
  let changed = false;
  if (primaryKey && primaryKey in map) {
    delete map[primaryKey];
    changed = true;
  }
  if (nameKey && nameKey in map) {
    delete map[nameKey];
    changed = true;
  }
  if (!changed) return true;
  return writeStoreMap(map);
}

export interface ProcessedSignatureImage {
  dataUrl: string;
  width: number;
  height: number;
}

/**
 * Processes an uploaded/pasted signature image or drawn canvas into a compact,
 * trimmed transparent PNG suitable for crisp PDF embedding and fast local caching.
 */
export function processSignatureCanvasToPng(
  sourceCanvas: HTMLCanvasElement,
  options?: {
    removeLightBackground?: boolean;
    maxWidth?: number;
    maxHeight?: number;
    aspectRatio?: number;
  },
): ProcessedSignatureImage {
  const removeLightBg = options?.removeLightBackground ?? true;
  const maxWidth = options?.maxWidth ?? 600;
  const maxHeight = options?.maxHeight ?? 240;
  const aspectRatio = options?.aspectRatio;

  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  const work = document.createElement('canvas');
  work.width = srcW;
  work.height = srcH;
  const wCtx = work.getContext('2d', { willReadFrequently: true });
  if (!wCtx) {
    return {
      dataUrl: sourceCanvas.toDataURL('image/png'),
      width: srcW,
      height: srcH,
    };
  }
  wCtx.drawImage(sourceCanvas, 0, 0);

  const imageData = wCtx.getImageData(0, 0, srcW, srcH);
  const data = imageData.data;

  // Estimate paper background luminance for photos with slight gray/yellow cast
  let bgThreshold = 232;
  if (removeLightBg) {
    const sampleLuminances: number[] = [];
    const stepX = Math.max(1, Math.floor(srcW / 12));
    const stepY = Math.max(1, Math.floor(srcH / 12));
    for (let x = 0; x < srcW; x += stepX) {
      for (const y of [0, Math.min(srcH - 1, 2), Math.max(0, srcH - 3), srcH - 1]) {
        const i = (y * srcW + x) * 4;
        if (data[i + 3] > 200) {
          sampleLuminances.push(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
        }
      }
    }
    for (let y = 0; y < srcH; y += stepY) {
      for (const x of [0, Math.min(srcW - 1, 2), Math.max(0, srcW - 3), srcW - 1]) {
        const i = (y * srcW + x) * 4;
        if (data[i + 3] > 200) {
          sampleLuminances.push(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
        }
      }
    }
    if (sampleLuminances.length >= 8) {
      sampleLuminances.sort((a, b) => a - b);
      const medianBg = sampleLuminances[Math.floor(sampleLuminances.length * 0.5)];
      // Only adapt threshold if edges look like light paper (not a dark crop)
      if (medianBg >= 165) {
        bgThreshold = Math.min(242, Math.max(150, medianBg - 22));
      }
    }
  }

  let minX = srcW;
  let minY = srcH;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < srcH; y++) {
    for (let x = 0; x < srcW; x++) {
      const i = (y * srcW + x) * 4;
      const a = data[i + 3];
      if (a < 18) {
        data[i + 3] = 0;
        continue;
      }

      if (removeLightBg) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const chroma = maxC - minC;

        // Remove near-white / neutral light-gray paper pixels cleanly
        if (lum >= bgThreshold && chroma < 38) {
          data[i + 3] = 0;
          continue;
        }
        // Softly feather pixels near the background threshold for smooth edges
        if (lum >= bgThreshold - 28 && chroma < 48) {
          const ratio = (bgThreshold - lum) / 28;
          data[i + 3] = Math.round(a * Math.max(0, Math.min(1, ratio)));
        }
      }

      if (data[i + 3] > 24) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  wCtx.putImageData(imageData, 0, 0);

  if (maxX < minX || maxY < minY) {
    return {
      dataUrl: sourceCanvas.toDataURL('image/png'),
      width: srcW,
      height: srcH,
    };
  }

  const pad = 8;
  const cropX = Math.max(0, minX - pad);
  const cropY = Math.max(0, minY - pad);
  const cropW = Math.min(srcW - cropX, maxX - minX + 1 + pad * 2);
  const cropH = Math.min(srcH - cropY, maxY - minY + 1 + pad * 2);

  const cropBox = aspectRatio
    ? fitCropIntoAspectBox({
        cropWidth: cropW,
        cropHeight: cropH,
        maxWidth,
        maxHeight,
        aspectRatio,
      })
    : (() => {
        const fitted = fitSignatureDimensions(cropW, cropH, maxWidth, maxHeight);
        const w = Math.max(1, Math.round(fitted.width));
        const h = Math.max(1, Math.round(fitted.height));
        return {
          outWidth: w,
          outHeight: h,
          drawWidth: w,
          drawHeight: h,
          drawX: 0,
          drawY: 0,
        };
      })();

  const out = document.createElement('canvas');
  out.width = cropBox.outWidth;
  out.height = cropBox.outHeight;
  const outCtx = out.getContext('2d');
  if (!outCtx) {
    return {
      dataUrl: work.toDataURL('image/png'),
      width: cropW,
      height: cropH,
    };
  }
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  outCtx.drawImage(
    work,
    cropX,
    cropY,
    cropW,
    cropH,
    cropBox.drawX,
    cropBox.drawY,
    cropBox.drawWidth,
    cropBox.drawHeight,
  );

  return {
    dataUrl: out.toDataURL('image/png'),
    width: cropBox.outWidth,
    height: cropBox.outHeight,
  };
}

export async function processSignatureImageBlobToPng(
  blob: Blob,
  options?: {
    removeLightBackground?: boolean;
    maxWidth?: number;
    maxHeight?: number;
    aspectRatio?: number;
  },
): Promise<ProcessedSignatureImage> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca gambar tanda tangan.'));
      el.src = objectUrl;
    });

    const maxSourceDim = 1200;
    const scale = Math.min(1, maxSourceDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    canvas.height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas tidak tersedia di browser ini.');
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    return processSignatureCanvasToPng(canvas, options);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function measureSignatureImageDimensions(
  dataUrl: string,
): Promise<{ width: number; height: number } | null> {
  if (typeof Image === 'undefined' || !isSafeSignatureDataUrl(dataUrl)) return null;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('load failed'));
      el.src = dataUrl;
    });
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      return { width: img.naturalWidth, height: img.naturalHeight };
    }
    return null;
  } catch {
    return null;
  }
}
