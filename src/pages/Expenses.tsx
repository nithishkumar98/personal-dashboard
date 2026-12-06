import { useEffect, useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CalendarDays, Pencil, Repeat, Plus, Search, Settings, Wallet, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { ExpenseCalendar } from "@/components/ExpenseCalendar";
import { DateTimeField } from "@/components/DateTime";
import { ChipGroup, FilterGroup, FilterSheet, MobileFilterBar, RangeChips } from "@/components/FilterSheet";
import { RANGE_LABELS } from "@/lib/period";
import { kindIcon } from "@/components/PaymentMethods";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCategories } from "@/lib/autopay";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  ChartTooltip, DeleteButton, ListRow, MultiFilter, useQuickAdd, Empty, Field, PageHeader, RangeFilter, SERIES, Section, StatCard,
  axisProps, gridProps, initialRange, useBusy } from "@/components/common";
import { GoalStrip } from "@/components/goals";
import { useData } from "@/lib/data";
import { daysBetween, inRange, today } from "@/lib/period";
import { ordinal } from "@/components/AutopayForm";
import { IncomeForm, TransferForm } from "@/components/MoneyForms";
import { MoneyMovements } from "@/components/MoneyMovements";
import { BankBalances } from "@/components/BankBalances";
import { KIND_TO_TYPE, PAY_TYPES, normType, pmDetail, type Expense, pmName, pmLabel } from "@/lib/types";
import { cn, money, compact } from "@/lib/utils";

const fmtTime = (t: string) => format(parseISO(`2000-01-01T${t}`), "h:mm a");
const blank = (): Partial<Expense> => ({ spent_on: today(), amount: 0, category: "Food & Dining", payment_method: "UPI", payment_method_id: null, payment_type: "UPI", spent_time: format(new Date(), "HH:mm"), note: "" });

export function ExpenseDialog({ open, onOpenChange, initial, defaultDate }: { open: boolean; onOpenChange: (o: boolean) => void; initial?: Expense | null; defaultDate?: string }) {
  const { expenses, methods, autopays, runs } = useData();
  const navigate = useNavigate();
  const cats = useCategories();
  const [mode, setMode] = useState<"expense" | "income" | "transfer">("expense");
  const [recurring, setRecurring] = useState(false);
  const [recDay, setRecDay] = useState(1);
  const [recName, setRecName] = useState("");
  const [e, setE] = useState<Partial<Expense>>(blank());
  useEffect(() => { if (open) setE(initial ?? { ...blank(), category: cats.list[0] ?? "Other", ...(defaultDate ? { spent_on: defaultDate } : {}) }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [open, initial, defaultDate]);
  const set = (p: Partial<Expense>) => setE((x) => ({ ...x, ...p }));
  useEffect(() => { if (open) { setRecurring(false); setRecName(""); setMode("expense"); } }, [open, initial]);
  useEffect(() => { if (!recurring && e.spent_on) setRecDay(Number(e.spent_on.slice(8, 10))); }, [e.spent_on, recurring]);
  const curType = normType(e.payment_type ?? e.payment_method);
  const { busy, run } = useBusy();
  const save = (...a: Parameters<typeof saveRaw>) => run(() => saveRaw(...a));
  const saveRaw = async (another = false) => {
    if (!e.amount || !e.category) return;
    const row = { ...e, payment_type: curType };
    if (initial) await expenses.update(initial.id, row);
    else {
      const saved = await expenses.insert(row);
      if (saved && recurring) {
        const a = await autopays.insert({
          name: recName.trim() || e.note?.trim() || e.category!, amount: e.amount, day_of_month: recDay, category: e.category,
          method_id: e.payment_method_id ?? null, start_date: e.spent_on!, is_active: true,
        });
        // this expense is the first occurrence when it falls on the debit day
        if (a && Number(e.spent_on!.slice(8, 10)) === recDay) await runs.insert({ autopay_id: a.id, due_date: e.spent_on!, status: "confirmed", expense_id: saved.id });
      }
    }
    if (another) setRecurring(false);
    if (another) setE({ ...blank(), spent_on: e.spent_on, payment_method: e.payment_method, payment_method_id: e.payment_method_id, payment_type: e.payment_type });
    else onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-h-[92vh]">
        <DialogHeader><DialogTitle>{initial ? "Edit expense" : "Add transaction"}</DialogTitle></DialogHeader>
        {!initial && (
          <Tabs value={mode} onValueChange={(v) => setMode(v as typeof mode)}>
            <TabsList className="w-full" aria-label="Transaction type">
              <TabsTrigger value="expense" className="flex-1">Expense</TabsTrigger>
              <TabsTrigger value="income" className="flex-1">Income</TabsTrigger>
              <TabsTrigger value="transfer" className="flex-1">Transfer</TabsTrigger>
            </TabsList>
          </Tabs>
        )}
        {!initial && mode === "income" && <IncomeForm defaultDate={defaultDate} onDone={() => onOpenChange(false)} />}
        {!initial && mode === "transfer" && <TransferForm defaultDate={defaultDate} onDone={() => onOpenChange(false)} />}
        {(initial || mode === "expense") && (<>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Amount (₹)">
            <Input autoFocus type="number" inputMode="decimal" value={e.amount || ""} onChange={(x) => set({ amount: Number(x.target.value) })}
              onKeyDown={(k) => k.key === "Enter" && save()} />
          </Field>
          <Field label="Date & time" className="min-w-0">
            <DateTimeField date={e.spent_on ?? ""} time={e.spent_time} onDate={(d) => set({ spent_on: d })} onTime={(t) => set({ spent_time: t })} />
          </Field>
          <Field label="Category">
            <Select value={e.category} onValueChange={(c) => set({ category: c })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{(cats.list.includes(e.category ?? "") ? cats.list : [...cats.list, e.category!]).filter(Boolean).map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="Paid from (card / account)" className="min-w-0">
            <Select value={e.payment_method_id ? `pm:${e.payment_method_id}` : "none"}
              onValueChange={(v) => {
                if (v === "manage") { onOpenChange(false); navigate("/settings?tab=cards"); return; }
                if (v === "none") { set({ payment_method_id: null, payment_method: curType }); return; }
                const m = methods.rows.find((x) => x.id === v.slice(3));
                if (m) set({ payment_method_id: m.id, payment_method: pmName(m), payment_type: KIND_TO_TYPE[m.kind] ?? (curType === "Cash" || curType === "Credit card" ? "UPI" : curType) });
              }}>
              <SelectTrigger className="w-full [&>span]:truncate [&>span]:text-left"><SelectValue placeholder="Choose…" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Not specified</SelectItem>
                {methods.rows.filter((m) => m.is_active || m.id === e.payment_method_id).map((m) => (
                  <SelectItem key={m.id} value={`pm:${m.id}`}>{(() => { const extra = m.alias?.trim() ? [m.bank_name, m.card_name].filter(Boolean).join(" · ") : m.card_name; return `${pmLabel(m)}${extra ? ` · ${extra}` : ""}`; })()}</SelectItem>
                ))}
                <SelectItem value="manage">⚙ Add or manage cards & accounts…</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Payment type" className="sm:col-span-2">
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Payment type">
              {PAY_TYPES.map((t) => (
                <button key={t} type="button" role="radio" aria-checked={curType === t}
                  onClick={() => set({ payment_type: t, ...(e.payment_method_id ? {} : { payment_method: t }) })}
                  className={cn("rounded-full border px-3 py-1 text-xs font-medium transition-colors", curType === t ? "border-transparent bg-foreground text-background" : "bg-card/60 text-muted-foreground hover:text-foreground")}>
                  {t}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Note" className="sm:col-span-2">
            <Input value={e.note ?? ""} onChange={(x) => set({ note: x.target.value })} placeholder="What was it for?" onKeyDown={(k) => k.key === "Enter" && save()} />
          </Field>
          {!initial && (
            <div className="rounded-xl border bg-muted/40 p-3 sm:col-span-2">
              <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                <input type="checkbox" className="h-4 w-4 accent-[hsl(var(--brand))]" checked={recurring} onChange={(x) => setRecurring(x.target.checked)} />
                <Repeat className="h-4 w-4 text-muted-foreground" /> Recurring / auto-pay?
              </label>
              {recurring && (
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Name (optional)"><Input value={recName} onChange={(x) => setRecName(x.target.value)} placeholder={e.note || e.category || "e.g. Netflix"} /></Field>
                  <Field label="Debited on day">
                    <Select value={String(recDay)} onValueChange={(v) => setRecDay(Number(v))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent className="max-h-64">{Array.from({ length: 31 }, (_, i) => i + 1).map((d) => <SelectItem key={d} value={String(d)}>{ordinal(d)} of every month</SelectItem>)}</SelectContent>
                    </Select>
                  </Field>
                  <p className="text-xs text-muted-foreground sm:col-span-2">Same amount, category and card/account every month. You'll get a notification on the day to confirm it was debited.</p>
                </div>
              )}
            </div>
          )}
        </div>
        <DialogFooter className="gap-2">
          {!initial && <Button variant="outline" onClick={() => save(true)} disabled={busy}>Save & add another</Button>}
          <Button onClick={() => save()} disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
        </DialogFooter>
        </>)}
      </DialogContent>
    </Dialog>
  );
}

export default function ExpensesPage() {
  const { expenses, methods } = useData();
  const navigate = useNavigate();
  const cats_ = useCategories();
  const [newDate, setNewDate] = useState<string | undefined>();
  const methodById = useMemo(() => new Map(methods.rows.map((m) => [m.id, m])), [methods.rows]);
  const [range, setRange] = useState(initialRange("month"));
  const [cats, setCats] = useState<string[]>([]);
  const [pms, setPms] = useState<string[]>([]);
  const [types, setTypes] = useState<string[]>([]);
  const [banks, setBanks] = useState<string[]>([]);
  const [minAmt, setMinAmt] = useState("");
  const [maxAmt, setMaxAmt] = useState("");
  const [q, setQ] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  useQuickAdd(() => { setEditing(null); setOpen(true); });

  const pmKey = (e: Expense) => (e.payment_method_id ? `pm:${e.payment_method_id}` : e.payment_method ? `type:${e.payment_method}` : "type:Other");
  const typeOf = (e: Expense) => normType(e.payment_type ?? e.payment_method);
  const baseFiltered = useMemo(
    () => {
      const lo = minAmt === "" ? -Infinity : Number(minAmt), hi = maxAmt === "" ? Infinity : Number(maxAmt);
      return expenses.rows
        .filter((e) => !cats.length || cats.includes(e.category))
        .filter((e) => !pms.length || pms.includes(pmKey(e)))
        .filter((e) => !types.length || types.includes(normType(e.payment_type ?? e.payment_method)))
        .filter((e) => !banks.length || banks.includes(methodById.get(e.payment_method_id ?? "")?.bank_name ?? ""))
        .filter((e) => e.amount >= lo && e.amount <= hi)
        .filter((e) => !q || `${e.note ?? ""} ${e.category} ${e.payment_method ?? ""}`.toLowerCase().includes(q.toLowerCase()))
        .sort((a, b) => b.spent_on.localeCompare(a.spent_on) || (b.spent_time ?? "").localeCompare(a.spent_time ?? ""));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [expenses.rows, cats, pms, types, banks, minAmt, maxAmt, q, methodById]
  );
  const filtered = useMemo(() => baseFiltered.filter((e) => inRange(e.spent_on, range.from, range.to)), [baseFiltered, range]);
  const activeFilters = (cats.length ? 1 : 0) + (pms.length ? 1 : 0) + (types.length ? 1 : 0) + (banks.length ? 1 : 0) + (minAmt !== "" || maxAmt !== "" ? 1 : 0) + (q ? 1 : 0) + (range.preset !== "month" ? 1 : 0);
  const clearAll = () => { setCats([]); setPms([]); setTypes([]); setBanks([]); setMinAmt(""); setMaxAmt(""); setQ(""); setRange(initialRange("month")); };
  const bankOptions = [...new Set(methods.rows.map((m) => m.bank_name).filter((b): b is string => !!b))].sort();

  const byMethod = useMemo(() => {
    const m = new Map<string, { label: string; detail: string; value: number; count: number }>();
    filtered.forEach((e) => {
      const k = pmKey(e), pm = e.payment_method_id ? methodById.get(e.payment_method_id) : undefined;
      const cur = m.get(k) ?? { label: (pm ? pmName(pm) : undefined) ?? e.payment_method ?? "Other", detail: pm ? pmDetail(pm) : "", value: 0, count: 0 };
      cur.value += e.amount; cur.count += 1; m.set(k, cur);
    });
    return [...m.entries()].map(([key, v]) => ({ key, ...v })).sort((a, b) => b.value - a.value);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtered, methodById]);

  const byType = useMemo(() => {
    const m = new Map<string, { type: string; value: number; count: number }>();
    filtered.forEach((e) => { const t = typeOf(e), c = m.get(t) ?? { type: t, value: 0, count: 0 }; c.value += e.amount; c.count++; m.set(t, c); });
    return [...m.values()].sort((a, b) => b.value - a.value);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtered]);
  const total = filtered.reduce((s, e) => s + e.amount, 0);
  const firstDay = range.preset === "all" ? filtered.at(-1)?.spent_on ?? today() : range.from;
  const lastDay = range.to > today() ? today() : range.to;
  const days = Math.max(1, daysBetween(firstDay, lastDay).length);

  const byCategory = useMemo(() => {
    const m = new Map<string, number>();
    filtered.forEach((e) => m.set(e.category, (m.get(e.category) ?? 0) + e.amount));
    const sorted = [...m.entries()].sort((a, b) => b[1] - a[1]);
    // Top 7 keep their own colour; rest fold into "Other"
    const top = sorted.slice(0, 7).map(([name, value]) => ({ name, value }));
    const rest = sorted.slice(7).reduce((s, [, v]) => s + v, 0);
    return rest ? [...top, { name: "Everything else", value: rest }] : top;
  }, [filtered]);
  // Colour follows the category, not its rank
  // Colour follows the category (ranked by all-time spend so it never changes with filters); 8th+ are grey.
  const colorRank = useMemo(() => {
    const m = new Map<string, number>();
    expenses.rows.forEach((e) => m.set(e.category, (m.get(e.category) ?? 0) + e.amount));
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c);
  }, [expenses.rows]);
  const colorOf = (name: string) => {
    const i = colorRank.indexOf(name);
    return i < 0 || i > 7 ? "hsl(var(--muted-foreground))" : SERIES[i];
  };

  const daily = useMemo(() => {
    const span = daysBetween(firstDay, lastDay);
    const m = new Map<string, number>();
    filtered.forEach((e) => m.set(e.spent_on, (m.get(e.spent_on) ?? 0) + e.amount));
    if (span.length > 62) {
      const months = new Map<string, number>();
      filtered.forEach((e) => months.set(e.spent_on.slice(0, 7), (months.get(e.spent_on.slice(0, 7)) ?? 0) + e.amount));
      return [...months.entries()].sort().map(([k, v]) => ({ label: format(parseISO(k + "-01"), "MMM yy"), Spent: v }));
    }
    return span.map((d) => ({ label: format(parseISO(d), "d MMM"), Spent: m.get(d) ?? 0 }));
  }, [filtered, firstDay, lastDay]);

  return (
    <>
      <PageHeader title="Daily Expenses" description="Track every rupee against your weekly, monthly and yearly budgets.">
        <Button variant="outline" onClick={() => navigate("/settings?tab=cards")}><Settings /> Configure</Button>
        <Button onClick={() => { setEditing(null); setNewDate(undefined); setOpen(true); }}><Plus /> Add transaction</Button>
      </PageHeader>
      <GoalStrip domain="expense" />
      <BankBalances />

      {/* phones: search + Filters sheet */}
      <MobileFilterBar search={q} onSearch={setQ} placeholder="Search notes, categories" count={activeFilters - (q ? 1 : 0)} onOpen={() => setFilterOpen(true)}
        chips={[
          ...(range.preset !== "month" ? [{ label: range.preset === "custom" ? `${range.from} → ${range.to}` : RANGE_LABELS[range.preset], onRemove: () => setRange(initialRange("month")) }] : []),
          ...cats.map((c) => ({ label: c, onRemove: () => setCats(cats.filter((x) => x !== c)) })),
          ...types.map((t) => ({ label: t, onRemove: () => setTypes(types.filter((x) => x !== t)) })),
          ...pms.map((k) => { const m = methodById.get(k.slice(3)); return { label: m ? pmLabel(m) : k, onRemove: () => setPms(pms.filter((x) => x !== k)) }; }),
          ...banks.map((b) => ({ label: b, onRemove: () => setBanks(banks.filter((x) => x !== b)) })),
          ...(minAmt !== "" || maxAmt !== "" ? [{ label: `₹${minAmt || 0} – ${maxAmt ? `₹${maxAmt}` : "any"}`, onRemove: () => { setMinAmt(""); setMaxAmt(""); } }] : []),
        ]} />
      <FilterSheet open={filterOpen} onOpenChange={setFilterOpen} onClear={clearAll}
        resultLabel={`Show ${filtered.length} transaction${filtered.length === 1 ? "" : "s"}`}>
        <FilterGroup title="Date"><RangeChips value={range} onChange={setRange} /></FilterGroup>
        <FilterGroup title="Category" hint={cats.length ? `${cats.length} selected` : "All"}>
          <ChipGroup multi value={cats} onChange={setCats} options={cats_.list.map((c) => ({ value: c, label: c, dot: colorOf(c) }))} />
        </FilterGroup>
        <FilterGroup title="Payment type" hint={types.length ? `${types.length} selected` : "All"}>
          <ChipGroup multi value={types} onChange={setTypes} options={PAY_TYPES.map((t) => ({ value: t, label: t }))} />
        </FilterGroup>
        {methods.rows.length > 0 && (
          <FilterGroup title="Paid from" hint={pms.length ? `${pms.length} selected` : "All"}>
            <ChipGroup multi value={pms} onChange={setPms} options={methods.rows.map((m) => ({ value: `pm:${m.id}`, label: pmLabel(m), dot: m.color ?? undefined }))} />
          </FilterGroup>
        )}
        {bankOptions.length > 1 && (
          <FilterGroup title="Bank"><ChipGroup multi value={banks} onChange={setBanks} options={bankOptions.map((b) => ({ value: b, label: b }))} /></FilterGroup>
        )}
        <FilterGroup title="Amount">
          <div className="grid grid-cols-2 gap-2">
            <Input type="number" inputMode="decimal" className="h-11" placeholder="Min ₹" value={minAmt} onChange={(e) => setMinAmt(e.target.value)} aria-label="Minimum amount" />
            <Input type="number" inputMode="decimal" className="h-11" placeholder="Max ₹" value={maxAmt} onChange={(e) => setMaxAmt(e.target.value)} aria-label="Maximum amount" />
          </div>
        </FilterGroup>
      </FilterSheet>

      <div className="mb-4 hidden flex-wrap items-center gap-2 md:flex">
        <RangeFilter value={range} onChange={setRange} />
        <MultiFilter label="Category" value={cats} onChange={setCats} options={cats_.list.map((c) => ({ value: c, label: c }))} />
        <MultiFilter label="Payment type" value={types} onChange={setTypes} options={PAY_TYPES.map((t) => ({ value: t, label: t }))} />
        <MultiFilter label="Paid from" value={pms} onChange={setPms} className="min-w-[150px]"
          options={[
            ...methods.rows.map((m) => ({ value: `pm:${m.id}`, label: pmName(m).replace(/ ••\d{4}$/, "") + (m.last4 ? ` ••${m.last4}` : ""), })),
          ]} />
        {bankOptions.length > 0 && <MultiFilter label="Bank" value={banks} onChange={setBanks} options={bankOptions.map((b) => ({ value: b, label: b }))} />}
        <div className="flex items-center gap-1">
          <Input type="number" inputMode="decimal" className="h-8 w-[84px]" placeholder="Min ₹" value={minAmt} onChange={(e) => setMinAmt(e.target.value)} aria-label="Minimum amount" />
          <span className="text-xs text-muted-foreground">–</span>
          <Input type="number" inputMode="decimal" className="h-8 w-[84px]" placeholder="Max ₹" value={maxAmt} onChange={(e) => setMaxAmt(e.target.value)} aria-label="Maximum amount" />
        </div>
        <div className="relative">
          <Search className="absolute left-2 top-2 h-4 w-4 text-muted-foreground" />
          <Input className="h-8 w-[170px] pl-8" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {activeFilters > 0 && (
          <Button variant="ghost" size="sm" className="h-8 gap-1 text-muted-foreground" onClick={clearAll}><X className="h-3.5 w-3.5" />Clear filters ({activeFilters})</Button>
        )}
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total spent" value={money(total)} icon={<Wallet />} hint={`${filtered.length} transactions`} />
        <StatCard label="Average per day" value={money(total / days)} hint={`over ${days} days`} />
        <StatCard label="Top category" value={byCategory[0]?.name ?? "—"} hint={byCategory[0] ? money(byCategory[0].value) : undefined} />
        <StatCard label="Biggest expense" value={money(Math.max(0, ...filtered.map((e) => e.amount)))}
          hint={[...filtered].sort((a, b) => b.amount - a.amount)[0]?.note || undefined} />
      </div>

      <Tabs defaultValue="insights" className="mt-2">
        <TabsList><TabsTrigger value="insights">Insights</TabsTrigger><TabsTrigger value="calendar"><CalendarDays className="mr-1.5 h-4 w-4" />Calendar</TabsTrigger></TabsList>
        <TabsContent value="insights" className="mt-4">
      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <Section title="Spending over time" className="lg:col-span-2">
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={daily} margin={{ left: 0, right: 8 }}>
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="label" {...axisProps} minTickGap={16} />
                <YAxis {...axisProps} width={56} tickFormatter={compact} />
                <Tooltip cursor={{ fill: "hsl(var(--muted))" }} content={<ChartTooltip format={money} />} />
                <Bar dataKey="Spent" fill={SERIES[0]} radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Section>
        <Section title="By category">
          {byCategory.length ? (
            <>
              <div className="h-40">
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={byCategory} dataKey="value" nameKey="name" innerRadius={45} outerRadius={70} paddingAngle={1} stroke="hsl(var(--card))" strokeWidth={2}>
                      {byCategory.map((c) => <Cell key={c.name} fill={colorOf(c.name)} />)}
                    </Pie>
                    <Tooltip content={<ChartTooltip format={money} />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="mt-2 space-y-1 text-xs">
                {byCategory.map((c) => (
                  <li key={c.name} className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ background: colorOf(c.name) }} />
                    <button className="truncate hover:underline" onClick={() => setCats(c.name === "Everything else" ? [] : [c.name])}>{c.name}</button>
                    <span className="ml-auto tabular-nums">{money(c.value)}</span>
                    <span className="w-10 text-right tabular-nums text-muted-foreground">{total ? Math.round((c.value / total) * 100) : 0}%</span>
                  </li>
                ))}
              </ul>
            </>
          ) : <Empty>No expenses in this range.</Empty>}
        </Section>
      </div>

      <Section title="By card / payment method" className="mb-4">
        {byMethod.length ? (
          <ul className="space-y-2.5">
            {byMethod.map((m) => (
              <li key={m.key}>
                <button className="flex w-full items-center gap-3 text-left text-sm hover:opacity-80" onClick={() => setPms([m.key])}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{m.label}</span>
                    {m.detail && <span className="block truncate text-xs text-muted-foreground">{m.detail}</span>}
                  </span>
                  <span className="text-xs text-muted-foreground">{m.count} txn</span>
                  <span className="w-24 text-right tabular-nums">{money(m.value)}</span>
                  <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">{total ? Math.round((m.value / total) * 100) : 0}%</span>
                </button>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full" style={{ width: `${total ? (m.value / total) * 100 : 0}%`, background: SERIES[0] }} /></div>
              </li>
            ))}
          </ul>
        ) : <Empty>No expenses in this range.</Empty>}
      </Section>

      <Section title="By payment type" className="mb-4">
        {byType.length ? (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {byType.map((t) => (
              <button key={t.type} onClick={() => setTypes([t.type])} className="rounded-xl border bg-card/60 p-3 text-left transition-colors hover:bg-accent/60">
                <p className="text-xs text-muted-foreground">{t.type} · {t.count} txn</p>
                <p className="text-base font-semibold tabular-nums">{money(t.value)}</p>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full" style={{ width: `${total ? (t.value / total) * 100 : 0}%`, background: SERIES[1] }} /></div>
              </button>
            ))}
          </div>
        ) : <Empty>No expenses in this range.</Empty>}
      </Section>

      <MoneyMovements from={range.from} to={range.to} />

      <Section title={`Transactions (${filtered.length})`}>
        {filtered.length ? (<>
          {/* phones: a bank-app style list grouped by day */}
          <div className="-mt-1 md:hidden">
            {(() => {
              const days: { day: string; rows: Expense[] }[] = [];
              for (const e of filtered.slice(0, 300)) {
                const last = days[days.length - 1];
                if (last?.day === e.spent_on) last.rows.push(e); else days.push({ day: e.spent_on, rows: [e] });
              }
              const t = today();
              return days.map(({ day, rows }) => (
                <div key={day} className="border-t first:border-t-0">
                  <div className="flex items-baseline justify-between pb-0.5 pt-3 text-xs font-medium text-muted-foreground">
                    <span>{day === t ? "Today" : format(parseISO(day), "EEE, d MMM")}</span>
                    <span className="tabular-nums">−{money(rows.reduce((a, r) => a + Number(r.amount), 0))}</span>
                  </div>
                  {rows.map((e) => {
                    const m = e.payment_method_id ? methodById.get(e.payment_method_id) : undefined;
                    return (
                      <ListRow key={e.id}
                        onClick={() => { setEditing(e); setOpen(true); }}
                        lead={<span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-[13px] font-semibold text-black/70" style={{ background: `color-mix(in srgb, ${colorOf(e.category)} 28%, white)` }}>{e.category.slice(0, 1)}</span>}
                        title={e.note || e.category}
                        sub={[e.note ? e.category : null, m ? pmName(m) : typeOf(e) || null, e.spent_time ? fmtTime(e.spent_time) : null].filter(Boolean).join(" · ")}
                        value={`−${money(e.amount)}`}
                        menu={<div className="-mr-1 flex shrink-0 items-center" onClick={(x) => x.stopPropagation()}>
                          <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground" aria-label={`Edit ${e.note || e.category}`} onClick={() => { setEditing(e); setOpen(true); }}><Pencil /></Button>
                          <DeleteButton onConfirm={() => expenses.remove(e.id)} />
                        </div>}
                      />
                    );
                  })}
                </div>
              ));
            })()}
          </div>
          <div className="hidden md:block">
          <Table>
            <TableHeader>
              <TableRow><TableHead>Date</TableHead><TableHead>Category</TableHead><TableHead>Note</TableHead><TableHead>Paid from · type</TableHead><TableHead className="text-right">Amount</TableHead><TableHead /></TableRow>
            </TableHeader>
            <TableBody>
              {filtered.slice(0, 300).map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="whitespace-nowrap">{format(parseISO(e.spent_on), "d MMM yyyy")}{e.spent_time && <span className="ml-1.5 text-xs text-muted-foreground">{fmtTime(e.spent_time)}</span>}</TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-sm" style={{ background: colorOf(e.category) }} />{e.category}
                    </span>
                  </TableCell>
                  <TableCell className="max-w-[260px] truncate text-muted-foreground">{e.note}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {(() => {
                      const m = e.payment_method_id ? methodById.get(e.payment_method_id) : undefined;
                      const badge = <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium">{typeOf(e)}</span>;
                      if (!m) return <span className="inline-flex items-center gap-1.5">{badge}</span>;
                      const Icon = kindIcon(m.kind);
                      return <span className="inline-flex items-center gap-1.5" title={pmDetail(m)}><Icon className="h-3.5 w-3.5" />{pmLabel(m)}{badge}</span>;
                    })()}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{money(e.amount)}</TableCell>
                  <TableCell className="w-20 text-right">
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground" onClick={() => { setEditing(e); setOpen(true); }}><Pencil /></Button>
                    <DeleteButton onConfirm={() => expenses.remove(e.id)} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </div>
        </>) : <Empty>Nothing matches these filters.</Empty>}
      </Section>
        </TabsContent>
        <TabsContent value="calendar" className="mt-4">
          <ExpenseCalendar expenses={baseFiltered} colorOf={colorOf}
            onAdd={(d) => { setEditing(null); setNewDate(d); setOpen(true); }}
            onEdit={(e) => { setEditing(e); setOpen(true); }} />
          <p className="mt-2 text-xs text-muted-foreground">The calendar shows every month and respects the category, payment, amount and search filters (not the date range).</p>
        </TabsContent>
      </Tabs>
      <ExpenseDialog open={open} onOpenChange={setOpen} initial={editing} defaultDate={newDate} />
    </>
  );
}
