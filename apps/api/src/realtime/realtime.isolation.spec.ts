import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import { JWT_ALGORITHM, JWT_AUDIENCE, JWT_ISSUER } from '../auth/jwt.constants';
import { UsersService } from '../users/users.service';
import { RealtimeGateway } from './realtime.gateway';

const SECRET = 'test-secret';
const emails: Record<string, string> = { ana: 'ana@x.gt', beto: 'beto@x.gt' };

// Real sockets through the real gateway, so that rooms are what is tested
describe('RealtimeGateway: who receives an event', () => {
  let app: INestApplication;
  let gateway: RealtimeGateway;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      providers: [
        RealtimeGateway,
        { provide: JwtService, useValue: new JwtService({ secret: SECRET }) },
        { provide: ConfigService, useValue: { get: () => SECRET } },
        {
          provide: UsersService,
          useValue: {
            findById: (id: string) => Promise.resolve({ email: emails[id] }),
          },
        },
      ],
    }).compile();
    app = module.createNestApplication();
    await app.listen(0, '127.0.0.1');
    gateway = app.get(RealtimeGateway);
  });

  afterAll(async () => {
    sockets.forEach((socket) => socket.disconnect());
    await app.close();
  });

  /** Connected and already in its room. */
  const connect = async (userId: string): Promise<Socket> => {
    const server = app.getHttpServer() as Server;
    const { port } = server.address() as AddressInfo;
    const token = new JwtService({ secret: SECRET }).sign(
      { sub: userId, email: emails[userId] },
      {
        algorithm: JWT_ALGORITHM,
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      },
    );
    const socket = io(`http://127.0.0.1:${port}`, {
      auth: { token },
      transports: ['websocket'],
    });
    sockets.push(socket);
    await new Promise<void>((resolve, reject) => {
      socket.once('ready', () => resolve());
      socket.once('disconnect', (reason) => reject(new Error(reason)));
    });
    socket.off('disconnect');
    return socket;
  };

  const received = (socket: Socket): string[] => {
    const events: string[] = [];
    socket.onAny((event: string) => events.push(event));
    return events;
  };

  it('reaches every session of the owner and no other user', async () => {
    const [first, second, other] = await Promise.all([
      connect('ana'),
      connect('ana'),
      connect('beto'),
    ]);
    const mine = [received(first), received(second)];
    const theirs = received(other);
    const arrived = Promise.all(
      [first, second].map(
        (socket) =>
          new Promise<void>((resolve) =>
            socket.once('debt:paid', () => resolve()),
          ),
      ),
    );

    gateway.emitChange('ana', 'transaction:created', ['t1']);
    gateway.emitChange('ana', 'debt:paid', ['d1']);
    await arrived;
    // anything meant for the other user would be queued before this one
    const last = new Promise<void>((resolve) =>
      other.once('account:updated', () => resolve()),
    );
    gateway.emitChange('beto', 'account:updated', ['a1']);
    await last;

    for (const events of mine) {
      expect(events).toEqual(
        expect.arrayContaining(['transaction:created', 'debt:paid']),
      );
      expect(events).not.toContain('account:updated');
    }
    expect(theirs).toEqual(['account:updated']);
  });
});
