import assert from 'node:assert/strict';
import test from 'node:test';
import {
  appendTembusanRecipient,
  buildTembusanRoleComboboxOptions,
  formatTembusanRoleRecipient,
  getSupervisorOrAboveRoles,
  hydrateTembusanRows,
  isSupervisorLevelOrAboveRole,
  parseTembusanItems,
  resolveEffectiveTembusanLines,
  serializeTembusanRows,
  supportsCustomTembusan,
} from './document-tembusan';

test('parseTembusanItems memecah baris baru menjadi poin bersih tanpa bold atau header duplikat', () => {
  const parsed = parseTembusanItems(
    'Tembusan :\n**Direksi PT PMPI**\nHRGA Departemen\n\n- Finance\n',
  );
  assert.deepEqual(parsed, ['Direksi PT PMPI', 'HRGA Departemen', '- Finance']);
});

test('appendTembusanRecipient menambah penerima tembusan ke bawah tanpa duplikasi', () => {
  const step1 = appendTembusanRecipient('HRGA Departemen', 'Direksi');
  assert.equal(step1, 'HRGA Departemen\nDireksi');

  const step2 = appendTembusanRecipient(step1, 'direksi');
  assert.equal(step2, 'HRGA Departemen\nDireksi');

  const step3 = appendTembusanRecipient(step2, 'Arsip HRGA');
  assert.equal(step3, 'HRGA Departemen\nDireksi\nArsip HRGA');
});

test('isSupervisorLevelOrAboveRole hanya menyertakan jabatan minimal setingkat SPV dan mengecualikan staf', () => {
  assert.equal(isSupervisorLevelOrAboveRole({ title: 'Direktur' }), true);
  assert.equal(isSupervisorLevelOrAboveRole({ title: 'HRGA SPV' }), true);
  assert.equal(isSupervisorLevelOrAboveRole({ title: 'Legal SPV' }), true);
  assert.equal(isSupervisorLevelOrAboveRole({ title: 'Sales Supervisor' }), true);
  assert.equal(
    isSupervisorLevelOrAboveRole({ title: 'Finance, Accounting & Tax Manager' }),
    true,
  );
  assert.equal(isSupervisorLevelOrAboveRole({ title: 'National Sales Manager' }), true);

  assert.equal(isSupervisorLevelOrAboveRole({ title: 'Personal Assistant' }), false);
  assert.equal(isSupervisorLevelOrAboveRole({ title: 'HR Personnel Staff' }), false);
  assert.equal(isSupervisorLevelOrAboveRole({ title: 'Admin FAT' }), false);
  assert.equal(isSupervisorLevelOrAboveRole({ title: 'Driver' }), false);
  assert.equal(isSupervisorLevelOrAboveRole({ title: 'Sales' }), false);
  assert.equal(isSupervisorLevelOrAboveRole({ title: 'Sales Modern Outlet' }), false);
});

test('formatTembusanRoleRecipient memformat jabatan menjadi "<Jabatan> Dept. <Departemen>"', () => {
  assert.equal(
    formatTembusanRoleRecipient({ title: 'HRGA SPV', department: 'HRGA' }),
    'HRGA SPV Dept. HRGA',
  );
  assert.equal(
    formatTembusanRoleRecipient({ title: 'Direktur', department: 'Direksi' }),
    'Direktur Dept. Direksi',
  );
  assert.equal(
    formatTembusanRoleRecipient({
      title: 'Finance SPV',
      department: 'Finance, Accounting & Tax',
    }),
    'Finance SPV Dept. Finance, Accounting & Tax',
  );
});

test('getSupervisorOrAboveRoles & buildTembusanRoleComboboxOptions menampilkan jabatan minimal SPV dari master jabatan tanpa nama karyawan', () => {
  const roles = getSupervisorOrAboveRoles();
  assert.equal(roles.length, 16);
  assert.ok(roles.every((role) => isSupervisorLevelOrAboveRole(role)));

  const options = buildTembusanRoleComboboxOptions({
    selectedRecipients: ['HRGA SPV Dept. HRGA', 'Arsip Khusus'],
    currentRowValue: 'Arsip Khusus',
  });

  assert.equal(options.length, 16);
  const hrgaOption = options.find((opt) => opt.value === 'HRGA SPV Dept. HRGA');
  assert.ok(hrgaOption);
  assert.equal(hrgaOption.label, 'HRGA SPV Dept. HRGA');
  assert.equal(hrgaOption.group, 'HRGA');
  assert.equal(hrgaOption.disabled, true);
  assert.equal(hrgaOption.trailingText, 'Sudah dipilih');

  const dirOption = options.find((opt) => opt.value === 'Direktur Dept. Direksi');
  assert.ok(dirOption);
  assert.equal(dirOption.disabled, false);

  // Pastikan opsi pada baris yang sedang memilih HRGA SPV Dept. HRGA tidak dianggap duplikat
  const editingRowOptions = buildTembusanRoleComboboxOptions({
    selectedRecipients: ['HRGA SPV Dept. HRGA'],
    currentRowValue: 'HRGA SPV Dept. HRGA',
  });
  assert.equal(
    editingRowOptions.find((opt) => opt.value === 'HRGA SPV Dept. HRGA')?.disabled,
    false,
  );
});

test('hydrateTembusanRows dan serializeTembusanRows menjaga 1 baris input per tembusan', () => {
  assert.deepEqual(hydrateTembusanRows(''), ['']);
  assert.deepEqual(hydrateTembusanRows('HRGA SPV Dept. HRGA\nArsip Unit'), [
    'HRGA SPV Dept. HRGA',
    'Arsip Unit',
  ]);
  assert.equal(
    serializeTembusanRows([' HRGA SPV Dept. HRGA ', '', 'Arsip Unit  ']),
    'HRGA SPV Dept. HRGA\nArsip Unit',
  );
  assert.equal(serializeTembusanRows(['', '   ']), '');
});

test('resolveEffectiveTembusanLines tidak memakai default HRGA Departemen untuk form izin dan hanya merender tembusan bila diisi eksplisit', () => {
  assert.deepEqual(
    resolveEffectiveTembusanLines({ category: 'permohonan-cuti' }),
    [],
  );

  assert.deepEqual(
    resolveEffectiveTembusanLines({
      category: 'permohonan-cuti',
      requestCcList: 'HRGA SPV Dept. HRGA\nDirektur Dept. Direksi\nArsip Unit',
    }),
    ['- HRGA SPV Dept. HRGA', '- Direktur Dept. Direksi', '- Arsip Unit'],
  );

  assert.deepEqual(
    resolveEffectiveTembusanLines({
      category: 'surat-perintah',
      requestCcList: 'Direktur Dept. Direksi\nHRGA SPV Dept. HRGA',
    }),
    ['- Direktur Dept. Direksi', '- HRGA SPV Dept. HRGA'],
  );

  assert.equal(supportsCustomTembusan('form-checklist'), false);
  assert.equal(supportsCustomTembusan('surat-pkwt'), false);
  assert.equal(supportsCustomTembusan('surat-offering'), false);
  assert.equal(supportsCustomTembusan('pakta-integritas'), false);
  assert.equal(supportsCustomTembusan('izin-sakit', true), false);
  assert.equal(supportsCustomTembusan('surat-teguran'), true);
  assert.deepEqual(
    resolveEffectiveTembusanLines({
      category: 'surat-pkwt',
      requestCcList: 'Direktur Dept. Direksi\nHRGA SPV Dept. HRGA',
    }),
    [],
  );
  assert.deepEqual(
    resolveEffectiveTembusanLines({
      category: 'surat-offering',
      requestCcList: 'Direktur Dept. Direksi\nHRGA SPV Dept. HRGA',
    }),
    [],
  );
  assert.deepEqual(
    resolveEffectiveTembusanLines({
      category: 'pakta-integritas',
      requestCcList: 'Direktur Dept. Direksi\nHRGA SPV Dept. HRGA',
    }),
    [],
  );
});
