import { BadRequestException } from '@nestjs/common';
import type { ITransactionTemplate } from '@finance-tracker/shared';
import { EntryService, type EntryOptions } from './entry.service';

const accounts: Record<string, object> = {
  gtq: { currency: 'GTQ' },
  gtq2: { currency: 'GTQ' },
  usd: { currency: 'USD' },
  old: { currency: 'GTQ', archivedAt: new Date() },
};

describe('EntryService', () => {
  const accountModel = {
    findOne: jest.fn(({ _id }: { _id: string }) => ({
      exec: () => Promise.resolve(accounts[_id] ?? null),
    })),
  };
  const categories = {
    findOneForUser: jest.fn((id: string) =>
      Promise.resolve({ kind: id === 'legacy' ? undefined : id }),
    ),
  };
  const service = new EntryService(accountModel as never, categories as never);
  const resolve = (
    entry: Partial<ITransactionTemplate>,
    options?: EntryOptions,
  ) =>
    service.resolve(
      'user-1',
      { type: 'expense', accountId: 'gtq', amountMinor: 1, ...entry },
      options,
    );

  beforeEach(() => jest.clearAllMocks());

  it("takes the currency from the caller's live account", async () => {
    await expect(resolve({ accountId: 'usd' })).resolves.toMatchObject({
      currency: 'USD',
    });
    expect(accountModel.findOne).toHaveBeenCalledWith({
      _id: 'usd',
      userId: 'user-1',
      deletedAt: { $exists: false },
    });
  });

  it('looks the destination up by owner too', async () => {
    await expect(
      resolve({ type: 'transfer', toAccountId: 'someone-elses' }),
    ).rejects.toThrow('Account not found');
  });

  it.each([
    ['an unknown account', { accountId: 'nope' }],
    ['an archived account', { accountId: 'old' }],
    ['an archived destination', { type: 'transfer', toAccountId: 'old' }],
    [
      'income in a category without kind',
      { type: 'income', categoryId: 'legacy' },
    ],
    ['a destination on an expense', { toAccountId: 'gtq2' }],
    ['an amount received on income', { type: 'income', toAmountMinor: 1 }],
    ['a transfer without destination', { type: 'transfer' }],
    ['a transfer to itself', { type: 'transfer', toAccountId: 'gtq' }],
    [
      'a transfer with a category',
      { type: 'transfer', toAccountId: 'gtq2', categoryId: 'expense' },
    ],
    [
      'a cross-currency transfer without the amount received',
      { type: 'transfer', toAccountId: 'usd' },
    ],
    [
      'an amount received in the same currency',
      { type: 'transfer', toAccountId: 'gtq2', toAmountMinor: 1 },
    ],
    ['an income category on an expense', { categoryId: 'income' }],
    [
      'an expense category on income',
      { type: 'income', categoryId: 'expense' },
    ],
  ] as Array<[string, Partial<ITransactionTemplate>]>)(
    'rejects %s',
    async (_, entry) => {
      await expect(resolve(entry)).rejects.toThrow(BadRequestException);
    },
  );

  it.each([
    ['a cross-currency transfer', { toAccountId: 'usd', toAmountMinor: 13 }],
    ['a transfer in one currency', { toAccountId: 'gtq2' }],
  ])('accepts %s', async (_, entry) => {
    await expect(
      resolve({ type: 'transfer', ...entry }),
    ).resolves.toBeDefined();
  });

  it('accepts a category of the same kind', async () => {
    await expect(
      resolve({ type: 'income', categoryId: 'income' }),
    ).resolves.toBeDefined();
    expect(categories.findOneForUser).toHaveBeenCalledWith('income', 'user-1');
  });

  it('allows what the movement already had', async () => {
    await expect(
      resolve(
        { accountId: 'old', categoryId: 'income' },
        { keptAccountIds: ['old'], keptCategoryId: 'income' },
      ),
    ).resolves.toBeDefined();
    expect(categories.findOneForUser).not.toHaveBeenCalled();
  });
});
