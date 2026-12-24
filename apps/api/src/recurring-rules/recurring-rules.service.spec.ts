import { BadRequestException, NotFoundException } from '@nestjs/common';
import { model as mongooseModel } from 'mongoose';
import { RecurringRulesService } from './recurring-rules.service';
import { RecurringRuleSchema } from './schemas/recurring-rule.schema';

const RuleModel = mongooseModel('RecurringRuleSpec', RecurringRuleSchema);
const day = (date: string) => new Date(date);
const template = { type: 'expense' as const, accountId: 'a', amountMinor: 5 };

const saving = (fields: Record<string, unknown>) => {
  const doc = new RuleModel(fields);
  jest.spyOn(doc, 'save').mockImplementation(async () => {
    await doc.validate();
    return doc;
  });
  return doc;
};
const stored = (fields: object = {}) =>
  saving({
    userId: 'user-1',
    description: 'Rent',
    template,
    frequency: 'monthly',
    startDate: day('2026-01-31'),
    nextDueDate: day('2026-02-28'),
    ...fields,
  });

describe('RecurringRulesService', () => {
  let saved: unknown;
  const model = Object.assign(
    jest.fn((fields: Record<string, unknown>) => (saved = saving(fields))),
    { findOne: jest.fn(), find: jest.fn() },
  );
  const entries = { resolve: jest.fn() };
  const processor = { processRule: jest.fn(), announce: jest.fn() };
  const realtime = { emitChange: jest.fn() };
  const service = new RecurringRulesService(
    model as never,
    entries as never,
    processor as never,
    realtime as never,
  );
  const found = (doc: unknown) =>
    model.findOne.mockReturnValue({ exec: () => Promise.resolve(doc) });

  beforeEach(() => {
    jest.useFakeTimers({ now: day('2026-12-02T18:00:00Z') });
    jest.clearAllMocks();
    entries.resolve.mockImplementation((_: string, entry: object) =>
      Promise.resolve({ entry, currency: 'GTQ' }),
    );
    processor.processRule.mockResolvedValue(0);
    // reading back after charging returns what was just saved
    model.findOne.mockReturnValue({ exec: () => Promise.resolve(saved) });
  });
  afterEach(() => jest.useRealTimers());

  const create = (extra: object = {}) =>
    service.create('user-1', {
      description: 'Rent',
      template,
      frequency: 'monthly',
      startDate: '2026-01-31',
      ...extra,
    });

  it('starts with the first due date on the start date', async () => {
    const rule = await create();

    expect(rule.nextDueDate).toEqual(day('2026-01-31'));
    expect(entries.resolve).toHaveBeenCalledWith('user-1', template);
  });

  it('creates what is due at once and returns the rule as that left it', async () => {
    const charged = stored({ nextDueDate: day('2026-12-31') });
    found(charged);

    await expect(create()).resolves.toBe(charged);
    expect(processor.processRule).toHaveBeenCalledWith(saved, {
      transactionIds: [],
      ruleIds: [],
    });
  });

  it('keeps the rule when creating what is due fails', async () => {
    processor.processRule.mockRejectedValue(new Error('boom'));

    const rule = await create();

    expect(rule.nextDueDate).toEqual(day('2026-01-31'));
  });

  it('moves past the paused period before charging anything', async () => {
    const rule = stored({ isActive: false });
    found(rule);
    const save = jest.spyOn(rule, 'save');
    let dueWhenCharged: unknown;
    let savesBefore = 0;
    processor.processRule.mockImplementation(() => {
      dueWhenCharged = rule.nextDueDate;
      savesBefore = save.mock.calls.length;
      return Promise.resolve(0);
    });

    await service.update('id', 'user-1', { isActive: true });

    expect(dueWhenCharged).toEqual(day('2026-12-31'));
    expect(savesBefore).toBe(1);
  });

  it('charges on resuming, not on other changes', async () => {
    found(stored());
    await service.update('id', 'user-1', { description: 'New' });
    await service.update('id', 'user-1', { isActive: false });
    expect(processor.processRule).not.toHaveBeenCalled();

    found(stored({ isActive: false }));
    await service.update('id', 'user-1', { isActive: true });
    expect(processor.processRule).toHaveBeenCalledTimes(1);
  });

  it('rejects an end before the start', async () => {
    await expect(create({ endDate: '2026-01-30' })).rejects.toThrow(
      BadRequestException,
    );
    found(stored());
    await expect(
      service.update('id', 'user-1', { endDate: '2026-01-30' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('answers 404 to a rule that is not a live one of the caller', async () => {
    found(null);

    await expect(service.softDelete('id', 'user-2')).rejects.toThrow(
      NotFoundException,
    );
    expect(model.findOne).toHaveBeenCalledWith({
      _id: 'id',
      userId: 'user-2',
      deletedAt: { $exists: false },
    });
  });

  it('does not owe what fell due while paused', async () => {
    found(stored({ isActive: false }));

    const rule = await service.update('id', 'user-1', { isActive: true });

    expect(rule.nextDueDate).toEqual(day('2026-12-31'));
  });

  it('leaves the overdue dates of a rule that was never paused', async () => {
    found(stored());

    const rule = await service.update('id', 'user-1', { isActive: true });

    expect(rule.nextDueDate).toEqual(day('2026-02-28'));
  });

  it('moves the next date onto a new frequency', async () => {
    found(stored());

    const rule = await service.update('id', 'user-1', { frequency: 'yearly' });

    expect(rule.nextDueDate).toEqual(day('2027-01-31'));
  });

  it("lists only the caller's live rules, by cursor", async () => {
    const chain = {
      sort: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue([]),
    };
    model.find.mockReturnValue(chain);

    await service.findAllForUser('user-1', { cursor: 'c', limit: 2 });

    expect(model.find).toHaveBeenCalledWith({
      userId: 'user-1',
      deletedAt: { $exists: false },
      _id: { $gt: 'c' },
    });
    expect(chain.limit).toHaveBeenCalledWith(3);
  });

  it("saves a new rule under the caller's id", async () => {
    const rule = await create();

    expect(rule.userId).toBe('user-1');
  });

  it("checks a new template against the caller's data before saving it", async () => {
    found(stored());
    const next = { ...template, accountId: 'b', amountMinor: 9 };

    const rule = await service.update('id', 'user-1', { template: next });

    expect(entries.resolve).toHaveBeenCalledWith(
      'user-1',
      next,
      expect.objectContaining({ keptAccountIds: ['a'] }),
    );
    expect(rule.template).toMatchObject({ accountId: 'b', amountMinor: 9 });
  });

  it('does not save a template that does not pass', async () => {
    const doc = stored();
    found(doc);
    entries.resolve.mockRejectedValue(new BadRequestException('nope'));

    await expect(service.update('id', 'user-1', { template })).rejects.toThrow(
      'nope',
    );
    expect(jest.spyOn(doc, 'save')).not.toHaveBeenCalled();
  });

  it.each([
    ['keeps', 'expense', 'cat'],
    ['checks again', 'income', undefined],
  ] as const)(
    '%s the category when the new template is %s',
    async (_, type, kept) => {
      found(stored({ template: { ...template, categoryId: 'cat' } }));

      await service.update('id', 'user-1', {
        template: { ...template, type, categoryId: 'cat' },
      });

      expect(entries.resolve).toHaveBeenCalledWith(
        'user-1',
        expect.anything(),
        { keptAccountIds: ['a'], keptCategoryId: kept },
      );
    },
  );

  it('pauses and deletes, so that nothing more is charged', async () => {
    found(stored());
    const paused = await service.update('id', 'user-1', { isActive: false });
    expect(paused.isActive).toBe(false);

    found(stored());
    const deleted = await service.softDelete('id', 'user-1');
    expect(deleted.deletedAt).toBeInstanceOf(Date);
  });

  it('clears the end date with null', async () => {
    found(stored({ endDate: day('2026-12-31') }));

    const rule = await service.update('id', 'user-1', { endDate: null });

    expect(rule.endDate).toBeUndefined();
  });

  it('does not move back a future date when resuming', async () => {
    found(stored({ isActive: false, nextDueDate: day('2027-01-31') }));

    const rule = await service.update('id', 'user-1', { isActive: true });

    expect(rule.nextDueDate).toEqual(day('2027-01-31'));
  });

  describe('events', () => {
    it('announces a created rule and the movements it charged', async () => {
      processor.processRule.mockImplementation(
        (
          _: unknown,
          changes: { transactionIds: string[]; ruleIds: string[] },
        ) => {
          changes.transactionIds.push('t1');
          changes.ruleIds.push('r1');
          return Promise.resolve(1);
        },
      );

      await create();

      expect(realtime.emitChange.mock.calls).toEqual([
        ['user-1', 'recurring-rule:created', [expect.any(String)]],
      ]);
      // the rule is already announced: only its movements are left
      expect(processor.announce).toHaveBeenCalledWith('user-1', {
        transactionIds: ['t1'],
        ruleIds: [],
      });
    });

    it.each([
      ['updated', { description: 'New' }],
      ['updated', { isActive: true }],
    ])('announces a %s rule (%j)', async (change, body) => {
      found(stored({ isActive: false }));

      await service.update('id', 'user-1', body);

      expect(realtime.emitChange).toHaveBeenCalledWith(
        'user-1',
        `recurring-rule:${change}`,
        [expect.any(String)],
      );
    });

    it('announces a deleted rule', async () => {
      found(stored());

      await service.softDelete('id', 'user-1');

      expect(realtime.emitChange).toHaveBeenCalledWith(
        'user-1',
        'recurring-rule:deleted',
        ['id'],
      );
    });

    it('says nothing when the rule cannot be saved', async () => {
      const rule = stored();
      jest.spyOn(rule, 'save').mockRejectedValue(new Error('down'));
      found(rule);

      await expect(
        service.update('id', 'user-1', { description: 'New' }),
      ).rejects.toThrow('down');

      expect(realtime.emitChange).not.toHaveBeenCalled();
    });
  });
});
