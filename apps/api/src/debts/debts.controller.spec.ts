import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { JWT_ALGORITHM, JWT_AUDIENCE, JWT_ISSUER } from '../auth/jwt.constants';
import { JwtStrategy } from '../auth/strategies/jwt.strategy';
import { UsersService } from '../users/users.service';
import { DebtSummaryService } from './debt-summary.service';
import { DebtsController } from './debts.controller';
import { DebtsService } from './debts.service';

const SECRET = 'debts-controller-spec-secret';
const ID = '0123456789abcdef01234567';
const debt = {
  kind: 'loan',
  name: 'Car',
  principalMinor: 100,
  numInstallments: 2,
  startDate: '2026-12-01',
};

describe('DebtsController', () => {
  let app: INestApplication<App>;
  let token: string;
  const ok = () => jest.fn().mockResolvedValue({});
  const service = {
    create: ok(),
    findAllForUser: ok(),
    findOneForUser: ok(),
    update: ok(),
    softDelete: ok(),
    pay: ok(),
    unpay: ok(),
  };
  const summary = { summarize: ok() };
  const calls = () =>
    [...Object.values(service), summary.summarize].reduce(
      (n, fn) => n + fn.mock.calls.length,
      0,
    );

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [PassportModule],
      controllers: [DebtsController],
      providers: [
        JwtStrategy,
        { provide: DebtsService, useValue: service },
        { provide: DebtSummaryService, useValue: summary },
        { provide: ConfigService, useValue: { get: () => SECRET } },
        {
          provide: UsersService,
          useValue: { findById: () => ({ email: 'a@example.com' }) },
        },
      ],
    }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    token = new JwtService({ secret: SECRET }).sign(
      { sub: 'user-1', email: 'a@example.com' },
      {
        algorithm: JWT_ALGORITHM,
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      },
    );
  });
  afterAll(() => app.close());
  beforeEach(() => jest.clearAllMocks());

  type Verb = 'get' | 'post' | 'patch' | 'delete';
  const send = (verb: Verb, url: string) =>
    request(app.getHttpServer())
      [verb](url)
      .set('Authorization', `Bearer ${token}`);

  it.each([
    ['get', '/debts'],
    ['get', '/debts/summary'],
    ['get', `/debts/${ID}`],
    ['post', '/debts'],
    ['post', `/debts/${ID}/pay`],
    ['post', `/debts/${ID}/unpay`],
    ['patch', `/debts/${ID}`],
    ['delete', `/debts/${ID}`],
  ] as Array<[Verb, string]>)('%s %s needs a token', async (verb, url) => {
    await request(app.getHttpServer())[verb](url).expect(401);
    expect(calls()).toBe(0);
  });

  it('takes the owner from the token', async () => {
    await send('get', '/debts').expect(200);
    await send('get', '/debts/summary?displayCurrency=USD').expect(200);
    await send('get', `/debts/${ID}`).expect(200);
    await send('post', '/debts').send(debt).expect(201);
    await send('post', `/debts/${ID}/pay`).send({}).expect(201);
    await send('post', `/debts/${ID}/unpay`)
      .send({ installment: 1 })
      .expect(201);
    await send('patch', `/debts/${ID}`).send({}).expect(200);
    await send('delete', `/debts/${ID}`).expect(200);

    expect(summary.summarize).toHaveBeenCalledWith('user-1', 'USD');
    expect(service.findAllForUser).toHaveBeenCalledWith('user-1', {});
    expect(service.findOneForUser).toHaveBeenCalledWith(ID, 'user-1');
    expect(service.create).toHaveBeenCalledWith('user-1', expect.anything());
    expect(service.pay).toHaveBeenCalledWith(ID, 'user-1', {});
    expect(service.unpay).toHaveBeenCalledWith(ID, 'user-1', {
      installment: 1,
    });
    expect(service.update).toHaveBeenCalledWith(ID, 'user-1', {});
    expect(service.softDelete).toHaveBeenCalledWith(ID, 'user-1');
  });

  it.each([
    ['post', '/debts', { ...debt, principalMinor: 1.5 }],
    ['post', '/debts', { ...debt, principalMinor: 0 }],
    ['post', '/debts', { ...debt, numInstallments: 601 }],
    ['post', '/debts', { ...debt, interestRate: 11 }],
    ['post', '/debts', { ...debt, schedule: [] }],
    ['post', '/debts', { ...debt, userId: 'x' }],
    ['post', '/debts', { ...debt, startDate: '2026-02-30' }],
    ['patch', `/debts/${ID}`, { principalMinor: 1 }],
    ['patch', `/debts/${ID}`, { name: null }],
    ['post', `/debts/${ID}/pay`, { amountMinor: 1.5 }],
    ['post', `/debts/${ID}/pay`, { installment: 0 }],
    ['post', `/debts/${ID}/pay`, { accountId: 'x' }],
    ['post', `/debts/${ID}/pay`, { paidExternally: 'false' }],
    ['post', '/debts', { ...debt, paidInstallments: -1 }],
    ['post', '/debts', { ...debt, paidInstallments: 1.5 }],
    ['post', `/debts/${ID}/unpay`, {}],
    ['post', `/debts/${ID}/unpay`, { installment: 0 }],
    ['post', `/debts/${ID}/unpay`, { installment: 1.5 }],
    ['post', `/debts/${ID}/unpay`, { installment: 1, userId: 'x' }],
  ] as Array<[Verb, string, object]>)(
    '%s %s rejects %j',
    async (verb, url, body) => {
      await send(verb, url).send(body).expect(400);
      expect(calls()).toBe(0);
    },
  );

  it('answers 404 to a malformed id', async () => {
    await send('get', '/debts/nope').expect(404);
    await send('post', '/debts/nope/pay').expect(404);
    expect(calls()).toBe(0);
  });
});
