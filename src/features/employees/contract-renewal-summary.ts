import {
  isEmployeeActive,
  type EmployeeRecord,
} from '../../data/schemas/employee-schema';
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import { compareDateOnly, getTodayDateOnly, parseDateOnly } from '../../lib/date-only';

export type ContractRenewalUrgency =
  | 'expired'
  | 'critical'
  | 'upcoming'
  | 'safe'
  | 'missing_end_date';

export type ContractRenewalFilterMode =
  | 'needs_renewal'
  | 'expired'
  | 'due_90'
  | 'all_contract';

export interface ContractRenewalItem {
  employee: EmployeeRecord;
  startDate?: string;
  endDate?: string;
  daysRemaining: number | null;
  urgency: ContractRenewalUrgency;
  statusLabel: string;
}

export interface ContractRenewalStats {
  totalEmployees: number;
  totalContractEmployees: number;
  needsRenewalCount: number;
  expiredCount: number;
  dueWithin30Count: number;
  dueWithin90Count: number;
  missingEndDateCount: number;
}

export interface ContractRenewalSummaryResult {
  referenceDate: string;
  items: ContractRenewalItem[];
  stats: ContractRenewalStats;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;
export const CONTRACT_RENEWAL_CRITICAL_DAYS = 30;
export const CONTRACT_RENEWAL_WINDOW_DAYS = 90;

/**
 * Computes signed day delta (targetDate - fromDate) using UTC noon calendar timestamps
 * so timezone/DST never shifts calendar day counts.
 */
export function diffDateOnlyDays(fromDate: string, targetDate: string): number | null {
  const fromParts = parseDateOnly(fromDate);
  const targetParts = parseDateOnly(targetDate);
  if (!fromParts || !targetParts) return null;

  const fromMs = Date.UTC(fromParts.year, fromParts.month - 1, fromParts.day, 12, 0, 0);
  const targetMs = Date.UTC(
    targetParts.year,
    targetParts.month - 1,
    targetParts.day,
    12,
    0,
    0,
  );
  return Math.round((targetMs - fromMs) / MS_PER_DAY);
}

export function classifyContractRenewal(
  endDate: string | undefined,
  referenceDate: string,
): {
  daysRemaining: number | null;
  urgency: ContractRenewalUrgency;
  statusLabel: string;
} {
  const daysRemaining = endDate ? diffDateOnlyDays(referenceDate, endDate) : null;
  if (daysRemaining === null) {
    return {
      daysRemaining: null,
      urgency: 'missing_end_date',
      statusLabel: 'Tanggal berakhir belum diisi',
    };
  }

  if (daysRemaining < 0) {
    const overdueDays = Math.abs(daysRemaining);
    return {
      daysRemaining,
      urgency: 'expired',
      statusLabel: `${overdueDays} Hari Lalu`,
    };
  }

  if (daysRemaining === 0) {
    return {
      daysRemaining: 0,
      urgency: 'critical',
      statusLabel: 'Berakhir hari ini',
    };
  }

  if (daysRemaining <= CONTRACT_RENEWAL_CRITICAL_DAYS) {
    return {
      daysRemaining,
      urgency: 'critical',
      statusLabel: `Sisa ${daysRemaining} hari`,
    };
  }

  if (daysRemaining <= CONTRACT_RENEWAL_WINDOW_DAYS) {
    return {
      daysRemaining,
      urgency: 'upcoming',
      statusLabel: `Sisa ${daysRemaining} hari`,
    };
  }

  return {
    daysRemaining,
    urgency: 'safe',
    statusLabel: `Sisa ${daysRemaining} hari`,
  };
}

export function buildContractRenewalSummary(
  employees: readonly EmployeeRecord[],
  options?: { referenceDate?: string; timeZone?: string },
): ContractRenewalSummaryResult {
  const referenceDate =
    options?.referenceDate ?? getTodayDateOnly(options?.timeZone ?? 'Asia/Jakarta');

  const activeEmployees = employees.filter(isEmployeeActive);
  const contractEmployees = activeEmployees.filter(
    (emp) => emp.employmentStatus === 'kontrak',
  );

  let expiredCount = 0;
  let dueWithin30Count = 0;
  let dueWithin90Count = 0;
  let missingEndDateCount = 0;

  const items: ContractRenewalItem[] = contractEmployees.map((employee) => {
    const { daysRemaining, urgency, statusLabel } = classifyContractRenewal(
      employee.employmentEndDate,
      referenceDate,
    );

    if (urgency === 'expired') expiredCount += 1;
    else if (urgency === 'critical') dueWithin30Count += 1;
    else if (urgency === 'upcoming') dueWithin90Count += 1;
    else if (urgency === 'missing_end_date') missingEndDateCount += 1;

    return {
      employee,
      startDate: employee.employmentStartDate,
      endDate: employee.employmentEndDate,
      daysRemaining,
      urgency,
      statusLabel,
    };
  });

  items.sort((a, b) => {
    if (a.daysRemaining === null && b.daysRemaining !== null) return 1;
    if (a.daysRemaining !== null && b.daysRemaining === null) return -1;
    if (a.daysRemaining !== null && b.daysRemaining !== null && a.daysRemaining !== b.daysRemaining) {
      return a.daysRemaining - b.daysRemaining;
    }
    return a.employee.fullName.localeCompare(b.employee.fullName, 'id-ID');
  });

  return {
    referenceDate,
    items,
    stats: {
      totalEmployees: activeEmployees.length,
      totalContractEmployees: contractEmployees.length,
      needsRenewalCount: expiredCount + dueWithin30Count + dueWithin90Count,
      expiredCount,
      dueWithin30Count,
      dueWithin90Count,
      missingEndDateCount,
    },
  };
}

export function filterContractRenewalItems(
  items: readonly ContractRenewalItem[],
  options: {
    mode: ContractRenewalFilterMode;
    query?: string;
    department?: string;
  },
): ContractRenewalItem[] {
  const normalizedQuery = options.query?.trim().toLocaleLowerCase('id-ID') ?? '';
  const normalizedDept = options.department?.trim().toLocaleLowerCase('id-ID') ?? '';

  return items.filter((item) => {
    if (options.mode === 'needs_renewal') {
      if (
        item.urgency !== 'expired' &&
        item.urgency !== 'critical' &&
        item.urgency !== 'upcoming'
      ) {
        return false;
      }
    } else if (options.mode === 'expired') {
      if (item.urgency !== 'expired') {
        return false;
      }
    } else if (options.mode === 'due_90') {
      if (item.urgency !== 'critical' && item.urgency !== 'upcoming') {
        return false;
      }
    }

    if (
      normalizedDept &&
      item.employee.department.toLocaleLowerCase('id-ID') !== normalizedDept
    ) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    const haystack = [
      item.employee.employeeCode,
      item.employee.nationalId,
      item.employee.fullName,
      item.employee.position,
      item.employee.department,
      item.employee.referenceNumber,
      item.endDate,
      item.statusLabel,
    ]
      .filter(Boolean)
      .join(' ')
      .toLocaleLowerCase('id-ID');

    return haystack.includes(normalizedQuery);
  });
}

export function selectUpcomingContractRenewals(
  items: readonly ContractRenewalItem[],
  limit = 5,
): ContractRenewalItem[] {
  const safeLimit = Math.max(0, limit);
  if (safeLimit === 0) return [];

  return items
    .filter((item) => item.daysRemaining !== null && item.daysRemaining >= 0)
    .slice()
    .sort((a, b) => {
      const daysA = a.daysRemaining ?? Number.POSITIVE_INFINITY;
      const daysB = b.daysRemaining ?? Number.POSITIVE_INFINITY;
      if (daysA !== daysB) return daysA - daysB;
      return a.employee.fullName.localeCompare(b.employee.fullName, 'id-ID');
    })
    .slice(0, safeLimit);
}

export function selectRecentExpiredContractRenewals(
  items: readonly ContractRenewalItem[],
  limit = 5,
): ContractRenewalItem[] {
  const safeLimit = Math.max(0, limit);
  if (safeLimit === 0) return [];

  return items
    .filter(
      (item) =>
        item.urgency === 'expired' &&
        item.daysRemaining !== null &&
        item.daysRemaining < 0,
    )
    .slice()
    .sort((a, b) => {
      const daysA = a.daysRemaining ?? Number.NEGATIVE_INFINITY;
      const daysB = b.daysRemaining ?? Number.NEGATIVE_INFINITY;
      // Most recently expired (closest to 0, e.g., -1 before -30) comes first
      if (daysA !== daysB) return daysB - daysA;
      return a.employee.fullName.localeCompare(b.employee.fullName, 'id-ID');
    })
    .slice(0, safeLimit);
}

function normalizeIdentityText(value: string | undefined): string {
  return value ? value.replace(/\s+/g, ' ').trim().toLocaleLowerCase('id-ID') : '';
}

export function hasActiveFinalizedPkwtRenewal(
  employee: EmployeeRecord,
  submissions: readonly SubmissionRequest[],
  referenceDate: string,
): boolean {
  const empCode = normalizeIdentityText(employee.employeeCode);
  const empName = normalizeIdentityText(employee.fullName);
  const empNik = normalizeIdentityText(employee.nationalId);

  return submissions.some((doc) => {
    if (doc.category !== 'surat-pkwt' || doc.status === 'draft') {
      return false;
    }

    const pkwtEndDate = doc.details.endDate;
    if (!pkwtEndDate || compareDateOnly(pkwtEndDate, referenceDate) < 0) {
      return false;
    }

    if (
      employee.employmentEndDate &&
      compareDateOnly(pkwtEndDate, employee.employmentEndDate) <= 0
    ) {
      return false;
    }

    const docCode = normalizeIdentityText(doc.employee.employeeNumber);
    if (empCode && docCode && empCode === docCode) {
      return true;
    }

    const docNik = normalizeIdentityText(doc.details.employeeSnapshot?.nationalId);
    if (empNik && docNik && empNik === docNik) {
      return true;
    }

    const docName = normalizeIdentityText(doc.employee.fullName);
    return Boolean(empName && docName && empName === docName);
  });
}


