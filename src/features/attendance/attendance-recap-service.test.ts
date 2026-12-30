import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ATTENDANCE_ABSENCE_TYPES,
  ATTENDANCE_PRESENT_STATUS,
  ATTENDANCE_STATUS_OPTIONS,
} from '../../data/schemas/attendance-recap-schema';
import { buildDefaultDailyReportEntries } from '../documents/daily-report';
import { MemoryStorage } from '../../lib/storage';
import {
  applyAttendanceRecapToDailyReportEntries,
  buildAttendanceRecapCsv,
  buildAttendanceRosterRows,
  buildAttendanceStatusCardStats,
  calculateAttendanceRecapSummary,
  deleteAttendanceRecapByDate,
  filterAttendanceRecapRecords,
  filterAttendanceRosterRows,
  formatAttendanceNoteItemsText,
  formatAttendanceRecapTextSummary,
  formatAttendanceShortName,
  getAttendanceRecapByDate,
  isAttendancePresentStatus,
  loadAttendanceRecapStore,
  parseGeneralNotesToNoteItems,
  resolveInitialAttendanceNoteItems,
  sanitizeAttendanceNoteItems,
  upsertAttendanceRecapRecord,
  validateAttendanceRecapEntries,
} from './attendance-recap-service';

test('ATTENDANCE_ABSENCE_TYPES contains the exact 10 requested categories and status options start with Hadir', () => {
  assert.deepEqual([...ATTENDANCE_ABSENCE_TYPES], [
    'Cuti',
    'Sakit',
    'Izin Tidak Masuk',
    'Izin Masuk Terlambat',
    'Izin Pulang Cepat',
    'Masuk Terlambat',
    'Pulang Cepat',
    'Tidak Ada Absen Masuk',
    'Tidak Ada Absen Pulang',
    'Tanpa Keterangan',
  ]);
  assert.equal(ATTENDANCE_PRESENT_STATUS, 'Hadir');
  assert.deepEqual([...ATTENDANCE_STATUS_OPTIONS], ['Hadir', ...ATTENDANCE_ABSENCE_TYPES]);
});

test('buildAttendanceRosterRows defaults all active employees to Hadir and overlays saved exceptions', () => {
  const roster = [
    {
      id: 'e1',
      employeeCode: 'PMPI-001',
      fullName: 'Abdul Hakim',
      department: 'Sales',
      position: 'Staff',
    },
    {
      id: 'e2',
      employeeCode: 'PMPI-002',
      fullName: 'Fenti',
      department: 'Finance',
      position: 'Staff',
    },
  ];

  const merged = buildAttendanceRosterRows(roster, [
    {
      id: 'saved-1',
      employeeId: 'e2',
      employeeName: 'Fenti',
      absenceType: 'Masuk Terlambat',
      notes: '08.05 (5 Menit)',
    },
    {
      id: 'custom-1',
      employeeId: '',
      employeeName: 'Carsim',
      absenceType: 'Pengajuan Cuti Mendatang',
      notes: '26 Des 2026 (Acc)',
    },
  ]);

  assert.equal(merged.length, 3);
  assert.equal(merged[0]?.employeeName, 'Abdul Hakim');
  assert.equal(merged[0]?.absenceType, 'Hadir');
  assert.equal(merged[0]?.notes, '');
  assert.equal(merged[1]?.employeeName, 'Fenti');
  assert.equal(merged[1]?.absenceType, 'Masuk Terlambat');
  assert.equal(merged[1]?.notes, '08.05 (5 Menit)');
  assert.equal(merged[2]?.employeeName, 'Carsim');
  assert.equal(merged[2]?.absenceType, 'Pengajuan Cuti Mendatang');

  assert.equal(isAttendancePresentStatus('Hadir'), true);
  assert.equal(isAttendancePresentStatus('hadir'), true);
  assert.equal(isAttendancePresentStatus(''), true);
  assert.equal(isAttendancePresentStatus('Izin Tidak Masuk'), false);

  assert.equal(filterAttendanceRosterRows(merged, { mode: 'present' }).length, 1);
  assert.equal(filterAttendanceRosterRows(merged, { mode: 'exception' }).length, 2);
  assert.equal(filterAttendanceRosterRows(merged, { query: 'finance' })[0]?.employeeName, 'Fenti');
});

test('upsert, load, get, and delete attendance recap records in storage', () => {
  const storage = new MemoryStorage();

  const saved = upsertAttendanceRecapRecord(
    {
      date: '2026-12-26',
      entries: [
        {
          id: 'r1',
          employeeId: 'emp-1',
          employeeCode: 'PMPI-001',
          employeeName: 'Budi Santoso',
          department: 'Operasional',
          absenceType: 'Masuk Terlambat',
          notes: 'Datang pukul 08:25 WIB',
        },
        {
          id: 'r2',
          employeeId: '',
          employeeName: '   ',
          absenceType: '',
          notes: '',
        },
      ],
      generalNotes: 'Briefing pagi selesai, koordinasi lembur gudang.',
      updatedAt: '2026-12-26T02:00:00.000Z',
    },
    storage,
  );

  // Blank row should be stripped on save
  assert.equal(saved.entries.length, 1);
  assert.equal(saved.entries[0]?.employeeName, 'Budi Santoso');

  const fetched = getAttendanceRecapByDate('2026-12-26', storage);
  assert.ok(fetched);
  assert.equal(fetched.generalNotes, 'Briefing pagi selesai, koordinasi lembur gudang.');

  // Add second earlier date and ensure newest-first sorting
  upsertAttendanceRecapRecord(
    {
      date: '2026-12-25',
      entries: [],
      generalNotes: 'Libur bersama',
      updatedAt: '2026-12-25T02:00:00.000Z',
    },
    storage,
  );

  const store = loadAttendanceRecapStore(storage);
  assert.deepEqual(
    store.records.map((item) => item.date),
    ['2026-12-26', '2026-12-25'],
  );

  const remaining = deleteAttendanceRecapByDate('2026-12-26', storage);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0]?.date, '2026-12-25');
});

test('validateAttendanceRecapEntries catches incomplete non-empty rows', () => {
  const errors = validateAttendanceRecapEntries([
    {
      id: 'empty',
      employeeName: '',
      absenceType: '',
      notes: '',
    },
    {
      id: 'missing-type',
      employeeName: 'Siti Aminah',
      absenceType: '',
      notes: 'Sakit gigi',
    },
    {
      id: 'missing-name',
      employeeName: '',
      absenceType: 'Cuti',
      notes: '',
    },
    {
      id: 'valid',
      employeeName: 'Andi Wijaya',
      absenceType: 'Izin Tidak Masuk',
      notes: 'Urusan keluarga',
    },
  ]);

  assert.equal(errors.empty, undefined);
  assert.equal(errors.valid, undefined);
  assert.ok(errors['missing-type']?.absenceType);
  assert.ok(errors['missing-name']?.employeeName);
});

test('calculateAttendanceRecapSummary computes counts by type and estimated present accurately', () => {
  const summary = calculateAttendanceRecapSummary(
    [
      {
        id: '1',
        employeeId: 'e1',
        employeeName: 'A',
        absenceType: 'Cuti',
        notes: 'Cuti tahunan',
      },
      {
        id: '2',
        employeeId: 'e2',
        employeeName: 'B',
        absenceType: 'Izin Tidak Masuk',
        notes: 'Urusan keluarga',
      },
      {
        id: '2b',
        employeeId: 'e4',
        employeeName: 'D',
        absenceType: 'Sakit',
        notes: 'Surat dokter',
      },
      {
        id: '3',
        employeeId: 'e3',
        employeeName: 'C',
        absenceType: 'Masuk Terlambat',
        notes: '08:15',
      },
      {
        id: '4',
        employeeId: 'e3',
        employeeName: 'C',
        absenceType: 'Tidak Ada Absen Pulang',
        notes: 'Lupa tap',
      },
      {
        id: '5',
        employeeId: 'e5',
        employeeName: 'E',
        absenceType: 'Tanpa Keterangan',
        notes: 'Alpa',
      },
    ],
    20,
  );

  assert.equal(summary.totalEntries, 6);
  assert.equal(summary.uniqueEmployeesCount, 5);
  assert.equal(summary.izinCutiCount, 4);
  assert.equal(summary.lateCount, 1);
  assert.equal(summary.missingPunchCount, 1);
  // Full-day Izin/Sakit/Cuti/Tanpa Keterangan reduce estimated present count (20 - 4 = 16)
  assert.equal(summary.estimatedPresentCount, 16);
  assert.equal(summary.countsByType.Cuti, 1);
  assert.equal(summary.countsByType.Sakit, 1);
  assert.equal(summary.countsByType['Tanpa Keterangan'], 1);
  assert.equal(summary.countsByType['Masuk Terlambat'], 1);
});

test('filterAttendanceRecapRecords filters by query, absenceType, and month', () => {
  const records = [
    {
      date: '2026-12-26',
      entries: [
        {
          id: '1',
          employeeName: 'Budi Santoso',
          absenceType: 'Cuti',
          notes: 'Cuti tahunan',
        },
      ],
      generalNotes: 'Rekap akhir tahun',
      updatedAt: '2026-12-26T02:00:00.000Z',
    },
    {
      date: '2026-11-10',
      entries: [
        {
          id: '2',
          employeeName: 'Dewi Lestari',
          absenceType: 'Masuk Terlambat',
          notes: 'Macet tol',
        },
      ],
      generalNotes: 'Hari normal',
      updatedAt: '2026-11-10T02:00:00.000Z',
    },
  ];

  assert.equal(filterAttendanceRecapRecords(records, { month: '2026-12' }).length, 1);
  assert.equal(
    filterAttendanceRecapRecords(records, { absenceType: 'Masuk Terlambat' })[0]?.date,
    '2026-11-10',
  );
  assert.equal(
    filterAttendanceRecapRecords(records, { query: 'macet' })[0]?.date,
    '2026-11-10',
  );
  assert.equal(
    filterAttendanceRecapRecords(records, { query: 'akhir tahun' })[0]?.date,
    '2026-12-26',
  );
});

test('formatAttendanceRecapTextSummary outputs clean WhatsApp Daily Report format without hadir counts', () => {
  const text = formatAttendanceRecapTextSummary({
    date: '2026-12-24',
    entries: [
      {
        id: '0-hadir',
        employeeName: 'Abdul Hakim',
        department: 'Sales',
        absenceType: 'Hadir',
        notes: '',
      },
      {
        id: '1',
        employeeName: 'Fenti',
        department: 'Finance',
        absenceType: 'Masuk Terlambat',
        notes: '08.00 (3 Menit)',
      },
      {
        id: '2',
        employeeName: 'Suhadi',
        department: 'Gudang',
        absenceType: 'Masuk Terlambat',
        notes: '08.13 (13 Menit)',
      },
      {
        id: '3',
        employeeName: 'Chandra Liauw',
        absenceType: 'Cuti',
        notes: 'Cuti',
      },
      {
        id: '4',
        employeeName: 'Haddy',
        absenceType: 'Izin Tidak Masuk',
        notes: '',
      },
      {
        id: '5',
        employeeName: 'Carsim',
        absenceType: 'Pengajuan Cuti Mendatang',
        notes: '26, 28 Desember 2026 (Acc)',
      },
    ],
    generalNotes:
      '- Abdul Hakim Pengajuan Edit Checklock Untuk Presensi Pulang karna HP Mati di 23 Des 2026 (Form Belum Dibuat)\nKoordinasi pengiriman selesai.',
  });

  const expected = [
    '*DAILY REPORT*',
    '*24 DESEMBER 2026*',
    '----------------------------------',
    '*Cuti*',
    '1. Chandra Liauw : Cuti',
    '',
    '*Izin Tidak Masuk*',
    '1. Haddy',
    '',
    '*Masuk Terlambat*',
    '1. Fenti : 08.00 (3 Menit)',
    '2. Suhadi : 08.13 (13 Menit)',
    '',
    '*Pengajuan Cuti Mendatang*',
    '1. Carsim : 26, 28 Desember 2026 (Acc)',
    '',
    '*Catatan Lainnya*',
    '- Abdul Hakim Pengajuan Edit Checklock Untuk Presensi Pulang karna HP Mati di 23 Des 2026 (Form Belum Dibuat)',
    '- Koordinasi pengiriman selesai.',
  ].join('\n');

  assert.equal(text, expected);
  assert.doesNotMatch(text, /Estimasi hadir|Total Karyawan|Semua hadir|Nihil|Hadir/i);

  const emptyText = formatAttendanceRecapTextSummary({
    date: '2026-12-24',
    entries: [],
    generalNotes: '',
  });
  assert.equal(
    emptyText,
    ['*DAILY REPORT*', '*24 DESEMBER 2026*', '----------------------------------'].join('\n'),
  );

  const csv = buildAttendanceRecapCsv([
    {
      date: '2026-12-26',
      entries: [
        {
          id: '1',
          employeeCode: 'PMPI-010',
          employeeName: 'Rudi Hartono',
          department: 'Gudang',
          absenceType: 'Izin Pulang Cepat',
          notes: 'Izin pulang, jam 14:00',
        },
      ],
      generalNotes: 'Catatan',
      updatedAt: '2026-12-26T02:00:00.000Z',
    },
  ]);

  assert.match(csv, /"Izin pulang, jam 14:00"/);
  assert.match(csv, /PMPI-010/);
});

test('applyAttendanceRecapToDailyReportEntries maps absence groups into Daily Report rows', () => {
  const base = buildDefaultDailyReportEntries();
  const result = applyAttendanceRecapToDailyReportEntries(base, {
    date: '2026-12-26',
    entries: [
      {
        id: '1',
        employeeName: 'Budi',
        absenceType: 'Izin Tidak Masuk',
        notes: 'Keperluan keluarga',
      },
      {
        id: '1b',
        employeeName: 'Aldy',
        absenceType: 'Sakit',
        notes: 'Demam',
      },
      {
        id: '1c',
        employeeName: 'Rudi',
        absenceType: 'Izin Pulang Cepat',
        notes: 'Jam 15.00',
      },
      {
        id: '1d',
        employeeName: 'Deni',
        absenceType: 'Pulang Cepat',
        notes: 'Jam 15.30',
      },
      {
        id: '1e',
        employeeName: 'Eko',
        absenceType: 'Tanpa Keterangan',
        notes: 'Tidak ada kabar',
      },
      {
        id: '2',
        employeeName: 'Siti',
        absenceType: 'Izin Masuk Terlambat',
        notes: 'Ban bocor',
      },
      {
        id: '3',
        employeeName: 'Agus',
        absenceType: 'Tidak Ada Absen Masuk',
        notes: 'Belum tap finger',
      },
    ],
    generalNotes: 'Koordinasi lembur dan cetak 2 PKWT.',
    updatedAt: '2026-12-26T02:00:00.000Z',
  });

  const absRow = result.entries.find((e) => e.code === 'DLY_CEK_KETIDAKHADIRAN');
  const lateRow = result.entries.find((e) => e.code === 'DLY_CEK_KETERLAMBATAN');
  const missRow = result.entries.find((e) => e.code === 'DLY_VERIFIKASI_KETIDAKSESUAIAN');
  const reportRow = result.entries.find((e) => e.code === 'DLY_LAPORAN_HARIAN');

  assert.equal(absRow?.status, 'SELESAI');
  assert.match(absRow?.detail ?? '', /Budi \(Izin Tidak Masuk\)/);
  assert.match(absRow?.detail ?? '', /Aldy \(Sakit\)/);
  assert.match(absRow?.detail ?? '', /Rudi \(Izin Pulang Cepat\)/);
  assert.match(absRow?.detail ?? '', /Deni \(Pulang Cepat\)/);
  assert.match(absRow?.detail ?? '', /Eko \(Tanpa Keterangan\)/);
  assert.equal(lateRow?.status, 'SELESAI');
  assert.match(lateRow?.detail ?? '', /Siti \(Izin Masuk Terlambat\)/);
  assert.equal(missRow?.status, 'SELESAI');
  assert.match(missRow?.detail ?? '', /Agus \(Tidak Ada Absen Masuk\)/);
  assert.equal(reportRow?.detail, 'Koordinasi lembur dan cetak 2 PKWT.');
  assert.equal(result.summaryText, 'Koordinasi lembur dan cetak 2 PKWT.');
});

test('formatAttendanceShortName limits employee names to at most 2 words', () => {
  assert.equal(formatAttendanceShortName(''), '');
  assert.equal(formatAttendanceShortName('   '), '');
  assert.equal(formatAttendanceShortName('Fenti'), 'Fenti');
  assert.equal(formatAttendanceShortName('Abdul Hakim'), 'Abdul Hakim');
  assert.equal(formatAttendanceShortName('Winda Saftri Yandi'), 'Winda Saftri');
  assert.equal(
    formatAttendanceShortName('  Moch.   Rizki   Pratama  Putra  '),
    'Moch. Rizki',
  );
});

test('custom and per-employee noteItems parse legacy text, persist, and format cleanly', () => {
  const legacyParsed = parseGeneralNotesToNoteItems(
    '- Koordinasi lembur gudang\n• Server absensi normal\n  ',
  );
  assert.equal(legacyParsed.length, 2);
  assert.equal(legacyParsed[0]?.kind, 'custom');
  assert.equal(legacyParsed[0]?.content, 'Koordinasi lembur gudang');
  assert.equal(legacyParsed[1]?.content, 'Server absensi normal');

  const resolvedLegacy = resolveInitialAttendanceNoteItems({
    generalNotes: '- Info penting',
    noteItems: [],
  });
  assert.equal(resolvedLegacy.length, 1);
  assert.equal(resolvedLegacy[0]?.content, 'Info penting');

  const cleaned = sanitizeAttendanceNoteItems([
    { id: 'n1', kind: 'custom', content: '  Briefing pagi selesai  ' },
    { id: 'n2', kind: 'employee', employeeName: 'Abdul Hakim', content: 'Pengajuan edit checklock' },
    { id: 'n3', kind: 'employee', employeeName: 'Fenti', content: '   ' },
  ]);
  assert.equal(cleaned.length, 2);

  assert.equal(
    formatAttendanceNoteItemsText(cleaned),
    'Briefing pagi selesai\nAbdul Hakim : Pengajuan edit checklock',
  );

  const storage = new MemoryStorage();
  const saved = upsertAttendanceRecapRecord(
    {
      date: '2026-12-27',
      entries: [],
      generalNotes: '',
      noteItems: cleaned,
      updatedAt: '2026-12-27T02:00:00.000Z',
    },
    storage,
  );
  assert.equal(saved.noteItems?.length, 2);
  assert.equal(
    saved.generalNotes,
    'Briefing pagi selesai\nAbdul Hakim : Pengajuan edit checklock',
  );

  const waText = formatAttendanceRecapTextSummary({
    date: '2026-12-27',
    entries: [],
    generalNotes: '',
    noteItems: saved.noteItems,
  });
  assert.equal(
    waText,
    [
      '*DAILY REPORT*',
      '*27 DESEMBER 2026*',
      '----------------------------------',
      '*Catatan Lainnya*',
      '- Briefing pagi selesai',
      '- Abdul Hakim : Pengajuan edit checklock',
    ].join('\n'),
  );
});

test('buildAttendanceStatusCardStats assigns green/red/orange tones exactly and normalizes legacy Izin', () => {
  const cards = buildAttendanceStatusCardStats(
    [
      { id: '1', employeeName: 'Budi', absenceType: 'Izin', notes: 'Keperluan keluarga' },
      { id: '2', employeeName: 'Ani', absenceType: 'Cuti', notes: 'Tahunan' },
      { id: '3', employeeName: 'Siti', absenceType: 'Sakit', notes: 'Demam' },
      { id: '4', employeeName: 'Deni', absenceType: 'Tanpa Keterangan', notes: '' },
      { id: '5', employeeName: 'Eko', absenceType: 'Masuk Terlambat', notes: '08.10' },
    ],
    5,
  );
  const byLabel = new Map(cards.map((c) => [c.label, c]));
  assert.deepEqual(
    cards.map((c) => c.label),
    [
      'Total Karyawan',
      'Hadir',
      'Cuti',
      'Sakit',
      'Masuk Terlambat',
      'Pulang Cepat',
      'Izin Masuk Terlambat',
      'Izin Pulang Cepat',
      'Tidak Ada Absen Masuk',
      'Tidak Ada Absen Pulang',
      'Izin Tidak Masuk',
      'Tanpa Keterangan',
    ],
  );
  assert.equal(byLabel.get('Total Karyawan')?.tone, 'total');
  assert.equal(byLabel.get('Hadir')?.tone, 'green');
  assert.equal(byLabel.get('Cuti')?.tone, 'green');
  assert.equal(byLabel.get('Sakit')?.tone, 'green');
  assert.equal(byLabel.get('Izin Tidak Masuk')?.tone, 'red');
  assert.equal(byLabel.get('Izin Tidak Masuk')?.count, 1);
  assert.equal(byLabel.get('Tanpa Keterangan')?.tone, 'red');
  assert.equal(byLabel.get('Izin Masuk Terlambat')?.tone, 'orange');
  assert.equal(byLabel.get('Izin Pulang Cepat')?.tone, 'orange');
  assert.equal(byLabel.get('Masuk Terlambat')?.tone, 'orange');
  assert.equal(byLabel.get('Pulang Cepat')?.tone, 'orange');
  assert.equal(byLabel.get('Tidak Ada Absen Masuk')?.tone, 'orange');
  assert.equal(byLabel.get('Tidak Ada Absen Pulang')?.tone, 'orange');
});
