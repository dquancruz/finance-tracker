import { isApiAuthResponse, type ApiAuthResponse } from "./api-auth-response";
import { EMAIL_NOT_ALLOWED_PATH } from "./login-error";

export class EmailNotAllowedError extends Error {}

export async function exchangeGoogleToken(
  idToken: string,
  clientHeaders: Record<string, string> = {},
): Promise<ApiAuthResponse> {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  if (!apiUrl) throw new Error("NEXT_PUBLIC_API_URL is not configured");

  const response = await fetch(`${apiUrl}/auth/google`, {
    method: "POST",
    headers: { ...clientHeaders, "Content-Type": "application/json" },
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

/** What the NextAuth `signIn` callback returns when the exchange fails. */
export function googleSignInFailure(error: unknown): string | false {
  return error instanceof EmailNotAllowedError ? EMAIL_NOT_ALLOWED_PATH : false;
}
