import assert from 'node:assert/strict';
import test from 'node:test';
import {
  countPlannedSigners,
  getDocumentSignatureDefaults,
  resolveAdditionalSignatureColumns,
  resolveCityDateAlignment,
  resolveCombinedSignatureColumns,
  resolveDepartmentManagerTitle,
  resolveDispensasiApprover,
  resolveHrgaSpvSigner,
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
    category: 'izin-keluar',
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

  const dispensasi = resolveCombinedSignatureColumns({
    category: 'dispensasi-karyawan',
    primaryColumns: [
      {
        key: 'primary',
        header: 'Diajukan oleh,',
        signerName: 'Rina',
      },
    ],
  });
  assert.equal(dispensasi.columns.length, 3);
  assert.equal(dispensasi.columns[1].header, 'Menyetujui,');
  assert.equal(dispensasi.columns[1].roleTitle, 'Dept. Manager');
  assert.equal(dispensasi.columns[2].header, 'Mengetahui,');
  assert.equal(dispensasi.columns[2].roleTitle, 'HRGA SPV');

  const perintah = resolveCombinedSignatureColumns({
    category: 'surat-perintah',
    primaryColumns: [{ key: 'primary', header: 'Pemberi Tugas,', signerName: 'Budi' }],
  });
  assert.equal(perintah.columns.length, 3);
  assert.equal(perintah.columns[1].header, 'Menyetujui,');
  assert.equal(perintah.columns[2].header, 'Mengetahui,');
});

test('resolveHrgaSpvSigner mengembalikan nama dan jabatan HRGA SPV', () => {
  const hrga = resolveHrgaSpvSigner();
  assert.equal(hrga.roleCode, 'HRGA-SPV');
  assert.equal(hrga.title, 'HRGA SPV');
  assert.equal(hrga.name, 'Maria Dini Prasetio');
});

test('resolveDispensasiApprover dan resolveDepartmentManagerTitle mengikuti hierarki PMPI', () => {
  assert.equal(
    resolveDepartmentManagerTitle({
      department: 'Finance, Accounting & Tax',
      position: 'Tax Staff',
    }),
    'Finance, Accounting & Tax Manager',
  );
  assert.equal(
    resolveDispensasiApprover({
      department: 'Finance, Accounting & Tax',
      position: 'Tax Staff',
    })?.name,
    'Ery Rachmawati',
  );
  assert.equal(
    resolveDepartmentManagerTitle({
      department: 'Finance & Accounting',
      position: 'Admin FAT',
    }),
    'Finance, Accounting & Tax Manager',
  );
  assert.equal(
    resolveDepartmentManagerTitle({
      department: 'HRGA',
      position: 'HR Personnel Staff',
    }),
    'HRGA SPV',
  );
  assert.equal(
    resolveDispensasiApprover({
      department: 'HRGA',
      position: 'HR Personnel Staff',
    })?.name,
    'Maria Dini Prasetio',
  );
  assert.equal(
    resolveDispensasiApprover({
      department: 'HRGA',
      position: 'Janitor Helper',
    })?.title,
    'HRGA SPV',
  );
  assert.equal(
    resolveDispensasiApprover({
      department: 'HRGA',
      position: 'Janitor Helper',
    })?.name,
    'Maria Dini Prasetio',
  );
  assert.equal(
    resolveDispensasiApprover({
      department: 'HRGA',
      position: 'SPV HRGA',
    })?.title,
    'HRGA SPV',
  );
  assert.equal(
    resolveDispensasiApprover({
      department: 'HRGA',
      position: 'GA Staff',
    })?.name,
    'Maria Dini Prasetio',
  );
  assert.equal(
    resolveDepartmentManagerTitle({
      department: 'Personal Assistant',
      position: 'Personal Assistant',
    }),
    'Direktur',
  );
  assert.equal(
    resolveDispensasiApprover({
      department: 'Personal Assistant',
      position: 'Personal Assistant',
    })?.name,
    'Ferry Dwicahya Ksatria',
  );
  assert.equal(
    resolveDispensasiApprover({
      department: 'Sales',
      position: 'Sales Manager',
    })?.title,
    'Direktur',
  );
  assert.equal(
    resolveDispensasiApprover({
      department: 'Operation',
      position: 'Operations Manager',
    })?.title,
    'Direktur',
  );
  assert.equal(
    resolveDepartmentManagerTitle({
      department: 'Distribution Logistic',
      position: 'Helper',
    }),
    'Distribution Logistic Manager',
  );
  assert.equal(
    resolveDispensasiApprover({
      department: 'Distribution Logistic',
      position: 'Dislog Helper',
    })?.name,
    'Gopal',
  );
  assert.equal(
    resolveDispensasiApprover({
      department: 'Distribution Logistic',
      position: 'Helper',
    })?.name,
    'Gopal',
  );
  assert.equal(
    resolveDepartmentManagerTitle({
      department: 'IT',
      position: 'IT Staff',
    }),
    'Direktur',
  );
  assert.equal(
    resolveDepartmentManagerTitle({
      department: 'Operation',
      position: 'Admin Operation',
    }),
    'Operation Manager',
  );
  assert.equal(
    resolveDispensasiApprover({
      department: 'Operation',
      position: 'Admin Operation',
    })?.name,
    'Winda Safitri Yandi',
  );
  assert.equal(
    resolveDepartmentManagerTitle({
      department: 'Sales',
      position: 'Sales',
    }),
    'Sales Manager',
  );
  assert.equal(
    resolveDispensasiApprover({
      department: 'Sales',
      position: 'Sales Serang',
    })?.name,
    'Sakiya Tiratana',
  );
  assert.equal(
    resolveDispensasiApprover({
      department: 'Sales',
      position: 'Sales Bandung Barat',
    })?.title,
    'Sales Manager',
  );
  assert.equal(
    resolveDispensasiApprover({
      department: 'Sales',
      position: 'Sales Bandung Barat',
    })?.name,
    'Sakiya Tiratana',
  );
  assert.equal(resolveDepartmentManagerTitle({ department: '', position: '' }), undefined);
  assert.equal(resolveDispensasiApprover({ department: '', position: '' }), null);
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

  const pkwtExtraIgnored = resolveAdditionalSignatureColumns({
    category: 'surat-pkwt',
    signatureConfig: {
      includeApproverSignature: true,
      approverName: 'Budi Santoso',
      approverTitle: 'Director',
      includeAckSignature: true,
      ackName: 'Andi Wijaya',
      ackTitle: 'HRGA Manager',
    },
  });
  assert.equal(pkwtExtraIgnored.includeApprover, false);
  assert.equal(pkwtExtraIgnored.includeAck, false);
  assert.equal(pkwtExtraIgnored.orderedAdditionalColumns.length, 0);
  assert.deepEqual(
    countPlannedSigners('surat-pkwt', {
      includeApproverSignature: true,
      includeAckSignature: true,
    }),
    { count: 2, alignment: 'center' },
  );

  const offeringExtraIgnored = resolveAdditionalSignatureColumns({
    category: 'surat-offering',
    signatureConfig: {
      includeApproverSignature: true,
      approverName: 'Budi Santoso',
      approverTitle: 'Director',
      includeAckSignature: true,
      ackName: 'Andi Wijaya',
      ackTitle: 'HRGA Manager',
    },
  });
  assert.equal(offeringExtraIgnored.includeApprover, false);
  assert.equal(offeringExtraIgnored.includeAck, false);
  assert.equal(offeringExtraIgnored.orderedAdditionalColumns.length, 0);
  assert.deepEqual(
    countPlannedSigners('surat-offering', {
      includeApproverSignature: true,
      includeAckSignature: true,
    }),
    { count: 1, alignment: 'left' },
  );

  const paktaExtraIgnored = resolveAdditionalSignatureColumns({
    category: 'pakta-integritas',
    signatureConfig: {
      includeApproverSignature: true,
      approverName: 'Budi Santoso',
      approverTitle: 'Director',
      includeAckSignature: true,
      ackName: 'Andi Wijaya',
      ackTitle: 'HRGA Manager',
    },
  });
  assert.equal(paktaExtraIgnored.includeApprover, false);
  assert.equal(paktaExtraIgnored.includeAck, false);
  assert.equal(paktaExtraIgnored.orderedAdditionalColumns.length, 0);
  assert.deepEqual(
    countPlannedSigners('pakta-integritas', {
      includeApproverSignature: true,
      includeAckSignature: true,
    }),
    { count: 1, alignment: 'left' },
  );

  const pbExtra = resolveAdditionalSignatureColumns({
    category: 'pb-kompensasi',
    signatureConfig: {
      includeAckSignature: true,
      ackName: 'Andi Wijaya',
      ackTitle: 'Director',
    },
  });
  assert.equal(pbExtra.orderedAdditionalColumns.length, 1);
  assert.equal(pbExtra.orderedAdditionalColumns[0].signerName, 'Andi Wijaya');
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

test('explicit signatureAlignment overrides automatic alignment for city/date and signers', () => {
  assert.equal(resolveCityDateAlignment(1, 'right'), 'right');
  assert.equal(resolveCityDateAlignment(1, 'center'), 'center');
  assert.equal(resolveCityDateAlignment(2, 'left'), 'left');
  assert.equal(resolveCityDateAlignment(3, 'center'), 'center');

  const singleCentered = resolveCombinedSignatureColumns({
    category: 'surat-umum',
    primaryColumns: [{ key: 'primary', header: 'Hormat kami,', signerName: 'Maria' }],
    signatureConfig: { signatureAlignment: 'center' },
  });
  assert.equal(singleCentered.cityDateAlignment, 'center');

  const threeLeft = resolveCombinedSignatureColumns({
    category: 'surat-perintah',
    primaryColumns: [{ key: 'primary', header: 'Pemberi Tugas,', signerName: 'Budi' }],
    signatureConfig: {
      signatureAlignment: 'left',
      includeApproverSignature: true,
      includeAckSignature: true,
    },
  });
  assert.equal(threeLeft.columns.length, 3);
  assert.equal(threeLeft.cityDateAlignment, 'left');

  assert.deepEqual(
    countPlannedSigners('permohonan-cuti', { signatureAlignment: 'right' }),
    { count: 2, alignment: 'right' },
  );
  assert.deepEqual(
    countPlannedSigners('surat-umum', { signatureAlignment: 'center' }),
    { count: 1, alignment: 'center' },
  );
});
