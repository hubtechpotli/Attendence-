"use client";
import { LocateFixed } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import { saveSettings } from "@/actions/setup";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Switch, Textarea } from "@/components/ui/form";
import { Card, CardTitle } from "@/components/ui/kit";
import type { Settings } from "@/domain/settings";
import { cn } from "@/lib/cn";
import { useAct } from "@/lib/use-act";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
type Key = keyof Settings;

export function SettingsForm({ initial, canPay }: { initial: Settings; canPay: boolean }) {
  const router = useRouter();
  const { act, busy } = useAct();
  const [s, setS] = useState(initial);
  const set = <K extends Key>(k: K, v: Settings[K]) => setS((x) => ({ ...x, [k]: v }));
  const changed = (Object.keys(s) as Key[]).filter((k) => JSON.stringify(s[k]) !== JSON.stringify(initial[k]));
  const time = (k: "checkInOpen" | "onTimeUntil" | "halfDayAfter" | "checkInClose" | "reportCutoff" | "digestTime", label: string, hint?: string) => <Field label={label} hint={hint}>{(p) => <Input {...p} type="time" required value={s[k]} onChange={(e) => set(k, e.target.value)} />}</Field>;
  const number = (k: "reminderCheckInMins" | "reminderReportMins" | "officeRadiusM" | "leaveAllowance" | "latePenaltyEvery" | "latePenaltyDays" | "extraDayRate", label: string, step = 1, hint?: string) => <Field label={label} hint={hint}>{(p) => <Input {...p} type="number" required step={step} min={0} inputMode="decimal" value={Number.isNaN(s[k]) ? "" : s[k]} onChange={(e) => set(k, e.target.valueAsNumber)} />}</Field>;
  const text = (k: "companyName" | "companyPhone" | "companyTaxId" | "emailSenderName", label: string, hint?: string) => <Field label={label} hint={hint}>{(p) => <Input {...p} value={s[k]} onChange={(e) => set(k, e.target.value)} />}</Field>;
  const pick = <K extends "leaveCycle" | "extraDayReward" | "reportMissingEffect" | "perDayBasis">(k: K, label: string, options: [Settings[K], string][], hint?: string) => <Field label={label} hint={hint}>{(p) => <Select {...p} value={s[k]} onChange={(e) => set(k, e.target.value as Settings[K])}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>}</Field>;
  const flag = (k: "clockOutEnabled" | "allowExtraDay" | "locationCapture" | "selfieAtCheckIn" | "leaveCarryForward" | "latePenaltyEnabled" | "leaderboardEnabled", label: string, hint?: string) => <Switch label={label} hint={hint} checked={s[k]} onChange={(v) => set(k, v)} />;
  const group = (title: string, children: ReactNode) => <Card><CardTitle>{title}</CardTitle><div className="space-y-4">{children}</div></Card>;
  const two = (children: ReactNode) => <div className="grid gap-3 sm:grid-cols-2">{children}</div>;
  return (
    <form onSubmit={(e) => { e.preventDefault(); act(() => saveSettings(Object.fromEntries(changed.map((k) => [k, s[k]]))), { success: "Settings saved", onOk: () => router.refresh() }); }}>
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <div className="space-y-3">
          {group("Daily timings", <>
            {two(<>{time("checkInOpen", "Check-in opens")}{time("onTimeUntil", "On time until", "Present up to and including this minute")}{time("halfDayAfter", "Half day after")}{time("checkInClose", "Check-in closes", "Absent after this")}{time("reportCutoff", "Reports lock at")}{time("digestTime", "Daily summary email")}</>)}
            {two(<>{number("reminderCheckInMins", "Check-in reminder (minutes before)")}{number("reminderReportMins", "Report reminder (minutes before)")}</>)}
          </>)}
          {group("Attendance", <>
            <fieldset><legend className="mb-2 text-sm font-medium">Weekly days off</legend><div className="flex flex-wrap gap-1.5">{DAYS.map((d, i) => { const on = s.weeklyOffs.includes(i); return <button key={d} type="button" aria-pressed={on} onClick={() => set("weeklyOffs", on ? s.weeklyOffs.filter((x) => x !== i) : [...s.weeklyOffs, i].sort())} className={cn("press h-11 min-w-12 rounded-full px-3.5 font-medium", on ? "bg-primary text-on-primary" : "bg-surface-2")}>{d}</button>; })}</div></fieldset>
            {flag("clockOutEnabled", "Clock out", "People record when they leave")}
            {flag("allowExtraDay", "Work on days off", "Check-in on a holiday or week off counts as an extra day")}
            {s.allowExtraDay && pick("extraDayReward", "An extra day earns", [["pay", "Extra pay"], ["leave", "A paid leave day"]])}
            {pick("reportMissingEffect", "When a report is missing", [["flag", "Only flag it"], ["half_day", "Deduct half a day"]])}
            {flag("selfieAtCheckIn", "Selfie at check-in", "People can skip it if the camera does not work")}
            {flag("locationCapture", "Location at check-in", "Recorded only. It never blocks a check-in.")}
            {s.locationCapture && <>
              {two(<>{(["officeLat", "officeLng"] as const).map((k) => <Field key={k} label={k === "officeLat" ? "Office latitude" : "Office longitude"}>{(p) => <Input {...p} type="number" step="any" value={s[k] ?? ""} onChange={(e) => set(k, e.target.value === "" ? null : e.target.valueAsNumber)} />}</Field>)}</>)}
              {two(<>{number("officeRadiusM", "Office radius (metres)")}<Button variant="soft" className="self-end sm:h-12" onClick={() => navigator.geolocation?.getCurrentPosition((g) => setS((x) => ({ ...x, officeLat: +g.coords.latitude.toFixed(6), officeLng: +g.coords.longitude.toFixed(6) })), () => toast.error("Could not get your location. Allow it in the browser, or type the numbers."))}><LocateFixed /> Use where I am</Button></>)}
            </>}
          </>)}
        </div>
        <div className="space-y-3">
          {group("Paid leave", <>
            {two(<>{number("leaveAllowance", "Days per person", 0.5)}{pick("leaveCycle", "Every", [["monthly", "Month"], ["yearly", "Year"]])}</>)}
            {flag("leaveCarryForward", "Carry unused leave forward", s.leaveCycle === "monthly" ? "Unused days move to the next month" : "Unused days move to the next year")}
          </>)}
          {canPay && group("Payroll", <>
            {pick("perDayBasis", "One day of pay is salary divided by", [["calendar", "Days in the month"], ["fixed26", "26 days"], ["fixed30", "30 days"]])}
            {flag("latePenaltyEnabled", "Late penalty")}
            {s.latePenaltyEnabled && two(<>{number("latePenaltyEvery", "Late marks")}{number("latePenaltyDays", "Days deducted", 0.25)}</>)}
            {number("extraDayRate", "Extra day pay (times one day)", 0.25)}
          </>)}
          {group("Company", <>
            {text("companyName", "Company name", "Printed on payslips")}
            <Field label="Address">{(p) => <Textarea {...p} rows={2} value={s.companyAddress} onChange={(e) => set("companyAddress", e.target.value)} />}</Field>
            {two(<>{text("companyPhone", "Phone")}{text("companyTaxId", "GST or PAN")}</>)}
            {text("emailSenderName", "Email sender name", "Shown as the sender. Empty uses the app name.")}
          </>)}
          {group("Culture", flag("leaderboardEnabled", "Leaderboard", "Shown to admins in Analytics"))}
        </div>
      </div>
      {changed.length > 0 && (
        <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+5.75rem)] z-20 mt-3 flex animate-rise items-center gap-2 rounded-full bg-primary p-2 pl-5 text-on-primary lg:bottom-6">
          <span className="tnum flex-1 truncate font-medium">{changed.length} {changed.length === 1 ? "change" : "changes"}</span>
          <Button variant="ghost" className="text-on-primary hover:bg-transparent" onClick={() => setS(initial)}>Discard</Button>
          <Button type="submit" variant="accent" busy={busy}>Save</Button>
        </div>
      )}
    </form>
  );
}
