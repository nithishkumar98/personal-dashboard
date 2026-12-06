import { pmName } from "@/lib/types";
import { useMemo, useState } from "react";
import { addMonths, endOfMonth, format, parseISO, startOfMonth } from "date-fns";
import { ChevronLeft, ChevronRight, Pencil, Plus, Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DeleteButton, Empty } from "@/components/common";
import { dueIn } from "@/lib/autopay";
import { useData } from "@/lib/data";
import { today } from "@/lib/period";
import type { Expense } from "@/lib/types";
import { cn, compact, money } from "@/lib/utils";

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Month grid of daily spending; click a day to see, add or edit that day's expenses. */
export function ExpenseCalendar({ expenses, onAdd, onEdit, colorOf }: {
  expenses: Expense[]; onAdd: (date: string) => void; onEdit: (e: Expense) => void; colorOf: (cat: string) => string;
}) {
  const { autopays, expenses: store, methods } = useData();
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [sel, setSel] = useState(today());
  const key = format(month, "yyyy-MM");

  const byDay = useMemo(() => {
    const m = new Map<string, { total: number; items: Expense[] }>();
    expenses.filter((e) => e.spent_on.startsWith(key)).forEach((e) => {
      const cur = m.get(e.spent_on) ?? { total: 0, items: [] };
      cur.total += e.amount; cur.items.push(e); cur.items.sort((a, b) => (a.spent_time ?? "").localeCompare(b.spent_time ?? "")); m.set(e.spent_on, cur);
    });
    return m;
  }, [expenses, key]);
  const dues = useMemo(() => {
    const m = new Map<string, string[]>();
    autopays.rows.filter((a) => a.is_active).forEach((a) => {
      const d = dueIn(month, a.day_of_month);
      if (d >= a.start_date) m.set(d, [...(m.get(d) ?? []), a.name]);
    });
    return m;
  }, [autopays.rows, month]);

  const monthTotal = [...byDay.values()].reduce((s, d) => s + d.total, 0);
  const max = Math.max(1, ...[...byDay.values()].map((d) => d.total));
  const lead = (month.getDay() + 6) % 7; // Monday first
  const count = endOfMonth(month).getDate();
  const cells = Array.from({ length: Math.ceil((lead + count) / 7) * 7 }, (_, i) => (i < lead || i >= lead + count ? null : format(new Date(month.getFullYear(), month.getMonth(), i - lead + 1), "yyyy-MM-dd")));
  const day = byDay.get(sel);
  const selDues = dues.get(sel) ?? [];
  const peak = [...byDay.entries()].sort((a, b) => b[1].total - a[1].total)[0];
  const spendDays = byDay.size;

  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <div className="rounded-2xl border border-white/40 bg-card/75 p-3 shadow-soft backdrop-blur-xl dark:border-white/[0.07] dark:bg-card/65 sm:p-4 lg:col-span-3">
        <div className="mb-3 flex items-center gap-2">
          <Button size="icon" variant="outline" className="h-8 w-8" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}><ChevronLeft /></Button>
          <div className="min-w-0 flex-1 text-center">
            <p className="text-sm font-semibold">{format(month, "MMMM yyyy")}</p>
            <p className="text-xs text-muted-foreground tabular-nums">{money(monthTotal)} · {spendDays} spending day{spendDays === 1 ? "" : "s"}{peak && ` · peak ${format(parseISO(peak[0]), "d MMM")}`}</p>
          </div>
          <Button size="icon" variant="outline" className="h-8 w-8" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}><ChevronRight /></Button>
          <Button size="sm" variant="ghost" className="h-8" onClick={() => { setMonth(startOfMonth(new Date())); setSel(today()); }}>Today</Button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-muted-foreground">{WEEK.map((w) => <div key={w} className="py-1">{w}</div>)}</div>
        <div className="grid grid-cols-7 gap-1">
          {cells.map((d, i) => {
            if (!d) return <div key={i} />;
            const info = byDay.get(d), due = dues.get(d), isSel = d === sel, isToday = d === today();
            const heat = info ? 0.12 + 0.5 * (info.total / max) : 0;
            return (
              <button key={d} type="button" onClick={() => setSel(d)} aria-label={`${format(parseISO(d), "d MMMM")}${info ? `, spent ${info.total}` : ""}`} aria-pressed={isSel}
                className={cn("relative flex min-h-[56px] flex-col items-center rounded-lg border p-1 text-xs transition-all sm:min-h-[72px] sm:p-1.5",
                  isSel ? "border-foreground ring-1 ring-foreground" : "border-transparent hover:border-border", isToday && !isSel && "border-[hsl(var(--brand))]")}
                style={info ? { background: `hsl(var(--brand) / ${heat})` } : undefined}>
                <span className={cn("font-medium", isToday && "text-brand")}>{format(parseISO(d), "d")}</span>
                {info && <span className="mt-auto text-[10px] font-semibold tabular-nums leading-tight sm:text-[11px]">{compact(info.total)}</span>}
                {info && info.items.length > 1 && <span className="absolute right-1 top-1 text-[9px] text-muted-foreground">{info.items.length}</span>}
                {due && <Repeat className="absolute bottom-1 left-1 h-2.5 w-2.5 text-muted-foreground" aria-label="Auto-pay due" />}
              </button>
            );
          })}
        </div>
        <p className="mt-2 flex items-center gap-1 text-[11px] text-muted-foreground"><Repeat className="h-3 w-3" /> auto-pay due · darker day = higher spend</p>
      </div>

      <div className="rounded-2xl border border-white/40 bg-card/75 p-4 shadow-soft backdrop-blur-xl dark:border-white/[0.07] dark:bg-card/65 lg:col-span-2">
        <div className="mb-3 flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{format(parseISO(sel), "EEEE, d MMMM")}</p>
            <p className="text-xs text-muted-foreground tabular-nums">{day ? `${money(day.total)} across ${day.items.length} expense${day.items.length === 1 ? "" : "s"}` : "Nothing spent"}</p>
          </div>
          <Button size="sm" onClick={() => onAdd(sel)}><Plus /> Add</Button>
        </div>
        {selDues.length > 0 && (
          <div className="mb-2 space-y-1">
            {selDues.map((n) => <p key={n} className="flex items-center gap-1.5 rounded-lg bg-muted/60 px-2 py-1 text-xs"><Repeat className="h-3 w-3" />{n} auto-pay due</p>)}
          </div>
        )}
        {day ? (
          <ul className="space-y-1.5">
            {day.items.map((e) => {
              const m = methods.rows.find((x) => x.id === e.payment_method_id);
              return (
                <li key={e.id} className="flex items-center gap-2 rounded-xl border bg-card/60 p-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: colorOf(e.category) }} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{e.note || e.category}</p>
                    <p className="truncate text-xs text-muted-foreground">{e.spent_time ? `${format(parseISO(`2000-01-01T${e.spent_time}`), "h:mm a")} · ` : ""}{e.category} · {m ? pmName(m) : e.payment_method ?? "—"}</p>
                  </div>
                  <span className="text-sm font-medium tabular-nums">{money(e.amount)}</span>
                  <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground" aria-label="Edit expense" onClick={() => onEdit(e)}><Pencil /></Button>
                  <DeleteButton onConfirm={() => store.remove(e.id)} />
                </li>
              );
            })}
          </ul>
        ) : <Empty>No expenses on this day.</Empty>}
      </div>
    </div>
  );
}
