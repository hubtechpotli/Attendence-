import { AUTH_ALLOWLIST, auth } from "@/server/auth";
import { clientIp } from "@/server/request";

async function handle(req: Request) {
  const path = new URL(req.url).pathname.slice("/api/auth".length);
  if (!AUTH_ALLOWLIST.has(path)) return Response.json({ message: "Not found" }, { status: 404 });
  const headers = new Headers(req.headers);
  headers.set("x-dayroll-ip", clientIp(req.headers));
  return auth().handler(new Request(req, { headers }));
}
export { handle as GET, handle as POST };
