/**
 * Generates a readable local reference number for leave requests saved in this browser.
 * Note: This number is NOT globally unique across devices/employees.
 * Authoritative sequential numbering will move to a server-side endpoint during future D1 migration.
 */
export function generateLocalLeaveDocumentNumber(
  prefix: string,
  requestDate: string,
  existingDocumentNumbers: readonly string[],
): string {
  const dateToken = requestDate.replaceAll('-', '');
  const base = `${prefix}-${dateToken}`;

  const usedSuffixes = new Set<number>();
  for (const docNo of existingDocumentNumbers) {
    if (docNo.startsWith(`${base}-`)) {
      const tail = docNo.slice(base.length + 1);
      if (/^\d+$/.test(tail)) {
        usedSuffixes.add(Number(tail));
      }
    }
  }

  let seq = 1;
  while (usedSuffixes.has(seq)) {
    seq += 1;
  }

  return `${base}-${String(seq).padStart(3, '0')}`;
}
