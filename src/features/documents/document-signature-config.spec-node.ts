import assert from 'node:assert/strict';
import test from 'node:test';
import {
  countPlannedSigners,
  getDocumentSignatureDefaults,
  resolveAdditionalSignatureColumns,
  resolveCityDateAlignment,
  resolveCombinedSignatureColumns,
} from './document-signature-config';

test('resolveCityDateAlignment memilih left untuk 1 TTD, center untuk 2 TTD, right untuk 3+ TTD', () => {
  assert.equal(resolveCityDateAlignment(0), 'left');
  assert.equal(resolveCityDateAlignment(1), 'left');
  assert.equal(resolveCityDateAlignment(2), 'center');
  assert.equal(resolveCityDateAlignment(3), 'right');
  assert.equal(resolveCityDateAlignment(4), 'right');
});

test('getDocumentSignatureDefaults mengembalikan konfigurasi bawaan yang tepat per kategori', () => {
  const cuti = getDocumentSignatureDefaults('permohonan-cuti');
  assert.equal(cuti.supportsSignatureSeekbar, true);
  assert.equal(cuti.defaultIncludeApprover, true);
  assert.equal(cuti.defaultIncludeAck, false);

  const sp = getDocumentSignatureDefaults('surat-peringatan');
  assert.equal(sp.defaultIncludeApprover, true);
  assert.equal(sp.defaultIncludeAck, true);

  const suratUmum = getDocumentSignatureDefaults('surat-umum');
  assert.equal(suratUmum.supportsSignatureSeekbar, true);
  assert.equal(suratUmum.defaultIncludeApprover, false);
  assert.equal(suratUmum.defaultIncludeAck, false);

  const checklist = getDocumentSignatureDefaults('form-checklist');
  assert.equal(checklist.supportsSignatureSeekbar, false);
});

test('resolveCombinedSignatureColumns mendukung penonaktifan TTD atasan menjadi 1 TTD rata kiri', () => {
  const res = resolveCombinedSignatureColumns({
    category: 'permohonan-cuti',
    primaryColumns: [
      {
        key: 'primary',
        header: 'Pemohon,',
        roleTitle: 'Staff Operasional',
        signerName: 'Budi Santoso',
      },
    ],
    signatureConfig: {
      includeApproverSignature: false,
      includeAckSignature: false,
    },
    approverFallbackName: 'Hendra Gunawan',
  });

  assert.equal(res.columns.length, 1);
  assert.equal(res.cityDateAlignment, 'left');
  assert.equal(res.columns[0].signerName, 'Budi Santoso');
});

test('resolveCombinedSignatureColumns mendukung custom Menyetujui & Mengetahui pada Dokumen Umum', () => {
  const res = resolveCombinedSignatureColumns({
    category: 'dispensasi-karyawan',
    primaryColumns: [
      {
        key: 'primary',
        header: 'Pemohon,',
        roleTitle: 'Admin',
        signerName: 'Rina',
      },
    ],
    signatureConfig: {
      includeApproverSignature: true,
      approverLabel: 'Disetujui oleh,',
      approverTitle: 'Head Of Ops',
      approverName: 'budi santoso',
      includeAckSignature: true,
      ackLabel: 'Mengetahui,',
      ackTitle: 'HRGA SPV',
      ackName: 'MARIA DINI PRASETIO',
    },
  });

  assert.equal(res.columns.length, 3);
  assert.equal(res.cityDateAlignment, 'right');
  assert.equal(res.columns[1].header, 'Disetujui oleh,');
  assert.equal(res.columns[1].roleTitle, 'Head Of Ops');
  assert.equal(res.columns[1].signerName, 'Budi Santoso');
  assert.equal(res.columns[2].header, 'Mengetahui,');
  assert.equal(res.columns[2].roleTitle, 'HRGA SPV');
  assert.equal(res.columns[2].signerName, 'Maria Dini Prasetio');
});

test('resolveAdditionalSignatureColumns dan countPlannedSigners menghitung penandatangan pada kontrak & surat-perintah', () => {
  const cmd3 = countPlannedSigners('surat-perintah');
  assert.deepEqual(cmd3, { count: 3, alignment: 'right' });

  const cmd2 = countPlannedSigners('surat-perintah', {
    includeApproverSignature: false,
    includeAckSignature: true,
  });
  assert.deepEqual(cmd2, { count: 2, alignment: 'center' });

  const cmd1 = countPlannedSigners('surat-perintah', {
    includeApproverSignature: false,
    includeAckSignature: false,
  });
  assert.deepEqual(cmd1, { count: 1, alignment: 'left' });

  const pkwtDefault = countPlannedSigners('surat-pkwt');
  assert.deepEqual(pkwtDefault, { count: 2, alignment: 'center' });

  const pkwtExtra = resolveAdditionalSignatureColumns({
    category: 'surat-pkwt',
    signatureConfig: {
      includeAckSignature: true,
      ackName: 'Andi Wijaya',
      ackTitle: 'Director',
    },
  });
  assert.equal(pkwtExtra.orderedAdditionalColumns.length, 1);
  assert.equal(pkwtExtra.orderedAdditionalColumns[0].signerName, 'Andi Wijaya');
});

test('resolveAdditionalSignatureColumns memakai jabatan atasan langsung sebenarnya dan tidak menulis literal Atasan Langsung', () => {
  const withSupervisorRole = resolveCombinedSignatureColumns({
    category: 'permohonan-cuti',
    primaryColumns: [{ key: 'primary', header: 'Pemohon,', roleTitle: 'Admin FAT', signerName: 'Rina' }],
    approverFallbackName: 'Budi Santoso',
    approverFallbackTitle: 'Finance Manager',
  });
  assert.equal(withSupervisorRole.columns[1].header, 'Menyetujui,');
  assert.equal(withSupervisorRole.columns[1].roleTitle, 'Finance Manager');
  assert.equal(withSupervisorRole.columns[1].signerName, 'Budi Santoso');

  const withoutSupervisorRole = resolveCombinedSignatureColumns({
    category: 'permohonan-cuti',
    primaryColumns: [{ key: 'primary', header: 'Pemohon,', roleTitle: 'Direktur', signerName: 'Andi' }],
  });
  assert.equal(withoutSupervisorRole.columns[1].header, 'Menyetujui,');
  assert.equal(withoutSupervisorRole.columns[1].roleTitle, undefined);
});
