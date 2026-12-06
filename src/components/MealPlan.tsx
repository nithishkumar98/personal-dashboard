import { useEffect, useMemo, useState } from "react";
import { addDays, format, parseISO, startOfWeek } from "date-fns";
import {
  Apple, Ban, BedDouble, CandyOff, Check, ChevronLeft, ChevronRight, Coffee, Droplets, Dumbbell, Footprints, Leaf,
  Moon, Pencil, Plus, Salad, Sunrise, Target, Utensils, Wheat, Flame, type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Empty, Field, Section, StatCard, useBusy } from "@/components/common";
import { useData } from "@/lib/data";
import { foodImage } from "@/lib/foodImages";
import { iso, today } from "@/lib/period";
import starter from "@/lib/starterPlan.json";
import type { MealPlanItem, PlanSlot, WeeklyReview } from "@/lib/types";
import { cn, num } from "@/lib/utils";

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const DAY_LABEL = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
// Soft day colours (hue only) so each row is easy to find
const DAY_HUE = [145, 190, 235, 40, 335, 265, 15];

const SLOTS: { id: PlanSlot; label: string; time: string; icon: LucideIcon }[] = [
  { id: "breakfast", label: "Breakfast", time: "7:30 – 8:30 AM", icon: Sunrise },
  { id: "mid_morning", label: "Mid-morning", time: "10:30 – 11:30 AM", icon: Apple },
  { id: "lunch", label: "Lunch", time: "12:30 – 1:30 PM", icon: Utensils },
  { id: "evening", label: "Evening", time: "4:00 – 5:00 PM", icon: Coffee },
  { id: "dinner", label: "Dinner", time: "7:00 – 8:00 PM", icon: Moon },
];

const HABITS: { key: string; label: string; hint?: string; icon: LucideIcon }[] = [
  { key: "habit:plan", label: "Followed meal plan", icon: Salad },
  { key: "habit:walk", label: "Walked 30 min", hint: "10 min × 3", icon: Footprints },
  { key: "habit:strength", label: "Strength exercise", hint: "≥ 10 min", icon: Dumbbell },
  { key: "habit:water", label: "Drank 2 – 2.5 L", hint: "8 – 10 glasses", icon: Droplets },
  { key: "habit:sleep", label: "Slept 7 – 9 hours", icon: BedDouble },
  { key: "habit:nosugar", label: "No added sugar / sugary drinks", icon: CandyOff },
  { key: "habit:nofried", label: "No fried / junk food", icon: Ban },
  { key: "habit:veg", label: "Ate ≥ 2 cups vegetables", icon: Leaf },
];

const PORTIONS = [
  { key: "rice", name: "Rice", amount: "¾ – 1 cup (120 – 160 g)", kcal: "170 – 205", protein: "3 – 4" },
  { key: "chapati", name: "Chapati", amount: "2 medium (≈ 60 g each)", kcal: "200", protein: "6" },
  { key: "dal", name: "Dal", amount: "1 cup (≈ 150 – 200 g)", kcal: "165 – 230", protein: "9 – 12" },
  { key: "vegetables", name: "Vegetables", amount: "1.5 – 2 cups (≈ 250 – 300 g)", kcal: "60 – 120", protein: "3 – 6" },
  { key: "curd", name: "Curd", amount: "150 g (≈ 1 small bowl)", kcal: "90 – 110", protein: "5 – 6" },
  { key: "nuts", name: "Nuts", amount: "15 – 20 g (≈ 10 – 12 pcs)", kcal: "90 – 120", protein: "3 – 4" },
];

const GUIDELINES: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Utensils, title: "Use a 240 ml cup", text: "for portions" },
  { icon: Droplets, title: "Limit oil to 3 – 4 tsp/day", text: "≈ 120 – 160 kcal" },
  { icon: Ban, title: "Avoid sweets &", text: "sugary drinks" },
  { icon: Leaf, title: "Include protein", text: "(dal / tofu / paneer) in every meal" },
  { icon: Apple, title: "Eat 1 – 2 fruits", text: "daily" },
  { icon: Droplets, title: "Stay hydrated", text: "2 – 2.5 L / day" },
  { icon: Footprints, title: "Walk 10 min", text: "after each meal (total 30 min/day)" },
];

const STATUS = [
  { id: "on_track", label: "On track (good consistency)", color: "#16a34a" },
  { id: "partial", label: "Partially followed (can improve)", color: "#f59e0b" },
  { id: "missed", label: "Missed often (reset next week)", color: "#dc2626" },
] as const;

function Tick({ on, onClick, label, size = "md" }: { on: boolean; onClick: () => void; label: string; size?: "sm" | "md" }) {
  return (
    <button
      type="button" role="checkbox" aria-checked={on} aria-label={label} onClick={onClick}
      className={cn(
        "grid shrink-0 place-items-center rounded-md border-2 transition-all active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
        size === "sm" ? "h-5 w-5" : "h-6 w-6",
        on ? "border-emerald-500 bg-emerald-500 text-white shadow-sm" : "border-slate-300 bg-white/80 hover:border-emerald-400 dark:border-slate-600 dark:bg-transparent",
      )}
    >
      {on && <Check className={size === "sm" ? "h-3 w-3" : "h-4 w-4"} strokeWidth={3} />}
    </button>
  );
}

function ItemDialog({ open, onOpenChange, day, slot, item }: { open: boolean; onOpenChange: (o: boolean) => void; day: number; slot: PlanSlot; item?: MealPlanItem }) {
  const { planItems } = useData();
  const [f, setF] = useState({ title: "", kcal: "", protein: "" });
  useEffect(() => { if (open) setF({ title: item?.title ?? "", kcal: item ? String(item.kcal) : "", protein: item ? String(item.protein) : "" }); }, [open, item]);
  const { busy, run } = useBusy();
  const save = (...a: Parameters<typeof saveRaw>) => run(() => saveRaw(...a));
  const saveRaw = async () => {
    if (!f.title.trim()) return;
    const row = { title: f.title.trim(), kcal: Number(f.kcal) || 0, protein: Number(f.protein) || 0 };
    if (item) await planItems.update(item.id, row);
    else await planItems.insert({ ...row, day, slot, image: `${DAYS[day]}-${slot}` });
    onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{DAY_LABEL[day]} · {SLOTS.find((s) => s.id === slot)?.label}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <Field label="What to eat" className="col-span-2"><Input autoFocus value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} onKeyDown={(e) => e.key === "Enter" && save()} placeholder="e.g. 2 idlis + 1 cup sambar + curd" /></Field>
          <Field label="Calories (kcal)"><Input type="number" value={f.kcal} onChange={(e) => setF({ ...f, kcal: e.target.value })} /></Field>
          <Field label="Protein (g)"><Input type="number" value={f.protein} onChange={(e) => setF({ ...f, protein: e.target.value })} /></Field>
        </div>
        <DialogFooter><Button onClick={save} disabled={busy || (!f.title.trim())}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Tick boxes backed by plan_checks, updated instantly while the save happens. */
function useTicks() {
  const { checks } = useData();
  const [opt, setOpt] = useState<Record<string, boolean>>({});
  const ticked = useMemo(() => new Set(checks.rows.map((r) => `${r.check_date}|${r.key}`)), [checks.rows]);
  const isOn = (date: string, key: string) => { const k = `${date}|${key}`; return k in opt ? opt[k] : ticked.has(k); };
  const setTick = async (date: string, key: string, on: boolean) => {
    const k = `${date}|${key}`;
    setOpt((o) => ({ ...o, [k]: on }));
    if (on) { if (!ticked.has(k)) await checks.insert({ check_date: date, key }); }
    else { const row = checks.rows.find((r) => r.check_date === date && r.key === key); if (row) await checks.remove(row.id); }
    setOpt((o) => { const n = { ...o }; delete n[k]; return n; });
  };
  const toggle = (date: string, key: string) => setTick(date, key, !isOn(date, key));
  return { isOn, setTick, toggle };
}

const MEAL_TYPE_OF: Record<PlanSlot, "breakfast" | "lunch" | "snack" | "dinner"> = {
  breakfast: "breakfast", mid_morning: "snack", lunch: "lunch", evening: "snack", dinner: "dinner",
};

/** The planned meals for one date, shown inside the Food log: tick them off or log them as eaten in one tap. */
export function PlanToday({ date, onOpenPlan }: { date: string; onOpenPlan: () => void }) {
  const { planItems, meals } = useData();
  const { isOn, setTick } = useTicks();
  const [busy, setBusy] = useState(false);
  const dow = (parseISO(date).getDay() + 6) % 7;
  const items = SLOTS.map((s) => ({ s, it: planItems.rows.find((i) => i.day === dow && i.slot === s.id) })).filter((x) => x.it);
  if (!items.length) return null;
  const logged = (it: MealPlanItem) => meals.rows.some((m) => m.eaten_on === date && m.food === it.title);
  const logOne = async (slot: PlanSlot, it: MealPlanItem) => {
    if (!logged(it)) await meals.insert({ eaten_on: date, meal_type: MEAL_TYPE_OF[slot], food: it.title, quantity: null, calories: it.kcal, protein: it.protein, carbs: 0, fat: 0 });
    await setTick(date, `meal:${slot}`, true);
  };
  const logAll = async () => { setBusy(true); for (const { s, it } of items) if (it && !logged(it)) await logOne(s.id, it); setBusy(false); };
  const pending = items.filter(({ it }) => it && !logged(it)).length;
  const kcal = items.reduce((a, { it }) => a + (it?.kcal ?? 0), 0), protein = items.reduce((a, { it }) => a + (it?.protein ?? 0), 0);
  return (
    <Section title={`Meal plan · ${format(parseISO(date), "EEEE")}`} className="mb-4"
      action={<div className="flex items-center gap-2">
        <span className="hidden text-xs text-muted-foreground sm:inline">{num(kcal)} kcal · {num(protein)} g protein planned</span>
        <Button size="sm" variant="outline" onClick={logAll} disabled={busy || !pending}>{pending ? `Log all (${pending})` : "All logged"}</Button>
        <Button size="sm" variant="ghost" className="max-sm:px-2" onClick={onOpenPlan}>Full plan</Button>
      </div>}>
      {/* phones: one compact row per meal */}
      <div className="-mt-1 divide-y sm:hidden">
        {items.map(({ s, it }) => {
          if (!it) return null;
          const done = logged(it), on = isOn(date, `meal:${s.id}`), img = foodImage(it.image);
          return (
            <div key={s.id} className="flex items-center gap-3 py-2.5">
              <div className={cn("grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-[#f6fafc]", (done || on) && "ring-2 ring-emerald-400")}>
                {img ? <img src={img} alt="" loading="lazy" className="h-full w-full object-contain" /> : <Utensils className="h-4 w-4 text-muted-foreground" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground"><s.icon className="h-3 w-3 text-emerald-600" />{s.label} · {num(it.kcal)} kcal · P {num(it.protein, 1)} g</div>
                <p className="line-clamp-2 text-[13px] leading-snug">{it.title}</p>
              </div>
              {done
                ? <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-emerald-700"><Check className="h-4 w-4" />Logged</span>
                : <Button size="sm" variant="secondary" className="h-8 shrink-0 rounded-lg px-3" disabled={busy} onClick={() => logOne(s.id, it)}>Log</Button>}
            </div>
          );
        })}
        <div className="pt-2.5 text-xs text-muted-foreground">{num(kcal)} kcal · {num(protein)} g protein planned</div>
      </div>
      <div className="hidden gap-2 sm:grid sm:grid-cols-2 lg:grid-cols-5">
        {items.map(({ s, it }) => {
          if (!it) return null;
          const done = logged(it), on = isOn(date, `meal:${s.id}`), img = foodImage(it.image);
          return (
            <div key={s.id} className={cn("flex flex-col rounded-xl border bg-white/80 p-2.5 dark:bg-card/80", (done || on) && "border-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/30")}>
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-muted-foreground">
                <span className="flex items-center gap-1"><s.icon className="h-3.5 w-3.5 text-emerald-600" />{s.label}</span>
                <Tick size="sm" on={on} label={`${s.label} followed`} onClick={() => setTick(date, `meal:${s.id}`, !on)} />
              </div>
              <div className="grid h-14 place-items-center overflow-hidden rounded-lg bg-[#f6fafc]">
                {img ? <img src={img} alt={it.title} loading="lazy" className="h-full w-full object-contain" /> : <Utensils className="h-5 w-5 text-muted-foreground" />}
              </div>
              <p className="mt-1.5 line-clamp-3 min-h-[3.1em] text-[12px] leading-snug">{it.title}</p>
              <div className="mt-1.5 flex flex-wrap gap-1 text-[10.5px] font-medium">
                <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-amber-800">{num(it.kcal)} kcal</span>
                <span className="rounded-full bg-violet-100 px-1.5 py-0.5 text-violet-800">P {num(it.protein, 1)} g</span>
              </div>
              <Button size="sm" variant={done ? "ghost" : "secondary"} className="mt-2 h-7 text-xs" disabled={done || busy} onClick={() => logOne(s.id, it)}>
                {done ? <><Check className="h-3.5 w-3.5 text-emerald-600" /> Logged</> : "Log it"}
              </Button>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

export default function MealPlan() {
  const { planItems, checks, reviews, planSettings } = useData();
  const [weekStart, setWeekStart] = useState(() => iso(startOfWeek(new Date(), { weekStartsOn: 1 })));
  const [edit, setEdit] = useState<{ day: number; slot: PlanSlot } | null>(null);
  const [goalsOpen, setGoalsOpen] = useState(false);
  const [goalsText, setGoalsText] = useState("");
  const [loadingStarter, setLoadingStarter] = useState(false);

  const [mDay, setMDay] = useState(() => (new Date().getDay() + 6) % 7);
  const dateOf = (d: number) => iso(addDays(parseISO(weekStart), d));
  const isThisWeek = weekStart === iso(startOfWeek(new Date(), { weekStartsOn: 1 }));
  const lastWeekStart = iso(addDays(parseISO(weekStart), -7));

  const { isOn, setTick, toggle } = useTicks();
  const toggleDay = async (date: string) => {
    const keys = SLOTS.map((s) => `meal:${s.id}`);
    const all = keys.every((k) => isOn(date, k));
    for (const k of keys) if (isOn(date, k) === all) await setTick(date, k, !all);
  };

  // ───────── plan lookup ─────────
  const cell = (d: number, s: PlanSlot) => planItems.rows.find((i) => i.day === d && i.slot === s);
  const dayTotals = (d: number) => {
    const xs = planItems.rows.filter((i) => i.day === d);
    return { kcal: xs.reduce((a, i) => a + i.kcal, 0), protein: xs.reduce((a, i) => a + i.protein, 0) };
  };

  const countWeek = (ws: string, pred: (key: string) => boolean) => {
    const dates = new Set(DAYS.map((_, d) => iso(addDays(parseISO(ws), d))));
    return checks.rows.filter((r) => dates.has(r.check_date) && pred(r.key)).length;
  };
  const mealsDone = countWeek(weekStart, (k) => k.startsWith("meal:"));
  const habitsDone = countWeek(weekStart, (k) => k.startsWith("habit:"));
  const mealsTotal = planItems.rows.length;

  // ───────── weekly review ─────────
  const review = reviews.rows.find((r) => r.week_start === weekStart);
  const lastReview = reviews.rows.find((r) => r.week_start === lastWeekStart);
  const [draft, setDraft] = useState({ weight: "", waist: "", walking: "", notes: "" });
  useEffect(() => {
    setDraft({
      weight: review?.weight != null ? String(review.weight) : "", waist: review?.waist != null ? String(review.waist) : "",
      walking: review?.walking_min != null ? String(review.walking_min) : "", notes: review?.notes ?? "",
    });
  }, [review?.id, review?.weight, review?.waist, review?.walking_min, review?.notes, weekStart]); // eslint-disable-line react-hooks/exhaustive-deps
  const saveReview = (patch: Partial<WeeklyReview>) => reviews.upsert({ week_start: weekStart, ...patch }, "user_id,week_start");
  const numOrNull = (v: string) => (v.trim() === "" ? null : Number(v));

  const metricFor = (ws: string, rv: WeeklyReview | undefined) => ({
    weight: rv?.weight ?? null, waist: rv?.waist ?? null,
    walking: rv?.walking_min ?? (countWeek(ws, (k) => k === "habit:walk") ? countWeek(ws, (k) => k === "habit:walk") * 30 : null),
    strength: countWeek(ws, (k) => k === "habit:strength"),
    plan: countWeek(ws, (k) => k === "habit:plan"),
  });
  const thisM = metricFor(weekStart, review), lastM = metricFor(lastWeekStart, lastReview);
  const change = (a: number | null, b: number | null, goodWhenUp: boolean) => {
    if (a == null || b == null) return <span className="text-muted-foreground">—</span>;
    const d = Math.round((a - b) * 10) / 10;
    if (d === 0) return <span className="text-muted-foreground">0</span>;
    const good = goodWhenUp ? d > 0 : d < 0;
    return <span className={good ? "text-emerald-600" : "text-rose-600"}>{d > 0 ? "▲ +" : "▼ "}{d}</span>;
  };

  // ───────── actions ─────────
  const loadStarter = async () => {
    setLoadingStarter(true);
    const idx = (d: string) => DAYS.indexOf(d as (typeof DAYS)[number]);
    await planItems.insertMany(starter.items.map(([d, slot, title, kcal, protein]) => ({
      day: idx(d as string), slot: slot as PlanSlot, title: title as string, kcal: kcal as number, protein: protein as number, image: `${d}-${slot}`,
    })));
    if (!planSettings.rows.length) await planSettings.upsert({ goals: starter.goals }, "user_id");
    setLoadingStarter(false);
  };
  const goals = planSettings.rows[0]?.goals ?? [];
  const saveGoals = async () => {
    await planSettings.upsert({ goals: goalsText.split("\n").map((s) => s.trim()).filter(Boolean) }, "user_id");
    setGoalsOpen(false);
  };

  const weekLabel = `${format(parseISO(weekStart), "d MMM")} – ${format(addDays(parseISO(weekStart), 6), "d MMM yyyy")}`;

  if (!planItems.loading && !planItems.rows.length) {
    return (
      <Section title="Weekly meal plan">
        <Empty>
          <div className="flex flex-col items-center gap-3 py-4">
            <p>No meal plan yet. Load the 7-day Indian vegetarian plan with pictures, calories and protein for every meal.</p>
            <Button onClick={loadStarter} disabled={loadingStarter}><Plus /> {loadingStarter ? "Loading…" : "Load the 7-day plan"}</Button>
          </div>
        </Empty>
      </Section>
    );
  }

  return (
    <div className="space-y-4">
      {/* header: week switcher + progress */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Previous week" onClick={() => setWeekStart(lastWeekStart)}><ChevronLeft /></Button>
          <span className="min-w-[190px] text-center text-sm font-medium">{weekLabel}</span>
          <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Next week" onClick={() => setWeekStart(iso(addDays(parseISO(weekStart), 7)))}><ChevronRight /></Button>
          {!isThisWeek && <Button size="sm" variant="link" onClick={() => setWeekStart(iso(startOfWeek(new Date(), { weekStartsOn: 1 })))}>This week</Button>}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Meals followed" value={`${mealsDone} / ${mealsTotal || 35}`} hint="tick each meal you eat" tone={mealsDone >= (mealsTotal || 35) * 0.8 ? "good" : undefined} />
        <StatCard label="Healthy habits" value={`${habitsDone} / ${HABITS.length * 7}`} hint="daily tracker below" />
        <StatCard label="Plan average" value={`${num(Array.from({ length: 7 }, (_, d) => dayTotals(d).kcal).reduce((a, b) => a + b, 0) / 7)} kcal`} hint={`${num(Array.from({ length: 7 }, (_, d) => dayTotals(d).protein).reduce((a, b) => a + b, 0) / 7)} g protein / day`} />
        <div className="rounded-2xl border bg-card/70 p-4 shadow-soft backdrop-blur">
          <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5"><Target className="h-3.5 w-3.5" /> Plan goals</span>
            <Button size="icon" variant="ghost" className="h-6 w-6" aria-label="Edit plan goals" onClick={() => { setGoalsText(goals.join("\n")); setGoalsOpen(true); }}><Pencil /></Button>
          </div>
          {goals.length ? <ul className="space-y-0.5 text-xs">{goals.map((g) => <li key={g} className="break-words">{g}</li>)}</ul>
            : <button className="text-xs text-muted-foreground underline" onClick={() => { setGoalsText(""); setGoalsOpen(true); }}>Add your goals for this plan</button>}
        </div>
      </div>

      {/* 7-day plan grid */}
      <Section title="7-Day Meal Plan" action={<span className="flex items-center gap-1.5 text-xs text-muted-foreground"><Check className="h-3.5 w-3.5 text-emerald-500" /> Tick each meal you follow</span>}>
        <div className="-mx-2 hidden overflow-x-auto px-2 pb-1 md:block">
          <div className="min-w-[940px]">
            <div className="grid grid-cols-[92px_repeat(5,minmax(0,1fr))_52px] gap-2 pb-2 text-center">
              <div />
              {SLOTS.map((s) => (
                <div key={s.id}>
                  <div className="flex items-center justify-center gap-1.5 text-sm font-semibold"><s.icon className="h-4 w-4 text-emerald-600" />{s.label}</div>
                  <div className="text-[11px] text-muted-foreground">{s.time}</div>
                </div>
              ))}
              <div className="flex items-end justify-center text-xs font-medium text-emerald-600">Done</div>
            </div>
            <div className="space-y-2">
              {DAYS.map((_, d) => {
                const date = dateOf(d), t = dayTotals(d), isToday = date === today();
                const allDone = SLOTS.every((s) => isOn(date, `meal:${s.id}`));
                return (
                  <div key={d} className={cn("grid grid-cols-[92px_repeat(5,minmax(0,1fr))_52px] items-stretch gap-2 rounded-2xl p-1.5", isToday && "ring-2 ring-emerald-400/70")}
                    style={{ background: `hsl(${DAY_HUE[d]} 80% 96% / .75)` }}>
                    <div className="flex flex-col items-center justify-center rounded-xl py-2 text-center" style={{ background: `hsl(${DAY_HUE[d]} 70% 88%)`, color: `hsl(${DAY_HUE[d]} 55% 22%)` }}>
                      <div className="text-lg font-bold leading-none">{DAY_LABEL[d]}</div>
                      <div className="mt-1 text-[11px] opacity-80">{format(parseISO(date), "d MMM")}</div>
                      <div className="mt-1 text-[10px] tabular-nums opacity-80">{num(t.kcal)} kcal</div>
                      <div className="text-[10px] tabular-nums opacity-80">{num(t.protein)} g P</div>
                    </div>
                    {SLOTS.map((s) => {
                      const it = cell(d, s.id), on = isOn(date, `meal:${s.id}`), img = foodImage(it?.image);
                      return (
                        <div key={s.id} className={cn("group relative flex flex-col rounded-xl border bg-white/85 p-2 transition-colors dark:bg-card/80", on && "border-emerald-300 bg-emerald-50/90 dark:bg-emerald-950/30")}>
                          <div className="flex items-start gap-1.5">
                            <div className="grid h-[52px] flex-1 place-items-center overflow-hidden rounded-lg bg-[#f6fafc]">
                              {img ? <img src={img} alt={it?.title ?? ""} loading="lazy" className="h-full w-full object-contain" /> : <Utensils className="h-5 w-5 text-muted-foreground" />}
                            </div>
                            {it && <Tick size="sm" on={on} label={`${DAY_LABEL[d]} ${s.label} followed`} onClick={() => toggle(date, `meal:${s.id}`)} />}
                          </div>
                          {it ? (
                            <>
                              <p className="mt-1.5 line-clamp-3 min-h-[3.1em] text-[12px] leading-snug">{it.title}</p>
                              <div className="mt-auto flex flex-wrap gap-1 pt-1.5 text-[10.5px] font-medium">
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-amber-800"><Flame className="h-3 w-3" />{num(it.kcal)} kcal</span>
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-violet-100 px-1.5 py-0.5 text-violet-800"><span className="font-bold">P</span>{num(it.protein, 1)} g</span>
                              </div>
                              <Button size="icon" variant="ghost" aria-label="Edit meal" className="absolute right-1 top-[60px] h-6 w-6 opacity-0 group-hover:opacity-100" onClick={() => setEdit({ day: d, slot: s.id })}><Pencil /></Button>
                            </>
                          ) : (
                            <button className="mt-2 flex flex-1 items-center justify-center gap-1 text-xs text-muted-foreground hover:text-foreground" onClick={() => setEdit({ day: d, slot: s.id })}><Plus className="h-3.5 w-3.5" /> Add</button>
                          )}
                        </div>
                      );
                    })}
                    <div className="grid place-items-center">
                      <Tick on={allDone} label={`${DAY_LABEL[d]} all meals done`} onClick={() => toggleDay(date)} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* phone layout: pick a day, then one card per meal */}
        <div className="md:hidden">
          <div className="-mx-1 mb-3 grid grid-cols-7 gap-1">
            {DAYS.map((_, d) => {
              const date = dateOf(d), complete = SLOTS.every((s) => isOn(date, `meal:${s.id}`)), sel = d === mDay;
              return (
                <button key={d} type="button" onClick={() => setMDay(d)} aria-pressed={sel}
                  className={cn("relative flex flex-col items-center rounded-xl py-1.5 text-[11px] font-semibold transition-all", sel ? "text-white shadow-soft" : "bg-card/60 text-muted-foreground")}
                  style={sel ? { background: `linear-gradient(135deg, hsl(${DAY_HUE[d]} 70% 48%), hsl(${DAY_HUE[d] + 30} 70% 42%))` } : undefined}>
                  {DAY_LABEL[d]}
                  <span className="text-[10px] font-normal opacity-80">{format(parseISO(date), "d")}</span>
                  {complete && <Check className={cn("absolute -right-0.5 -top-0.5 h-3.5 w-3.5 rounded-full p-0.5 text-white", sel ? "bg-white/30" : "bg-emerald-500")} strokeWidth={3} />}
                  {date === today() && !sel && <span className="mt-0.5 h-1 w-1 rounded-full bg-emerald-500" />}
                </button>
              );
            })}
          </div>
          <div className="space-y-2">
            {SLOTS.map((s) => {
              const it = cell(mDay, s.id), date = dateOf(mDay), on = isOn(date, `meal:${s.id}`), img = foodImage(it?.image);
              return (
                <div key={s.id} className={cn("flex items-center gap-3 rounded-2xl border bg-white/85 p-2.5 dark:bg-card/80", on && "border-emerald-300 bg-emerald-50/90 dark:bg-emerald-950/30")}>
                  <div className="grid h-[68px] w-[84px] shrink-0 place-items-center overflow-hidden rounded-xl bg-[#f6fafc]">
                    {img ? <img src={img} alt={it?.title ?? ""} className="h-full w-full object-contain" /> : <Utensils className="h-5 w-5 text-muted-foreground" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground"><s.icon className="h-3.5 w-3.5 text-emerald-600" />{s.label}<span className="opacity-70">· {s.time}</span></div>
                    {it ? (
                      <>
                        <p className="mt-0.5 text-[13px] leading-snug">{it.title}</p>
                        <div className="mt-1 flex gap-1 text-[10.5px] font-medium">
                          <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-amber-800">{num(it.kcal)} kcal</span>
                          <span className="rounded-full bg-violet-100 px-1.5 py-0.5 text-violet-800">P {num(it.protein, 1)} g</span>
                        </div>
                      </>
                    ) : <button className="mt-1 text-xs text-muted-foreground underline" onClick={() => setEdit({ day: mDay, slot: s.id })}>+ Add meal</button>}
                  </div>
                  {it && (
                    <div className="flex flex-col items-center gap-2">
                      <Tick on={on} label={`${DAY_LABEL[mDay]} ${s.label} followed`} onClick={() => toggle(date, `meal:${s.id}`)} />
                      <button className="text-muted-foreground" aria-label="Edit meal" onClick={() => setEdit({ day: mDay, slot: s.id })}><Pencil className="h-3.5 w-3.5" /></button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-3 flex items-center justify-between rounded-xl bg-muted/60 px-3 py-2 text-xs">
            <span className="tabular-nums text-muted-foreground">{num(dayTotals(mDay).kcal)} kcal · {num(dayTotals(mDay).protein)} g protein</span>
            <Button size="sm" variant="outline" className="h-7" onClick={() => toggleDay(dateOf(mDay))}>
              {SLOTS.every((s) => isOn(dateOf(mDay), `meal:${s.id}`)) ? "Untick all" : "Tick all meals"}
            </Button>
          </div>
        </div>
      </Section>

      <div className="grid gap-4 lg:grid-cols-5">
        {/* daily habit tracker */}
        <Section title="Daily Health Tracker" className="min-w-0 lg:col-span-3">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[460px] text-sm">
              <thead>
                <tr className="text-xs text-muted-foreground">
                  <th className="pb-2 text-left font-medium">Healthy habit</th>
                  {DAY_LABEL.map((l, d) => (
                    <th key={l} className="pb-2 text-center font-medium">
                      <span className={cn("inline-block rounded-md px-1.5 py-0.5", dateOf(d) === today() && "bg-emerald-500 text-white")}>{l}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {HABITS.map((h) => (
                  <tr key={h.key} className="border-t">
                    <td className="py-2 pr-2">
                      <span className="flex items-center gap-2"><h.icon className="h-4 w-4 shrink-0 text-emerald-600" />
                        <span>{h.label}{h.hint && <span className="block text-[11px] text-muted-foreground">{h.hint}</span>}</span></span>
                    </td>
                    {DAYS.map((_, d) => (
                      <td key={d} className="text-center"><Tick size="sm" on={isOn(dateOf(d), h.key)} label={`${h.label} on ${DAY_LABEL[d]}`} onClick={() => toggle(dateOf(d), h.key)} /></td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <div className="min-w-0 space-y-4 lg:col-span-2">
          {/* weekly progress */}
          <Section title="Weekly Progress">
            <table className="w-full text-sm">
              <thead><tr className="text-xs text-muted-foreground"><th className="pb-2 text-left font-medium">Metric</th><th className="pb-2 text-center font-medium">This week</th><th className="pb-2 text-center font-medium">Last week</th><th className="pb-2 text-right font-medium">Change</th></tr></thead>
              <tbody>
                {([
                  ["Weight (kg)", "weight", false, "weight"], ["Waist (cm)", "waist", false, "waist"], ["Total walking (min)", "walking", true, "walking_min"],
                ] as const).map(([label, k, up, col]) => (
                  <tr key={k} className="border-t">
                    <td className="py-1.5">{label}</td>
                    <td className="px-1 text-center">
                      <Input type="number" inputMode="decimal" className="mx-auto h-7 w-[84px] text-center" aria-label={`${label} this week`}
                        placeholder={k === "walking" && thisM.walking != null && review?.walking_min == null ? String(thisM.walking) : "—"}
                        value={draft[k === "walking" ? "walking" : k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
                        onBlur={(e) => { if (e.target.value !== (review?.[col] != null ? String(review[col]) : "")) void saveReview({ [col]: numOrNull(e.target.value) } as Partial<WeeklyReview>); }} />
                    </td>
                    <td className="text-center tabular-nums text-muted-foreground">{lastM[k] ?? "—"}</td>
                    <td className="text-right tabular-nums">{change(thisM[k] ?? null, lastM[k] ?? null, up)}</td>
                  </tr>
                ))}
                <tr className="border-t"><td className="py-1.5">Strength sessions (days)</td><td className="text-center tabular-nums">{thisM.strength}</td><td className="text-center tabular-nums text-muted-foreground">{lastM.strength}</td><td className="text-right tabular-nums">{change(thisM.strength, lastM.strength, true)}</td></tr>
                <tr className="border-t"><td className="py-1.5">Meal plan followed (days)</td><td className="text-center tabular-nums">{thisM.plan} / 7</td><td className="text-center tabular-nums text-muted-foreground">{lastM.plan} / 7</td><td className="text-right tabular-nums">{change(thisM.plan, lastM.plan, true)}</td></tr>
              </tbody>
            </table>
          </Section>

          {/* weekly remarks */}
          <Section title="Weekly Remarks">
            <div className="space-y-1.5">
              {STATUS.map((s) => {
                const on = review?.status === s.id;
                return (
                  <button key={s.id} type="button" role="radio" aria-checked={on} onClick={() => saveReview({ status: on ? null : s.id })}
                    className={cn("flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-sm transition-colors hover:bg-muted/60", on && "bg-muted")} style={on ? { borderColor: s.color } : undefined}>
                    <span className="grid h-5 w-5 place-items-center rounded-md border-2" style={{ borderColor: s.color, background: on ? s.color : "transparent" }}>{on && <Check className="h-3 w-3 text-white" strokeWidth={3} />}</span>
                    {s.label}
                  </button>
                );
              })}
            </div>
            <Field label="Notes" className="mt-3">
              <Textarea rows={3} value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} placeholder="What worked, what to fix next week…"
                onBlur={() => { if (draft.notes !== (review?.notes ?? "")) void saveReview({ notes: draft.notes.trim() || null }); }} />
            </Field>
          </Section>
        </div>
      </div>

      {/* portion guide + guidelines */}
      <Section title="Portion Guide (per serving)">
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {PORTIONS.map((p) => (
            <div key={p.key} className="flex flex-col items-center rounded-xl border bg-white/70 p-3 text-center dark:bg-card/70">
              <div className="grid h-14 w-full place-items-center rounded-lg bg-[#f6fafc]"><img src={foodImage(`portion-${p.key}`)} alt={p.name} className="h-full object-contain" /></div>
              <div className="mt-2 text-sm font-semibold">{p.name}</div>
              <div className="text-[11px] leading-tight text-muted-foreground">{p.amount}</div>
              <div className="mt-2 flex flex-wrap justify-center gap-1 text-[10.5px] font-medium">
                <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-amber-800">{p.kcal} kcal</span>
                <span className="rounded-full bg-violet-100 px-1.5 py-0.5 text-violet-800">P {p.protein} g</span>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground"><span className="font-medium text-amber-700">kcal</span> = calories (energy) · <span className="font-medium text-violet-700">P</span> = protein</p>
      </Section>

      <Section title="Quick Guidelines">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {GUIDELINES.map((g, i) => (
            <div key={i} className="flex items-start gap-3 rounded-xl border bg-white/60 p-3 dark:bg-card/60">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-emerald-100 text-emerald-700"><g.icon className="h-4 w-4" /></span>
              <div className="text-sm leading-snug"><span className="font-medium">{g.title}</span> <span className="text-muted-foreground">{g.text}</span></div>
            </div>
          ))}
          <div className="flex items-start gap-3 rounded-xl border bg-white/60 p-3 dark:bg-card/60">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-emerald-100 text-emerald-700"><Wheat className="h-4 w-4" /></span>
            <div className="text-sm leading-snug text-muted-foreground">Tap any meal's pencil to change what's planned.</div>
          </div>
        </div>
      </Section>

      <ItemDialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)} day={edit?.day ?? 0} slot={edit?.slot ?? "breakfast"} item={edit ? cell(edit.day, edit.slot) : undefined} />
      <Dialog open={goalsOpen} onOpenChange={setGoalsOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Plan goals</DialogTitle></DialogHeader>
          <Field label="One goal per line"><Textarea rows={5} value={goalsText} onChange={(e) => setGoalsText(e.target.value)} placeholder={"Weight: 86 kg → 82 kg\nWalk 30 min every day"} /></Field>
          <DialogFooter><Button onClick={saveGoals}>Save</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
