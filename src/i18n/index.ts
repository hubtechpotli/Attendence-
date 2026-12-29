import { en, type Key } from "./en";
import { hi } from "./hi";

export type Locale = "en" | "hi";
export type T = (key: Key, vars?: Record<string, string | number>) => string;
export type { Key };

export function createT(locale: string): T {
  const dict: Record<Key, string> = locale === "hi" ? hi : en;
  return (key, vars) => (vars ? dict[key].replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? "")) : dict[key]);
}
