import "server-only";
import { readFileSync, statSync } from "node:fs";
import { isLocal } from "@/env";

/**
 * The only source of "now". On a local machine a clock file can shift time so that
 * cutoffs can be tested; a deployed app ignores it completely.
 */
export function now(): Date {
  const file = process.env.DAYROLL_CLOCK_FILE;
  if (isLocal() && file) {
    try {
      const target = Date.parse(readFileSync(file, "utf8").trim());
      if (!Number.isNaN(target)) return new Date(target + (Date.now() - statSync(file).mtimeMs));
    } catch {
      // no file means real time
    }
  }
  return new Date();
}
