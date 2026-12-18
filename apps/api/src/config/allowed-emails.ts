/**
 * Parses `ALLOWED_EMAILS` (comma separated). `null` means the variable is not
 * set and sign-up is open; a set list is compared lower-cased and trimmed.
 */
export function parseAllowedEmails(value: string | undefined): string[] | null {
  if (value === undefined) return null;
  return value
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}
