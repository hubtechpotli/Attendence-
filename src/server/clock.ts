import "server-only";
import { readFileSync, statSync } from "node:fs";

/**
 * The only source of "now". Outside production a clock file can shift time so that
 * cutoffs can be tested; production ignores it completely.
 */
export function now(): Date {
  const file = process.env.HAZRI_CLOCK_FILE;
  if (process.env.NODE_ENV !== "production" && file) {
    try {
      const target = Date.parse(readFileSync(file, "utf8").trim());
      if (!Number.isNaN(target)) return new Date(target + (Date.now() - statSync(file).mtimeMs));
    } catch {
      // no file means real time
    }
  }
  return new Date();
}
