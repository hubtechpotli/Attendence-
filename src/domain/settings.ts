import { z } from "zod";

const hm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a 24-hour time like 09:30");

/** Every rule in the product. Defaults are the brief; admins edit them in Settings. */
export const settingsSchema = z.object({
  // Timings
  checkInOpen: hm.default("07:00"),
  onTimeUntil: hm.default("10:15"),
  halfDayAfter: hm.default("11:00"),
  checkInClose: hm.default("12:00"),
  reportCutoff: hm.default("20:00"),
  digestTime: hm.default("20:15"),
  reminderCheckInMins: z.number().int().min(5).max(180).default(30),
  reminderReportMins: z.number().int().min(5).max(180).default(45),
  // Attendance
  weeklyOffs: z.array(z.number().int().min(0).max(6)).default([0]),
  clockOutEnabled: z.boolean().default(true),
  allowExtraDay: z.boolean().default(true),
  extraDayReward: z.enum(["pay", "leave"]).default("pay"),
  reportMissingEffect: z.enum(["flag", "half_day"]).default("flag"),
  locationCapture: z.boolean().default(true),
  officeLat: z.number().min(-90).max(90).nullable().default(null),
  officeLng: z.number().min(-180).max(180).nullable().default(null),
  officeRadiusM: z.number().int().min(20).max(20_000).default(200),
  selfieAtCheckIn: z.boolean().default(false),
  // Leave
  leaveCycle: z.enum(["monthly", "yearly"]).default("monthly"),
  leaveAllowance: z.number().min(0).max(60).default(1),
  leaveCarryForward: z.boolean().default(false),
  // Payroll
  perDayBasis: z.enum(["calendar", "fixed26", "fixed30"]).default("calendar"),
  latePenaltyEnabled: z.boolean().default(true),
  latePenaltyEvery: z.number().int().min(1).max(31).default(3),
  latePenaltyDays: z.number().min(0.25).max(5).default(0.5),
  extraDayRate: z.number().min(0).max(5).default(1),
  // Company and email
  companyName: z.string().min(1).max(120).default("Matosia Infotech"),
  companyAddress: z.string().max(400).default(""),
  companyPhone: z.string().max(40).default(""),
  companyTaxId: z.string().max(40).default(""),
  emailSenderName: z.string().max(80).default(""),
  // Culture
  leaderboardEnabled: z.boolean().default(true),
});

export type Settings = z.infer<typeof settingsSchema>;
export type SettingKey = keyof Settings;
export const DEFAULT_SETTINGS: Settings = settingsSchema.parse({});

/** Timings must run in order, or the day makes no sense. */
export function validateTimings(s: Settings): string | null {
  if (!(s.checkInOpen < s.onTimeUntil)) return "The on-time limit must be after check-in opens.";
  if (!(s.onTimeUntil <= s.halfDayAfter)) return "The half-day time must be at or after the on-time limit.";
  if (!(s.halfDayAfter <= s.checkInClose)) return "The half-day time must be at or before check-in closes.";
  if (!(s.checkInClose < s.reportCutoff)) return "The report cutoff must be after check-in closes.";
  if (!(s.reportCutoff <= s.digestTime)) return "The daily digest must go out at or after the report cutoff.";
  return null;
}
