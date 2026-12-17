const EMAIL_NOT_ALLOWED = "EmailNotAllowed";

/** Where NextAuth sends a Google sign-in that the API's allowlist refused. */
export const EMAIL_NOT_ALLOWED_PATH = `/login?error=${EMAIL_NOT_ALLOWED}`;

export function loginErrorMessage(code: string | null): string | null {
  return code === EMAIL_NOT_ALLOWED
    ? "This email is not allowed to access this app."
    : null;
}
