/**
 * One-off migration: decimal money fields to integer minor units
 * (PR-1.2 of docs/PLAN.md). Instructions: docs/deployment/money-migration.md.
 *
 *   MONGODB_URI=... npm run migrate:money --workspace=@finance-tracker/api -- --dry-run
 *   MONGODB_URI=... npm run migrate:money --workspace=@finance-tracker/api -- --apply
 *
 * Documents without a currency get USD unless --missing-currency=XXX says otherwise.
 *
 * Idempotent: it only touches documents that still have a decimal field, and
 * renames that field in the same atomic update. It reads MONGODB_URI from the
 * environment only (never from a .env file) and writes nothing without --apply.
 */
import {
  currencyExponent,
  MAX_AMOUNT_MINOR,
  toMinor,
} from '@finance-tracker/finance-utils';
import { createConnection, mongo } from 'mongoose';
import { reportDateDrift } from './find-date-drift';
import { reportHighRates } from './find-high-rates';

/** What the app assumed for documents without a currency before this change. */
const LEGACY_CURRENCY = 'USD';
const MISSING = '(missing)';
const MAX_LINES = 50;
const REQUIRED_FIELDS = new Set([
  'amount',
  'totalAmount',
  'principal',
  'totalDue',
]);

type Doc = Record<string, unknown>;

export interface Change {
  set: Doc;
  unset: string[];
  /** Human-readable `field old -> new` entries. */
  summary: string[];
  warnings: string[];
  /** Any error means the document is left untouched. */
  errors: string[];
}

function newChange(): Change {
  return { set: {}, unset: [], summary: [], warnings: [], errors: [] };
}

/**
 * Moves `source[field]` to `target[fieldMinor]`. Returns whether the legacy
 * field was present.
 */
function convertField(
  source: Doc,
  target: Doc,
  field: string,
  currency: string,
  change: Change,
  label = field,
): boolean {
  if (!(field in source)) return false;
  const value = source[field];
  const minorField = `${field}Minor`;
  delete target[field];

  if (value === null || value === undefined) {
    if (REQUIRED_FIELDS.has(field)) {
      change.errors.push(`${label}: is empty`);
      return true;
    }
    change.summary.push(`${label} (empty) removed`);
    return true;
  }
  if (minorField in source) {
    change.errors.push(`${label}: has both ${field} and ${minorField}`);
    return true;
  }
  let minor: number;
  try {
    if (typeof value !== 'number') throw new RangeError('not a number');
    minor = toMinor(value, currency);
  } catch {
    change.errors.push(`${label}: cannot convert ${JSON.stringify(value)}`);
    return true;
  }
  const scale = 10 ** currencyExponent(currency);
  if (Math.abs(minor / scale - value) > 1e-9) {
    change.warnings.push(
      `${label}: ${value} has more decimals than ${currency}, rounded to ${minor}`,
    );
  }
  if (Math.abs(minor) > MAX_AMOUNT_MINOR) {
    change.warnings.push(
      `${label}: ${minor} is above the maximum the API accepts`,
    );
  }
  target[minorField] = minor;
  change.summary.push(`${label} ${value} -> ${minor}`);
  return true;
}

const hasCurrency = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '';

function resolveCurrency(
  value: unknown,
  field: string,
  change: Change,
  fallback: string,
): string {
  if (!hasCurrency(value)) {
    change.set[field] = fallback;
    change.summary.push(`${field} ${MISSING} -> ${fallback}`);
    return fallback;
  }
  const code = value.trim().toUpperCase();
  if (code !== value) {
    change.set[field] = code;
    change.warnings.push(`${field}: "${value}" normalized to "${code}"`);
  }
  if (!/^[A-Z]{3}$/.test(code)) {
    change.warnings.push(
      `${field}: "${code}" is not an ISO code, using 2 decimals`,
    );
  }
  return code;
}

/** Returns `null` when the expense has nothing left to migrate. */
export function planExpense(
  doc: Doc,
  missingCurrency = LEGACY_CURRENCY,
): Change | null {
  const change = newChange();
  const schedule = Array.isArray(doc.paymentSchedule)
    ? (doc.paymentSchedule as Doc[])
    : [];
  const topFields = ['amount', 'totalAmount', 'installmentAmount'];
  const rowFields = ['principal', 'interest', 'totalDue', 'paidAmount'];
  const legacyRows = schedule.some((row) => rowFields.some((f) => f in row));
  if (!legacyRows && !topFields.some((f) => f in doc)) return null;

  const currency = resolveCurrency(
    doc.currency,
    'currency',
    change,
    missingCurrency,
  );
  for (const field of topFields) {
    if (convertField(doc, change.set, field, currency, change)) {
      change.unset.push(field);
    }
  }

  if (legacyRows) {
    change.set.paymentSchedule = schedule.map((row) => {
      const next: Doc = { ...row };
      for (const field of rowFields) {
        convertField(
          row,
          next,
          field,
          currency,
          change,
          `#${String(row.installmentNumber)} ${field}`,
        );
      }
      return next;
    });

    const total = change.set.totalAmountMinor ?? doc.totalAmountMinor;
    const principal = (change.set.paymentSchedule as Doc[]).reduce(
      (sum, row) => sum + Number(row.principalMinor),
      0,
    );
    if (typeof total === 'number' && principal !== total) {
      change.warnings.push(
        `schedule principal adds up to ${principal}, plan total is ${total}`,
      );
    }
  }

  if (
    doc.numInstallments !== undefined &&
    !Number.isInteger(doc.numInstallments)
  ) {
    change.warnings.push(
      `numInstallments ${JSON.stringify(doc.numInstallments)} is not a whole number`,
    );
  }
  return change;
}

/** For categories and per-user budget overrides. */
export function planBudget(
  doc: Doc,
  missingCurrency = LEGACY_CURRENCY,
): Change | null {
  if (!('budgetLimit' in doc)) return null;
  const change = newChange();
  const hasLimit = doc.budgetLimit !== null && doc.budgetLimit !== undefined;
  const currency = hasLimit
    ? resolveCurrency(
        doc.budgetCurrency,
        'budgetCurrency',
        change,
        missingCurrency,
      )
    : missingCurrency;
  convertField(doc, change.set, 'budgetLimit', currency, change);
  change.unset.push('budgetLimit');
  return change;
}

const COLLECTIONS: Array<{
  name: string;
  filter: Doc;
  plan: (doc: Doc, missingCurrency?: string) => Change | null;
  /** The currency of the document's amounts, `null` if it has no amount. */
  currencyOf: (doc: Doc) => unknown;
}> = [
  {
    name: 'expenses',
    filter: {
      $or: [
        'amount',
        'totalAmount',
        'installmentAmount',
        'paymentSchedule.principal',
        'paymentSchedule.interest',
        'paymentSchedule.totalDue',
        'paymentSchedule.paidAmount',
      ].map((field) => ({ [field]: { $exists: true } })),
    },
    plan: planExpense,
    currencyOf: (doc) => doc.currency,
  },
  {
    name: 'categories',
    filter: { budgetLimit: { $exists: true } },
    plan: planBudget,
    currencyOf: (doc) => (doc.budgetLimit == null ? null : doc.budgetCurrency),
  },
  {
    name: 'category_budget_overrides',
    filter: { budgetLimit: { $exists: true } },
    plan: planBudget,
    currencyOf: (doc) => (doc.budgetLimit == null ? null : doc.budgetCurrency),
  },
];

/** Soft-deleted documents are migrated too. Returns the number skipped. */
export async function runMigration(
  db: mongo.Db,
  options: {
    dryRun: boolean;
    missingCurrency?: string;
    log: (line: string) => void;
  },
): Promise<{ migrated: number; skipped: number; warnings: number }> {
  const { dryRun, log, missingCurrency = LEGACY_CURRENCY } = options;
  const totals = { migrated: 0, skipped: 0, warnings: 0 };

  for (const { name, filter, plan, currencyOf } of COLLECTIONS) {
    const collection = db.collection(name);
    const pending = await collection.countDocuments(filter);
    log(
      `\n${name}: ${pending} of ${await collection.countDocuments()} document(s) to migrate`,
    );

    let shown = 0;
    // Every pending document counts, also those beyond the printed lines
    const currencies = new Map<string, number>();
    for await (const doc of collection.find(filter)) {
      const change = plan(doc, missingCurrency);
      if (!change) continue;
      const stored = currencyOf(doc);
      if (stored !== null) {
        const key = hasCurrency(stored) ? stored : MISSING;
        currencies.set(key, (currencies.get(key) ?? 0) + 1);
      }
      const id = String(doc._id);
      for (const warning of change.warnings) log(`  WARNING ${id} ${warning}`);
      totals.warnings += change.warnings.length;

      if (change.errors.length > 0) {
        for (const error of change.errors) log(`  SKIPPED ${id} ${error}`);
        totals.skipped += 1;
        continue;
      }
      if (shown++ < MAX_LINES) log(`  ${id} ${change.summary.join(', ')}`);

      if (!dryRun) {
        const update: Doc = {};
        if (Object.keys(change.set).length > 0) update.$set = change.set;
        if (change.unset.length > 0) {
          update.$unset = Object.fromEntries(change.unset.map((f) => [f, '']));
        }
        // Do not overwrite a document that changed since it was read
        const result = await collection.updateOne(
          {
            _id: doc._id,
            ...(doc.updatedAt ? { updatedAt: doc.updatedAt as Date } : {}),
          },
          update,
        );
        if (result.matchedCount === 0) {
          log(`  SKIPPED ${id} changed while migrating: run again`);
          totals.skipped += 1;
          continue;
        }
      }
      totals.migrated += 1;
    }
    if (shown > MAX_LINES) log(`  ... and ${shown - MAX_LINES} more`);
    if (currencies.size > 0) {
      const counts = [...currencies].map(([code, n]) => `${code}: ${n}`);
      log(`  currencies of ${name}: ${counts.sort().join(', ')}`);
    }
  }
  return totals;
}

export function parseMode(args: string[]): {
  dryRun: boolean;
  missingCurrency: string;
} {
  const usage =
    'Pass exactly one of --dry-run or --apply, and optionally --missing-currency=XXX';
  let missingCurrency: string | undefined;
  const modes: string[] = [];
  for (const arg of args) {
    const match = /^--missing-currency=([A-Z]{3})$/.exec(arg);
    if (match && !missingCurrency) missingCurrency = match[1];
    else if (arg === '--dry-run' || arg === '--apply') modes.push(arg);
    else throw new Error(usage);
  }
  if (modes.length !== 1) throw new Error(usage);
  return {
    dryRun: modes[0] === '--dry-run',
    missingCurrency: missingCurrency ?? LEGACY_CURRENCY,
  };
}

async function main(): Promise<void> {
  const { dryRun, missingCurrency } = parseMode(process.argv.slice(2));
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is required');

  const connection = await createConnection(uri, {
    serverSelectionTimeoutMS: 10000,
  }).asPromise();
  try {
    const db = connection.db!;
    console.log(
      `${dryRun ? 'DRY RUN (nothing is written)' : 'APPLYING'} on ${connection.host}/${db.databaseName}`,
    );
    console.log(`Documents without a currency are read as ${missingCurrency}`);
    const { migrated, skipped, warnings } = await runMigration(db, {
      dryRun,
      missingCurrency,
      log: (line) => console.log(line),
    });
    console.log(
      `\n${dryRun ? 'Would migrate' : 'Migrated'}: ${migrated}. Skipped: ${skipped}. Warnings: ${warnings}.`,
    );
    const dates = await reportDateDrift(db, (line) => console.log(line));
    console.log(
      `Date warnings: ${dates.drifted} (${dates.monthEnd} probably just month end).`,
    );
    const rates = await reportHighRates(db, (line) => console.log(line));
    console.log(`Rate warnings: ${rates}.`);
    if (skipped > 0) process.exitCode = 1;
  } finally {
    await connection.close();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    // The message only: a stack or object could carry the connection string
    console.error(
      'migrate-money-to-minor failed:',
      error instanceof Error ? error.message : error,
    );
    process.exitCode = 1;
  });
}
