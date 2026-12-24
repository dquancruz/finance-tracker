import { BadRequestException, NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { plainToInstance } from 'class-transformer';
import { model as mongooseModel } from 'mongoose';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { AccountsService } from './accounts.service';
import { UpdateAccountDto } from './dto/update-account.dto';
import { Debt } from '../debts/schemas/debt.schema';
import { RecurringRule } from '../recurring-rules/schemas/recurring-rule.schema';
import { Transaction } from '../transactions/schemas/transaction.schema';
import { Account, AccountSchema } from './schemas/account.schema';

// Real documents, so that defaults, validators and unsetting behave as stored
const AccountModel = mongooseModel('AccountSpec', AccountSchema);
const ID = {
  a: '00000000000000000000000a',
  b: '00000000000000000000000b',
  c: '00000000000000000000000c',
};

const saving = (fields: Record<string, unknown>) => {
  const doc = new AccountModel(fields);
  jest.spyOn(doc, 'save').mockImplementation(async () => {
    await doc.validate();
    return doc;
  });
  return doc;
};

/** A stored account. */
const buildDoc = (fields: Record<string, unknown> = {}) =>
  saving({
    _id: ID.a,
    userId: 'user-1',
    name: 'Wallet',
    type: 'cash',
    openingBalanceMinor: 500,
    ...fields,
  });

const query = (result: unknown) => ({
  sort: jest.fn().mockReturnThis(),
  limit: jest.fn().mockReturnThis(),
  exec: jest.fn().mockResolvedValue(result),
});

const update = (body: object) => plainToInstance(UpdateAccountDto, body);

describe('AccountsService', () => {
  let service: AccountsService;
  let model: jest.Mock & {
    find: jest.Mock;
    findOne: jest.Mock;
    findOneAndUpdate: jest.Mock;
  };

  const transactions = { aggregate: jest.fn(), countDocuments: jest.fn() };
  const rules = { countDocuments: jest.fn() };
  const debts = { countDocuments: jest.fn() };
  const realtime = { emitChange: jest.fn() };

  beforeEach(async () => {
    transactions.aggregate.mockReset().mockResolvedValue([]);
    transactions.countDocuments.mockReset().mockResolvedValue(0);
    rules.countDocuments.mockReset().mockResolvedValue(0);
    debts.countDocuments.mockReset().mockResolvedValue(0);
    realtime.emitChange.mockReset();
    // A new document gets only what the service gives it, plus the defaults
    model = Object.assign(
      jest.fn((fields: Record<string, unknown>) => saving(fields)),
      { find: jest.fn(), findOne: jest.fn(), findOneAndUpdate: jest.fn() },
    );
    const module = await Test.createTestingModule({
      providers: [
        AccountsService,
        { provide: getModelToken(Account.name), useValue: model },
        { provide: getModelToken(Transaction.name), useValue: transactions },
        { provide: getModelToken(RecurringRule.name), useValue: rules },
        { provide: getModelToken(Debt.name), useValue: debts },
        { provide: RealtimeGateway, useValue: realtime },
      ],
    }).compile();
    service = module.get(AccountsService);
  });

  const stored = (doc: unknown) => model.findOne.mockReturnValue(query(doc));

  describe('create', () => {
    it("saves under the caller's id and derives the balance", async () => {
      const account = await service.create('user-1', {
        name: 'Bank',
        type: 'checking',
        openingBalanceMinor: -250,
      });

      expect(model).toHaveBeenCalledWith(
        expect.objectContaining({ userId: 'user-1', name: 'Bank' }),
      );
      expect(account.balanceMinor).toBe(-250);
    });

    it('rejects a credit limit on anything but a credit card', async () => {
      await expect(
        service.create('user-1', {
          name: 'Bank',
          type: 'savings',
          creditLimitMinor: 100,
        }),
      ).rejects.toThrow(BadRequestException);
      expect(model).not.toHaveBeenCalled();
    });
  });

  describe('create a credit card', () => {
    it('keeps its limit and defaults the currency and opening balance', async () => {
      const account = await service.create('user-1', {
        name: 'Visa',
        type: 'credit_card',
        creditLimitMinor: 900,
      });

      expect(account).toMatchObject({
        creditLimitMinor: 900,
        currency: 'GTQ',
        openingBalanceMinor: 0,
        balanceMinor: 0,
      });
    });

    it('is not saved with a decimal amount', async () => {
      await expect(
        service.create('user-1', {
          name: 'Visa',
          type: 'credit_card',
          creditLimitMinor: 9.5,
        }),
      ).rejects.toThrow('minor units');
    });
  });

  describe('writes on an account that is not a live one of the caller', () => {
    const owned = {
      _id: ID.a,
      userId: 'user-2',
      deletedAt: { $exists: false },
    };

    it('update only matches by owner and answers 404', async () => {
      model.findOneAndUpdate.mockReturnValue(query(null));
      stored(null);

      await expect(
        service.update(ID.a, 'user-2', update({ name: 'x' })),
      ).rejects.toThrow(NotFoundException);
      expect(model.findOneAndUpdate).toHaveBeenCalledWith(
        owned,
        expect.anything(),
        expect.anything(),
      );
      expect(model.findOne).toHaveBeenCalledWith(owned);
    });

    it('softDelete looks it up by owner and answers 404', async () => {
      stored(null);

      await expect(service.softDelete(ID.a, 'user-2')).rejects.toThrow(
        NotFoundException,
      );
      expect(model.findOne).toHaveBeenCalledWith(owned);
    });
  });

  describe('findOneForUser', () => {
    it('only looks among the live accounts of the caller', async () => {
      stored(null);

      await expect(service.findOneForUser('acc-1', 'user-2')).rejects.toThrow(
        NotFoundException,
      );
      expect(model.findOne).toHaveBeenCalledWith({
        _id: 'acc-1',
        userId: 'user-2',
        deletedAt: { $exists: false },
      });
    });
  });

  describe('findAllWithBalances', () => {
    it('reads every live account of the caller, archived ones included', async () => {
      model.find.mockReturnValue(
        query([buildDoc({ _id: ID.a, archivedAt: new Date() })]),
      );

      const accounts = await service.findAllWithBalances('user-1');

      expect(model.find).toHaveBeenCalledWith({
        userId: 'user-1',
        deletedAt: { $exists: false },
      });
      expect(accounts).toHaveLength(1);
    });
  });

  describe('findAllForUser', () => {
    it('hides archived accounts and gives a cursor when there are more', async () => {
      const found = query([
        buildDoc({ _id: ID.a }),
        buildDoc({ _id: ID.b }),
        buildDoc({ _id: ID.c }),
      ]);
      model.find.mockReturnValue(found);

      const page = await service.findAllForUser('user-1', { limit: 2 });

      expect(model.find).toHaveBeenCalledWith({
        userId: 'user-1',
        deletedAt: { $exists: false },
        archivedAt: null,
      });
      expect(found.sort).toHaveBeenCalledWith({ _id: 1 });
      expect(found.limit).toHaveBeenCalledWith(3);
      expect(page.data.map((a) => a._id)).toEqual([ID.a, ID.b]);
      expect(page.nextCursor).toBe(ID.b);
    });

    it('continues after the cursor and ends with a null cursor', async () => {
      model.find.mockReturnValue(query([buildDoc({ _id: ID.c })]));

      const page = await service.findAllForUser('user-1', {
        cursor: 'b',
        limit: 2,
        includeArchived: 'true',
      });

      expect(model.find).toHaveBeenCalledWith({
        userId: 'user-1',
        deletedAt: { $exists: false },
        _id: { $gt: 'b' },
      });
      expect(page.nextCursor).toBeNull();
    });
  });

  describe('page boundaries', () => {
    it('has no cursor when the last page is exactly full', async () => {
      model.find.mockReturnValue(
        query([buildDoc({ _id: ID.a }), buildDoc({ _id: ID.b })]),
      );

      const page = await service.findAllForUser('user-1', { limit: 2 });

      expect(page.nextCursor).toBeNull();
    });

    it('reads 20 by default and hides archived on includeArchived=false', async () => {
      const found = query([]);
      model.find.mockReturnValue(found);

      await service.findAllForUser('user-1', { includeArchived: 'false' });

      expect(found.limit).toHaveBeenCalledWith(21);
      expect(model.find).toHaveBeenCalledWith(
        expect.objectContaining({ archivedAt: null }),
      );
    });
  });

  describe('update', () => {
    const owned = {
      _id: ID.a,
      userId: 'user-1',
      deletedAt: { $exists: false },
    };

    /** The filter and the changes of the single write. */
    const write = async (body: object) => {
      model.findOneAndUpdate.mockReturnValue(query(buildDoc()));
      await service.update(ID.a, 'user-1', update(body));
      const [filter, changes, options] = model.findOneAndUpdate.mock
        .calls[0] as [object, Record<string, object>, object];
      expect(options).toEqual({
        returnDocument: 'after',
        runValidators: true,
      });
      return { filter, changes };
    };

    it('writes only what was sent and unsets what was sent as null', async () => {
      const { filter, changes } = await write({
        name: 'Visa Oro',
        institution: null,
      });

      expect(filter).toEqual(owned);
      // neither the type nor the limit is written from an earlier read
      expect(changes).toEqual({
        $set: { name: 'Visa Oro' },
        $unset: { institution: 1 },
      });
    });

    it('only sets a limit while the account is still a card', async () => {
      const { filter, changes } = await write({ creditLimitMinor: 1200 });

      expect(filter).toEqual({ ...owned, type: 'credit_card' });
      expect(changes.$set).toEqual({ creditLimitMinor: 1200 });
    });

    it('can turn an account into a card with its limit', async () => {
      const { filter, changes } = await write({
        type: 'credit_card',
        creditLimitMinor: 1200,
      });

      expect(filter).toEqual(owned);
      expect(changes).toEqual({
        $set: { type: 'credit_card', creditLimitMinor: 1200 },
        $unset: {},
      });
    });

    it('drops the limit in the same write that changes the type', async () => {
      const { changes } = await write({ type: 'savings' });

      expect(changes).toEqual({
        $set: { type: 'savings' },
        $unset: { creditLimitMinor: 1 },
      });
    });

    it('keeps a card with installment debts as a card', async () => {
      debts.countDocuments.mockResolvedValue(1);

      await expect(
        service.update(ID.a, 'user-1', update({ type: 'checking' })),
      ).rejects.toThrow('stays a card');
      expect(debts.countDocuments).toHaveBeenCalledWith({
        userId: 'user-1',
        accountId: ID.a,
        deletedAt: { $exists: false },
      });
      expect(model.findOneAndUpdate).not.toHaveBeenCalled();
    });

    it('archives keeping an earlier date', async () => {
      const { changes } = await write({ archived: true });

      const { archivedAt } = changes.$min as { archivedAt: Date };
      expect(archivedAt).toBeInstanceOf(Date);
    });

    it('unarchives', async () => {
      const { changes } = await write({ archived: false });

      expect(changes).toEqual({ $set: {}, $unset: { archivedAt: 1 } });
    });

    it('rejects a limit sent along with another type without writing', async () => {
      await expect(
        service.update(
          ID.a,
          'user-1',
          update({ type: 'savings', creditLimitMinor: 1 }),
        ),
      ).rejects.toThrow(BadRequestException);
      expect(model.findOneAndUpdate).not.toHaveBeenCalled();
    });

    it('answers 400 to a limit on an account that is not a card', async () => {
      model.findOneAndUpdate.mockReturnValue(query(null));
      stored(buildDoc());

      await expect(
        service.update(ID.a, 'user-1', update({ creditLimitMinor: 1 })),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('balance', () => {
    const live = { userId: 'user-1', deletedAt: { $exists: false } };
    const match = (field: string, ids: string[]) => ({
      $match: { ...live, [field]: { $in: ids } },
    });

    it("sums the caller's live transactions on both sides", async () => {
      stored(buildDoc());

      await service.findOneForUser(ID.a, 'user-1');

      expect(transactions.aggregate.mock.calls).toEqual([
        [
          [
            match('accountId', [ID.a]),
            {
              $group: {
                _id: '$accountId',
                total: {
                  $sum: {
                    $cond: [
                      { $eq: ['$type', 'income'] },
                      '$amountMinor',
                      { $multiply: ['$amountMinor', -1] },
                    ],
                  },
                },
              },
            },
          ],
        ],
        [
          [
            match('toAccountId', [ID.a]),
            {
              $group: {
                _id: '$toAccountId',
                total: {
                  $sum: { $ifNull: ['$toAmountMinor', '$amountMinor'] },
                },
              },
            },
          ],
        ],
      ]);
    });

    it('gives each account of a page its own total', async () => {
      model.find.mockReturnValue(
        query([buildDoc({ _id: ID.a }), buildDoc({ _id: ID.b })]),
      );
      transactions.aggregate
        .mockResolvedValueOnce([
          { _id: ID.b, total: 10 },
          { _id: ID.a, total: -200 },
        ])
        .mockResolvedValueOnce([{ _id: ID.a, total: 50 }]);

      const page = await service.findAllForUser('user-1', {});

      expect(page.data.map((a) => a.balanceMinor)).toEqual([350, 510]);
    });
  });

  describe('softDelete', () => {
    it('counts live movements and rules on either side of the account', async () => {
      stored(buildDoc());
      const live = { userId: 'user-1', deletedAt: { $exists: false } };

      await service.softDelete(ID.a, 'user-1');

      expect(transactions.countDocuments).toHaveBeenCalledWith({
        ...live,
        $or: [{ accountId: ID.a }, { toAccountId: ID.a }],
      });
      expect(debts.countDocuments).toHaveBeenCalledWith({
        ...live,
        accountId: ID.a,
      });
      expect(rules.countDocuments).toHaveBeenCalledWith({
        ...live,
        $or: [{ 'template.accountId': ID.a }, { 'template.toAccountId': ID.a }],
      });
    });

    it.each([
      ['transactions', transactions],
      ['recurring rules', rules],
      ['debts', debts],
    ])('refuses an account with %s', async (_, collection) => {
      const doc = buildDoc();
      stored(doc);
      collection.countDocuments.mockResolvedValue(1);

      await expect(service.softDelete(ID.a, 'user-1')).rejects.toThrow(
        'archive it instead',
      );
      expect(jest.spyOn(doc, 'save')).not.toHaveBeenCalled();
    });

    it('marks the account instead of removing it', async () => {
      const doc = buildDoc();
      stored(doc);

      await service.softDelete('acc-1', 'user-1');

      expect(doc.deletedAt).toBeInstanceOf(Date);
      expect(jest.spyOn(doc, 'save')).toHaveBeenCalled();
    });
  });

  describe('events', () => {
    const create = () =>
      service.create('user-1', { name: 'Bank', type: 'checking' });

    it('announces a created account', async () => {
      const account = await create();

      expect(realtime.emitChange).toHaveBeenCalledWith(
        'user-1',
        'account:created',
        [account._id],
      );
    });

    it('announces updated and deleted accounts', async () => {
      model.findOneAndUpdate.mockReturnValue(query(buildDoc()));
      stored(buildDoc());

      await service.update(ID.a, 'user-1', update({ name: 'New' }));
      await service.softDelete(ID.a, 'user-1');

      expect(realtime.emitChange.mock.calls).toEqual([
        ['user-1', 'account:updated', [ID.a]],
        ['user-1', 'account:deleted', [ID.a]],
      ]);
    });

    it('says nothing when the account cannot be saved', async () => {
      const doc = buildDoc();
      jest.spyOn(doc, 'save').mockRejectedValue(new Error('down'));
      stored(doc);
      model.findOneAndUpdate.mockReturnValue({
        exec: jest.fn().mockRejectedValue(new Error('down')),
      });
      model.mockImplementationOnce((fields: Record<string, unknown>) => {
        const fresh = saving(fields);
        jest.spyOn(fresh, 'save').mockRejectedValue(new Error('down'));
        return fresh;
      });

      await expect(create()).rejects.toThrow('down');
      await expect(
        service.update(ID.a, 'user-1', update({ name: 'New' })),
      ).rejects.toThrow('down');
      await expect(service.softDelete(ID.a, 'user-1')).rejects.toThrow('down');

      expect(realtime.emitChange).not.toHaveBeenCalled();
    });
  });
});
