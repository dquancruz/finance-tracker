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
  const model = Object.assign(
    jest.fn((fields: Record<string, unknown>) => saving(fields)),
    { findOne: jest.fn() },
  );
  const entries = { resolve: jest.fn() };
  const service = new RecurringRulesService(model as never, entries as never);
  const found = (doc: unknown) =>
    model.findOne.mockReturnValue({ exec: () => Promise.resolve(doc) });

  beforeEach(() => {
    jest.useFakeTimers({ now: day('2026-12-02T18:00:00Z') });
    jest.clearAllMocks();
    entries.resolve.mockImplementation((_: string, entry: object) =>
      Promise.resolve({ entry, currency: 'GTQ' }),
    );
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
});
