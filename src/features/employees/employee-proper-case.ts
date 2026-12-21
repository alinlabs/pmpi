import type {
  CreateEmployeeInput,
  EmergencyContact,
  EmployeeAddress,
  EmployeeDomicileAddress,
} from '../../data/schemas/employee-schema';

const REGION_UPPER_ACRONYMS = new Set(['DKI', 'DI', 'NAD', 'NTB', 'NTT', 'DIY', 'RI']);
const REGION_LOWER_WORDS = new Set(['di', 'ke', 'dari', 'dan', 'atau']);

const POSITION_UPPER_ACRONYMS = new Set([
  'HR',
  'HRGA',
  'GA',
  'SPV',
  'IT',
  'AR',
  'AP',
  'MO',
  'FAT',
  'GM',
  'VP',
  'CEO',
  'PKWT',
  'PKWTT',
]);

const POSITION_LOWER_WORDS = new Set(['and', 'dan', 'of', 'for', 'di']);

const POSITION_SPECIAL_WORDS: Record<string, string> = {
  'E-COMMERCE': 'E-Commerce',
};

const ADDRESS_UPPER_ACRONYMS = new Set([
  'RT',
  'RW',
  'DKI',
  'DI',
  'DIY',
  'NAD',
  'NTB',
  'NTT',
  'GBA',
  'PT',
  'CV',
  'IIC',
  'II',
  'III',
  'IV',
  'VI',
  'VII',
  'VIII',
  'IX',
  'XI',
  'XII',
  'XIII',
  'XIV',
  'XV',
  'XVI',
  'XVII',
  'XVIII',
  'XIX',
  'XX',
]);

const ADDRESS_ROMAN_SINGLE_LETTERS = new Set(['I', 'V', 'X']);

const ADDRESS_LOWER_WORDS = new Set(['di', 'ke', 'dari', 'dan', 'atau']);

const ADDRESS_ABBREVIATIONS: Record<string, string> = {
  JL: 'Jl.',
  JLN: 'Jln.',
  GG: 'Gg.',
  NO: 'No.',
  KP: 'Kp.',
  KEL: 'Kel.',
  KEC: 'Kec.',
  KAB: 'Kab.',
  PROV: 'Prov.',
  KOMP: 'Komp.',
  LING: 'Ling.',
  LINK: 'Link.',
  LR: 'Lr.',
  BLOK: 'Blok',
  PERUM: 'Perum',
  TRS: 'Trs',
  KMP: 'Kmp.',
  TIM: 'Tim.',
};

function collapseSpaces(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

export function isAllUpperCaseText(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  return /[A-Z]/.test(trimmed) && !/[a-z]/.test(trimmed);
}

export function isAllLowerCaseText(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  return /[a-z]/.test(trimmed) && !/[A-Z]/.test(trimmed);
}

function shouldNormalizeCasing(value: string, force?: boolean): boolean {
  if (force) return true;
  return isAllUpperCaseText(value) || isAllLowerCaseText(value);
}

function capitalizeWordSegment(segment: string): string {
  if (!segment) return '';
  const lower = segment.toLowerCase();
  if (lower.includes("'")) {
    const parts = lower.split("'");
    return parts
      .map((part, idx) => {
        if (!part) return '';
        if (idx === 0) {
          return part.charAt(0).toUpperCase() + part.slice(1);
        }
        // Keep O'Connor / D'Angelo style capitalized after single-letter prefix
        if (idx === 1 && parts[0].length === 1) {
          return part.charAt(0).toUpperCase() + part.slice(1);
        }
        return part;
      })
      .join("'");
  }
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export function formatProperPersonName(
  raw: string,
  options?: { force?: boolean },
): string {
  const cleaned = collapseSpaces(raw);
  if (!cleaned) return '';
  if (!shouldNormalizeCasing(cleaned, options?.force)) {
    return cleaned;
  }

  return cleaned
    .split(' ')
    .map((word) =>
      word
        .split('-')
        .map((subWord) =>
          subWord.replace(/[A-Za-z][A-Za-z']*/g, (alpha) =>
            capitalizeWordSegment(alpha),
          ),
        )
        .join('-'),
    )
    .join(' ');
}

const PERSON_ROMAN_SUFFIXES = new Set([
  'II',
  'III',
  'IV',
  'VI',
  'VII',
  'VIII',
  'IX',
]);

function formatDottedTitleOrInitialToken(token: string): string {
  if (/[a-z]/.test(token) && /[A-Z]/.test(token)) {
    return token;
  }
  const match = token.match(
    /^([^A-Za-z]*)((?:[A-Za-z]+\.)+[A-Za-z]*)([^A-Za-z]*)$/,
  );
  if (!match) {
    return token;
  }
  const [, prefix, core, suffix] = match;
  const formattedCore = core
    .split('.')
    .map((part) => {
      if (!part) return '';
      if (part.length === 1) {
        return part.toUpperCase();
      }
      return capitalizeWordSegment(part);
    })
    .join('.');
  return `${prefix}${formattedCore}${suffix}`;
}

export function formatContractPersonName(raw: string): string {
  const cleaned = collapseSpaces(raw);
  if (!cleaned) return '';

  const allLower = isAllLowerCaseText(cleaned);

  return cleaned
    .split(' ')
    .map((word) =>
      word
        .split('-')
        .map((subWord) => {
          if (!subWord) return '';
          if (subWord.includes('.')) {
            const dotted = formatDottedTitleOrInitialToken(subWord);
            if (dotted !== subWord || /[A-Za-z]\.[A-Za-z.]/.test(subWord)) {
              return dotted;
            }
          }
          return subWord.replace(/[A-Za-z][A-Za-z']*/g, (alpha) => {
            if (PERSON_ROMAN_SUFFIXES.has(alpha)) {
              return alpha;
            }
            if (alpha.length === 1) {
              return alpha.toUpperCase();
            }
            if (allLower || isAllUpperCaseText(alpha) || /[A-Z]{2,}/.test(alpha)) {
              return capitalizeWordSegment(alpha);
            }
            return alpha;
          });
        })
        .join('-'),
    )
    .join(' ');
}

export function formatProperRegionName(
  raw: string,
  options?: { force?: boolean },
): string {
  const cleaned = collapseSpaces(raw);
  if (!cleaned) return '';
  if (!shouldNormalizeCasing(cleaned, options?.force)) {
    return cleaned;
  }

  return cleaned
    .split(' ')
    .map((word, index) => {
      const upper = word.toUpperCase();
      if (REGION_UPPER_ACRONYMS.has(upper)) {
        return upper;
      }
      if (upper === 'KAB' || upper === 'KAB.') {
        return 'Kab.';
      }
      if (upper === 'KEC' || upper === 'KEC.') {
        return 'Kec.';
      }
      if (upper === 'KEL' || upper === 'KEL.') {
        return 'Kel.';
      }
      if (upper === 'PROV' || upper === 'PROV.') {
        return 'Prov.';
      }
      const lower = word.toLowerCase();
      if (index > 0 && REGION_LOWER_WORDS.has(lower)) {
        return lower;
      }
      return word
        .split('-')
        .map((segment) => capitalizeWordSegment(segment))
        .join('-');
    })
    .join(' ');
}

export function simplifyProvinceName(
  raw: string,
  options?: { force?: boolean },
): string {
  const formatted = formatProperRegionName(raw, options);
  if (!formatted) return '';

  const withoutPrefix = collapseSpaces(
    formatted.replace(/^(?:provinsi|prov\.?)\s+/i, ''),
  );
  if (!withoutPrefix) return '';

  if (/^(?:daerah\s+khusus\s+ibu\s*kota|d\.?\s*k\.?\s*i\.?)\s+jakarta$/i.test(withoutPrefix)) {
    return 'DKI Jakarta';
  }
  if (/^(?:daerah\s+istimewa|d\.?\s*i\.?\s*y?\.?)\s+(?:yogyakarta|jogjakarta)$/i.test(withoutPrefix)) {
    return 'DIY Yogyakarta';
  }
  if (/^(?:(?:daerah\s+istimewa|d\.?\s*i\.?)\s+aceh|nanggroe\s+aceh\s+darussalam|nad)$/i.test(withoutPrefix)) {
    return 'Aceh';
  }

  return withoutPrefix;
}

export function simplifyCityName(
  raw: string,
  options?: { force?: boolean },
): string {
  const formatted = formatProperRegionName(raw, options);
  if (!formatted) return '';

  const withoutAdmin = collapseSpaces(
    formatted.replace(/^(?:kota|kabupaten|kab\.?)\s+administrasi\s+/i, ''),
  );
  if (!withoutAdmin) return '';

  const simplifiedJakarta = withoutAdmin.match(
    /^(?:kota|kabupaten|kab\.?)\s+(jakarta\s+(?:pusat|utara|selatan|timur|barat))$/i,
  );
  if (simplifiedJakarta) {
    return formatProperRegionName(simplifiedJakarta[1], { force: true });
  }

  if (/^(?:(?:kabupaten|kab\.?)\s+)?kepulauan(?:\s+seribu)?$/i.test(withoutAdmin)) {
    return 'Kepulauan Seribu';
  }

  return withoutAdmin;
}

export function formatProperPosition(
  raw: string,
  options?: { force?: boolean },
): string {
  const cleaned = collapseSpaces(raw);
  if (!cleaned) return '';
  if (!shouldNormalizeCasing(cleaned, options?.force)) {
    return cleaned;
  }

  return cleaned
    .split(' ')
    .map((word, index) => {
      const upper = word.toUpperCase();
      if (POSITION_SPECIAL_WORDS[upper]) {
        return POSITION_SPECIAL_WORDS[upper];
      }
      if (POSITION_UPPER_ACRONYMS.has(upper)) {
        return upper;
      }
      const lower = word.toLowerCase();
      if (index > 0 && POSITION_LOWER_WORDS.has(lower)) {
        return lower;
      }
      return word
        .split('-')
        .map((segment) => {
          const segUpper = segment.toUpperCase();
          if (POSITION_UPPER_ACRONYMS.has(segUpper)) {
            return segUpper;
          }
          return capitalizeWordSegment(segment);
        })
        .join('-');
    })
    .join(' ');
}

function precleanAddressDetailSpacing(input: string): string {
  let text = collapseSpaces(input);
  if (!text) return '';

  // Fix missing spaces after Indonesian address prefixes like KEC.KOSAMBI, KOMP.GBA-I, NO.26B, RT.008
  text = text.replace(
    /\b(JL|JLN|GG|NO|KP|KEL|KEC|KAB|PROV|KOMP|LR|LING|LINK)\.(?=[A-Za-z0-9])/gi,
    '$1. ',
  );
  // Normalize "RT006/RW002", "RT004/RW001", "RT04/ RW 04", "RT.008", "RW.002"
  text = text.replace(/\b(RT|RW)\.?(?=\d)/gi, '$1 ');
  // Normalize "BLOK." -> "BLOK"
  text = text.replace(/\bBLOK\./gi, 'BLOK');
  // Normalize tight slash spacing around RT / RW like "RT 02/ RW 09" -> "RT 02/RW 09"
  text = text.replace(/\b(RT\s+\d+)\s*\/\s*(RW\s+\d+)\b/gi, '$1/$2');
  text = text.replace(/\b(RT\s+\d+)\s*\/\s*(\d+)\b/gi, '$1/$2');
  // Fix "RT. 002" -> "RT 002" and "RW. 006" -> "RW 006"
  text = text.replace(/\b(RT|RW)\.\s+(\d+)/gi, '$1 $2');

  return collapseSpaces(text);
}

function formatAddressSubToken(
  token: string,
  wordIndex: number,
  inDigitBearingCode = false,
): string {
  const tokenHasDigitAndAlpha =
    inDigitBearingCode || (/[A-Za-z]/.test(token) && /\d/.test(token));

  // Handle slash-separated subtokens like "III/7", "B2/17", "GW-12/6", "RT/RW", "SUTRA/"
  if (token.includes('/')) {
    return token
      .split('/')
      .map((part, idx) =>
        part
          ? formatAddressSubToken(part, wordIndex + idx, tokenHasDigitAndAlpha)
          : '',
      )
      .join('/');
  }

  // Handle hyphenated subtokens like "GW-12", "GBA-I", "A-8"
  if (token.includes('-')) {
    return token
      .split('-')
      .map((part, idx) =>
        part
          ? formatAddressSubToken(part, wordIndex + idx, tokenHasDigitAndAlpha)
          : '',
      )
      .join('-');
  }

  // Preserve surrounding quotes or trailing punctuation while formatting the inner token
  const match = token.match(/^([^A-Za-z0-9]*)([A-Za-z0-9.]+)([^A-Za-z0-9]*)$/);
  if (!match) return token;

  const [, prefixPunct, coreWithDots, suffixPunct] = match;
  const hadTrailingDot = coreWithDots.endsWith('.');
  const core = hadTrailingDot ? coreWithDots.slice(0, -1) : coreWithDots;
  const upper = core.toUpperCase();
  const lower = core.toLowerCase();

  // Abbreviation handling (e.g., JL / JL. -> Jl., KEC / KEC. -> Kec., NO / NO. -> No.)
  if (ADDRESS_ABBREVIATIONS[upper]) {
    const formatted = ADDRESS_ABBREVIATIONS[upper];
    if (formatted.endsWith('.')) {
      return `${prefixPunct}${formatted}${suffixPunct}`;
    }
    return `${prefixPunct}${formatted}${hadTrailingDot ? '.' : ''}${suffixPunct}`;
  }

  // Alphanumeric unit/block codes containing both letters and digits stay uppercase (12A, B2, U1, 26B)
  // Also preserve short 1-3 letter block codes attached via '-' or '/' to digits (e.g. GW-12/6, HD/2, DJ/17)
  if (
    (/[A-Za-z]/.test(core) && /\d/.test(core)) ||
    (inDigitBearingCode && /^[A-Za-z]{1,3}$/.test(core))
  ) {
    return `${prefixPunct}${upper}${hadTrailingDot ? '.' : ''}${suffixPunct}`;
  }

  // Known acronyms / Roman numerals (II..XX, RT, RW, DKI, GBA, IIC)
  if (ADDRESS_UPPER_ACRONYMS.has(upper)) {
    return `${prefixPunct}${upper}${hadTrailingDot ? '.' : ''}${suffixPunct}`;
  }

  // Single-letter Roman numerals / block letters (I, V, X, A, B, C, D) -> capitalized
  if (core.length === 1 && /[A-Za-z]/.test(core)) {
    if (ADDRESS_ROMAN_SINGLE_LETTERS.has(upper)) {
      return `${prefixPunct}${upper}${hadTrailingDot ? '.' : ''}${suffixPunct}`;
    }
    return `${prefixPunct}${upper}${hadTrailingDot ? '.' : ''}${suffixPunct}`;
  }

  if (wordIndex > 0 && ADDRESS_LOWER_WORDS.has(lower)) {
    return `${prefixPunct}${lower}${hadTrailingDot ? '.' : ''}${suffixPunct}`;
  }

  return `${prefixPunct}${capitalizeWordSegment(core)}${hadTrailingDot ? '.' : ''}${suffixPunct}`;
}

export function formatProperAddressDetail(
  raw: string,
  options?: { force?: boolean },
): string {
  const cleaned = collapseSpaces(raw);
  if (!cleaned) return '';
  if (!shouldNormalizeCasing(cleaned, options?.force)) {
    return cleaned;
  }

  const spaced = precleanAddressDetailSpacing(cleaned);
  return spaced
    .split(' ')
    .map((word, index) => formatAddressSubToken(word, index))
    .join(' ');
}

export function formatProperEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

function normalizeAddressFields<T extends Partial<EmployeeAddress>>(
  address: T | undefined,
  options?: { force?: boolean },
): T | undefined {
  if (!address) return undefined;
  return {
    ...address,
    province:
      address.province !== undefined
        ? simplifyProvinceName(address.province, options)
        : address.province,
    city:
      address.city !== undefined
        ? simplifyCityName(address.city, options)
        : address.city,
    district:
      address.district !== undefined
        ? formatProperRegionName(address.district, options)
        : address.district,
    village:
      address.village !== undefined
        ? formatProperRegionName(address.village, options)
        : address.village,
    detail:
      address.detail !== undefined
        ? formatProperAddressDetail(address.detail, options)
        : address.detail,
  };
}

function normalizeEmergencyContacts(
  contacts: readonly EmergencyContact[] | undefined,
  options?: { force?: boolean },
): EmergencyContact[] | undefined {
  if (!contacts) return undefined;
  return contacts.map((contact) => ({
    ...contact,
    relationship: formatProperPersonName(contact.relationship, options),
    fullName: formatProperPersonName(contact.fullName, options),
  }));
}

export const CANONICAL_FINANCE_DEPARTMENT = 'Finance, Accounting & Tax';

const FINANCE_DEPARTMENT_ALIASES = new Set<string>([
  'finance',
  'finance accounting',
  'finance & accounting',
  'finance and accounting',
  'finance dan accounting',
  'finance accounting tax',
  'finance accounting & tax',
  'finance accounting and tax',
  'finance accounting dan tax',
  'finance, accounting tax',
  'finance, accounting & tax',
  'finance, accounting and tax',
  'finance, accounting dan tax',
  'finance, accounting, & tax',
  'finance, accounting, and tax',
  'finance, accounting, dan tax',
  'finance, accounting, tax',
  'finance accounting & pajak',
  'finance, accounting & pajak',
  'fat',
  'f.a.t',
  'f.a.t.',
]);

export function normalizeDepartmentName(value: string): string {
  const trimmed = value.replace(/\s+/g, ' ').trim();
  if (!trimmed) return '';
  const comparable = trimmed
    .toLowerCase()
    .replace(/\s*,\s*/g, ', ')
    .replace(/\s*&\s*/g, ' & ')
    .replace(/\s+/g, ' ')
    .trim();
  if (FINANCE_DEPARTMENT_ALIASES.has(comparable)) {
    return CANONICAL_FINANCE_DEPARTMENT;
  }
  return trimmed;
}

export function normalizeEmployeeRecordCasing<
  T extends Partial<CreateEmployeeInput> & {
    ktpAddress?: EmployeeAddress;
    domicileAddress?: EmployeeDomicileAddress;
  },
>(record: T, options?: { force?: boolean }): T {
  const next = { ...record };

  if (typeof next.fullName === 'string') {
    next.fullName = formatProperPersonName(next.fullName, options);
  }
  if (typeof next.birthPlace === 'string') {
    next.birthPlace = next.birthPlace.trim()
      ? formatProperRegionName(next.birthPlace, options)
      : '';
  }
  if (typeof next.email === 'string') {
    next.email = next.email.trim() ? formatProperEmail(next.email) : '';
  }
  if (typeof next.position === 'string') {
    next.position = formatProperPosition(next.position, options);
  }
  if (typeof next.department === 'string') {
    next.department = normalizeDepartmentName(next.department);
  }
  if (next.ktpAddress) {
    next.ktpAddress = normalizeAddressFields(next.ktpAddress, options);
  }
  if (next.domicileAddress) {
    next.domicileAddress = normalizeAddressFields(next.domicileAddress, options);
  }
  if (next.emergencyContacts) {
    next.emergencyContacts = normalizeEmergencyContacts(next.emergencyContacts, options);
  }

  return next;
}
