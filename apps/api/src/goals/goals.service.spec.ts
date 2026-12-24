import { ConflictException, NotFoundException } from '@nestjs/common';
import { Error as MongooseError, model, Types } from 'mongoose';
import { GoalsService } from './goals.service';
import { GoalSchema } from './schemas/goal.schema';

// the real schema, so that casting and unsetting are Mongoose's own
const GoalModel = model('GoalSpec', GoalSchema);
const ID = new Types.ObjectId().toString();

const stored = (fields: Record<string, unknown> = {}) =>
  GoalModel.hydrate({
    _id: new Types.ObjectId(ID),
    userId: 'ana',
    name: 'Trip',
    currency: 'GTQ',
    targetMinor: 1000,
    currentMinor: 100,
    monthlyContributionMinor: 300,
    status: 'active',
    ...fields,
  });

describe('GoalsService', () => {
  const query = (result: unknown) => ({ exec: () => Promise.resolve(result) });
  let findOne: jest.Mock;
  let find: jest.Mock;
  let save: jest.SpyInstance;
  const realtime = { emitChange: jest.fn() };
  let service: GoalsService;

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-01-15T18:00:00Z') });
    jest.clearAllMocks();
    findOne = jest.fn();
    find = jest.fn();
    const goals = Object.assign(
      function (data: object) {
        return new GoalModel(data);
      },
      { findOne, find },
    );
    service = new GoalsService(goals as never, realtime as never);
    save = jest.spyOn(GoalModel.prototype, 'save').mockImplementation(function (
      this: unknown,
    ) {
      return Promise.resolve(this);
    });
  });
  afterEach(() => {
    save.mockRestore();
    jest.useRealTimers();
  });

  const owned = (goal: unknown) => findOne.mockReturnValue(query(goal));

  it.each([
    ['below the target', { currentMinor: 999 }, 'active'],
    ['at the target', { currentMinor: 1000 }, 'achieved'],
    ['over it but paused', { currentMinor: 2000, status: 'paused' }, 'paused'],
    ['with nothing saved', {}, 'active'],
  ] as const)('creates a goal %s', async (_, fields, status) => {
    const goal = await service.create('ana', {
      name: 'Trip',
      targetMinor: 1000,
      ...fields,
    });

    expect(goal).toMatchObject({ userId: 'ana', currency: 'GTQ', status });
    expect(realtime.emitChange).toHaveBeenCalledWith('ana', 'goal:created', [
      String(goal._id),
    ]);
  });

  it.each([
    ['reaches the target', {}, { currentMinor: 1000 }, 'achieved'],
    [
      'drops below it',
      { status: 'achieved', currentMinor: 1000 },
      { currentMinor: 999 },
      'active',
    ],
    [
      'gets a higher target',
      { status: 'achieved', currentMinor: 1000 },
      { targetMinor: 1001 },
      'active',
    ],
    ['stays paused', { status: 'paused' }, { currentMinor: 5000 }, 'paused'],
    [
      'is resumed already reached',
      { status: 'paused', currentMinor: 5000 },
      { status: 'active' },
      'achieved',
    ],
    [
      'is paused once reached',
      { status: 'achieved', currentMinor: 1000 },
      { status: 'paused' },
      'paused',
    ],
  ] as const)('a goal that %s', async (_, before, change, status) => {
    owned(stored(before));

    const goal = await service.update(ID, 'ana', change);

    expect(goal.status).toBe(status);
  });

  it('clears what is sent as null and keeps what is not sent', async () => {
    owned(stored({ icon: 'plane', targetDate: new Date('2026-06-01') }));

    const goal = await service.update(ID, 'ana', {
      targetDate: null,
      name: undefined,
    });

    expect(goal.targetDate).toBeUndefined();
    expect(goal.icon).toBe('plane');
    expect(goal.name).toBe('Trip');
    expect(realtime.emitChange).toHaveBeenCalledWith('ana', 'goal:updated', [
      ID,
    ]);
  });

  // without it, concurrent edits could store a status from stale amounts
  it('refuses to save over a version that changed', () => {
    expect(GoalSchema.get('optimisticConcurrency')).toBe(true);
  });

  it('soft deletes and tells the owner', async () => {
    owned(stored());

    const goal = await service.softDelete(ID, 'ana');

    expect(goal.deletedAt).toBeInstanceOf(Date);
    expect(realtime.emitChange).toHaveBeenCalledWith('ana', 'goal:deleted', [
      ID,
    ]);
  });

  it.each([
    ['read', () => service.findOneForUser(ID, 'beto')],
    ['edit', () => service.update(ID, 'beto', { name: 'Mine' })],
    ['delete', () => service.softDelete(ID, 'beto')],
    ['project', () => service.project(ID, 'beto')],
  ])('does not let another user %s a goal', async (_, action) => {
    owned(null);

    await expect(action()).rejects.toThrow(NotFoundException);

    expect(findOne).toHaveBeenCalledWith({
      _id: ID,
      userId: 'beto',
      deletedAt: { $exists: false },
    });
    expect(save).not.toHaveBeenCalled();
    expect(realtime.emitChange).not.toHaveBeenCalled();
  });

  it('lists only the own live goals, one page at a time', async () => {
    const docs = [stored(), stored()];
    const limit = jest.fn().mockReturnValue(query(docs));
    find.mockReturnValue({ sort: () => ({ limit }) });

    const page = await service.findAllForUser('ana', { limit: 1, cursor: ID });

    expect(find).toHaveBeenCalledWith({
      userId: 'ana',
      deletedAt: { $exists: false },
      _id: { $gt: ID },
    });
    expect(limit).toHaveBeenCalledWith(2);
    expect(page).toEqual({ data: [docs[0]], nextCursor: ID });
  });

  it('answers 409 and emits nothing when the goal changed meanwhile', async () => {
    owned(stored());
    save.mockRejectedValue(new MongooseError.VersionError(stored(), 0, []));

    await expect(
      service.update(ID, 'ana', { currentMinor: 1 }),
    ).rejects.toThrow(ConflictException);
    expect(realtime.emitChange).not.toHaveBeenCalled();
  });

  it.each([
    ['saving monthly', {}, 3, 4],
    ['already reached', { currentMinor: 1000 }, 0, 1],
    ['saving nothing', { monthlyContributionMinor: 0 }, null, 1],
  ])('projects a goal %s', async (_, fields, months, points) => {
    owned(stored(fields));

    const projection = await service.project(ID, 'ana');

    expect(projection).toMatchObject({
      goalId: ID,
      currency: 'GTQ',
      months,
    });
    expect(projection.series).toHaveLength(points);
    expect(save).not.toHaveBeenCalled();
  });
});
