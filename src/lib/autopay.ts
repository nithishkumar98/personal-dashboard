import { addMonths, endOfMonth, format, parseISO, startOfMonth } from "date-fns";
import { useMemo } from "react";
import { useData } from "./data";
import { EXPENSE_CATEGORIES, type Transfer, type Topup, type Autopay, type AutopayRun, type Expense, type PaymentMethod } from "./types";
import { today } from "./period";

/** Due date of an auto-pay in a given month (day 31 falls on the last day of shorter months). */
export function dueIn(monthStart: Date, day: number): string {
  const last = endOfMonth(monthStart).getDate();
  return format(new Date(monthStart.getFullYear(), monthStart.getMonth(), Math.min(day, last)), "yyyy-MM-dd");
}

/** Every due date from the auto-pay's start through `until`. */
export function dueDates(a: Autopay, until: string): string[] {
  const out: string[] = [];
  const end = parseISO(until);
  for (let m = startOfMonth(parseISO(a.start_date)); m <= end; m = addMonths(m, 1)) {
    const d = dueIn(m, a.day_of_month);
    if (d >= a.start_date && d <= until) out.push(d);
  }
  return out;
}

export interface PendingAutopay { autopay: Autopay; due: string }
export function pendingAutopays(autopays: Autopay[], runs: AutopayRun[], until = today()): PendingAutopay[] {
  const done = new Set(runs.map((r) => `${r.autopay_id}|${r.due_date}`));
  return autopays
    .filter((a) => a.is_active)
    .flatMap((a) => dueDates(a, until).filter((d) => !done.has(`${a.id}|${d}`)).map((due) => ({ autopay: a, due })))
    .sort((x, y) => x.due.localeCompare(y.due));
}

/** Next due date after today (for the "coming up" list). */
export function nextDue(a: Autopay, from = today()): string {
  for (let m = startOfMonth(parseISO(from)), i = 0; i < 14; m = addMonths(m, 1), i++) {
    const d = dueIn(m, a.day_of_month);
    if (d > from) return d;
  }
  return from;
}

/** Account balance: the balance the user entered, minus what has been logged against it since. */
export function accountBalance(m: PaymentMethod, expenses: Expense[], all: PaymentMethod[] = [], topups: Topup[] = [], transfers: Transfer[] = []): number | null {
  if (m.balance == null) return null;
  const since = m.balance_as_of ?? "0000-00-00";
  // spending through this account itself, or through a UPI id / debit card / wallet linked to it
  const ids = new Set([m.id, ...all.filter((x) => x.linked_id === m.id).map((x) => x.id)]);
  const added = topups.filter((t) => t.method_id === m.id && t.added_on >= since).reduce((s, t) => s + t.amount, 0);
  const moved = transfers.filter((t) => t.transfer_date >= since).reduce((s, t) => s + (t.to_id === m.id ? t.amount : 0) - (t.from_id === m.id ? t.amount : 0), 0);
  return m.balance + added + moved - expenses.filter((e) => e.payment_method_id && ids.has(e.payment_method_id) && e.spent_on >= since).reduce((s, e) => s + e.amount, 0);
}

export function useCategories() {
  const { categories, expenses } = useData();
  return useMemo(() => {
    const configured = categories.rows.map((c) => c.name);
    const base = configured.length ? configured : EXPENSE_CATEGORIES;
    const extra = [...new Set(expenses.rows.map((e) => e.category))].filter((c) => !base.includes(c)).sort();
    return { list: [...base, ...extra], configured: configured.length > 0, color: new Map(categories.rows.map((c) => [c.name, c.color])) };
  }, [categories.rows, expenses.rows]);
}
