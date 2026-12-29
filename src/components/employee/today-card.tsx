"use client";
import { Camera, Check, LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { attachToCheckIn, clockIn, clockOut, requestRegularisation } from "@/actions/attendance";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/form";
import { HighlightCard } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { checkInWindow, classifyCheckIn, type DayKind, type ViewStatus } from "@/domain/attendance";
import type { Settings } from "@/domain/settings";
import { formatDuration, formatHM, formatTime, hmToSeconds, istDate, istSeconds } from "@/domain/time";
import { useLocale, useT } from "@/i18n/client";
import { uploadPhoto } from "@/lib/image";
import { useAct } from "@/lib/use-act";
import { useNow } from "@/lib/use-now";
import { DayDial } from "./day-dial";

export interface TodayProps {
  serverNow: string;
  times: Pick<Settings, "checkInOpen" | "onTimeUntil" | "halfDayAfter" | "checkInClose" | "reportCutoff" | "clockOutEnabled" | "allowExtraDay" | "locationCapture" | "selfieAtCheckIn">;
  day: { kind: DayKind; holiday: string | null; status: ViewStatus; checkInAt: string | null; checkOutAt: string | null; autoOut: boolean };
  request: { status: "pending" | "approved" | "rejected"; note: string | null } | null;
}

const countdown = (secs: number) => (secs >= 3600 ? `${Math.floor(secs / 3600)}h ${String(Math.floor((secs % 3600) / 60)).padStart(2, "0")}m` : `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`);

function locate(): Promise<{ lat: number; lng: number; accuracy: number } | null> {
  return new Promise((done) => {
    if (!("geolocation" in navigator)) return done(null);
    // Never keep someone waiting on GPS: a missing location does not block a check-in.
    const stop = setTimeout(() => done(null), 6000);
    navigator.geolocation.getCurrentPosition(
      (p) => { clearTimeout(stop); done({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }); },
      () => { clearTimeout(stop); done(null); },
      { enableHighAccuracy: true, timeout: 5000, maximumAge: 60_000 },
    );
  });
}

export function TodayCard(props: TodayProps) {
  const { times: s, request } = props;
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const now = useNow(props.serverNow);
  const { act, busy } = useAct();
  // What the server last told us, or our guess while it is answering. A failure drops the guess.
  const [guess, setGuess] = useState<Partial<TodayProps["day"]> | null>(null);
  const day = { ...props.day, ...guess };
  const selfie = useRef<HTMLInputElement>(null);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");

  const secs = istSeconds(now);
  const window_ = checkInWindow(now, s);
  const inAt = day.checkInAt ? new Date(day.checkInAt) : null;
  const outAt = day.checkOutAt ? new Date(day.checkOutAt) : null;
  const onLeave = day.status === "paid_leave" || day.status === "unpaid_leave";
  const dayOff = day.kind !== "working";
  const canIn = !inAt && !onLeave && window_ === "open" && (!dayOff || s.allowExtraDay);
  const missed = !inAt && !dayOff && window_ === "closed" && (day.status === "pending" || day.status === "absent");

  const doClockIn = (photo: File | null) => {
    setGuess({ checkInAt: now.toISOString(), status: classifyCheckIn(now, day.kind, s).status });
    navigator.vibrate?.(12);
    act(clockIn, {
      onOk: (d) => {
        setGuess({ checkInAt: d.checkInAt, status: d.status });
        router.refresh();
        void addExtras(photo);
      },
      onFail: () => setGuess(null),
    });
  };
  // The time is already saved, so a slow GPS or upload costs nothing and a failure is not an error.
  const addExtras = async (photo: File | null) => {
    try {
      const [geo, up] = await Promise.all([s.locationCapture ? locate() : null, photo ? uploadPhoto(photo, "selfie") : null]);
      const selfieFileId = up?.ok ? up.data.id : null;
      if (geo || selfieFileId) await attachToCheckIn({ geo, selfieFileId });
    } catch {
      // the check-in stands without them
    }
  };
  const doClockOut = () => {
    setGuess({ ...guess, checkOutAt: now.toISOString(), autoOut: false });
    act(clockOut, { onOk: () => router.refresh(), onFail: () => setGuess(null) });
  };

  const line = inAt
    ? null
    : onLeave
      ? t("home.onLeave")
      : dayOff
        ? day.holiday ? t("home.holidayToday", { name: day.holiday }) : t("home.dayOff")
        : window_ === "before"
          ? t("home.opensIn", { time: countdown(hmToSeconds(s.checkInOpen) - secs) })
          : window_ === "open"
            ? t("home.closesIn", { time: countdown(hmToSeconds(s.checkInClose) - secs) })
            : t("home.closed", { time: formatHM(s.checkInClose) });

  return (
    <HighlightCard className="flex flex-col gap-4 md:flex-row md:items-center md:gap-10 md:p-8">
      <div className="relative mx-auto w-full max-w-[340px] shrink-0 md:mx-0">
        <DayDial times={s} seconds={secs} inAt={inAt ? istSeconds(inAt) : null} />
        <div className="absolute inset-x-0 bottom-0 text-center">
          <p className="tnum text-[42px] leading-none font-semibold tracking-tight" suppressHydrationWarning>{formatTime(now, locale)}</p>
          <p className="mt-1.5 text-sm text-on-accent-muted">
            {inAt ? `${t("home.worked")} ` : ""}
            <span className="tnum font-medium" suppressHydrationWarning>{inAt ? formatDuration((outAt && !day.autoOut ? outAt : now).getTime() - inAt.getTime()) : t("home.onTimeUntil", { time: formatHM(s.onTimeUntil) })}</span>
          </p>
        </div>
      </div>

      <div className="min-w-0 flex-1" aria-live="polite">
        {inAt ? (
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex size-12 shrink-0 animate-rise items-center justify-center rounded-full bg-on-accent text-accent"><Check className="size-6" strokeWidth={2.6} /></span>
              <div className="min-w-0">
                <p className="text-lg leading-tight font-semibold">{busy && !props.day.checkInAt ? t("home.clockingIn") : t(`status.${day.status}`)}</p>
                <p className="tnum text-on-accent-muted">{t("home.inSince", { time: formatTime(inAt, locale) })}{outAt && !day.autoOut && <><br />{t("home.outAt", { time: formatTime(outAt, locale) })}</>}</p>
              </div>
            </div>
            {s.clockOutEnabled && (!outAt || day.autoOut) && <Button onClick={doClockOut} disabled={busy} className="bg-on-accent text-white"><LogOut /> {t("home.clockOut")}</Button>}
          </div>
        ) : (
          <>
            <p className="mb-3 text-center text-lg leading-snug font-semibold md:text-left md:text-[26px] md:tracking-tight"><span className="tnum" suppressHydrationWarning>{line}</span></p>
            {canIn && (
              <>
                <Button size="lg" block onClick={() => (s.selfieAtCheckIn ? selfie.current?.click() : doClockIn(null))} className="h-16 bg-on-accent text-lg text-white">
                  {s.selfieAtCheckIn && <Camera />} {t("home.clockIn")}
                </Button>
                <input ref={selfie} type="file" accept="image/*" capture="user" className="hidden" aria-label={t("home.selfie")} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) doClockIn(f); }} />
                {s.selfieAtCheckIn && <button type="button" onClick={() => doClockIn(null)} className="mt-1 min-h-11 w-full font-medium underline underline-offset-4 md:w-auto">{t("home.selfieSkip")}</button>}
                <p className="mt-3 text-center text-[13px] text-on-accent-muted md:text-left">{dayOff ? t("home.dayOffWork") : s.selfieAtCheckIn ? t("home.selfie") : s.locationCapture ? t("home.locationNote") : null}</p>
              </>
            )}
            {missed && request && <p className="text-center md:text-left"><span className="font-semibold">{request.status === "rejected" ? t("home.requestRejected") : t("home.requestSent")}</span> {request.status === "pending" ? t("home.requestWaiting") : request.note}</p>}
            {missed && !request && secs < hmToSeconds(s.reportCutoff) && (
              <Sheet
                open={asking}
                onOpenChange={setAsking}
                title={t("home.missed")}
                description={t("home.missedHint", { time: formatHM(s.reportCutoff) })}
                trigger={<Button size="lg" block className="bg-on-accent text-white">{t("home.askAdmin")}</Button>}
              >
                <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); act(() => requestRegularisation({ reason }), { success: t("home.requestSent"), onOk: () => { setAsking(false); router.refresh(); } }); }}>
                  <Field label={t("home.reason")} hint={t("home.reasonHint")}>{(p) => <Textarea {...p} required minLength={5} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
                  <Button type="submit" size="lg" block busy={busy}>{t("home.send")}</Button>
                </form>
              </Sheet>
            )}
          </>
        )}
      </div>
    </HighlightCard>
  );
}

/** The report's countdown, ticking from the server's clock. */
export function ReportCountdown({ serverNow, cutoff }: { serverNow: string; cutoff: string }) {
  const t = useT();
  const now = useNow(serverNow);
  const left = hmToSeconds(cutoff) - istSeconds(now);
  const over = left <= 0 || istDate(now) !== istDate(new Date(serverNow));
  return <span className="tnum" suppressHydrationWarning>{over ? t("home.reportLocked", { time: formatHM(cutoff) }) : t("home.reportLocksIn", { time: countdown(left) })}</span>;
}
