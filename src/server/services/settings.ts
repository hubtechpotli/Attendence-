import "server-only";
import { cache } from "react";
import { db, type DbLike } from "@/db";
import { settings as table } from "@/db/schema";
import { DEFAULT_SETTINGS, type Settings, settingsSchema } from "@/domain/settings";

export async function readSettings(tx: DbLike): Promise<Settings> {
  const rows = await tx.select({ key: table.key, value: table.value }).from(table);
  const merged = { ...DEFAULT_SETTINGS, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) };
  const parsed = settingsSchema.safeParse(merged);
  if (parsed.success) return parsed.data;
  console.error("Stored settings are invalid, using defaults", parsed.error.issues);
  return DEFAULT_SETTINGS;
}

/** Once per request. */
export const getSettings = cache(() => readSettings(db));
