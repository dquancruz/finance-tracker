import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { model as mongooseModel } from 'mongoose';
import { DebtsService } from './debts.service';
import type { CreateDebtDto } from './dto/debt.dto';
import { DebtSchema } from './schemas/debt.schema';

const DebtModel = mongooseModel('DebtSpec', DebtSchema);
const day = (date: string) => new Date(date);
const exec = (result: unknown) => ({
  sort: jest.fn().mockReturnThis(),
  limit: jest.fn().mockReturnThis(),
  exec: jest.fn().mockResolvedValue(result),
});
const saving = (fields: Record<string, unknown>) => {
  const doc = new DebtModel(fields);
  jest.spyOn(doc, 'save').mockImplementation(async () => {
    await doc.validate();
    return doc;
  });
  return doc;
};
const row = (n: number, extra: object = {}) => ({
  n,
  dueDate: day(`2026-1${n}-02`),
  principalMinor: 3000,
  interestMinor: 0,
  totalDueMinor: 3000,
  ...extra,
});
const stored = (fields: object = {}) =>
  saving({
    userId: 'user-1',
    kind: 'card_installment',
    name: 'TV',
    accountId: 'card',
    currency: 'GTQ',
    principalMinor: 6000,
    numInstallments: 2,
    interestType: 'none',
    startDate: day('2026-10-02'),
    schedule: [row(1), row(2)],
    updatedAt: day('2026-10-02'),
    ...fields,
  });

describe('DebtsService', () => {
  const debts = Object.assign(
    jest.fn((fields: Record<string, unknown>) => saving(fields)),
    {
      find: jest.fn(),
      findOne: jest.fn(),
      updateOne: jest.fn(),
      findOneAndUpdate: jest.fn(),
    },
  );
  const accounts = { findOne: jest.fn() };
  const saveTransaction = jest.fn();
  const transactions = Object.assign(
    jest.fn((fields: object) => ({
      save: () => saveTransaction(fields) as Promise<object>,
    })),
    { updateMany: jest.fn() },
  );
  const entries = { resolve: jest.fn() };
  const realtime = { emitChange: jest.fn() };
  const service = new DebtsService(
    debts as never,
    accounts as never,
    transactions as never,
    entries as never,
    realtime as never,
  );
  const found = (doc: unknown) => debts.findOne.mockReturnValue(exec(doc));
  const card = (fields: object = {}) =>
    accounts.findOne.mockReturnValue(
      exec({ type: 'credit_card', currency: 'USD', ...fields }),
    );
  const owned = { userId: 'user-1', deletedAt: { $exists: false } };

  beforeEach(() => {
    jest.useFakeTimers({ now: day('2026-12-02T18:00:00Z') });
    jest.clearAllMocks();
    transactions.updateMany.mockReturnValue(exec({}));
    debts.updateOne.mockReturnValue(exec({ matchedCount: 1 }));
    saveTransaction.mockImplementation((t: object) => Promise.resolve(t));
    entries.resolve.mockImplementation((_: string, entry: object) =>
      Promise.resolve({ entry, currency: 'GTQ' }),
    );
  });
  afterEach(() => jest.useRealTimers());

  const dto: CreateDebtDto = {
    kind: 'loan',
    name: 'Car',
    principalMinor: 1000,
    numInstallments: 3,
    startDate: '2026-01-31',
  };

  describe('create', () => {
    it('builds a schedule that adds up, due monthly', async () => {
      const debt = await service.create('user-1', dto);

      expect(debt).toMatchObject({ userId: 'user-1', currency: 'GTQ' });
      expect(debt.schedule.map((r) => [r.n, r.totalDueMinor])).toEqual([
        [1, 333],
        [2, 333],
        [3, 334],
      ]);
      expect(debt.schedule[1].dueDate).toEqual(day('2026-03-31'));
    });

    it('marks the first installments of a debt already started', async () => {
      const debt = await service.create('user-1', {
        ...dto,
        paidInstallments: 2,
      });

      expect(debt.schedule.map((r) => [r.paidExternally, r.paidAt])).toEqual([
        [true, debt.schedule[0].dueDate],
        [true, debt.schedule[1].dueDate],
        [undefined, undefined],
      ]);
      expect(debt.closedAt).toBeUndefined();
      expect(saveTransaction).not.toHaveBeenCalled();
    });

    it('closes a debt that arrives fully paid', async () => {
      const debt = await service.create('user-1', {
        ...dto,
        paidInstallments: 3,
      });

      expect(debt.closedAt).toEqual(debt.schedule[2].dueDate);
    });

    it('rejects more paid installments than there are', async () => {
      await expect(
        service.create('user-1', { ...dto, paidInstallments: 4 }),
      ).rejects.toThrow(BadRequestException);
    });

    it('charges interest on the principal', async () => {
      const debt = await service.create('user-1', {
        ...dto,
        principalMinor: 120000,
        numInstallments: 12,
        interestType: 'simple',
        interestRate: 0.12,
      });

      expect(debt.schedule.reduce((s, r) => s + r.interestMinor, 0)).toBe(
        14400,
      );
    });

    it("takes the currency of the caller's card", async () => {
      card();

      const debt = await service.create('user-1', {
        ...dto,
        kind: 'card_installment',
        accountId: 'card',
      });

      expect(debt.currency).toBe('USD');
      expect(accounts.findOne).toHaveBeenCalledWith({ _id: 'card', ...owned });
    });

    it.each([
      ['an account on a loan', { accountId: 'card' }, {}],
      [
        'an account that is not a card',
        { kind: 'card_installment', accountId: 'a' },
        { type: 'savings' },
      ],
      [
        'an archived card',
        { kind: 'card_installment', accountId: 'a' },
        { archivedAt: new Date() },
      ],
      [
        "a currency other than the card's",
        { kind: 'card_installment', accountId: 'a', currency: 'GTQ' },
        {},
      ],
      ['interest without a rate', { interestType: 'compound' }, {}],
      ['installments of nothing', { principalMinor: 2 }, {}],
      [
        'compound installments of nothing',
        {
          principalMinor: 100,
          numInstallments: 60,
          interestType: 'compound',
          interestRate: 0.01,
        },
        {},
      ],
      ['a rate without a type of interest', { interestRate: 0.18 }, {}],
    ])('rejects %s', async (_, extra, account) => {
      card(account);

      await expect(
        service.create('user-1', { ...dto, ...extra } as CreateDebtDto),
      ).rejects.toThrow(BadRequestException);
      expect(debts).not.toHaveBeenCalled();
    });
  });

  it('rejects a card that is not found among the caller’s', async () => {
    accounts.findOne.mockReturnValue(exec(null));

    await expect(
      service.create('user-1', {
        ...dto,
        kind: 'card_installment',
        accountId: 'someone-elses',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(debts).not.toHaveBeenCalled();
  });

  it('lists only live debts of the caller', async () => {
    debts.find.mockReturnValue(exec([]));

    await service.findAllForUser('user-1', { cursor: 'c' });

    expect(debts.find).toHaveBeenCalledWith({ ...owned, _id: { $gt: 'c' } });
  });

  it.each([
    ['reading', () => service.findOneForUser('d', 'user-1')],
    ['updating', () => service.update('d', 'user-1', {})],
    ['deleting', () => service.softDelete('d', 'user-1')],
    ['paying', () => service.pay('d', 'user-1', {})],
  ])('answers 404 when %s a debt that is not the caller’s', async (_, act) => {
    found(null);

    await expect(act()).rejects.toThrow(NotFoundException);
    expect(debts.findOne).toHaveBeenCalledWith({ _id: 'd', ...owned });
    expect(saveTransaction).not.toHaveBeenCalled();
  });

  it('soft deletes', async () => {
    found(stored());

    const debt = await service.softDelete('d', 'user-1');

    expect(debt.deletedAt).toBeInstanceOf(Date);
    // its payments stay, no longer tied to it
    expect(transactions.updateMany).toHaveBeenCalledWith(
      { userId: 'user-1', debtId: 'd' },
      { $unset: { debtId: 1 } },
    );
  });

  describe('update', () => {
    const written = async (dtoIn: object, fields: object = {}) => {
      found(stored(fields));
      debts.findOneAndUpdate.mockReturnValue(exec({}));
      await service.update('d', 'user-1', dtoIn);
      return debts.findOneAndUpdate.mock.calls[0] as [
        object,
        { $set: Record<string, unknown>; $unset: object },
      ];
    };

    it('recalculates only unpaid rows, if nothing changed meanwhile', async () => {
      const paid = row(1, {
        paidAt: day('2026-11-02'),
        transactionId: 't',
        paidMinor: 3035,
        paidExternally: true,
      });

      const [filter, changes] = await written(
        { interestType: 'simple', interestRate: 0.12 },
        { schedule: [paid, row(2)] },
      );

      expect(filter).toEqual({
        _id: 'd',
        userId: 'user-1',
        updatedAt: day('2026-10-02'),
      });
      const rows = changes.$set.schedule as Array<Record<string, unknown>>;
      expect(rows[0]).toMatchObject({
        n: 1,
        interestMinor: 0,
        transactionId: 't',
        paidMinor: 3035,
        paidExternally: true,
      });
      expect(rows[1]).toMatchObject({
        n: 2,
        interestMinor: 30,
        totalDueMinor: 3030,
      });
    });

    const withInterest = { interestType: 'simple', interestRate: 0.12 };

    it('recalculates when only the rate changes', async () => {
      const [, changes] = await written({ interestRate: 0.24 }, withInterest);

      expect(changes.$set.interestRate).toBe(0.24);
      const rows = changes.$set.schedule as Array<{ interestMinor: number }>;
      // 24% of 6000 over two months
      expect(rows.map((r) => r.interestMinor)).toEqual([120, 120]);
    });

    it('drops the rate along with the interest', async () => {
      const [, changes] = await written({ interestType: 'none' }, withInterest);

      expect(changes.$set.interestType).toBe('none');
      expect(changes.$unset).toEqual({ interestRate: 1 });
    });

    it.each([
      ['interest without a rate', { interestType: 'compound' }],
      ['a rate on a debt without interest', { interestRate: 0.1 }],
    ])('rejects %s', async (_, dtoIn) => {
      await expect(written(dtoIn)).rejects.toThrow(BadRequestException);
      expect(debts.findOneAndUpdate).not.toHaveBeenCalled();
    });

    it('leaves the schedule alone when the interest does not change', async () => {
      const [, changes] = await written({ name: 'Tele', lender: null });

      expect(changes).toEqual({
        $set: { name: 'Tele' },
        $unset: { lender: 1 },
      });
    });

    it('answers 409 when the debt changed meanwhile', async () => {
      found(stored());
      debts.findOneAndUpdate.mockReturnValue(exec(null));

      await expect(
        service.update('d', 'user-1', { name: 'x' }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('unpay', () => {
    it('reopens only an installment marked as paid', async () => {
      found(stored());

      await service.unpay('d', 'user-1', { installment: 1 });

      expect(debts.updateOne).toHaveBeenCalledWith(
        {
          _id: 'd',
          ...owned,
          schedule: { $elemMatch: { n: 1, paidExternally: true } },
        },
        {
          $unset: {
            'schedule.$.paidAt': 1,
            'schedule.$.paidExternally': 1,
            closedAt: 1,
          },
        },
      );
    });

    it('rejects a payment made with an expense', async () => {
      found(stored());
      debts.updateOne.mockReturnValue(exec({ matchedCount: 0 }));

      await expect(
        service.unpay('d', 'user-1', { installment: 1 }),
      ).rejects.toThrow(BadRequestException);
    });

    it('answers 404 to a debt of someone else', async () => {
      found(null);

      await expect(
        service.unpay('d', 'user-2', { installment: 1 }),
      ).rejects.toThrow(NotFoundException);
      expect(debts.updateOne).not.toHaveBeenCalled();
    });
  });

  describe('pay', () => {
    it('claims the installment before creating its expense', async () => {
      found(stored({ schedule: [row(1, { paidAt: new Date() }), row(2)] }));

      await service.pay('d', 'user-1', {});

      const [filter, changes] = debts.updateOne.mock.calls[0] as [
        object,
        { $set: Record<string, unknown> },
      ];
      expect(filter).toEqual({
        _id: 'd',
        ...owned,
        schedule: {
          $elemMatch: {
            n: 2,
            paidAt: { $exists: false },
            totalDueMinor: 3000,
          },
        },
      });
      const transaction = transactions.mock.calls[0][0] as {
        _id: { toHexString(): string };
      };
      expect(transaction).toMatchObject({
        userId: 'user-1',
        type: 'expense',
        accountId: 'card',
        amountMinor: 3000,
        currency: 'GTQ',
        debtId: 'd',
        notes: 'TV (2/2)',
        date: day('2026-12-02'),
      });
      expect(changes.$set).toEqual({
        'schedule.$.paidAt': day('2026-12-02'),
        'schedule.$.transactionId': transaction._id.toHexString(),
        'schedule.$.paidMinor': 3000,
      });
      expect(debts.updateOne.mock.invocationCallOrder[0]).toBeLessThan(
        saveTransaction.mock.invocationCallOrder[0],
      );
      // closes the debt only if nothing is left unpaid
      expect(debts.updateOne).toHaveBeenLastCalledWith(
        {
          _id: 'd',
          closedAt: { $exists: false },
          schedule: { $not: { $elemMatch: { paidAt: { $exists: false } } } },
        },
        { $set: { closedAt: day('2026-12-02') } },
      );
    });

    it('creates nothing when the claim is lost', async () => {
      found(stored());
      debts.updateOne.mockReturnValue(exec({ matchedCount: 0 }));

      await expect(service.pay('d', 'user-1', {})).rejects.toThrow(
        ConflictException,
      );
      expect(saveTransaction).not.toHaveBeenCalled();
    });

    it('releases the claim when the expense cannot be saved', async () => {
      found(stored());
      saveTransaction.mockRejectedValue(new Error('down'));

      await expect(service.pay('d', 'user-1', {})).rejects.toThrow('down');

      const claimed = (
        debts.updateOne.mock.calls[0] as [
          object,
          { $set: Record<string, string> },
        ]
      )[1].$set['schedule.$.transactionId'];
      expect(debts.updateOne).toHaveBeenCalledTimes(2);
      expect(debts.updateOne).toHaveBeenLastCalledWith(
        { _id: 'd', 'schedule.transactionId': claimed },
        {
          $unset: {
            'schedule.$.paidAt': 1,
            'schedule.$.transactionId': 1,
            'schedule.$.paidMinor': 1,
            closedAt: 1,
          },
        },
      );
    });

    it('saves the expense in the currency of the paying account', async () => {
      found(stored());
      entries.resolve.mockImplementation((_: string, entry: object) =>
        Promise.resolve({ entry, currency: 'USD' }),
      );

      await service.pay('d', 'user-1', {
        accountId: 'usd',
        amountMinor: 400,
        categoryId: 'cat',
        installment: 2,
        date: '2026-11-20',
      });

      expect(transactions).toHaveBeenCalledWith(
        expect.objectContaining({
          accountId: 'usd',
          currency: 'USD',
          amountMinor: 400,
          categoryId: 'cat',
          notes: 'TV (2/2)',
          date: day('2026-11-20'),
        }),
      );
      expect(debts.updateOne.mock.calls[0]).toEqual([
        expect.anything(),
        {
          $set: expect.objectContaining({
            'schedule.$.paidAt': day('2026-11-20'),
          }) as object,
        },
      ]);
    });

    it('records what was really paid, when it differs from the schedule', async () => {
      found(stored());

      await service.pay('d', 'user-1', { amountMinor: 3035 });

      expect(transactions).toHaveBeenCalledWith(
        expect.objectContaining({ amountMinor: 3035 }),
      );
      expect(debts.updateOne.mock.calls[0]).toEqual([
        expect.anything(),
        {
          $set: expect.objectContaining({
            'schedule.$.paidMinor': 3035,
          }) as object,
        },
      ]);
    });

    it('does not compare an amount in another currency with the schedule', async () => {
      found(stored());
      entries.resolve.mockResolvedValue({
        entry: { amountMinor: 400 },
        currency: 'USD',
      });

      await service.pay('d', 'user-1', { accountId: 'usd', amountMinor: 400 });

      const [, changes] = debts.updateOne.mock.calls[0] as [object, object];
      expect(changes).not.toHaveProperty(['$set', 'schedule.$.paidMinor']);
    });

    it('marks an installment paid without creating an expense', async () => {
      found(stored());

      const result = await service.pay('d', 'user-1', { paidExternally: true });

      expect(result.transaction).toBeUndefined();
      expect(saveTransaction).not.toHaveBeenCalled();
      expect(entries.resolve).not.toHaveBeenCalled();
      expect(debts.updateOne.mock.calls[0]).toEqual([
        expect.anything(),
        {
          $set: {
            'schedule.$.paidAt': day('2026-11-02'),
            'schedule.$.paidExternally': true,
          },
        },
      ]);
    });

    it('closes the debt when the last one is marked, on the date sent', async () => {
      found(stored({ schedule: [row(1, { paidAt: new Date() }), row(2)] }));

      await service.pay('d', 'user-1', {
        paidExternally: true,
        date: '2026-11-25',
      });

      expect(debts.updateOne).toHaveBeenLastCalledWith(
        expect.objectContaining({ closedAt: { $exists: false } }),
        { $set: { closedAt: day('2026-11-25') } },
      );
    });

    it.each([
      ['an account', { accountId: 'card' }],
      ['an amount', { amountMinor: 5 }],
      ['a category', { categoryId: 'c' }],
    ])('rejects marking it paid with %s', async (_, extra) => {
      found(stored());

      await expect(
        service.pay('d', 'user-1', { paidExternally: true, ...extra }),
      ).rejects.toThrow(BadRequestException);
      expect(debts.updateOne).not.toHaveBeenCalled();
    });

    it('takes what leaves an account in another currency', async () => {
      found(stored());
      entries.resolve.mockResolvedValue({ entry: {}, currency: 'USD' });

      await expect(
        service.pay('d', 'user-1', { accountId: 'usd' }),
      ).rejects.toThrow('Send amountMinor');

      await service.pay('d', 'user-1', { accountId: 'usd', amountMinor: 400 });
      expect(entries.resolve).toHaveBeenLastCalledWith(
        'user-1',
        expect.objectContaining({ accountId: 'usd', amountMinor: 400 }),
      );
    });

    it.each([
      ['an installment already paid', { installment: 1 }, { paid: true }],
      ['a debt fully paid', {}, { all: true }],
      ['a loan without an account', {}, { noAccount: true }],
    ])('rejects %s', async (_, dtoIn, setup) => {
      const s = setup as { paid?: boolean; all?: boolean; noAccount?: boolean };
      const done = { paidAt: new Date() };
      found(
        stored({
          ...(s.noAccount && { accountId: undefined }),
          schedule: [
            row(1, s.paid || s.all ? done : {}),
            row(2, s.all ? done : {}),
          ],
        }),
      );

      await expect(service.pay('d', 'user-1', dtoIn)).rejects.toThrow(
        BadRequestException,
      );
      expect(debts.updateOne).not.toHaveBeenCalled();
      expect(saveTransaction).not.toHaveBeenCalled();
    });

    it('answers 404 to an installment that does not exist', async () => {
      found(stored());

      await expect(
        service.pay('d', 'user-1', { installment: 9 }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('events', () => {
    const announced = (event: string, id = 'id') =>
      expect(realtime.emitChange.mock.calls).toEqual([['user-1', event, [id]]]);

    it('announces a created debt', async () => {
      const debt = await service.create('user-1', dto);

      announced('debt:created', String(debt._id));
    });

    it('announces an updated debt', async () => {
      found(stored());
      debts.findOneAndUpdate.mockReturnValue(exec(stored()));

      await service.update('id', 'user-1', { name: 'New' });

      announced('debt:updated');
    });

    it('announces a deleted debt once its payments are let go', async () => {
      found(stored());

      await service.softDelete('id', 'user-1');

      expect(transactions.updateMany).toHaveBeenCalled();
      announced('debt:deleted');
    });

    it.each([
      ['with an expense', { accountId: 'bank' }],
      ['outside the app', { paidExternally: true }],
    ])('announces an installment paid %s', async (_, body) => {
      found(stored());

      await service.pay('id', 'user-1', body);

      announced('debt:paid');
    });

    it('announces an unmarked installment', async () => {
      found(stored());

      await service.unpay('id', 'user-1', { installment: 1 });

      announced('debt:updated');
    });

    it('announces a deletion even if its payments cannot be let go', async () => {
      found(stored());
      transactions.updateMany.mockReturnValue({
        exec: () => Promise.reject(new Error('down')),
      });

      await expect(service.softDelete('id', 'user-1')).rejects.toThrow('down');

      announced('debt:deleted');
    });

    it('announces a saved payment even if closing the debt fails', async () => {
      found(stored({ schedule: [row(1)] }));
      debts.updateOne
        .mockReturnValueOnce(exec({ matchedCount: 1 }))
        .mockReturnValue({
          exec: () => Promise.reject(new Error('down')),
        });

      await expect(
        service.pay('id', 'user-1', { paidExternally: true }),
      ).rejects.toThrow('down');

      announced('debt:paid');
    });

    it('says nothing when the expense of a payment cannot be saved', async () => {
      found(stored());
      saveTransaction.mockRejectedValue(new Error('down'));

      await expect(
        service.pay('id', 'user-1', { accountId: 'bank' }),
      ).rejects.toThrow('down');

      expect(realtime.emitChange).not.toHaveBeenCalled();
    });

    it('says nothing when a new debt cannot be saved', async () => {
      debts.mockImplementationOnce((fields: Record<string, unknown>) => {
        const doc = saving(fields);
        jest.spyOn(doc, 'save').mockRejectedValue(new Error('down'));
        return doc;
      });

      await expect(service.create('user-1', dto)).rejects.toThrow('down');

      expect(realtime.emitChange).not.toHaveBeenCalled();
    });

    it('says nothing when the debt changed meanwhile', async () => {
      found(stored());
      debts.findOneAndUpdate.mockReturnValue(exec(null));

      await expect(
        service.update('id', 'user-1', { name: 'New' }),
      ).rejects.toThrow(ConflictException);

      expect(realtime.emitChange).not.toHaveBeenCalled();
    });
  });
});
