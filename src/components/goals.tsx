import { useEffect, useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { CheckCircle2, AlertTriangle, Clock, Minus, Pencil, Plus, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { DeleteButton, Empty, Field, useBusy } from "@/components/common";
import { useData } from "@/lib/data";
import { METRICS, STATE_LABEL, goalProgress, metricsFor, type AllData, type GoalState } from "@/lib/goals";
import { iso, periodLabel, periodStart } from "@/lib/period";
import { useCategories } from "@/lib/autopay";
import { type Domain, type Goal, type Period } from "@/lib/types";
import { cn, money, num } from "@/lib/utils";

export const DOMAIN_LABEL: Record<Domain, string> = {
  expense: "Expenses", task: "Tasks", debt: "Debt", diet: "Diet", health: "Health", custom: "Personal",
};
export const PERIOD_LABEL: Record<Period, string> = { year: "Yearly", month: "Monthly", week: "Weekly" };

export function useAllData(): AllData {
  const { expenses, tasks, loans, txns, meals, health } = useData();
  return useMemo(
    () => ({ expenses: expenses.rows, tasks: tasks.rows, loans: loans.rows, txns: txns.rows, meals: meals.rows, health: health.rows }),
    [expenses.rows, tasks.rows, loans.rows, txns.rows, meals.rows, health.rows]
  );
}

export function fmtGoalValue(g: Pick<Goal, "metric" | "unit">, v: number) {
  const unit = g.unit || METRICS[g.metric]?.unit || "";
  if (unit === "₹") return money(v);
  if (unit === "%") return `${num(v)}%`;
  const d = ["kg", "L", "hrs"].includes(unit) ? 1 : 0;
  return `${num(v, d)} ${unit}`.trim();
}

const STATE_STYLE: Record<GoalState, { variant: "success" | "warning" | "destructive" | "secondary"; icon: JSX.Element; bar: string }> = {
  achieved: { variant: "success", icon: <CheckCircle2 className="h-3 w-3" />, bar: "bg-emerald-600" },
  on_track: { variant: "secondary", icon: <TrendingUp className="h-3 w-3" />, bar: "bg-[var(--series-1)]" },
  behind: { variant: "warning", icon: <Clock className="h-3 w-3" />, bar: "bg-amber-500" },
  over_pace: { variant: "warning", icon: <Clock className="h-3 w-3" />, bar: "bg-amber-500" },
  over: { variant: "destructive", icon: <AlertTriangle className="h-3 w-3" />, bar: "bg-red-600" },
  no_data: { variant: "secondary", icon: <Minus className="h-3 w-3" />, bar: "bg-muted-foreground/40" },
};

export function GoalCard({ goal, data, onEdit, compact }: { goal: Goal; data: AllData; onEdit?: (g: Goal) => void; compact?: boolean }) {
  const p = goalProgress(goal, data);
  const s = STATE_STYLE[p.state];
  const width = Math.min(100, p.pct);
  const pace = p.expected != null && goal.target ? Math.min(100, (p.expected / goal.target) * 100) : null;
  return (
    <Card className="group transition-all hover:-translate-y-0.5 hover:shadow-lift">
      <CardContent className={cn("p-4", compact && "p-3")}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-[15px] font-semibold tracking-tight">{goal.title}</div>
            <div className="text-xs text-muted-foreground">
              {PERIOD_LABEL[goal.period]} · {METRICS[goal.metric]?.label ?? goal.metric}
              {goal.category ? ` · ${goal.category}` : ""}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Badge variant={s.variant} className="gap-1 rounded-full">{s.icon}{STATE_LABEL[p.state]}</Badge>
            {onEdit && (
              <Button size="icon" variant="ghost" className="h-7 w-7 sm:opacity-0 sm:group-hover:opacity-100" onClick={() => onEdit(goal)} aria-label="Edit goal">
                <Pencil />
              </Button>
            )}
          </div>
        </div>
        <div className="relative mt-3.5 h-2 w-full rounded-full bg-muted">
          <div className={cn("h-full origin-left animate-grow-x rounded-full", s.bar)} style={{ width: `${width}%` }} />
          {pace != null && (
            <div className="absolute -top-1 h-4 w-0.5 rounded bg-foreground/60" style={{ left: `${pace}%` }} title="Where you should be today" />
          )}
        </div>
        <div className="mt-2 flex items-baseline justify-between text-xs">
          <span className="num font-medium">
            {fmtGoalValue(goal, p.current)} <span className="text-muted-foreground">/ {fmtGoalValue(goal, goal.target)}</span>
          </span>
          <span className="tabular-nums text-muted-foreground">
            {goal.direction === "at_most" ? `${num(p.pct)}% of limit` : `${num(p.pct)}%`}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}

const blankGoal = (domain: Domain, period: Period): Partial<Goal> => {
  const metric = metricsFor(domain)[0][0];
  return {
    title: "", domain, period, period_start: iso(periodStart(period)), metric,
    direction: METRICS[metric].direction, target: 0, category: null, unit: null, notes: null, current_manual: null,
  };
};

export function GoalDialog({
  open, onOpenChange, initial, defaultDomain = "custom", defaultPeriod = "month",
}: { open: boolean; onOpenChange: (o: boolean) => void; initial?: Goal | null; defaultDomain?: Domain; defaultPeriod?: Period }) {
  const { goals } = useData();
  const expenseCats = useCategories().list;
  const [g, setG] = useState<Partial<Goal>>(blankGoal(defaultDomain, defaultPeriod));
  useEffect(() => { if (open) setG(initial ?? blankGoal(defaultDomain, defaultPeriod)); }, [open, initial, defaultDomain, defaultPeriod]);
  const set = (patch: Partial<Goal>) => setG((p) => ({ ...p, ...patch }));
  const def = METRICS[g.metric ?? "manual"];

  // Period start must align to a real period boundary
  const setPeriod = (period: Period, anchor?: string) => {
    const base = anchor ? parseISO(anchor) : new Date();
    set({ period, period_start: iso(periodStart(period, base)) });
  };

  const { busy, run } = useBusy();

  const save = (...a: Parameters<typeof saveRaw>) => run(() => saveRaw(...a));

  const saveRaw = async () => {
    if (!g.title?.trim() || !g.target) return;
    const row = { ...g, title: g.title.trim(), category: def.needsCategory ? g.category : null };
    if (initial) await goals.update(initial.id, row);
    else await goals.insert(row);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{initial ? "Edit goal" : "New goal"}</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          <Field label="Goal title">
            <Input value={g.title ?? ""} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Keep food spend under ₹8,000" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Area">
              <Select
                value={g.domain}
                onValueChange={(d) => {
                  const m = metricsFor(d as Domain)[0][0];
                  set({ domain: d as Domain, metric: m, direction: METRICS[m].direction });
                }}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(DOMAIN_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Period">
              <Select value={g.period} onValueChange={(p) => setPeriod(p as Period, g.period_start)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(PERIOD_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field label={`Which ${g.period}? (${g.period_start ? periodLabel(g.period as Period, g.period_start) : ""})`}>
            <Input type="date" value={g.period_start ?? ""} onChange={(e) => e.target.value && setPeriod(g.period as Period, e.target.value)} />
          </Field>
          <Field label="Measure">
            <Select value={g.metric} onValueChange={(m) => set({ metric: m, direction: METRICS[m].direction })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {metricsFor(g.domain as Domain).map(([k, m]) => <SelectItem key={k} value={k}>{m.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          {def.needsCategory && (
            <Field label="Category">
              <Select value={g.category ?? ""} onValueChange={(c) => set({ category: c })}>
                <SelectTrigger><SelectValue placeholder="Choose category" /></SelectTrigger>
                <SelectContent>{expenseCats.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Rule">
              <Select value={g.direction} onValueChange={(d) => set({ direction: d as Goal["direction"] })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="at_least">Reach at least</SelectItem>
                  <SelectItem value="at_most">Stay at or under</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label={`Target ${def.unit ? `(${def.unit})` : ""}`}>
              <Input type="number" inputMode="decimal" value={g.target || ""} onChange={(e) => set({ target: Number(e.target.value) })} />
            </Field>
          </div>
          {g.metric === "manual" && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Current value">
                <Input type="number" value={g.current_manual ?? ""} onChange={(e) => set({ current_manual: e.target.value === "" ? null : Number(e.target.value) })} />
              </Field>
              <Field label="Unit">
                <Input value={g.unit ?? ""} onChange={(e) => set({ unit: e.target.value || null })} placeholder="books, km, ₹…" />
              </Field>
            </div>
          )}
          <Field label="Notes">
            <Textarea rows={2} value={g.notes ?? ""} onChange={(e) => set({ notes: e.target.value || null })} />
          </Field>
        </div>
        <DialogFooter className="items-center gap-2">
          {initial && (
            <div className="mr-auto"><DeleteButton onConfirm={async () => { await goals.remove(initial.id); onOpenChange(false); }} /></div>
          )}
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save} disabled={busy || (!g.title?.trim() || !g.target)}>Save goal</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Current week / month / year goals for one area — shown at the top of every module. */
export function GoalStrip({ domain }: { domain: Domain }) {
  const { goals } = useData();
  const data = useAllData();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const current = useMemo(() => {
    const starts: Record<Period, string> = {
      week: iso(periodStart("week")), month: iso(periodStart("month")), year: iso(periodStart("year")),
    };
    const order: Period[] = ["week", "month", "year"];
    return goals.rows
      .filter((g) => g.domain === domain && g.period_start === starts[g.period])
      .sort((a, b) => order.indexOf(a.period) - order.indexOf(b.period));
  }, [goals.rows, domain]);

  return (
    <div className="mb-5 sm:mb-6">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-medium text-muted-foreground">
          <span className="sm:hidden">Goals right now{current.length ? ` · ${current.length}` : ""}</span>
          <span className="hidden sm:inline">Goals right now · week of {format(periodStart("week"), "d MMM")}, {format(new Date(), "MMMM yyyy")}</span>
        </h2>
        <Button size="sm" variant="outline" onClick={() => { setEditing(null); setOpen(true); }}><Plus /> Goal</Button>
      </div>
      {current.length ? (
        // phones: a swipeable row of cards; larger screens: a grid
        <div className="scroll-row gap-3 sm:grid sm:grid-cols-2 xl:grid-cols-3">
          {current.map((g) => (
            <div key={g.id} className={cn("snap-start max-sm:shrink-0", current.length > 1 ? "max-sm:w-[84%]" : "max-sm:w-full")}>
              <GoalCard goal={g} data={data} compact onEdit={(x) => { setEditing(x); setOpen(true); }} />
            </div>
          ))}
        </div>
      ) : (
        <>
          <button type="button" onClick={() => { setEditing(null); setOpen(true); }}
            className="w-full rounded-2xl border border-dashed bg-card/40 px-4 py-3 text-left text-sm text-muted-foreground sm:hidden">
            No {DOMAIN_LABEL[domain].toLowerCase()} goals yet · <span className="font-medium text-foreground">add one</span>
          </button>
          <div className="hidden sm:block"><Empty>No {DOMAIN_LABEL[domain].toLowerCase()} goals for this week, month or year yet.</Empty></div>
        </>
      )}
      <GoalDialog open={open} onOpenChange={setOpen} initial={editing} defaultDomain={domain} />
    </div>
  );
}
