import { parseISO } from "date-fns";
import { elapsedFraction, inRange, periodRange } from "./period";
import { summarise } from "./debt";
import type { Domain, Expense, Goal, HealthLog, Loan, LoanTxn, Meal, Task } from "./types";

export interface AllData {
  expenses: Expense[]; tasks: Task[]; loans: Loan[]; txns: LoanTxn[]; meals: Meal[]; health: HealthLog[];
}

interface MetricDef {
  label: string;
  domain: Domain;
  direction: "at_least" | "at_most";
  unit: string;
  cumulative: boolean;        // grows through the period → pace tracking makes sense
  needsCategory?: boolean;
  compute: (d: AllData, from: string, to: string, g: Goal) => number;
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

function dailyMealTotals(meals: Meal[], from: string, to: string, key: "calories" | "protein") {
  const byDay = new Map<string, number>();
  for (const m of meals) if (inRange(m.eaten_on, from, to)) byDay.set(m.eaten_on, (byDay.get(m.eaten_on) ?? 0) + m[key]);
  return [...byDay.values()];
}
const healthVals = (h: HealthLog[], from: string, to: string, k: keyof HealthLog) =>
  h.filter((x) => inRange(x.log_date, from, to) && x[k] != null).map((x) => Number(x[k]));

export const METRICS: Record<string, MetricDef> = {
  spend_total: {
    label: "Total spending (budget)", domain: "expense", direction: "at_most", unit: "₹", cumulative: true,
    compute: (d, f, t) => sum(d.expenses.filter((e) => inRange(e.spent_on, f, t)).map((e) => e.amount)),
  },
  spend_category: {
    label: "Category spending (budget)", domain: "expense", direction: "at_most", unit: "₹", cumulative: true, needsCategory: true,
    compute: (d, f, t, g) =>
      sum(d.expenses.filter((e) => inRange(e.spent_on, f, t) && e.category === g.category).map((e) => e.amount)),
  },
  tasks_completed: {
    label: "Tasks completed", domain: "task", direction: "at_least", unit: "tasks", cumulative: true,
    compute: (d, f, t) => d.tasks.filter((x) => x.completed_at && inRange(x.completed_at.slice(0, 10), f, t)).length,
  },
  linked_tasks_pct: {
    label: "% of linked tasks done", domain: "task", direction: "at_least", unit: "%", cumulative: false,
    compute: (d, _f, _t, g) => {
      const linked = d.tasks.filter((x) => x.goal_id === g.id);
      return linked.length ? (linked.filter((x) => x.status === "done").length / linked.length) * 100 : 0;
    },
  },
  debt_repaid: {
    label: "Debt repaid", domain: "debt", direction: "at_least", unit: "₹", cumulative: true,
    compute: (d, f, t) => {
      const borrowed = new Set(d.loans.filter((l) => l.direction === "borrowed").map((l) => l.id));
      return sum(d.txns.filter((x) => x.kind === "payment" && borrowed.has(x.loan_id) && inRange(x.txn_date, f, t)).map((x) => x.amount));
    },
  },
  debt_outstanding: {
    label: "Outstanding debt (keep under)", domain: "debt", direction: "at_most", unit: "₹", cumulative: false,
    compute: (d) => sum(d.loans.filter((l) => l.direction === "borrowed").map((l) => summarise(l, d.txns).balance)),
  },
  avg_calories: {
    label: "Avg daily calories", domain: "diet", direction: "at_most", unit: "kcal", cumulative: false,
    compute: (d, f, t) => avg(dailyMealTotals(d.meals, f, t, "calories")),
  },
  avg_protein: {
    label: "Avg daily protein", domain: "diet", direction: "at_least", unit: "g", cumulative: false,
    compute: (d, f, t) => avg(dailyMealTotals(d.meals, f, t, "protein")),
  },
  avg_water: {
    label: "Avg daily water", domain: "diet", direction: "at_least", unit: "L", cumulative: false,
    compute: (d, f, t) => avg(healthVals(d.health, f, t, "water_liters")),
  },
  avg_steps: {
    label: "Avg daily steps", domain: "health", direction: "at_least", unit: "steps", cumulative: false,
    compute: (d, f, t) => avg(healthVals(d.health, f, t, "steps")),
  },
  workout_minutes: {
    label: "Workout minutes (total)", domain: "health", direction: "at_least", unit: "min", cumulative: true,
    compute: (d, f, t) => sum(healthVals(d.health, f, t, "workout_minutes")),
  },
  workout_days: {
    label: "Workout days", domain: "health", direction: "at_least", unit: "days", cumulative: true,
    compute: (d, f, t) => healthVals(d.health, f, t, "workout_minutes").filter((m) => m > 0).length,
  },
  avg_sleep: {
    label: "Avg sleep", domain: "health", direction: "at_least", unit: "hrs", cumulative: false,
    compute: (d, f, t) => avg(healthVals(d.health, f, t, "sleep_hours")),
  },
  weight: {
    label: "Body weight (latest)", domain: "health", direction: "at_most", unit: "kg", cumulative: false,
    compute: (d, _f, t) => {
      const w = d.health.filter((x) => x.weight != null && x.log_date <= t).sort((a, b) => b.log_date.localeCompare(a.log_date));
      return w[0]?.weight ?? 0;
    },
  },
  manual: {
    label: "Manual (update yourself)", domain: "custom", direction: "at_least", unit: "", cumulative: false,
    compute: (_d, _f, _t, g) => g.current_manual ?? 0,
  },
};

export const metricsFor = (domain: Domain) =>
  Object.entries(METRICS).filter(([k, m]) => m.domain === domain || k === "manual");

export type GoalState = "achieved" | "on_track" | "behind" | "over_pace" | "over" | "no_data";
export interface GoalProgress {
  current: number;
  pct: number;          // 0..∞ ; for at_most this is "% of limit used"
  state: GoalState;
  expected?: number;    // where a cumulative goal should be by now
  finished: boolean;    // period over
}

export function goalProgress(g: Goal, d: AllData): GoalProgress {
  const def = METRICS[g.metric] ?? METRICS.manual;
  const { from, to } = periodRange(g.period, g.period_start);
  const current = def.compute(d, from, to, g);
  const pct = g.target ? (current / g.target) * 100 : 0;
  const frac = elapsedFraction(g.period, g.period_start);
  const finished = parseISO(to) < new Date(new Date().toDateString());
  const notStarted = parseISO(from) > new Date();
  let state: GoalState;
  let expected: number | undefined;

  if (g.direction === "at_most") {
    if (current === 0 && !def.cumulative) state = "no_data";
    else if (current > g.target) state = "over";
    else if (def.cumulative && !finished) {
      expected = g.target * frac;
      state = current <= expected * 1.05 ? "on_track" : "over_pace";
    } else state = finished || !def.cumulative ? "achieved" : "on_track";
  } else {
    if (current >= g.target) state = "achieved";
    else if (notStarted) state = "on_track";
    else if (def.cumulative && !finished) {
      expected = g.target * frac;
      state = current >= expected * 0.95 ? "on_track" : "behind";
    } else state = current === 0 ? "no_data" : "behind";
  }
  return { current, pct, state, expected, finished };
}

export const STATE_LABEL: Record<GoalState, string> = {
  achieved: "Achieved", on_track: "On track", behind: "Behind", over_pace: "Over pace", over: "Over target", no_data: "No data",
};
