/**
 * Database preflight for the work log.
 *
 *   node scripts/check-db.mjs
 *
 * Answers the questions that actually stall a Supabase switch, in order:
 *   1. Is DATABASE_URL pointed at Postgres, and does it match the provider in
 *      prisma/schema.prisma? (Prisma fails opaquely on a mismatch.)
 *   2. Is the host the pooler, and the port the one that accepts DDL? The
 *      direct host is IPv6-only and 6543 rejects `prisma db push`.
 *   3. Can we actually connect and round-trip a WorkEntry row?
 *
 * Read-only except for one row it writes and deletes.
 */
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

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

const PASS = "  ok   ";
const WARN = " warn  ";
const FAIL = " fail  ";

function line(status, message) {
  console.log(`${status} ${message}`);
}

function schemaProvider() {
  const schema = readFileSync("prisma/schema.prisma", "utf8");
  const match = schema.match(/datasource\s+db\s*\{[^}]*?provider\s*=\s*"(\w+)"/s);
  return match?.[1] ?? "unknown";
}

function redact(url) {
  try {
    const parsed = new URL(url);
    if (parsed.password) parsed.password = "***";
    if (parsed.username) parsed.username = parsed.username.replace(/[^.]/g, "*");
    return parsed.toString();
  } catch {
    return "(unparseable)";
  }
}

async function main() {
  loadEnv();

  // While `DATABASE_URL` still points at the local file, a Supabase URL can be
  // parked in `SUPABASE_DATABASE_URL` and checked before switching over:
  //   DATABASE_URL=<supabase url> node scripts/check-db.mjs
  const requested = process.argv.includes("--supabase")
    ? process.env.SUPABASE_DATABASE_URL
    : undefined;
  const url = requested ?? process.env.DATABASE_URL;
  const provider = schemaProvider();
  let failed = false;

  console.log("\nDatabase preflight\n");

  if (!url) {
    line(FAIL, "DATABASE_URL is not set. Add it to .env (see .env.example).");
    process.exit(1);
  }
  if (/PASSWORD@|REGION\.pooler/.test(url)) {
    line(
      FAIL,
      "DATABASE_URL still contains the PASSWORD/REGION placeholders. " +
        "Copy the real connection string from the Supabase dashboard.",
    );
    process.exit(1);
  }

  line(PASS, `DATABASE_URL ${redact(url)}`);
  line(PASS, `prisma/schema.prisma provider = "${provider}"`);

  const isSqlite = url.startsWith("file:");
  const isPostgres = /^postgres(ql)?:\/\//.test(url);

  if (!isSqlite && !isPostgres) {
    line(FAIL, "DATABASE_URL is neither a file: URL nor a postgresql:// URL.");
    process.exit(1);
  }

  const expected = isPostgres ? "postgresql" : "sqlite";
  if (provider !== expected) {
    line(
      FAIL,
      `Provider mismatch: the URL is ${expected} but the schema says "${provider}". ` +
        `Set provider = "${expected}" in prisma/schema.prisma, then run npx prisma db push.`,
    );
    failed = true;
  } else {
    line(PASS, `Provider matches the URL (${expected}).`);
  }

  if (isSqlite) {
    console.log(
      "\nStill on the local SQLite file. Nothing to reach. To move to Supabase:\n" +
        '  1. Put a postgresql:// URL in .env\n' +
        '  2. Set provider = "postgresql" in prisma/schema.prisma\n' +
        "  3. npx prisma db push\n" +
        "  4. node scripts/check-db.mjs\n" +
        "\nRe-run this script after each step; it reports the next one.\n",
    );
    process.exit(failed ? 1 : 0);
  }

  // Host and port checks that cost people the most time.
  const parsed = new URL(url);
  if (parsed.hostname.startsWith("db.") && parsed.hostname.endsWith(".supabase.co")) {
    line(
      WARN,
      `Direct host ${parsed.hostname} is IPv6-only. If the connection times out, ` +
        "switch to the pooler host (…) from the Connect dialog.",
    );
  }
  if (parsed.port === "6543") {
    line(
      WARN,
      "Port 6543 is the transaction pooler and rejects DDL. Use 5432 for `prisma db push`.",
    );
  }
  if (parsed.port === "5432" && parsed.hostname.includes("pooler")) {
    line(PASS, "Pooler host on 5432 (session mode) - accepts DDL.");
  }
  if (!/sslmode=/.test(url)) {
    line(WARN, "No sslmode in the URL; Supabase requires TLS. Prisma normally adds it.");
  }

  const db = new PrismaClient();
  const stamp = `preflight-${Date.now()}`;
  try {
    const started = Date.now();
    await db.$queryRaw`SELECT 1`;
    line(PASS, `Connected in ${Date.now() - started}ms.`);

    const count = await db.workEntry.count();
    line(PASS, `WorkEntry exists with ${count} row(s).`);

    // Round-trip: proves write permission and the column types line up.
    const created = await db.workEntry.create({
      data: {
        date: new Date("1970-01-01T00:00:00.000Z"),
        startMin: 0,
        endMin: 60,
        brief: stamp,
      },
    });
    const readBack = await db.workEntry.findUnique({ where: { id: created.id } });
    await db.workEntry.delete({ where: { id: created.id } });
    line(
      readBack?.brief === stamp ? PASS : FAIL,
      readBack?.brief === stamp
        ? "Write, read and delete round-trip succeeded."
        : "Wrote a row but read back something different.",
    );
    if (readBack?.brief !== stamp) failed = true;
  } catch (error) {
    failed = true;
    const message = String(error?.message ?? error);
    line(FAIL, `Connection or query failed: ${message.split("\n")[0]}`);

    if (/P1001|Can't reach database/i.test(message)) {
      console.log(
        "\n  P1001 means the host is unreachable, not a bad password:\n" +
          "   - Direct db.<ref>.supabase.co is IPv6-only; use the pooler host.\n" +
          "   - A paused free project also refuses connections; resume it.\n" +
          "   - Port 6543 refuses DDL; use 5432.\n",
      );
    } else if (/P1000|Authentication failed/i.test(message)) {
      console.log(
        "\n  Authentication failed - the password is wrong or unencoded.\n" +
          "  Percent-encode @ # / : in the password, or reset it under\n" +
          "  Settings -> Database -> Reset database password.\n",
      );
    } else if (/P2021|does not exist in the current database/i.test(message)) {
      console.log("\n  The table is missing. Run: npx prisma db push\n");
    }
  } finally {
    await db.$disconnect();
  }

  console.log(failed ? "\nPreflight found problems.\n" : "\nAll checks passed.\n");
  process.exit(failed ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
