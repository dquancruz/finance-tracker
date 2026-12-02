import { plainToInstance } from 'class-transformer';
import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import {
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { CategoriesService } from './categories.service';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { Category } from './schemas/category.schema';
import { CategoryBudgetOverride } from './schemas/category-budget-override.schema';

type MockDoc = {
  _id: string;
  userId: string | null;
  isSystem: boolean;
  deletedAt?: Date;
  save: jest.Mock;
} & Record<string, unknown>;

function buildDoc(overrides: Partial<MockDoc> = {}): MockDoc {
  const doc: MockDoc = {
    _id: 'cat-1',
    userId: 'user-1',
    isSystem: false,
    name: 'Groceries',
    icon: '🛒',
    color: '#00FF00',
    save: jest.fn(),
    ...overrides,
  };
  doc.save.mockImplementation(() => Promise.resolve(doc));
  return doc;
}

describe('CategoriesService', () => {
  let service: CategoriesService;
  let modelMock: {
    find: jest.Mock;
    findOne: jest.Mock;
    updateOne: jest.Mock;
  };
  let overrideModelMock: {
    find: jest.Mock;
    findOne: jest.Mock;
    findOneAndUpdate: jest.Mock;
  };

  beforeEach(async () => {
    modelMock = {
      find: jest.fn(),
      findOne: jest.fn(),
      updateOne: jest.fn().mockResolvedValue({}),
    };
    overrideModelMock = {
      find: jest
        .fn()
        .mockReturnValue({ exec: jest.fn().mockResolvedValue([]) }),
      findOne: jest
        .fn()
        .mockReturnValue({ exec: jest.fn().mockResolvedValue(null) }),
      findOneAndUpdate: jest.fn(),
    };

    const constructorMock = jest.fn().mockImplementation((data: object) => {
      return buildDoc(data);
    });
    Object.assign(constructorMock, modelMock);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CategoriesService,
        { provide: getModelToken(Category.name), useValue: constructorMock },
        {
          provide: getModelToken(CategoryBudgetOverride.name),
          useValue: overrideModelMock,
        },
      ],
    }).compile();

    service = module.get<CategoriesService>(CategoriesService);
  });

  describe('findAllForUser', () => {
    it('queries system categories plus the user own categories', async () => {
      const exec = jest.fn().mockResolvedValue([buildDoc()]);
      const sort = jest.fn().mockReturnValue({ exec });
      modelMock.find.mockReturnValue({ sort });

      const result = await service.findAllForUser('user-1');

      expect(modelMock.find).toHaveBeenCalledWith({
        deletedAt: { $exists: false },
        $or: [{ userId: null }, { userId: 'user-1' }],
      });
      expect(result).toHaveLength(1);
    });

    it('merges a user budget override onto a system category', async () => {
      const systemCat = buildDoc({
        _id: 'cat-sys',
        isSystem: true,
        userId: null,
      });
      const exec = jest.fn().mockResolvedValue([systemCat]);
      const sort = jest.fn().mockReturnValue({ exec });
      modelMock.find.mockReturnValue({ sort });
      overrideModelMock.find.mockReturnValue({
        exec: jest.fn().mockResolvedValue([
          {
            categoryId: 'cat-sys',
            budgetLimitMinor: 300,
            budgetPeriod: 'monthly',
          },
        ]),
      });

      const [result] = await service.findAllForUser('user-1');

      expect(result.budgetLimitMinor).toBe(300);
      expect(result.budgetPeriod).toBe('monthly');
    });
  });

  describe('findOneForUser', () => {
    it('throws NotFoundException when nothing matches', async () => {
      const exec = jest.fn().mockResolvedValue(null);
      modelMock.findOne.mockReturnValue({ exec });

      await expect(service.findOneForUser('missing', 'user-1')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('forbids editing a system category', async () => {
      const systemDoc = buildDoc({ isSystem: true, userId: null });
      const exec = jest.fn().mockResolvedValue(systemDoc);
      modelMock.findOne.mockReturnValue({ exec });

      await expect(
        service.update('cat-1', 'user-1', { name: 'New name' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('applies changes to an owned category', async () => {
      const owned = buildDoc();
      const exec = jest.fn().mockResolvedValue(owned);
      modelMock.findOne.mockReturnValue({ exec });

      const result = await service.update('cat-1', 'user-1', {
        budgetLimitMinor: 500,
      });

      expect(owned.save).toHaveBeenCalled();
      expect(result.budgetLimitMinor).toBe(500);
    });

    it('upserts a per-user override for a budget-only update on a system category', async () => {
      const systemDoc = buildDoc({ isSystem: true, userId: null });
      const exec = jest.fn().mockResolvedValue(systemDoc);
      modelMock.findOne.mockReturnValue({ exec });
      overrideModelMock.findOneAndUpdate.mockReturnValue({
        exec: jest
          .fn()
          .mockResolvedValue({ budgetLimitMinor: 200, budgetPeriod: 'yearly' }),
      });

      const result = await service.update('cat-1', 'user-1', {
        budgetLimitMinor: 200,
        budgetPeriod: 'yearly',
      });

      expect(overrideModelMock.findOneAndUpdate).toHaveBeenCalledWith(
        { userId: 'user-1', categoryId: 'cat-1' },
        {
          $set: {
            budgetLimitMinor: 200,
            budgetPeriod: 'yearly',
            budgetCurrency: 'GTQ',
          },
        },
        { upsert: true, returnDocument: 'after' },
      );
      expect(systemDoc.save).not.toHaveBeenCalled();
      expect(result.budgetLimitMinor).toBe(200);
      expect(result.budgetPeriod).toBe('yearly');
    });
  });

  describe('update with a validated DTO instance', () => {
    // The global ValidationPipe (transform: true) hands the service an
    // instance whose undeclared-in-body fields are own properties set to
    // undefined; plain objects in the tests above hide that.
    const dtoOf = (body: object) => plainToInstance(UpdateCategoryDto, body);

    it('changes only the budget of an owned category', async () => {
      const owned = buildDoc();
      modelMock.findOne.mockReturnValue({
        exec: jest.fn().mockResolvedValue(owned),
      });

      await service.update('cat-1', 'user-1', dtoOf({ budgetLimitMinor: 50 }));

      expect(owned).toMatchObject({ name: 'Groceries', budgetLimitMinor: 50 });
      expect(owned.save).toHaveBeenCalled();
    });

    it('accepts a budget-only change on a system category', async () => {
      const systemDoc = buildDoc({ isSystem: true, userId: null });
      modelMock.findOne.mockReturnValue({
        exec: jest.fn().mockResolvedValue(systemDoc),
      });
      overrideModelMock.findOneAndUpdate.mockReturnValue({
        exec: jest.fn().mockResolvedValue({ budgetLimitMinor: 20 }),
      });

      const result = await service.update(
        'cat-1',
        'user-1',
        dtoOf({ budgetLimitMinor: 20 }),
      );

      expect(result.budgetLimitMinor).toBe(20);
    });

    it('still forbids renaming a system category', async () => {
      const systemDoc = buildDoc({ isSystem: true, userId: null });
      modelMock.findOne.mockReturnValue({
        exec: jest.fn().mockResolvedValue(systemDoc),
      });

      await expect(
        service.update('cat-1', 'user-1', dtoOf({ name: 'Hack' })),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('softDelete', () => {
    it('sets deletedAt on an owned category', async () => {
      const owned = buildDoc();
      const exec = jest.fn().mockResolvedValue(owned);
      modelMock.findOne.mockReturnValue({ exec });

      const result = await service.softDelete('cat-1', 'user-1');

      expect(result.deletedAt).toBeInstanceOf(Date);
    });
  });
  describe('budget currency', () => {
    const owned = (data: object) => {
      const doc = buildDoc(data);
      modelMock.findOne.mockReturnValue({
        exec: jest.fn().mockResolvedValue(doc),
      });
      return doc;
    };

    it('stores GTQ when a budget comes without a currency', async () => {
      const doc = owned({});

      await service.update('cat-1', 'user-1', { budgetLimitMinor: 500 });

      expect(doc).toMatchObject({ budgetCurrency: 'GTQ' });
    });

    it('refuses to reinterpret the integer in other decimals', async () => {
      owned({ budgetLimitMinor: 500, budgetCurrency: 'USD' });

      await expect(
        service.update('cat-1', 'user-1', { budgetCurrency: 'JPY' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('allows a currency change between equal decimals', async () => {
      const doc = owned({ budgetLimitMinor: 500, budgetCurrency: 'USD' });

      await service.update('cat-1', 'user-1', { budgetCurrency: 'GTQ' });

      expect(doc).toMatchObject({ budgetCurrency: 'GTQ' });
    });
  });
  describe('create', () => {
    it('stores GTQ for a budget without a currency', async () => {
      const built = jest.fn();
      Object.assign(service, {
        categoryModel: function (data: object) {
          built(data);
          return { save: jest.fn().mockResolvedValue(data) };
        },
      });

      await service.create('user-1', {
        name: 'Pets',
        icon: 'paw',
        color: '#000000',
        budgetLimitMinor: 500,
      });

      expect(built).toHaveBeenCalledWith(
        expect.objectContaining({ budgetCurrency: 'GTQ' }),
      );
    });
  });

  describe('income categories', () => {
    it('get no budget on creation', async () => {
      await expect(
        service.create('user-1', {
          name: 'Salary',
          icon: 's',
          color: '#000000',
          kind: 'income',
          budgetLimitMinor: 1,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('get no budget later either', async () => {
      const doc = buildDoc({ kind: 'income' });
      modelMock.findOne.mockReturnValue({
        exec: jest.fn().mockResolvedValue(doc),
      });

      await expect(
        service.update('cat-1', 'user-1', { budgetLimitMinor: 1 }),
      ).rejects.toThrow(BadRequestException);
      expect(doc.save).not.toHaveBeenCalled();
    });
  });
});
