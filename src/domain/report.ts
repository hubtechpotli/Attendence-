import type { Settings } from "./settings";
import { type DateStr, hmToSeconds, istDate, istSeconds } from "./time";

export type ReportLock = "open" | "not_today" | "after_cutoff" | "not_checked_in";

/** Employees can only touch today's report, after check-in, before the cutoff. 19:59:59 is in, 20:00:00 is out. */
export function reportLock(input: { date: DateStr; now: Date; hasWorked: boolean; settings: Settings }): ReportLock {
  if (input.date !== istDate(input.now)) return "not_today";
  if (istSeconds(input.now) >= hmToSeconds(input.settings.reportCutoff)) return "after_cutoff";
  return input.hasWorked ? "open" : "not_checked_in";
}

export interface ReportItemInput {
  brandId: string | null;
  activityTypeId: string;
  quantity: number;
  proofUrl?: string | null;
  proofFileId?: string | null;
}
export interface ActivityRule {
  id: string;
  name: string;
  brandRequired: boolean;
  proofRequired: boolean;
}

/** Checks needed to submit. Drafts skip this. */
export function validateReport(items: ReportItemInput[], rules: Map<string, ActivityRule>, notes: string): string | null {
  const filled = items.filter((i) => i.quantity > 0);
  if (filled.length === 0 && notes.trim().length < 5) return "Add at least one item with a quantity, or describe your day in the notes.";
  for (const i of filled) {
    const rule = rules.get(i.activityTypeId);
    if (!rule) return "One of the activities is no longer available. Remove it and try again.";
    if (rule.brandRequired && !i.brandId) return `Pick a brand for “${rule.name}”.`;
    if (rule.proofRequired && !i.proofUrl && !i.proofFileId) return `Add a proof link or screenshot for “${rule.name}”.`;
  }
  return null;
}
