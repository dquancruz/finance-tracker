import { Controller, INestApplication, Post } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { Throttle, ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ClientThrottlerGuard } from './client-throttler.guard';

const SECRET = 's'.repeat(32);

@Controller()
class LoginController {
  @Throttle({ default: { limit: 2, ttl: 60000 } })
  @Post('login')
  login() {
    return {};
  }
}

describe('ClientThrottlerGuard', () => {
  const saved = { ...process.env };
  let app: INestApplication<App>;

  beforeEach(async () => {
    process.env['INTERNAL_API_SECRET'] = SECRET;
    delete process.env['RAILWAY_ENVIRONMENT_NAME'];
    const module = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot([{ limit: 100, ttl: 60000 }])],
      controllers: [LoginController],
      providers: [{ provide: APP_GUARD, useClass: ClientThrottlerGuard }],
    }).compile();
    app = module.createNestApplication<INestApplication<App>>();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    process.env = { ...saved };
  });

  const login = (headers: Record<string, string> = {}) =>
    request(app.getHttpServer()).post('/login').set(headers);
  const fromWeb = (ip: string, secret = SECRET) =>
    login({ 'x-internal-secret': secret, 'x-client-ip': ip });

  it('gives each client the web server forwards its own limit', async () => {
    await fromWeb('203.0.113.1').expect(201);
    await fromWeb('203.0.113.1').expect(201);
    await fromWeb('203.0.113.1').expect(429);

    await fromWeb('203.0.113.2').expect(201);
  });

  it('ignores a forwarded IP without the right secret', async () => {
    await fromWeb('203.0.113.1', 'x'.repeat(32)).expect(201);
    await fromWeb('203.0.113.2', 'wrong').expect(201);
    await login({ 'x-client-ip': '203.0.113.3' }).expect(429);
  });

  it('ignores x-real-ip off Railway', async () => {
    await login({ 'x-real-ip': '203.0.113.1' }).expect(201);
    await login({ 'x-real-ip': '203.0.113.2' }).expect(201);
    await login({ 'x-real-ip': '203.0.113.3' }).expect(429);
  });

  it('separates clients by x-real-ip on Railway', async () => {
    process.env['RAILWAY_ENVIRONMENT_NAME'] = 'production';

    await login({ 'x-real-ip': '203.0.113.1' }).expect(201);
    await login({ 'x-real-ip': '203.0.113.1' }).expect(201);
    await login({ 'x-real-ip': '203.0.113.1' }).expect(429);
    await login({ 'x-real-ip': '203.0.113.2' }).expect(201);
  });

  // production: the web server's own x-real-ip arrives next to the forwarded IP
  it('prefers the forwarded IP over x-real-ip on Railway', async () => {
    process.env['RAILWAY_ENVIRONMENT_NAME'] = 'production';
    const viaWeb = (ip: string) => fromWeb(ip).set('x-real-ip', '198.51.100.1');

    await viaWeb('203.0.113.1').expect(201);
    await viaWeb('203.0.113.1').expect(201);
    await viaWeb('203.0.113.1').expect(429);
    await viaWeb('203.0.113.2').expect(201);
  });

  it('counts an IPv6 /64 as one client', async () => {
    await fromWeb('2001:db8:1:1::1').expect(201);
    await fromWeb('2001:db8:1:1::2').expect(201);
    await fromWeb('2001:db8:1:1:ffff::3').expect(429);
    await fromWeb('2001:db8:1:2::1').expect(201);
  });

  it('falls back when the forwarded or real IP is not an address', async () => {
    process.env['RAILWAY_ENVIRONMENT_NAME'] = 'production';

    await fromWeb('abc').expect(201);
    await fromWeb('203.0.113.1, 203.0.113.2').expect(201);
    await login({ 'x-real-ip': 'nonsense' }).expect(429);
  });
});
