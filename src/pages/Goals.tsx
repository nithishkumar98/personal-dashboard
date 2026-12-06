import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight, Copy, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Empty, FilterSelect, PageHeader, StatCard, useQuickAdd } from "@/components/common";
import { ChipGroup, FilterGroup, FilterSheet, MobileFilterBar } from "@/components/FilterSheet";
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
  const [filterOpen, setFilterOpen] = useState(false);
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

      {/* phones: period switch, period stepper and a Filters sheet */}
      <div className="mb-4 grid gap-2 md:hidden">
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted/70 p-1" role="tablist" aria-label="Period">
          {(["year", "month", "week"] as Period[]).map((p) => (
            <button key={p} type="button" role="tab" aria-selected={period === p} onClick={() => switchPeriod(p)}
              className={cn("rounded-lg py-2 text-sm font-medium transition", period === p ? "bg-card text-foreground shadow-soft" : "text-muted-foreground")}>
              {p === "year" ? "Yearly" : p === "month" ? "Monthly" : "Weekly"}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <div className="flex min-w-0 flex-1 items-center justify-between rounded-xl border bg-card/80 px-1">
            <Button size="icon" variant="ghost" className="h-10 w-10" onClick={() => setStart(shiftPeriod(period, start, -1))} aria-label="Previous"><ChevronLeft /></Button>
            <button type="button" className="truncate text-sm font-medium" onClick={() => setStart(periodStart(period))}>{periodLabel(period, start)}</button>
            <Button size="icon" variant="ghost" className="h-10 w-10" onClick={() => setStart(shiftPeriod(period, start, 1))} aria-label="Next"><ChevronRight /></Button>
          </div>
          <MobileFilterBar className="mb-0" count={(domain !== "all" ? 1 : 0) + (state !== "all" ? 1 : 0)} onOpen={() => setFilterOpen(true)} chips={[]} />
        </div>
        {(domain !== "all" || state !== "all") && (
          <div className="scroll-row gap-1.5">
            {domain !== "all" && <button type="button" onClick={() => setDomain("all")} className="rounded-full border border-primary/30 bg-primary/5 px-3 py-1 text-xs font-medium">{DOMAIN_LABEL[domain as keyof typeof DOMAIN_LABEL]} ✕</button>}
            {state !== "all" && <button type="button" onClick={() => setState("all")} className="rounded-full border border-primary/30 bg-primary/5 px-3 py-1 text-xs font-medium">{STATE_LABEL[state as keyof typeof STATE_LABEL]} ✕</button>}
          </div>
        )}
      </div>
      <FilterSheet open={filterOpen} onOpenChange={setFilterOpen} onClear={() => { setDomain("all"); setState("all"); }} resultLabel="Show goals">
        <FilterGroup title="Area"><ChipGroup value={domain} onChange={setDomain} allLabel="All areas" options={Object.entries(DOMAIN_LABEL).map(([value, label]) => ({ value, label }))} /></FilterGroup>
        <FilterGroup title="Status"><ChipGroup value={state} onChange={setState} allLabel="Any status" options={Object.entries(STATE_LABEL).map(([value, label]) => ({ value, label }))} /></FilterGroup>
      </FilterSheet>

      <div className="mb-4 hidden flex-wrap items-center gap-3 md:flex">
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
