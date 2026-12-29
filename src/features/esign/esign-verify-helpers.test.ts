import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import {
  addYearsToDateOnly,
  buildEsignAutoDescription,
  buildEsignDisplayUrl,
  buildEsignHistoryUrl,
  buildEsignQrIdPayload,
  buildEsignVerifyUrl,
  ESIGN_INDEFINITE_EXPIRY_DATE,
  ESIGN_TOKEN_REGEX,
  esignStoreFileSchema,
  evaluateEsignStatus,
  formatEsignCreatedLabel,
  formatEsignExpiryLabel,
  generateEsignToken,
  isCustomEsignOrigin,
  isValidEsignToken,
  resolveEmployeeByEsignId,
  resolveEsignAppPaths,
  resolveEsignDocumentTypeLabel,
} from './esign-verify-helpers';

const SAMPLE_EMPLOYEES = [
  {
    id: 'emp-uuid-1',
    employeeCode: '151260020',
    fullName: 'Maria Dini Prasetio',
    department: 'Human Resources & General Affair',
    position: 'HRGA Manager',
    employmentStatus: 'Aktif',
    joinDate: '2020-01-01',
    phone: '081234567890',
    email: 'maria@pmpi.my.id',
  },
  {
    id: 'emp-uuid-2',
    employeeCode: '151160007',
    fullName: 'Ferry Dwicahya Ksatria',
    department: 'IT',
    position: 'IT Supervisor',
    employmentStatus: 'Aktif',
    joinDate: '2021-02-01',
    phone: '081234567891',
    email: 'ferry@pmpi.my.id',
  },
] as unknown as EmployeeRecord[];

describe('esign token helpers', () => {
  it('generates 12-character URL-safe Base64 tokens and avoids duplicates', () => {
    const generated = new Set<string>();
    for (let i = 0; i < 100; i += 1) {
      const token = generateEsignToken();
      assert.equal(token.length, 12);
      assert.match(token, ESIGN_TOKEN_REGEX);
      assert.equal(isValidEsignToken(token), true);
      generated.add(token);
    }
    assert.equal(generated.size, 100);
  });

  it('rejects invalid token formats', () => {
    assert.equal(isValidEsignToken(''), false);
    assert.equal(isValidEsignToken(null), false);
    assert.equal(isValidEsignToken('short'), false);
    assert.equal(isValidEsignToken('waytoolongtoken123'), false);
    assert.equal(isValidEsignToken('invalid+char'), false);
    assert.equal(isValidEsignToken('invalid/char'), false);
    assert.equal(isValidEsignToken('invalid=char'), false);
  });
});

describe('esign URL and host routing helpers', () => {
  it('detects custom domain origins vs Vercel/localhost/preview origins', () => {
    assert.equal(isCustomEsignOrigin('https://esign.pmpi.my.id'), true);
    assert.equal(isCustomEsignOrigin('https://hrga.pmpi.my.id'), true);
    assert.equal(isCustomEsignOrigin('https://form.pmpi.my.id'), true);
    assert.equal(isCustomEsignOrigin('https://pmpi.my.id'), true);
    assert.equal(isCustomEsignOrigin('https://www.pmpi.my.id'), true);
    assert.equal(isCustomEsignOrigin('https://mypmpi.vercel.app'), false);
    assert.equal(isCustomEsignOrigin('http://localhost:3000'), false);
    assert.equal(isCustomEsignOrigin('https://preview-abc.run.app'), false);
    assert.equal(isCustomEsignOrigin(undefined), false);
  });

  it('builds verify URLs according to host format', () => {
    const token = 'PmPi9Xk2aQ7v';
    assert.equal(
      buildEsignVerifyUrl(token, { currentOrigin: 'https://esign.pmpi.my.id' }),
      'https://esign.pmpi.my.id/verify?auth=PmPi9Xk2aQ7v',
    );
    assert.equal(
      buildEsignVerifyUrl(token, { currentOrigin: 'https://hrga.pmpi.my.id' }),
      'https://esign.pmpi.my.id/verify?auth=PmPi9Xk2aQ7v',
    );
    assert.equal(
      buildEsignVerifyUrl(token, { currentOrigin: 'https://form.pmpi.my.id' }),
      'https://esign.pmpi.my.id/verify?auth=PmPi9Xk2aQ7v',
    );
    assert.equal(
      buildEsignVerifyUrl(token, { currentOrigin: 'https://pmpi.my.id' }),
      'https://esign.pmpi.my.id/verify?auth=PmPi9Xk2aQ7v',
    );
    assert.equal(
      buildEsignVerifyUrl(token, { currentOrigin: 'https://mypmpi.vercel.app' }),
      'https://mypmpi.vercel.app/sign?verify=PmPi9Xk2aQ7v',
    );
    assert.equal(
      buildEsignVerifyUrl(token, { currentOrigin: 'http://localhost:3000' }),
      'http://localhost:3000/sign?verify=PmPi9Xk2aQ7v',
    );
    assert.equal(
      buildEsignVerifyUrl(token, { currentOrigin: 'https://demo-preview.run.app' }),
      'https://demo-preview.run.app/sign?verify=PmPi9Xk2aQ7v',
    );
    assert.equal(
      buildEsignVerifyUrl(token),
      'https://esign.pmpi.my.id/verify?auth=PmPi9Xk2aQ7v',
    );
  });

  it('builds history URLs according to host format', () => {
    assert.equal(
      buildEsignHistoryUrl({ currentOrigin: 'https://esign.pmpi.my.id' }),
      'https://esign.pmpi.my.id/history',
    );
    assert.equal(
      buildEsignHistoryUrl({ currentOrigin: 'https://hrga.pmpi.my.id' }),
      'https://esign.pmpi.my.id/history',
    );
    assert.equal(
      buildEsignHistoryUrl({ currentOrigin: 'https://pmpi.my.id' }),
      'https://esign.pmpi.my.id/history',
    );
    assert.equal(
      buildEsignHistoryUrl({ currentOrigin: 'https://mypmpi.vercel.app' }),
      'https://mypmpi.vercel.app/sign?verify=history',
    );
    assert.equal(
      buildEsignHistoryUrl({ currentOrigin: 'http://localhost:3000' }),
      'http://localhost:3000/sign?verify=history',
    );
  });

  it('resolves internal SPA paths cleanly for custom and non-custom hosts', () => {
    assert.deepEqual(
      resolveEsignAppPaths('PmPi9Xk2aQ7v', 'https://esign.pmpi.my.id'),
      {
        verifyPath: '/verify?auth=PmPi9Xk2aQ7v',
        historyPath: '/history',
      },
    );
    assert.deepEqual(
      resolveEsignAppPaths('PmPi9Xk2aQ7v', 'https://mypmpi.vercel.app'),
      {
        verifyPath: '/sign?verify=PmPi9Xk2aQ7v',
        historyPath: '/sign?verify=history',
      },
    );
    assert.equal(
      buildEsignDisplayUrl('PmPi9Xk2aQ7v', 'https://www.pmpi.my.id/'),
      'https://esign.pmpi.my.id/verify?auth=PmPi9Xk2aQ7v',
    );
  });
});

describe('esign QR ID payload and description builders', () => {
  it('formats QR ID payload with only employee ID and name', () => {
    assert.equal(
      buildEsignQrIdPayload({
        employeeCode: '151260020',
        fullName: 'Maria Dini Prasetio',
      }),
      '151260020\nMaria Dini Prasetio',
    );
    assert.equal(buildEsignQrIdPayload({ fullName: 'Carsim' }), 'Carsim');
    assert.equal(buildEsignQrIdPayload({ employeeCode: '151160001' }), '151160001');
    assert.equal(buildEsignQrIdPayload({}), '-');
  });

  it('builds automatic Indonesian descriptions for PKWT, PKWTT, and generic documents', () => {
    assert.equal(
      buildEsignAutoDescription({
        category: 'surat-pkwt',
        contractType: 'PKWT',
        documentNumber: '101/PKWT-PMPI/XII/2026',
        employeeName: 'Sumiati Sulaiman',
      }),
      'Tanda tangan ini ditujukan dan hanya berlaku untuk Perjanjian Kerja Waktu Tertentu (PKWT) Nomor 101/PKWT-PMPI/XII/2026 atas nama Sumiati Sulaiman.',
    );

    assert.equal(
      buildEsignAutoDescription({
        category: 'surat-pkwt',
        contractType: 'PKWTT',
        documentNumber: '002/PKWTT-PMPI/XII/2026',
        employeeName: 'Budi Santoso',
      }),
      'Tanda tangan ini ditujukan dan hanya berlaku untuk Perjanjian Kerja Waktu Tidak Tertentu (PKWTT) Nomor 002/PKWTT-PMPI/XII/2026 atas nama Budi Santoso.',
    );

    assert.equal(
      resolveEsignDocumentTypeLabel({
        category: 'surat-pkwt',
        contractType: 'PKWT',
      }),
      'Perjanjian Kerja Waktu Tertentu (PKWT)',
    );
    assert.equal(
      resolveEsignDocumentTypeLabel({
        category: 'surat-pkwt',
        contractType: 'PKWTT',
      }),
      'Perjanjian Kerja Waktu Tidak Tertentu (PKWTT)',
    );
    assert.equal(
      resolveEsignDocumentTypeLabel({
        documentLabel: 'Formulir Dispensasi Karyawan',
      }),
      'Formulir Dispensasi Karyawan',
    );
    assert.equal(
      buildEsignAutoDescription({
        documentLabel: 'Formulir Dispensasi Karyawan',
        documentNumber: '055/DISP/XII/2026',
        employeeName: 'Katoni',
      }),
      'Tanda tangan ini ditujukan dan hanya berlaku untuk Formulir Dispensasi Karyawan Nomor 055/DISP/XII/2026 atas nama Katoni.',
    );
  });
});

describe('esign status, formatting, and employee lookup helpers', () => {
  it('evaluates valid, expired, not-yet-valid, and indefinite PKWTT statuses', () => {
    assert.equal(
      evaluateEsignStatus(
        { created_at: '2026-12-01', expires_at: '2027-11-30' },
        '2026-12-27',
      ),
      'valid',
    );
    assert.equal(
      evaluateEsignStatus(
        { created_at: '2025-01-01', expires_at: '2025-12-31' },
        '2026-12-27',
      ),
      'expired',
    );
    assert.equal(
      evaluateEsignStatus(
        { created_at: '2027-01-01', expires_at: '2027-12-31' },
        '2026-12-27',
      ),
      'not-yet-valid',
    );
    assert.equal(
      evaluateEsignStatus(
        { created_at: '2026-12-01', expires_at: ESIGN_INDEFINITE_EXPIRY_DATE },
        '2035-05-01',
      ),
      'valid',
    );
  });

  it('formats labels and adds years accurately', () => {
    assert.equal(
      formatEsignExpiryLabel(ESIGN_INDEFINITE_EXPIRY_DATE),
      'Selama masa kerja (PKWTT)',
    );
    assert.match(formatEsignCreatedLabel('2026-12-01'), /2026/);
    assert.equal(addYearsToDateOnly('2026-12-01', 1), '2027-12-01');
  });

  it('resolves employees dynamically by employeeCode or internal id', () => {
    assert.equal(
      resolveEmployeeByEsignId('151260020', SAMPLE_EMPLOYEES)?.fullName,
      'Maria Dini Prasetio',
    );
    assert.equal(
      resolveEmployeeByEsignId('emp-uuid-2', SAMPLE_EMPLOYEES)?.employeeCode,
      '151160007',
    );
    assert.equal(resolveEmployeeByEsignId('999999999', SAMPLE_EMPLOYEES), null);
  });
});

describe('esign-verify-seed.json schema integrity', () => {
  it('stores strictly the 7 required SQL columns and valid 12-char tokens', () => {
    const seedPath = path.resolve(process.cwd(), 'src/data/json/esign-verify-seed.json');
    const raw = JSON.parse(fs.readFileSync(seedPath, 'utf-8'));
    const parsed = esignStoreFileSchema.parse(raw);

    assert.ok(parsed.items.length >= 3);
    const expectedKeys = [
      'created_at',
      'description',
      'document_type',
      'employee_id',
      'expires_at',
      'id',
      'token',
    ];
    const tokenSet = new Set<string>();
    for (const item of raw.items as Array<Record<string, unknown>>) {
      assert.deepEqual(Object.keys(item).sort(), expectedKeys);
      assert.match(String(item.token), ESIGN_TOKEN_REGEX);
      assert.equal(tokenSet.has(String(item.token)), false);
      tokenSet.add(String(item.token));
    }
  });
});
