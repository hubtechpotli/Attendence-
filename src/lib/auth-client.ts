"use client";

const FRIENDLY: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "That email and password do not match. Try again, or use an email code.",
  INVALID_OTP: "That code is not right. Check the latest email and try again.",
  INVALID_CODE: "That code is not right. Check it and try again.",
  OTP_EXPIRED: "That code has expired. Ask for a new one.",
  OTP_HAS_EXPIRED: "That code has expired. Ask for a new one.",
  TOO_MANY_ATTEMPTS: "Too many wrong codes. Ask for a new one.",
  TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE: "Too many wrong codes. Ask for a new one.",
  INVALID_TWO_FACTOR_COOKIE: "This sign-in took too long. Start again with your password.",
  INVALID_BACKUP_CODE: "That backup code is not right, or was already used.",
  INVALID_TOKEN: "This link has expired or was already used. Ask for a new one.",
  INVALID_PASSWORD: "Your current password is not right.",
  PASSWORD_TOO_SHORT: "Use at least 8 characters.",
};

/** Talks to the auth API directly; the full client library would only add weight to the sign-in page. */
export async function authCall<T = Record<string, unknown>>(path: string, body: object = {}): Promise<{ ok: true; data: T } | { ok: false; error: string; code?: string }> {
  try {
    const res = await fetch(`/api/auth${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => null);
    if (res.ok) return { ok: true, data: json as T };
    if (res.status === 429 && !json?.message) return { ok: false, error: "Too many tries. Wait a minute, then try again." };
    return { ok: false, code: json?.code, error: FRIENDLY[json?.code] ?? json?.message ?? "Something went wrong. Try again." };
  } catch {
    return { ok: false, error: "You seem to be offline. Check your connection and try again." };
  }
}
