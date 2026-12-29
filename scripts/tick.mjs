// Run by the Render cron job every 10 minutes. The app decides which jobs are due.
// Render passes the private address as host:port, without http://
const raw = process.env.APP_URL, secret = process.env.CRON_SECRET;
const url = raw && (/^https?:/.test(raw) ? raw : `http://${raw}`);
if (!url || !secret) { console.error("APP_URL and CRON_SECRET are required."); process.exit(1); }
for (let attempt = 1; ; attempt++) {
  try {
    const res = await fetch(new URL("/api/cron/tick", url), { method: "POST", headers: { authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(240_000) });
    const body = await res.text();
    console.log(res.status, body);
    if (res.ok) process.exit(0);
    if (res.status === 401) process.exit(1);
    throw new Error(`status ${res.status}`);
  } catch (e) {
    console.error(`Attempt ${attempt} failed: ${e.message}`);
    if (attempt === 3) process.exit(1);
    await new Promise((r) => setTimeout(r, 15_000));
  }
}
