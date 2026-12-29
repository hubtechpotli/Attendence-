import "server-only";

/** Render sits behind Cloudflare, whose header cannot be set by the visitor. */
export function clientIp(h: Headers): string {
  return h.get("cf-connecting-ip")?.trim() || h.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";
}
