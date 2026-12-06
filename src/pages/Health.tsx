import { useEffect, useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Activity, Footprints, Moon, Pencil, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  ChartTooltip, DeleteButton, RowMenu, Empty, useQuickAdd, Field, PageHeader, RangeFilter, SERIES, Section, StatCard, axisProps, gridProps, initialRange, useBusy } from "@/components/common";
import { GoalStrip } from "@/components/goals";
import { useData } from "@/lib/data";
import { daysBetween, inRange, today } from "@/lib/period";
import { currentTarget } from "@/lib/targets";
import type { HealthLog } from "@/lib/types";
import { cn, num } from "@/lib/utils";

const FIELDS: { k: keyof HealthLog; label: string; step?: string }[] = [
  { k: "weight", label: "Weight (kg)", step: "0.1" },
  { k: "sleep_hours", label: "Sleep (hrs)", step: "0.25" },
  { k: "steps", label: "Steps" },
  { k: "workout_minutes", label: "Workout (min)" },
  { k: "resting_hr", label: "Resting HR (bpm)" },
  { k: "bp_sys", label: "BP systolic" },
  { k: "bp_dia", label: "BP diastolic" },
];
const MOODS = ["😞", "😕", "😐", "🙂", "😄"];

function DailyLog({ date, setDate }: { date: string; setDate: (d: string) => void }) {
  const { health } = useData();
  const existing = health.rows.find((h) => h.log_date === date);
  const [f, setF] = useState<Partial<HealthLog>>({});
  useEffect(() => { setF(existing ?? { log_date: date }); }, [existing, date]);
  const set = (p: Partial<HealthLog>) => setF((x) => ({ ...x, ...p }));
  const { busy, run } = useBusy();
  const save = (...a: Parameters<typeof saveRaw>) => run(() => saveRaw(...a));
  const saveRaw = async () => {
    const { id: _id, ...rest } = f as HealthLog; void _id;
    await health.upsert({ ...rest, log_date: date }, "user_id,log_date");
  };
  return (
    <div id="checkin"><Section title="Daily check-in" action={<Input type="date" className="h-8 w-[150px]" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {FIELDS.map(({ k, label, step }) => (
          <Field key={k} label={label}>
            <Input type="number" inputMode="decimal" step={step ?? "1"} value={(f[k] as number | null | undefined) ?? ""}
              onChange={(e) => set({ [k]: e.target.value === "" ? null : Number(e.target.value) } as Partial<HealthLog>)} />
          </Field>
        ))}
        <Field label="Mood" className="col-span-2 sm:col-span-1">
          <div className="grid grid-cols-5 gap-1.5 sm:flex sm:flex-wrap sm:gap-1">
            {MOODS.map((m, i) => (
              <button key={m} type="button" onClick={() => set({ mood: i + 1 })} aria-label={`Mood ${i + 1}`}
                className={cn("h-11 rounded-xl border text-xl transition sm:h-9 sm:w-9 sm:rounded-md sm:text-lg", f.mood === i + 1 ? "border-foreground bg-accent" : "opacity-60 hover:opacity-100")}>
                {m}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Notes" className="col-span-2 sm:col-span-4">
          <Textarea rows={2} value={f.notes ?? ""} onChange={(e) => set({ notes: e.target.value || null })} placeholder="How did you feel? Any symptoms, medicines, workouts…" />
        </Field>
      </div>
      <div className="mt-3 flex justify-end"><Button className="max-sm:h-11 max-sm:w-full" onClick={save} disabled={busy}>{existing ? "Update day" : "Save day"}</Button></div>
    </Section></div>
  );
}

export default function HealthPage() {
  const { health, goals } = useData();
  const [date, setDate] = useState(today());
  const [range, setRange] = useState(initialRange("30d"));
  const [metric, setMetric] = useState<"Weight" | "Steps" | "Sleep" | "Workout">("Weight"); // phones show one chart at a time
  const [showAll, setShowAll] = useState(false);
  useQuickAdd(() => { setDate(today()); setTimeout(() => (document.querySelector("#checkin input[type=number]") as HTMLInputElement | null)?.focus(), 50); });

  const inR = useMemo(
    () => health.rows.filter((h) => inRange(h.log_date, range.from, range.to)).sort((a, b) => a.log_date.localeCompare(b.log_date)),
    [health.rows, range]
  );
  const avgOf = (k: keyof HealthLog) => {
    const v = inR.map((h) => h[k]).filter((x): x is number => typeof x === "number");
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const weights = inR.filter((h) => h.weight != null);
  const wFirst = weights[0]?.weight, wLast = weights.at(-1)?.weight;
  const workoutTotal = inR.reduce((s, h) => s + (h.workout_minutes ?? 0), 0);
  const workoutDays = inR.filter((h) => (h.workout_minutes ?? 0) > 0).length;

  const stepT = currentTarget(goals.rows, "avg_steps", 8000);
  const sleepT = currentTarget(goals.rows, "avg_sleep", 7);
  const weightT = currentTarget(goals.rows, "weight", 0);

  const series = useMemo(() => {
    const from = range.preset === "all" ? inR[0]?.log_date ?? today() : range.from;
    const by = new Map(inR.map((h) => [h.log_date, h]));
    return daysBetween(from, range.to > today() ? today() : range.to).slice(-180).map((d) => {
      const h = by.get(d);
      return { label: format(parseISO(d), "d MMM"), Weight: h?.weight ?? null, Steps: h?.steps ?? 0, Sleep: h?.sleep_hours ?? 0, Workout: h?.workout_minutes ?? 0 };
    });
  }, [inR, range]);

  const chart = (title: string, key: "Steps" | "Sleep" | "Workout", color: string, unit: string, target?: number) => (
    <Section title={title} className={cn(metric !== key && "max-md:hidden")}>
      <div className="h-48">
        <ResponsiveContainer>
          <BarChart data={series}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="label" {...axisProps} minTickGap={16} />
            <YAxis {...axisProps} width={44} />
            <Tooltip cursor={{ fill: "hsl(var(--muted))" }} content={<ChartTooltip format={(v) => `${num(v, 1)} ${unit}`} />} />
            {target ? <ReferenceLine y={target} stroke="hsl(var(--muted-foreground))" strokeDasharray="4 4" /> : null}
            <Bar dataKey={key} fill={color} radius={[4, 4, 0, 0]} maxBarSize={18} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Section>
  );

  return (
    <>
      <PageHeader title="Health" description="One quick check-in per day. Trends and goals update automatically." />
      <GoalStrip domain="health" />
      <div className="mb-4"><DailyLog date={date} setDate={setDate} /></div>

      <div className="mb-3"><RangeFilter value={range} onChange={setRange} /></div>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Weight" icon={<Scale />} value={wLast != null ? `${num(wLast, 1)} kg` : "—"}
          tone={wFirst != null && wLast != null ? (wLast <= wFirst ? "good" : "warn") : undefined}
          hint={wFirst != null && wLast != null ? `${wLast - wFirst >= 0 ? "+" : ""}${num(wLast - wFirst, 1)} kg in range${weightT.fromGoal ? ` · goal ${weightT.value} kg` : ""}` : undefined} />
        <StatCard label="Avg steps" icon={<Footprints />} value={num(avgOf("steps"))} tone={(avgOf("steps") ?? 0) >= stepT.value ? "good" : "warn"} hint={`target ${num(stepT.value)}`} />
        <StatCard label="Avg sleep" icon={<Moon />} value={avgOf("sleep_hours") != null ? `${num(avgOf("sleep_hours"), 1)} h` : "—"} tone={(avgOf("sleep_hours") ?? 0) >= sleepT.value ? "good" : "warn"} hint={`target ${sleepT.value} h`} />
        <StatCard label="Workouts" icon={<Activity />} value={`${workoutDays} days`} hint={`${num(workoutTotal)} min total`} />
      </div>

      {inR.length ? (
        <>
        <div className="mb-2 grid grid-cols-4 gap-1 rounded-xl bg-muted/70 p-1 md:hidden" role="tablist" aria-label="Chart">
          {(["Weight", "Steps", "Sleep", "Workout"] as const).map((m) => (
            <button key={m} type="button" role="tab" aria-selected={metric === m} onClick={() => setMetric(m)}
              className={cn("rounded-lg py-1.5 text-xs font-medium transition", metric === m ? "bg-card text-foreground shadow-soft" : "text-muted-foreground")}>{m}</button>
          ))}
        </div>
        <div className="mb-4 grid gap-4 lg:grid-cols-2">
          <Section title="Weight trend" className={cn(metric !== "Weight" && "max-md:hidden")}>
            <div className="h-48">
              <ResponsiveContainer>
                <LineChart data={series}>
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="label" {...axisProps} minTickGap={16} />
                  <YAxis {...axisProps} width={40} domain={["dataMin - 1", "dataMax + 1"]} tickFormatter={(v) => num(v, 0)} />
                  <Tooltip content={<ChartTooltip format={(v) => `${num(v, 1)} kg`} />} />
                  {weightT.fromGoal && <ReferenceLine y={weightT.value} stroke="hsl(var(--muted-foreground))" strokeDasharray="4 4" />}
                  <Line dataKey="Weight" stroke={SERIES[6]} strokeWidth={2} dot={{ r: 3 }} connectNulls />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Section>
          {chart("Steps", "Steps", SERIES[0], "steps", stepT.value)}
          {chart("Sleep", "Sleep", SERIES[3], "h", sleepT.value)}
          {chart("Workout minutes", "Workout", SERIES[5], "min")}
        </div>
        </>
      ) : <Empty>No check-ins in this range yet.</Empty>}

      <Section title="Log history">
        {inR.length ? (<>
          <div className="md:hidden">
            <div className="grid grid-cols-[1fr_repeat(4,52px)_32px] items-center gap-1 pb-1 text-[10.5px] font-medium uppercase tracking-wide text-muted-foreground">
              <span>Day</span><span className="text-right">kg</span><span className="text-right">Sleep</span><span className="text-right">Steps</span><span className="text-right">Wkt</span><span />
            </div>
            <div className="divide-y">
              {[...inR].reverse().slice(0, showAll ? undefined : 10).map((h) => (
                <div key={h.id} className="grid grid-cols-[1fr_repeat(4,52px)_32px] items-center gap-1 py-1.5 text-[13px] tabular-nums">
                  <span className="truncate">{format(parseISO(h.log_date), "EEE d")} {h.mood ? MOODS[h.mood - 1] : ""}</span>
                  <span className="text-right">{h.weight ?? "—"}</span>
                  <span className="text-right">{h.sleep_hours != null ? `${h.sleep_hours}h` : "—"}</span>
                  <span className="text-right">{h.steps != null ? (h.steps >= 1000 ? `${num(h.steps / 1000, 1)}k` : h.steps) : "—"}</span>
                  <span className="text-right">{h.workout_minutes ? `${h.workout_minutes}m` : "—"}</span>
                  <RowMenu onEdit={() => { setDate(h.log_date); window.scrollTo({ top: 0, behavior: "smooth" }); }} onDelete={() => health.remove(h.id)} />
                </div>
              ))}
            </div>
            {inR.length > 10 && (
              <Button variant="ghost" size="sm" className="mt-1 w-full" onClick={() => setShowAll(!showAll)}>{showAll ? "Show fewer" : `Show all ${inR.length} days`}</Button>
            )}
          </div>
          <div className="hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead><TableHead className="text-right">Weight</TableHead><TableHead className="text-right">Sleep</TableHead>
                <TableHead className="text-right">Steps</TableHead><TableHead className="text-right">Workout</TableHead><TableHead className="text-right">Water</TableHead>
                <TableHead className="text-right">HR</TableHead><TableHead>BP</TableHead><TableHead>Mood</TableHead><TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {[...inR].reverse().map((h) => (
                <TableRow key={h.id}>
                  <TableCell className="whitespace-nowrap">{format(parseISO(h.log_date), "EEE d MMM")}</TableCell>
                  <TableCell className="text-right tabular-nums">{h.weight ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{h.sleep_hours ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{h.steps != null ? num(h.steps) : "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{h.workout_minutes ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{h.water_liters ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{h.resting_hr ?? "—"}</TableCell>
                  <TableCell className="tabular-nums">{h.bp_sys ? `${h.bp_sys}/${h.bp_dia ?? "?"}` : "—"}</TableCell>
                  <TableCell>{h.mood ? MOODS[h.mood - 1] : ""}</TableCell>
                  <TableCell className="w-20 text-right">
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground" onClick={() => { setDate(h.log_date); window.scrollTo({ top: 0, behavior: "smooth" }); }}><Pencil /></Button>
                    <DeleteButton onConfirm={() => health.remove(h.id)} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </div>
        </>) : <Empty>Nothing logged yet.</Empty>}
      </Section>
    </>
  );
}
