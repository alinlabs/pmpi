import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { LetterNumberRegisterEntry } from '../../data/schemas/letter-number-register-schema';
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import {
  computeAutoLetterNumberParts,
  extractLetterNumberMetadata,
  formatOfficialLetterNumber,
  getDefaultLetterCode,
  parseDaySegmentNumber,
  parseOfficialLetterNumber,
  resolveLetterBookFromCategory,
  resolveSegmentedLetterNumber,
  splitLetterCodeParts,
  joinLetterCodeParts,
  stripLetterNumberDisplayPrefix,
  supportsSegmentedLetterNumber,
  toRomanDayUpper,
} from './hrga-letter-number';

function makePkwtDoc(params: {
  id: string;
  contractNumber?: string;
  requestDate?: string;
  updatedAt?: string;
}): SubmissionRequest {
  const date = params.requestDate ?? '2026-12-10';
  return {
    id: params.id,
    documentNumber: `PMPI-PKWT-${date.replace(/-/g, '')}-001`,
    schemaVersion: 3,
    category: 'surat-pkwt',
    requestDate: date,
    status: 'draft',
    createdAt: params.updatedAt ?? '2026-12-10T01:00:00.000Z',
    updatedAt: params.updatedAt ?? '2026-12-10T01:00:00.000Z',
    employee: {
      fullName: 'Rina Kusuma',
      employeeNumber: 'PMPI-014',
      position: 'Staf Operasional',
      department: 'Operasional',
    },
    details: {
      typeCode: 'PKWT_BARU',
      contractNumber: params.contractNumber,
      startDate: date,
      endDate: '2027-12-09',
    },
  };
}

function makeOfferingDoc(params: {
  id: string;
  letterNumber?: string;
  requestDate?: string;
  updatedAt?: string;
}): SubmissionRequest {
  const date = params.requestDate ?? '2026-11-20';
  return {
    id: params.id,
    documentNumber: `PMPI-OFF-${date.replace(/-/g, '')}-001`,
    schemaVersion: 3,
    category: 'surat-offering',
    requestDate: date,
    status: 'draft',
    createdAt: params.updatedAt ?? '2026-11-20T01:00:00.000Z',
    updatedAt: params.updatedAt ?? '2026-11-20T01:00:00.000Z',
    employee: {
      fullName: 'Rina Kusuma',
      employeeNumber: 'PMPI-014',
      position: 'Staf Operasional',
      department: 'Operasional',
    },
    details: {
      typeCode: 'OFFERING_PKWT',
      letterNumber: params.letterNumber,
      targetJoinDate: date,
    },
  };
}

test('parseOfficialLetterNumber parses 4-part, 5-part, legacy mixed, dash/dot/slash separators, and 2/4-digit years', () => {
  assert.deepEqual(parseOfficialLetterNumber('099/PKWT-PMPI/XII/2026'), {
    seq: '099',
    code: 'PKWT-PMPI',
    includeDate: false,
    month: 'XII',
    year: '2026',
    separator: '/',
  });

  // Legacy mixed day.month format
  assert.deepEqual(parseOfficialLetterNumber('033/PK/HGA.PMPI/20.11/2026'), {
    seq: '033',
    code: 'PK/HGA.PMPI',
    day: '20',
    includeDate: true,
    dateFormat: 'dd',
    month: '11',
    year: '2026',
    separator: '/',
  });

  assert.deepEqual(parseOfficialLetterNumber('033/PK/HGA.PMPI/20/11/2026'), {
    seq: '033',
    code: 'PK/HGA.PMPI',
    day: '20',
    includeDate: true,
    dateFormat: 'dd',
    month: '11',
    year: '2026',
    separator: '/',
  });

  // Unified dash separator with code containing dash & 2-digit year
  assert.deepEqual(parseOfficialLetterNumber('001-PKWT-PMPI-13-XII-26'), {
    seq: '001',
    code: 'PKWT-PMPI',
    day: '13',
    includeDate: true,
    dateFormat: 'dd',
    month: 'XII',
    year: '26',
    separator: '-',
  });

  // Unified dot separator with code containing slash & dot
  assert.deepEqual(parseOfficialLetterNumber('072.SK/HRGA.PMPI.04.12.26'), {
    seq: '072',
    code: 'SK/HRGA.PMPI',
    day: '04',
    includeDate: true,
    dateFormat: 'dd',
    month: '12',
    year: '26',
    separator: '.',
  });

  assert.deepEqual(parseOfficialLetterNumber('001/PKWT-PMPI/13.XII/2026'), {
    seq: '001',
    code: 'PKWT-PMPI',
    day: '13',
    includeDate: true,
    dateFormat: 'dd',
    month: 'XII',
    year: '2026',
    separator: '/',
  });

  // Roman day (I - XXXI) and normal 1-digit day (1 - 31)
  assert.deepEqual(parseOfficialLetterNumber('005/PKWT-PMPI/V/XII/2026'), {
    seq: '005',
    code: 'PKWT-PMPI',
    day: 'V',
    includeDate: true,
    dateFormat: 'roman',
    month: 'XII',
    year: '2026',
    separator: '/',
  });
  assert.deepEqual(parseOfficialLetterNumber('005-PK/HGA.PMPI-XXIV-12-26'), {
    seq: '005',
    code: 'PK/HGA.PMPI',
    day: 'XXIV',
    includeDate: true,
    dateFormat: 'roman',
    month: '12',
    year: '26',
    separator: '-',
  });
  assert.deepEqual(parseOfficialLetterNumber('005.SK/HGA.PMPI.5.12.2026'), {
    seq: '005',
    code: 'SK/HGA.PMPI',
    day: '5',
    includeDate: true,
    dateFormat: 'd',
    month: '12',
    year: '2026',
    separator: '.',
  });

  assert.equal(parseOfficialLetterNumber(''), null);
});

test('computeAutoLetterNumberParts uses category defaults and adapts day/month/year from active date', () => {
  const pkwtAuto = computeAutoLetterNumberParts({
    category: 'surat-pkwt',
    dateIso: '2027-03-15',
    fallbackDateIso: '2026-12-10',
    existingDocuments: [],
  });

  assert.deepEqual(pkwtAuto, {
    seq: '001',
    code: getDefaultLetterCode('surat-pkwt'),
    day: '15',
    includeDate: false,
    dateFormat: 'dd',
    month: 'III',
    year: '2027',
    separator: '/',
  });
  assert.equal(formatOfficialLetterNumber(pkwtAuto), '001/PKWT-PMPI/III/2027');

  const offeringAuto = computeAutoLetterNumberParts({
    category: 'surat-offering',
    dateIso: '',
    fallbackDateIso: '2026-12-10',
    existingDocuments: [],
  });

  assert.deepEqual(offeringAuto, {
    seq: '001',
    code: 'PK/HGA.PMPI',
    day: '10',
    includeDate: true,
    dateFormat: 'dd',
    month: '12',
    year: '2026',
    separator: '/',
  });
  assert.equal(formatOfficialLetterNumber(offeringAuto), '001/PK/HGA.PMPI/10/12/2026');

  const ndaAuto = computeAutoLetterNumberParts({
    category: 'perjanjian-kerahasiaan',
    dateIso: '2026-11-18',
    existingDocuments: [],
  });

  assert.equal(formatOfficialLetterNumber(ndaAuto), '001/PK/HGA.PMPI/18/11/2026');

  const suratUmumAuto = computeAutoLetterNumberParts({
    category: 'surat-umum',
    dateIso: '2026-12-11',
    existingDocuments: [],
  });

  assert.equal(formatOfficialLetterNumber(suratUmumAuto), '001/IN/HGA.PMPI/11/12/2026');
});

test('computeAutoLetterNumberParts increments seq and adapts customized code from existing list across dates', () => {
  const existing = [
    makePkwtDoc({
      id: 'pkwt-old',
      contractNumber: '001/PKWT-PMPI/XI/2026',
      requestDate: '2026-11-05',
      updatedAt: '2026-11-05T08:00:00.000Z',
    }),
    makePkwtDoc({
      id: 'pkwt-latest',
      contractNumber: '004/PKWT-JKT/XII/2026',
      requestDate: '2026-12-01',
      updatedAt: '2026-12-01T08:00:00.000Z',
    }),
    makeOfferingDoc({
      id: 'off-1',
      letterNumber: '099/PK/HGA.PMPI/20.11/2026',
    }),
  ];

  const next2026 = computeAutoLetterNumberParts({
    category: 'surat-pkwt',
    dateIso: '2026-12-15',
    existingDocuments: existing,
  });

  assert.deepEqual(next2026, {
    seq: '005',
    code: 'PKWT-JKT',
    day: '15',
    includeDate: false,
    dateFormat: 'dd',
    month: 'XII',
    year: '2026',
    separator: '/',
  });

  const next2027 = computeAutoLetterNumberParts({
    category: 'surat-pkwt',
    dateIso: '2027-01-05',
    existingDocuments: existing,
  });

  assert.deepEqual(next2027, {
    seq: '001',
    code: 'PKWT-JKT',
    day: '05',
    includeDate: false,
    dateFormat: 'dd',
    month: 'I',
    year: '2027',
    separator: '/',
  });

  const editLatest = computeAutoLetterNumberParts({
    category: 'surat-pkwt',
    dateIso: '2026-12-10',
    existingDocuments: existing,
    excludeDocumentId: 'pkwt-latest',
  });

  assert.deepEqual(editLatest, {
    seq: '002',
    code: 'PKWT-PMPI',
    day: '10',
    includeDate: false,
    dateFormat: 'dd',
    month: 'XII',
    year: '2026',
    separator: '/',
  });
});

test('resolveSegmentedLetterNumber supports toggling includeDate on/off and custom day/separator', () => {
  const autoPartsNoDate = {
    seq: '002',
    code: 'PKWT-PMPI',
    day: '13',
    includeDate: false,
    month: 'XII',
    year: '2026',
    separator: '/' as const,
  };

  const allBlank = resolveSegmentedLetterNumber(
    { seq: '', code: '', month: '', year: '' },
    autoPartsNoDate,
  );
  assert.equal(allBlank.hasCustomInput, false);
  assert.equal(allBlank.submittedValue, '');
  assert.equal(allBlank.previewNumber, '002/PKWT-PMPI/XII/2026');

  // Turning date ON on a mode whose default has no date marks as custom input and injects autoParts.day
  const toggledDateOn = resolveSegmentedLetterNumber(
    { seq: '', code: '', day: '', includeDate: true, month: '', year: '' },
    autoPartsNoDate,
  );
  assert.equal(toggledDateOn.hasCustomInput, true);
  assert.equal(toggledDateOn.effectiveIncludeDate, true);
  assert.equal(toggledDateOn.previewNumber, '002/PKWT-PMPI/13/XII/2026');
  assert.equal(toggledDateOn.submittedValue, '002/PKWT-PMPI/13/XII/2026');

  // Custom day override with dash separator
  const customDayDash = resolveSegmentedLetterNumber(
    { seq: '', code: '', day: '25', includeDate: true, month: '', year: '26', separator: '-' },
    autoPartsNoDate,
  );
  assert.equal(customDayDash.previewNumber, '002-PKWT-PMPI-25-XII-26');
  assert.equal(customDayDash.submittedValue, '002-PKWT-PMPI-25-XII-26');

  // Turning date OFF on a mode whose default includes date
  const autoPartsWithDate = {
    seq: '010',
    code: 'PK/HGA.PMPI',
    day: '05',
    includeDate: true,
    month: '01',
    year: '2027',
    separator: '/' as const,
  };
  const toggledDateOff = resolveSegmentedLetterNumber(
    { includeDate: false },
    autoPartsWithDate,
  );
  assert.equal(toggledDateOff.hasCustomInput, true);
  assert.equal(toggledDateOff.previewNumber, '010/PK/HGA.PMPI/01/2027');
  assert.equal(toggledDateOff.submittedValue, '010/PK/HGA.PMPI/01/2027');

  assert.equal(
    formatOfficialLetterNumber({
      seq: '010',
      code: 'PK/HGA.PMPI',
      day: '05',
      includeDate: true,
      month: '01',
      year: '2027',
      separator: '-',
    }),
    '010-PK/HGA.PMPI-05-01-2027',
  );

  // Switching dateFormat on segmented letter number updates day formatting & marks custom when changed
  const romanDayResolved = resolveSegmentedLetterNumber(
    { includeDate: true, dateFormat: 'roman' },
    autoPartsWithDate,
  );
  assert.equal(romanDayResolved.hasCustomInput, true);
  assert.equal(romanDayResolved.effectiveDateFormat, 'roman');
  assert.equal(romanDayResolved.effectiveDayPlaceholder, 'V');
  assert.equal(romanDayResolved.previewNumber, '010/PK/HGA.PMPI/V/01/2027');

  const normalDayResolved = resolveSegmentedLetterNumber(
    { includeDate: true, dateFormat: 'd' },
    autoPartsWithDate,
  );
  assert.equal(normalDayResolved.hasCustomInput, true);
  assert.equal(normalDayResolved.effectiveDateFormat, 'd');
  assert.equal(normalDayResolved.effectiveDayPlaceholder, '5');
  assert.equal(normalDayResolved.previewNumber, '010/PK/HGA.PMPI/5/01/2027');

  assert.equal(toRomanDayUpper(1), 'I');
  assert.equal(toRomanDayUpper(14), 'XIV');
  assert.equal(toRomanDayUpper(31), 'XXXI');
  assert.equal(parseDaySegmentNumber('05'), 5);
  assert.equal(parseDaySegmentNumber('5'), 5);
  assert.equal(parseDaySegmentNumber('xiii'), 13);
  assert.equal(parseDaySegmentNumber('XXXI'), 31);
  assert.equal(parseDaySegmentNumber('32'), null);
});

test('extractLetterNumberMetadata parses standard, dash-separated, and 2-digit year letter numbers cleanly', () => {
  assert.deepEqual(extractLetterNumberMetadata('045/PKWT-PMPI/XII/2026'), {
    sequenceNumber: 45,
    letterCode: 'PKWT-PMPI',
    monthToken: 'XII',
    year: 2026,
  });

  assert.deepEqual(extractLetterNumberMetadata('045-PKWT-PMPI-13-XII-26'), {
    sequenceNumber: 45,
    letterCode: 'PKWT-PMPI',
    monthToken: '13-XII',
    year: 2026,
  });

  assert.deepEqual(
    extractLetterNumberMetadata('18/SK-HRD/2025', { letterDate: '2025-07-01' }),
    {
      sequenceNumber: 18,
      letterCode: 'SK-HRD',
      year: 2025,
    },
  );

  assert.deepEqual(
    extractLetterNumberMetadata('No. 007/ARSIP-LAMA', { letterDate: '2024-03-10' }),
    {
      sequenceNumber: 7,
      letterCode: 'ARSIP-LAMA',
      year: 2024,
    },
  );
});

test('computeAutoLetterNumberParts continues sequence seamlessly across existingDocuments and registerEntries', () => {
  const registerEntries: LetterNumberRegisterEntry[] = [
    {
      id: 'reg-1',
      schemaVersion: 1,
      category: 'surat-pkwt',
      letterNumber: '044/PKWT-PMPI/XI/2026',
      sequenceNumber: 44,
      letterCode: 'PKWT-PMPI',
      monthToken: 'XI',
      year: 2026,
      letterDate: '2026-11-12',
      recipientName: 'Budi Santoso',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'reg-2',
      schemaVersion: 1,
      category: 'surat-pkwt',
      letterNumber: '045-PKWT-PMPI-XII-26',
      sequenceNumber: 45,
      letterCode: 'PKWT-PMPI',
      monthToken: 'XII',
      year: 2026,
      letterDate: '2026-12-05',
      recipientName: 'Siti Aminah',
      createdAt: '2026-12-05T00:00:00.000Z',
      updatedAt: '2026-12-05T00:00:00.000Z',
    },
    {
      id: 'reg-other-year',
      schemaVersion: 1,
      category: 'surat-pkwt',
      letterNumber: '120/PKWT-PMPI/XII/2025',
      sequenceNumber: 120,
      letterCode: 'PKWT-PMPI',
      monthToken: 'XII',
      year: 2025,
      createdAt: '2025-12-20T00:00:00.000Z',
      updatedAt: '2025-12-20T00:00:00.000Z',
    },
  ];

  const existing = [
    makePkwtDoc({
      id: 'pkwt-12',
      contractNumber: '012/PKWT-PMPI/XII/2026',
      requestDate: '2026-12-10',
    }),
  ];

  const next2026 = computeAutoLetterNumberParts({
    category: 'surat-pkwt',
    dateIso: '2026-12-15',
    existingDocuments: existing,
    registerEntries,
  });

  assert.deepEqual(next2026, {
    seq: '046',
    code: 'PKWT-PMPI',
    day: '15',
    includeDate: false,
    dateFormat: 'dd',
    month: 'XII',
    year: '2026',
    separator: '/',
  });

  const next2027 = computeAutoLetterNumberParts({
    category: 'surat-pkwt',
    dateIso: '2027-01-05',
    existingDocuments: existing,
    registerEntries,
  });

  assert.deepEqual(next2027, {
    seq: '001',
    code: 'PKWT-PMPI',
    day: '05',
    includeDate: false,
    dateFormat: 'dd',
    month: 'I',
    year: '2027',
    separator: '/',
  });
});

test('parseOfficialLetterNumber ignores incomplete strings and shared books continue sequences across sibling categories', () => {
  assert.equal(parseOfficialLetterNumber('033/PK/HGA.PMPI/'), null);
  assert.equal(parseOfficialLetterNumber('033/PK/HGA.PMPI'), null);
  assert.equal(parseOfficialLetterNumber('011/ST/HRGA.PMPI/2026'), null);
  assert.deepEqual(extractLetterNumberMetadata('011/ST/HRGA.PMPI/2026'), {
    sequenceNumber: 11,
    letterCode: 'ST/HRGA.PMPI',
    year: 2026,
  });
  assert.deepEqual(parseOfficialLetterNumber('001/PK/HGA.PMPI/.10/2026'), {
    seq: '001',
    code: 'PK/HGA.PMPI',
    includeDate: false,
    month: '.10',
    year: '2026',
    separator: '/',
  });

  const pkEntries: LetterNumberRegisterEntry[] = [
    {
      id: 'reg-pk-58',
      schemaVersion: 1,
      letterBook: 'perjanjian-kerja',
      category: 'surat-phk',
      letterNumber: '058/PK/HGA.PMPI/23.12/2026',
      sequenceNumber: 58,
      letterCode: 'PK/HGA.PMPI',
      monthToken: '23.12',
      year: 2026,
      createdAt: '2026-12-23T00:00:00.000Z',
      updatedAt: '2026-12-23T00:00:00.000Z',
    },
  ];
  const pkDocs: SubmissionRequest[] = [
    {
      id: 'doc-pbk-59',
      documentNumber: 'PMPI-PBK-20261223-059',
      schemaVersion: 3,
      category: 'pb-kompensasi',
      requestDate: '2026-12-23',
      status: 'draft',
      createdAt: '2026-12-23T01:00:00.000Z',
      updatedAt: '2026-12-23T01:00:00.000Z',
      employee: {
        fullName: 'Yusuf Kurniawan',
        employeeNumber: 'PMPI-059',
        position: 'IT Staff',
        department: 'IT',
      },
      details: {
        typeCode: 'PB_KOMPENSASI',
        letterNumber: '059/PK/HGA.PMPI/23.12/2026',
        joinDate: '2025-12-01',
        effectiveDate: '2026-12-01',
        compensationAmount: 'Rp 1.200.000,-',
      },
    },
  ];

  const nextOffering = computeAutoLetterNumberParts({
    category: 'surat-offering',
    dateIso: '2026-12-24',
    existingDocuments: pkDocs,
    registerEntries: pkEntries,
  });
  assert.deepEqual(nextOffering, {
    seq: '060',
    code: 'PK/HGA.PMPI',
    day: '24',
    includeDate: true,
    dateFormat: 'dd',
    month: '12',
    year: '2026',
    separator: '/',
  });

  const paklaringNext = computeAutoLetterNumberParts({
    category: 'surat-referensi',
    dateIso: '2026-12-13',
    registerEntries: [
      {
        id: 'reg-skk-72',
        schemaVersion: 1,
        letterBook: 'paklaring',
        category: 'sk-kerja',
        letterNumber: '072/SK/HRGA.PMPI/03.12/2026',
        sequenceNumber: 72,
        letterCode: 'SK/HRGA.PMPI',
        monthToken: '03.12',
        year: 2026,
        createdAt: '2026-12-03T00:00:00.000Z',
        updatedAt: '2026-12-03T00:00:00.000Z',
      },
    ],
  });
  assert.deepEqual(paklaringNext, {
    seq: '073',
    code: 'SK/HRGA.PMPI',
    day: '13',
    includeDate: true,
    dateFormat: 'dd',
    month: '12',
    year: '2026',
    separator: '/',
  });
});

test('stripLetterNumberDisplayPrefix membersihkan awalan NO./NO:/Nomor tanpa mengubah nomor register valid', () => {
  assert.equal(
    stripLetterNumberDisplayPrefix('No. 012/ST/HRGA.PMPI/15/12/2026'),
    '012/ST/HRGA.PMPI/15/12/2026',
  );
  assert.equal(
    stripLetterNumberDisplayPrefix('NO: 004/ST/HRGA.PMPI/09.12/2026'),
    '004/ST/HRGA.PMPI/09.12/2026',
  );
  assert.equal(
    stripLetterNumberDisplayPrefix('NO : 013/IN/HGA.PMPI/11.12/2026'),
    '013/IN/HGA.PMPI/11.12/2026',
  );
  assert.equal(
    stripLetterNumberDisplayPrefix('No. : 025/PK/HGA.PMPI/18.11/2026'),
    '025/PK/HGA.PMPI/18.11/2026',
  );
  assert.equal(
    stripLetterNumberDisplayPrefix('Nomor : 001/PKWT-PMPI/XII/2026'),
    '001/PKWT-PMPI/XII/2026',
  );
  assert.equal(
    stripLetterNumberDisplayPrefix('012/ST/HRGA.PMPI/15/12/2026'),
    '012/ST/HRGA.PMPI/15/12/2026',
  );
  assert.equal(stripLetterNumberDisplayPrefix('NOTA-001/HRGA'), 'NOTA-001/HRGA');
});

test('surat-peringatan-hrga menggunakan buku nomor surat sp dan melanjutkan urutan nomor SP', () => {
  assert.equal(supportsSegmentedLetterNumber('surat-peringatan-hrga'), true);
  assert.equal(resolveLetterBookFromCategory('surat-peringatan-hrga'), 'sp');

  const nextSp = computeAutoLetterNumberParts({
    category: 'surat-peringatan-hrga',
    dateIso: '2026-12-04',
    registerEntries: [
      {
        id: 'reg-sp-35',
        schemaVersion: 1,
        letterBook: 'sp',
        category: 'surat-peringatan-hrga',
        letterNumber: '035/SP/HGA.PMPI/02.12/2026',
        sequenceNumber: 35,
        letterCode: 'SP/HGA.PMPI',
        monthToken: '02.12',
        year: 2026,
        createdAt: '2026-12-02T00:00:00.000Z',
        updatedAt: '2026-12-02T00:00:00.000Z',
      },
    ],
  });

  assert.equal(nextSp.seq, '036');
  assert.equal(nextSp.day, '04');
  assert.equal(nextSp.month, '12');
  assert.equal(nextSp.year, '2026');
});

test('splitLetterCodeParts and joinLetterCodeParts separate document code and company code across all books', () => {
  assert.deepEqual(splitLetterCodeParts('PKWT-PMPI'), {
    docCode: 'PKWT',
    companySeparator: '-',
    companyCode: 'PMPI',
  });
  assert.deepEqual(splitLetterCodeParts('PK/HGA.PMPI'), {
    docCode: 'PK/HGA',
    companySeparator: '.',
    companyCode: 'PMPI',
  });
  assert.deepEqual(splitLetterCodeParts('SK/HRGA.PMPI'), {
    docCode: 'SK/HRGA',
    companySeparator: '.',
    companyCode: 'PMPI',
  });
  assert.deepEqual(splitLetterCodeParts('ST/HRGA.PMPI'), {
    docCode: 'ST/HRGA',
    companySeparator: '.',
    companyCode: 'PMPI',
  });
  assert.deepEqual(splitLetterCodeParts('IN/HGA.PMPI'), {
    docCode: 'IN/HGA',
    companySeparator: '.',
    companyCode: 'PMPI',
  });
  assert.deepEqual(splitLetterCodeParts('PKWT/PMPI'), {
    docCode: 'PKWT',
    companySeparator: '/',
    companyCode: 'PMPI',
  });
  assert.deepEqual(splitLetterCodeParts('CUSTOM'), {
    docCode: 'CUSTOM',
    companySeparator: '-',
    companyCode: '',
  });
  assert.deepEqual(splitLetterCodeParts(''), {
    docCode: '',
    companySeparator: '-',
    companyCode: '',
  });

  assert.equal(
    joinLetterCodeParts({ docCode: 'PKWT', companySeparator: '-', companyCode: 'PMPI' }),
    'PKWT-PMPI',
  );
  assert.equal(
    joinLetterCodeParts({ docCode: 'PK/HGA', companySeparator: '.', companyCode: 'PMPI' }),
    'PK/HGA.PMPI',
  );
  assert.equal(
    joinLetterCodeParts({ docCode: 'PKWT', companySeparator: '/', companyCode: 'ABC' }),
    'PKWT/ABC',
  );
  assert.equal(
    joinLetterCodeParts({ docCode: 'PKWT', companySeparator: '-', companyCode: '' }),
    'PKWT',
  );
  assert.equal(
    joinLetterCodeParts({ docCode: '', companySeparator: '-', companyCode: '' }),
    '',
  );
});


