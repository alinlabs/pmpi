import { describe, expect, it } from 'vitest';
import {
  clampPdfZoomPercent,
  parsePdfZoomInput,
  stepPdfZoomPercent,
  zoomPercentToRatio,
  zoomRatioToPercent,
} from './zoom-utils';

describe('pdf zoom utilities', () => {
  it('membatasi nilai zoom antara minimal 50 dan maksimal 150', () => {
    expect(clampPdfZoomPercent(10)).toBe(50);
    expect(clampPdfZoomPercent(50)).toBe(50);
    expect(clampPdfZoomPercent(87)).toBe(87);
    expect(clampPdfZoomPercent(150)).toBe(150);
    expect(clampPdfZoomPercent(300)).toBe(150);
  });

  it('mengurai input teks pengguna menjadi persentase terbatasi 50-150', () => {
    expect(parsePdfZoomInput('')).toBeNull();
    expect(parsePdfZoomInput('abc')).toBeNull();
    expect(parsePdfZoomInput('20')).toBe(50);
    expect(parsePdfZoomInput('85%')).toBe(85);
    expect(parsePdfZoomInput('250')).toBe(150);
  });

  it('melangkah ke preset terdekat saat zoom out atau zoom in dari nilai kustom', () => {
    expect(stepPdfZoomPercent(100, -1)).toBe(75);
    expect(stepPdfZoomPercent(100, 1)).toBe(125);
    expect(stepPdfZoomPercent(85, -1)).toBe(75);
    expect(stepPdfZoomPercent(85, 1)).toBe(100);
    expect(stepPdfZoomPercent(50, -1)).toBe(50);
    expect(stepPdfZoomPercent(150, 1)).toBe(150);
  });

  it('mengonversi rasio dan persentase secara konsisten', () => {
    expect(zoomRatioToPercent(1)).toBe(100);
    expect(zoomRatioToPercent(0.85)).toBe(85);
    expect(zoomPercentToRatio(135)).toBe(1.35);
    expect(zoomPercentToRatio(200)).toBe(1.5);
    expect(zoomPercentToRatio(10)).toBe(0.5);
  });
});
