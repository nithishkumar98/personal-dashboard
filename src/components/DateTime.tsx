import { format, parseISO, subDays } from "date-fns";
import { CalendarDays, Clock } from "lucide-react";
import { iso, today } from "@/lib/period";
import { cn } from "@/lib/utils";

// Native date/time inputs render inconsistently on phones (iOS Safari ignores their width and centres the text).
// These show our own formatted pill and lay the real input invisibly on top, so a tap still opens the phone's picker.

const pill = "relative flex h-11 min-w-0 items-center gap-2 overflow-hidden rounded-xl border border-input bg-background/70 px-3 text-sm shadow-sm focus-within:ring-2 focus-within:ring-ring/60";
const hidden = "absolute inset-0 h-full w-full cursor-pointer opacity-0 [color-scheme:light]";

const dayLabel = (d: string) => {
  if (!d) return "Pick a date";
  const t = today(), y = iso(subDays(new Date(), 1));
  const dt = parseISO(d);
  return d === t ? `Today, ${format(dt, "d MMM")}` : d === y ? `Yesterday, ${format(dt, "d MMM")}` : format(dt, "EEE, d MMM yyyy");
};
const timeLabel = (t: string | null | undefined) => (t ? format(parseISO(`2000-01-01T${t}`), "h:mm a") : "Add time");
const nowTime = () => format(new Date(), "HH:mm");

export function DatePill({ value, onChange, className, label = "Date" }: { value: string; onChange: (v: string) => void; className?: string; label?: string }) {
  return (
    <label className={cn(pill, className)}>
      <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" />
      <span className="truncate">{dayLabel(value)}</span>
      <input type="date" aria-label={label} className={hidden} value={value} onChange={(e) => e.target.value && onChange(e.target.value)} />
    </label>
  );
}

export function TimePill({ value, onChange, className }: { value: string | null | undefined; onChange: (v: string | null) => void; className?: string }) {
  return (
    <label className={cn(pill, className)}>
      <Clock className="h-4 w-4 shrink-0 text-muted-foreground" />
      <span className={cn("truncate tabular-nums", !value && "text-muted-foreground")}>{timeLabel(value)}</span>
      <input type="time" aria-label="Time" className={hidden} value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} />
    </label>
  );
}

/** Date + time with one-tap shortcuts. Stacks on phones, sits side by side on wider screens. */
export function DateTimeField({ date, time, onDate, onTime }: { date: string; time: string | null | undefined; onDate: (d: string) => void; onTime: (t: string | null) => void }) {
  const y = iso(subDays(new Date(), 1));
  const chip = (on: boolean) => cn("rounded-full border px-3 py-1 text-xs font-medium transition active:scale-95", on ? "border-transparent bg-foreground text-background" : "bg-card/70 text-muted-foreground");
  return (
    <div className="grid gap-2">
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] gap-2">
        <DatePill value={date} onChange={onDate} />
        <TimePill value={time} onChange={onTime} />
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={chip(date === today())} onClick={() => onDate(today())}>Today</button>
        <button type="button" className={chip(date === y)} onClick={() => onDate(y)}>Yesterday</button>
        <button type="button" className={chip(false)} onClick={() => { onDate(today()); onTime(nowTime()); }}>Now</button>
      </div>
    </div>
  );
}
