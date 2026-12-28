import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  ABSENCE_CODE_CATALOG,
  ANNUAL_LEAVE_RULES,
  buildAbsencePickerOptions,
  calculateAnnualLeaveExpiryDate,
  calculateLeavePaidUnpaidSplit,
  calculateProratedAnnualLeave,
  findPaidLeaveReasonById,
  formatLeaveAbsenceCodeLabel,
  getAbsenceCodesForCategory,
  getPaidLeaveEntitlementDays,
  PAID_LEAVE_MECHANISM_STEPS,
  PAID_LEAVE_REASON_CATALOG,
  resolveAutoFillForAbsenceCode,
} from './leave-policy-catalog';
import {
  appendLeaveAttachmentsToPdfBytes,
  formatAttachmentFileSize,
  isSafeLeaveAttachmentDataUrl,
  type LeaveAttachmentItem,
} from '../documents/leave-attachment-helpers';

const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

describe('leave-policy-catalog', () => {
  it('defines 12-day annual leave quota and 18-month validity rules', () => {
    expect(ANNUAL_LEAVE_RULES.annualQuotaDays).toBe(12);
    expect(ANNUAL_LEAVE_RULES.validityMonths).toBe(18);
    expect(PAID_LEAVE_MECHANISM_STEPS.length).toBe(4);
  });

  it('calculates prorated annual leave accurately for mid-year hires', () => {
    expect(calculateProratedAnnualLeave('2026-07-01')).toBe(6);
    expect(calculateProratedAnnualLeave('2026-01-01')).toBe(12);
    expect(calculateProratedAnnualLeave('2026-12-15')).toBe(1);
    expect(calculateProratedAnnualLeave('invalid')).toBe(0);
  });

  it('calculates 18-month annual leave expiry date (Jan 1 2022 -> Jun 30 2023)', () => {
    expect(calculateAnnualLeaveExpiryDate('2022-01-01')).toBe('2023-06-30');
    expect(calculateAnnualLeaveExpiryDate('2026-01-01')).toBe('2027-06-30');
    expect(calculateAnnualLeaveExpiryDate('invalid')).toBeNull();
  });

  it('contains all required Jpayroll absence codes including PLT', () => {
    const codes = new Set(ABSENCE_CODE_CATALOG.map((entry) => entry.code));
    const requiredCodes = [
      'AL',
      'OP',
      'FD',
      'HOS',
      'HOSWA',
      'OPWA',
      'LE',
      'PLE',
      'LT',
      'PLT',
      'ICC',
      'SL001',
      'SL002',
      'SL003',
      'SL004',
      'SL005',
      'SL006',
      'SL007',
      'SL008',
      'SL009',
      'SL012',
    ];
    for (const code of requiredCodes) {
      expect(codes.has(code), `Missing code ${code}`).toBe(true);
    }
  });

  it('restricts PAID_LEAVE_REASON_CATALOG strictly to the 10 SL codes', () => {
    expect(PAID_LEAVE_REASON_CATALOG.map((entry) => entry.id)).toEqual([
      'SL001',
      'SL002',
      'SL003',
      'SL004',
      'SL005',
      'SL006',
      'SL007',
      'SL008',
      'SL009',
      'SL012',
    ]);
    for (const entry of PAID_LEAVE_REASON_CATALOG) {
      expect(entry.jpayrollCode).toBe(entry.id);
    }

    const sl001 = findPaidLeaveReasonById('SL001');
    expect(sl001?.entitlementLabel).toContain('3 hari');
    expect(sl001?.requiredDocument.toLowerCase()).toContain('menikah');

    const sl007 = findPaidLeaveReasonById('SL007');
    expect(sl007?.entitlementLabel).toContain('45');
    expect(sl007?.entitlementLabel).toContain('90 hari');

    expect(formatLeaveAbsenceCodeLabel('SL005')).toContain('SL005');
    expect(formatLeaveAbsenceCodeLabel('OP')).toContain('OP');
    expect(formatLeaveAbsenceCodeLabel('PLT')).toContain('PLT');
  });

  it('maps each Jpayroll code strictly to its matching document category', () => {
    expect(
      getAbsenceCodesForCategory('permohonan-cuti').map((entry) => entry.code),
    ).toEqual([
      'AL',
      'SL001',
      'SL002',
      'SL003',
      'SL004',
      'SL005',
      'SL006',
      'SL007',
      'SL008',
      'SL009',
      'SL012',
    ]);
    expect(getAbsenceCodesForCategory('izin-sakit').map((entry) => entry.code)).toEqual([
      'OP',
      'HOS',
      'HOSWA',
      'OPWA',
    ]);
    expect(
      getAbsenceCodesForCategory('izin-tidak-masuk-kerja').map((entry) => entry.code),
    ).toEqual(['FD']);
    expect(
      getAbsenceCodesForCategory('izin-masuk-terlambat').map((entry) => entry.code),
    ).toEqual(['LT', 'PLT']);
    expect(getAbsenceCodesForCategory('izin-keluar').map((entry) => entry.code)).toEqual([
      'LE',
      'PLE',
    ]);
  });

  it('builds employee-style absence picker options and resolves auto-fill patches', () => {
    const cutiOpts = buildAbsencePickerOptions('permohonan-cuti');
    const menikah = cutiOpts.find((opt) => opt.trailingText === 'SL001');
    expect(menikah?.label).toBe('Karyawan Menikah');
    expect(menikah?.subtitle).toBe('Maks. 3 Hari');
    expect('eyebrow' in (menikah ?? {})).toBe(false);
    expect(menikah?.showTrailingInTrigger).toBe(true);
    expect('trailingMono' in (menikah ?? {})).toBe(false);

    const baptis = cutiOpts.find((opt) => opt.trailingText === 'SL009');
    expect(baptis?.label).toBe('Baptis & Khitanan Anak');
    expect(baptis?.subtitle).toBe('Maks. 2 Hari');
    expect(baptis?.preserveFullLabel).toBe(true);
    expect(baptis?.keywords).toContain('baptis');

    const tahunan = cutiOpts.find((opt) => opt.trailingText === 'AL');
    expect(tahunan?.subtitle).toBe('Maks. 12 Hari / Tahun');

    const pemilu = cutiOpts.find((opt) => opt.trailingText === 'SL003');
    expect(pemilu?.subtitle).toBe('Sesuai ketentuan');

    expect(resolveAutoFillForAbsenceCode('permohonan-cuti', 'SL009')).toEqual({
      leaveAbsenceCode: 'SL009',
      typeCode: 'CUTI_PENTING',
    });
    expect(resolveAutoFillForAbsenceCode('permohonan-cuti', 'AL')).toEqual({
      leaveAbsenceCode: 'AL',
      typeCode: 'CUTI_TAHUNAN',
      leaveDayUnit: 'hk',
    });
    expect(resolveAutoFillForAbsenceCode('izin-sakit', 'HOSWA')).toEqual({
      leaveAbsenceCode: 'HOSWA',
      typeCode: 'SAKIT_RAWAT_INAP',
      hasDoctorNote: true,
      isInpatient: true,
    });
    expect(resolveAutoFillForAbsenceCode('izin-sakit', 'OP')).toEqual({
      leaveAbsenceCode: 'OP',
      typeCode: 'SAKIT_SURAT_DOKTER',
      hasDoctorNote: true,
      isInpatient: false,
    });
    expect(resolveAutoFillForAbsenceCode('izin-keluar', 'PLE')).toEqual({
      leaveAbsenceCode: 'PLE',
      typeCode: 'PULANG_AWAL',
    });
    expect(resolveAutoFillForAbsenceCode('izin-masuk-terlambat', 'PLT')).toEqual({
      leaveAbsenceCode: 'PLT',
    });
  });

  it('automatically splits excess days into unpaid leave for SL and AL codes', () => {
    expect(getPaidLeaveEntitlementDays('SL001')).toBe(3);
    expect(getPaidLeaveEntitlementDays('SL009')).toBe(2);
    expect(getPaidLeaveEntitlementDays('SL007')).toBe(90);
    expect(getPaidLeaveEntitlementDays('SL003')).toBeNull();
    expect(getPaidLeaveEntitlementDays('SL012')).toBeNull();

    // SL005 Kematian Keluarga Inti (hak 2 hari) ambil 3 hari -> 2 dibayar + 1 tidak dibayar
    const deathExcess = calculateLeavePaidUnpaidSplit({
      typeCode: 'CUTI_PENTING',
      absenceCode: 'SL005',
      requestedDays: 3,
      dates: ['2026-12-28', '2026-12-29', '2026-12-30'],
    });
    expect(deathExcess.entitlementDays).toBe(2);
    expect(deathExcess.paidDays).toBe(2);
    expect(deathExcess.unpaidDays).toBe(1);
    expect(deathExcess.hasUnpaidExcess).toBe(true);
    expect(deathExcess.paidDates).toEqual(['2026-12-28', '2026-12-29']);
    expect(deathExcess.unpaidDates).toEqual(['2026-12-30']);

    // SL005 dengan 3 tanggal kalender (17-19 Des, 19 Des = Sabtu) namun hanya 2 hari kerja -> paidDates hanya 2 tanggal awal
    const deathWithWeekend = calculateLeavePaidUnpaidSplit({
      typeCode: 'CUTI_PENTING',
      absenceCode: 'SL005',
      requestedDays: 2,
      dates: ['2026-12-17', '2026-12-18', '2026-12-19'],
    });
    expect(deathWithWeekend.paidDays).toBe(2);
    expect(deathWithWeekend.unpaidDays).toBe(0);
    expect(deathWithWeekend.paidDates).toEqual(['2026-12-17', '2026-12-18']);
    expect(deathWithWeekend.unpaidDates).toEqual([]);

    // SL009 (hak 2 hari) ambil 3 hari -> 2 dibayar + 1 tidak dibayar
    const slExcess = calculateLeavePaidUnpaidSplit({
      typeCode: 'CUTI_PENTING',
      absenceCode: 'SL009',
      requestedDays: 3,
      dates: ['2026-12-28', '2026-12-29', '2026-12-30'],
    });
    expect(slExcess.entitlementDays).toBe(2);
    expect(slExcess.paidDays).toBe(2);
    expect(slExcess.unpaidDays).toBe(1);
    expect(slExcess.hasUnpaidExcess).toBe(true);
    expect(slExcess.paidDates).toEqual(['2026-12-28', '2026-12-29']);
    expect(slExcess.unpaidDates).toEqual(['2026-12-30']);

    // SL009 ambil 2 hari -> semua dibayar
    const slExact = calculateLeavePaidUnpaidSplit({
      typeCode: 'CUTI_PENTING',
      absenceCode: 'SL009',
      requestedDays: 2,
      dates: ['2026-12-28', '2026-12-29'],
    });
    expect(slExact.paidDays).toBe(2);
    expect(slExact.unpaidDays).toBe(0);
    expect(slExact.hasUnpaidExcess).toBe(false);

    // AL sisa cuti 2 hari, ambil 3 hari -> 2 cuti tahunan + 1 tidak dibayar
    const alExcess = calculateLeavePaidUnpaidSplit({
      typeCode: 'CUTI_TAHUNAN',
      absenceCode: 'AL',
      requestedDays: 3,
      leaveRemainingDays: '2',
      dates: ['2026-12-28', '2026-12-29', '2026-12-30'],
    });
    expect(alExcess.paidDays).toBe(2);
    expect(alExcess.unpaidDays).toBe(1);
    expect(alExcess.hasUnpaidExcess).toBe(true);

    // AL tanpa input sisa cuti -> semua dihitung cuti tahunan
    const alNoBalance = calculateLeavePaidUnpaidSplit({
      typeCode: 'CUTI_TAHUNAN',
      absenceCode: 'AL',
      requestedDays: 3,
      leaveRemainingDays: '',
      dates: ['2026-12-28', '2026-12-29', '2026-12-30'],
    });
    expect(alNoBalance.paidDays).toBe(3);
    expect(alNoBalance.unpaidDays).toBe(0);
    expect(alNoBalance.hasUnpaidExcess).toBe(false);

    // SL003 (Sesuai ketentuan) -> tidak dibatasi otomatis
    const pemilu = calculateLeavePaidUnpaidSplit({
      typeCode: 'CUTI_PENTING',
      absenceCode: 'SL003',
      requestedDays: 2,
    });
    expect(pemilu.paidDays).toBe(2);
    expect(pemilu.unpaidDays).toBe(0);

    // Legacy CUTI_KHUSUS tanpa kode AL/SL
    const legacy = calculateLeavePaidUnpaidSplit({
      typeCode: 'CUTI_KHUSUS',
      requestedDays: 2,
      dates: ['2026-12-28', '2026-12-29'],
    });
    expect(legacy.isLegacyUnpaid).toBe(true);
    expect(legacy.paidDays).toBe(0);
    expect(legacy.unpaidDays).toBe(2);
    expect(legacy.hasUnpaidExcess).toBe(false);
  });
});

describe('leave-attachment-helpers', () => {
  it('validates safe attachment data URLs and formats sizes', () => {
    expect(
      isSafeLeaveAttachmentDataUrl(`data:image/png;base64,${TINY_PNG_BASE64}`),
    ).toBe(true);
    expect(isSafeLeaveAttachmentDataUrl('javascript:alert(1)')).toBe(false);
    expect(formatAttachmentFileSize(512)).toBe('512 B');
    expect(formatAttachmentFileSize(2048)).toBe('2.0 KB');
  });

  it('appends both PNG image and PDF pages onto a base PDF via pdf-lib', async () => {
    const baseDoc = await PDFDocument.create();
    baseDoc.addPage([595.28, 841.89]);
    const baseBytes = await baseDoc.save();

    const extraDoc = await PDFDocument.create();
    extraDoc.addPage([595.28, 841.89]);
    extraDoc.addPage([595.28, 841.89]);
    const extraBytes = await extraDoc.save();
    const extraBase64 = Buffer.from(extraBytes).toString('base64');

    const attachments: LeaveAttachmentItem[] = [
      {
        id: 'att-img',
        name: 'surat-nikah.png',
        mimeType: 'image/png',
        sizeBytes: 68,
        dataUrl: `data:image/png;base64,${TINY_PNG_BASE64}`,
        width: 1,
        height: 1,
      },
      {
        id: 'att-pdf',
        name: 'dokumen-pendukung.pdf',
        mimeType: 'application/pdf',
        sizeBytes: extraBytes.byteLength,
        dataUrl: `data:application/pdf;base64,${extraBase64}`,
        pageCount: 2,
      },
    ];

    const mergedBytes = await appendLeaveAttachmentsToPdfBytes(baseBytes, attachments);
    const mergedDoc = await PDFDocument.load(mergedBytes);
    // 1 base page + 1 image page + 2 PDF pages = 4 pages
    expect(mergedDoc.getPageCount()).toBe(4);
  });
});
