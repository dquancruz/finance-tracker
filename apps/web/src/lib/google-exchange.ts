import { isApiAuthResponse, type ApiAuthResponse } from "./api-auth-response";

/** Where NextAuth sends a Google sign-in that the API's allowlist refused. */
export const EMAIL_NOT_ALLOWED_PATH = "/login?error=EmailNotAllowed";

export class EmailNotAllowedError extends Error {}

export async function exchangeGoogleToken(
  idToken: string,
): Promise<ApiAuthResponse> {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  if (!apiUrl) throw new Error("NEXT_PUBLIC_API_URL is not configured");

  const response = await fetch(`${apiUrl}/auth/google`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
    cache: "no-store",
  });
  if (response.status === 403) throw new EmailNotAllowedError();
  if (!response.ok) throw new Error("Google API identity exchange failed");
  const body: unknown = await response.json();
  if (!isApiAuthResponse(body)) {
    throw new Error("Google API identity exchange returned an invalid user");
  }
  return body;
}

export function loginErrorMessage(code: string | null): string | null {
  return code === "EmailNotAllowed"
    ? "This email is not allowed to access this app."
    : null;
}
