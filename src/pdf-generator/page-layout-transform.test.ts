import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PDFDocument } from 'pdf-lib';
import {
  PAPER_SIZE_DIMENSIONS_MM,
  applyPdfPageLayoutTransform,
  computePageLayoutPlacement,
  needsPageLayoutTransform,
} from './page-layout-transform';

const MM_TO_PT = 72 / 25.4;

async function createSamplePdf(widthMm: number, heightMm: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([widthMm * MM_TO_PT, heightMm * MM_TO_PT]);
  page.drawText('Sample PMPI Document', { x: 40, y: heightMm * MM_TO_PT - 60, size: 12 });
  return doc.save();
}

test('needsPageLayoutTransform is false only for default A4', () => {
  assert.equal(needsPageLayoutTransform({ paperSize: 'A4', marginMode: 'default' }), false);
  assert.equal(needsPageLayoutTransform({ paperSize: 'F4', marginMode: 'default' }), true);
  assert.equal(needsPageLayoutTransform({ paperSize: 'A4', marginMode: 'custom' }), true);
});

test('returns original bytes unchanged when using default A4', async () => {
  const sample = await createSamplePdf(210, 297);
  const result = await applyPdfPageLayoutTransform(sample, {
    paperSize: 'A4',
    marginMode: 'default',
    marginsMm: { top: 15, bottom: 15, left: 15, right: 15 },
  });
  assert.equal(result, sample);
});

test('transforms portrait A4 to F4 and Letter dimensions', async () => {
  const sample = await createSamplePdf(210, 297);
  const f4Bytes = await applyPdfPageLayoutTransform(sample, {
    paperSize: 'F4',
    marginMode: 'default',
    marginsMm: { top: 15, bottom: 15, left: 15, right: 15 },
  });
  const f4Doc = await PDFDocument.load(f4Bytes);
  const f4Size = f4Doc.getPage(0).getSize();
  assert.ok(Math.abs(f4Size.width - PAPER_SIZE_DIMENSIONS_MM.F4.widthMm * MM_TO_PT) < 0.5);
  assert.ok(Math.abs(f4Size.height - PAPER_SIZE_DIMENSIONS_MM.F4.heightMm * MM_TO_PT) < 0.5);

  const letterBytes = await applyPdfPageLayoutTransform(sample, {
    paperSize: 'Letter',
    marginMode: 'default',
    marginsMm: { top: 15, bottom: 15, left: 15, right: 15 },
  });
  const letterDoc = await PDFDocument.load(letterBytes);
  const letterSize = letterDoc.getPage(0).getSize();
  assert.ok(Math.abs(letterSize.width - PAPER_SIZE_DIMENSIONS_MM.Letter.widthMm * MM_TO_PT) < 0.5);
  assert.ok(Math.abs(letterSize.height - PAPER_SIZE_DIMENSIONS_MM.Letter.heightMm * MM_TO_PT) < 0.5);
});

test('preserves landscape orientation and applies custom margins', async () => {
  const landscape = await createSamplePdf(297, 210);
  const transformed = await applyPdfPageLayoutTransform(landscape, {
    paperSize: 'Legal',
    marginMode: 'custom',
    marginsMm: { top: 20, bottom: 20, left: 30, right: 20 },
  });
  const outDoc = await PDFDocument.load(transformed);
  const size = outDoc.getPage(0).getSize();
  assert.ok(size.width > size.height, 'landscape orientation must be preserved');
  assert.ok(Math.abs(size.width - PAPER_SIZE_DIMENSIONS_MM.Legal.heightMm * MM_TO_PT) < 0.5);
  assert.ok(Math.abs(size.height - PAPER_SIZE_DIMENSIONS_MM.Legal.widthMm * MM_TO_PT) < 0.5);

  const placement = computePageLayoutPlacement({
    sourceWidthPt: 297 * MM_TO_PT,
    sourceHeightPt: 210 * MM_TO_PT,
    settings: {
      paperSize: 'A4',
      marginMode: 'custom',
      marginsMm: { top: 25, bottom: 25, left: 25, right: 25 },
    },
  });
  assert.ok(placement.scale < 1, 'custom margins must scale content inside available box');
  assert.ok(placement.drawXPt >= 25 * MM_TO_PT - 0.1);
});
