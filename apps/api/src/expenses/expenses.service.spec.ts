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
    it('creates a simple expense via the "simple" discriminator', async () => {
      const doc = await service.create('user-1', {
        type: 'simple',
        categoryId: 'cat-1',
        amount: 42,
        date: '2026-01-15',
      });

      expect(modelMock.discriminators.simple).toHaveBeenCalledWith(
        expect.objectContaining({ userId: 'user-1', amount: 42 }),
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
          amount: 10,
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
        amount: 15,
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
        totalAmount: 1200,
        numInstallments: 12,
        interestType: 'none',
        startDate: '2026-01-01',
      });

      expect(doc.paymentSchedule).toHaveLength(12);
      expect(doc.installmentAmount).toBeCloseTo(100);
    });

    it.each([
      ['GTQ', 100, [33.33, 33.33, 33.34]],
      ['JPY', 1000, [333, 333, 334]],
      ['KWD', 10, [3.333, 3.333, 3.334]],
    ])(
      'stores a %s schedule as decimals, with the remainder last',
      async (currency, totalAmount, totals) => {
        const doc = await service.create('user-1', {
          type: 'installment',
          categoryId: 'cat-1',
          description: 'Laptop',
          currency,
          totalAmount,
          numInstallments: 3,
          startDate: '2026-01-01',
        });

        const schedule = doc.paymentSchedule as Array<{ totalDue: number }>;
        expect(schedule.map((row) => row.totalDue)).toEqual(totals);
        expect(doc.totalAmount).toBe(totalAmount);
      },
    );

    it('rejects a fractional number of installments as a bad request', async () => {
      await expect(
        service.create('user-1', {
          type: 'installment',
          categoryId: 'cat-1',
          description: 'Laptop',
          totalAmount: 100,
          numInstallments: 2.5,
          startDate: '2026-01-01',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws when the discriminator for a type is not registered', async () => {
      modelMock.discriminators = {};
      await expect(
        service.create('user-1', {
          type: 'simple',
          categoryId: 'cat-1',
          amount: 10,
          date: '2026-01-01',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  it('stores every amount of a schedule with interest in decimals', async () => {
    const doc = await service.create('user-1', {
      type: 'installment',
      categoryId: 'cat-1',
      description: 'Laptop',
      currency: 'KWD',
      totalAmount: 10,
      numInstallments: 3,
      interestType: 'simple',
      interestRate: 0.12,
      startDate: '2026-01-01',
    });

    expect(doc.paymentSchedule).toMatchObject([
      { principal: 3.333, interest: 0.1, totalDue: 3.433 },
      { principal: 3.333, interest: 0.1, totalDue: 3.433 },
      { principal: 3.334, interest: 0.1, totalDue: 3.434 },
    ]);
  });

  it('rejects a total too large for minor units as a bad request', async () => {
    await expect(
      service.create('user-1', {
        type: 'installment',
        categoryId: 'cat-1',
        description: 'Laptop',
        totalAmount: 1e14,
        numInstallments: 3,
        startDate: '2026-01-01',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects interest that overflows minor units as a bad request', async () => {
    await expect(
      service.create('user-1', {
        type: 'installment',
        categoryId: 'cat-1',
        description: 'Laptop',
        totalAmount: 1e13,
        numInstallments: 360,
        interestType: 'simple',
        interestRate: 10,
        startDate: '2026-01-01',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  describe('update of an installment schedule', () => {
    const row = (
      installmentNumber: number,
      principal: number,
      paid = false,
    ) => ({
      installmentNumber,
      principal,
      interest: 0,
      totalDue: principal,
      ...(paid ? { paidAt: new Date(2026, 1, 1) } : {}),
    });

    function mockPlan(data: Record<string, unknown>) {
      const doc = buildDoc({
        type: 'installment',
        interestType: 'none',
        startDate: new Date(2026, 0, 1),
        ...data,
      });
      modelMock.findOne.mockReturnValue({
        exec: jest.fn().mockResolvedValue(doc),
      });
    }

    it('leaves the schedule alone when rate and type are resent unchanged', async () => {
      const paymentSchedule = [row(1, 16.67, true), row(2, 16.65)];
      mockPlan({ totalAmount: 33.32, numInstallments: 2, paymentSchedule });

      const result = await service.update('exp-1', 'user-1', {
        description: 'Renamed',
        interestType: 'none',
        interestRate: 0,
      });

      expect(result.paymentSchedule).toBe(paymentSchedule);
    });

    it('keeps paid rows and the plan total after an earlier rounding', async () => {
      // 100 / 6 as it was split before: 16.67 five times, then 16.65
      const paid = [row(1, 16.67, true), row(2, 16.67, true)];
      mockPlan({
        totalAmount: 100,
        numInstallments: 6,
        interestType: 'simple',
        paymentSchedule: [
          ...paid,
          row(3, 16.67),
          row(4, 16.67),
          row(5, 16.67),
          row(6, 16.65),
        ],
      });

      const result = await service.update('exp-1', 'user-1', {
        interestType: 'none',
      });

      const rows = result.paymentSchedule!;
      expect(rows.slice(0, 2)).toEqual(paid);
      expect(rows.map((r) => r.principal)).toEqual([
        16.67, 16.67, 16.66, 16.66, 16.66, 16.68,
      ]);
      expect(rows[5].totalDue).toBe(16.68);
    });

    it('rebuilds a KWD schedule in decimals', async () => {
      const paid = row(1, 3.333, true);
      mockPlan({
        currency: 'KWD',
        totalAmount: 10,
        numInstallments: 3,
        paymentSchedule: [paid],
      });

      const result = await service.update('exp-1', 'user-1', {
        interestType: 'simple',
        interestRate: 0.12,
      });

      expect(result.paymentSchedule![0]).toBe(paid);
      expect(result.paymentSchedule!.slice(1)).toMatchObject([
        { principal: 3.333, interest: 0.1, totalDue: 3.433 },
        { principal: 3.334, interest: 0.1, totalDue: 3.434 },
      ]);
    });

    it('rebuilds when only the rate changes, and not when it is resent', async () => {
      const paymentSchedule = [row(1, 50), row(2, 50)];
      mockPlan({
        totalAmount: 100,
        numInstallments: 2,
        interestType: 'simple',
        interestRate: 0.12,
        paymentSchedule,
      });

      const same = await service.update('exp-1', 'user-1', {
        interestType: 'simple',
        interestRate: 0.12,
      });
      expect(same.paymentSchedule).toBe(paymentSchedule);

      const changed = await service.update('exp-1', 'user-1', {
        interestRate: 0.24,
      });
      expect(changed.paymentSchedule!.map((r) => r.interest)).toEqual([2, 2]);
    });

    it('settles an old JPY plan whose paid rows have decimals', async () => {
      mockPlan({
        currency: 'JPY',
        totalAmount: 1000,
        numInstallments: 6,
        interestType: 'simple',
        paymentSchedule: [
          row(1, 166.67, true),
          row(2, 166.67, true),
          row(3, 166.67, true),
        ],
      });

      const result = await service.update('exp-1', 'user-1', {
        interestType: 'none',
      });

      const total = result.paymentSchedule!.reduce(
        (sum, r) => sum + r.principal,
        0,
      );
      // 500.01 already paid, so the rest can only be within half a yen
      expect(Math.abs(total - 1000)).toBeLessThan(0.5);
    });

    it('never takes a principal below zero when settling', async () => {
      mockPlan({
        totalAmount: 100,
        numInstallments: 4,
        interestType: 'simple',
        paymentSchedule: [row(1, 90, true)],
      });

      const result = await service.update('exp-1', 'user-1', {
        interestType: 'none',
      });

      expect(result.paymentSchedule!.map((r) => r.principal)).toEqual([
        90, 10, 0, 0,
      ]);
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
        sortBy: 'amount',
        sortOrder: 'asc',
      });

      expect(modelMock.find).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-1',
          type: 'simple',
          categoryId: 'cat-1',
        }),
      );
      expect(sortFn).toHaveBeenCalledWith({ amount: 1 });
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
          { installmentNumber: 1, totalDue: 100 },
          { installmentNumber: 2, totalDue: 100 },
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
          paidAmount?: number;
        }>
      ).find((r) => r.installmentNumber === 1)!;

      expect(row.paidAt).toBeInstanceOf(Date);
      expect(row.paidAmount).toBe(100);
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
});
