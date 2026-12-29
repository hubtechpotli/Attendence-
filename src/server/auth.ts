import "server-only";
import { createHash } from "node:crypto";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { admin, emailOTP, twoFactor } from "better-auth/plugins";
import { createAccessControl } from "better-auth/plugins/access";
import { defaultStatements } from "better-auth/plugins/admin/access";
import { eq, sql } from "drizzle-orm";
import { APP } from "@/config/app";
import { db } from "@/db";
import * as t from "@/db/schema";
import { isAdminRole } from "@/domain/roles";
import { env } from "@/env";
import { describeDevice } from "@/lib/ua";
import { sendEmail } from "./email";

const ac = createAccessControl(defaultStatements);
const none = ac.newRole({ user: [], session: [] });
const all = ac.newRole(defaultStatements);
const YEAR = 60 * 60 * 24 * 365;

/** True when `key` may proceed; claims it for `seconds`. One statement, so two taps cannot both win. */
export async function claimCooldown(key: string, seconds: number) {
  const rows = await db
    .insert(t.cooldowns)
    .values({ key, at: new Date() })
    .onConflictDoUpdate({ target: t.cooldowns.key, set: { at: new Date() }, setWhere: sql`${t.cooldowns.at} < now() - make_interval(secs => ${seconds})` })
    .returning({ key: t.cooldowns.key });
  return rows.length > 0;
}

const wait = () => new APIError("TOO_MANY_REQUESTS", { message: "Please wait a minute before asking for another code." });

async function roleByEmail(email: string) {
  const [u] = await db.select({ role: t.users.role }).from(t.users).where(eq(t.users.email, email.toLowerCase()));
  return u?.role;
}

function create() {
  const e = env();
  return betterAuth({
    appName: APP.name,
    baseURL: e.BETTER_AUTH_URL,
    secret: e.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { user: t.users, session: t.sessions, account: t.accounts, verification: t.verifications, twoFactor: t.twoFactors, rateLimit: t.rateLimits },
    }),
    // Employees stay signed in: one year, renewed whenever they use the app.
    session: { expiresIn: YEAR, updateAge: 60 * 60 * 24, cookieCache: { enabled: false } },
    advanced: { ipAddress: { ipAddressHeaders: ["x-dayroll-ip"] }, useSecureCookies: e.BETTER_AUTH_URL.startsWith("https://") },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 60 * 60,
      sendResetPassword: async ({ user, token }) => {
        await sendEmail({ to: user.email, template: "reset", props: { name: user.name, url: `${e.BETTER_AUTH_URL}/reset?token=${token}` } });
      },
      onPasswordReset: async ({ user }) => {
        // Following an emailed link proves the address.
        await db.update(t.users).set({ emailVerified: true }).where(eq(t.users.id, user.id));
      },
    },
    rateLimit: {
      enabled: e.NODE_ENV === "production",
      storage: "database",
      window: 60,
      max: 120,
      // Per IP. A whole office shares one address, so these leave room for several people at once.
      customRules: {
        "/sign-in/email": { window: 60, max: 12 },
        "/sign-in/email-otp": { window: 60, max: 12 },
        "/email-otp/send-verification-otp": { window: 60, max: 10 },
        "/request-password-reset": { window: 300, max: 10 },
        "/reset-password": { window: 300, max: 10 },
        "/two-factor/send-otp": { window: 60, max: 6 },
        "/two-factor/verify-otp": { window: 60, max: 10 },
        "/two-factor/verify-totp": { window: 60, max: 10 },
        "/two-factor/verify-backup-code": { window: 60, max: 5 },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        const email = typeof ctx.body?.email === "string" ? ctx.body.email.trim().toLowerCase() : "";
        if (ctx.path === "/email-otp/send-verification-otp" || ctx.path === "/sign-in/email-otp") {
          if (ctx.path.endsWith("verification-otp") && ctx.body?.type !== "sign-in") throw new APIError("BAD_REQUEST", { message: "Not supported." });
          // A code alone is one factor. Admins always need password plus code.
          const role = await roleByEmail(email);
          if (role && isAdminRole(role)) throw new APIError("FORBIDDEN", { message: "Admin accounts sign in with a password first, then a code." });
          if (ctx.path.endsWith("verification-otp") && !(await claimCooldown(`otp:${email}`, 60))) throw wait();
        }
        if (ctx.path === "/request-password-reset" && !(await claimCooldown(`reset:${email}`, 60))) {
          throw new APIError("TOO_MANY_REQUESTS", { message: "A reset link was just sent. Check your inbox, or try again in a minute." });
        }
        if (ctx.path === "/two-factor/send-otp") {
          const challenge = ctx.getCookie(ctx.context.createAuthCookie("two_factor").name);
          if (challenge && !(await claimCooldown(`2fa:${createHash("sha256").update(challenge).digest("hex")}`, 55))) throw wait();
        }
        if (ctx.path === "/change-password") {
          return { context: { body: { ...ctx.body, revokeOtherSessions: true } } };
        }
      }),
    },
    databaseHooks: {
      session: {
        create: {
          after: async (session, ctx) => {
            // With a second factor pending this session is thrown away; the real one is created after the code.
            const [user] = await db.select().from(t.users).where(eq(t.users.id, session.userId));
            if (!user) return;
            const device = describeDevice(session.userAgent);
            const known = await db.select({ f: t.knownDevices.fingerprint }).from(t.knownDevices).where(eq(t.knownDevices.userId, user.id));
            if (known.some((k) => k.f === device)) return;
            if (ctx?.path === "/sign-in/email" && user.twoFactorEnabled) return;
            await db.insert(t.knownDevices).values({ userId: user.id, fingerprint: device }).onConflictDoNothing();
            if (known.length > 0) {
              await sendEmail({ to: user.email, template: "newDevice", props: { name: user.name, device, at: new Date().toISOString(), ip: session.ipAddress ?? "unknown" } }).catch((err) => console.error("New device email failed", err));
            }
          },
        },
      },
    },
    plugins: [
      admin({
        ac,
        roles: { super_admin: all, admin: none, team_lead: none, employee: none },
        adminRoles: ["super_admin"],
        defaultRole: "employee",
        bannedUserMessage: "This account has been disabled. Please speak to your admin.",
      }),
      emailOTP({
        otpLength: 6,
        expiresIn: 600,
        allowedAttempts: 5,
        disableSignUp: true,
        storeOTP: "hashed",
        sendVerificationOTP: async ({ email, otp }) => {
          await sendEmail({ to: email, template: "code", props: { code: otp, purpose: "signin" } });
        },
      }),
      twoFactor({
        issuer: APP.name,
        trustDeviceMaxAge: 60 * 60 * 24 * 30,
        otpOptions: {
          period: 10,
          allowedAttempts: 5,
          storeOTP: "hashed",
          sendOTP: async ({ user, otp }) => {
            await sendEmail({ to: user.email, template: "code", props: { code: otp, purpose: "admin" } });
          },
        },
      }),
      nextCookies(),
    ],
  });
}

let instance: ReturnType<typeof create> | null = null;
/** Created on first use, so building the app does not need production secrets. */
export function auth() {
  return (instance ??= create());
}

/** The only auth endpoints reachable over HTTP. Everything else in the library, such as /admin/*, is a 404. */
export const AUTH_ALLOWLIST = new Set([
  "/sign-in/email",
  "/sign-in/email-otp",
  "/sign-out",
  "/get-session",
  "/email-otp/send-verification-otp",
  "/request-password-reset",
  "/reset-password",
  "/change-password",
  "/two-factor/enable",
  "/two-factor/send-otp",
  "/two-factor/verify-otp",
  "/two-factor/verify-totp",
  "/two-factor/verify-backup-code",
  "/two-factor/generate-backup-codes",
]);
