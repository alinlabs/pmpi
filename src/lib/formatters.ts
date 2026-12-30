import { formatDateOnlyId } from './date-only';

export function formatIsoTimestampId(iso: string, timeZone = 'Asia/Jakarta'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }

  return new Intl.DateTimeFormat('id-ID', {
    timeZone,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatDateRangeId(startDate: string, endDate: string): string {
  if (startDate === endDate) {
    return formatDateOnlyId(startDate);
  }
  return `${formatDateOnlyId(startDate)} – ${formatDateOnlyId(endDate)}`;
}

export function formatWorkingDaysLabel(count: number): string {
  return `${count} hari kerja`;
}

export function formatLeaveStatusLabel(status: 'draft' | 'submitted-locally'): string {
  return status === 'draft' ? 'Draf lokal' : 'Tersimpan lokal';
}

export function formatKpiFrequencyLabel(
  frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annual',
): string {
  switch (frequency) {
    case 'daily':
      return 'Harian';
    case 'weekly':
      return 'Mingguan';
    case 'monthly':
      return 'Bulanan';
    case 'quarterly':
      return 'Triwulanan';
    case 'annual':
      return 'Tahunan';
  }
}

export function formatKpiDirectionLabel(
  direction: 'higher-is-better' | 'lower-is-better',
): string {
  return direction === 'higher-is-better'
    ? 'Semakin tinggi semakin baik'
    : 'Semakin rendah semakin baik';
}

export function formatContentStatusLabel(status: 'proposed-draft' | 'approved'): string {
  return status === 'proposed-draft' ? 'Draf usulan' : 'Disahkan';
}

export function formatKpiRecordStatusLabel(status: 'draft' | 'finalized'): string {
  return status === 'draft' ? 'Draf lokal' : 'Tersimpan lokal';
}

export function formatKpiPeriodTypeLabel(
  periodType: 'monthly' | 'quarterly' | 'annual',
): string {
  switch (periodType) {
    case 'monthly':
      return 'Bulanan';
    case 'quarterly':
      return 'Triwulanan';
    case 'annual':
      return 'Tahunan';
  }
}
