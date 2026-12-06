import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Copy, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Empty, FilterSelect, PageHeader, StatCard, useQuickAdd } from "@/components/common";
import { DOMAIN_LABEL, GoalCard, GoalDialog, useAllData } from "@/components/goals";
import { useData } from "@/lib/data";
import { STATE_LABEL, goalProgress } from "@/lib/goals";
import { iso, periodLabel, periodStart, shiftPeriod } from "@/lib/period";
import type { Domain, Goal, Period } from "@/lib/types";
import { toast } from "sonner";

export default function GoalsPage() {
  const { goals } = useData();
  const data = useAllData();
  const [period, setPeriod] = useState<Period>("month");
  const [start, setStart] = useState(() => periodStart("month"));
  const [domain, setDomain] = useState("all");
  const [state, setState] = useState("all");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  useQuickAdd(() => { setEditing(null); setOpen(true); });

  const switchPeriod = (p: Period) => { setPeriod(p); setStart(periodStart(p)); };
  const key = iso(start);
  const list = useMemo(
    () => goals.rows.filter((g) => g.period === period && g.period_start === key).map((g) => ({ g, p: goalProgress(g, data) })),
    [goals.rows, period, key, data]
  );
  const shown = list.filter(({ g, p }) => (domain === "all" || g.domain === domain) && (state === "all" || p.state === state));
  const grouped = Object.entries(DOMAIN_LABEL)
    .map(([d, label]) => ({ d: d as Domain, label, items: shown.filter((x) => x.g.domain === d) }))
    .filter((x) => x.items.length);

  const copyPrevious = async () => {
    const prev = iso(shiftPeriod(period, start, -1));
    const src = goals.rows.filter((g) => g.period === period && g.period_start === prev);
    const existing = new Set(list.map(({ g }) => `${g.metric}|${g.category}|${g.title}`));
    const todo = src.filter((g) => !existing.has(`${g.metric}|${g.category}|${g.title}`));
    if (!todo.length) { toast.info("Nothing new to copy from the previous period."); return; }
    for (const g of todo) {
      const { id: _i, created_at: _c, ...rest } = g; void _i; void _c;
      await goals.insert({ ...rest, period_start: key, current_manual: g.metric === "manual" ? 0 : null });
    }
    toast.success(`Copied ${todo.length} goal${todo.length > 1 ? "s" : ""}.`);
  };

  const count = (s: string) => list.filter((x) => x.p.state === s).length;
  const isCurrent = key === iso(periodStart(period));

  return (
    <>
      <PageHeader title="Goals" description="Yearly, monthly and weekly goals across money, tasks, debt, diet and health. Progress is calculated from your logs.">
        <Button variant="outline" onClick={copyPrevious}><Copy /> Copy last {period}'s goals</Button>
        <Button onClick={() => { setEditing(null); setOpen(true); }}><Plus /> New goal</Button>
      </PageHeader>

      <div className="scroll-row mb-4 items-center gap-2 sm:flex-wrap sm:gap-3">
        <Tabs value={period} onValueChange={(v) => switchPeriod(v as Period)}>
          <TabsList>
            <TabsTrigger value="year">Yearly</TabsTrigger>
            <TabsTrigger value="month">Monthly</TabsTrigger>
            <TabsTrigger value="week">Weekly</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="flex items-center gap-1">
          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setStart(shiftPeriod(period, start, -1))} aria-label="Previous"><ChevronLeft /></Button>
          <span className="min-w-[180px] text-center text-sm font-medium">{periodLabel(period, start)}</span>
          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setStart(shiftPeriod(period, start, 1))} aria-label="Next"><ChevronRight /></Button>
          {!isCurrent && <Button size="sm" variant="link" onClick={() => setStart(periodStart(period))}>Today</Button>}
        </div>
        <FilterSelect value={domain} onChange={setDomain} placeholder="All areas" options={Object.entries(DOMAIN_LABEL).map(([value, label]) => ({ value, label }))} />
        <FilterSelect value={state} onChange={setState} placeholder="Any status" options={Object.entries(STATE_LABEL).map(([value, label]) => ({ value, label }))} />
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Goals this period" value={list.length} />
        <StatCard label="Achieved" value={count("achieved")} tone="good" />
        <StatCard label="On track" value={count("on_track")} />
        <StatCard label="Behind / over" value={count("behind") + count("over") + count("over_pace")} tone={count("behind") + count("over") + count("over_pace") ? "warn" : undefined} />
      </div>

      {grouped.length ? (
        <div className="grid gap-6">
          {grouped.map(({ d, label, items }) => (
            <div key={d}>
              <h2 className="mb-2 text-sm font-medium text-muted-foreground">{label}</h2>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {items.map(({ g }) => <GoalCard key={g.id} goal={g} data={data} onEdit={(x) => { setEditing(x); setOpen(true); }} />)}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Empty>No goals for {periodLabel(period, start)}. Create one, or copy last {period}'s.</Empty>
      )}
      <GoalDialog open={open} onOpenChange={setOpen} initial={editing} defaultPeriod={period} defaultDomain={domain === "all" ? "custom" : (domain as Domain)} />
    </>
  );
}
