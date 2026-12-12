/**
 * Copy work log entries from the local SQLite file into the Postgres database
 * DATABASE_URL now points at.
 *
 *   node scripts/copy-local-entries.mjs --dry-run   # show what would move
 *   node scripts/copy-local-entries.mjs             # actually copy
 *
 * Safe to re-run: entries are upserted by date, so a second run overwrites the
 * same days rather than duplicating them. Entries whose date already exists in
 * Postgres are reported, not silently clobbered - pass --overwrite to replace.
 */
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const args = new Set(process.argv.slice(2));
const DRY_RUN = args.has("--dry-run");
const OVERWRITE = args.has("--overwrite");
const SQLITE_PATH = "prisma/db.sqlite";

function loadEnv() {
  if (typeof process.loadEnvFile === "function") {
    try {
      process.loadEnvFile(".env");
      return;
    } catch {
      // No .env on disk.
    }
  }
  try {
    for (const line of readFileSync(".env", "utf8").split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!match) continue;
      const [, key, raw] = match;
      if (process.env[key] !== undefined) continue;
      process.env[key] = raw.replace(/^["']|["']$/g, "");
    }
  } catch {
    // Rely on the shell environment.
  }
}

/**
 * SQLite has no date type: Prisma stores a DateTime as Unix epoch *seconds*
 * (an integer), not as ISO text. Older/other writes can be milliseconds, ISO
 * strings, or BigInt, so coerce all of them and always land on UTC midnight.
 */
function toUtcMidnight(value) {
  let date;
  if (typeof value === "bigint") {
    date = new Date(Number(value) * 1000);
  } else if (typeof value === "number") {
    // 10 digits = seconds, 13 = milliseconds.
    date = new Date(value < 1e11 ? value * 1000 : value);
  } else if (value instanceof Date) {
    date = value;
  } else {
    const text = String(value);
    // A bare integer arrives as a string in some SQLite builds.
    if (/^\d+$/.test(text)) {
      const n = Number(text);
      date = new Date(n < 1e11 ? n * 1000 : n);
    } else {
      date = new Date(text);
    }
  }
  if (Number.isNaN(date.getTime())) return null;
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

function dayKey(date) {
  return date.toISOString().slice(0, 10);
}

/** Reads the WorkEntry rows out of the SQLite file with no extra dependency. */
async function readSqliteRows() {
  let DatabaseSync;
  try {
    ({ DatabaseSync } = await import("node:sqlite"));
  } catch {
    throw new Error(
      "node:sqlite is unavailable in this Node build (needs Node 22.5+). " +
        "Run with a newer Node, or copy the rows by hand.",
    );
  }

  const db = new DatabaseSync(SQLITE_PATH, { readOnly: true });
  try {
    return db
      .prepare(
        `SELECT id, date, startMin, endMin, brief FROM "WorkEntry" ORDER BY date DESC`,
      )
      .all();
  } finally {
    db.close();
  }
}

async function main() {
  loadEnv();

  const url = process.env.DATABASE_URL ?? "";
  if (url.startsWith("file:")) {
    console.error(
      "DATABASE_URL still points at SQLite, so there is nowhere to copy to.\n" +
        'Put the Supabase URL in .env and set provider = "postgresql" first.',
    );
    process.exit(1);
  }

  let rows;
  try {
    rows = await readSqliteRows();
  } catch (error) {
    console.error(`Could not read ${SQLITE_PATH}: ${error.message}`);
    process.exit(1);
  }

  if (rows.length === 0) {
    console.log(
      "The local SQLite file has no WorkEntry rows. Nothing to copy.",
    );
    return;
  }

  console.log(`Found ${rows.length} local row(s):`);
  for (const row of rows) {
    const date = toUtcMidnight(row.date);
    const exit = row.endMin == null ? "(open)" : row.endMin;
    console.log(
      `  ${date ? dayKey(date) : `(bad date: ${row.date})`}  ${row.startMin} -> ${exit}`,
    );
  }

  const db = new PrismaClient();
  let copied = 0;
  let skipped = 0;
  let replaced = 0;
  let invalid = 0;

  try {
    for (const row of rows) {
      const date = toUtcMidnight(row.date);
      if (!date) {
        console.warn(`  skipping a row with an unparseable date: ${row.date}`);
        invalid += 1;
        continue;
      }
      const key = dayKey(date);

      const existing = await db.workEntry.findUnique({ where: { date } });
      if (existing && !OVERWRITE) {
        console.log(`  ${key} already exists in Postgres - left alone`);
        skipped += 1;
        continue;
      }

      if (DRY_RUN) {
        console.log(`  would ${existing ? "overwrite" : "insert"} ${key}`);
        continue;
      }

      await db.workEntry.upsert({
        where: { date },
        create: {
          date,
          startMin: Number(row.startMin),
          // A local row with no exit copies as an open day rather than NaN.
          endMin: row.endMin == null ? null : Number(row.endMin),
          brief: String(row.brief ?? ""),
        },
        update: {
          startMin: Number(row.startMin),
          endMin: row.endMin == null ? null : Number(row.endMin),
          brief: String(row.brief ?? ""),
        },
      });
      if (existing) replaced += 1;
      else copied += 1;
    }
  } finally {
    await db.$disconnect();
  }

  if (DRY_RUN) {
    console.log(
      "\nDry run - nothing was written. Re-run without --dry-run to copy.",
    );
    return;
  }
  console.log(
    `\nDone. inserted ${copied}, replaced ${replaced}, left alone ${skipped}` +
      `${invalid ? `, skipped ${invalid} invalid` : ""}.`,
  );
  if (skipped > 0 && !OVERWRITE) {
    console.log("Re-run with --overwrite to replace the existing days.");
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
