import { test } from 'vitest';
import assert from 'node:assert/strict';
import { createElement, Fragment } from 'react';
import {
  extractOptionsFromChildren,
  filterComboboxOptions,
  findFirstEnabledIndex,
  findNextEnabledIndex,
  groupComboboxOptions,
  limitDisplayWords,
  resolveComboboxOptionsWithCustomEntry,
  resolveCustomValueOnCommit,
  type ComboboxOption,
} from './combobox-utils';

test('extractOptionsFromChildren parses option, optgroup, Fragment, and disabled placeholder', () => {
  const tree = createElement(
    Fragment,
    null,
    createElement('option', { value: '', disabled: true }, 'Pilih jenis dokumen'),
    createElement(
      'optgroup',
      { label: 'Jabatan HRGA' },
      createElement('option', { value: 'hr-staff' }, 'HR & Personnel Staff'),
    ),
    createElement('option', { value: 'manual' }, 'Lainnya (tulis manual)'),
  );

  const parsed = extractOptionsFromChildren(tree);
  assert.equal(parsed.placeholder, 'Pilih jenis dokumen');
  assert.equal(parsed.options.length, 2);
  assert.deepEqual(parsed.options[0], {
    value: 'hr-staff',
    label: 'HR & Personnel Staff',
    group: 'Jabatan HRGA',
    disabled: false,
  });
  assert.deepEqual(parsed.options[1], {
    value: 'manual',
    label: 'Lainnya (tulis manual)',
    group: undefined,
    disabled: false,
  });
});

test('extractOptionsFromChildren keeps non-disabled empty option as resettable choice', () => {
  const tree = createElement(
    Fragment,
    null,
    createElement('option', { value: '' }, 'Semua departemen'),
    createElement('option', { value: 'HRGA' }, 'HRGA'),
  );

  const parsed = extractOptionsFromChildren(tree);
  assert.equal(parsed.placeholder, 'Semua departemen');
  assert.equal(parsed.options.length, 2);
  assert.equal(parsed.options[0].value, '');
});

test('filterComboboxOptions matches tokens across label, trailingText, group, and keywords', () => {
  const options: ComboboxOption[] = [
    { value: '1', label: 'HR & Personnel Staff', group: 'Jabatan HRGA' },
    { value: '2', label: 'Warehouse Supervisor', group: 'Jabatan Logistik' },
    { value: '3', label: 'Jawa Barat', keywords: '32 bandung' },
    {
      value: '4',
      eyebrow: 'Supervisor Area 01',
      label: 'Budi Santoso',
      trailingText: '151260099',
    },
  ];

  assert.equal(filterComboboxOptions(options, '').length, 4);
  assert.deepEqual(
    filterComboboxOptions(options, 'hrga staff').map((o) => o.value),
    ['1'],
  );
  assert.deepEqual(
    filterComboboxOptions(options, 'bandung').map((o) => o.value),
    ['3'],
  );
  assert.deepEqual(
    filterComboboxOptions(options, '151260099').map((o) => o.value),
    ['4'],
  );
  assert.deepEqual(
    filterComboboxOptions(options, 'supervisor area').map((o) => o.value),
    ['4'],
  );
  assert.equal(filterComboboxOptions(options, 'tidak-ada').length, 0);
});

test('groupComboboxOptions preserves section ordering and flat indexes including trailing ungrouped items', () => {
  const options: ComboboxOption[] = [
    { value: 'all', label: 'Semua' },
    { value: 'a1', label: 'Staff A', group: 'Dept A' },
    { value: 'a2', label: 'Lead A', group: 'Dept A' },
    { value: 'b1', label: 'Staff B', group: 'Dept B' },
    { value: 'manual', label: 'Lainnya (manual)' },
  ];

  const sections = groupComboboxOptions(options);
  assert.equal(sections.length, 4);
  assert.equal(sections[0].group, null);
  assert.equal(sections[1].group, 'Dept A');
  assert.deepEqual(
    sections[1].items.map((item) => item.flatIndex),
    [1, 2],
  );
  assert.equal(sections[2].items[0].flatIndex, 3);
  assert.equal(sections[3].group, null);
  assert.equal(sections[3].items[0].flatIndex, 4);
});

test('findNextEnabledIndex skips disabled options and wraps cleanly', () => {
  const options: ComboboxOption[] = [
    { value: 'a', label: 'A', disabled: true },
    { value: 'b', label: 'B' },
    { value: 'c', label: 'C', disabled: true },
    { value: 'd', label: 'D' },
  ];

  assert.equal(findFirstEnabledIndex(options), 1);
  assert.equal(findNextEnabledIndex(options, 1, 1), 3);
  assert.equal(findNextEnabledIndex(options, 3, 1), 1);
  assert.equal(findNextEnabledIndex(options, 1, -1), 3);
});

test('resolveComboboxOptionsWithCustomEntry appends custom option with configurable prefix only when no exact match exists', () => {
  const base: ComboboxOption[] = [
    { value: '14 hari', label: '14 (empat belas) hari' },
    { value: '30 hari', label: '30 (tiga puluh) hari' },
  ];

  assert.equal(
    resolveComboboxOptionsWithCustomEntry(base, [], '45 hari', false).length,
    0,
  );
  assert.deepEqual(
    resolveComboboxOptionsWithCustomEntry(base, [], '45 hari', true),
    [{ value: '45 hari', label: 'Gunakan: "45 hari"', keywords: '45 hari' }],
  );
  assert.deepEqual(
    resolveComboboxOptionsWithCustomEntry(
      [{ value: 'HRGA', label: 'HRGA' }],
      [],
      'R&D',
      true,
      'Gunakan departemen baru',
    ),
    [{ value: 'R&D', label: 'Gunakan departemen baru: "R&D"', keywords: 'R&D' }],
  );
  assert.equal(
    resolveComboboxOptionsWithCustomEntry(base, [base[0]], '14 hari', true).length,
    1,
  );
});

test('resolveCustomValueOnCommit returns canonical option on exact match or trimmed custom value', () => {
  const base: ComboboxOption[] = [
    { value: 'HRGA', label: 'HRGA' },
    { value: 'IT Staff', label: 'IT Staff' },
  ];

  assert.equal(resolveCustomValueOnCommit(base, '  hrga ', false), null);
  assert.equal(resolveCustomValueOnCommit(base, '   ', true), null);
  assert.equal(resolveCustomValueOnCommit(base, ' hrga ', true), 'HRGA');
  assert.equal(
    resolveCustomValueOnCommit(base, '  QA Automation Engineer ', true),
    'QA Automation Engineer',
  );
});

test('limitDisplayWords caps employee display labels to 2 words and preserves suffixes', () => {
  assert.equal(limitDisplayWords('Maria Dini Prasetio'), 'Maria Dini');
  assert.equal(limitDisplayWords('Ferry Dwicahya Ksatria'), 'Ferry Dwicahya');
  assert.equal(limitDisplayWords('Muhammad Rizky Pratama Putra'), 'Muhammad Rizky');
  assert.equal(limitDisplayWords('Budi Santoso'), 'Budi Santoso');
  assert.equal(limitDisplayWords('Siti'), 'Siti');
  assert.equal(
    limitDisplayWords('Budi Santoso Pratama [Tidak Aktif]'),
    'Budi Santoso [Tidak Aktif]',
  );
  assert.equal(
    limitDisplayWords('Maria Dini Prasetio (data draf tersimpan)'),
    'Maria Dini (data draf tersimpan)',
  );
  assert.equal(limitDisplayWords('   '), '');
});

