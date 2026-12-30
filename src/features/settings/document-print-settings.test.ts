import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { StorageLike } from '../../lib/storage';
import {
  DOCUMENT_MARGIN_PRESETS,
  DOCUMENT_PAPER_SIZE_OPTIONS,
  DOCUMENT_PRINT_SETTINGS_STORAGE_KEY,
  MAX_DOCUMENT_MARGIN_MM,
  MIN_DOCUMENT_MARGIN_MM,
  clampDocumentMarginMm,
  convertMarginUnitToMm,
  convertMmToMarginUnit,
  formatMarginPresetDescription,
  formatPaperDimensionsLabel,
  getDefaultDocumentPrintSettings,
  getMarginUnitMeta,
  loadDocumentPrintSettings,
  resetDocumentPrintSettings,
  updateDocumentPrintSettings,
} from './document-print-settings';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('defaults to times, A4, mm unit, default margin mode, and full chrome enabled', () => {
  const defaults = getDefaultDocumentPrintSettings();
  assert.equal(defaults.fontFamily, 'times');
  assert.equal(defaults.paperSize, 'A4');
  assert.equal(defaults.marginUnit, 'mm');
  assert.equal(defaults.marginMode, 'default');
  assert.deepEqual(defaults.marginsMm, { top: 15, bottom: 15, left: 15, right: 15 });
  assert.equal(defaults.showHeaderKop, true);
  assert.equal(defaults.headerKopTemplate, 'default');
  assert.equal(defaults.showHeaderLine, true);
  assert.equal(defaults.headerLineStyle, 'double');
  assert.equal(defaults.showFooter, true);
  assert.equal(defaults.showFooterLine, true);
});

test('clamps margin values into allowed range', () => {
  assert.equal(clampDocumentMarginMm(1), MIN_DOCUMENT_MARGIN_MM);
  assert.equal(clampDocumentMarginMm(120), MAX_DOCUMENT_MARGIN_MM);
  assert.equal(clampDocumentMarginMm(22.36), 22.4);
  assert.equal(clampDocumentMarginMm(Number.NaN), 15);
});

test('converts and clamps accurately across mm, cm, and inch', () => {
  assert.equal(convertMmToMarginUnit(25.4, 'inch'), 1);
  assert.equal(convertMmToMarginUnit(25.4, 'cm'), 2.54);
  assert.equal(convertMmToMarginUnit(15, 'cm'), 1.5);
  assert.equal(convertMmToMarginUnit(15, 'mm'), 15);

  assert.equal(convertMarginUnitToMm(1, 'inch'), 25.4);
  assert.equal(convertMarginUnitToMm(2.54, 'cm'), 25.4);
  assert.equal(convertMarginUnitToMm(2.5, 'cm'), 25);
  assert.equal(convertMarginUnitToMm(10, 'inch'), MAX_DOCUMENT_MARGIN_MM);
  assert.equal(convertMarginUnitToMm(0.01, 'inch'), MIN_DOCUMENT_MARGIN_MM);

  const inchMeta = getMarginUnitMeta('inch');
  assert.equal(inchMeta.min, 0.2);
  assert.equal(inchMeta.max, 2.36);

  const cmMeta = getMarginUnitMeta('cm');
  assert.equal(cmMeta.min, 0.5);
  assert.equal(cmMeta.max, 6);

  const letter = DOCUMENT_PAPER_SIZE_OPTIONS.find((p) => p.value === 'Letter')!;
  assert.equal(formatPaperDimensionsLabel(letter, 'inch'), '8,5 × 11 inch');
  assert.equal(formatPaperDimensionsLabel(letter, 'cm'), '21,59 × 27,94 cm');

  const normalPreset = DOCUMENT_MARGIN_PRESETS.find((p) => p.id === 'normal')!;
  assert.equal(formatMarginPresetDescription(normalPreset, 'inch'), '1 / 1 / 1 / 1 inch');
  assert.equal(formatMarginPresetDescription(normalPreset, 'cm'), '2,54 / 2,54 / 2,54 / 2,54 cm');
});

test('persists, reloads, and resets print settings cleanly including chrome toggles and marginUnit', () => {
  const storage = createMemoryStorage();
  const updated = updateDocumentPrintSettings(
    {
      fontFamily: 'plus-jakarta-sans',
      paperSize: 'F4',
      marginUnit: 'inch',
      marginsMm: { left: 25.4, top: 20 },
      showHeaderKop: false,
      headerKopTemplate: 'logo-kiri',
      showHeaderLine: true,
      headerLineStyle: 'single',
      showFooter: false,
      showFooterLine: false,
    },
    { storage, now: () => new Date('2026-12-26T08:00:00.000Z') },
  );

  assert.equal(updated.fontFamily, 'plus-jakarta-sans');
  assert.equal(updated.paperSize, 'F4');
  assert.equal(updated.marginUnit, 'inch');
  assert.equal(updated.marginMode, 'custom');
  assert.deepEqual(updated.marginsMm, { top: 20, bottom: 15, left: 25.4, right: 15 });
  assert.equal(updated.showHeaderKop, false);
  assert.equal(updated.headerKopTemplate, 'logo-kiri');
  assert.equal(updated.showHeaderLine, true);
  assert.equal(updated.headerLineStyle, 'single');
  assert.equal(updated.showFooter, false);
  assert.equal(updated.showFooterLine, false);

  const reloaded = loadDocumentPrintSettings(storage);
  assert.deepEqual(reloaded, updated);

  const reset = resetDocumentPrintSettings({
    storage,
    now: () => new Date('2026-12-26T09:00:00.000Z'),
  });
  assert.equal(reset.fontFamily, 'times');
  assert.equal(reset.paperSize, 'A4');
  assert.equal(reset.marginUnit, 'mm');
  assert.equal(reset.marginMode, 'default');
  assert.equal(reset.showHeaderKop, true);
  assert.equal(reset.headerKopTemplate, 'default');
  assert.equal(reset.showHeaderLine, true);
  assert.equal(reset.headerLineStyle, 'double');
  assert.equal(reset.showFooter, true);
  assert.equal(reset.showFooterLine, true);
});

test('preserves backward compatibility for stored settings missing chrome fields and marginUnit', () => {
  const storage = createMemoryStorage();
  storage.setItem(
    DOCUMENT_PRINT_SETTINGS_STORAGE_KEY,
    JSON.stringify({
      schemaVersion: 1,
      fontFamily: 'inter',
      paperSize: 'Letter',
      marginMode: 'custom',
      marginsMm: { top: 20, bottom: 20, left: 20, right: 20 },
      updatedAt: '2026-12-25T10:00:00.000Z',
    }),
  );
  const loaded = loadDocumentPrintSettings(storage);
  assert.equal(loaded.fontFamily, 'inter');
  assert.equal(loaded.paperSize, 'Letter');
  assert.equal(loaded.marginUnit, 'mm');
  assert.equal(loaded.showHeaderKop, true);
  assert.equal(loaded.headerKopTemplate, 'default');
  assert.equal(loaded.showHeaderLine, true);
  assert.equal(loaded.headerLineStyle, 'double');
  assert.equal(loaded.showFooter, true);
  assert.equal(loaded.showFooterLine, true);
});

test('falls back to defaults on corrupted storage JSON', () => {
  const storage = createMemoryStorage();
  storage.setItem(DOCUMENT_PRINT_SETTINGS_STORAGE_KEY, '{not-valid-json');
  const loaded = loadDocumentPrintSettings(storage);
  assert.equal(loaded.fontFamily, 'times');
  assert.equal(loaded.paperSize, 'A4');
  assert.equal(loaded.marginUnit, 'mm');
  assert.equal(loaded.showHeaderKop, true);
  assert.equal(loaded.headerLineStyle, 'double');
});
