import {
  isEmployeeActive,
  type EmployeeRecord,
} from '../../data/schemas/employee-schema';
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import type { SubmissionCategoryCatalogItem } from '../../data/schemas/submission-type-schema';
import {
  buildContractRenewalSummary,
  filterContractRenewalItems,
  hasActiveFinalizedPkwtRenewal,
  selectRecentExpiredContractRenewals,
  selectUpcomingContractRenewals,
  type ContractRenewalItem,
} from '../employees/contract-renewal-summary';

export const DASHBOARD_CONTRACT_RENEWAL_LIMIT = 5;
export const DASHBOARD_RECENT_DOCUMENTS_LIMIT = 5;

export interface DashboardEmployeeStats {
  totalEmployees: number;
  permanentCount: number;
  contractCount: number;
  needsRenewalCount: number;
  expiredCount: number;
  dueWithin30Count: number;
  dueWithin90Count: number;
}

export interface DashboardDocumentStats {
  totalDocuments: number;
  savedDocuments: number;
  draftDocuments: number;
}

export interface DashboardCatalogStats {
  totalCategories: number;
  hrgaCategories: number;
  umumCategories: number;
}

export interface DashboardSummary {
  referenceDate: string;
  employeeStats: DashboardEmployeeStats;
  inactiveEmployeesCount: number;
  pendingRenewals: ContractRenewalItem[];
  totalPendingRenewals: number;
  upcomingRenewals: ContractRenewalItem[];
  totalUpcomingRenewals: number;
  recentExpiredRenewals: ContractRenewalItem[];
  totalRecentExpiredRenewals: number;
  documentStats: DashboardDocumentStats;
  recentDocuments: SubmissionRequest[];
  catalogStats: DashboardCatalogStats;
}

export function buildDashboardSummary(params: {
  employees: readonly EmployeeRecord[];
  submissions: readonly SubmissionRequest[];
  categories: readonly SubmissionCategoryCatalogItem[];
  referenceDate?: string;
  timeZone?: string;
  contractRenewalLimit?: number;
  recentDocumentsLimit?: number;
}): DashboardSummary {
  const {
    employees,
    submissions,
    categories,
    referenceDate,
    timeZone = 'Asia/Jakarta',
    contractRenewalLimit = DASHBOARD_CONTRACT_RENEWAL_LIMIT,
    recentDocumentsLimit = DASHBOARD_RECENT_DOCUMENTS_LIMIT,
  } = params;

  const activeEmployees = employees.filter(isEmployeeActive);
  const inactiveEmployeesCount = employees.length - activeEmployees.length;

  const contractSummary = buildContractRenewalSummary(activeEmployees, {
    referenceDate,
    timeZone,
  });

  const allPendingRenewals = filterContractRenewalItems(contractSummary.items, {
    mode: 'needs_renewal',
  });

  const allUpcomingRenewals = selectUpcomingContractRenewals(
    contractSummary.items,
    contractSummary.items.length,
  );

  const unrenewedExpiredItems = contractSummary.items.filter(
    (item) =>
      item.urgency === 'expired' &&
      !hasActiveFinalizedPkwtRenewal(
        item.employee,
        submissions,
        contractSummary.referenceDate,
      ),
  );
  const allRecentExpiredRenewals = selectRecentExpiredContractRenewals(
    unrenewedExpiredItems,
    unrenewedExpiredItems.length,
  );

  const safeContractLimit = Math.max(0, contractRenewalLimit);

  const permanentCount = activeEmployees.filter(
    (employee) => employee.employmentStatus === 'tetap',
  ).length;

  const sortedSubmissions = [...submissions].sort((a, b) => {
    const byUpdatedAt = b.updatedAt.localeCompare(a.updatedAt);
    if (byUpdatedAt !== 0) return byUpdatedAt;
    return b.createdAt.localeCompare(a.createdAt);
  });

  let savedDocuments = 0;
  let draftDocuments = 0;
  for (const doc of sortedSubmissions) {
    if (doc.status === 'draft') draftDocuments += 1;
    else savedDocuments += 1;
  }

  let hrgaCategories = 0;
  let umumCategories = 0;
  for (const cat of categories) {
    if (cat.group === 'hrga') hrgaCategories += 1;
    else if (cat.group === 'umum') umumCategories += 1;
  }

  return {
    referenceDate: contractSummary.referenceDate,
    inactiveEmployeesCount,
    employeeStats: {
      totalEmployees: contractSummary.stats.totalEmployees,
      permanentCount,
      contractCount: contractSummary.stats.totalContractEmployees,
      needsRenewalCount: contractSummary.stats.needsRenewalCount,
      expiredCount: contractSummary.stats.expiredCount,
      dueWithin30Count: contractSummary.stats.dueWithin30Count,
      dueWithin90Count: contractSummary.stats.dueWithin90Count,
    },
    pendingRenewals: allPendingRenewals.slice(0, safeContractLimit),
    totalPendingRenewals: allPendingRenewals.length,
    upcomingRenewals: allUpcomingRenewals.slice(0, safeContractLimit),
    totalUpcomingRenewals: allUpcomingRenewals.length,
    recentExpiredRenewals: allRecentExpiredRenewals.slice(0, safeContractLimit),
    totalRecentExpiredRenewals: allRecentExpiredRenewals.length,
    documentStats: {
      totalDocuments: sortedSubmissions.length,
      savedDocuments,
      draftDocuments,
    },
    recentDocuments: sortedSubmissions.slice(0, Math.max(0, recentDocumentsLimit)),
    catalogStats: {
      totalCategories: categories.length,
      hrgaCategories,
      umumCategories,
    },
  };
}

