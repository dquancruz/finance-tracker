/**
 * Headers that tell the API which browser a server-side sign-in call is for, so
 * its rate limit counts that client instead of this web server. Server only:
 * `INTERNAL_API_SECRET` must never reach the browser.
 */
export function forwardedClientHeaders(
  incoming: Headers,
  env: Record<string, string | undefined> = process.env,
): Record<string, string> {
  const secret = env.INTERNAL_API_SECRET;
  // only Railway's edge is known to set x-real-ip; elsewhere a visitor could
  const ip = env.RAILWAY_ENVIRONMENT_NAME ? incoming.get("x-real-ip") : null;
  if (!secret || !ip) return {};
  return { "x-internal-secret": secret, "x-client-ip": ip };
}
