import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDispensasiApplicationProse,
  buildEmployeePermissionProse,
  resolveDispensasiEmployeeId,
} from './dispensasi-pdf-helpers';

test('resolveDispensasiEmployeeId memisahkan ID Karyawan dari gabungan kode/NIK dan tidak membocorkan NIK KTP', () => {
  assert.equal(resolveDispensasiEmployeeId('PMPI-010 / 3275011508920004'), 'PMPI-010');
  assert.equal(resolveDispensasiEmployeeId('PMPI-010'), 'PMPI-010');
  assert.equal(resolveDispensasiEmployeeId('3275011508920004'), '................................');
  assert.equal(
    resolveDispensasiEmployeeId('3275011508920004', {
      employeeCode: '150100042',
      nationalId: '3275011508920004',
    }),
    '150100042',
  );
});

test('buildDispensasiApplicationProse menyusun surat permohonan Lupa Absen tanpa kartu kotak', () => {
  const model = buildDispensasiApplicationProse({
    request: {
      id: 'la-1',
      documentNumber: 'PMPI-LPA-20261215-001',
      schemaVersion: 3,
      category: 'lupa-absen',
      status: 'submitted-locally',
      requestDate: '2026-12-15',
      createdAt: '2026-12-15T08:00:00.000Z',
      updatedAt: '2026-12-15T08:00:00.000Z',
      employee: {
        fullName: 'BUDI SANTOSO',
        employeeNumber: 'PMPI-010 / 3275011508920004',
        department: 'Operasional',
        position: 'Staff Operasional',
      },
      details: {
        typeCode: 'LUPA_ABSEN_MASUK',
        date: '2026-12-11',
        actualInTime: '08:00',
        witnessName: 'SITI RAHMA',
        reason: 'Terburu-buru menghadiri briefing pagi di gudang.',
      },
    },
    subtypeLabel: 'Lupa Absen Masuk',
  });

  assert.equal(model.introLine, 'Saya yang bertanda tangan di bawah ini :');
  assert.deepEqual(model.identityRows, [
    { label: 'Nama Lengkap', value: 'Budi Santoso', bold: true },
    { label: 'ID Karyawan', value: 'PMPI-010' },
    { label: 'Departemen', value: 'Operasional' },
    { label: 'Jabatan', value: 'Staff Operasional' },
  ]);
  assert.equal(
    model.applicationParagraph,
    'Dengan ini ingin mengajukan permohonan dispensasi presensi atas **Tidak Melakukan Presensi Masuk** pada Hari **Jumat**, Tanggal **11 Desember 2026** dengan jam masuk aktual tercatat pukul **08:00 WIB**.',
  );
  assert.equal(model.reasonLabel, 'Hal Tersebut Terjadi Karena');
  assert.equal(model.reasonValue, 'Terburu-buru menghadiri briefing pagi di gudang.');
  assert.deepEqual(model.extraDetails, [
    { label: 'Saksi yang Mengetahui', value: 'Siti Rahma' },
  ]);
  assert.equal(model.tembusanText, '');
  assert.ok(model.closingParagraph.startsWith('Dengan demikian saya mengajukan permohonan'));
});

test('buildDispensasiApplicationProse menyusun surat permohonan Dispensasi Karyawan kurang dari 1 hari termasuk opsi Tidak Bisa Absensi', () => {
  const terlambat = buildDispensasiApplicationProse({
    request: {
      id: 'disp-1',
      documentNumber: 'PMPI-DSP-20261215-002',
      schemaVersion: 3,
      category: 'dispensasi-karyawan',
      status: 'submitted-locally',
      requestDate: '2026-12-15',
      createdAt: '2026-12-15T08:00:00.000Z',
      updatedAt: '2026-12-15T08:00:00.000Z',
      employee: {
        fullName: 'RINA KURNIA',
        employeeNumber: 'PMPI-021',
        department: 'Finance',
        position: 'Accounting Staff',
      },
      details: {
        typeCode: 'DISPENSASI_TERLAMBAT_DATANG',
        date: '2026-12-15',
        actualInTime: '09:15',
        witnessName: 'ANDI WIJAYA',
        attachmentNote: 'Foto bukti kendala kendaraan terlampir',
        reason: 'Ban motor bocor dalam perjalanan ke kantor.',
      },
    },
    subtypeLabel: 'Terlambat Datang',
  });

  assert.equal(
    terlambat.applicationParagraph,
    'Dengan ini ingin mengajukan permohonan dispensasi presensi atas **Keterlambatan Masuk Kerja (Terlambat Datang)** pada Hari **Selasa**, Tanggal **15 Desember 2026** dengan jam masuk aktual tercatat pukul **09:15 WIB**.',
  );
  assert.deepEqual(terlambat.extraDetails, [
    { label: 'Saksi yang Mengetahui', value: 'Andi Wijaya' },
    { label: 'Dokumen Pendukung', value: 'Foto bukti kendala kendaraan terlampir' },
  ]);
  assert.equal(terlambat.tembusanText, '');

  const pulangCepat = buildDispensasiApplicationProse({
    request: {
      id: 'disp-2',
      documentNumber: 'PMPI-DSP-20261215-003',
      schemaVersion: 3,
      category: 'dispensasi-karyawan',
      status: 'submitted-locally',
      requestDate: '2026-12-15',
      createdAt: '2026-12-15T08:00:00.000Z',
      updatedAt: '2026-12-15T08:00:00.000Z',
      employee: {
        fullName: 'RINA KURNIA',
        employeeNumber: 'PMPI-021',
        department: 'Finance',
        position: 'Accounting Staff',
      },
      details: {
        typeCode: 'DISPENSASI_PULANG_CEPAT',
        date: '2026-12-15',
        actualOutTime: '14:30',
        reason: 'Harus menjemput keluarga di rumah sakit.',
      },
    },
    subtypeLabel: 'Pulang Lebih Cepat',
  });

  assert.equal(
    pulangCepat.applicationParagraph,
    'Dengan ini ingin mengajukan permohonan dispensasi presensi atas **Kepulangan Lebih Awal (Pulang Lebih Cepat)** pada Hari **Selasa**, Tanggal **15 Desember 2026** dengan jam pulang aktual tercatat pukul **14:30 WIB**.',
  );

  const lupaAbsen = buildDispensasiApplicationProse({
    request: {
      id: 'disp-3',
      documentNumber: 'PMPI-DSP-20261215-004',
      schemaVersion: 3,
      category: 'dispensasi-karyawan',
      status: 'submitted-locally',
      requestDate: '2026-12-15',
      createdAt: '2026-12-15T08:00:00.000Z',
      updatedAt: '2026-12-15T08:00:00.000Z',
      employee: {
        fullName: 'RINA KURNIA',
        employeeNumber: 'PMPI-021',
        department: 'Finance',
        position: 'Accounting Staff',
      },
      details: {
        typeCode: 'DISPENSASI_LUPA_ABSEN',
        date: '2026-12-15',
        actualInTime: '08:00',
        actualOutTime: '17:00',
        reason: 'Lupa tap mesin absensi saat masuk kerja.',
      },
    },
    subtypeLabel: 'Lupa Absensi',
  });

  assert.equal(
    lupaAbsen.applicationParagraph,
    'Dengan ini ingin mengajukan permohonan dispensasi presensi atas **Tidak Melakukan Presensi Masuk dan Pulang** pada Hari **Selasa**, Tanggal **15 Desember 2026** dengan jam masuk aktual tercatat pukul **08:00 WIB** dan jam pulang aktual tercatat pukul **17:00 WIB**.',
  );

  const tidakBisaAbsen = buildDispensasiApplicationProse({
    request: {
      id: 'disp-4',
      documentNumber: 'PMPI-DSP-20261215-005',
      schemaVersion: 3,
      category: 'dispensasi-karyawan',
      status: 'submitted-locally',
      requestDate: '2026-12-15',
      createdAt: '2026-12-15T08:00:00.000Z',
      updatedAt: '2026-12-15T08:00:00.000Z',
      employee: {
        fullName: 'RINA KURNIA',
        employeeNumber: 'PMPI-021',
        department: 'Finance',
        position: 'Accounting Staff',
      },
      details: {
        typeCode: 'DISPENSASI_TIDAK_BISA_ABSEN',
        date: '2026-12-15',
        actualInTime: '08:02',
        reason: 'Mesin fingerprint dan aplikasi presensi sedang gangguan server.',
      },
    },
    subtypeLabel: 'Tidak Bisa Absensi',
  });

  assert.equal(
    tidakBisaAbsen.applicationParagraph,
    'Dengan ini ingin mengajukan permohonan dispensasi presensi atas **Kendala Pencatatan Kehadiran (Tidak Bisa Absensi)** pada Hari **Selasa**, Tanggal **15 Desember 2026** dengan jam masuk aktual tercatat pukul **08:02 WIB**.',
  );

  const tidakBisaTanpaJam = buildDispensasiApplicationProse({
    request: {
      id: 'disp-5',
      documentNumber: 'PMPI-DSP-20261215-006',
      schemaVersion: 3,
      category: 'dispensasi-karyawan',
      status: 'submitted-locally',
      requestDate: '2026-12-15',
      createdAt: '2026-12-15T08:00:00.000Z',
      updatedAt: '2026-12-15T08:00:00.000Z',
      employee: {
        fullName: 'RINA KURNIA',
        employeeNumber: 'PMPI-021',
        department: 'Finance',
        position: 'Accounting Staff',
      },
      details: {
        typeCode: 'DISPENSASI_TIDAK_BISA_ABSEN',
        date: '2026-12-15',
        reason: 'Jari sedang perban sehingga tidak terbaca di mesin absensi.',
      },
    },
    subtypeLabel: 'Tidak Bisa Absensi',
  });

  assert.equal(
    tidakBisaTanpaJam.applicationParagraph,
    'Dengan ini ingin mengajukan permohonan dispensasi presensi atas **Kendala Pencatatan Kehadiran (Tidak Bisa Absensi)** pada Hari **Selasa**, Tanggal **15 Desember 2026**.',
  );
  assert.equal(
    tidakBisaTanpaJam.reasonValue,
    'Jari sedang perban sehingga tidak terbaca di mesin absensi.',
  );

  const lupaFullKosong = buildDispensasiApplicationProse({
    request: {
      id: 'disp-6',
      documentNumber: 'PMPI-DSP-20261215-007',
      schemaVersion: 3,
      category: 'dispensasi-karyawan',
      status: 'submitted-locally',
      requestDate: '2026-12-15',
      createdAt: '2026-12-15T08:00:00.000Z',
      updatedAt: '2026-12-15T08:00:00.000Z',
      employee: {
        fullName: 'RINA KURNIA',
        employeeNumber: 'PMPI-021',
        department: 'Finance',
        position: 'Accounting Staff',
      },
      details: {
        typeCode: 'DISPENSASI_LUPA_ABSEN',
        date: '2026-12-15',
        reason: 'Lupa absen masuk dan pulang karena kegiatan di luar kantor.',
      },
    },
    subtypeLabel: 'Lupa Absensi',
  });
  assert.equal(
    lupaFullKosong.applicationParagraph,
    'Dengan ini ingin mengajukan permohonan dispensasi presensi atas **Tidak Melakukan Presensi Masuk dan Pulang** pada Hari **Selasa**, Tanggal **15 Desember 2026**.',
  );

  const lupaMasukDenganPulang = buildDispensasiApplicationProse({
    request: {
      id: 'disp-7',
      documentNumber: 'PMPI-DSP-20261215-008',
      schemaVersion: 3,
      category: 'dispensasi-karyawan',
      status: 'submitted-locally',
      requestDate: '2026-12-15',
      createdAt: '2026-12-15T08:00:00.000Z',
      updatedAt: '2026-12-15T08:00:00.000Z',
      employee: {
        fullName: 'RINA KURNIA',
        employeeNumber: 'PMPI-021',
        department: 'Finance',
        position: 'Accounting Staff',
      },
      details: {
        typeCode: 'DISPENSASI_LUPA_ABSEN_MASUK',
        date: '2026-12-15',
        actualOutTime: '17:00',
        reason: 'Lupa tap absensi masuk pagi.',
      },
    },
    subtypeLabel: 'Lupa Absensi Masuk',
  });
  assert.equal(
    lupaMasukDenganPulang.applicationParagraph,
    'Dengan ini ingin mengajukan permohonan dispensasi presensi atas **Tidak Melakukan Presensi Masuk** pada Hari **Selasa**, Tanggal **15 Desember 2026** dengan jam pulang aktual tercatat pukul **17:00 WIB**.',
  );

  const lupaMasukKosong = buildDispensasiApplicationProse({
    request: {
      id: 'disp-8',
      documentNumber: 'PMPI-DSP-20261215-009',
      schemaVersion: 3,
      category: 'dispensasi-karyawan',
      status: 'submitted-locally',
      requestDate: '2026-12-15',
      createdAt: '2026-12-15T08:00:00.000Z',
      updatedAt: '2026-12-15T08:00:00.000Z',
      employee: {
        fullName: 'RINA KURNIA',
        employeeNumber: 'PMPI-021',
        department: 'Finance',
        position: 'Accounting Staff',
      },
      details: {
        typeCode: 'DISPENSASI_LUPA_ABSEN_MASUK',
        date: '2026-12-15',
        reason: 'Lupa tap absensi masuk pagi dan belum sempat rekap jam pulang.',
      },
    },
    subtypeLabel: 'Lupa Absensi Masuk',
  });
  assert.equal(
    lupaMasukKosong.applicationParagraph,
    'Dengan ini ingin mengajukan permohonan dispensasi presensi atas **Tidak Melakukan Presensi Masuk** pada Hari **Selasa**, Tanggal **15 Desember 2026** dengan jam pulang aktual tercatat pukul **......... WIB**.',
  );

  const lupaPulangDenganMasuk = buildDispensasiApplicationProse({
    request: {
      id: 'disp-9',
      documentNumber: 'PMPI-DSP-20261215-010',
      schemaVersion: 3,
      category: 'dispensasi-karyawan',
      status: 'submitted-locally',
      requestDate: '2026-12-15',
      createdAt: '2026-12-15T08:00:00.000Z',
      updatedAt: '2026-12-15T08:00:00.000Z',
      employee: {
        fullName: 'RINA KURNIA',
        employeeNumber: 'PMPI-021',
        department: 'Finance',
        position: 'Accounting Staff',
      },
      details: {
        typeCode: 'DISPENSASI_LUPA_ABSEN_PULANG',
        date: '2026-12-15',
        actualInTime: '08:00',
        reason: 'Lupa tap absensi pulang sore.',
      },
    },
    subtypeLabel: 'Lupa Absensi Pulang',
  });
  assert.equal(
    lupaPulangDenganMasuk.applicationParagraph,
    'Dengan ini ingin mengajukan permohonan dispensasi presensi atas **Tidak Melakukan Presensi Pulang** pada Hari **Selasa**, Tanggal **15 Desember 2026** dengan jam masuk aktual tercatat pukul **08:00 WIB**.',
  );

  const lupaPulangKosong = buildDispensasiApplicationProse({
    request: {
      id: 'disp-10',
      documentNumber: 'PMPI-DSP-20261215-011',
      schemaVersion: 3,
      category: 'dispensasi-karyawan',
      status: 'submitted-locally',
      requestDate: '2026-12-15',
      createdAt: '2026-12-15T08:00:00.000Z',
      updatedAt: '2026-12-15T08:00:00.000Z',
      employee: {
        fullName: 'RINA KURNIA',
        employeeNumber: 'PMPI-021',
        department: 'Finance',
        position: 'Accounting Staff',
      },
      details: {
        typeCode: 'DISPENSASI_LUPA_ABSEN_PULANG',
        date: '2026-12-15',
        reason: 'Lupa tap absensi pulang dan waktu masuk dikosongkan sementara.',
      },
    },
    subtypeLabel: 'Lupa Absensi Pulang',
  });
  assert.equal(
    lupaPulangKosong.applicationParagraph,
    'Dengan ini ingin mengajukan permohonan dispensasi presensi atas **Tidak Melakukan Presensi Pulang** pada Hari **Selasa**, Tanggal **15 Desember 2026** dengan jam masuk aktual tercatat pukul **......... WIB**.',
  );

  const manualKosong = buildDispensasiApplicationProse({
    request: {
      id: 'disp-11',
      documentNumber: 'PMPI-DSP-20261215-012',
      schemaVersion: 3,
      category: 'dispensasi-karyawan',
      status: 'submitted-locally',
      requestDate: '',
      createdAt: '2026-12-15T08:00:00.000Z',
      updatedAt: '2026-12-15T08:00:00.000Z',
      employee: {
        fullName: '',
        employeeNumber: '',
        department: '',
        position: '',
      },
      details: {
        typeCode: 'DISPENSASI_MANUAL',
        date: '',
        reason: '',
        blankDocumentDate: true,
      },
    },
    subtypeLabel: 'Versi Manual (Print Kosong — Masuk & Pulang)',
  });
  assert.equal(
    manualKosong.applicationParagraph,
    'Dengan ini ingin mengajukan permohonan dispensasi presensi atas **Tidak Melakukan Presensi ............................**, Pada Hari **................** Tanggal **........................** dengan jam aktual tercatat Masuk Pukul **.......................... WIB** & Pulang Pukul **.......................... WIB**.',
  );
  assert.equal(manualKosong.reasonValue, '........................................................................');

  const manualSinkron = buildDispensasiApplicationProse({
    request: {
      id: 'disp-12',
      documentNumber: 'PMPI-DSP-20261215-013',
      schemaVersion: 3,
      category: 'dispensasi-karyawan',
      status: 'submitted-locally',
      requestDate: '2026-12-15',
      createdAt: '2026-12-15T08:00:00.000Z',
      updatedAt: '2026-12-15T08:00:00.000Z',
      employee: {
        fullName: 'RINA KURNIA',
        employeeNumber: 'PMPI-021',
        department: 'Finance',
        position: 'Accounting Staff',
      },
      details: {
        typeCode: 'DISPENSASI_MANUAL',
        manualPresensiType: 'Masuk dan Pulang',
        date: '2026-12-15',
        actualInTime: '08:00',
        actualOutTime: '17:00',
        reason: 'Sinkronisasi presensi mesin dan lapangan.',
      },
    },
    subtypeLabel: 'Versi Manual (Print Kosong — Masuk & Pulang)',
  });
  assert.equal(
    manualSinkron.applicationParagraph,
    'Dengan ini ingin mengajukan permohonan dispensasi presensi atas **Tidak Melakukan Presensi Masuk dan Pulang**, Pada Hari **Selasa** Tanggal **15 Desember 2026** dengan jam aktual tercatat Masuk Pukul **08:00 WIB** & Pulang Pukul **17:00 WIB**.',
  );
  assert.equal(manualSinkron.reasonValue, 'Sinkronisasi presensi mesin dan lapangan.');
});

test('buildEmployeePermissionProse menyusun format standar untuk Izin Masuk Terlambat, Izin Keluar, Izin Sakit, Izin Tidak Masuk Kerja, dan Cuti', () => {
  const terlambat = buildEmployeePermissionProse({
    request: {
      id: 'it-1',
      documentNumber: 'PMPI-IT-20261215-001',
      schemaVersion: 3,
      category: 'izin-masuk-terlambat',
      status: 'submitted-locally',
      requestDate: '2026-12-15',
      createdAt: '2026-12-15T08:00:00.000Z',
      updatedAt: '2026-12-15T08:00:00.000Z',
      employee: {
        fullName: 'BUDI SANTOSO',
        employeeNumber: 'PMPI-010 / 3275011508920004',
        department: 'Operasional',
        position: 'Staff Operasional',
      },
      details: {
        typeCode: 'TERLAMBAT_MACET',
        date: '2026-12-12',
        arrivalTime: '09:30',
        reason: 'Macet di jalan tol.',
      },
    },
    subtypeLabel: 'Kendala Perjalanan',
  });

  assert.equal(terlambat.identityRows[1].label, 'ID Karyawan');
  assert.equal(terlambat.identityRows[1].value, 'PMPI-010');
  assert.ok(terlambat.applicationParagraph.includes('**Izin Masuk Terlambat**'));
  assert.ok(terlambat.applicationParagraph.includes('**09:30 WIB**'));
  assert.equal(terlambat.tembusanText, '');

  const keluar = buildEmployeePermissionProse({
    request: {
      id: 'ik-1',
      documentNumber: 'PMPI-IK-20261215-001',
      schemaVersion: 3,
      category: 'izin-keluar',
      status: 'submitted-locally',
      requestDate: '2026-12-15',
      createdAt: '2026-12-15T08:00:00.000Z',
      updatedAt: '2026-12-15T08:00:00.000Z',
      employee: {
        fullName: 'BUDI SANTOSO',
        employeeNumber: 'PMPI-010',
        department: 'Operasional',
        position: 'Staff Operasional',
      },
      details: {
        typeCode: 'KELUAR_SEMENTARA',
        date: '2026-12-12',
        startTime: '13:00',
        endTime: '15:00',
        durationMinutes: 120,
        destination: 'Kantor Pajak Sunter',
        reason: 'Pelaporan pajak perusahaan.',
      },
    },
    subtypeLabel: 'Izin Keluar Sementara',
  });

  assert.ok(keluar.applicationParagraph.includes('**Izin Keluar**'));
  assert.ok(keluar.applicationParagraph.includes('**13:00 WIB**'));
  assert.ok(keluar.applicationParagraph.includes('**15:00 WIB**'));
  assert.ok(keluar.applicationParagraph.includes('**Kantor Pajak Sunter**'));

  const sakit = buildEmployeePermissionProse({
    request: {
      id: 'is-1',
      documentNumber: 'PMPI-IS-20261215-001',
      schemaVersion: 3,
      category: 'izin-sakit',
      status: 'submitted-locally',
      requestDate: '2026-12-15',
      createdAt: '2026-12-15T08:00:00.000Z',
      updatedAt: '2026-12-15T08:00:00.000Z',
      employee: {
        fullName: 'BUDI SANTOSO',
        employeeNumber: 'PMPI-010',
        department: 'Operasional',
        position: 'Staff Operasional',
      },
      details: {
        typeCode: 'SAKIT_RAWAT_INAP',
        startDate: '2026-12-10',
        endDate: '2026-12-11',
        workingDays: 2,
        hasDoctorNote: true,
        isInpatient: true,
        reason: 'Demam tinggi.',
      },
    },
    subtypeLabel: 'Rawat Inap',
    izinSakitFlags: { hasDoctorNote: true, isInpatient: true },
  });

  assert.ok(sakit.applicationParagraph.includes('**Izin Sakit**'));
  assert.equal(sakit.extraDetails[0]?.label, 'Surat dokter');
  assert.equal(sakit.extraDetails[0]?.value, 'Ada');
  assert.equal(sakit.extraDetails[1]?.value, 'Ada (Rawat Inap)');

  const tidakMasuk = buildEmployeePermissionProse({
    request: {
      id: 'itmk-1',
      documentNumber: 'PMPI-ITMK-20261216-001',
      schemaVersion: 3,
      category: 'izin-tidak-masuk-kerja',
      status: 'submitted-locally',
      requestDate: '2026-12-16',
      createdAt: '2026-12-16T08:00:00.000Z',
      updatedAt: '2026-12-16T08:00:00.000Z',
      employee: {
        fullName: 'BUDI SANTOSO',
        employeeNumber: 'PMPI-010',
        department: 'Operasional',
        position: 'Staff Operasional',
      },
      details: {
        typeCode: 'IZIN_TIDAK_MASUK_MANUAL',
        date: '2026-12-16',
        reason: 'Urusan keluarga mendesak.',
      },
    },
    subtypeLabel: 'Alasan Manual (Isi Sendiri)',
  });
  assert.equal(tidakMasuk.applicationParagraph.includes('Isi Sendiri'), false);
  assert.ok(tidakMasuk.applicationParagraph.includes('**Izin Tidak Masuk Kerja** yang terjadi pada'));
});
