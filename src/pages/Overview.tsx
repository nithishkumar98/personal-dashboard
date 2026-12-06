import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { addMonths, format, parseISO, subDays } from "date-fns";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowRight, CalendarDays, Flame, HeartPulse, KanbanSquare, Landmark, Plus, Salad, Sparkles, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ChartTooltip, Delta, Empty, Section, StatCard, axisProps, gridProps } from "@/components/common";
import { GoalCard, useAllData } from "@/components/goals";
import { useData } from "@/lib/data";
import { goalProgress } from "@/lib/goals";
import { summarise } from "@/lib/debt";
import { daysBetween, iso, periodRange, periodStart, today } from "@/lib/period";
import { currentTarget } from "@/lib/targets";
import type { Period } from "@/lib/types";
import { cn, compact, money, num } from "@/lib/utils";
import { displayName, useSession } from "@/lib/session";

/** Radial goal-score ring. */
function ScoreRing({ value, label }: { value: number; label: string }) {
  const r = 52, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, value));
  return (
    <div className="relative grid h-36 w-36 shrink-0 place-items-center">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <defs>
          <linearGradient id="ring" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0%" stopColor="hsl(var(--brand))" />
            <stop offset="100%" stopColor="var(--series-3)" />
          </linearGradient>
        </defs>
        <circle cx="60" cy="60" r={r} fill="none" stroke="hsl(var(--muted))" strokeWidth="10" />
        <circle cx="60" cy="60" r={r} fill="none" stroke="url(#ring)" strokeWidth="10" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)} style={{ transition: "stroke-dashoffset 1s cubic-bezier(.2,.8,.2,1)" }} />
      </svg>
      <div className="absolute text-center">
        <div className="num text-3xl font-semibold tracking-tight">{Math.round(v)}<span className="text-base text-muted-foreground">%</span></div>
        <div className="text-[11px] text-muted-foreground">{label}</div>
      </div>
    </div>
  );
}

const sumBy = <T,>(xs: T[], f: (x: T) => number) => xs.reduce((s, x) => s + f(x), 0);

export default function OverviewPage() {
  const { goals, expenses, tasks, loans, txns, meals, health } = useData();
  const data = useAllData();
  const navigate = useNavigate();
  const [period, setPeriod] = useState<Period>("week");
  const t = today();
  const month = periodRange("month", periodStart("month"));
  const week = periodRange("week", periodStart("week"));
  const dayOfMonth = new Date().getDate();
  const last30 = useMemo(() => daysBetween(iso(subDays(new Date(), 29)), t), [t]);

  // ── Money ──
  const monthSpend = sumBy(expenses.rows.filter((e) => e.spent_on >= month.from && e.spent_on <= month.to), (e) => e.amount);
  const prevStart = addMonths(parseISO(month.from), -1);
  const prevSameDays = sumBy(
    expenses.rows.filter((e) => e.spent_on >= iso(prevStart) && e.spent_on <= iso(new Date(prevStart.getFullYear(), prevStart.getMonth(), dayOfMonth))),
    (e) => e.amount
  );
  const spendDelta = prevSameDays ? ((monthSpend - prevSameDays) / prevSameDays) * 100 : null;
  const budget = currentTarget(goals.rows.filter((g) => g.period === "month"), "spend_total", 0);
  const spendByDay = useMemo(() => {
    const m = new Map<string, number>();
    expenses.rows.forEach((e) => m.set(e.spent_on, (m.get(e.spent_on) ?? 0) + e.amount));
    return last30.map((d) => ({ d, label: format(parseISO(d), "d MMM"), Spent: m.get(d) ?? 0 }));
  }, [expenses.rows, last30]);

  // ── Tasks ──
  const openTasks = tasks.rows.filter((x) => x.status !== "done");
  const overdue = openTasks.filter((x) => x.due_date && x.due_date < t);
  const doneWeek = tasks.rows.filter((x) => x.completed_at && x.completed_at.slice(0, 10) >= week.from).length;
  const doneByDay = last30.map((d) => tasks.rows.filter((x) => x.completed_at?.slice(0, 10) === d).length);
  const upcoming = [...openTasks].filter((x) => x.due_date).sort((a, b) => a.due_date!.localeCompare(b.due_date!)).slice(0, 5);

  // ── Debt ──
  const borrowed = loans.rows.filter((l) => l.direction === "borrowed").map((l) => summarise(l, txns.rows));
  const owe = sumBy(borrowed, (x) => x.balance);
  const totalBorrowed = sumBy(borrowed, (x) => x.borrowed);
  const repaidPct = totalBorrowed ? ((totalBorrowed - owe) / totalBorrowed) * 100 : 0;
  const borrowedIds = new Set(borrowed.map((b) => b.loan.id));
  const repaidMonth = sumBy(txns.rows.filter((x) => x.kind === "payment" && x.txn_date >= month.from && borrowedIds.has(x.loan_id)), (x) => x.amount);

  // ── Diet & health ──
  const todayCal = sumBy(meals.rows.filter((m) => m.eaten_on === t), (m) => m.calories);
  const calT = currentTarget(goals.rows, "avg_calories", 2000);
  const calByDay = last30.map((d) => sumBy(meals.rows.filter((m) => m.eaten_on === d), (m) => m.calories));
  const sortedHealth = [...health.rows].sort((a, b) => a.log_date.localeCompare(b.log_date));
  const weights = sortedHealth.filter((h) => h.weight != null);
  const lastWeight = weights.at(-1);
  const weightTrend = weights.slice(-30).map((h) => h.weight as number);
  const wkSteps = health.rows.filter((h) => h.log_date >= week.from && h.steps != null);
  const avgSteps = wkSteps.length ? sumBy(wkSteps, (h) => h.steps ?? 0) / wkSteps.length : 0;

  // ── Goals ──
  const currentGoals = useMemo(
    () => goals.rows.filter((g) => g.period === period && g.period_start === iso(periodStart(period))),
    [goals.rows, period]
  );
  const progress = currentGoals.map((g) => goalProgress(g, data));
  const achieved = progress.filter((p) => p.state === "achieved").length;
  const healthy = progress.filter((p) => p.state === "achieved" || p.state === "on_track").length;
  const score = currentGoals.length ? (healthy / currentGoals.length) * 100 : 0;
  const attention = progress.filter((p) => ["behind", "over", "over_pace"].includes(p.state)).length;

  // Logging streak: consecutive days (ending today or yesterday) with any entry
  const streak = useMemo(() => {
    const days = new Set([
      ...expenses.rows.map((e) => e.spent_on), ...meals.rows.map((m) => m.eaten_on), ...health.rows.map((h) => h.log_date),
    ]);
    let n = 0;
    for (let d = days.has(t) ? new Date() : subDays(new Date(), 1); days.has(iso(d)); d = subDays(d, 1)) n++;
    return n;
  }, [expenses.rows, meals.rows, health.rows, t]);

  const session = useSession();
  const firstName = displayName(session).split(" ")[0];
  const hour = new Date().getHours();
  const greet = hour < 5 ? "Working late" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <div className="grid gap-6">
      {/* Hero */}
      <Card className="gradient-border relative overflow-hidden">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#a855f7] opacity-[0.16] blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 left-1/4 h-80 w-80 rounded-full bg-[#14b8a6] opacity-[0.14] blur-3xl" />
        <div className="pointer-events-none absolute -left-20 -top-20 h-64 w-64 rounded-full bg-[#3b82f6] opacity-[0.12] blur-3xl" />
        <CardContent className="relative flex flex-col gap-6 p-6 md:flex-row md:items-center md:p-8">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-sm text-muted-foreground"><Sparkles className="h-4 w-4 text-brand" />{format(new Date(), "EEEE, d MMMM yyyy")}</div>
            <h1 className="mt-2 bg-gradient-to-r from-foreground via-foreground to-[#6366f1] bg-clip-text text-[34px] font-semibold leading-[1.1] tracking-[-0.03em] text-transparent md:text-[44px] dark:to-[#a5b4fc]">{greet}{firstName ? `, ${firstName}` : ""}.</h1>
            <p className="mt-3 max-w-xl text-[15px] text-muted-foreground">
              {currentGoals.length === 0
                ? "Set a few goals for this week and every number on this page starts working toward them."
                : attention
                  ? <>You're on track with <b className="text-foreground">{healthy} of {currentGoals.length}</b> goals this {period}. <b className="text-foreground">{attention}</b> need attention.</>
                  : <>All <b className="text-foreground">{currentGoals.length}</b> goals this {period} are on track. Keep it going.</>}
            </p>
            {/* phones: three equal tiles; larger screens: buttons */}
            <div className="mt-4 grid grid-cols-3 gap-2 sm:hidden">
              {[{ to: "/expenses", icon: Plus, label: "Expense", brand: true }, { to: "/diet", icon: Salad, label: "Meal" }, { to: "/health", icon: HeartPulse, label: "Check-in" }].map((a) => (
                <button key={a.to} type="button" onClick={() => navigate(a.to, { state: { quickAdd: true } })}
                  className={cn("flex flex-col items-center gap-1 rounded-2xl py-2.5 text-xs font-medium shadow-soft active:scale-95 transition",
                    a.brand ? "bg-gradient-to-br from-[#3b82f6] via-[#6366f1] to-[#a855f7] text-white" : "border bg-card/80")}>
                  <a.icon className="h-5 w-5" />{a.label}
                </button>
              ))}
            </div>
            <div className="mt-5 hidden flex-wrap gap-2 sm:flex">
              <Button variant="brand" className="rounded-xl" onClick={() => navigate("/expenses", { state: { quickAdd: true } })}><Plus />Log expense</Button>
              <Button variant="outline" className="rounded-xl" onClick={() => navigate("/diet", { state: { quickAdd: true } })}><Salad />Log meal</Button>
              <Button variant="outline" className="rounded-xl" onClick={() => navigate("/health", { state: { quickAdd: true } })}><HeartPulse />Daily check-in</Button>
            </div>
          </div>
          <div className="flex items-center gap-6">
            <ScoreRing value={score} label={`goal score · ${period}`} />
            <div className="grid gap-3 text-sm">
              <div><div className="num text-xl font-semibold">{achieved}</div><div className="text-xs text-muted-foreground">achieved</div></div>
              <div><div className="num text-xl font-semibold">{attention}</div><div className="text-xs text-muted-foreground">need attention</div></div>
              <div className="flex items-center gap-1.5"><Flame className={cn("h-4 w-4", streak ? "text-orange-500" : "text-muted-foreground")} />
                <div><div className="num text-xl font-semibold leading-none">{streak}</div><div className="text-xs text-muted-foreground">day streak</div></div></div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* KPI row */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Spent this month" icon={<Wallet />} value={money(monthSpend)}
          delta={<Delta value={spendDelta} goodWhenUp={false} />}
          tone={budget.fromGoal ? (monthSpend > budget.value ? "bad" : "good") : undefined}
          hint={budget.fromGoal ? `${num((monthSpend / budget.value) * 100)}% of ${money(budget.value)} budget` : "vs same days last month"}
          trend={spendByDay.map((d) => d.Spent)} trendColor="var(--series-1)" />
        <StatCard label="Open tasks" icon={<KanbanSquare />} value={openTasks.length}
          tone={overdue.length ? "bad" : undefined} hint={`${overdue.length} overdue · ${doneWeek} done this week`}
          trend={doneByDay} trendColor="var(--series-7)" />
        <StatCard label="Debt outstanding" icon={<Landmark />} value={money(owe)}
          hint={`${num(repaidPct)}% repaid · ${money(repaidMonth)} this month`} tone={owe ? undefined : "good"} />
        <StatCard label="Today" icon={<Salad />} value={<>{num(todayCal)}<span className="ml-1 text-sm font-normal text-muted-foreground">kcal</span></>}
          tone={todayCal > calT.value ? "bad" : undefined}
          hint={`target ${num(calT.value)} · ${lastWeight ? `${lastWeight.weight} kg` : "no weight"} · ${num(avgSteps)} steps/day`}
          trend={calByDay} trendColor="var(--series-2)" />
      </div>

      {/* Goals */}
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold tracking-tight">Goals</h2>
            <Badge variant="secondary" className="rounded-full">{achieved}/{currentGoals.length} achieved</Badge>
          </div>
          <div className="flex items-center gap-2">
            <Tabs value={period} onValueChange={(v) => setPeriod(v as Period)}>
              <TabsList>
                <TabsTrigger value="week">Week</TabsTrigger>
                <TabsTrigger value="month">Month</TabsTrigger>
                <TabsTrigger value="year">Year</TabsTrigger>
              </TabsList>
            </Tabs>
            <Button asChild size="sm" variant="ghost"><Link to="/goals">All goals <ArrowRight /></Link></Button>
          </div>
        </div>
        {currentGoals.length ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {currentGoals.map((g) => <GoalCard key={g.id} goal={g} data={data} compact />)}
          </div>
        ) : (
          <Empty>No goals for this {period} yet. <Link className="font-medium text-foreground underline underline-offset-4" to="/goals">Set some goals</Link>; every module tracks against them.</Empty>
        )}
      </section>

      {/* Charts + lists */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Section title="Spending · last 30 days" className="lg:col-span-2"
          action={<Button asChild size="sm" variant="ghost"><Link to="/expenses">Details <ArrowRight /></Link></Button>}>
          <div className="mb-3 flex items-baseline gap-3">
            <span className="num text-2xl font-semibold">{money(sumBy(spendByDay, (d) => d.Spent))}</span>
            <span className="text-xs text-muted-foreground">avg {money(sumBy(spendByDay, (d) => d.Spent) / 30)}/day</span>
          </div>
          <div className="h-56 lg:h-[19rem]">
            <ResponsiveContainer>
              <AreaChart data={spendByDay} margin={{ left: 0, right: 4, top: 4 }}>
                <defs>
                  <linearGradient id="spendFill" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="var(--series-1)" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="var(--series-1)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="label" {...axisProps} minTickGap={28} />
                <YAxis {...axisProps} width={44} tickFormatter={compact} />
                <Tooltip cursor={{ stroke: "hsl(var(--muted-foreground))", strokeDasharray: "3 3" }} content={<ChartTooltip format={money} />} />
                <Area type="monotone" dataKey="Spent" stroke="var(--series-1)" strokeWidth={2} fill="url(#spendFill)" activeDot={{ r: 4, strokeWidth: 2, stroke: "hsl(var(--card))" }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Section>

        <div className="grid gap-4">
          <Section title="Coming up" action={<Button asChild size="sm" variant="ghost"><Link to="/tasks">Board <ArrowRight /></Link></Button>}>
            {upcoming.length ? (
              <ul className="-mx-2 space-y-0.5 text-sm">
                {upcoming.map((x) => (
                  <li key={x.id} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-accent/60">
                    <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="truncate">{x.title}</span>
                    <Badge variant={x.due_date! < t ? "destructive" : "outline"} className="ml-auto shrink-0 rounded-full font-normal">
                      {x.due_date === t ? "Today" : format(parseISO(x.due_date!), "d MMM")}
                    </Badge>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted-foreground">No dated tasks. Nice and clear.</p>}
          </Section>
          <Section title="Debt payoff" action={<Button asChild size="sm" variant="ghost"><Link to="/debt">Plan <ArrowRight /></Link></Button>}>
            {totalBorrowed ? (
              <>
                <div className="flex items-baseline justify-between text-sm">
                  <span className="num text-xl font-semibold">{num(repaidPct)}%</span>
                  <span className="text-xs text-muted-foreground">{money(totalBorrowed - owe)} of {money(totalBorrowed)}</span>
                </div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-muted">
                  <div className="h-full origin-left animate-grow-x rounded-full bg-gradient-to-r from-[var(--series-3)] to-[var(--series-6)]" style={{ width: `${repaidPct}%` }} />
                </div>
                <ul className="mt-3 space-y-1.5 text-xs">
                  {borrowed.filter((b) => b.balance > 0.5).sort((a, b) => b.balance - a.balance).slice(0, 3).map((b) => (
                    <li key={b.loan.id} className="flex justify-between gap-2"><span className="truncate text-muted-foreground">{b.loan.party}</span><span className="num">{money(b.balance)}</span></li>
                  ))}
                </ul>
              </>
            ) : <p className="text-sm text-muted-foreground">No loans tracked.</p>}
          </Section>
        </div>
      </div>

      {weightTrend.length > 1 && (
        <Section title="Weight trend" action={<Button asChild size="sm" variant="ghost"><Link to="/health">Health <ArrowRight /></Link></Button>}>
          <div className="flex items-center gap-6">
            <div className="shrink-0">
              <div className="num text-2xl font-semibold">{lastWeight?.weight} kg</div>
              <div className="text-xs text-muted-foreground">
                {(() => { const d = weightTrend[weightTrend.length - 1] - weightTrend[0]; return `${d >= 0 ? "+" : ""}${d.toFixed(1)} kg over ${weightTrend.length} logs`; })()}
              </div>
            </div>
            <div className="h-16 flex-1">
              <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="h-full w-full">
                {(() => {
                  const mx = Math.max(...weightTrend), mn = Math.min(...weightTrend), sp = mx - mn || 1;
                  const d = weightTrend.map((v, i) => `${i ? "L" : "M"}${(i / (weightTrend.length - 1)) * 100},${28 - ((v - mn) / sp) * 24}`).join(" ");
                  return <path d={d} fill="none" stroke="var(--series-7)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />;
                })()}
              </svg>
            </div>
          </div>
        </Section>
      )}
    </div>
  );
}
