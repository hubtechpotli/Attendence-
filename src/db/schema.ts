import { sql } from "drizzle-orm";
import { bigint, bigserial, boolean, customType, date, doublePrecision, index, integer, jsonb, numeric, pgTable, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import type { DayStatus } from "@/domain/attendance";
import type { LeaveKind } from "@/domain/leave";
import type { AdjustmentKind, PayrollResult } from "@/domain/payroll";
import type { Role } from "@/domain/roles";

const ts = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => ts("created_at").notNull().defaultNow();
const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

/* ---------- people and auth (Better Auth shape, plus our columns) ---------- */

export const teams = pgTable("teams", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  archivedAt: ts("archived_at"),
  createdAt: createdAt(),
});

export const users = pgTable(
  "users",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    createdAt: createdAt(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
    role: text("role").$type<Role>().notNull().default("employee"),
    banned: boolean("banned").notNull().default(false),
    banReason: text("ban_reason"),
    banExpires: ts("ban_expires"),
    twoFactorEnabled: boolean("two_factor_enabled").notNull().default(false),
    // ours
    teamId: uuid("team_id").references(() => teams.id),
    employeeCode: text("employee_code"),
    phone: text("phone"),
    designation: text("designation"),
    joiningDate: date("joining_date"),
    lastWorkingDate: date("last_working_date"),
    tracksAttendance: boolean("tracks_attendance").notNull().default(true),
    canManageSalary: boolean("can_manage_salary").notNull().default(false),
    /** null = use the company default */
    leaveAllowance: doublePrecision("leave_allowance"),
    locale: text("locale").notNull().default("en"),
    theme: text("theme").notNull().default("system"),
    notifyEmail: boolean("notify_email").notNull().default(true),
    notifyPush: boolean("notify_push").notNull().default(true),
    invitedAt: ts("invited_at"),
  },
  (t) => [index("users_team_idx").on(t.teamId)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    expiresAt: ts("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    impersonatedBy: text("impersonated_by"),
    createdAt: createdAt(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const accounts = pgTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: ts("access_token_expires_at"),
    refreshTokenExpiresAt: ts("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("accounts_user_idx").on(t.userId)],
);

export const verifications = pgTable(
  "verifications",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: ts("expires_at").notNull(),
    createdAt: createdAt(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("verifications_identifier_idx").on(t.identifier)],
);

export const twoFactors = pgTable(
  "two_factors",
  {
    id: text("id").primaryKey(),
    secret: text("secret").notNull(),
    backupCodes: text("backup_codes").notNull(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    verified: boolean("verified").default(true),
    failedVerificationCount: integer("failed_verification_count").default(0),
    lockedUntil: ts("locked_until"),
  },
  (t) => [index("two_factors_user_idx").on(t.userId)],
);

export const rateLimits = pgTable("rate_limits", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

/** One row per throttled thing, such as "send this address a code". */
export const cooldowns = pgTable("cooldowns", { key: text("key").primaryKey(), at: ts("at").notNull() });

export const knownDevices = pgTable(
  "known_devices",
  {
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    fingerprint: text("fingerprint").notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.fingerprint] })],
);

/* ---------- configuration ---------- */

export const brands = pgTable("brands", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  color: text("color").notNull().default("#2F6FED"),
  logoFileId: uuid("logo_file_id"),
  sortOrder: integer("sort_order").notNull().default(0),
  archivedAt: ts("archived_at"),
  createdAt: createdAt(),
});

export const activityTypes = pgTable(
  "activity_types",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teamId: uuid("team_id").notNull().references(() => teams.id),
    name: text("name").notNull(),
    unit: text("unit").notNull().default("items"),
    brandRequired: boolean("brand_required").notNull().default(true),
    proofRequired: boolean("proof_required").notNull().default(false),
    dailyTarget: integer("daily_target"),
    sortOrder: integer("sort_order").notNull().default(0),
    archivedAt: ts("archived_at"),
    createdAt: createdAt(),
  },
  (t) => [index("activity_team_idx").on(t.teamId)],
);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
  updatedBy: text("updated_by"),
});

export const settingsHistory = pgTable("settings_history", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  key: text("key").notNull(),
  oldValue: jsonb("old_value"),
  newValue: jsonb("new_value"),
  changedBy: text("changed_by"),
  createdAt: createdAt(),
});

export const files = pgTable("files", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: text("owner_id").notNull().references(() => users.id),
  kind: text("kind").$type<"proof" | "selfie" | "logo" | "avatar">().notNull(),
  mime: text("mime").notNull(),
  size: integer("size").notNull(),
  data: bytea("data").notNull(),
  createdAt: createdAt(),
});

/* ---------- attendance ---------- */

export const attendanceDays = pgTable(
  "attendance_days",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => users.id),
    date: date("date").notNull(),
    status: text("status").$type<DayStatus>().notNull(),
    isLate: boolean("is_late").notNull().default(false),
    checkInAt: ts("check_in_at"),
    checkOutAt: ts("check_out_at"),
    autoCheckOut: boolean("auto_check_out").notNull().default(false),
    ip: text("ip"),
    userAgent: text("user_agent"),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    accuracy: doublePrecision("accuracy"),
    outsideOffice: boolean("outside_office"),
    selfieFileId: uuid("selfie_file_id"),
    reportMissing: boolean("report_missing").notNull().default(false),
    reportPenalty: boolean("report_penalty").notNull().default(false),
    source: text("source").$type<"self" | "admin" | "system" | "leave" | "regularisation">().notNull(),
    editedBy: text("edited_by"),
    note: text("note"),
    createdAt: createdAt(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [unique("attendance_user_date").on(t.userId, t.date), index("attendance_date_idx").on(t.date)],
);

export const dailyReports = pgTable(
  "daily_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => users.id),
    date: date("date").notNull(),
    status: text("status").$type<"draft" | "submitted">().notNull().default("draft"),
    submittedAt: ts("submitted_at"),
    notes: text("notes").notNull().default(""),
    editedBy: text("edited_by"),
    createdAt: createdAt(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [unique("report_user_date").on(t.userId, t.date), index("report_date_idx").on(t.date)],
);

export const reportItems = pgTable(
  "report_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reportId: uuid("report_id").notNull().references(() => dailyReports.id, { onDelete: "cascade" }),
    brandId: uuid("brand_id").references(() => brands.id),
    activityTypeId: uuid("activity_type_id").notNull().references(() => activityTypes.id),
    quantity: integer("quantity").notNull(),
    note: text("note").notNull().default(""),
    proofUrl: text("proof_url"),
    proofFileId: uuid("proof_file_id"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("report_items_report_idx").on(t.reportId), index("report_items_activity_idx").on(t.activityTypeId)],
);

export const reportComments = pgTable(
  "report_comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reportId: uuid("report_id").notNull().references(() => dailyReports.id),
    authorId: text("author_id").notNull().references(() => users.id),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("comments_report_idx").on(t.reportId)],
);

/* ---------- leave and holidays ---------- */

export const holidays = pgTable(
  "holidays",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    date: date("date").notNull(),
    name: text("name").notNull(),
    /** null = everyone */
    teamId: uuid("team_id").references(() => teams.id),
    createdBy: text("created_by"),
    createdAt: createdAt(),
  },
  (t) => [unique("holiday_date_team").on(t.date, t.teamId).nullsNotDistinct()],
);

export const leaveRequests = pgTable(
  "leave_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => users.id),
    kind: text("kind").$type<LeaveKind>().notNull(),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    reason: text("reason").notNull(),
    status: text("status").$type<"pending" | "approved" | "rejected" | "cancelled">().notNull().default("pending"),
    paidDays: doublePrecision("paid_days"),
    unpaidDays: doublePrecision("unpaid_days"),
    decidedBy: text("decided_by"),
    decidedAt: ts("decided_at"),
    decisionNote: text("decision_note"),
    createdBy: text("created_by").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("leave_user_idx").on(t.userId), index("leave_status_idx").on(t.status)],
);

/** Balances are the sum of this ledger; nothing stores a running total that could drift. */
export const leaveLedger = pgTable(
  "leave_ledger",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => users.id),
    period: text("period").notNull(),
    bucket: text("bucket").$type<"regular" | "comp_off">().notNull(),
    delta: numeric("delta", { precision: 6, scale: 2, mode: "number" }).notNull(),
    /** "credit:2026-01", "taken:2026-01-14", "comp:2026-01-18", "adjust:<uuid>" */
    ref: text("ref").notNull(),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [unique("ledger_user_ref").on(t.userId, t.ref)],
);

export const regularisationRequests = pgTable(
  "regularisation_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => users.id),
    date: date("date").notNull(),
    reason: text("reason").notNull(),
    status: text("status").$type<"pending" | "approved" | "rejected">().notNull().default("pending"),
    grantedStatus: text("granted_status").$type<"present" | "half_day">(),
    decidedBy: text("decided_by"),
    decidedAt: ts("decided_at"),
    decisionNote: text("decision_note"),
    createdAt: createdAt(),
  },
  (t) => [unique("regularisation_user_date").on(t.userId, t.date), index("regularisation_status_idx").on(t.status)],
);

/* ---------- payroll ---------- */

export const salaryStructures = pgTable(
  "salary_structures",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => users.id),
    monthlyPaise: bigint("monthly_amount_paise", { mode: "number" }).notNull(),
    effectiveFrom: date("effective_from").notNull(),
    createdBy: text("created_by"),
    createdAt: createdAt(),
  },
  (t) => [unique("salary_user_from").on(t.userId, t.effectiveFrom)],
);

export const payrollRuns = pgTable("payroll_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  month: text("month").notNull().unique(),
  status: text("status").$type<"draft" | "finalised">().notNull().default("draft"),
  finalisedAt: ts("finalised_at"),
  finalisedBy: text("finalised_by"),
  reopenedAt: ts("reopened_at"),
  reopenedBy: text("reopened_by"),
  reopenReason: text("reopen_reason"),
  createdAt: createdAt(),
});

export interface PayslipSnapshot {
  result: PayrollResult;
  adjustments: { kind: AdjustmentKind; amountPaise: number; note: string }[];
  employee: { name: string; email: string; code: string | null; designation: string | null; team: string | null; joiningDate: string | null };
  company: { name: string; address: string; phone: string; taxId: string };
}

export const payslips = pgTable(
  "payslips",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id").notNull().references(() => payrollRuns.id),
    userId: text("user_id").notNull().references(() => users.id),
    month: text("month").notNull(),
    snapshot: jsonb("snapshot").$type<PayslipSnapshot>().notNull(),
    netPaise: bigint("net_paise", { mode: "number" }).notNull(),
    paidOn: date("paid_on"),
    paymentMode: text("payment_mode"),
    emailedAt: ts("emailed_at"),
    createdAt: createdAt(),
  },
  (t) => [unique("payslip_run_user").on(t.runId, t.userId), index("payslip_user_idx").on(t.userId)],
);

export const payrollAdjustments = pgTable(
  "payroll_adjustments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    month: text("month").notNull(),
    userId: text("user_id").notNull().references(() => users.id),
    kind: text("kind").$type<AdjustmentKind>().notNull(),
    amountPaise: bigint("amount_paise", { mode: "number" }).notNull(),
    note: text("note").notNull(),
    createdBy: text("created_by").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("adjustments_month_idx").on(t.month)],
);

/* ---------- everything else ---------- */

export const targets = pgTable("targets", {
  id: uuid("id").primaryKey().defaultRandom(),
  activityTypeId: uuid("activity_type_id").notNull().references(() => activityTypes.id),
  /** null = everyone in the activity's team */
  userId: text("user_id").references(() => users.id),
  period: text("period").$type<"daily" | "monthly">().notNull(),
  quantity: integer("quantity").notNull(),
  archivedAt: ts("archived_at"),
  createdAt: createdAt(),
});

export const announcements = pgTable("announcements", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  teamId: uuid("team_id").references(() => teams.id),
  authorId: text("author_id").notNull().references(() => users.id),
  createdAt: createdAt(),
});

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => users.id),
    type: text("type").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    href: text("href"),
    readAt: ts("read_at"),
    createdAt: createdAt(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.createdAt)],
);

export const pushSubscriptions = pgTable("push_subscriptions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  endpoint: text("endpoint").notNull().unique(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  createdAt: createdAt(),
});

export const cronRuns = pgTable(
  "cron_runs",
  {
    job: text("job").notNull(),
    /** The day or month the run is for. The primary key is what makes jobs idempotent. */
    runKey: text("run_key").notNull(),
    status: text("status").$type<"running" | "done" | "failed">().notNull(),
    result: jsonb("result"),
    startedAt: ts("started_at").notNull().defaultNow(),
    finishedAt: ts("finished_at"),
  },
  (t) => [primaryKey({ columns: [t.job, t.runKey] })],
);

/** Append only. A database trigger (see drizzle/) rejects UPDATE and DELETE. */
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    actorId: text("actor_id"),
    actorName: text("actor_name").notNull(),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    summary: text("summary").notNull(),
    before: jsonb("before"),
    after: jsonb("after"),
    ip: text("ip"),
    createdAt: createdAt(),
  },
  (t) => [index("audit_created_idx").on(t.createdAt), index("audit_entity_idx").on(t.entity, t.entityId), index("audit_search_idx").using("gin", sql`to_tsvector('simple', ${t.actorName} || ' ' || ${t.action} || ' ' || ${t.summary})`)],
);
