import { BadRequestException, NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { plainToInstance } from 'class-transformer';
import { model as mongooseModel } from 'mongoose';
import { AccountsService } from './accounts.service';
import { UpdateAccountDto } from './dto/update-account.dto';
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
  let model: jest.Mock & { find: jest.Mock; findOne: jest.Mock };

  beforeEach(async () => {
    // A new document gets only what the service gives it, plus the defaults
    model = Object.assign(
      jest.fn((fields: Record<string, unknown>) => saving(fields)),
      { find: jest.fn(), findOne: jest.fn() },
    );
    const module = await Test.createTestingModule({
      providers: [
        AccountsService,
        { provide: getModelToken(Account.name), useValue: model },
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
    it.each([
      ['update', () => service.update(ID.a, 'user-2', update({ name: 'x' }))],
      ['softDelete', () => service.softDelete(ID.a, 'user-2')],
    ])('%s looks it up by owner and answers 404', async (_, write) => {
      stored(null);

      await expect(write()).rejects.toThrow(NotFoundException);
      expect(model.findOne).toHaveBeenCalledWith({
        _id: ID.a,
        userId: 'user-2',
        deletedAt: { $exists: false },
      });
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
    it("keeps a card's limit when something else changes", async () => {
      const doc = buildDoc({ type: 'credit_card', creditLimitMinor: 900 });
      stored(doc);

      await service.update(ID.a, 'user-1', update({ name: 'Visa Oro' }));

      expect(doc).toMatchObject({ name: 'Visa Oro', creditLimitMinor: 900 });
    });

    it("changes a card's limit", async () => {
      const doc = buildDoc({ type: 'credit_card', creditLimitMinor: 900 });
      stored(doc);

      await service.update(ID.a, 'user-1', update({ creditLimitMinor: 1200 }));

      expect(doc.creditLimitMinor).toBe(1200);
    });

    it('archives a live account', async () => {
      const doc = buildDoc();
      stored(doc);

      await service.update(ID.a, 'user-1', update({ archived: true }));

      expect(doc.archivedAt).toBeInstanceOf(Date);
    });

    it('changes only what was sent and clears what was sent as null', async () => {
      const doc = buildDoc({ institution: 'BI', color: '#000000' });
      stored(doc);

      await service.update('acc-1', 'user-1', update({ institution: null }));

      expect(doc).toMatchObject({
        name: 'Wallet',
        color: '#000000',
        openingBalanceMinor: 500,
        institution: undefined,
      });
    });

    it('drops the credit limit when the account stops being a card', async () => {
      const doc = buildDoc({ type: 'credit_card', creditLimitMinor: 900 });
      stored(doc);

      await service.update('acc-1', 'user-1', update({ type: 'savings' }));

      expect(doc.creditLimitMinor).toBeUndefined();
    });

    it('rejects a credit limit on anything but a credit card', async () => {
      const doc = buildDoc();
      stored(doc);

      await expect(
        service.update('acc-1', 'user-1', update({ creditLimitMinor: 1 })),
      ).rejects.toThrow(BadRequestException);
      // spying an existing spy returns it
      expect(jest.spyOn(doc, 'save')).not.toHaveBeenCalled();
    });

    it('archives once, keeping the first date, and unarchives', async () => {
      const first = new Date('2026-01-01');
      const doc = buildDoc({ archivedAt: first });
      stored(doc);

      await service.update('acc-1', 'user-1', update({ archived: true }));
      expect(doc.archivedAt).toEqual(first);

      await service.update('acc-1', 'user-1', update({ archived: false }));
      expect(doc.archivedAt).toBeUndefined();
    });
  });

  describe('softDelete', () => {
    it('marks the account instead of removing it', async () => {
      const doc = buildDoc();
      stored(doc);

      await service.softDelete('acc-1', 'user-1');

      expect(doc.deletedAt).toBeInstanceOf(Date);
      expect(jest.spyOn(doc, 'save')).toHaveBeenCalled();
    });
  });
});
