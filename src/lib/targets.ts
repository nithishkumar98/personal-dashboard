import { periodStart, iso } from "./period";
import type { Goal } from "./types";

/** Picks the most specific *current* goal for a metric (week → month → year). */
export function currentTarget(goals: Goal[], metric: string, fallback: number) {
  for (const p of ["week", "month", "year"] as const) {
    const g = goals.find((x) => x.metric === metric && x.period === p && x.period_start === iso(periodStart(p)));
    if (g) return { value: g.target, fromGoal: true };
  }
  return { value: fallback, fromGoal: false };
}
