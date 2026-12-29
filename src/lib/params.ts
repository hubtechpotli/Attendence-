import { isValidDate, isValidMonth, istDate, monthOf } from "@/domain/time";

export type Search = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** URL values are untrusted: anything malformed falls back instead of reaching a query. */
export async function readParams(search: Search, now: Date) {
  const q = await search;
  const get = (k: string) => one(q[k])?.slice(0, 200) || undefined;
  return {
    get,
    month: (() => { const m = get("month"); return m && isValidMonth(m) ? m : monthOf(istDate(now)); })(),
    date: (k: string) => { const d = get(k); return d && isValidDate(d) ? d : undefined; },
    uuid: (k: string) => { const v = get(k); return v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v) ? v : undefined; },
    page: Math.min(500, Math.max(1, Math.trunc(Number(get("page"))) || 1)),
  };
}
