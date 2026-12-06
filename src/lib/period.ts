import {
  addDays, addMonths, addWeeks, addYears, endOfMonth, endOfWeek, endOfYear, format, parseISO,
  startOfMonth, startOfWeek, startOfYear, differenceInCalendarDays, subDays,
} from "date-fns";
import type { Period } from "./types";

export const iso = (d: Date) => format(d, "yyyy-MM-dd");
export const today = () => iso(new Date());
const W = { weekStartsOn: 1 as const };

export function periodStart(period: Period, d: Date = new Date()): Date {
  if (period === "year") return startOfYear(d);
  if (period === "month") return startOfMonth(d);
  return startOfWeek(d, W);
}
export function periodEnd(period: Period, start: Date): Date {
  if (period === "year") return endOfYear(start);
  if (period === "month") return endOfMonth(start);
  return endOfWeek(start, W);
}
export function shiftPeriod(period: Period, start: Date, n: number): Date {
  if (period === "year") return addYears(start, n);
  if (period === "month") return addMonths(start, n);
  return addWeeks(start, n);
}
export function periodRange(period: Period, start: string | Date) {
  const s = typeof start === "string" ? parseISO(start) : start;
  return { from: iso(s), to: iso(periodEnd(period, s)) };
}
export function periodLabel(period: Period, start: string | Date) {
  const s = typeof start === "string" ? parseISO(start) : start;
  if (period === "year") return format(s, "yyyy");
  if (period === "month") return format(s, "MMMM yyyy");
  return `Week of ${format(s, "d MMM")} – ${format(periodEnd("week", s), "d MMM yyyy")}`;
}
/** Fraction of the period elapsed as of today (0..1). */
export function elapsedFraction(period: Period, start: string) {
  const s = parseISO(start);
  const e = periodEnd(period, s);
  const total = differenceInCalendarDays(e, s) + 1;
  const done = differenceInCalendarDays(new Date(), s) + 1;
  return Math.min(1, Math.max(0, done / total));
}
export const inRange = (d: string | null | undefined, from: string, to: string) => !!d && d >= from && d <= to;

// ── Date range filter presets used across modules ──
export type RangePreset = "today" | "yesterday" | "7d" | "30d" | "week" | "month" | "last_month" | "year" | "all" | "custom";
export const RANGE_LABELS: Record<RangePreset, string> = {
  today: "Today", yesterday: "Yesterday", "7d": "Last 7 days", "30d": "Last 30 days", week: "This week", month: "This month",
  last_month: "Last month", year: "This year", all: "All time", custom: "Custom",
};
export function presetRange(p: RangePreset): { from: string; to: string } {
  const now = new Date();
  switch (p) {
    case "today": return { from: iso(now), to: iso(now) };
    case "yesterday": return { from: iso(subDays(now, 1)), to: iso(subDays(now, 1)) };
    case "7d": return { from: iso(subDays(now, 6)), to: iso(now) };
    case "30d": return { from: iso(subDays(now, 29)), to: iso(now) };
    case "week": return periodRange("week", periodStart("week"));
    case "month": return periodRange("month", periodStart("month"));
    case "last_month": return periodRange("month", addMonths(startOfMonth(now), -1));
    case "year": return periodRange("year", periodStart("year"));
    default: return { from: "1900-01-01", to: "2999-12-31" };
  }
}
export function daysBetween(from: string, to: string) {
  const s = parseISO(from), e = parseISO(to);
  const out: string[] = [];
  for (let d = s; d <= e && out.length < 1000; d = addDays(d, 1)) out.push(iso(d));
  return out;
}
