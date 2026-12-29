import { execSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

/** Empties the test database, then migrates and seeds it. Refuses any database not named *_test on this machine. */
async function main() {
  const url = new URL(process.env.DATABASE_URL!);
  const name = url.pathname.slice(1);
  if (!/^[a-z0-9_]+_test$/i.test(name) || !["localhost", "127.0.0.1"].includes(url.hostname)) throw new Error(`Refusing to reset "${name}" on ${url.hostname}. Tests only use a local database ending in _test.`);

  const admin = new Client({ connectionString: Object.assign(new URL(url), { pathname: "/postgres" }).href });
  await admin.connect();
  if (!(await admin.query("select 1 from pg_database where datname = $1", [name])).rowCount) await admin.query(`create database "${name}"`);
  await admin.end();

  const db = new Client({ connectionString: url.href });
  await db.connect();
  await db.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public");
  await db.end();

  const tmp = path.dirname(process.env.DAYROLL_CLOCK_FILE!);
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  writeFileSync(process.env.DAYROLL_OUTBOX!, "");
  writeFileSync(process.env.DAYROLL_CLOCK_FILE!, process.env.SEED_NOW!);
  execSync("npm run -s db:migrate && npm run -s db:seed -- --demo", { stdio: "inherit" });
}
main().catch((e) => { console.error(e); process.exit(1); });
