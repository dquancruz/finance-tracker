import { ConfigService } from '@nestjs/config';
import { UnauthorizedException } from '@nestjs/common';
import { createSign, generateKeyPairSync, KeyObject } from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';
import { GoogleIdentityService } from './google-identity.service';

/**
 * Runs the real google-auth-library verification against locally signed tokens;
 * only the download of Google's public certificates is replaced. Catches
 * behaviour changes in library upgrades that a mocked client would hide.
 */
describe('GoogleIdentityService token verification', () => {
  const CLIENT_ID = 'google-client-id';
  const KEY_ID = 'test-key';
  const trusted = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const untrusted = generateKeyPairSync('rsa', { modulusLength: 2048 });

  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');

  function sign(
    claims: Record<string, unknown> = {},
    key: KeyObject = trusted.privateKey,
  ) {
    const now = Math.floor(Date.now() / 1000);
    const body = [
      encode({ alg: 'RS256', kid: KEY_ID, typ: 'JWT' }),
      encode({
        iss: 'https://accounts.google.com',
        aud: CLIENT_ID,
        sub: 'google-123',
        email: 'person@example.com',
        email_verified: true,
        name: 'Person',
        iat: now,
        exp: now + 300,
        ...claims,
      }),
    ].join('.');
    const signature = createSign('RSA-SHA256')
      .update(body)
      .sign(key, 'base64url');
    return `${body}.${signature}`;
  }

  let service: GoogleIdentityService;

  beforeEach(() => {
    const pem = trusted.publicKey.export({ type: 'spki', format: 'pem' });
    jest
      .spyOn(OAuth2Client.prototype, 'getFederatedSignonCertsAsync')
      .mockResolvedValue({
        certs: { [KEY_ID]: pem.toString() },
      } as never);
    service = new GoogleIdentityService({
      get: () => CLIENT_ID,
    } as unknown as ConfigService);
  });

  afterEach(() => jest.restoreAllMocks());

  it('accepts a token signed by a trusted key', async () => {
    await expect(service.verify(sign())).resolves.toMatchObject({
      providerId: 'google-123',
      email: 'person@example.com',
    });
  });

  const past = Math.floor(Date.now() / 1000) - 3600;

  it.each([
    ['a foreign signature', () => sign({}, untrusted.privateKey)],
    ['another audience', () => sign({ aud: 'someone-else' })],
    ['another issuer', () => sign({ iss: 'https://evil.example.com' })],
    ['an expired token', () => sign({ iat: past, exp: past + 60 })],
  ])('rejects %s', async (_label, token) => {
    await expect(service.verify(token())).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
