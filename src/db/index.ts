import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

const g = globalThis as unknown as { __dayrollPool?: Pool };

function pool() {
  if (!g.__dayrollPool) {
    const url = process.env.DATABASE_URL ?? "postgres://invalid";
    g.__dayrollPool = new Pool({ connectionString: url, max: 10, ssl: /render\.com/.test(url) ? { rejectUnauthorized: false } : undefined });
    g.__dayrollPool.on("error", (e) => console.error("Idle database client error", e.message));
  }
  return g.__dayrollPool;
}

export const db = drizzle({ client: pool(), schema });
export type Db = typeof db;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type DbLike = Db | Tx;
export { schema };
