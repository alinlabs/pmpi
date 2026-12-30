import { useSyncExternalStore } from 'react';
import { z } from 'zod';
import {
  DEFAULT_DOCUMENT_FONT_FAMILY,
  documentFontFamilySchema,
  type DocumentFontFamily,
} from '../../data/schemas/document-detail-schemas';
import { resolveBrowserLocalStorage, type StorageLike } from '../../lib/storage';
import {
  letterheadTemplateIdSchema,
  type LetterheadTemplateId,
} from './letterhead-templates';

export const DOCUMENT_PRINT_SETTINGS_STORAGE_KEY = 'my-pmpi:v1:document-print-settings';

export const DOCUMENT_PAPER_SIZES = ['A4', 'F4', 'Letter', 'Legal'] as const;
export const documentPaperSizeSchema = z.enum(DOCUMENT_PAPER_SIZES);
export type DocumentPaperSize = z.infer<typeof documentPaperSizeSchema>;

export const DOCUMENT_HEADER_LINE_STYLES = ['single', 'double'] as const;
export const documentHeaderLineStyleSchema = z.enum(DOCUMENT_HEADER_LINE_STYLES);
export type DocumentHeaderLineStyle = z.infer<typeof documentHeaderLineStyleSchema>;

export const DOCUMENT_PAPER_SIZE_OPTIONS: ReadonlyArray<{
  value: DocumentPaperSize;
  label: string;
  dimensionsLabel: string;
  widthMm: number;
  heightMm: number;
}> = [
  { value: 'A4', label: 'A4', dimensionsLabel: '210 × 297 mm', widthMm: 210, heightMm: 297 },
  { value: 'F4', label: 'F4 / Folio', dimensionsLabel: '215 × 330 mm', widthMm: 215, heightMm: 330 },
  { value: 'Letter', label: 'Letter', dimensionsLabel: '215,9 × 279,4 mm', widthMm: 215.9, heightMm: 279.4 },
  { value: 'Legal', label: 'Legal', dimensionsLabel: '215,9 × 355,6 mm', widthMm: 215.9, heightMm: 355.6 },
];

export const DOCUMENT_MARGIN_UNITS = ['mm', 'cm', 'inch'] as const;
export const documentMarginUnitSchema = z.enum(DOCUMENT_MARGIN_UNITS);
export type DocumentMarginUnit = z.infer<typeof documentMarginUnitSchema>;

export const MM_PER_CM = 10;
export const MM_PER_INCH = 25.4;

export interface MarginUnitMeta {
  unit: DocumentMarginUnit;
  label: string;
  shortLabel: string;
  step: number;
  decimals: number;
  min: number;
  max: number;
}

export const DOCUMENT_MARGIN_MODES = ['default', 'custom'] as const;
export const documentMarginModeSchema = z.enum(DOCUMENT_MARGIN_MODES);
export type DocumentMarginMode = z.infer<typeof documentMarginModeSchema>;

export const MIN_DOCUMENT_MARGIN_MM = 5;
export const MAX_DOCUMENT_MARGIN_MM = 60;

export function convertMmToMarginUnit(mm: number, unit: DocumentMarginUnit): number {
  if (!Number.isFinite(mm)) return 0;
  if (unit === 'cm') return Math.round((mm / MM_PER_CM) * 100) / 100;
  if (unit === 'inch') return Math.round((mm / MM_PER_INCH) * 100) / 100;
  return Math.round(mm * 10) / 10;
}

export function convertMarginUnitToMm(value: number, unit: DocumentMarginUnit): number {
  if (!Number.isFinite(value)) return DEFAULT_DOCUMENT_MARGINS_MM.top;
  const rawMm =
    unit === 'cm' ? value * MM_PER_CM : unit === 'inch' ? value * MM_PER_INCH : value;
  return clampDocumentMarginMm(rawMm);
}

export function formatMarginUnitNumber(value: number, unit: DocumentMarginUnit): string {
  const maxDecimals = unit === 'mm' ? 1 : 2;
  const rounded =
    Math.round(value * Math.pow(10, maxDecimals)) / Math.pow(10, maxDecimals);
  return rounded.toString().replace('.', ',');
}

export function getMarginUnitMeta(unit: DocumentMarginUnit): MarginUnitMeta {
  if (unit === 'cm') {
    return {
      unit: 'cm',
      label: 'cm',
      shortLabel: 'cm',
      step: 0.1,
      decimals: 2,
      min: convertMmToMarginUnit(MIN_DOCUMENT_MARGIN_MM, 'cm'),
      max: convertMmToMarginUnit(MAX_DOCUMENT_MARGIN_MM, 'cm'),
    };
  }
  if (unit === 'inch') {
    return {
      unit: 'inch',
      label: 'inch',
      shortLabel: 'in',
      step: 0.05,
      decimals: 2,
      min: convertMmToMarginUnit(MIN_DOCUMENT_MARGIN_MM, 'inch'),
      max: convertMmToMarginUnit(MAX_DOCUMENT_MARGIN_MM, 'inch'),
    };
  }
  return {
    unit: 'mm',
    label: 'mm',
    shortLabel: 'mm',
    step: 1,
    decimals: 1,
    min: MIN_DOCUMENT_MARGIN_MM,
    max: MAX_DOCUMENT_MARGIN_MM,
  };
}

export function formatPaperDimensionsLabel(
  paper: Pick<(typeof DOCUMENT_PAPER_SIZE_OPTIONS)[number], 'widthMm' | 'heightMm'>,
  unit: DocumentMarginUnit,
): string {
  const w = formatMarginUnitNumber(convertMmToMarginUnit(paper.widthMm, unit), unit);
  const h = formatMarginUnitNumber(convertMmToMarginUnit(paper.heightMm, unit), unit);
  return `${w} × ${h} ${unit}`;
}

export function formatMarginPresetDescription(
  preset: DocumentMarginPreset,
  unit: DocumentMarginUnit,
): string {
  if (preset.marginMode === 'default') {
    return preset.description;
  }
  const vals = [
    preset.marginsMm.top,
    preset.marginsMm.bottom,
    preset.marginsMm.left,
    preset.marginsMm.right,
  ].map((mm) => formatMarginUnitNumber(convertMmToMarginUnit(mm, unit), unit));
  return `${vals.join(' / ')} ${unit}`;
}

const marginMmFieldSchema = z
  .number()
  .finite()
  .min(MIN_DOCUMENT_MARGIN_MM)
  .max(MAX_DOCUMENT_MARGIN_MM);

export const documentMarginsMmSchema = z.object({
  top: marginMmFieldSchema,
  bottom: marginMmFieldSchema,
  left: marginMmFieldSchema,
  right: marginMmFieldSchema,
});

export type DocumentMarginsMm = z.infer<typeof documentMarginsMmSchema>;

export interface DocumentMarginPreset {
  id: 'default' | 'standar' | 'normal' | 'sempit' | 'lebar' | 'resmi';
  label: string;
  description: string;
  marginMode: DocumentMarginMode;
  marginsMm: DocumentMarginsMm;
}

export const DEFAULT_DOCUMENT_MARGINS_MM: DocumentMarginsMm = {
  top: 15,
  bottom: 15,
  left: 15,
  right: 15,
};

export const DOCUMENT_MARGIN_PRESETS: ReadonlyArray<DocumentMarginPreset> = [
  {
    id: 'default',
    label: 'Bawaan',
    description: 'Layout asli template dokumen',
    marginMode: 'default',
    marginsMm: { top: 15, bottom: 15, left: 15, right: 15 },
  },
  {
    id: 'standar',
    label: 'Standar',
    description: '15 / 15 / 15 / 15 mm',
    marginMode: 'custom',
    marginsMm: { top: 15, bottom: 15, left: 15, right: 15 },
  },
  {
    id: 'normal',
    label: 'Normal 1"',
    description: '25,4 / 25,4 / 25,4 / 25,4 mm',
    marginMode: 'custom',
    marginsMm: { top: 25.4, bottom: 25.4, left: 25.4, right: 25.4 },
  },
  {
    id: 'sempit',
    label: 'Sempit',
    description: '10 / 10 / 10 / 10 mm',
    marginMode: 'custom',
    marginsMm: { top: 10, bottom: 10, left: 10, right: 10 },
  },
  {
    id: 'lebar',
    label: 'Lebar',
    description: '25 / 25 / 25 / 25 mm',
    marginMode: 'custom',
    marginsMm: { top: 25, bottom: 25, left: 25, right: 25 },
  },
  {
    id: 'resmi',
    label: 'Resmi 3-3-4-3',
    description: '30 / 30 / 40 / 30 mm',
    marginMode: 'custom',
    marginsMm: { top: 30, bottom: 30, left: 40, right: 30 },
  },
];

export const documentPrintSettingsSchema = z.object({
  schemaVersion: z.literal(1),
  fontFamily: documentFontFamilySchema,
  paperSize: documentPaperSizeSchema,
  marginUnit: documentMarginUnitSchema.default('mm'),
  marginMode: documentMarginModeSchema,
  marginsMm: documentMarginsMmSchema,
  showHeaderKop: z.boolean().default(true),
  headerKopTemplate: letterheadTemplateIdSchema.default('default'),
  showHeaderLine: z.boolean().default(true),
  headerLineStyle: documentHeaderLineStyleSchema.default('double'),
  showFooter: z.boolean().default(true),
  showFooterLine: z.boolean().default(true),
  updatedAt: z.string(),
});

export type DocumentPrintSettings = z.infer<typeof documentPrintSettingsSchema>;

export interface DocumentPrintSettingsPatch {
  fontFamily?: DocumentFontFamily;
  paperSize?: DocumentPaperSize;
  marginUnit?: DocumentMarginUnit;
  marginMode?: DocumentMarginMode;
  marginsMm?: Partial<DocumentMarginsMm>;
  showHeaderKop?: boolean;
  headerKopTemplate?: LetterheadTemplateId;
  showHeaderLine?: boolean;
  headerLineStyle?: DocumentHeaderLineStyle;
  showFooter?: boolean;
  showFooterLine?: boolean;
}

const DEFAULT_UPDATED_AT = '2026-12-26T00:00:00.000Z';

export function clampDocumentMarginMm(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_DOCUMENT_MARGINS_MM.top;
  const clamped = Math.min(MAX_DOCUMENT_MARGIN_MM, Math.max(MIN_DOCUMENT_MARGIN_MM, value));
  return Math.round(clamped * 10) / 10;
}

export function getDefaultDocumentPrintSettings(
  updatedAt = DEFAULT_UPDATED_AT,
): DocumentPrintSettings {
  return {
    schemaVersion: 1,
    fontFamily: DEFAULT_DOCUMENT_FONT_FAMILY,
    paperSize: 'A4',
    marginUnit: 'mm',
    marginMode: 'default',
    marginsMm: { ...DEFAULT_DOCUMENT_MARGINS_MM },
    showHeaderKop: true,
    headerKopTemplate: 'default',
    showHeaderLine: true,
    headerLineStyle: 'double',
    showFooter: true,
    showFooterLine: true,
    updatedAt,
  };
}

let cachedSnapshot: DocumentPrintSettings = getDefaultDocumentPrintSettings();
let hasLoadedSnapshot = false;
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

export function loadDocumentPrintSettings(
  storage: StorageLike | null = resolveBrowserLocalStorage(),
): DocumentPrintSettings {
  if (!storage) {
    return getDefaultDocumentPrintSettings();
  }
  try {
    const raw = storage.getItem(DOCUMENT_PRINT_SETTINGS_STORAGE_KEY);
    if (!raw) {
      return getDefaultDocumentPrintSettings();
    }
    const parsed = documentPrintSettingsSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      return getDefaultDocumentPrintSettings();
    }
    return parsed.data;
  } catch {
    return getDefaultDocumentPrintSettings();
  }
}

export function saveDocumentPrintSettings(
  next: DocumentPrintSettings,
  storage: StorageLike | null = resolveBrowserLocalStorage(),
): DocumentPrintSettings {
  const validated = documentPrintSettingsSchema.parse(next);
  if (storage) {
    try {
      storage.setItem(DOCUMENT_PRINT_SETTINGS_STORAGE_KEY, JSON.stringify(validated));
    } catch {
      // Ignore quota write error; keep in-memory state consistent
    }
  }
  if (storage === resolveBrowserLocalStorage()) {
    cachedSnapshot = validated;
    hasLoadedSnapshot = true;
    notifyListeners();
  }
  return validated;
}

export function updateDocumentPrintSettings(
  patch: DocumentPrintSettingsPatch,
  options?: {
    storage?: StorageLike | null;
    now?: () => Date;
  },
): DocumentPrintSettings {
  const storage =
    options?.storage === undefined ? resolveBrowserLocalStorage() : options.storage;
  const current = loadDocumentPrintSettings(storage);
  const nextMargins: DocumentMarginsMm = {
    top: clampDocumentMarginMm(patch.marginsMm?.top ?? current.marginsMm.top),
    bottom: clampDocumentMarginMm(patch.marginsMm?.bottom ?? current.marginsMm.bottom),
    left: clampDocumentMarginMm(patch.marginsMm?.left ?? current.marginsMm.left),
    right: clampDocumentMarginMm(patch.marginsMm?.right ?? current.marginsMm.right),
  };
  const next: DocumentPrintSettings = {
    schemaVersion: 1,
    fontFamily: patch.fontFamily ?? current.fontFamily,
    paperSize: patch.paperSize ?? current.paperSize,
    marginUnit: patch.marginUnit ?? current.marginUnit,
    marginMode: patch.marginMode ?? (patch.marginsMm ? 'custom' : current.marginMode),
    marginsMm: nextMargins,
    showHeaderKop: patch.showHeaderKop ?? current.showHeaderKop,
    headerKopTemplate: patch.headerKopTemplate ?? current.headerKopTemplate,
    showHeaderLine: patch.showHeaderLine ?? current.showHeaderLine,
    headerLineStyle: patch.headerLineStyle ?? current.headerLineStyle,
    showFooter: patch.showFooter ?? current.showFooter,
    showFooterLine: patch.showFooterLine ?? current.showFooterLine,
    updatedAt: (options?.now ?? (() => new Date()))().toISOString(),
  };
  return saveDocumentPrintSettings(next, storage);
}

export function resetDocumentPrintSettings(options?: {
  storage?: StorageLike | null;
  now?: () => Date;
}): DocumentPrintSettings {
  const storage =
    options?.storage === undefined ? resolveBrowserLocalStorage() : options.storage;
  const defaults = getDefaultDocumentPrintSettings(
    (options?.now ?? (() => new Date()))().toISOString(),
  );
  return saveDocumentPrintSettings(defaults, storage);
}

export function getDocumentPrintSettingsSnapshot(): DocumentPrintSettings {
  if (!hasLoadedSnapshot) {
    cachedSnapshot = loadDocumentPrintSettings();
    hasLoadedSnapshot = true;
  }
  return cachedSnapshot;
}

export function subscribeDocumentPrintSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useDocumentPrintSettings(): DocumentPrintSettings {
  return useSyncExternalStore(
    subscribeDocumentPrintSettings,
    getDocumentPrintSettingsSnapshot,
    () => getDefaultDocumentPrintSettings(),
  );
}
