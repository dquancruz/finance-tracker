import { ConflictException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';

jest.mock('argon2', () => ({
  hash: jest.fn(),
  verify: jest.fn(),
}));

describe('AuthService', () => {
  const user = {
    _id: { toString: () => 'user-1' },
    email: 'person@example.com',
    name: 'Person',
    avatar: undefined,
    passwordHash: 'password-hash',
    role: 'user' as const,
  };

  let usersService: {
    findByEmail: jest.Mock;
    create: jest.Mock;
    findOrCreateGoogleUser: jest.Mock;
  };
  let jwtService: { sign: jest.Mock };
  let allowedEmails: string | undefined;
  let service: AuthService;

  beforeEach(() => {
    jest.clearAllMocks();
    usersService = {
      findByEmail: jest.fn(),
      create: jest.fn(),
      findOrCreateGoogleUser: jest.fn(),
    };
    jwtService = { sign: jest.fn().mockReturnValue('api-token') };
    allowedEmails = undefined;
    service = new AuthService(
      usersService as unknown as UsersService,
      jwtService as unknown as JwtService,
      {
        get: (key: string) =>
          key === 'ALLOWED_EMAILS' ? allowedEmails : undefined,
      } as unknown as ConfigService,
    );
  });

  it('normalizes credential email addresses before lookup', async () => {
    usersService.findByEmail.mockResolvedValue(user);
    (argon2.verify as jest.Mock).mockResolvedValue(true);

    await expect(
      service.validateUser(' PERSON@Example.com ', 'password'),
    ).resolves.toBe(user);
    expect(usersService.findByEmail).toHaveBeenCalledWith('person@example.com');
  });

  it('returns null when the user does not exist', async () => {
    usersService.findByEmail.mockResolvedValue(null);

    await expect(
      service.validateUser('missing@example.com', 'password'),
    ).resolves.toBeNull();
    expect(argon2.verify).not.toHaveBeenCalled();
  });

  it('returns null when the password does not match', async () => {
    usersService.findByEmail.mockResolvedValue(user);
    (argon2.verify as jest.Mock).mockResolvedValue(false);

    await expect(
      service.validateUser(user.email, 'wrong-password'),
    ).resolves.toBeNull();
  });

  it('returns null for OAuth-only users without a password hash', async () => {
    usersService.findByEmail.mockResolvedValue({
      ...user,
      passwordHash: undefined,
    });

    await expect(
      service.validateUser(user.email, 'password'),
    ).resolves.toBeNull();
    expect(argon2.verify).not.toHaveBeenCalled();
  });

  it('registers a password user as unverified', async () => {
    usersService.findByEmail.mockResolvedValue(null);
    usersService.create.mockResolvedValue(user);
    (argon2.hash as jest.Mock).mockResolvedValue('hashed-password');

    const result = await service.register({
      name: 'Person',
      email: ' PERSON@Example.com ',
      password: 'password12',
    });

    expect(usersService.create).toHaveBeenCalledWith({
      name: 'Person',
      email: 'person@example.com',
      passwordHash: 'hashed-password',
      emailVerified: false,
    });
    expect(result.user.accessToken).toBe('api-token');
  });

  it('rejects duplicate email registration', async () => {
    usersService.findByEmail.mockResolvedValue(user);

    await expect(
      service.register({
        name: 'Person',
        email: user.email,
        password: 'password12',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(usersService.create).not.toHaveBeenCalled();
  });

  it('issues an API token for a verified Google identity', async () => {
    usersService.findOrCreateGoogleUser.mockResolvedValue(user);

    const result = await service.loginWithGoogle({
      providerId: 'google-123',
      email: user.email,
      name: user.name,
    });

    expect(result.user.accessToken).toBe('api-token');
    expect(jwtService.sign).toHaveBeenCalledWith({
      sub: 'user-1',
      email: user.email,
      role: 'user',
    });
  });

  describe('with ALLOWED_EMAILS set', () => {
    beforeEach(() => {
      allowedEmails = ' Person@Example.com , other@example.com';
    });

    const register = (email: string) =>
      service.register({ name: 'Person', email, password: 'password12' });
    const google = (email: string) =>
      service.loginWithGoogle({ providerId: 'g-1', email, name: 'Person' });

    it('lets a listed email register and use Google, ignoring case', async () => {
      usersService.findByEmail.mockResolvedValue(null);
      usersService.create.mockResolvedValue(user);
      usersService.findOrCreateGoogleUser.mockResolvedValue(user);

      await expect(register(' PERSON@example.com ')).resolves.toBeDefined();
      await expect(google('OTHER@example.com')).resolves.toBeDefined();
    });

    it('rejects the password of an existing account that is not listed', async () => {
      usersService.findByEmail.mockResolvedValue(user);
      (argon2.verify as jest.Mock).mockResolvedValue(true);

      await expect(
        service.validateUser('intruder@example.com', 'password'),
      ).resolves.toBeNull();
      expect(usersService.findByEmail).not.toHaveBeenCalled();
      await expect(
        service.validateUser(' PERSON@Example.com ', 'password'),
      ).resolves.toBe(user);
    });

    it('rejects an unlisted registration without looking the account up', async () => {
      await expect(register('intruder@example.com')).rejects.toThrow(
        new ForbiddenException('This email is not allowed to access this app.'),
      );
      expect(usersService.findByEmail).not.toHaveBeenCalled();
      expect(usersService.create).not.toHaveBeenCalled();
    });

    it('rejects an unlisted Google identity before touching users', async () => {
      await expect(google('intruder@example.com')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(usersService.findOrCreateGoogleUser).not.toHaveBeenCalled();
    });
  });
});
