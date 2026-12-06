import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { BACKEND, getSupabase } from "./supabase";
import { artifactDb } from "./artifactDb";
import { mcpDb } from "./mcpSupabase";

// Hosted page adapters share one shape; the plain Supabase client is used otherwise.
const hosted = BACKEND === "artifact" ? artifactDb : BACKEND === "artifact-supabase" ? mcpDb : null;
import type { Transfer, Topup, Autopay, AutopayRun, ExpenseCategory, MealPlanItem, PlanCheck, PlanSettings, WeeklyReview, PaymentMethod, Expense, Goal, HealthLog, Loan, LoanTxn, Meal, Task } from "./types";

type Row = { id: string };

export interface Store<T extends Row> {
  rows: T[];
  loading: boolean;
  reload: () => Promise<void>;
  insert: (row: Partial<T>) => Promise<T | null>;
  update: (id: string, patch: Partial<T>) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
  /** Insert several rows at once (one request on Supabase). */
  insertMany: (rows: Partial<T>[]) => Promise<boolean>;
  /** Insert-or-update keyed on one column (plus the user). */
  upsert: (row: Partial<T>, onConflict: string) => Promise<T | null>;
}

const NUMERIC = new Set([
  "amount", "target", "current_manual", "principal", "interest_rate", "emi", "calories", "protein", "carbs", "fat",
  "balance", "credit_limit", "day_of_month", "weight", "sleep_hours", "water_liters", "position", "kcal", "waist", "walking_min", "day",
]);
function normalise<T>(r: Record<string, unknown>): T {
  for (const k of Object.keys(r)) if (NUMERIC.has(k) && r[k] != null) r[k] = Number(r[k]);
  return r as T;
}

// Column defaults the Supabase schema applies server-side; mirrored for the artifact backend.
const DEFAULTS: Record<string, Record<string, unknown>> = {
  tasks: { status: "todo", priority: "medium", tags: [], position: 0, completed_at: null, goal_id: null, due_date: null, description: null },
  loans: { direction: "borrowed", interest_rate: 0, status: "active", emi: null, due_date: null, notes: null },
  loan_transactions: { kind: "payment", note: null },
  meals: { meal_type: "lunch", quantity: null, calories: 0, protein: 0, carbs: 0, fat: 0 },
  goals: { direction: "at_least", current_manual: null, category: null, unit: null, notes: null },
  expenses: { payment_method: null, payment_method_id: null, payment_type: null, spent_time: null, note: null },
  payment_methods: { kind: "credit_card", bank_name: null, card_name: null, last4: null, is_active: true, color: null, balance: null, balance_as_of: null, credit_limit: null, linked_id: null },
  expense_categories: { color: null, position: 0 },
  autopays: { method_id: null, category: null, is_active: true },
  autopay_runs: { expense_id: null },
  account_topups: { note: null },
  account_transfers: { note: null },
  health_logs: {},
  meal_plan_items: { image: null, kcal: 0, protein: 0 },
  plan_checks: {},
  weekly_reviews: { weight: null, waist: null, walking_min: null, status: null, notes: null },
  plan_settings: { goals: [] },
};

// Postgres trigger equivalent: stamp completed_at when a task enters / leaves "done".
function withCompletion<T>(table: string, prev: Partial<T> | undefined, next: Partial<T>): Partial<T> {
  if (table !== "tasks" || !("status" in next)) return next;
  const p = prev as { status?: string } | undefined, n = next as { status?: string };
  if (n.status === "done" && p?.status !== "done") return { ...next, completed_at: new Date().toISOString() };
  if (n.status !== "done") return { ...next, completed_at: null };
  return next;
}

const byKey = (k: string, asc: boolean) => (a: Record<string, unknown>, b: Record<string, unknown>) => {
  const x = a[k] as string | number, y = b[k] as string | number;
  const c = x == null ? 1 : y == null ? -1 : x < y ? -1 : x > y ? 1 : 0;
  return asc ? c : -c;
};

function useTableStore<T extends Row>(table: string, orderBy: string, ascending = false): Store<T> {
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;

  const reload = useCallback(async () => {
    setLoading(true);
    if (hosted) {
      const { data, error } = await hosted.list(table);
      if (error) toast.error(error, { id: "storage" });
      setRows(data.map((r) => normalise<T>(r)).sort(byKey(orderBy, ascending) as never));
      setLoading(false);
      return;
    }
    const all: T[] = [];
    const PAGE = 1000;
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await getSupabase().from(table).select("*").order(orderBy, { ascending }).range(from, from + PAGE - 1);
      if (error) { toast.error(`${table}: ${error.message}`); break; }
      all.push(...(data ?? []).map((r) => normalise<T>(r)));
      if (!data || data.length < PAGE) break;
    }
    setRows(all);
    setLoading(false);
  }, [table, orderBy, ascending]);

  useEffect(() => { void reload(); }, [reload]);

  const inflight = useRef(new Map<string, Promise<T | null>>());
  const doInsert = useCallback(async (input: Partial<T>) => {
    const row = withCompletion<T>(table, undefined, input);
    let res: { data: Record<string, unknown> | null; error: string | null };
    if (hosted) res = await hosted.insert(table, (BACKEND === "artifact" ? { ...DEFAULTS[table], ...row } : row) as Record<string, unknown>);
    else {
      const { data, error } = await getSupabase().from(table).insert(row as never).select().single();
      res = { data, error: error?.message ?? null };
    }
    if (res.error || !res.data) { toast.error(res.error ?? "Could not save"); return null; }
    const r = normalise<T>(res.data);
    setRows((p) => [r, ...p]);
    return r;
  }, [table]);

  // Safety net: an identical insert that is still in flight (double click, key repeat) is saved only once.
  const insert = useCallback((input: Partial<T>) => {
    const key = JSON.stringify(input);
    const hit = inflight.current.get(key);
    if (hit) return hit;
    const p = doInsert(input).finally(() => inflight.current.delete(key));
    inflight.current.set(key, p);
    return p;
  }, [doInsert]);

  const update = useCallback(async (id: string, input: Partial<T>) => {
    const prev = rowsRef.current.find((r) => r.id === id);
    const patch = withCompletion<T>(table, prev, input);
    setRows((p) => p.map((r) => (r.id === id ? { ...r, ...patch } : r))); // optimistic
    if (hosted) {
      const { error } = await hosted.update(table, id, patch as Record<string, unknown>);
      if (error) { toast.error(error); void reload(); return false; }
      return true;
    }
    const { data, error } = await getSupabase().from(table).update(patch as never).eq("id", id).select().single();
    if (error) { toast.error(error.message); void reload(); return false; }
    const r = normalise<T>(data);
    setRows((p) => p.map((x) => (x.id === id ? r : x)));
    return true;
  }, [table, reload]);

  const remove = useCallback(async (id: string) => {
    const prev = rowsRef.current;
    setRows((p) => p.filter((r) => r.id !== id));
    const error = hosted
      ? (await hosted.remove(table, id)).error
      : (await getSupabase().from(table).delete().eq("id", id)).error?.message ?? null;
    if (error) { toast.error(error); setRows(prev); return false; }
    return true;
  }, [table]);

  const insertMany = useCallback(async (inputs: Partial<T>[]) => {
    if (!inputs.length) return true;
    if (hosted) {
      for (const r of inputs) {
        const res = await hosted.insert(table, (BACKEND === "artifact" ? { ...DEFAULTS[table], ...r } : r) as Record<string, unknown>);
        if (res.error) { toast.error(res.error); void reload(); return false; }
      }
    } else {
      const { error } = await getSupabase().from(table).insert(inputs as never);
      if (error) { toast.error(error.message); return false; }
    }
    await reload();
    return true;
  }, [table, reload]);

  const upsert = useCallback(async (row: Partial<T>, onConflict: string) => {
    if (hosted) {
      const key = onConflict.split(",").map((s) => s.trim()).filter((s) => s !== "user_id");
      const hit = rowsRef.current.find((r) => key.every((k) => (r as Record<string, unknown>)[k] === (row as Record<string, unknown>)[k]));
      if (hit) { await update(hit.id, row); return { ...hit, ...row } as T; }
      return insert(row);
    }
    const { data, error } = await getSupabase().from(table).upsert(row as never, { onConflict }).select().single();
    if (error) { toast.error(error.message); return null; }
    const r = normalise<T>(data);
    setRows((p) => (p.some((x) => x.id === r.id) ? p.map((x) => (x.id === r.id ? r : x)) : [r, ...p]));
    return r;
  }, [table, insert, update]);

  return { rows, loading, reload, insert, insertMany, update, remove, upsert };
}

interface DataCtx {
  goals: Store<Goal>;
  expenses: Store<Expense>;
  methods: Store<PaymentMethod>;
  categories: Store<ExpenseCategory>;
  autopays: Store<Autopay>;
  runs: Store<AutopayRun>;
  topups: Store<Topup>;
  transfers: Store<Transfer>;
  planItems: Store<MealPlanItem>;
  checks: Store<PlanCheck>;
  reviews: Store<WeeklyReview>;
  planSettings: Store<PlanSettings>;
  tasks: Store<Task>;
  loans: Store<Loan>;
  txns: Store<LoanTxn>;
  meals: Store<Meal>;
  health: Store<HealthLog>;
}
const Ctx = createContext<DataCtx | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const goals = useTableStore<Goal>("goals", "created_at", true);
  const rawExpenses = useTableStore<Expense>("expenses", "spent_on");
  const expenses = rawExpenses;
  const rawMethods = useTableStore<PaymentMethod>("payment_methods", "created_at", true);
  const categories = useTableStore<ExpenseCategory>("expense_categories", "position", true);
  const rawAutopays = useTableStore<Autopay>("autopays", "created_at", true);
  const runs = useTableStore<AutopayRun>("autopay_runs", "due_date");
  const topups = useTableStore<Topup>("account_topups", "added_on");
  const transfers = useTableStore<Transfer>("account_transfers", "transfer_date");
  const planItems = useTableStore<MealPlanItem>("meal_plan_items", "day", true);
  const checks = useTableStore<PlanCheck>("plan_checks", "check_date");
  const reviews = useTableStore<WeeklyReview>("weekly_reviews", "week_start");
  const planSettings = useTableStore<PlanSettings>("plan_settings", "created_at", true);
  const tasks = useTableStore<Task>("tasks", "position", true);
  const rawLoans = useTableStore<Loan>("loans", "start_date");
  const txns = useTableStore<LoanTxn>("loan_transactions", "txn_date");
  const meals = useTableStore<Meal>("meals", "eaten_on");
  const health = useTableStore<HealthLog>("health_logs", "log_date");

  // Foreign-key behaviour the database gives us on Supabase; done by hand for the artifact store.
  const loans: Store<Loan> = {
    ...rawLoans,
    remove: async (id) => {
      const ok = await rawLoans.remove(id);
      if (ok && BACKEND === "artifact") for (const t of txns.rows.filter((x) => x.loan_id === id)) await txns.remove(t.id);
      else if (ok) void txns.reload();
      return ok;
    },
  };
  const goalsStore: Store<Goal> = {
    ...goals,
    remove: async (id) => {
      const ok = await goals.remove(id);
      if (ok && BACKEND === "artifact") for (const t of tasks.rows.filter((x) => x.goal_id === id)) await tasks.update(t.id, { goal_id: null });
      else if (ok) void tasks.reload();
      return ok;
    },
  };
  // Deleting a method keeps old expenses (their text label stays); only the link is cleared.
  const methods: Store<PaymentMethod> = {
    ...rawMethods,
    remove: async (id) => {
      const ok = await rawMethods.remove(id);
      if (ok && BACKEND === "artifact") for (const e of rawExpenses.rows.filter((x) => x.payment_method_id === id)) await rawExpenses.update(e.id, { payment_method_id: null });
      else if (ok) { void rawExpenses.reload(); void rawAutopays.reload(); }
      return ok;
    },
  };
  const autopays: Store<Autopay> = {
    ...rawAutopays,
    remove: async (id) => {
      const ok = await rawAutopays.remove(id);
      if (ok && BACKEND === "artifact") for (const r of runs.rows.filter((x) => x.autopay_id === id)) await runs.remove(r.id);
      else if (ok) void runs.reload();
      return ok;
    },
  };
  const value = useMemo(
    () => ({ goals: goalsStore, expenses, methods, categories, autopays, runs, topups, transfers, planItems, checks, reviews, planSettings, tasks, loans, txns, meals, health }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [goals, expenses, rawMethods, categories, rawAutopays, runs, topups, transfers, planItems, checks, reviews, planSettings, tasks, rawLoans, txns, meals, health]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useData() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useData must be used inside DataProvider");
  return c;
}
