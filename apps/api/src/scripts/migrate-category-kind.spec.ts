import type { mongo } from 'mongoose';
import { migrateCategoryKind, parseDryRun } from './migrate-category-kind';

describe('migrate-category-kind', () => {
  const countDocuments = jest.fn().mockResolvedValue(3);
  const updateMany = jest.fn().mockResolvedValue({ modifiedCount: 3 });
  const db = {
    collection: () => ({ countDocuments, updateMany }),
  } as unknown as mongo.Db;
  const missing = { kind: { $exists: false } };

  beforeEach(() => jest.clearAllMocks());

  it('writes nothing in a dry run', async () => {
    await expect(migrateCategoryKind(db, true)).resolves.toBe(3);
    expect(countDocuments).toHaveBeenCalledWith(missing);
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('only touches categories without a kind', async () => {
    await expect(migrateCategoryKind(db, false)).resolves.toBe(3);
    expect(updateMany).toHaveBeenCalledWith(missing, {
      $set: { kind: 'expense' },
    });
  });

  it('needs to be told which mode to run in', () => {
    expect(parseDryRun(['--dry-run'])).toBe(true);
    expect(parseDryRun(['--apply'])).toBe(false);
    expect(() => parseDryRun([])).toThrow();
    expect(() => parseDryRun(['--dry-run', '--apply'])).toThrow();
  });
});
