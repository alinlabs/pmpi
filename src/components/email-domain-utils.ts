export const DEFAULT_EMAIL_DOMAINS = [
  'pmpi.co.id',
  'gmail.com',
  'outlook.com',
] as const;

export interface EmailDomainMatchResult {
  shouldOpen: boolean;
  localPart: string;
  domainQuery: string;
  suggestions: string[];
}

/**
 * Computes email domain autocomplete suggestions once the user has typed "@".
 * Closes automatically when there is no "@", multiple "@", no matching domain,
 * or the domain already matches an available option completely.
 */
export function getEmailDomainSuggestions(
  rawValue: string,
  domains: readonly string[] = DEFAULT_EMAIL_DOMAINS,
): EmailDomainMatchResult {
  const atIndex = rawValue.indexOf('@');
  if (atIndex === -1) {
    return {
      shouldOpen: false,
      localPart: rawValue,
      domainQuery: '',
      suggestions: [],
    };
  }

  // Only suggest when there is a single "@" and no spaces in the address
  if (rawValue.indexOf('@', atIndex + 1) !== -1 || /\s/.test(rawValue)) {
    return {
      shouldOpen: false,
      localPart: rawValue.slice(0, atIndex),
      domainQuery: rawValue.slice(atIndex + 1),
      suggestions: [],
    };
  }

  const localPart = rawValue.slice(0, atIndex);
  const domainQuery = rawValue.slice(atIndex + 1).toLowerCase();

  const exactMatch = domains.some((domain) => domain.toLowerCase() === domainQuery);
  if (exactMatch) {
    return {
      shouldOpen: false,
      localPart,
      domainQuery,
      suggestions: [],
    };
  }

  const suggestions = domains.filter((domain) =>
    domain.toLowerCase().startsWith(domainQuery),
  );

  return {
    shouldOpen: suggestions.length > 0,
    localPart,
    domainQuery,
    suggestions,
  };
}

export function applyEmailDomainSuggestion(
  rawValue: string,
  domain: string,
): string {
  const atIndex = rawValue.indexOf('@');
  const localPart = (atIndex === -1 ? rawValue : rawValue.slice(0, atIndex)).trim();
  return `${localPart}@${domain}`;
}
