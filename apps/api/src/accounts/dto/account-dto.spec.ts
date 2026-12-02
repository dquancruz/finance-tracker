import { ArgumentMetadata, ValidationPipe } from '@nestjs/common';
import { CreateAccountDto } from './create-account.dto';
import { QueryAccountDto } from './query-account.dto';
import { UpdateAccountDto } from './update-account.dto';

// Same options as the global pipe in main.ts
const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});
const check = (
  metatype: ArgumentMetadata['metatype'],
  value: unknown,
  type: ArgumentMetadata['type'] = 'body',
) => pipe.transform(value, { type, metatype });

const account = { name: 'Wallet', type: 'cash' };

describe('account DTOs', () => {
  it('accepts a negative opening balance', async () => {
    await expect(
      check(CreateAccountDto, { ...account, openingBalanceMinor: -100 }),
    ).resolves.toBeDefined();
  });

  it.each([
    ['a decimal amount', { openingBalanceMinor: 10.5 }],
    ['an amount over the maximum', { openingBalanceMinor: 1e13 }],
    ['a negative credit limit', { creditLimitMinor: -1 }],
    ['a blank name', { name: '   ' }],
    ['an unknown type', { type: 'wallet' }],
    ['a lower case currency', { currency: 'gtq' }],
    ['a null currency', { currency: null }],
    ['an owner', { userId: 'someone-else' }],
    ['a stored balance', { balanceMinor: 1 }],
  ])('rejects %s on creation', async (_, extra) => {
    await expect(
      check(CreateAccountDto, { ...account, ...extra }),
    ).rejects.toThrow();
  });

  it.each([
    ['the currency', { currency: 'USD' }],
    ['the owner', { userId: 'someone-else' }],
    ['a deletion date', { deletedAt: null }],
    ['a null name', { name: null }],
    ['a null opening balance', { openingBalanceMinor: null }],
  ])('does not let an update change %s', async (_, body) => {
    await expect(check(UpdateAccountDto, body)).rejects.toThrow();
  });

  it.each([
    ['a decimal opening balance', { openingBalanceMinor: 1.5 }],
    ['an opening balance over the maximum', { openingBalanceMinor: 1e13 }],
    ['an opening balance under the minimum', { openingBalanceMinor: -1e13 }],
    ['a decimal credit limit', { creditLimitMinor: 1.5 }],
    ['a negative credit limit', { creditLimitMinor: -1 }],
    ['a credit limit over the maximum', { creditLimitMinor: 1e13 }],
  ])('rejects %s on update', async (_, body) => {
    await expect(check(UpdateAccountDto, body)).rejects.toThrow();
  });

  it.each([
    ['an empty page', { limit: '0' }],
    ['a fractional page size', { limit: '1.5' }],
    ['an unknown includeArchived', { includeArchived: 'yes' }],
  ])('rejects %s on listing', async (_, params) => {
    await expect(check(QueryAccountDto, params, 'query')).rejects.toThrow();
  });

  it('lets an update clear optional fields with null', async () => {
    await expect(
      check(UpdateAccountDto, { institution: null, creditLimitMinor: null }),
    ).resolves.toBeDefined();
  });

  it('reads the page size as a number and caps it', async () => {
    await expect(
      check(QueryAccountDto, { limit: '5' }, 'query'),
    ).resolves.toMatchObject({ limit: 5 });
    await expect(
      check(QueryAccountDto, { limit: '101' }, 'query'),
    ).rejects.toThrow();
    await expect(
      check(QueryAccountDto, { cursor: 'nope' }, 'query'),
    ).rejects.toThrow();
  });
});
