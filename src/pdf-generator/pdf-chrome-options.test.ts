import assert from 'node:assert/strict';
import test from 'node:test';
import { jsPDF } from 'jspdf';
import { buildAttendanceRecapPdf } from './attendance-recap-pdf-builder';
import { createA4PdfDoc, drawPmpiKopSurat } from './pdf-layout';
import {
  DEFAULT_PDF_CHROME_OPTIONS,
  drawConfiguredFooterRule,
  drawConfiguredHeaderRule,
  getActivePdfChromeOptions,
  withPdfChromeOptions,
} from './pdf-chrome-options';

function createSampleRecapPayload() {
  return {
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    date: '2026-12-26',
    entries: [
      {
        id: 'r1',
        employeeCode: '151160001',
        employeeName: 'Abdul Hakim',
        department: 'Sales',
        position: 'Sales Serang',
        absenceType: 'Hadir',
        notes: '',
      },
    ],
    generalNotes: '',
    totalActiveEmployees: 1,
    printedDateIso: '2026-12-26',
  };
}

function createLineSpyDoc() {
  const lines: Array<[number, number, number, number]> = [];
  const doc = {
    setDrawColor: () => doc,
    setLineWidth: () => doc,
    line: (x1: number, y1: number, x2: number, y2: number) => {
      lines.push([x1, y1, x2, y2]);
      return doc;
    },
  } as unknown as jsPDF;
  return { doc, lines };
}

test('withPdfChromeOptions scopes options and restores defaults cleanly', () => {
  assert.deepEqual(getActivePdfChromeOptions(), DEFAULT_PDF_CHROME_OPTIONS);
  const inside = withPdfChromeOptions(
    {
      showHeaderKop: false,
      headerKopTemplate: 'logo-kiri',
      showHeaderLine: false,
      headerLineStyle: 'single',
      showFooter: false,
      showFooterLine: false,
    },
    () => getActivePdfChromeOptions(),
  );
  assert.deepEqual(inside, {
    showHeaderKop: false,
    headerKopTemplate: 'logo-kiri',
    showHeaderLine: false,
    headerLineStyle: 'single',
    showFooter: false,
    showFooterLine: false,
  });
  assert.deepEqual(getActivePdfChromeOptions(), DEFAULT_PDF_CHROME_OPTIONS);
});

test('drawConfiguredHeaderRule draws 2 lines for double, 1 line for single, 0 lines when disabled', () => {
  const doubleSpy = createLineSpyDoc();
  withPdfChromeOptions({ showHeaderLine: true, headerLineStyle: 'double' }, () => {
    drawConfiguredHeaderRule(doubleSpy.doc, 15, 25, 195);
  });
  assert.equal(doubleSpy.lines.length, 2);

  const singleSpy = createLineSpyDoc();
  withPdfChromeOptions({ showHeaderLine: true, headerLineStyle: 'single' }, () => {
    drawConfiguredHeaderRule(singleSpy.doc, 15, 25, 195);
  });
  assert.equal(singleSpy.lines.length, 1);

  const hiddenSpy = createLineSpyDoc();
  withPdfChromeOptions({ showHeaderLine: false, headerLineStyle: 'double' }, () => {
    drawConfiguredHeaderRule(hiddenSpy.doc, 15, 25, 195);
  });
  assert.equal(hiddenSpy.lines.length, 0);
});

test('drawConfiguredFooterRule respects showFooterLine flag', () => {
  const visibleSpy = createLineSpyDoc();
  withPdfChromeOptions({ showFooterLine: true }, () => {
    drawConfiguredFooterRule(visibleSpy.doc, 15, 282, 195);
  });
  assert.equal(visibleSpy.lines.length, 1);

  const hiddenSpy = createLineSpyDoc();
  withPdfChromeOptions({ showFooterLine: false }, () => {
    drawConfiguredFooterRule(hiddenSpy.doc, 15, 282, 195);
  });
  assert.equal(hiddenSpy.lines.length, 0);
});

test('buildAttendanceRecapPdf omits embedded logo XObject when showHeaderKop is false', () => {
  const withKop = withPdfChromeOptions({ showHeaderKop: true }, () =>
    buildAttendanceRecapPdf(createSampleRecapPayload()),
  );
  const withoutKop = withPdfChromeOptions({ showHeaderKop: false }, () =>
    buildAttendanceRecapPdf(createSampleRecapPayload()),
  );

  const rawWith = new TextDecoder('latin1').decode(withKop.bytes);
  const rawWithout = new TextDecoder('latin1').decode(withoutKop.bytes);

  assert.match(rawWith, /\/Subtype\s*\/Image/);
  assert.doesNotMatch(rawWithout, /\/Subtype\s*\/Image/);
  assert.ok(withKop.bytes.byteLength > withoutKop.bytes.byteLength);
});

test('buildAttendanceRecapPdf renders smaller stream when header rule, footer text, and footer rule are hidden', () => {
  const full = withPdfChromeOptions(
    {
      showHeaderKop: false,
      showHeaderLine: true,
      headerLineStyle: 'double',
      showFooter: true,
      showFooterLine: true,
    },
    () => buildAttendanceRecapPdf(createSampleRecapPayload()),
  );
  const stripped = withPdfChromeOptions(
    {
      showHeaderKop: false,
      showHeaderLine: false,
      headerLineStyle: 'single',
      showFooter: false,
      showFooterLine: false,
    },
    () => buildAttendanceRecapPdf(createSampleRecapPayload()),
  );

  assert.equal(full.pageCount, 1);
  assert.equal(stripped.pageCount, 1);
  assert.ok(stripped.bytes.byteLength < full.bytes.byteLength);
});

test('drawPmpiKopSurat omits embedded image for minimalis-teks and embeds images for logo templates', () => {
  const render = (template: 'kop-surat' | 'logo-kiri' | 'minimalis-teks') =>
    withPdfChromeOptions({ showHeaderKop: true, headerKopTemplate: template }, () => {
      const doc = createA4PdfDoc();
      drawPmpiKopSurat(doc, 9);
      return new TextDecoder('latin1').decode(doc.output('arraybuffer'));
    });

  const kopSuratPdf = render('kop-surat');
  const logoKiriPdf = render('logo-kiri');
  const minimalisPdf = render('minimalis-teks');

  assert.match(kopSuratPdf, /\/Subtype\s*\/Image/);
  assert.match(logoKiriPdf, /\/Subtype\s*\/Image/);
  assert.doesNotMatch(minimalisPdf, /\/Subtype\s*\/Image/);
  assert.notEqual(kopSuratPdf.length, logoKiriPdf.length);
});
