import type { DateStr } from "./time";

/** Suggestions only. Lunar dates can move by a day by region or moon sighting, so an admin reviews the list first. */
export interface SuggestedHoliday {
  date: DateStr;
  name: string;
  tentative?: boolean;
}

const fixed = (y: number): SuggestedHoliday[] => [
  { date: `${y}-01-26`, name: "Republic Day" },
  { date: `${y}-08-15`, name: "Independence Day" },
  { date: `${y}-10-02`, name: "Gandhi Jayanti" },
  { date: `${y}-12-25`, name: "Christmas" },
];

const moving: Record<number, [string, string][]> = {
  2026: [["02-15", "Maha Shivratri"], ["03-04", "Holi"], ["03-21", "Eid al-Fitr"], ["03-26", "Ram Navami"], ["03-31", "Mahavir Jayanti"], ["04-03", "Good Friday"], ["05-01", "Buddha Purnima"], ["05-27", "Eid al-Adha"], ["06-26", "Muharram"], ["08-28", "Raksha Bandhan"], ["09-04", "Janmashtami"], ["09-14", "Ganesh Chaturthi"], ["10-20", "Dussehra"], ["11-08", "Diwali"], ["11-11", "Bhai Dooj"], ["11-24", "Guru Nanak Jayanti"]],
  2027: [["03-06", "Maha Shivratri"], ["03-10", "Eid al-Fitr"], ["03-22", "Holi"], ["03-26", "Good Friday"], ["04-15", "Ram Navami"], ["04-19", "Mahavir Jayanti"], ["05-17", "Eid al-Adha"], ["05-20", "Buddha Purnima"], ["06-16", "Muharram"], ["08-17", "Raksha Bandhan"], ["08-25", "Janmashtami"], ["09-04", "Ganesh Chaturthi"], ["10-09", "Dussehra"], ["10-29", "Diwali"], ["10-31", "Bhai Dooj"], ["11-14", "Guru Nanak Jayanti"]],
};

export function suggestedHolidays(year: number): SuggestedHoliday[] {
  return [...fixed(year), ...(moving[year] ?? []).map(([d, name]) => ({ date: `${year}-${d}`, name, tentative: true }))].sort((a, b) => a.date.localeCompare(b.date));
}
export const hasMovingHolidays = (year: number) => year in moving;
