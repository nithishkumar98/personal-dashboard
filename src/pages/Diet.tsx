import { useEffect, useMemo, useState } from "react";
import { addDays, format, parseISO } from "date-fns";
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChevronLeft, ChevronRight, Droplets, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import MealPlan, { PlanToday } from "@/components/MealPlan";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  ChartTooltip, DeleteButton, Empty, useQuickAdd, Field, PageHeader, RangeFilter, SERIES, Section, StatCard, axisProps, gridProps, initialRange, useBusy } from "@/components/common";
import { GoalStrip } from "@/components/goals";
import { useData } from "@/lib/data";
import { daysBetween, inRange, iso, today } from "@/lib/period";
import { currentTarget } from "@/lib/targets";
import type { Meal, MealType } from "@/lib/types";
import { num } from "@/lib/utils";

const MEAL_TYPES: { id: MealType; label: string }[] = [
  { id: "breakfast", label: "Breakfast" }, { id: "lunch", label: "Lunch" }, { id: "snack", label: "Snacks" }, { id: "dinner", label: "Dinner" },
];
const blank = (date: string, type: MealType = "lunch"): Partial<Meal> => ({ eaten_on: date, meal_type: type, food: "", quantity: "", calories: 0, protein: 0, carbs: 0, fat: 0 });

function MealDialog({ open, onOpenChange, initial, date, type }: { open: boolean; onOpenChange: (o: boolean) => void; initial?: Meal | null; date: string; type: MealType }) {
  const { meals } = useData();
  const [m, setM] = useState<Partial<Meal>>(blank(date));
  useEffect(() => { if (open) setM(initial ?? blank(date, type)); }, [open, initial, date, type]);
  const set = (p: Partial<Meal>) => setM((x) => ({ ...x, ...p }));
  // Recent unique foods for quick re-logging
  const recent = useMemo(() => {
    const seen = new Map<string, Meal>();
    meals.rows.forEach((r) => { if (!seen.has(r.food.toLowerCase())) seen.set(r.food.toLowerCase(), r); });
    return [...seen.values()].slice(0, 40);
  }, [meals.rows]);
  const pickRecent = (food: string) => {
    const r = recent.find((x) => x.food === food);
    if (r) set({ food: r.food, quantity: r.quantity, calories: r.calories, protein: r.protein, carbs: r.carbs, fat: r.fat });
    else set({ food });
  };
  const { busy, run } = useBusy();
  const save = (...a: Parameters<typeof saveRaw>) => run(() => saveRaw(...a));
  const saveRaw = async () => {
    if (!m.food?.trim()) return;
    if (initial) await meals.update(initial.id, m); else await meals.insert(m);
    onOpenChange(false);
  };
  const n = (k: keyof Meal) => (e: React.ChangeEvent<HTMLInputElement>) => set({ [k]: Number(e.target.value) } as Partial<Meal>);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{initial ? "Edit food" : "Log food"}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Food" className="col-span-2">
            <Input autoFocus list="recent-foods" value={m.food ?? ""} onChange={(e) => pickRecent(e.target.value)} placeholder="e.g. 2 chapati + dal" />
            <datalist id="recent-foods">{recent.map((r) => <option key={r.id} value={r.food} />)}</datalist>
          </Field>
          <Field label="Meal">
            <Select value={m.meal_type} onValueChange={(v) => set({ meal_type: v as MealType })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{MEAL_TYPES.map((t) => <SelectItem key={t.id} value={t.id}>{t.label}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="Date"><Input type="date" value={m.eaten_on} onChange={(e) => set({ eaten_on: e.target.value })} /></Field>
          <Field label="Quantity"><Input value={m.quantity ?? ""} onChange={(e) => set({ quantity: e.target.value })} placeholder="1 bowl" /></Field>
          <Field label="Calories (kcal)"><Input type="number" value={m.calories || ""} onChange={n("calories")} /></Field>
          <Field label="Protein (g)"><Input type="number" value={m.protein || ""} onChange={n("protein")} /></Field>
          <Field label="Carbs (g)"><Input type="number" value={m.carbs || ""} onChange={n("carbs")} /></Field>
          <Field label="Fat (g)"><Input type="number" value={m.fat || ""} onChange={n("fat")} /></Field>
        </div>
        <p className="text-xs text-muted-foreground">Pick a food you logged before and its numbers fill in automatically.</p>
        <DialogFooter><Button onClick={save} disabled={busy || (!m.food?.trim())}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function DietPage() {
  const { meals, health, goals } = useData();
  const [tab, setTab] = useState<"log" | "plan">("log");
  const [day, setDay] = useState(today());
  const [range, setRange] = useState(initialRange("30d"));
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Meal | null>(null);
  const [type, setType] = useState<MealType>("lunch");
  useQuickAdd(() => { setEditing(null); setType("lunch"); setOpen(true); });

  const calT = currentTarget(goals.rows, "avg_calories", 2000);
  const proT = currentTarget(goals.rows, "avg_protein", 100);
  const watT = currentTarget(goals.rows, "avg_water", 3);

  const todays = meals.rows.filter((m) => m.eaten_on === day);
  const tot = (k: "calories" | "protein" | "carbs" | "fat", xs = todays) => xs.reduce((s, m) => s + m[k], 0);
  const log = health.rows.find((h) => h.log_date === day);
  const water = log?.water_liters ?? 0;
  const addWater = (l: number) => health.upsert({ log_date: day, water_liters: Math.max(0, Math.round((water + l) * 100) / 100) }, "user_id,log_date");

  const trend = useMemo(() => {
    const days = daysBetween(range.preset === "all" ? meals.rows.at(-1)?.eaten_on ?? today() : range.from, range.to > today() ? today() : range.to);
    const by = new Map<string, { c: number; p: number }>();
    meals.rows.filter((m) => inRange(m.eaten_on, range.from, range.to)).forEach((m) => {
      const r = by.get(m.eaten_on) ?? { c: 0, p: 0 }; r.c += m.calories; r.p += m.protein; by.set(m.eaten_on, r);
    });
    return days.slice(-120).map((d) => ({ label: format(parseISO(d), "d MMM"), Calories: by.get(d)?.c ?? 0, Protein: by.get(d)?.p ?? 0 }));
  }, [meals.rows, range]);
  const logged = trend.filter((d) => d.Calories > 0);
  const avgC = logged.length ? logged.reduce((s, d) => s + d.Calories, 0) / logged.length : 0;
  const avgP = logged.length ? logged.reduce((s, d) => s + d.Protein, 0) / logged.length : 0;
  const daysOnTarget = logged.filter((d) => d.Calories <= calT.value).length;

  const ring = (label: string, v: number, t: number, unit: string, atMost = false) => (
    <div>
      <div className="flex justify-between text-xs"><span className="text-muted-foreground">{label}</span><span className="tabular-nums">{num(v)} / {num(t)} {unit}</span></div>
      <Progress value={(v / t) * 100} className="mt-1.5" indicatorClassName={atMost && v > t ? "bg-red-600" : "bg-[var(--series-3)]"} />
    </div>
  );

  return (
    <>
      <PageHeader title="Diet" description="Follow your weekly meal plan, log what you eat and track water; targets come from your diet goals.">
        {tab === "log" && <Button onClick={() => { setEditing(null); setType("lunch"); setOpen(true); }}><Plus /> Log food</Button>}
      </PageHeader>
      <Tabs value={tab} onValueChange={(v) => setTab(v as "log" | "plan")} className="mb-4">
        <TabsList>
          <TabsTrigger value="log">Food log</TabsTrigger>
          <TabsTrigger value="plan">Meal plan</TabsTrigger>
        </TabsList>
      </Tabs>
      {tab === "plan" ? <MealPlan /> : <>
      <GoalStrip domain="diet" />
      <PlanToday date={day} onOpenPlan={() => setTab("plan")} />

      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <Section
          title={day === today() ? "Today" : format(parseISO(day), "EEEE, d MMM")}
          className="lg:col-span-2"
          action={
            <div className="flex items-center gap-1">
              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setDay(iso(addDays(parseISO(day), -1)))}><ChevronLeft /></Button>
              <Input type="date" className="h-7 w-[140px]" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} />
              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setDay(iso(addDays(parseISO(day), 1)))}><ChevronRight /></Button>
            </div>
          }
        >
          <div className="mb-4 grid gap-3 sm:grid-cols-2">
            {ring("Calories", tot("calories"), calT.value, "kcal", true)}
            {ring("Protein", tot("protein"), proT.value, "g")}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {MEAL_TYPES.map((t) => {
              const items = todays.filter((m) => m.meal_type === t.id);
              return (
                <div key={t.id} className="rounded-lg border p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-sm font-medium">{t.label}</span>
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      {num(tot("calories", items))} kcal
                      <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => { setEditing(null); setType(t.id); setOpen(true); }}><Plus /></Button>
                    </span>
                  </div>
                  {items.length ? (
                    <ul className="space-y-1 text-sm">
                      {items.map((m) => (
                        <li key={m.id} className="group flex items-center gap-2">
                          <span className="truncate">{m.food}{m.quantity ? <span className="text-muted-foreground"> · {m.quantity}</span> : null}</span>
                          <span className="ml-auto whitespace-nowrap text-xs tabular-nums text-muted-foreground">{num(m.calories)} kcal · {num(m.protein)}g P</span>
                          <span className="flex opacity-0 group-hover:opacity-100">
                            <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => { setEditing(m); setOpen(true); }}><Pencil /></Button>
                            <DeleteButton onConfirm={() => meals.remove(m.id)} />
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="text-xs text-muted-foreground">Nothing logged</p>}
                </div>
              );
            })}
          </div>
          <div className="mt-3 text-xs text-muted-foreground">
            Carbs {num(tot("carbs"))} g · Fat {num(tot("fat"))} g
          </div>
        </Section>

        <Section title="Water">
          <div className="flex items-center gap-3">
            <Droplets className="h-8 w-8 text-[var(--series-1)]" />
            <div className="text-3xl font-semibold tabular-nums">{num(water, 2)} <span className="text-base text-muted-foreground">/ {watT.value} L</span></div>
          </div>
          <Progress value={(water / watT.value) * 100} className="mt-3" indicatorClassName="bg-[var(--series-1)]" />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => addWater(0.25)}>+ 250 ml</Button>
            <Button size="sm" variant="outline" onClick={() => addWater(0.5)}>+ 500 ml</Button>
            <Button size="sm" variant="outline" onClick={() => addWater(1)}>+ 1 L</Button>
            <Button size="sm" variant="ghost" onClick={() => addWater(-0.25)}>− 250 ml</Button>
          </div>
          {(!calT.fromGoal || !proT.fromGoal || !watT.fromGoal) && <p className="mt-4 text-xs text-muted-foreground">Targets without a diet goal use defaults (2000 kcal, 100 g protein, 3 L). Add diet goals above to set your own.</p>}
        </Section>
      </div>

      <div className="mb-3 flex items-center gap-2"><RangeFilter value={range} onChange={setRange} /></div>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Avg calories / day" value={`${num(avgC)} kcal`} tone={avgC > calT.value ? "bad" : "good"} hint={`target ≤ ${num(calT.value)}`} />
        <StatCard label="Avg protein / day" value={`${num(avgP)} g`} tone={avgP >= proT.value ? "good" : "warn"} hint={`target ≥ ${num(proT.value)}`} />
        <StatCard label="Days within calories" value={`${daysOnTarget} / ${logged.length}`} />
        <StatCard label="Days logged" value={logged.length} hint={`of ${trend.length} days`} />
      </div>
      {logged.length ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Section title="Calories per day">
            <div className="h-56">
              <ResponsiveContainer>
                <BarChart data={trend}>
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="label" {...axisProps} minTickGap={16} />
                  <YAxis {...axisProps} width={44} />
                  <Tooltip cursor={{ fill: "hsl(var(--muted))" }} content={<ChartTooltip format={(v) => `${num(v)} kcal`} />} />
                  <ReferenceLine y={calT.value} stroke="hsl(var(--muted-foreground))" strokeDasharray="4 4" label={{ value: "target", fontSize: 10, position: "insideTopRight", fill: "hsl(var(--muted-foreground))" }} />
                  <Bar dataKey="Calories" fill={SERIES[1]} radius={[4, 4, 0, 0]} maxBarSize={20} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Section>
          <Section title="Protein per day">
            <div className="h-56">
              <ResponsiveContainer>
                <BarChart data={trend}>
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="label" {...axisProps} minTickGap={16} />
                  <YAxis {...axisProps} width={36} />
                  <Tooltip cursor={{ fill: "hsl(var(--muted))" }} content={<ChartTooltip format={(v) => `${num(v)} g`} />} />
                  <ReferenceLine y={proT.value} stroke="hsl(var(--muted-foreground))" strokeDasharray="4 4" label={{ value: "target", fontSize: 10, position: "insideTopRight", fill: "hsl(var(--muted-foreground))" }} />
                  <Bar dataKey="Protein" fill={SERIES[2]} radius={[4, 4, 0, 0]} maxBarSize={20} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Section>
        </div>
      ) : <Empty>No meals logged in this range.</Empty>}
      </>}
      <MealDialog open={open} onOpenChange={setOpen} initial={editing} date={day} type={type} />
    </>
  );
}
