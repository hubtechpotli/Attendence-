import { z } from "zod";

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    DATABASE_URL: z.string().min(1),
    BETTER_AUTH_SECRET: z.string().min(32, "must be at least 32 characters"),
    BETTER_AUTH_URL: z.url(),
    /** "resend" sends real email. "log" prints it to the server log, for local work and first setup. */
    EMAIL_TRANSPORT: z.enum(["resend", "log"]).default("resend"),
    RESEND_API_KEY: z.string().optional(),
    EMAIL_FROM: z.string().default("DayRoll <onboarding@resend.dev>"),
    CRON_SECRET: z.string().min(16),
    VAPID_PUBLIC_KEY: z.string().optional(),
    VAPID_PRIVATE_KEY: z.string().optional(),
  })
  .refine((e) => e.EMAIL_TRANSPORT === "log" || !!e.RESEND_API_KEY, {
    path: ["RESEND_API_KEY"],
    message: "is required unless EMAIL_TRANSPORT=log",
  });

export type Env = z.infer<typeof schema>;
let cached: Env | null = null;

export function env(): Env {
  if (cached) return cached;
  // Render sets RENDER_EXTERNAL_URL, so the URL is right before a custom domain is added.
  const raw = { ...process.env, BETTER_AUTH_URL: process.env.BETTER_AUTH_URL || process.env.RENDER_EXTERNAL_URL };
  const r = schema.safeParse(raw);
  if (!r.success) {
    const lines = r.error.issues.map((i) => `  - ${i.path.join(".")} ${i.message}`).join("\n");
    throw new Error(`DayRoll cannot start. Fix these environment variables:\n${lines}`);
  }
  return (cached = r.data);
}

/** True only on a developer machine. A deployed app has a public address, so test helpers can never run there. */
export function isLocal() {
  const url = env().BETTER_AUTH_URL;
  return !process.env.RENDER && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(url);
}
