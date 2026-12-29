import type { ViewStatus } from "@/domain/attendance";

export type Tone = "green" | "amber" | "orange" | "red" | "blue" | "violet" | "teal" | "grey";
export const STATUS_TONE: Record<ViewStatus, Tone> = {
  present: "green", late: "amber", half_day: "orange", absent: "red", paid_leave: "blue", unpaid_leave: "blue", holiday: "violet", week_off: "grey", extra_day: "teal", pending: "grey", upcoming: "grey", none: "grey",
};
export const STATUS_LABEL: Record<ViewStatus, string> = {
  present: "Present", late: "Late", half_day: "Half day", absent: "Absent", paid_leave: "Paid leave", unpaid_leave: "Unpaid leave", holiday: "Holiday", week_off: "Week off", extra_day: "Extra day", pending: "Not marked", upcoming: "Upcoming", none: "Not employed",
};
/** Letter codes keep the month grid readable without relying on colour. */
export const STATUS_CODE: Record<ViewStatus, string> = {
  present: "P", late: "L", half_day: "½", absent: "A", paid_leave: "PL", unpaid_leave: "UL", holiday: "H", week_off: "·", extra_day: "E", pending: "?", upcoming: "", none: "",
};
export const TONE_SOFT: Record<Tone, string> = {
  green: "bg-green-soft text-green-text", amber: "bg-amber-soft text-amber-text", orange: "bg-orange-soft text-orange-text", red: "bg-red-soft text-red-text", blue: "bg-blue-soft text-blue-text", violet: "bg-violet-soft text-violet-text", teal: "bg-teal-soft text-teal-text", grey: "bg-grey-soft text-grey-text",
};
export const TONE_SOLID: Record<Tone, string> = { green: "bg-green", amber: "bg-amber", orange: "bg-orange", red: "bg-red", blue: "bg-blue", violet: "bg-violet", teal: "bg-teal", grey: "bg-grey" };
