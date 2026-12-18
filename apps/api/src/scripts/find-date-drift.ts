/**
 * Read-only check for recurring expenses and installment plans whose day of
 * month changes from one date to the next (the 1st turning into the 31st), as
 * left behind by date arithmetic done on a server behind UTC. It reports and
 * never fixes; `find` is the only operation it uses.
 */
import type { mongo } from 'mongoose';

type Doc = Record<string, unknown>;

const MAX_DATES = 6;

export interface DayDrift {
  anchor: string;
  /** `label date` of every date on another day than the anchor. */
  changed: string[];
  /** Every change fits a day (29 to 31) that shorter months do not have. */
  monthEnd: boolean;
}

const isDate = (value: unknown): value is Date =>
  value instanceof Date && !Number.isNaN(value.getTime());

const daysInMonth = (date: Date): number =>
  new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
  ).getUTCDate();

const text = (date: Date): string => date.toISOString().slice(0, 10);

/** Returns `null` when the day of month stays put or is not meant to. */
export function findDayDrift(doc: Doc): DayDrift | null {
  let dates: Array<[string, unknown]>;
  if (doc.type === 'recurring') {
    // daily and weekly charges change day by design
    if (doc.frequency !== 'monthly' && doc.frequency !== 'yearly') return null;
    dates = [
      ['start', doc.startDate],
      ['last paid', doc.lastPaidDate],
      ['next', doc.nextDueDate],
    ];
  } else if (doc.type === 'installment') {
    const rows = Array.isArray(doc.paymentSchedule)
      ? (doc.paymentSchedule as Doc[])
      : [];
    dates = [
      ['start', doc.startDate],
      ...rows.map((row): [string, unknown] => [
        `#${String(row.installmentNumber)}`,
        row.dueDate,
      ]),
    ];
  } else {
    return null;
  }

  const known = dates.filter((entry): entry is [string, Date] =>
    isDate(entry[1]),
  );
  if (known.length < 2) return null;
  const [anchorLabel, anchor] = known[0];
  const day = anchor.getUTCDate();
  const changed = known.slice(1).filter(([, d]) => d.getUTCDate() !== day);
  if (changed.length === 0) return null;

  const monthEnd =
    day >= 29 &&
    changed.every(([, date]) =>
      // a recurring charge stays on the shorter day once it has been clamped
      doc.type === 'recurring'
        ? date.getUTCDate() >= 28
        : date.getUTCDate() === Math.min(day, daysInMonth(date)),
    );

  return {
    anchor: `${anchorLabel} ${text(anchor)}`,
    changed: changed.map(([label, date]) => `${label} ${text(date)}`),
    monthEnd,
  };
}

/** Prints every affected document, soft-deleted ones included. */
export async function reportDateDrift(
  db: mongo.Db,
  log: (line: string) => void,
): Promise<{ drifted: number; monthEnd: number }> {
  const totals = { drifted: 0, monthEnd: 0 };
  log('\ndates: recurring and installment days of month (read-only check)');

  const filter = { type: { $in: ['recurring', 'installment'] } };
  for await (const doc of db.collection('expenses').find(filter)) {
    const drift = findDayDrift(doc);
    if (!drift) continue;
    totals.drifted += 1;
    if (drift.monthEnd) totals.monthEnd += 1;

    const more = drift.changed.length - MAX_DATES;
    log(
      `  DATE ${String(doc._id)} ${String(doc.type)}${doc.deletedAt ? ' (deleted)' : ''}: ` +
        `${drift.anchor}, but ${drift.changed.slice(0, MAX_DATES).join(', ')}` +
        `${more > 0 ? ` and ${more} more` : ''}` +
        `${drift.monthEnd ? ' [probably just month end]' : ''}`,
    );
  }
  if (totals.drifted === 0) log('  no day of month changes');
  return totals;
}
