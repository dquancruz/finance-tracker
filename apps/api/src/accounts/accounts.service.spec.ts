import { BadRequestException, NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { plainToInstance } from 'class-transformer';
import { AccountsService } from './accounts.service';
import { UpdateAccountDto } from './dto/update-account.dto';
import { Account } from './schemas/account.schema';

const buildDoc = (fields: Record<string, unknown> = {}) => {
  const doc: Record<string, unknown> = {
    _id: 'acc-1',
    userId: 'user-1',
    name: 'Wallet',
    type: 'cash',
    openingBalanceMinor: 500,
    ...fields,
  };
  doc.set = (key: string, value: unknown) => {
    doc[key] = value;
  };
  doc.toObject = () => ({ ...doc });
  doc.save = jest.fn(() => Promise.resolve(doc));
  return doc;
};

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
    model = Object.assign(
      jest.fn((fields: object) => buildDoc({ ...fields })),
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
        buildDoc({ _id: 'a' }),
        buildDoc({ _id: 'b' }),
        buildDoc({ _id: 'c' }),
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
      expect(page.data.map((a) => a._id)).toEqual(['a', 'b']);
      expect(page.nextCursor).toBe('b');
    });

    it('continues after the cursor and ends with a null cursor', async () => {
      model.find.mockReturnValue(query([buildDoc({ _id: 'c' })]));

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

  describe('update', () => {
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
      expect(doc.save).not.toHaveBeenCalled();
    });

    it('archives once, keeping the first date, and unarchives', async () => {
      const first = new Date('2026-01-01');
      const doc = buildDoc({ archivedAt: first });
      stored(doc);

      await service.update('acc-1', 'user-1', update({ archived: true }));
      expect(doc.archivedAt).toBe(first);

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
      expect(doc.save).toHaveBeenCalled();
    });
  });
});
