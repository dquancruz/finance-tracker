import { INestApplication, Type, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { JWT_ALGORITHM, JWT_AUDIENCE, JWT_ISSUER } from '../auth/jwt.constants';
import { JwtStrategy } from '../auth/strategies/jwt.strategy';
import { RecurringRulesController } from '../recurring-rules/recurring-rules.controller';
import { RecurringRulesService } from '../recurring-rules/recurring-rules.service';
import { UsersService } from '../users/users.service';
import { TransactionsController } from './transactions.controller';
import { TransactionsService } from './transactions.service';

const SECRET = 'transaction-controllers-spec-secret';
const ID = '0123456789abcdef01234567';
const template = { type: 'expense', accountId: ID, amountMinor: 1 };

describe.each([
  [
    '/transactions',
    TransactionsController as Type,
    TransactionsService as Type,
    { ...template, date: '2026-12-01' },
  ],
  [
    '/recurring-rules',
    RecurringRulesController as Type,
    RecurringRulesService as Type,
    {
      description: 'Rent',
      template,
      frequency: 'monthly',
      startDate: '2026-12-01',
    },
  ],
])('%s over HTTP', (path, controller, provider, body) => {
  let app: INestApplication<App>;
  let token: string;
  const service = {
    create: jest.fn().mockResolvedValue({}),
    findAllForUser: jest.fn().mockResolvedValue({}),
    findOneForUser: jest.fn().mockResolvedValue({}),
    update: jest.fn().mockResolvedValue({}),
    softDelete: jest.fn().mockResolvedValue({}),
  };
  const calls = () =>
    Object.values(service).reduce((n, fn) => n + fn.mock.calls.length, 0);

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [PassportModule],
      controllers: [controller],
      providers: [
        JwtStrategy,
        { provide: provider, useValue: service },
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

  it('needs a token on every route', async () => {
    const server = () => request(app.getHttpServer());
    await server().get(path).expect(401);
    await server().get(`${path}/${ID}`).expect(401);
    await server().post(path).expect(401);
    await server().patch(`${path}/${ID}`).expect(401);
    await server().delete(`${path}/${ID}`).expect(401);
    expect(calls()).toBe(0);
  });

  it('takes the owner from the token', async () => {
    await send('get', path).expect(200);
    await send('get', `${path}/${ID}`).expect(200);
    await send('post', path).send(body).expect(201);
    await send('patch', `${path}/${ID}`).send({}).expect(200);
    await send('delete', `${path}/${ID}`).expect(200);

    expect(service.findAllForUser).toHaveBeenCalledWith('user-1', {});
    expect(service.findOneForUser).toHaveBeenCalledWith(ID, 'user-1');
    expect(service.create).toHaveBeenCalledWith('user-1', expect.anything());
    expect(service.update).toHaveBeenCalledWith(ID, 'user-1', {});
    expect(service.softDelete).toHaveBeenCalledWith(ID, 'user-1');
  });

  it('answers 404 to a malformed id', async () => {
    await send('get', `${path}/nope`).expect(404);
    await send('patch', `${path}/nope`).expect(404);
    await send('delete', `${path}/nope`).expect(404);
    expect(calls()).toBe(0);
  });

  it('lower-cases the ids it is given', async () => {
    const upper = '0123456789ABCDEF01234567';
    const sent = { ...template, accountId: upper, toAccountId: upper };
    await send('post', path)
      .send(
        'template' in body ? { ...body, template: sent } : { ...body, ...sent },
      )
      .expect(201);
    await send('delete', `${path}/${upper}`).expect(200);

    const dto = (service.create.mock.calls as unknown[][])[0][1] as {
      template?: object;
    };
    expect(dto.template ?? dto).toMatchObject({
      accountId: ID,
      toAccountId: ID,
    });
    expect(service.softDelete).toHaveBeenCalledWith(ID, 'user-1');
  });

  const nested = (fields: object) =>
    'template' in body
      ? { ...body, template: { ...template, ...fields } }
      : { ...body, ...fields };

  it.each([
    ['a decimal amount', { amountMinor: 1.5 }],
    ['a zero amount', { amountMinor: 0 }],
    ['an amount over the maximum', { amountMinor: 1e13 }],
    ['a decimal amount received', { toAmountMinor: 1.5 }],
    ['a currency', { currency: 'USD' }],
    ['an owner', { userId: 'x' }],
    ['a debt', { debtId: ID }],
    ['a rule id', { recurringRuleId: ID }],
    ['an unknown type', { type: 'loan' }],
    ['a malformed account', { accountId: 'x' }],
  ])('does not accept %s', async (_, fields) => {
    await send('post', path).send(nested(fields)).expect(400);
    expect(calls()).toBe(0);
  });

  it.each([
    ['a date that does not exist', '2026-02-30'],
    ['a date with a time', '2026-02-01T10:00:00Z'],
  ])('does not accept %s', async (_, value) => {
    const key = 'template' in body ? 'startDate' : 'date';
    await send('post', path)
      .send({ ...body, [key]: value })
      .expect(400);
  });

  if (path === '/recurring-rules') {
    it.each([
      ['no template', undefined],
      ['a null template', null],
      ['a list as template', [template]],
    ])('does not accept %s', async (_, value) => {
      await send('post', path)
        .send({ ...body, template: value })
        .expect(400);
    });
  }
});
