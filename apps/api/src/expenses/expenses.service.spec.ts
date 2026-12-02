import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CategoriesService } from '../categories/categories.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { ExpensesService } from './expenses.service';
import { Expense } from './schemas/expense.schema';

interface MockDoc {
  save: jest.Mock;
  [key: string]: unknown;
}

function buildDoc(data: Record<string, unknown>): MockDoc {
  const doc: MockDoc = { ...data, save: jest.fn() };
  doc.save.mockImplementation(() => Promise.resolve(doc));
  return doc;
}

function buildDiscriminatorCtor() {
  return jest.fn().mockImplementation((data: Record<string, unknown>) => {
    return buildDoc(data);
  });
}

describe('ExpensesService', () => {
  let service: ExpensesService;
  let modelMock: {
    find: jest.Mock;
    findOne: jest.Mock;
    countDocuments: jest.Mock;
    discriminators: Record<string, jest.Mock>;
  };
  let findCategoryForUser: jest.Mock;

  beforeEach(async () => {
    modelMock = {
      find: jest.fn(),
      findOne: jest.fn(),
      countDocuments: jest.fn(),
      discriminators: {
        simple: buildDiscriminatorCtor(),
        recurring: buildDiscriminatorCtor(),
        installment: buildDiscriminatorCtor(),
      },
    };
    findCategoryForUser = jest.fn().mockResolvedValue({ _id: 'cat-1' });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ExpensesService,
        { provide: getModelToken(Expense.name), useValue: modelMock },
        {
          provide: CategoriesService,
          useValue: { findOneForUser: findCategoryForUser },
        },
        {
          provide: RealtimeGateway,
          useValue: {
            emitExpenseCreated: jest.fn(),
            emitExpenseUpdated: jest.fn(),
            emitExpenseDeleted: jest.fn(),
            emitInstallmentPaid: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<ExpensesService>(ExpensesService);
  });

  describe('create', () => {
    it('does not take an income category', async () => {
      findCategoryForUser.mockResolvedValue({ _id: 'cat-1', kind: 'income' });

      await expect(
        service.create('user-1', {
          type: 'simple',
          categoryId: 'cat-1',
          amountMinor: 42,
          date: '2026-01-15',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(modelMock.discriminators.simple).not.toHaveBeenCalled();
    });

    it('creates a simple expense via the "simple" discriminator', async () => {
      const doc = await service.create('user-1', {
        type: 'simple',
        categoryId: 'cat-1',
        amountMinor: 42,
        date: '2026-01-15',
      });

      expect(modelMock.discriminators.simple).toHaveBeenCalledWith(
        expect.objectContaining({ userId: 'user-1', amountMinor: 42 }),
      );
      expect(findCategoryForUser).toHaveBeenCalledWith('cat-1', 'user-1');
      expect((doc as unknown as MockDoc).save).toHaveBeenCalled();
    });

    it('does not persist when the category is not visible to the user', async () => {
      findCategoryForUser.mockRejectedValue(
        new NotFoundException('Category not found'),
      );

      await expect(
        service.create('user-1', {
          type: 'simple',
          categoryId: 'foreign-cat',
          amountMinor: 10,
          date: '2026-01-01',
        }),
      ).rejects.toThrow(NotFoundException);

      expect(modelMock.discriminators.simple).not.toHaveBeenCalled();
    });

    it('creates a recurring expense with nextDueDate seeded from startDate', async () => {
      const doc = await service.create('user-1', {
        type: 'recurring',
        categoryId: 'cat-1',
        description: 'Netflix',
        amountMinor: 15,
        frequency: 'monthly',
        startDate: '2026-01-01',
      });

      expect(modelMock.discriminators.recurring).toHaveBeenCalledWith(
        expect.objectContaining({
          nextDueDate: new Date('2026-01-01'),
          isActive: true,
        }),
      );
      expect(doc.nextDueDate).toEqual(new Date('2026-01-01'));
    });

    it('creates an installment expense with an amortization schedule', async () => {
      const doc = await service.create('user-1', {
        type: 'installment',
        categoryId: 'cat-1',
        description: 'Laptop',
        totalAmountMinor: 1200,
        numInstallments: 12,
        interestType: 'none',
        startDate: '2026-01-01',
      });

      expect(doc.paymentSchedule).toHaveLength(12);
      expect(doc.installmentAmountMinor).toBe(100);
    });

    it.each([
      ['GTQ', 10000, [3333, 3333, 3334]],
      ['JPY', 1000, [333, 333, 334]],
      ['KWD', 10000, [3333, 3333, 3334]],
    ])(
      'stores a %s schedule in minor units, with the remainder last',
      async (currency, totalAmountMinor, totals) => {
        const doc = await service.create('user-1', {
          type: 'installment',
          categoryId: 'cat-1',
          description: 'Laptop',
          currency,
          totalAmountMinor,
          numInstallments: 3,
          startDate: '2026-01-01',
        });

        expect(doc.paymentSchedule!.map((r) => r.totalDueMinor)).toEqual(
          totals,
        );
        expect(doc.amountMinor).toBe(totalAmountMinor);
        expect(doc.totalAmountMinor).toBe(totalAmountMinor);
      },
    );

    it('defaults new documents to GTQ', async () => {
      const doc = await service.create('user-1', {
        type: 'simple',
        categoryId: 'cat-1',
        amountMinor: 100,
        date: '2026-01-15',
      });

      expect(doc.currency).toBe('GTQ');
    });

    it('throws when the discriminator for a type is not registered', async () => {
      modelMock.discriminators = {};
      await expect(
        service.create('user-1', {
          type: 'simple',
          categoryId: 'cat-1',
          amountMinor: 10,
          date: '2026-01-01',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('update of an installment schedule', () => {
    const row = (installmentNumber: number, paid = false) => ({
      installmentNumber,
      dueDate: new Date(2026, installmentNumber, 1),
      principalMinor: 10000,
      interestMinor: 0,
      totalDueMinor: 10000,
      ...(paid ? { paidAt: new Date(2026, 1, 1) } : {}),
    });

    function mockPlan(data: Record<string, unknown> = {}) {
      const doc = buildDoc({
        type: 'installment',
        currency: 'GTQ',
        interestType: 'none',
        totalAmountMinor: 60000,
        installmentAmountMinor: 10000,
        paymentSchedule: [1, 2, 3, 4, 5, 6].map((n) => row(n, n <= 3)),
        ...data,
      });
      modelMock.findOne.mockReturnValue({
        exec: jest.fn().mockResolvedValue(doc),
      });
      return doc;
    }

    it('recalculates unpaid rows on the outstanding balance', async () => {
      const doc = mockPlan();
      const before = doc.paymentSchedule as ReturnType<typeof row>[];

      const result = await service.update('exp-1', 'user-1', {
        interestType: 'simple',
        interestRate: 0.12,
      });

      const rows = result.paymentSchedule!;
      expect(rows.slice(0, 3)).toEqual(before.slice(0, 3));
      expect(rows[0]).toBe(before[0]);
      // 300.00 outstanding at 1 % a month for 3 months = 9.00
      expect(rows.slice(3).map((r) => r.interestMinor)).toEqual([
        300, 300, 300,
      ]);
      expect(rows.slice(3).map((r) => r.totalDueMinor)).toEqual([
        10300, 10300, 10300,
      ]);
      expect(result.installmentAmountMinor).toBe(10300);
    });

    it('recalculates when only the rate changes, not when it is resent', async () => {
      const doc = mockPlan({ interestType: 'simple', interestRate: 0.12 });
      const before = doc.paymentSchedule;

      const same = await service.update('exp-1', 'user-1', {
        interestType: 'simple',
        interestRate: 0.12,
      });
      expect(same.paymentSchedule).toBe(before);

      const changed = await service.update('exp-1', 'user-1', {
        interestRate: 0.24,
      });
      expect(changed.paymentSchedule![5].interestMinor).toBe(600);
    });

    it('rejects a change to a currency with different decimals', async () => {
      mockPlan();

      await expect(
        service.update('exp-1', 'user-1', { currency: 'JPY' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('allows a change between currencies with equal decimals', async () => {
      mockPlan();

      const result = await service.update('exp-1', 'user-1', {
        currency: 'USD',
      });

      expect(result.currency).toBe('USD');
    });
  });

  describe('currency change of a single amount', () => {
    beforeEach(() => {
      const doc = buildDoc({
        type: 'simple',
        currency: 'USD',
        amountMinor: 1000,
      });
      modelMock.findOne.mockReturnValue({
        exec: jest.fn().mockResolvedValue(doc),
      });
    });

    it('requires the new amount when the decimals change', async () => {
      await expect(
        service.update('exp-1', 'user-1', { currency: 'JPY' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('accepts it together with the amount', async () => {
      const result = await service.update('exp-1', 'user-1', {
        currency: 'JPY',
        amountMinor: 1500,
      });

      expect(result).toMatchObject({ currency: 'JPY', amountMinor: 1500 });
    });
  });

  describe('findAllForUser', () => {
    it('applies filters, sort, and pagination', async () => {
      const exec1 = jest.fn().mockResolvedValue([]);
      const limitFn = jest.fn().mockReturnValue({ exec: exec1 });
      const skipFn = jest.fn().mockReturnValue({ limit: limitFn });
      const sortFn = jest.fn().mockReturnValue({ skip: skipFn });
      modelMock.find.mockReturnValue({ sort: sortFn });
      modelMock.countDocuments.mockReturnValue({
        exec: jest.fn().mockResolvedValue(3),
      });

      const result = await service.findAllForUser('user-1', {
        type: 'simple',
        categoryId: 'cat-1',
        page: 2,
        limit: 10,
        sortBy: 'amountMinor',
        sortOrder: 'asc',
      });

      expect(modelMock.find).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-1',
          type: 'simple',
          categoryId: 'cat-1',
        }),
      );
      expect(sortFn).toHaveBeenCalledWith({ amountMinor: 1 });
      expect(skipFn).toHaveBeenCalledWith(10);
      expect(limitFn).toHaveBeenCalledWith(10);
      expect(result.total).toBe(3);
      expect(result.totalPages).toBe(1);
    });
  });

  describe('findOneForUser', () => {
    it('throws NotFoundException when missing', async () => {
      modelMock.findOne.mockReturnValue({
        exec: jest.fn().mockResolvedValue(null),
      });
      await expect(service.findOneForUser('x', 'user-1')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('does not move to an income category', async () => {
      const doc = buildDoc({ type: 'simple', currency: 'GTQ' });
      modelMock.findOne.mockReturnValue({
        exec: jest.fn().mockResolvedValue(doc),
      });
      findCategoryForUser.mockResolvedValue({ _id: 'cat-2', kind: 'income' });

      await expect(
        service.update('exp-1', 'user-1', { categoryId: 'cat-2' }),
      ).rejects.toThrow(BadRequestException);
      expect(doc.save).not.toHaveBeenCalled();
    });

    it('does not persist when the new category is not visible to the user', async () => {
      const doc = buildDoc({ type: 'simple', categoryId: 'cat-1' });
      modelMock.findOne.mockReturnValue({
        exec: jest.fn().mockResolvedValue(doc),
      });
      findCategoryForUser.mockRejectedValue(
        new NotFoundException('Category not found'),
      );

      await expect(
        service.update('exp-1', 'user-1', { categoryId: 'foreign-cat' }),
      ).rejects.toThrow(NotFoundException);

      expect(doc.save).not.toHaveBeenCalled();
    });
  });

  describe('payInstallment', () => {
    it('marks the given installment as paid', async () => {
      const doc = buildDoc({
        type: 'installment',
        paymentSchedule: [
          { installmentNumber: 1, totalDueMinor: 100 },
          { installmentNumber: 2, totalDueMinor: 100 },
        ],
      });
      modelMock.findOne.mockReturnValue({
        exec: jest.fn().mockResolvedValue(doc),
      });

      const result = await service.payInstallment('id', 'user-1', 1, {});
      const row = (
        result.paymentSchedule as Array<{
          installmentNumber: number;
          paidAt?: Date;
          paidAmountMinor?: number;
        }>
      ).find((r) => r.installmentNumber === 1)!;

      expect(row.paidAt).toBeInstanceOf(Date);
      expect(row.paidAmountMinor).toBe(100);
    });

    it('throws BadRequestException for non-installment expenses', async () => {
      const doc = buildDoc({ type: 'simple' });
      modelMock.findOne.mockReturnValue({
        exec: jest.fn().mockResolvedValue(doc),
      });

      await expect(
        service.payInstallment('id', 'user-1', 1, {}),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('payRecurringOccurrence / processDueRecurringExpenses', () => {
    // Use the local-time Date constructor (year, month, day) — new
    // Date('YYYY-MM-DD') parses as UTC midnight and can shift a day when the
    // local timezone offset is negative, same pitfall documented in
    // finance-utils/src/recurrence.test.ts.
    beforeEach(() => {
      jest.useFakeTimers().setSystemTime(new Date(2026, 0, 15));
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('advances nextDueDate using the shared recurrence engine', async () => {
      const doc = buildDoc({
        type: 'recurring',
        frequency: 'monthly',
        nextDueDate: new Date(2026, 0, 1),
      });
      modelMock.findOne.mockReturnValue({
        exec: jest.fn().mockResolvedValue(doc),
      });

      const result = await service.payRecurringOccurrence('id', 'user-1');

      expect(result.lastPaidDate).toEqual(new Date(2026, 0, 1));
      expect((result.nextDueDate as Date).getMonth()).toBe(1); // February
    });

    it('deactivates a recurring expense once past its endDate', async () => {
      const doc = buildDoc({
        type: 'recurring',
        frequency: 'monthly',
        nextDueDate: new Date(2020, 0, 1),
        endDate: new Date(2020, 0, 15),
      });
      modelMock.findOne.mockReturnValue({
        exec: jest.fn().mockResolvedValue(doc),
      });

      const result = await service.payRecurringOccurrence('id', 'user-1');

      expect(result.isActive).toBe(false);
    });

    it('processes every due recurring expense in one pass', async () => {
      const due = [
        buildDoc({
          type: 'recurring',
          frequency: 'monthly',
          nextDueDate: new Date(2020, 0, 1),
        }),
        buildDoc({
          type: 'recurring',
          frequency: 'weekly',
          nextDueDate: new Date(2020, 0, 1),
        }),
      ];
      modelMock.find.mockReturnValue({
        exec: jest.fn().mockResolvedValue(due),
      });

      const count = await service.processDueRecurringExpenses();

      expect(count).toBe(2);
      expect(due[0].save).toHaveBeenCalled();
      expect(due[1].save).toHaveBeenCalled();
    });
  });
  describe('money writes', () => {
    const find = (doc: unknown) =>
      modelMock.findOne.mockReturnValue({
        exec: jest.fn().mockResolvedValue(doc),
      });

    it('records the partial amount the client paid', async () => {
      find(
        buildDoc({
          type: 'installment',
          paymentSchedule: [{ installmentNumber: 1, totalDueMinor: 10000 }],
        }),
      );

      const result = await service.payInstallment('exp-1', 'user-1', 1, {
        paidAmountMinor: 2500,
      });

      expect(result.paymentSchedule![0].paidAmountMinor).toBe(2500);
    });

    it('saves a new recurring amount', async () => {
      find(buildDoc({ type: 'recurring', currency: 'GTQ', amountMinor: 1000 }));

      const result = await service.update('exp-1', 'user-1', {
        amountMinor: 1750,
      });

      expect(result.amountMinor).toBe(1750);
    });

    it('keeps advancing the others when one recurring expense fails', async () => {
      const make = (save: jest.Mock) => ({
        ...buildDoc({
          type: 'recurring',
          frequency: 'monthly',
          nextDueDate: new Date(2026, 0, 1),
        }),
        save,
      });
      const broken = make(jest.fn().mockRejectedValue(new Error('invalid')));
      const fine = make(jest.fn());
      fine.save.mockResolvedValue(fine);
      modelMock.find.mockReturnValue({
        exec: jest.fn().mockResolvedValue([broken, fine]),
      });

      await expect(service.processDueRecurringExpenses()).resolves.toBe(1);
      expect(fine.save).toHaveBeenCalled();
    });
  });
  describe('due dates on a server behind UTC', () => {
    // 20:00 on Nov 30 in Guatemala, already Dec 1 in UTC
    beforeEach(() =>
      jest.useFakeTimers().setSystemTime(new Date('2026-12-01T02:00:00Z')),
    );
    afterEach(() => jest.useRealTimers());

    it('looks for recurring expenses due by today, not by tomorrow', async () => {
      modelMock.find.mockReturnValue({
        exec: jest.fn().mockResolvedValue([]),
      });

      await service.processDueRecurringExpenses();

      expect(modelMock.find).toHaveBeenCalledWith(
        expect.objectContaining({
          nextDueDate: { $lte: new Date('2026-11-30T23:59:59.999Z') },
        }),
      );
    });

    it.each(['2026-11-30', '2026-11-30T06:00:00Z'])(
      'advances a charge due today (%s)',
      async (due) => {
        const doc = {
          ...buildDoc({ type: 'recurring', frequency: 'monthly' }),
          nextDueDate: new Date(due),
          save: jest.fn(),
        };
        doc.save.mockResolvedValue(doc);
        modelMock.find.mockReturnValue({
          exec: jest.fn().mockResolvedValue([doc]),
        });

        await service.processDueRecurringExpenses();

        expect(doc.nextDueDate.toISOString().slice(0, 10)).toBe('2026-12-30');
      },
    );

    it('bounds upcoming recurring charges by calendar days', async () => {
      modelMock.find.mockReturnValue({
        sort: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue([]),
        }),
      });

      await service.findUpcomingRecurring('user-1', 3);

      expect(modelMock.find).toHaveBeenCalledWith(
        expect.objectContaining({
          nextDueDate: { $lte: new Date('2026-12-03T23:59:59.999Z') },
        }),
      );
    });

    it('keeps a subscription on the 1st when it advances', async () => {
      const doc = {
        ...buildDoc({ type: 'recurring', frequency: 'monthly' }),
        nextDueDate: new Date('2026-11-01'),
        save: jest.fn(),
      };
      doc.save.mockResolvedValue(doc);
      modelMock.find.mockReturnValue({
        exec: jest.fn().mockResolvedValue([doc]),
      });

      await service.processDueRecurringExpenses();

      expect(doc.nextDueDate).toEqual(new Date('2026-12-01'));
    });
  });
});
