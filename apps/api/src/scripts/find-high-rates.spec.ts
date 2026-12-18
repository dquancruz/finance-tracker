import type { mongo } from 'mongoose';
import { reportHighRates } from './find-high-rates';

/** The fake collection has only find: any other operation would fail. */
const fakeDb = (docs: object[]) => {
  const find = jest.fn().mockReturnValue(docs);
  const collection = jest.fn().mockReturnValue({ find });
  return { db: { collection } as unknown as mongo.Db, collection, find };
};

describe('reportHighRates', () => {
  it('lists plans with a rate above 1, using only find', async () => {
    const { db, collection, find } = fakeDb([
      { _id: 'a', interestRate: 5, interestType: 'simple' },
      { _id: 'b', interestRate: 1.5, deletedAt: new Date() },
    ]);
    const lines: string[] = [];

    await expect(reportHighRates(db, (l) => lines.push(l))).resolves.toBe(2);

    expect(collection).toHaveBeenCalledWith('expenses');
    expect(find).toHaveBeenCalledWith({
      type: 'installment',
      interestRate: { $gt: 1 },
    });
    expect(lines.slice(1)).toEqual([
      '  RATE a: 5 is read as 500% (interest type simple); if 5% was meant, it should be 0.05',
      '  RATE b (deleted): 1.5 is read as 150% (interest type none); if 1.5% was meant, it should be 0.015',
    ]);
  });

  it('says so when there is none', async () => {
    const lines: string[] = [];

    await expect(
      reportHighRates(fakeDb([]).db, (l) => lines.push(l)),
    ).resolves.toBe(0);

    expect(lines).toContain('  no rate above 1');
  });
});
