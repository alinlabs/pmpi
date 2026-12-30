import { isValidDateOnly } from '../../lib/date-only';

export function isContractYear2026OrLater(dateIso?: string | null): boolean {
  const trimmed = dateIso?.trim() ?? '';
  if (!trimmed || !isValidDateOnly(trimmed)) {
    return false;
  }
  const year = Number(trimmed.slice(0, 4));
  return Number.isInteger(year) && year >= 2026;
}

export function migrateEmployeeStartDateToJoinDate<
  T extends { joinDate?: string; employmentStartDate?: string },
>(record: T): T {
  const existingJoin = record.joinDate?.trim() || undefined;
  const existingStart = record.employmentStartDate?.trim() || undefined;

  if (existingJoin) {
    return record;
  }

  if (!existingStart) {
    return record;
  }

  if (isContractYear2026OrLater(existingStart)) {
    return {
      ...record,
      joinDate: existingStart,
      employmentStartDate: existingStart,
    };
  }

  const next = { ...record };
  delete next.employmentStartDate;
  return {
    ...next,
    joinDate: existingStart,
  };
}

export function migrateEmployeeDataset<
  T extends { joinDate?: string; employmentStartDate?: string },
>(items: readonly T[]): T[] {
  return items.map((item) => migrateEmployeeStartDateToJoinDate(item));
}
