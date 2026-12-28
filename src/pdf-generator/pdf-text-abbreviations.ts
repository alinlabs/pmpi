export const PDF_FINANCE_DEPARTMENT_ABBREVIATION = 'F.A.T';

const FINANCE_ACCOUNTING_TAX_PATTERN =
  /\bfinance(?:\s*,\s*|\s+)accounting(?:\s*,\s*(?:(?:&|and|dan)\s+)?|\s+(?:(?:&|and|dan)\s+)?|\s*&\s*)tax\b/gi;

/**
 * Shortens the full "Finance, Accounting & Tax" department phrase (including
 * punctuation, spacing, and conjunction variants) to "F.A.T" for compact PDF
 * rendering while keeping application data unabbreviated.
 */
export function abbreviateFinanceDepartmentForPdf(input: string): string {
  if (!input) return '';
  return input.replace(
    FINANCE_ACCOUNTING_TAX_PATTERN,
    PDF_FINANCE_DEPARTMENT_ABBREVIATION,
  );
}
