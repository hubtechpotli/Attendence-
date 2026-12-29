import { describe, expect, it } from "vitest";
import { reportLock, validateReport } from "@/domain/report";
import { DEFAULT_SETTINGS as settings } from "@/domain/settings";

const at = (hms: string) => new Date(`2026-01-15T${hms}+05:30`);
const base = { date: "2026-01-15", hasWorked: true, settings };

describe("report lock", () => {
  it("locks at 20:00:00 exactly", () => {
    expect(reportLock({ ...base, now: at("19:59:59") })).toBe("open");
    expect(reportLock({ ...base, now: at("20:00:00") })).toBe("after_cutoff");
  });
  it("refuses other days and people who have not checked in", () => {
    expect(reportLock({ ...base, date: "2026-01-14", now: at("10:00:00") })).toBe("not_today");
    expect(reportLock({ ...base, date: "2026-01-16", now: at("10:00:00") })).toBe("not_today");
    expect(reportLock({ ...base, hasWorked: false, now: at("10:00:00") })).toBe("not_checked_in");
  });
});

describe("report validation", () => {
  const rules = new Map([["a", { id: "a", name: "Instagram reel", brandRequired: true, proofRequired: true }]]);
  const item = { brandId: "b", activityTypeId: "a", quantity: 1, proofUrl: "https://instagram.com/reel/1" };
  it("accepts a complete item", () => expect(validateReport([item], rules, "")).toBeNull());
  it("asks for brand and proof when required", () => {
    expect(validateReport([{ ...item, brandId: null }], rules, "")).toMatch(/brand/);
    expect(validateReport([{ ...item, proofUrl: "" }], rules, "")).toMatch(/proof/);
    expect(validateReport([{ ...item, proofUrl: "", proofFileId: "f" }], rules, "")).toBeNull();
  });
  it("ignores zero rows, so an all-zero report is empty", () => {
    expect(validateReport([{ ...item, quantity: 0 }], rules, "")).toMatch(/at least one/);
    expect(validateReport([], rules, "Power cut all day")).toBeNull();
  });
});
