import { z } from "zod";
import { DAY_STATUSES } from "@/domain/attendance";
import { ROLES } from "@/domain/roles";
import { isValidDate, isValidMonth } from "@/domain/time";

/** Shared by forms and server actions, so both sides agree on what is valid. */
export const dateStr = z.string().refine(isValidDate, "Pick a valid date");
export const monthStr = z.string().refine(isValidMonth, "Pick a valid month");
export const id = z.string().min(1).max(64);
export const uuid = z.uuid();
const hm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a time");
const nullableText = (max: number) => z.string().trim().max(max).transform((s) => s || null).nullable().default(null);

/** Sent just after a check-in. It can never change the time or the status. */
export const checkInExtrasSchema = z.object({
  geo: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), accuracy: z.number().min(0).max(1e6) }).nullable().default(null),
  selfieFileId: uuid.nullable().default(null),
});

export const reasonSchema = z.object({ reason: z.string().trim().min(5, "Write a short reason, at least 5 characters").max(500) });

export const reportItemSchema = z.object({
  brandId: uuid.nullable(),
  activityTypeId: uuid,
  quantity: z.number().int("Use whole numbers").min(0).max(9999, "That quantity looks too large"),
  note: z.string().max(300).default(""),
  proofUrl: z.union([z.literal(""), z.url({ protocol: /^https?$/, error: "Proof links must start with https://" }).max(1000)]).nullable().default(null),
  proofFileId: uuid.nullable().default(null),
});
export const reportSchema = z.object({
  date: dateStr,
  notes: z.string().max(2000).default(""),
  submit: z.boolean(),
  items: z.array(reportItemSchema).max(60, "That is a lot of items. Combine some of them."),
});

export const leaveSchema = z
  .object({ kind: z.enum(["paid", "unpaid", "half_day"]), startDate: dateStr, endDate: dateStr, reason: z.string().trim().min(3, "Add a short reason").max(500) })
  .transform((v) => (v.kind === "half_day" ? { ...v, endDate: v.startDate } : v))
  .refine((v) => v.endDate >= v.startDate, { path: ["endDate"], message: "The last day must be on or after the first day" })
  .refine((v) => (Date.parse(v.endDate) - Date.parse(v.startDate)) / 864e5 <= 60, { path: ["endDate"], message: "Leave can be at most 60 days at a time" });

export const setDaySchema = z.object({
  userId: id,
  date: dateStr,
  status: z.enum(DAY_STATUSES),
  checkIn: z.union([z.literal(""), hm]).default(""),
  checkOut: z.union([z.literal(""), hm]).default(""),
  note: z.string().trim().min(3, "Add a note that explains the change").max(300),
});

export const employeeSchema = z.object({
  name: z.string().trim().min(2, "Enter their full name").max(80),
  email: z.email("Enter a valid email").trim().toLowerCase(),
  role: z.enum(ROLES),
  teamId: uuid.nullable(),
  designation: nullableText(80),
  phone: nullableText(20),
  employeeCode: nullableText(30),
  joiningDate: dateStr,
  lastWorkingDate: dateStr.nullable().default(null),
  leaveAllowance: z.number().min(0).max(60).nullable(),
  monthlySalary: z.number().min(0).max(1e8).nullable().default(null),
  canManageSalary: z.boolean().default(false),
});
export type EmployeeInput = z.input<typeof employeeSchema>;

export const adjustmentSchema = z.object({
  month: monthStr,
  userId: id,
  kind: z.enum(["bonus", "incentive", "advance", "deduction"]),
  amount: z.number().positive("Enter an amount above zero").max(1e8),
  note: z.string().trim().min(2, "Add a note").max(200),
});
