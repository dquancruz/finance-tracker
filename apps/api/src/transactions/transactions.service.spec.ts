import { BadRequestException, NotFoundException } from '@nestjs/common';
import { model as mongooseModel } from 'mongoose';
import { TransactionSchema } from './schemas/transaction.schema';
import { TransactionsService } from './transactions.service';

// Real documents, so that unsetting behaves as stored
const TransactionModel = mongooseModel('TransactionSpec', TransactionSchema);
const ID = '00000000000000000000000a';

const saving = (fields: Record<string, unknown>) => {
  const doc = new TransactionModel(fields);
  jest.spyOn(doc, 'save').mockImplementation(async () => {
    await doc.validate();
    return doc;
  });
  return doc;
};
const stored = (fields: Record<string, unknown> = {}) =>
  saving({
    _id: ID,
    userId: 'user-1',
    accountId: 'gtq',
    type: 'expense',
    amountMinor: 500,
    currency: 'GTQ',
    date: new Date('2026-11-01'),
    ...fields,
  });
const query = (result: unknown) => ({
  sort: jest.fn().mockReturnThis(),
  limit: jest.fn().mockReturnThis(),
  exec: jest.fn().mockResolvedValue(result),
});

describe('TransactionsService', () => {
  const model = Object.assign(
    jest.fn((fields: Record<string, unknown>) => saving(fields)),
    { find: jest.fn(), findOne: jest.fn(), createIndexes: jest.fn() },
  );
  const entries = { resolve: jest.fn() };
  const debts = { updateOne: jest.fn(() => ({ exec: jest.fn() })) };
  const realtime = { emitChange: jest.fn() };
  const service = new TransactionsService(
    model as never,
    debts as never,
    entries as never,
    realtime as never,
  );
  const owned = {
    _id: ID,
    userId: 'user-1',
    deletedAt: { $exists: false },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    entries.resolve.mockImplementation((_: string, entry: object) =>
      Promise.resolve({ entry, currency: 'GTQ' }),
    );
  });

  it('builds its indexes on boot, for the rules to rely on', async () => {
    await service.onModuleInit();

    expect(model.createIndexes).toHaveBeenCalled();
  });

  it("creates with the account's currency and the day at UTC midnight", async () => {
    entries.resolve.mockResolvedValue({
      entry: { type: 'expense', accountId: 'usd', amountMinor: 5 },
      currency: 'USD',
    });

    const created = await service.create('user-1', {
      type: 'expense',
      accountId: 'usd',
      amountMinor: 5,
      date: '2026-11-02',
    });

    expect(created).toMatchObject({ userId: 'user-1', currency: 'USD' });
    expect(created.date.toISOString()).toBe('2026-11-02T00:00:00.000Z');
  });

  describe('listing', () => {
    it('scopes to the caller and sorts newest first', async () => {
      const found = query([]);
      model.find.mockReturnValue(found);

      await service.findAllForUser('user-1', {
        type: 'income',
        categoryId: 'cat',
        accountId: 'acc',
        dateFrom: '2026-11-01',
        dateTo: '2026-11-30',
      });

      expect(model.find).toHaveBeenCalledWith({
        userId: 'user-1',
        deletedAt: { $exists: false },
        type: 'income',
        categoryId: 'cat',
        date: {
          $gte: new Date('2026-11-01'),
          $lte: new Date('2026-11-30'),
        },
        $and: [{ $or: [{ accountId: 'acc' }, { toAccountId: 'acc' }] }],
      });
      expect(found.sort).toHaveBeenCalledWith({ date: -1, _id: -1 });
      expect(found.limit).toHaveBeenCalledWith(21);
    });

    it('continues after the date and id of the cursor', async () => {
      const date = new Date('2026-11-02');
      model.findOne.mockReturnValue(query({ _id: ID, date }));
      model.find.mockReturnValue(query([]));

      await service.findAllForUser('user-1', { cursor: ID });

      expect(model.findOne).toHaveBeenCalledWith({
        _id: ID,
        userId: 'user-1',
      });
      expect(model.find).toHaveBeenCalledWith(
        expect.objectContaining({
          $and: [
            { $or: [{ date: { $lt: date } }, { date, _id: { $lt: ID } }] },
          ],
        }),
      );
    });

    it("rejects a cursor that is not the caller's", async () => {
      model.findOne.mockReturnValue(query(null));

      await expect(
        service.findAllForUser('user-1', { cursor: ID }),
      ).rejects.toThrow(BadRequestException);
      expect(model.find).not.toHaveBeenCalled();
    });
  });

  it.each([
    ['reading', () => service.findOneForUser(ID, 'user-1')],
    ['updating', () => service.update(ID, 'user-1', {})],
    ['deleting', () => service.softDelete(ID, 'user-1')],
  ])(
    'answers 404 when %s what is not a live one of the caller',
    async (_, act) => {
      model.findOne.mockReturnValue(query(null));

      await expect(act()).rejects.toThrow(NotFoundException);
      expect(model.findOne).toHaveBeenCalledWith(owned);
    },
  );

  describe('update', () => {
    it('keeps what was not sent and clears what was sent as null', async () => {
      const doc = stored({ categoryId: 'cat', notes: 'n' });
      model.findOne.mockReturnValue(query(doc));

      await service.update(ID, 'user-1', { categoryId: null, notes: null });

      expect(doc.categoryId).toBeUndefined();
      expect(doc.notes).toBeUndefined();
      expect(doc.amountMinor).toBe(500);
      expect(entries.resolve).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({ type: 'expense', accountId: 'gtq' }),
        { keptAccountIds: ['gtq'], keptCategoryId: 'cat' },
      );
    });

    it('needs the amount again when the currency changes', async () => {
      const doc = stored();
      model.findOne.mockReturnValue(query(doc));
      entries.resolve.mockResolvedValue({ entry: {}, currency: 'USD' });

      await expect(
        service.update(ID, 'user-1', { accountId: 'usd' }),
      ).rejects.toThrow('Send amountMinor');
      expect(jest.spyOn(doc, 'save')).not.toHaveBeenCalled();

      await service.update(ID, 'user-1', { accountId: 'usd', amountMinor: 9 });
      expect(doc).toMatchObject({ currency: 'USD', amountMinor: 9 });
    });

    it.each([
      ['keeps the amount received between the same accounts', {}, 13],
      ['drops it for another destination', { toAccountId: 'eur' }, undefined],
    ])('%s', async (_, dto, expected) => {
      const doc = stored({
        type: 'transfer',
        toAccountId: 'usd',
        toAmountMinor: 13,
      });
      model.findOne.mockReturnValue(query(doc));

      await service.update(ID, 'user-1', dto);

      expect(doc.toAmountMinor).toBe(expected);
    });
  });

  it('takes a new amount received, category and date', async () => {
    const doc = stored({
      type: 'transfer',
      toAccountId: 'usd',
      toAmountMinor: 13,
    });
    model.findOne.mockReturnValue(query(doc));

    await service.update(ID, 'user-1', {
      toAmountMinor: 14,
      categoryId: 'new',
      date: '2026-12-01',
    });

    expect(doc).toMatchObject({ toAmountMinor: 14, categoryId: 'new' });
    expect(doc.date).toEqual(new Date('2026-12-01'));
  });

  it('filters up to a date', async () => {
    model.find.mockReturnValue(query([]));

    await service.findAllForUser('user-1', { dateTo: '2026-11-30' });

    expect(model.find).toHaveBeenCalledWith(
      expect.objectContaining({ date: { $lte: new Date('2026-11-30') } }),
    );
  });

  describe('a debt payment', () => {
    it('reopens its installment when deleted', async () => {
      model.findOne.mockReturnValue(query(stored({ debtId: 'debt-1' })));

      await service.softDelete(ID, 'user-1');

      expect(debts.updateOne).toHaveBeenCalledWith(
        { _id: 'debt-1', userId: 'user-1', 'schedule.transactionId': ID },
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

    it.each([
      ['amount', { amountMinor: 1 }],
      ['account', { accountId: 'other' }],
    ])('keeps its %s', async (_, dto) => {
      const doc = stored({ debtId: 'debt-1' });
      model.findOne.mockReturnValue(query(doc));

      await expect(service.update(ID, 'user-1', dto)).rejects.toThrow(
        'Delete a debt payment',
      );
      expect(jest.spyOn(doc, 'save')).not.toHaveBeenCalled();
    });

    it('moves the installment date along with its own', async () => {
      model.findOne.mockReturnValue(query(stored({ debtId: 'debt-1' })));

      await service.update(ID, 'user-1', { date: '2026-12-01' });

      expect(debts.updateOne).toHaveBeenCalledWith(
        { _id: 'debt-1', userId: 'user-1', 'schedule.transactionId': ID },
        { $set: { 'schedule.$.paidAt': new Date('2026-12-01') } },
      );
    });

    it('stays if its installment cannot be reopened', async () => {
      const doc = stored({ debtId: 'debt-1' });
      model.findOne.mockReturnValue(query(doc));
      debts.updateOne.mockReturnValueOnce({
        exec: jest.fn().mockRejectedValue(new Error('down')),
      });

      await expect(service.softDelete(ID, 'user-1')).rejects.toThrow('down');
      expect(doc.deletedAt).toBeUndefined();
      expect(jest.spyOn(doc, 'save')).not.toHaveBeenCalled();
    });

    it('leaves debts alone for any other transaction', async () => {
      model.findOne.mockReturnValue(query(stored()));

      await service.softDelete(ID, 'user-1');

      expect(debts.updateOne).not.toHaveBeenCalled();
    });

    it('can still change its notes', async () => {
      const doc = stored({ debtId: 'debt-1' });
      model.findOne.mockReturnValue(query(doc));

      await service.update(ID, 'user-1', { notes: 'x', amountMinor: 500 });

      expect(doc.notes).toBe('x');
    });
  });

  it('marks a deleted transaction instead of removing it', async () => {
    const doc = stored();
    model.findOne.mockReturnValue(query(doc));

    await service.softDelete(ID, 'user-1');

    expect(doc.deletedAt).toBeInstanceOf(Date);
  });

  describe('events', () => {
    const create = () =>
      service.create('user-1', {
        type: 'expense',
        accountId: 'gtq',
        amountMinor: 5,
        date: '2026-11-02',
      });

    it('announces a created movement to its owner, after saving it', async () => {
      const created = await create();

      expect(realtime.emitChange).toHaveBeenCalledWith(
        'user-1',
        'transaction:created',
        [String(created._id)],
      );
    });

    it.each([
      ['updated', () => service.update(ID, 'user-1', { amountMinor: 9 })],
      ['deleted', () => service.softDelete(ID, 'user-1')],
    ])('announces a %s movement', async (change, write) => {
      model.findOne.mockReturnValue(query(stored()));

      await write();

      expect(realtime.emitChange).toHaveBeenCalledWith(
        'user-1',
        `transaction:${change}`,
        [ID],
      );
    });

    it.each([
      ['updated', () => service.update(ID, 'user-1', { amountMinor: 9 })],
      ['deleted', () => service.softDelete(ID, 'user-1')],
    ])('says nothing when saving a %s movement fails', async (_, write) => {
      const doc = stored();
      jest.spyOn(doc, 'save').mockRejectedValue(new Error('down'));
      model.findOne.mockReturnValue(query(doc));

      await expect(write()).rejects.toThrow('down');

      expect(realtime.emitChange).not.toHaveBeenCalled();
    });

    it('says nothing when a new movement cannot be saved', async () => {
      model.mockImplementationOnce((fields: Record<string, unknown>) => {
        const doc = saving(fields);
        jest.spyOn(doc, 'save').mockRejectedValue(new Error('down'));
        return doc;
      });

      await expect(create()).rejects.toThrow('down');

      expect(realtime.emitChange).not.toHaveBeenCalled();
    });
  });
});
