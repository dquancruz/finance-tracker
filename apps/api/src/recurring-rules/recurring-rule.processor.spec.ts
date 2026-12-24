import { MAX_CATCH_UP } from '@finance-tracker/finance-utils';
import { calendarDayEnd } from '@finance-tracker/finance-utils';
import { Logger } from '@nestjs/common';
import { RecurringRuleProcessor } from './recurring-rule.processor';

const day = (date: string) => new Date(date);
const rule = (fields: object = {}) => ({
  _id: 'rule-1',
  userId: 'user-1',
  description: 'Rent',
  frequency: 'monthly',
  startDate: day('2026-08-31'),
  nextDueDate: day('2026-08-31'),
  template: { type: 'expense', accountId: 'acc', amountMinor: 100 },
  ...fields,
});

describe('RecurringRuleProcessor', () => {
  let saved: Array<Record<string, unknown>>;
  let save: jest.Mock;
  const ruleModel = { find: jest.fn(), updateOne: jest.fn() };
  const entries = { resolve: jest.fn() };
  const users = { findById: jest.fn() };
  const realtime = { emitChange: jest.fn() };
  let processor: RecurringRuleProcessor;

  const run = (...rules: object[]) => {
    ruleModel.find.mockReturnValue({ exec: () => Promise.resolve(rules) });
    return processor.handleDueRules();
  };
  const dates = () =>
    saved.map((t) => (t.dueDate as Date).toISOString().slice(0, 10));
  const advancedTo = () =>
    (ruleModel.updateOne.mock.calls as Array<[object, { $set: object }]>)[0][1]
      .$set;

  beforeEach(() => {
    jest.useFakeTimers({ now: day('2026-12-02T18:00:00Z') });
    jest.clearAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    saved = [];
    save = jest.fn((doc: Record<string, unknown>) => {
      saved.push(doc);
      return Promise.resolve();
    });
    const transactionModel = jest.fn((doc: Record<string, unknown>) => ({
      save: async () => {
        await save(doc);
        return { _id: `t${saved.length}` };
      },
    }));
    ruleModel.updateOne.mockReturnValue({
      exec: () => Promise.resolve({ modifiedCount: 1 }),
    });
    users.findById.mockResolvedValue({});
    entries.resolve.mockImplementation((_: string, entry: object) =>
      Promise.resolve({ entry, currency: 'GTQ' }),
    );
    processor = new RecurringRuleProcessor(
      ruleModel as never,
      transactionModel as never,
      entries as never,
      users as never,
      realtime as never,
    );
  });

  afterEach(() => jest.useRealTimers());

  it('asks only for active, live rules that are due', async () => {
    await run();

    expect(ruleModel.find).toHaveBeenCalledWith({
      isActive: true,
      deletedAt: { $exists: false },
      // the end of today, on the faked clock
      nextDueDate: { $lte: calendarDayEnd() },
    });
  });

  it('creates every overdue date and advances past today', async () => {
    await expect(run(rule())).resolves.toBe(4);

    expect(dates()).toEqual([
      '2026-08-31',
      '2026-09-30',
      '2026-10-31',
      '2026-11-30',
    ]);
    expect(saved[0]).toMatchObject({
      userId: 'user-1',
      recurringRuleId: 'rule-1',
      currency: 'GTQ',
      amountMinor: 100,
      notes: 'Rent',
      date: day('2026-08-31'),
    });
    expect(ruleModel.updateOne).toHaveBeenCalledWith(
      { _id: 'rule-1', nextDueDate: day('2026-08-31') },
      { $set: { nextDueDate: day('2026-12-31') } },
    );
  });

  it('creates what falls due today', async () => {
    await run(rule({ nextDueDate: day('2026-12-02'), frequency: 'daily' }));

    expect(dates()).toEqual(['2026-12-02']);
  });

  it('stops after the end date and deactivates the rule', async () => {
    await run(rule({ endDate: day('2026-09-30') }));

    expect(dates()).toEqual(['2026-08-31', '2026-09-30']);
    expect(advancedTo()).toEqual({
      nextDueDate: day('2026-10-31'),
      isActive: false,
    });
  });

  it('skips dates that already have a transaction and goes on', async () => {
    save.mockRejectedValueOnce({ code: 11000 });

    await expect(run(rule())).resolves.toBe(3);
    expect(advancedTo()).toEqual({ nextDueDate: day('2026-12-31') });
  });

  it('does not advance past a date it could not save', async () => {
    save.mockRejectedValueOnce(new Error('connection lost'));

    await expect(run(rule())).resolves.toBe(0);
    expect(ruleModel.updateOne).not.toHaveBeenCalled();
  });

  it('caps one run, warns and leaves the rest due', async () => {
    const daily = rule({
      frequency: 'daily',
      startDate: day('2026-01-01'),
      nextDueDate: day('2026-01-01'),
    });

    await expect(run(daily)).resolves.toBe(MAX_CATCH_UP);

    expect(advancedTo()).toEqual({ nextDueDate: day('2026-04-11') });
    expect(jest.spyOn(Logger.prototype, 'warn')).toHaveBeenCalledWith(
      expect.stringContaining('reached the limit'),
    );
  });

  it('goes on with the other rules when one cannot be resolved', async () => {
    entries.resolve.mockRejectedValueOnce(new Error('The account is archived'));

    await expect(run(rule(), rule({ _id: 'rule-2' }))).resolves.toBe(4);
    expect(ruleModel.updateOne).toHaveBeenCalledTimes(1);
  });

  it('creates nothing for a deleted user', async () => {
    users.findById.mockResolvedValue(null);

    await expect(run(rule())).resolves.toBe(0);
    expect(save).not.toHaveBeenCalled();
  });

  it('carries both sides of a transfer and keeps a deleted category', async () => {
    const template = {
      type: 'transfer',
      accountId: 'gtq',
      toAccountId: 'usd',
      amountMinor: 780,
      toAmountMinor: 100,
      categoryId: 'gone',
      notes: 'Savings',
    };

    await run(rule({ template, nextDueDate: day('2026-11-30') }));

    expect(entries.resolve).toHaveBeenCalledWith('user-1', template, {
      keptCategoryId: 'gone',
    });
    expect(saved).toEqual([expect.objectContaining(template)]);
  });

  it('counts repeated dates toward the cap', async () => {
    save.mockRejectedValueOnce({ code: 11000 });

    await expect(
      run(
        rule({
          frequency: 'daily',
          startDate: day('2026-01-01'),
          nextDueDate: day('2026-01-01'),
        }),
      ),
    ).resolves.toBe(MAX_CATCH_UP - 1);
    expect(advancedTo()).toEqual({ nextDueDate: day('2026-04-11') });
  });

  describe('events', () => {
    const calls = () => realtime.emitChange.mock.calls as unknown[][];
    const monthly = (id: string, userId: string) =>
      rule({ _id: id, userId, nextDueDate: day('2026-11-30') });

    it('announces once per user everything the run wrote', async () => {
      await run(
        monthly('r1', 'user-1'),
        monthly('r2', 'user-2'),
        monthly('r3', 'user-1'),
      );

      expect(calls()).toEqual([
        ['user-1', 'transaction:created', ['t1', 't3']],
        ['user-1', 'recurring-rule:updated', ['r1', 'r3']],
        ['user-2', 'transaction:created', ['t2']],
        ['user-2', 'recurring-rule:updated', ['r2']],
      ]);
    });

    it('announces what was saved before a rule failed halfway', async () => {
      save
        .mockImplementationOnce((doc: Record<string, unknown>) => {
          saved.push(doc);
          return Promise.resolve();
        })
        .mockRejectedValueOnce(new Error('down'));

      await run(rule());

      expect(calls()).toContainEqual(['user-1', 'transaction:created', ['t1']]);
      expect(calls()).toContainEqual(['user-1', 'recurring-rule:updated', []]);
    });

    it('announces no movement when none could be saved', async () => {
      save.mockRejectedValue(new Error('down'));

      await run(rule());

      // the gateway sends nothing for an empty list
      expect(calls()).toEqual([
        ['user-1', 'transaction:created', []],
        ['user-1', 'recurring-rule:updated', []],
      ]);
    });
  });
});
