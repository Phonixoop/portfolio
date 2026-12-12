/**
 * Seed the work log from a hand-written list of shifts.
 *
 *   node scripts/seed-work-entries.mjs            # write
 *   node scripts/seed-work-entries.mjs --dry-run  # print, touch nothing
 *
 * Entries are upserted on `date`, so re-running is safe and will overwrite the
 * hours for a day rather than duplicate it.
 *
 * Each entry names the Persian weekday it should fall on. The script refuses to
 * write if a date's real weekday disagrees, which catches a mistyped year or
 * month before it lands in the database.
 */
import { readFileSync } from "node:fs";

/** Minimal .env reader - Prisma loads its own copy, but this script is bare node. */
function loadEnv() {
  if (typeof process.loadEnvFile === "function") {
    try {
      process.loadEnvFile(".env");
      return;
    } catch {
      // No .env on disk; fall through to process.env only.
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
    // No .env; rely on the shell environment.
  }
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "08:30" -> 510. Times are stored as minutes from local midnight. */
function minutes(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

/**
 * Four consecutive weeks, oldest first. 2026-12-12 is a Saturday, so the most
 * recent completed Sat-Tue week is 2026-12-05 .. 2026-12-08.
 *
 * `note` becomes the entry's brief. Only the two days that carried an
 * annotation get one; the rest stay empty.
 */
const WEEKS = [
  // Week 1 - Sunday to Tuesday (no Saturday shift).
  { date: "2026-11-15", weekday: "Sun", in: "08:30", out: "17:30" },
  { date: "2026-11-16", weekday: "Mon", in: "08:30", out: "17:30" },
  { date: "2026-11-17", weekday: "Tue", in: "09:10", out: "16:40" },

  // Week 2 - Saturday to Monday (no Tuesday shift).
  { date: "2026-11-21", weekday: "Sat", in: "08:50", out: "16:30" },
  { date: "2026-11-22", weekday: "Sun", in: "08:35", out: "16:30" },
  { date: "2026-11-23", weekday: "Mon", in: "08:30", out: "17:00" },

  // Week 3
  { date: "2026-11-28", weekday: "Sat", in: "08:35", out: "16:45" },
  {
    date: "2026-11-29",
    weekday: "Sun",
    in: "09:15",
    out: "14:30",
    note: "برق قطع",
  },
  {
    date: "2026-11-30",
    weekday: "Mon",
    in: "09:30",
    out: "16:30",
    note: "دانشگاه",
  },
  { date: "2026-12-01", weekday: "Tue", in: "08:45", out: "16:30" },

  // Week 4 - most recent completed week.
  { date: "2026-12-05", weekday: "Sat", in: "08:30", out: "16:30" },
  { date: "2026-12-06", weekday: "Sun", in: "08:45", out: "16:45" },
  { date: "2026-12-07", weekday: "Mon", in: "08:30", out: "17:00" },
  { date: "2026-12-08", weekday: "Tue", in: "08:15", out: "17:15" },
];

function weekdayOf(key) {
  return WEEKDAYS[new Date(`${key}T00:00:00.000Z`).getUTCDay()];
}

/** Stored dates are UTC midnight, so the day key reads back whole. */
function dateFromKey(key) {
  return new Date(`${key}T00:00:00.000Z`);
}

function assertWeekdays() {
  const bad = WEEKS.filter((e) => weekdayOf(e.date) !== e.weekday);
  if (bad.length > 0) {
    for (const e of bad) {
      console.error(
        `  date ${e.date} is a ${weekdayOf(e.date)}, expected ${e.weekday}`,
      );
    }
    throw new Error("Weekday mismatch - refusing to write");
  }
}

function durationLabel(startMin, endMin) {
  const total =
    endMin > startMin ? endMin - startMin : endMin + 1440 - startMin;
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

async function main() {
  loadEnv();
  const dryRun = process.argv.includes("--dry-run");

  assertWeekdays();
  console.log(`\nWork log seed - ${WEEKS.length} entries\n`);

  for (const entry of WEEKS) {
    const startMin = minutes(entry.in);
    const endMin = minutes(entry.out);
    const label = durationLabel(startMin, endMin);
    const note = entry.note ? `  [${entry.note}]` : "";
    console.log(
      `  ${entry.date} ${entry.weekday}  ${entry.in}-${entry.out}  (${label})${note}`,
    );
  }

  if (dryRun) {
    console.log("\nDry run - nothing written.\n");
    return;
  }

  const { PrismaClient } = await import("@prisma/client");
  const db = new PrismaClient({ log: ["error"] });

  try {
    for (const entry of WEEKS) {
      const date = dateFromKey(entry.date);
      const startMin = minutes(entry.in);
      const endMin = minutes(entry.out);
      const brief = entry.note ?? "";

      await db.workEntry.upsert({
        where: { date },
        create: { date, startMin, endMin, brief },
        update: { startMin, endMin, brief },
      });
    }

    const total = await db.workEntry.count();
    console.log(`\nWrote ${WEEKS.length} entries. Table now holds ${total}.\n`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error(`\n${error.message}\n`);
  process.exit(1);
});
