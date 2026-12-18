/**
 * Read-only check for installment plans whose interest rate is above 1. Rates
 * are stored as fractions (0.05 is 5%), so these were most likely typed as
 * percentages ("5" for 5%). It reports and never fixes; `find` is the only
 * operation it uses.
 */
import type { mongo } from 'mongoose';

/** Returns the number of plans listed, soft-deleted ones included. */
export async function reportHighRates(
  db: mongo.Db,
  log: (line: string) => void,
): Promise<number> {
  let high = 0;
  log('\nrates: installment interest rates above 1 (read-only check)');

  const filter = { type: 'installment', interestRate: { $gt: 1 } };
  for await (const doc of db.collection('expenses').find(filter)) {
    high += 1;
    const rate = Number(doc.interestRate);
    log(
      `  RATE ${String(doc._id)}${doc.deletedAt ? ' (deleted)' : ''}: ` +
        `${rate} is read as ${Math.round(rate * 10000) / 100}% ` +
        `(interest type ${String(doc.interestType ?? 'none')}); ` +
        `if ${rate}% was meant, it should be ${Number((rate / 100).toFixed(8))}`,
    );
  }
  if (high === 0) log('  no rate above 1');
  return high;
}
