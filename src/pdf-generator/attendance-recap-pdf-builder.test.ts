import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAttendanceStatusCardStats,
  formatAttendanceSectionCodeLabel,
  formatAttendanceSectionHeading,
  resolveAttendanceStatusCode,
} from '../features/attendance/attendance-recap-service';
import {
  buildAttendanceRecapPdf,
  resolveAttendanceRecapCellText,
  resolveAttendanceRecapNoteText,
  resolveAttendanceStatCardColors,
} from './attendance-recap-pdf-builder';

test('resolveAttendanceRecapCellText maps ID/Name and Department/Position stacks accurately', () => {
  assert.deepEqual(
    resolveAttendanceRecapCellText({
      employeeCode: ' 151160001 ',
      employeeName: ' Sumiati Sulaiman ',
      department: ' Finance, Accounting & Tax ',
      position: ' AR Staff ',
    }),
    {
      nameTop: '151160001',
      nameBottom: 'Sumiati Sulaiman',
      positionTop: 'Finance, Accounting & Tax',
      positionBottom: 'AR Staff',
    },
  );

  assert.deepEqual(
    resolveAttendanceRecapCellText({
      employeeCode: '',
      employeeName: 'Tamu Manual',
      department: '',
      position: '',
    }),
    {
      nameTop: '',
      nameBottom: 'Tamu Manual',
      positionTop: '',
      positionBottom: '—',
    },
  );
});

test('buildAttendanceRecapPdf builds a valid Portrait A4 PDF with logo, status sections, ID/name + department/position columns, and notes', () => {
  const result = buildAttendanceRecapPdf({
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    date: '2026-12-26',
    entries: [
      {
        id: 'r1',
        employeeCode: '151160001',
        employeeName: 'Abdul Hakim',
        department: 'Sales',
        position: 'Sales Serang',
        absenceType: 'Hadir',
        notes: '',
      },
      {
        id: 'r2',
        employeeCode: '151160002',
        employeeName: 'Fenti',
        department: 'Finance, Accounting & Tax',
        position: 'Finance Staff',
        absenceType: 'Masuk Terlambat',
        notes: '08.05 (5 Menit)',
      },
      {
        id: 'r3',
        employeeCode: '151160003',
        employeeName: 'Chandra Liauw',
        department: 'Sales',
        position: 'Sales Jakpus',
        absenceType: 'Cuti',
        notes: 'Cuti tahunan',
      },
      {
        id: 'r4',
        employeeCode: '151160004',
        employeeName: 'Anna Safira',
        department: 'Personal Assistant',
        position: 'Personal Assistant',
        absenceType: 'Sakit',
        notes: 'Surat dokter menyusul',
      },
      {
        id: 'r5',
        employeeCode: '151160005',
        employeeName: 'Bagus Maulana',
        department: 'Distribution Logistic',
        position: 'Distribution Logistic Staff',
        absenceType: 'Izin Pulang Cepat',
        notes: '15.00 urusan keluarga',
      },
      {
        id: 'r6',
        employeeCode: '151160006',
        employeeName: 'Carsim',
        department: 'Sales',
        position: 'Sales Cirebon',
        absenceType: 'Pulang Cepat',
        notes: '15.30',
      },
      {
        id: 'r7',
        employeeCode: '151160007',
        employeeName: 'Dapli',
        department: 'Sales',
        position: 'Sales Tangerang Utara',
        absenceType: 'Tanpa Keterangan',
        notes: 'Tidak masuk tanpa konfirmasi',
      },
    ],
    generalNotes: '',
    noteItems: [
      { id: 'n1', kind: 'custom', content: 'Koordinasi pengiriman selesai' },
      {
        id: 'n2',
        kind: 'employee',
        employeeName: 'Abdul Hakim',
        content: 'Pengajuan edit checklock',
      },
    ],
    totalActiveEmployees: 7,
    printedDateIso: '2026-12-26',
  });

  assert.equal(result.filename, 'rekap-presensi-2026-12-26.pdf');
  assert.ok(result.pageCount >= 1);
  // Embedded PMPI logo + fonts ensures substantial PDF size
  assert.ok(result.bytes.byteLength > 15000);
  const raw = new TextDecoder('latin1').decode(result.bytes);
  assert.equal(raw.slice(0, 5), '%PDF-');
  // Portrait A4 MediaBox (width ~595.28pt < height ~841.89pt)
  assert.match(raw, /\/MediaBox\s+\[0\s+0\s+595(?:\.\d+)?\s+841(?:\.\d+)?\]/);
  // Embedded image XObject for PMPI logo
  assert.match(raw, /\/Subtype\s*\/Image/);
});

test('buildAttendanceRecapPdf paginates a large full roster cleanly across multiple portrait pages', () => {
  const manyEntries = Array.from({ length: 62 }, (_, idx) => ({
    id: `emp-${idx + 1}`,
    employeeCode: `15126${String(idx + 1).padStart(4, '0')}`,
    employeeName:
      idx === 5
        ? 'Graziana Flora Hellena Lette L'
        : `Karyawan Uji ${String(idx + 1).padStart(2, '0')}`,
    department: idx % 2 === 0 ? 'Finance, Accounting & Tax' : 'Distribution Logistic',
    position: idx % 2 === 0 ? 'Finance, Accounting & Tax Manager' : 'Distribution Logistic Manager',
    absenceType: idx === 0 ? 'Sakit' : idx === 1 ? 'Izin Tidak Masuk' : idx === 2 ? 'Masuk Terlambat' : 'Hadir',
    notes: idx === 0 ? 'Demam' : idx === 2 ? '08.10' : '',
  }));

  const result = buildAttendanceRecapPdf({
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    date: '2026-12-26',
    entries: manyEntries,
    generalNotes: '',
    totalActiveEmployees: 62,
    printedDateIso: '2026-12-26',
  });

  assert.ok(result.pageCount >= 2, `Expected multiple pages for 62 employees, got ${result.pageCount}`);
  const header = new TextDecoder().decode(result.bytes.slice(0, 5));
  assert.equal(header, '%PDF-');
});

test('buildAttendanceRecapPdf handles empty roster cleanly', () => {
  const result = buildAttendanceRecapPdf({
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    date: '2026-12-27',
    entries: [],
    generalNotes: '',
    totalActiveEmployees: 0,
    printedDateIso: '2026-12-27',
  });

  assert.equal(result.filename, 'rekap-presensi-2026-12-27.pdf');
  assert.equal(result.pageCount, 1);
  const header = new TextDecoder().decode(result.bytes.slice(0, 5));
  assert.equal(header, '%PDF-');
});

test('buildAttendanceStatusCardStats includes Total, Hadir, and every status with accurate counts', () => {
  const cards = buildAttendanceStatusCardStats(
    [
      { id: '1', employeeName: 'A', absenceType: 'Hadir', notes: '' },
      { id: '2', employeeName: 'B', absenceType: 'Hadir', notes: '' },
      { id: '3', employeeName: 'C', absenceType: 'Sakit', notes: 'Demam' },
      { id: '4', employeeName: 'D', absenceType: 'Masuk Terlambat', notes: '08.15' },
    ],
    4,
  );
  assert.equal(cards[0]?.label, 'Total Karyawan');
  assert.equal(cards[0]?.count, 4);
  assert.equal(cards[1]?.label, 'Hadir');
  assert.equal(cards[1]?.count, 2);
  assert.equal(cards.find((c) => c.label === 'Sakit')?.count, 1);
  assert.equal(cards.find((c) => c.label === 'Masuk Terlambat')?.count, 1);
  assert.equal(cards.find((c) => c.label === 'Cuti')?.count, 0);
  assert.equal(formatAttendanceSectionHeading('Hadir'), 'STATUS : HADIR');
  assert.equal(formatAttendanceSectionHeading('Hadir', 10), 'STATUS : HADIR (10)');
  assert.equal(formatAttendanceSectionHeading('Izin Pulang Cepat'), 'STATUS : IZIN PULANG CEPAT');
  assert.equal(formatAttendanceSectionHeading('Izin Pulang Cepat', 2), 'STATUS : IZIN PULANG CEPAT (2)');
  assert.equal(resolveAttendanceStatusCode('Hadir'), 'PRS');
  assert.equal(resolveAttendanceStatusCode('Cuti'), 'AL');
  assert.equal(resolveAttendanceStatusCode('Sakit'), 'OP');
  assert.equal(resolveAttendanceStatusCode('Izin Tidak Masuk'), 'FD');
  assert.equal(resolveAttendanceStatusCode('Izin'), 'FD');
  assert.equal(resolveAttendanceStatusCode('Izin Masuk Terlambat'), 'PLT');
  assert.equal(resolveAttendanceStatusCode('Izin Pulang Cepat'), 'PLE');
  assert.equal(resolveAttendanceStatusCode('Masuk Terlambat'), 'LT');
  assert.equal(resolveAttendanceStatusCode('Pulang Cepat'), 'LE');
  assert.equal(resolveAttendanceStatusCode('Tidak Ada Absen Masuk'), 'ICC/IN');
  assert.equal(resolveAttendanceStatusCode('Tidak Ada Absen Pulang'), 'ICC/OUT');
  assert.equal(resolveAttendanceStatusCode('Tanpa Keterangan'), 'FD');
  assert.equal(formatAttendanceSectionCodeLabel('Hadir'), 'CODE : PRS');
  assert.equal(formatAttendanceSectionCodeLabel('Tidak Ada Absen Pulang'), 'CODE : ICC/OUT');
  assert.equal(formatAttendanceSectionCodeLabel('Status Khusus'), '');
});

test('resolveAttendanceStatCardColors keeps uniform gray outline and exact total/green/orange/red value colors', () => {
  const totalColor = resolveAttendanceStatCardColors({
    id: 'total',
    label: 'Total Karyawan',
    count: 10,
    tone: 'total',
  });
  const greenColor = resolveAttendanceStatCardColors({
    id: 'cuti',
    label: 'Cuti',
    count: 0,
    tone: 'green',
  });
  const orangeColor = resolveAttendanceStatCardColors({
    id: 'telat',
    label: 'Masuk Terlambat',
    count: 0,
    tone: 'orange',
  });
  const redColor = resolveAttendanceStatCardColors({
    id: 'izin-tidak-masuk',
    label: 'Izin Tidak Masuk',
    count: 0,
    tone: 'red',
  });

  // Same gray outline across all cards
  assert.deepEqual(totalColor.border, greenColor.border);
  assert.deepEqual(greenColor.border, orangeColor.border);
  assert.deepEqual(orangeColor.border, redColor.border);

  // Exact distinct colors for blue/green/amber-orange/dark-red
  assert.deepEqual(totalColor.valueColor, [29, 78, 216]);
  assert.deepEqual(greenColor.valueColor, [21, 128, 61]);
  assert.deepEqual(orangeColor.valueColor, [217, 119, 6]);
  assert.deepEqual(redColor.valueColor, [153, 27, 27]);
});

test('resolveAttendanceRecapNoteText defaults Hadir rows to Sesuai Jadwal while preserving custom notes', () => {
  assert.deepEqual(resolveAttendanceRecapNoteText(true, ''), {
    text: 'Sesuai Jadwal',
    isMuted: false,
  });
  assert.deepEqual(resolveAttendanceRecapNoteText(true, '   '), {
    text: 'Sesuai Jadwal',
    isMuted: false,
  });
  assert.deepEqual(resolveAttendanceRecapNoteText(true, 'WFO Jakarta'), {
    text: 'WFO Jakarta',
    isMuted: false,
  });
  assert.deepEqual(resolveAttendanceRecapNoteText(false, ''), {
    text: '—',
    isMuted: true,
  });
  assert.deepEqual(resolveAttendanceRecapNoteText(false, 'Surat dokter'), {
    text: 'Surat dokter',
    isMuted: false,
  });
});

test('buildAttendanceRecapPdf emits table header once per status section across pages and fills Sesuai Jadwal for empty Hadir notes', async () => {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const allPresent = Array.from({ length: 45 }, (_, idx) => ({
    id: `emp-${idx + 1}`,
    employeeCode: `15126${String(idx + 1).padStart(4, '0')}`,
    employeeName: `Karyawan Hadir ${String(idx + 1).padStart(2, '0')}`,
    department: 'Sales',
    position: 'Sales Area',
    absenceType: 'Hadir',
    notes: '',
  }));

  const result = buildAttendanceRecapPdf({
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    date: '2026-12-26',
    entries: allPresent,
    generalNotes: '',
    totalActiveEmployees: 45,
    printedDateIso: '2026-12-26',
  });

  assert.ok(result.pageCount >= 2, `Expected multi-page PDF, got ${result.pageCount}`);
  const loadingTask = getDocument({ data: result.bytes.slice() });
  const doc = await loadingTask.promise;
  try {
    let totalHeaders = 0;
    let totalSesuaiJadwal = 0;
    for (let pageNo = 1; pageNo <= doc.numPages; pageNo++) {
      const page = await doc.getPage(pageNo);
      const content = await page.getTextContent();
      const text = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ');
      const headersOnPage = (text.match(/NAMA KARYAWAN/g) ?? []).length;
      if (pageNo === 1) {
        assert.equal(headersOnPage, 1, 'Expected table header on first page of Hadir section');
        assert.match(text, /STATUS\s*:\s*HADIR\s*\(45\)/);
        assert.match(text, /CODE\s*:\s*PRS/);
      } else {
        assert.equal(headersOnPage, 0, `Expected NO repeated table header on continuation page ${pageNo}`);
      }
      totalHeaders += headersOnPage;
      totalSesuaiJadwal += (text.match(/Sesuai Jadwal/g) ?? []).length;
    }
    assert.equal(totalHeaders, 1);
    assert.equal(totalSesuaiJadwal, 45);
  } finally {
    await doc.cleanup();
    await loadingTask.destroy();
  }
});
