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
import { AccountsController } from './accounts.controller';
import { AccountsService } from './accounts.service';

const SECRET = 'accounts-controller-spec-secret';
const ID = '0123456789abcdef01234567';

/** Over HTTP with the real guard; only the service and users are faked. */
describe('AccountsController', () => {
  let app: INestApplication<App>;
  let token: string;
  const service = {
    create: jest.fn().mockResolvedValue({}),
    findAllForUser: jest.fn().mockResolvedValue({}),
    findOneForUser: jest.fn().mockResolvedValue({}),
    update: jest.fn().mockResolvedValue({}),
    softDelete: jest.fn().mockResolvedValue({}),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [PassportModule],
      controllers: [AccountsController],
      providers: [
        JwtStrategy,
        { provide: AccountsService, useValue: service },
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
  const routes: Array<[Verb, string]> = [
    ['get', '/accounts'],
    ['get', `/accounts/${ID}`],
    ['post', '/accounts'],
    ['patch', `/accounts/${ID}`],
    ['delete', `/accounts/${ID}`],
  ];
  const send = (verb: Verb, path: string) =>
    request(app.getHttpServer())
      [verb](path)
      .set('Authorization', `Bearer ${token}`);

  it.each(routes)('%s %s needs a token', async (verb, path) => {
    await request(app.getHttpServer())[verb](path).expect(401);
    Object.values(service).forEach((fn) => expect(fn).not.toHaveBeenCalled());
  });

  it('takes the owner from the token on every route', async () => {
    await send('get', '/accounts').expect(200);
    await send('get', `/accounts/${ID}`).expect(200);
    await send('post', '/accounts')
      .send({ name: 'Wallet', type: 'cash' })
      .expect(201);
    await send('patch', `/accounts/${ID}`).send({ name: 'x' }).expect(200);
    await send('delete', `/accounts/${ID}`).expect(200);

    expect(service.findAllForUser).toHaveBeenCalledWith('user-1', {});
    expect(service.findOneForUser).toHaveBeenCalledWith(ID, 'user-1');
    expect(service.create).toHaveBeenCalledWith('user-1', expect.anything());
    expect(service.update).toHaveBeenCalledWith(
      ID,
      'user-1',
      expect.anything(),
    );
    expect(service.softDelete).toHaveBeenCalledWith(ID, 'user-1');
  });

  it.each(['get', 'patch', 'delete'] as const)(
    '%s answers 404 to a malformed id',
    async (verb) => {
      await send(verb, '/accounts/nope').expect(404);
      Object.values(service).forEach((fn) => expect(fn).not.toHaveBeenCalled());
    },
  );
});
