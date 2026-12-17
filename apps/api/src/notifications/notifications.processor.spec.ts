import { Test, TestingModule } from '@nestjs/testing';
import { AnalyticsService } from '../analytics/analytics.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { UsersService } from '../users/users.service';
import { NotificationsProcessor } from './notifications.processor';
import { NotificationsService } from './notifications.service';

describe('NotificationsProcessor', () => {
  let processor: NotificationsProcessor;
  let usersService: { findAllActive: jest.Mock };
  let analyticsService: {
    getBudgetStatus: jest.Mock;
    getUpcomingPayments: jest.Mock;
  };
  let notificationsService: {
    createDeduped: jest.Mock;
  };
  let realtimeGateway: {
    emitBudgetAlert: jest.Mock;
    emitRecurringDueSoon: jest.Mock;
  };

  beforeEach(async () => {
    usersService = {
      findAllActive: jest
        .fn()
        .mockResolvedValue([{ _id: { toString: () => 'user-1' } }]),
    };
    analyticsService = {
      getBudgetStatus: jest.fn().mockResolvedValue([]),
      getUpcomingPayments: jest.fn().mockResolvedValue([]),
    };
    notificationsService = {
      createDeduped: jest
        .fn()
        .mockResolvedValue({ notification: { _id: 'notif-1' }, created: true }),
    };
    realtimeGateway = {
      emitBudgetAlert: jest.fn(),
      emitRecurringDueSoon: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsProcessor,
        { provide: UsersService, useValue: usersService },
        { provide: AnalyticsService, useValue: analyticsService },
        { provide: NotificationsService, useValue: notificationsService },
        { provide: RealtimeGateway, useValue: realtimeGateway },
      ],
    }).compile();

    processor = module.get<NotificationsProcessor>(NotificationsProcessor);
  });

  it.each([
    // the tests run in America/Guatemala, six hours behind UTC
    ['2026-12-01T02:00:00Z', '2026-11'],
    ['2026-12-01T06:00:00Z', '2026-12'],
  ])('dedupes a budget alert at %s under %s', async (now, month) => {
    jest.useFakeTimers({ now: new Date(now) });
    analyticsService.getBudgetStatus.mockResolvedValue([
      {
        categoryId: 'cat-1',
        categoryName: 'Groceries',
        currency: 'GTQ',
        budgetLimitMinor: 10000,
        spentMinor: 12000,
        remainingMinor: -2000,
        unconvertedCount: 0,
        percentage: 120,
      },
    ]);

    try {
      await processor.handleChecks();
    } finally {
      jest.useRealTimers();
    }

    expect(notificationsService.createDeduped).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({ dedupeKey: `budget:cat-1:${month}` }),
    );
  });

  it('creates a budget_overrun notification when a category is at/over 100%', async () => {
    analyticsService.getBudgetStatus.mockResolvedValue([
      {
        categoryId: 'cat-1',
        categoryName: 'Groceries',
        currency: 'GTQ',
        budgetLimitMinor: 10000,
        spentMinor: 12000,
        remainingMinor: -2000,
        unconvertedCount: 0,
        percentage: 120,
      },
    ]);

    await processor.handleChecks();

    const [userIdArg, inputArg] = notificationsService.createDeduped.mock
      .calls[0] as [string, { type: string; dedupeKey: string }];
    expect(userIdArg).toBe('user-1');
    expect(inputArg.type).toBe('budget_overrun');
    expect(inputArg.dedupeKey).toContain('budget:cat-1:');
    expect(realtimeGateway.emitBudgetAlert).toHaveBeenCalledWith('user-1', {
      _id: 'notif-1',
    });
  });

  it('skips categories under budget', async () => {
    analyticsService.getBudgetStatus.mockResolvedValue([
      {
        categoryId: 'cat-1',
        categoryName: 'Groceries',
        currency: 'GTQ',
        budgetLimitMinor: 10000,
        spentMinor: 5000,
        remainingMinor: 5000,
        unconvertedCount: 0,
        percentage: 50,
      },
    ]);

    await processor.handleChecks();

    expect(notificationsService.createDeduped).not.toHaveBeenCalled();
  });

  it('does not push a real-time alert when the dedupe key already exists', async () => {
    analyticsService.getBudgetStatus.mockResolvedValue([
      {
        categoryId: 'cat-1',
        categoryName: 'Groceries',
        currency: 'GTQ',
        budgetLimitMinor: 10000,
        spentMinor: 12000,
        remainingMinor: -2000,
        unconvertedCount: 0,
        percentage: 120,
      },
    ]);
    notificationsService.createDeduped.mockResolvedValue({
      notification: { _id: 'notif-1' },
      created: false,
    });

    await processor.handleChecks();

    expect(notificationsService.createDeduped).toHaveBeenCalled();
    expect(realtimeGateway.emitBudgetAlert).not.toHaveBeenCalled();
  });

  it('creates a payment_due notification for payments due within the window', async () => {
    analyticsService.getUpcomingPayments.mockResolvedValue([
      {
        expenseId: 'exp-1',
        description: 'Netflix',
        amountMinor: 1500,
        currency: 'GTQ',
        originalAmountMinor: 1500,
        originalCurrency: 'GTQ',
        dueDate: new Date(),
        daysUntilDue: 1,
        type: 'recurring',
      },
    ]);

    await processor.handleChecks();

    const [userIdArg, inputArg] = notificationsService.createDeduped.mock
      .calls[0] as [string, { type: string; dedupeKey: string }];
    expect(userIdArg).toBe('user-1');
    expect(inputArg.type).toBe('payment_due');
    expect(inputArg.dedupeKey).toContain('payment:exp-1:');
    expect(realtimeGateway.emitRecurringDueSoon).toHaveBeenCalledWith(
      'user-1',
      { _id: 'notif-1' },
    );
  });

  it('ignores payments further out than the alert window', async () => {
    analyticsService.getUpcomingPayments.mockResolvedValue([
      {
        expenseId: 'exp-1',
        description: 'Netflix',
        amountMinor: 1500,
        currency: 'GTQ',
        originalAmountMinor: 1500,
        originalCurrency: 'GTQ',
        dueDate: new Date(),
        daysUntilDue: 10,
        type: 'recurring',
      },
    ]);

    await processor.handleChecks();

    expect(notificationsService.createDeduped).not.toHaveBeenCalled();
  });

  const message = () =>
    (
      notificationsService.createDeduped.mock.calls[0] as [
        string,
        { message: string },
      ]
    )[1].message.replace(/\s/g, ' ');

  it('asks for amounts in the currency of the user', async () => {
    usersService.findAllActive.mockResolvedValue([
      { _id: { toString: () => 'user-1' }, defaultCurrency: 'JPY' },
    ]);

    await processor.handleChecks();

    expect(analyticsService.getBudgetStatus).toHaveBeenCalledWith(
      'user-1',
      undefined,
      'JPY',
    );
    expect(analyticsService.getUpcomingPayments).toHaveBeenCalledWith(
      'user-1',
      3,
      'JPY',
    );
  });

  it('shows the original amount of a payment it cannot convert', async () => {
    analyticsService.getUpcomingPayments.mockResolvedValue([
      {
        expenseId: 'exp-1',
        description: 'Netflix',
        amountMinor: null,
        currency: 'GTQ',
        originalAmountMinor: 1234,
        originalCurrency: 'KWD',
        dueDate: new Date(),
        daysUntilDue: 1,
        type: 'recurring',
      },
    ]);

    await processor.handleChecks();

    expect(message()).toContain('KWD 1.234');
  });

  it('does not alert on a budget it cannot compare', async () => {
    analyticsService.getBudgetStatus.mockResolvedValue([
      { categoryId: 'cat-1', percentage: null, budgetLimitMinor: null },
    ]);

    await processor.handleChecks();

    expect(notificationsService.createDeduped).not.toHaveBeenCalled();
  });

  it('says so when an overrun leaves expenses out', async () => {
    analyticsService.getBudgetStatus.mockResolvedValue([
      {
        categoryId: 'cat-1',
        categoryName: 'Groceries',
        currency: 'USD',
        budgetLimitMinor: 10000,
        spentMinor: 12000,
        percentage: 120,
        unconvertedCount: 2,
      },
    ]);

    await processor.handleChecks();

    expect(message()).toContain('$120.00 of your $100.00');
    expect(message()).toContain('2 expense(s) could not be converted');
  });

  it('skips a run entirely if the previous one is still in progress (overlap guard)', async () => {
    let resolveFirstRun: () => void = () => {};
    const firstRunGate = new Promise<void>((resolve) => {
      resolveFirstRun = resolve;
    });
    usersService.findAllActive.mockImplementationOnce(async () => {
      await firstRunGate;
      return [];
    });

    const firstRun = processor.handleChecks();
    const secondRun = processor.handleChecks(); // should be skipped, no-op

    resolveFirstRun();
    await Promise.all([firstRun, secondRun]);

    // findAllActive should only have been invoked once (the first run) —
    // the second call returned early without querying anything.
    expect(usersService.findAllActive).toHaveBeenCalledTimes(1);
  });
});
