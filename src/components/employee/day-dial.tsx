import { hmToSeconds } from "@/domain/time";

export interface DialTimes { checkInOpen: string; onTimeUntil: string; checkInClose: string; reportCutoff: string }

const R = 150, CX = 180, CY = 172;
const point = (f: number, r = R) => {
  const a = Math.PI * (1 - f);
  return [CX + r * Math.cos(a), CY - r * Math.sin(a)] as const;
};
const arc = (a: number, b: number) => {
  const [x1, y1] = point(a), [x2, y2] = point(b);
  return `M${x1.toFixed(1)} ${y1.toFixed(1)}A${R} ${R} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
};

/**
 * The day as the sun sees it: solid while you are on time, hatched while late, thin until
 * reports lock. The sun marks now; the notch marks when you clocked in.
 */
export function DayDial({ times: s, seconds, inAt }: { times: DialTimes; seconds: number; inAt: number | null }) {
  const start = hmToSeconds(s.checkInOpen), end = hmToSeconds(s.reportCutoff);
  const f = (sec: number) => Math.min(1, Math.max(0, (sec - start) / (end - start)));
  const onTime = f(hmToSeconds(s.onTimeUntil)), close = f(hmToSeconds(s.checkInClose));
  const [sx, sy] = point(f(seconds));
  const gap = 0.012;
  return (
    <svg viewBox="0 0 360 186" aria-hidden className="w-full">
      <path d={arc(0, onTime - gap)} fill="none" stroke="currentColor" strokeWidth="16" strokeLinecap="round" />
      <path d={arc(onTime + gap, close - gap)} fill="none" stroke="currentColor" strokeWidth="16" strokeDasharray="3 5" />
      <path d={arc(close + gap, 1)} fill="none" stroke="currentColor" strokeOpacity=".28" strokeWidth="5" strokeLinecap="round" />
      {inAt !== null && (() => {
        const [x1, y1] = point(f(inAt), R - 17), [x2, y2] = point(f(inAt), R + 17);
        return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--on-accent)" strokeWidth="5" strokeLinecap="round" />;
      })()}
      <circle cx={sx} cy={sy} r="13" fill="#fff" stroke="currentColor" strokeWidth="5.5" />
    </svg>
  );
}
