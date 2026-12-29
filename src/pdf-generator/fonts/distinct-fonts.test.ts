import assert from 'node:assert/strict';
import { test } from 'node:test';
import { jsPDF } from 'jspdf';
import {
  DOCUMENT_FONT_FAMILIES,
  type DocumentFontFamily,
} from '../../data/schemas/document-detail-schemas';
import { PDF_FONT_FAMILY, registerCambriaFonts, withPdfFontFamily } from './register-cambria';

function renderSamplePdf(fontFamily: DocumentFontFamily): string {
  return withPdfFontFamily(fontFamily, () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    registerCambriaFonts(doc);
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(11);
    doc.text('Uji Jenis Font Dokumen HR PMPI', 20, 20);
    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.text('Tebal 1234567890', 20, 30);
    doc.setFont(PDF_FONT_FAMILY, 'italic');
    doc.text('Miring Contoh', 20, 40);
    return doc.output();
  });
}

test('includes plus-jakarta-sans, inter, arial, and helvetica options', () => {
  assert.ok(DOCUMENT_FONT_FAMILIES.includes('plus-jakarta-sans'));
  assert.ok(DOCUMENT_FONT_FAMILIES.includes('inter'));
  assert.ok(DOCUMENT_FONT_FAMILIES.includes('arial'));
  assert.ok(DOCUMENT_FONT_FAMILIES.includes('helvetica'));
});

test('arial and helvetica produce genuinely distinct PDF font definitions', () => {
  const arialPdf = renderSamplePdf('arial');
  const helveticaPdf = renderSamplePdf('helvetica');

  assert.notEqual(arialPdf, helveticaPdf);
  assert.match(arialPdf, /ArialEmbedded|LiberationSans/i);
  assert.doesNotMatch(helveticaPdf, /ArialEmbedded|LiberationSans/i);
  assert.match(helveticaPdf, /\/BaseFont\s*\/Helvetica/);
});

test('plus-jakarta-sans and inter embed distinct custom font streams', () => {
  const pjsPdf = renderSamplePdf('plus-jakarta-sans');
  const interPdf = renderSamplePdf('inter');
  const arialPdf = renderSamplePdf('arial');

  assert.match(pjsPdf, /PlusJakartaSans/i);
  assert.match(interPdf, /InterEmbedded/i);
  assert.notEqual(pjsPdf, interPdf);
  assert.notEqual(pjsPdf, arialPdf);
  assert.notEqual(interPdf, arialPdf);
});
