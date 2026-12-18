/**
 * One-off migration: gives `kind: 'expense'` to the categories written before
 * categories had one (PR-2.2 of docs/PLAN.md).
 *
 *   MONGODB_URI=... npm run migrate:category-kind --workspace=@finance-tracker/api -- --dry-run
 *   MONGODB_URI=... npm run migrate:category-kind --workspace=@finance-tracker/api -- --apply
 *
 * Idempotent: it only touches categories without the field. It reads
 * MONGODB_URI from the environment only and writes nothing without --apply.
 */
import { createConnection, mongo } from 'mongoose';

const MISSING_KIND = { kind: { $exists: false } };

/** Returns how many categories were (or, in a dry run, would be) changed. */
export async function migrateCategoryKind(
  db: mongo.Db,
  dryRun: boolean,
): Promise<number> {
  const categories = db.collection('categories');
  if (dryRun) return categories.countDocuments(MISSING_KIND);
  const result = await categories.updateMany(MISSING_KIND, {
    $set: { kind: 'expense' },
  });
  return result.modifiedCount;
}

export function parseDryRun(args: string[]): boolean {
  if (args.length !== 1 || !['--dry-run', '--apply'].includes(args[0])) {
    throw new Error('Pass exactly one of --dry-run or --apply');
  }
  return args[0] === '--dry-run';
}

async function main(): Promise<void> {
  const dryRun = parseDryRun(process.argv.slice(2));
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
    const count = await migrateCategoryKind(db, dryRun);
    console.log(
      `${dryRun ? 'Would set' : 'Set'} kind 'expense' on ${count} categories.`,
    );
  } finally {
    await connection.close();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    // The message only: a stack or object could carry the connection string
    console.error(
      'migrate-category-kind failed:',
      error instanceof Error ? error.message : error,
    );
    process.exitCode = 1;
  });
}
