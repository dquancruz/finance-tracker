import { timingSafeEqual } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';
import { isIP } from 'node:net';

export interface ClientIpSources {
  headers: IncomingHttpHeaders;
  ip?: string;
}

function headerIp(headers: IncomingHttpHeaders, name: string): string | null {
  const value = headers[name];
  return typeof value === 'string' && isIP(value) ? value : null;
}

function matches(sent: string | string[] | undefined, secret: string): boolean {
  if (typeof sent !== 'string') return false;
  const a = Buffer.from(sent);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Who a request is really from, for rate limiting.
 *
 * 1. `x-client-ip`, only with the secret the web server shares with the API:
 *    credential and Google sign-in reach the API from the web server.
 * 2. `x-real-ip`, only on Railway, whose edge proxy sets it.
 * 3. The socket address.
 */
export function resolveClientIp(
  { headers, ip }: ClientIpSources,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const secret = env['INTERNAL_API_SECRET'];
  if (secret && matches(headers['x-internal-secret'], secret)) {
    const forwarded = headerIp(headers, 'x-client-ip');
    if (forwarded) return forwarded;
  }
  if (env['RAILWAY_ENVIRONMENT_NAME']) {
    const real = headerIp(headers, 'x-real-ip');
    if (real) return real;
  }
  return ip ?? 'unknown';
}
