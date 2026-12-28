import assert from 'node:assert/strict';
import test from 'node:test';
import { abbreviateFinanceDepartmentForPdf } from './pdf-text-abbreviations';

test('abbreviateFinanceDepartmentForPdf shortens Finance, Accounting & Tax variants to F.A.T', () => {
  const cases: Array<[string, string]> = [
    ['Finance, Accounting & Tax', 'F.A.T'],
    ['FINANCE, ACCOUNTING & TAX', 'F.A.T'],
    ['finance, accounting & tax', 'F.A.T'],
    ['Finance,Accounting&Tax', 'F.A.T'],
    ['Finance, Accounting, & Tax', 'F.A.T'],
    ['Finance, Accounting and Tax', 'F.A.T'],
    ['Finance, Accounting, and Tax', 'F.A.T'],
    ['Finance, Accounting dan Tax', 'F.A.T'],
    ['Finance, Accounting, dan Tax', 'F.A.T'],
    ['Finance, Accounting & TAX', 'F.A.T'],
    ['Finance Accounting & Tax', 'F.A.T'],
    ['Finance Accounting and Tax', 'F.A.T'],
    ['Finance Accounting Tax', 'F.A.T'],
    ['Finance, Accounting, Tax', 'F.A.T'],
    ['Finance, Accounting & Tax Manager', 'F.A.T Manager'],
    ['FINANCE, ACCOUNTING & TAX MANAGER', 'F.A.T MANAGER'],
    ['Admin Finance Accounting Tax', 'Admin F.A.T'],
    ['Departemen Finance, Accounting & Tax.', 'Departemen F.A.T.'],
    ['**Finance, Accounting & Tax**', '**F.A.T**'],
    ['- Finance, Accounting & Tax', '- F.A.T'],
    ['', ''],
  ];

  for (const [input, expected] of cases) {
    assert.equal(abbreviateFinanceDepartmentForPdf(input), expected, `input="${input}"`);
  }
});

test('abbreviateFinanceDepartmentForPdf preserves unrelated Finance labels and partial words', () => {
  const unchanged = [
    'Finance',
    'FINANCE',
    'Finance Staff',
    'Finance SPV',
    'Finance Manager',
    'Finance & Accounting Staff',
    'FAT Manager',
    'F.A.T',
    'Finance, Accounting & Taxation',
    'Microfinance, Accounting & Tax',
    'HRGA Departemen',
  ];

  for (const input of unchanged) {
    assert.equal(abbreviateFinanceDepartmentForPdf(input), input, `input="${input}"`);
  }
});
