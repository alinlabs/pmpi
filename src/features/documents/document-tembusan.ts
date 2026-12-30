import type { ComboboxOption } from '../../components/combobox-utils';
import rawJobRoles from '../../data/json/job-roles.json';
import type { JobRole } from '../../data/schemas/job-role-schema';
import type { SubmissionCategory } from '../../data/schemas/submission-type-schema';

export const DEFAULT_PERMISSION_TEMBUSAN_TEXT = 'HRGA Departemen';

export type TembusanRoleCandidate = Pick<
  JobRole,
  'code' | 'title' | 'department' | 'hierarchyOrder'
>;

const SUPERVISOR_OR_ABOVE_TITLE_PATTERN =
  /\b(direktur|director|general\s+manager|manager|spv|supervisor|head|chief|kepala)\b/i;

export function isSupervisorLevelOrAboveRole(
  role: Pick<TembusanRoleCandidate, 'title'>,
): boolean {
  const cleanTitle = role.title.trim();
  if (!cleanTitle) return false;
  return SUPERVISOR_OR_ABOVE_TITLE_PATTERN.test(cleanTitle);
}

export function formatTembusanRoleRecipient(
  role: Pick<TembusanRoleCandidate, 'title' | 'department'>,
): string {
  const cleanTitle = role.title.trim();
  const cleanDepartment = role.department.trim();
  if (!cleanTitle) return '';
  if (!cleanDepartment) return cleanTitle;
  return `${cleanTitle} Dept. ${cleanDepartment}`;
}

export function getSupervisorOrAboveRoles(
  jobRoles?: readonly TembusanRoleCandidate[],
): TembusanRoleCandidate[] {
  const source =
    jobRoles && jobRoles.length > 0
      ? jobRoles
      : (rawJobRoles.items as TembusanRoleCandidate[]);

  return [...source]
    .filter(isSupervisorLevelOrAboveRole)
    .sort((a, b) => {
      if (a.hierarchyOrder !== b.hierarchyOrder) {
        return a.hierarchyOrder - b.hierarchyOrder;
      }
      return a.title.localeCompare(b.title, 'id');
    });
}

export function buildTembusanRoleComboboxOptions(params?: {
  jobRoles?: readonly TembusanRoleCandidate[];
  selectedRecipients?: readonly string[];
  currentRowValue?: string;
}): ComboboxOption[] {
  const roles = getSupervisorOrAboveRoles(params?.jobRoles);
  const currentNorm = normalizeComparableTembusanText(params?.currentRowValue ?? '');
  const selectedElsewhere = new Set(
    (params?.selectedRecipients ?? [])
      .map(normalizeComparableTembusanText)
      .filter((norm) => norm.length > 0 && norm !== currentNorm),
  );

  const seenFormatted = new Set<string>();
  const options: ComboboxOption[] = [];

  for (const role of roles) {
    const formatted = formatTembusanRoleRecipient(role);
    if (!formatted) continue;
    const norm = normalizeComparableTembusanText(formatted);
    if (seenFormatted.has(norm)) continue;
    seenFormatted.add(norm);

    const alreadySelectedElsewhere = selectedElsewhere.has(norm);
    options.push({
      value: formatted,
      label: formatted,
      group: role.department,
      keywords: `${role.title} ${role.department} ${role.code}`.trim(),
      disabled: alreadySelectedElsewhere,
      trailingText: alreadySelectedElsewhere ? 'Sudah dipilih' : undefined,
    });
  }

  return options;
}

export function hydrateTembusanRows(raw?: string | null): string[] {
  const parsed = parseTembusanItems(raw);
  return parsed.length > 0 ? parsed : [''];
}

export function serializeTembusanRows(rows: readonly string[]): string {
  return rows
    .map((row) => row.trim())
    .filter((row) => row.length > 0)
    .join('\n');
}

export function hasDefaultPermissionTembusan(_category: SubmissionCategory): boolean {
  return false;
}

export function supportsCustomTembusan(
  category: SubmissionCategory,
  isIzinSakitHrOnly = false,
): boolean {
  if (
    category === 'form-checklist' ||
    category === 'surat-pkwt' ||
    category === 'surat-offering' ||
    category === 'pakta-integritas'
  ) {
    return false;
  }
  if (category === 'izin-sakit' && isIzinSakitHrOnly) return false;
  return true;
}

export function parseTembusanItems(raw?: string | null): string[] {
  if (!raw?.trim()) return [];
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/\*\*/g, '').trim())
    .filter((line) => line.length > 0 && !/^tembusan\s*:?$/i.test(line));
}

function normalizeTembusanBullet(line: string): string {
  const cleaned = line.replace(/\*\*/g, '').trim();
  if (!cleaned) return '';
  if (/^\d+[.)]\s+/.test(cleaned) || /^[-–—]\s+/.test(cleaned)) {
    return cleaned;
  }
  if (/^[•*]\s*/.test(cleaned)) {
    return `- ${cleaned.replace(/^[•*]\s*/, '').trim()}`;
  }
  return `- ${cleaned}`;
}

export function normalizeComparableTembusanText(line: string): string {
  return line
    .replace(/\*\*/g, '')
    .replace(/^[-–—•*]\s*/, '')
    .replace(/^\d+[.)]\s*/, '')
    .trim()
    .toLowerCase();
}

export function appendTembusanRecipient(
  currentValue: string,
  recipient: string,
): string {
  const cleanRecipient = recipient.trim();
  if (!cleanRecipient) return currentValue;
  const existingLines = parseTembusanItems(currentValue);
  const targetNorm = normalizeComparableTembusanText(cleanRecipient);
  const alreadyPresent = existingLines.some(
    (line) => normalizeComparableTembusanText(line) === targetNorm,
  );
  if (alreadyPresent) return existingLines.join('\n');
  return [...existingLines, cleanRecipient].join('\n');
}

export function resolveEffectiveTembusanLines(params: {
  category: SubmissionCategory;
  requestCcList?: string | null;
  detailsCcList?: string | null;
  defaultText?: string | null;
  isIzinSakitHrOnly?: boolean;
}): string[] {
  const {
    category,
    requestCcList,
    detailsCcList,
    defaultText,
    isIzinSakitHrOnly = false,
  } = params;

  if (!supportsCustomTembusan(category, isIzinSakitHrOnly)) {
    return [];
  }

  const explicitRaw = detailsCcList?.trim() || requestCcList?.trim() || '';
  if (explicitRaw) {
    return parseTembusanItems(explicitRaw)
      .map(normalizeTembusanBullet)
      .filter(Boolean);
  }

  if (defaultText?.trim()) {
    return parseTembusanItems(defaultText)
      .map(normalizeTembusanBullet)
      .filter(Boolean);
  }

  return [];
}
