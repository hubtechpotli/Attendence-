export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { env } = await import("./env");
    env(); // stop at boot, not on the first request
  }
}

export function onRequestError(err: unknown, request: { path: string; method: string }) {
  const e = err as Error & { digest?: string };
  console.error(JSON.stringify({ level: "error", digest: e.digest, method: request.method, path: request.path, message: e.message, stack: e.stack }));
}
