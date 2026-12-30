import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
import { test } from 'vitest';
import submissionCatalog from '../data/json/submission-types.json';
import type { SubmissionRequest } from '../data/schemas/submission-request-schema';
import type {
  SubmissionCategory,
  SubmissionCategoryCatalogItem,
} from '../data/schemas/submission-type-schema';
import {
  getDefaultDocumentPrintSettings,
  updateDocumentPrintSettings,
} from '../features/settings/document-print-settings';
import {
  buildDocxFilename,
  mapDocumentFontToWordFont,
  mmToTwips,
} from './docx-builder';
import { generateDocxBytes } from './docx-export';
import type { SubmissionDocumentPdfPayload } from './types';

function getSubmissionCatalogItem(
  category: SubmissionCategory,
): SubmissionCategoryCatalogItem {
  const item = (submissionCatalog.items as SubmissionCategoryCatalogItem[]).find(
    (entry) => entry.category === category,
  );
  assert.ok(item, `Missing catalog item for ${category}`);
  return item;
}

function unzipEntries(zipBytes: Uint8Array): Map<string, Uint8Array> {
  const buf = Buffer.from(zipBytes);
  const entries = new Map<string, Uint8Array>();

  // Locate End of Central Directory (EOCD)
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  assert.ok(eocdOffset >= 0, 'Valid ZIP EOCD record must exist');

  const entryCount = buf.readUInt16LE(eocdOffset + 10);
  let cdOffset = buf.readUInt32LE(eocdOffset + 16);

  for (let idx = 0; idx < entryCount; idx += 1) {
    assert.equal(buf.readUInt32LE(cdOffset), 0x02014b50);
    const method = buf.readUInt16LE(cdOffset + 10);
    const compSize = buf.readUInt32LE(cdOffset + 20);
    const nameLen = buf.readUInt16LE(cdOffset + 28);
    const extraLen = buf.readUInt16LE(cdOffset + 30);
    const commentLen = buf.readUInt16LE(cdOffset + 32);
    const localHeaderOffset = buf.readUInt32LE(cdOffset + 42);
    const name = buf.subarray(cdOffset + 46, cdOffset + 46 + nameLen).toString('utf8');

    const localNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const rawData = buf.subarray(dataStart, dataStart + compSize);
    const content = method === 8 ? inflateRawSync(rawData) : rawData;
    entries.set(name, new Uint8Array(content));

    cdOffset += 46 + nameLen + extraLen + commentLen;
  }

  return entries;
}

function getUtf8(entries: Map<string, Uint8Array>, path: string): string {
  const raw = entries.get(path);
  assert.ok(raw, `Expected ZIP entry ${path}`);
  return Buffer.from(raw).toString('utf8');
}

function makeBaseRequest(
  overrides: Omit<Partial<SubmissionRequest>, 'details'> & {
    details?: Record<string, unknown>;
  },
): SubmissionRequest {
  return {
    id: 'req-docx-test-1',
    documentNumber: '060/PK/HGA.PMPI/30/12/2026',
    category: 'pb-pengakhiran',
    status: 'issued',
    requestDate: '2026-12-30',
    issueCity: 'Jakarta',
    employee: {
      employeeId: 'emp-1',
      employeeNumber: '151250001',
      fullName: 'Budi Santoso',
      position: 'Staff Operasional',
      department: 'Logistik',
    },
    details: {},
    createdAt: '2026-12-30T00:00:00.000Z',
    updatedAt: '2026-12-30T00:00:00.000Z',
    ...overrides,
  } as SubmissionRequest;
}

test('buildDocxFilename and mapDocumentFontToWordFont normalize cleanly', () => {
  assert.equal(buildDocxFilename('PB-Pengakhiran-Budi-30-12-2026.pdf'), 'PB-Pengakhiran-Budi-30-12-2026.docx');
  assert.equal(buildDocxFilename('  Surat-Kerja  '), 'Surat-Kerja.docx');
  assert.equal(mapDocumentFontToWordFont('times'), 'Times New Roman');
  assert.equal(mapDocumentFontToWordFont('cambria'), 'Cambria');
  assert.equal(mapDocumentFontToWordFont('sans-narrow'), 'Arial Narrow');
  assert.equal(mapDocumentFontToWordFont('courier'), 'Courier New');
  assert.equal(mapDocumentFontToWordFont('arial'), 'Arial');
  assert.equal(mapDocumentFontToWordFont('inter'), 'Inter');
  assert.equal(mapDocumentFontToWordFont('plus-jakarta-sans'), 'Plus Jakarta Sans');
  assert.equal(mapDocumentFontToWordFont('helvetica'), 'Helvetica');
});

function extractTableRows(xml: string): Array<{
  raw: string;
  cells: Array<{ raw: string; text: string; beforeTwips: number; hasGridSpan: boolean }>;
}> {
  const trs = xml.match(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/g) ?? [];
  return trs.map((raw) => {
    const tcs = raw.match(/<w:tc\b[^>]*>[\s\S]*?<\/w:tc>/g) ?? [];
    const cells = tcs.map((tcRaw) => {
      const text = (tcRaw.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g) ?? [])
        .map((t) => t.replace(/<[^>]+>/g, ''))
        .join('')
        .trim();
      const beforeMatch = tcRaw.match(/w:before="(\d+)"/);
      return {
        raw: tcRaw,
        text,
        beforeTwips: beforeMatch ? Number(beforeMatch[1]) : 0,
        hasGridSpan: /<w:gridSpan\b/.test(tcRaw),
      };
    });
    return { raw, cells };
  });
}

test('generateDocxBytes exports editable PB Pengakhiran DOCX matching customized font, paper size, margins, and dynamic footer', async () => {
  const categoryCatalog = getSubmissionCatalogItem('pb-pengakhiran')!;
  const request = makeBaseRequest({
    category: 'pb-pengakhiran',
    details: {
      typeCode: 'PB_HABIS_KONTRAK',
      effectiveDate: '2026-12-31',
      startDate: '2025-01-02',
      representativeName: 'Maria Dini Prasetio',
      representativePosition: 'HRGA Supervisor',
    },
  });

  const customSettings = {
    ...getDefaultDocumentPrintSettings(),
    fontFamily: 'cambria' as const,
    paperSize: 'F4' as const,
    marginUnit: 'cm' as const,
    marginMode: 'custom' as const,
    marginsMm: { top: 30, bottom: 25, left: 35, right: 20 },
    showFooter: true,
    showFooterLine: true,
  };

  const payload: SubmissionDocumentPdfPayload = {
    kind: 'submission-document',
    request,
    categoryCatalog,
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Habis Kontrak',
    workWeekSummary: 'Senin - Jumat',
  };

  const generated = await generateDocxBytes(payload, customSettings);
  assert.ok(generated.filename.endsWith('.docx'));
  assert.equal(generated.bytes[0], 0x50); // P
  assert.equal(generated.bytes[1], 0x4b); // K

  const entries = unzipEntries(generated.bytes);
  const documentXml = getUtf8(entries, 'word/document.xml');

  // Verify customized font, paper size (F4: 215 x 330 mm), and exact custom margins
  assert.ok(documentXml.includes('w:ascii="Cambria"'), 'Must apply Cambria font');
  assert.ok(documentXml.includes(`w:w="${mmToTwips(215)}"`), 'Must apply F4 width in twips');
  assert.ok(documentXml.includes(`w:h="${mmToTwips(330)}"`), 'Must apply F4 height in twips');
  assert.ok(documentXml.includes(`w:top="${mmToTwips(30)}"`), 'Must apply 30 mm top margin');
  assert.ok(documentXml.includes(`w:bottom="${mmToTwips(25)}"`), 'Must apply 25 mm bottom margin');
  assert.ok(documentXml.includes(`w:left="${mmToTwips(35)}"`), 'Must apply 35 mm left margin');
  assert.ok(documentXml.includes(`w:right="${mmToTwips(20)}"`), 'Must apply 20 mm right margin');

  // Verify editable title, underline, bold, key clauses, and signatures
  assert.ok(documentXml.includes('PERJANJIAN BERSAMA'));
  assert.ok(documentXml.includes('w:val="single"'), 'Title underline must be preserved');
  assert.ok(documentXml.includes('w:val="28"'), 'Title must remain 14pt (28 half-points)');
  assert.ok(documentXml.includes('PASAL 1'));
  assert.ok(documentXml.includes('PASAL 4'));
  assert.ok(documentXml.includes('Budi Santoso'));
  assert.ok(documentXml.includes('Maria Dini Prasetio'));
  assert.ok(documentXml.includes('<w:tbl>'), 'Signatures/key-value blocks must use editable Word tables');

  // Verify signature columns are separated into distinct <w:tc> cells & preserve ~1.9 cm meterai gap
  const pbRows = extractTableRows(documentXml);
  const partyRow = pbRows.find(
    (r) =>
      r.cells.length === 2 &&
      r.cells[0].text === 'Pihak Pertama' &&
      r.cells[1].text === 'Pihak Kedua',
  );
  assert.ok(partyRow, 'Pihak Pertama and Pihak Kedua must sit in separate table cells');

  const signerRow = pbRows.find(
    (r) =>
      r.cells.length === 2 &&
      r.cells[0].text.includes('Maria Dini Prasetio') &&
      r.cells[1].text.includes('Budi Santoso'),
  );
  assert.ok(signerRow, 'Maria Dini Prasetio and Budi Santoso must sit in separate table cells');
  assert.ok(
    signerRow.cells[0].beforeTwips >= 1400 && signerRow.cells[1].beforeTwips >= 1400,
    `Expected meterai signing gap >= 1400 twips (+1 enter), got ${signerRow.cells[0].beforeTwips}/${signerRow.cells[1].beforeTwips}`,
  );

  // Verify full-width prose inside key-value block spans across columns
  const proseRow = pbRows.find((r) =>
    r.cells.some((c) => c.text.includes('Selanjutnya disebut sebagai Pihak Pertama.')),
  );
  assert.ok(proseRow, 'Expected prose row for Pihak Pertama');
  assert.equal(proseRow.cells.length, 1, 'Full-width prose row must merge into 1 spanned cell');
  assert.equal(proseRow.cells[0].hasGridSpan, true, 'Merged prose cell must declare w:gridSpan');

  // Verify dynamic PAGE / NUMPAGES footer exists
  const footerPath = [...entries.keys()].find((k) => /^word\/footer\d+\.xml$/.test(k));
  assert.ok(footerPath, 'Expected dynamic Word footer XML');
  const footerXml = getUtf8(entries, footerPath!);
  assert.ok(footerXml.includes('PAGE'));
  assert.ok(footerXml.includes('NUMPAGES'));
});

test('generateDocxBytes respects showFooter=false and preserves Risalah Bipartit spacing & SK Kerja kop logo', async () => {
  // 1) Risalah Bipartit with footer disabled
  const risalahCatalog = getSubmissionCatalogItem('risalah-bipartite')!;
  const risalah = await generateDocxBytes(
    {
      kind: 'submission-document',
      request: makeBaseRequest({
        category: 'risalah-bipartite',
        details: {
          typeCode: 'BIPARTITE_HABIS_KONTRAK',
          effectiveDate: '2026-12-31',
          representativeName: 'Maria Dini Prasetio',
        },
      }),
      categoryCatalog: risalahCatalog,
      companyName: 'PT Putra Mandiri Perkasa Indonesia',
      subtypeLabel: 'Habis Kontrak',
      workWeekSummary: 'Senin - Jumat',
    },
    {
      ...getDefaultDocumentPrintSettings(),
      showFooter: false,
      fontFamily: 'times',
    },
  );
  const risalahEntries = unzipEntries(risalah.bytes);
  const risalahXml = getUtf8(risalahEntries, 'word/document.xml');
  assert.ok(risalahXml.includes('RISALAH PERUNDINGAN BIPARTIT'));
  assert.ok(risalahXml.includes('PERWAKILAN/KUASA PT PUTRA MANDIRI PERKASA INDONESIA'));
  assert.ok(risalahXml.includes('DAFTAR HADIR'));
  const risalahRows = extractTableRows(risalahXml);
  const sigHeaderRow = risalahRows.find(
    (r) =>
      r.cells.length === 2 &&
      r.cells[0].text === 'Nama Terang' &&
      r.cells[1].text === 'Tanda tangan',
  );
  assert.ok(sigHeaderRow, 'Risalah Bipartit Nama Terang and Tanda tangan must sit in separate table cells');
  const risalahFooter = [...risalahEntries.keys()].find((k) => /^word\/footer\d+\.xml$/.test(k));
  assert.equal(risalahFooter, undefined, 'Footer XML must be omitted when showFooter=false');

  // 2) SK Kerja with kop surat logo embedded in word/media/
  const skCatalog = getSubmissionCatalogItem('sk-kerja')!;
  const sk = await generateDocxBytes(
    {
      kind: 'submission-document',
      request: makeBaseRequest({
        category: 'sk-kerja',
        details: {
          purpose: 'Pembukaan Rekening Bank',
          startDate: '2024-01-10',
          endDate: '2026-12-30',
          representativeName: 'Maria Dini Prasetio',
        },
      }),
      categoryCatalog: skCatalog,
      companyName: 'PT Putra Mandiri Perkasa Indonesia',
      subtypeLabel: 'SK Kerja',
      workWeekSummary: 'Senin - Jumat',
    },
    {
      ...getDefaultDocumentPrintSettings(),
      showHeaderKop: true,
      showHeaderLine: true,
      headerLineStyle: 'double',
    },
  );
  const skEntries = unzipEntries(sk.bytes);
  const skXml = getUtf8(skEntries, 'word/document.xml');
  assert.ok(skXml.includes('SURAT KETERANGAN KERJA'));
  const skRows = extractTableRows(skXml);
  const skNamaRow = skRows.find(
    (r) =>
      r.cells.length === 2 &&
      r.cells[0].text === 'Nama' &&
      r.cells[1].text.includes('Budi Santoso'),
  );
  assert.ok(skNamaRow, 'SK Kerja Nama key-value pair must sit in separate table cells');
  const mediaEntries = [...skEntries.keys()].filter((k) => k.startsWith('word/media/'));
  assert.ok(mediaEntries.length > 0, 'Kop surat logo image must be embedded inside DOCX media');

  // Ensure settings helper stays clean
  const updated = updateDocumentPrintSettings({ marginUnit: 'inch' }, { storage: null });
  assert.equal(updated.marginUnit, 'inch');
});

test('generateDocxBytes preserves bordered tables in Permohonan Cuti', async () => {
  const cutiCatalog = getSubmissionCatalogItem('permohonan-cuti')!;
  const cuti = await generateDocxBytes(
    {
      kind: 'submission-document',
      request: makeBaseRequest({
        category: 'permohonan-cuti',
        details: {
          leaveType: 'annual',
          startDate: '2027-01-05',
          endDate: '2027-01-06',
          totalDays: 2,
          reason: 'Keperluan keluarga',
        },
      }),
      categoryCatalog: cutiCatalog,
      companyName: 'PT Putra Mandiri Perkasa Indonesia',
      subtypeLabel: 'Cuti Tahunan',
      workWeekSummary: 'Senin - Jumat',
    },
    getDefaultDocumentPrintSettings(),
  );
  const entries = unzipEntries(cuti.bytes);
  const xml = getUtf8(entries, 'word/document.xml');
  assert.ok(xml.includes('<w:tbl>'), 'Permohonan Cuti boxes must export as editable Word tables');
  assert.ok(xml.includes('Cuti Tahunan') || xml.includes('CUTI'));
  assert.ok(xml.includes('Budi Santoso'));
});
