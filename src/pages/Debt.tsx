import { useEffect, useMemo, useState } from "react";
import { addMonths, differenceInCalendarMonths, format, parseISO, startOfMonth } from "date-fns";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownLeft, ArrowUpRight, HandCoins, Pencil, Plus, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  ChartTooltip, DeleteButton, Empty, useQuickAdd, Field, FilterSelect, PageHeader, RangeFilter, SERIES, Section, StatCard,
  ListRow, RowMenu, axisProps, gridProps, initialRange, useBusy } from "@/components/common";
import { ChipGroup, FilterGroup, FilterSheet, MobileFilterBar, RangeChips } from "@/components/FilterSheet";
import { RANGE_LABELS } from "@/lib/period";
import { GoalStrip } from "@/components/goals";
import { useData } from "@/lib/data";
import { fmtMonths, monthsToPayoff, requiredPayment, simulate, summarise, type Strategy } from "@/lib/debt";
import { inRange, today } from "@/lib/period";
import type { Loan, LoanTxn } from "@/lib/types";
import { cn, money, num, compact } from "@/lib/utils";

const blankLoan = (): Partial<Loan> => ({ direction: "borrowed", party: "", principal: 0, interest_rate: 0, start_date: today(), due_date: null, emi: null, status: "active", notes: "" });

function LoanDialog({ open, onOpenChange, initial }: { open: boolean; onOpenChange: (o: boolean) => void; initial?: Loan | null }) {
  const { loans } = useData();
  const [l, setL] = useState<Partial<Loan>>(blankLoan());
  useEffect(() => { if (open) setL(initial ?? blankLoan()); }, [open, initial]);
  const set = (p: Partial<Loan>) => setL((x) => ({ ...x, ...p }));
  const parties = [...new Set(loans.rows.map((x) => x.party))];
  const { busy, run } = useBusy();
  const save = (...a: Parameters<typeof saveRaw>) => run(() => saveRaw(...a));
  const saveRaw = async () => {
    if (!l.party?.trim() || !l.principal) return;
    const row = { ...l, party: l.party.trim() };
    if (initial) await loans.update(initial.id, row); else await loans.insert(row);
    onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{initial ? "Edit loan" : "Add loan"}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Type">
            <Select value={l.direction} onValueChange={(v) => set({ direction: v as Loan["direction"] })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="borrowed">I borrowed (I owe)</SelectItem>
                <SelectItem value="lent">I lent (they owe me)</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label={l.direction === "lent" ? "Lent to" : "Borrowed from"}>
            <Input list="parties" value={l.party ?? ""} onChange={(e) => set({ party: e.target.value })} placeholder="Name / bank" />
            <datalist id="parties">{parties.map((p) => <option key={p} value={p} />)}</datalist>
          </Field>
          <Field label="Amount (₹)"><Input type="number" value={l.principal || ""} onChange={(e) => set({ principal: Number(e.target.value) })} /></Field>
          <Field label="Interest (% per year)"><Input type="number" step="0.1" value={l.interest_rate ?? 0} onChange={(e) => set({ interest_rate: Number(e.target.value) })} /></Field>
          <Field label="Date taken"><Input type="date" value={l.start_date} onChange={(e) => set({ start_date: e.target.value })} /></Field>
          <Field label="Repay by (optional)"><Input type="date" value={l.due_date ?? ""} onChange={(e) => set({ due_date: e.target.value || null })} /></Field>
          <Field label="Planned monthly payment / EMI"><Input type="number" value={l.emi ?? ""} onChange={(e) => set({ emi: e.target.value ? Number(e.target.value) : null })} /></Field>
          <Field label="Status">
            <Select value={l.status} onValueChange={(v) => set({ status: v as Loan["status"] })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="active">Active</SelectItem><SelectItem value="closed">Closed</SelectItem></SelectContent>
            </Select>
          </Field>
          <Field label="Notes" className="col-span-2"><Textarea rows={2} value={l.notes ?? ""} onChange={(e) => set({ notes: e.target.value })} /></Field>
        </div>
        <DialogFooter><Button onClick={save} disabled={busy || (!l.party?.trim() || !l.principal)}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TxnDialog({ open, onOpenChange, loanId, kind, initial }: {
  open: boolean; onOpenChange: (o: boolean) => void; loanId?: string; kind?: LoanTxn["kind"]; initial?: LoanTxn | null;
}) {
  const { loans, txns } = useData();
  const [t, setT] = useState<Partial<LoanTxn>>({});
  useEffect(() => {
    if (open) setT(initial ?? { loan_id: loanId ?? loans.rows.find((l) => l.status === "active")?.id, txn_date: today(), amount: 0, kind: kind ?? "payment", note: "" });
  }, [open, initial, loanId, kind, loans.rows]);
  const set = (p: Partial<LoanTxn>) => setT((x) => ({ ...x, ...p }));
  const loan = loans.rows.find((l) => l.id === t.loan_id);
  const bal = loan ? summarise(loan, txns.rows).balance : 0;
  const { busy, run } = useBusy();
  const save = (...a: Parameters<typeof saveRaw>) => run(() => saveRaw(...a));
  const saveRaw = async () => {
    if (!t.loan_id || !t.amount) return;
    if (initial) await txns.update(initial.id, t); else await txns.insert(t);
    // Auto-close a loan that has been fully repaid
    if (loan && !initial && t.kind === "payment" && t.amount >= bal - 0.5) await loans.update(loan.id, { status: "closed" });
    onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t.kind === "topup" ? "Borrow / lend more" : "Record payment"}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Loan" className="col-span-2">
            <Select value={t.loan_id} onValueChange={(v) => set({ loan_id: v })}>
              <SelectTrigger><SelectValue placeholder="Choose loan" /></SelectTrigger>
              <SelectContent>
                {loans.rows.map((l) => <SelectItem key={l.id} value={l.id}>{l.party} · {l.direction === "lent" ? "lent" : "borrowed"} {money(l.principal)}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Type">
            <Select value={t.kind} onValueChange={(v) => set({ kind: v as LoanTxn["kind"] })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="payment">{loan?.direction === "lent" ? "Received back" : "Repayment"}</SelectItem>
                <SelectItem value="topup">Additional amount</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Date"><Input type="date" value={t.txn_date ?? ""} onChange={(e) => set({ txn_date: e.target.value })} /></Field>
          <Field label={`Amount (₹)${loan ? ` · balance ${money(bal)}` : ""}`} className="col-span-2">
            <Input autoFocus type="number" value={t.amount || ""} onChange={(e) => set({ amount: Number(e.target.value) })} />
          </Field>
          <Field label="Note" className="col-span-2"><Input value={t.note ?? ""} onChange={(e) => set({ note: e.target.value })} /></Field>
        </div>
        <DialogFooter><Button onClick={save} disabled={busy || (!t.loan_id || !t.amount)}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Planner() {
  const { loans, txns } = useData();
  const active = useMemo(
    () => loans.rows.filter((l) => l.direction === "borrowed").map((l) => summarise(l, txns.rows)).filter((s) => s.balance > 0.5),
    [loans.rows, txns.rows]
  );
  const minSum = active.reduce((s, x) => s + (x.loan.emi ?? 0), 0);
  const [budget, setBudget] = useState<number>(0);
  const [strategy, setStrategy] = useState<Strategy>("avalanche");
  useEffect(() => { if (!budget && minSum) setBudget(Math.round(minSum)); }, [minSum, budget]);

  const planLoans = active.map((s) => ({ id: s.loan.id, name: s.loan.party, balance: s.balance, rate: s.loan.interest_rate, minimum: s.loan.emi ?? 0 }));
  const result = useMemo(() => simulate(planLoans, budget, strategy), [JSON.stringify(planLoans), budget, strategy]); // eslint-disable-line react-hooks/exhaustive-deps
  const compare = useMemo(
    () => (["avalanche", "snowball", "minimum"] as Strategy[]).map((s) => ({ s, r: simulate(planLoans, budget, s) })),
    [JSON.stringify(planLoans), budget] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const total = active.reduce((s, x) => s + x.balance, 0);
  const showPerLoan = active.length <= 8;
  const colorOf = (id: string) => SERIES[loans.rows.findIndex((l) => l.id === id) % 8];

  if (!active.length) return <Empty>No outstanding borrowed loans — nothing to plan. 🎉</Empty>;
  return (
    <div className="grid gap-4">
      <Section title="Repayment plan settings">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Total I can pay per month (₹)">
            <Input type="number" className="w-48" value={budget || ""} onChange={(e) => setBudget(Number(e.target.value))} />
          </Field>
          <Field label="Strategy">
            <Select value={strategy} onValueChange={(v) => setStrategy(v as Strategy)}>
              <SelectTrigger className="w-64"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="avalanche">Avalanche — highest interest first</SelectItem>
                <SelectItem value="snowball">Snowball — smallest balance first</SelectItem>
                <SelectItem value="minimum">Only planned EMIs</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <p className="max-w-md text-xs text-muted-foreground">
            Every loan gets its planned EMI first ({money(minSum)}/month total). Anything extra goes to the priority loan,
            and once a loan is cleared its EMI rolls to the next one.
            {budget < minSum && <span className="text-amber-600"> Budget is below your EMIs, so EMIs are used.</span>}
          </p>
        </div>
      </Section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Debt-free in" value={fmtMonths(result.months)} tone={result.feasible ? "good" : "bad"}
          hint={result.feasible ? `by ${format(addMonths(new Date(), result.months), "MMMM yyyy")}` : "Increase the monthly amount or set EMIs"} />
        <StatCard label="Outstanding today" value={money(total)} hint={`${active.length} loans`} />
        <StatCard label="Interest you'll pay" value={result.feasible ? money(result.totalInterest) : "—"} />
        <StatCard label="Total you'll pay" value={result.feasible ? money(result.totalPaid) : "—"} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Section title="Balance over time" className="lg:col-span-2">
          <div className="h-72">
            <ResponsiveContainer>
              <LineChart data={result.timeline} margin={{ right: 12 }}>
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="label" {...axisProps} minTickGap={24} />
                <YAxis {...axisProps} width={60} tickFormatter={compact} />
                <Tooltip content={<ChartTooltip format={money} />} />
                <Legend iconType="plainline" wrapperStyle={{ fontSize: 12 }} />
                {showPerLoan
                  ? active.map((s) => <Line key={s.loan.id} dataKey={s.loan.id} name={s.loan.party} stroke={colorOf(s.loan.id)} strokeWidth={2} dot={false} />)
                  : <Line dataKey="total" name="Total balance" stroke={SERIES[0]} strokeWidth={2} dot={false} />}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Section>
        <Section title="Compare strategies">
          <Table>
            <TableHeader><TableRow><TableHead>Strategy</TableHead><TableHead>Time</TableHead><TableHead className="text-right">Interest</TableHead></TableRow></TableHeader>
            <TableBody>
              {compare.map(({ s, r }) => (
                <TableRow key={s} className={s === strategy ? "bg-muted/60" : ""}>
                  <TableCell className="capitalize">{s === "minimum" ? "EMIs only" : s}</TableCell>
                  <TableCell>{fmtMonths(r.months)}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.feasible ? money(r.totalInterest) : "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>
      </div>

      <Section title="Payoff order & dates">
        <div className="divide-y md:hidden">
          {[...active].sort((a, b) => (result.payoff[a.loan.id]?.month ?? 1e9) - (result.payoff[b.loan.id]?.month ?? 1e9)).map((s, i) => {
            const p = result.payoff[s.loan.id];
            return (
              <ListRow key={s.loan.id}
                lead={<span className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-semibold text-white" style={{ background: colorOf(s.loan.id) }}>{i + 1}</span>}
                title={s.loan.party}
                sub={`${money(s.balance)} · ${num(s.loan.interest_rate, 2)}%${s.loan.emi ? ` · EMI ${money(s.loan.emi)}` : ""}`}
                value={p ? p.date : "—"} valueSub={p ? `${fmtMonths(p.month)} · ${money(p.interest)} int.` : "not within plan"}
              />
            );
          })}
        </div>
        <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>#</TableHead><TableHead>Lender</TableHead><TableHead className="text-right">Balance</TableHead><TableHead className="text-right">Rate</TableHead>
              <TableHead className="text-right">EMI</TableHead><TableHead>Paid off</TableHead><TableHead className="text-right">Interest</TableHead><TableHead>Repay-by date needs</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {[...active].sort((a, b) => (result.payoff[a.loan.id]?.month ?? 1e9) - (result.payoff[b.loan.id]?.month ?? 1e9)).map((s, i) => {
              const p = result.payoff[s.loan.id];
              const monthsLeft = s.loan.due_date ? differenceInCalendarMonths(parseISO(s.loan.due_date), startOfMonth(new Date())) : null;
              return (
                <TableRow key={s.loan.id}>
                  <TableCell>{i + 1}</TableCell>
                  <TableCell><span className="inline-flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: colorOf(s.loan.id) }} />{s.loan.party}</span></TableCell>
                  <TableCell className="text-right tabular-nums">{money(s.balance)}</TableCell>
                  <TableCell className="text-right tabular-nums">{num(s.loan.interest_rate, 2)}%</TableCell>
                  <TableCell className="text-right tabular-nums">{s.loan.emi ? money(s.loan.emi) : "—"}</TableCell>
                  <TableCell>{p ? `${p.date} (${fmtMonths(p.month)})` : "Not within plan"}</TableCell>
                  <TableCell className="text-right tabular-nums">{p ? money(p.interest) : "—"}</TableCell>
                  <TableCell className="text-xs">
                    {monthsLeft == null ? "—" : monthsLeft <= 0
                      ? <Badge variant="destructive">Past due</Badge>
                      : <>{money(requiredPayment(s.balance, s.loan.interest_rate, monthsLeft))}/mo for {monthsLeft} mo</>}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        </div>
      </Section>
    </div>
  );
}

export default function DebtPage() {
  const { loans, txns } = useData();
  const [dir, setDir] = useState("all");
  const [status, setStatus] = useState("active");
  const [q, setQ] = useState("");
  const [loanOpen, setLoanOpen] = useState(false);
  const [editingLoan, setEditingLoan] = useState<Loan | null>(null);
  const [txnOpen, setTxnOpen] = useState(false);
  const [txnCtx, setTxnCtx] = useState<{ loanId?: string; kind?: LoanTxn["kind"]; initial?: LoanTxn | null }>({});
  const [range, setRange] = useState(initialRange("all"));
  const [txParty, setTxParty] = useState("all");
  const [txKind, setTxKind] = useState("all");
  const [loanFilter, setLoanFilter] = useState(false);
  const [txFilter, setTxFilter] = useState(false);
  useQuickAdd(() => { setEditingLoan(null); setLoanOpen(true); });

  const summaries = useMemo(() => loans.rows.map((l) => summarise(l, txns.rows)), [loans.rows, txns.rows]);
  const shown = summaries
    .filter((s) => dir === "all" || s.loan.direction === dir)
    .filter((s) => status === "all" || s.loan.status === status)
    .filter((s) => !q || s.loan.party.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.balance - a.balance);

  const borrowed = summaries.filter((s) => s.loan.direction === "borrowed");
  const lent = summaries.filter((s) => s.loan.direction === "lent");
  const tot = (xs: typeof summaries, k: "borrowed" | "paid" | "balance") => xs.reduce((a, s) => a + s[k], 0);

  // By person roll-up
  const byParty = useMemo(() => {
    const m = new Map<string, { party: string; owe: number; owed: number; paid: number }>();
    summaries.forEach((s) => {
      const r = m.get(s.loan.party) ?? { party: s.loan.party, owe: 0, owed: 0, paid: 0 };
      if (s.loan.direction === "borrowed") { r.owe += s.balance; r.paid += s.paid; } else r.owed += s.balance;
      m.set(s.loan.party, r);
    });
    return [...m.values()].sort((a, b) => b.owe + b.owed - (a.owe + a.owed));
  }, [summaries]);

  const loanById = Object.fromEntries(loans.rows.map((l) => [l.id, l]));
  const monthly = useMemo(() => {
    const rows: { label: string; Repaid: number; Received: number }[] = [];
    for (let i = 11; i >= 0; i--) {
      const m = format(addMonths(new Date(), -i), "yyyy-MM");
      const ts = txns.rows.filter((t) => t.kind === "payment" && t.txn_date.startsWith(m));
      rows.push({
        label: format(parseISO(m + "-01"), "MMM yy"),
        Repaid: ts.filter((t) => loanById[t.loan_id]?.direction === "borrowed").reduce((s, t) => s + t.amount, 0),
        Received: ts.filter((t) => loanById[t.loan_id]?.direction === "lent").reduce((s, t) => s + t.amount, 0),
      });
    }
    return rows;
  }, [txns.rows, loanById]);

  const txShown = txns.rows
    .filter((t) => inRange(t.txn_date, range.from, range.to))
    .filter((t) => txParty === "all" || loanById[t.loan_id]?.party === txParty)
    .filter((t) => txKind === "all" || t.kind === txKind)
    .sort((a, b) => b.txn_date.localeCompare(a.txn_date));

  const openTxn = (ctx: typeof txnCtx) => { setTxnCtx(ctx); setTxnOpen(true); };

  return (
    <>
      <PageHeader title="Debt" description="What you owe, what you've paid, who owes you — and how long until you're free.">
        <Button variant="outline" onClick={() => openTxn({})}><HandCoins /> Record payment</Button>
        <Button onClick={() => { setEditingLoan(null); setLoanOpen(true); }}><Plus /> Add loan</Button>
      </PageHeader>
      <GoalStrip domain="debt" />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total borrowed (till now)" value={money(tot(borrowed, "borrowed"))} icon={<ArrowDownLeft />} hint={`${borrowed.length} loans`} />
        <StatCard label="Repaid so far" value={money(tot(borrowed, "paid"))} tone="good"
          hint={tot(borrowed, "borrowed") ? `${num((tot(borrowed, "paid") / tot(borrowed, "borrowed")) * 100)}% of all borrowing` : undefined} />
        <StatCard label="Still to repay" value={money(tot(borrowed, "balance"))} tone={tot(borrowed, "balance") ? "bad" : "good"} />
        <StatCard label="Others owe me" value={money(tot(lent, "balance"))} icon={<ArrowUpRight />} hint={`lent ${money(tot(lent, "borrowed"))} · got back ${money(tot(lent, "paid"))}`} />
      </div>

      <Tabs defaultValue="loans">
        <TabsList>
          <TabsTrigger value="loans">Loans</TabsTrigger>
          <TabsTrigger value="people">By person</TabsTrigger>
          <TabsTrigger value="history">Payment history</TabsTrigger>
          <TabsTrigger value="plan">Repayment plan</TabsTrigger>
        </TabsList>

        <TabsContent value="loans" className="grid gap-4">
          <MobileFilterBar className="mb-0" search={q} onSearch={setQ} placeholder="Search name" count={(dir !== "all" ? 1 : 0) + (status !== "active" ? 1 : 0)} onOpen={() => setLoanFilter(true)}
            chips={[
              ...(dir !== "all" ? [{ label: dir === "lent" ? "Lent" : "Borrowed", onRemove: () => setDir("all") }] : []),
              ...(status !== "active" ? [{ label: status === "closed" ? "Closed" : "Any status", onRemove: () => setStatus("active") }] : []),
            ]} />
          <FilterSheet open={loanFilter} onOpenChange={setLoanFilter} onClear={() => { setDir("all"); setStatus("active"); }} resultLabel={`Show ${shown.length} loan${shown.length === 1 ? "" : "s"}`}>
            <FilterGroup title="Type"><ChipGroup value={dir} onChange={setDir} allLabel="Borrowed & lent" options={[{ value: "borrowed", label: "Borrowed" }, { value: "lent", label: "Lent" }]} /></FilterGroup>
            <FilterGroup title="Status"><ChipGroup value={status} onChange={setStatus} allLabel="Any" options={[{ value: "active", label: "Active" }, { value: "closed", label: "Closed" }]} /></FilterGroup>
          </FilterSheet>
          <div className="hidden flex-wrap items-center gap-2 md:flex">
            <div className="relative">
              <Search className="absolute left-2 top-2 h-4 w-4 text-muted-foreground" />
              <Input className="h-8 w-[180px] pl-8" placeholder="Search name" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <FilterSelect value={dir} onChange={setDir} placeholder="Borrowed & lent" options={[{ value: "borrowed", label: "Borrowed" }, { value: "lent", label: "Lent" }]} />
            <FilterSelect value={status} onChange={setStatus} placeholder="Any status" options={[{ value: "active", label: "Active" }, { value: "closed", label: "Closed" }]} />
          </div>
          <Section title={`Loans (${shown.length})`}>
            {shown.length ? (<>
              <div className="grid gap-3 md:hidden">
                {shown.map((s) => {
                  const m = monthsToPayoff(s.balance, s.loan.interest_rate, s.loan.emi ?? 0);
                  const lent = s.loan.direction === "lent";
                  return (
                    <div key={s.loan.id} className="rounded-2xl border bg-background/50 p-3.5">
                      <div className="flex items-start gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-semibold">{s.loan.party}</div>
                          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                            <Badge variant={lent ? "success" : "secondary"} className="px-1.5 py-0">{s.loan.direction}</Badge>
                            {s.loan.interest_rate ? `${num(s.loan.interest_rate, 2)}% p.a.` : "no interest"} · since {format(parseISO(s.loan.start_date), "MMM yy")}
                          </div>
                        </div>
                        <RowMenu onEdit={() => { setEditingLoan(s.loan); setLoanOpen(true); }} onDelete={() => loans.remove(s.loan.id)} />
                      </div>
                      <div className="mt-3 flex items-end justify-between gap-2">
                        <div>
                          <div className="text-[11px] text-muted-foreground">{lent ? "They still owe" : "Balance"}</div>
                          <div className="text-xl font-semibold tabular-nums leading-tight">{money(s.balance)}</div>
                        </div>
                        <div className="text-right text-[11px] text-muted-foreground">
                          paid {money(s.paid)}<br />of {money(s.borrowed)}
                        </div>
                      </div>
                      <Progress value={s.pct} className="mt-2.5 h-1.5" indicatorClassName="bg-emerald-600" />
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <span className="text-xs text-muted-foreground">
                          {num(s.pct)}% · {s.balance <= 0.5 ? "Cleared ✓" : s.loan.emi ? `${money(s.loan.emi)}/mo → ${fmtMonths(m)}` : "no EMI set"}
                        </span>
                        <Button size="sm" variant="outline" className="h-8 shrink-0 rounded-lg" onClick={() => openTxn({ loanId: s.loan.id, kind: "payment" })}>
                          {lent ? "Received" : "Pay"}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead><TableHead>Taken</TableHead><TableHead className="text-right">Amount</TableHead>
                    <TableHead className="text-right">Paid</TableHead><TableHead className="text-right">Balance</TableHead>
                    <TableHead className="w-36">Progress</TableHead><TableHead>At current EMI</TableHead><TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shown.map((s) => {
                    const m = monthsToPayoff(s.balance, s.loan.interest_rate, s.loan.emi ?? 0);
                    return (
                      <TableRow key={s.loan.id}>
                        <TableCell>
                          <div className="font-medium">{s.loan.party}</div>
                          <div className="flex gap-1 text-xs text-muted-foreground">
                            <Badge variant={s.loan.direction === "lent" ? "success" : "secondary"} className="px-1.5 py-0">{s.loan.direction}</Badge>
                            {s.loan.interest_rate ? `${num(s.loan.interest_rate, 2)}% p.a.` : "no interest"}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-muted-foreground">{format(parseISO(s.loan.start_date), "d MMM yy")}</TableCell>
                        <TableCell className="text-right tabular-nums">{money(s.borrowed)}</TableCell>
                        <TableCell className="text-right tabular-nums">{money(s.paid)}</TableCell>
                        <TableCell className="text-right font-medium tabular-nums">{money(s.balance)}</TableCell>
                        <TableCell><Progress value={s.pct} indicatorClassName="bg-emerald-600" /><div className="mt-1 text-xs text-muted-foreground">{num(s.pct)}%</div></TableCell>
                        <TableCell className="text-xs">{s.balance <= 0.5 ? "Cleared ✓" : s.loan.emi ? `${money(s.loan.emi)}/mo → ${fmtMonths(m)}` : <span className="text-muted-foreground">Set an EMI</span>}</TableCell>
                        <TableCell className="whitespace-nowrap text-right">
                          <Button size="sm" variant="outline" className="h-7" onClick={() => openTxn({ loanId: s.loan.id, kind: "payment" })}>
                            {s.loan.direction === "lent" ? "Received" : "Pay"}
                          </Button>
                          <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground" onClick={() => { setEditingLoan(s.loan); setLoanOpen(true); }}><Pencil /></Button>
                          <DeleteButton onConfirm={() => loans.remove(s.loan.id)} />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              </div>
            </>) : <Empty>No loans here yet. Add who you borrowed from (or lent to).</Empty>}
          </Section>
          <Section title="Repayments — last 12 months">
            <div className="h-56">
              <ResponsiveContainer>
                <BarChart data={monthly}>
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="label" {...axisProps} />
                  <YAxis {...axisProps} width={56} tickFormatter={compact} />
                  <Tooltip cursor={{ fill: "hsl(var(--muted))" }} content={<ChartTooltip format={money} />} />
                  <Legend iconType="square" wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Repaid" name="I repaid" fill={SERIES[0]} radius={[4, 4, 0, 0]} maxBarSize={22} />
                  <Bar dataKey="Received" name="I got back" fill={SERIES[2]} radius={[4, 4, 0, 0]} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Section>
        </TabsContent>

        <TabsContent value="people">
          <Section title="Who owes whom">
            {byParty.length ? (<>
              <div className="divide-y md:hidden">
                {byParty.map((p) => {
                  const net = p.owed - p.owe;
                  return (
                    <ListRow key={p.party}
                      lead={<span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-muted text-sm font-semibold">{p.party.slice(0, 1).toUpperCase()}</span>}
                      title={p.party}
                      sub={[p.owe ? `you owe ${money(p.owe)}` : null, p.paid ? `repaid ${money(p.paid)}` : null, p.owed ? `owes you ${money(p.owed)}` : null].filter(Boolean).join(" · ")}
                      value={<span className={net < 0 ? "text-red-700 dark:text-red-400" : net > 0 ? "text-emerald-700 dark:text-emerald-400" : ""}>{net === 0 ? "Settled" : `${net < 0 ? "−" : "+"}${money(Math.abs(net))}`}</span>}
                      valueSub={net < 0 ? "you owe" : net > 0 ? "owes you" : undefined}
                    />
                  );
                })}
              </div>
              <div className="hidden md:block">
              <Table>
                <TableHeader><TableRow><TableHead>Person / lender</TableHead><TableHead className="text-right">I owe them</TableHead><TableHead className="text-right">I've repaid them</TableHead><TableHead className="text-right">They owe me</TableHead><TableHead className="text-right">Net</TableHead></TableRow></TableHeader>
                <TableBody>
                  {byParty.map((p) => {
                    const net = p.owed - p.owe;
                    return (
                      <TableRow key={p.party}>
                        <TableCell className="font-medium">{p.party}</TableCell>
                        <TableCell className="text-right tabular-nums">{money(p.owe)}</TableCell>
                        <TableCell className="text-right tabular-nums">{money(p.paid)}</TableCell>
                        <TableCell className="text-right tabular-nums">{money(p.owed)}</TableCell>
                        <TableCell className={`text-right font-medium tabular-nums ${net < 0 ? "text-red-700 dark:text-red-400" : net > 0 ? "text-emerald-700 dark:text-emerald-400" : ""}`}>
                          {net < 0 ? `You owe ${money(-net)}` : net > 0 ? `Owes you ${money(net)}` : "Settled"}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              </div>
            </>) : <Empty>No loans yet.</Empty>}
          </Section>
        </TabsContent>

        <TabsContent value="history" className="grid gap-4">
          {(() => {
            const parties = [...new Set(loans.rows.map((l) => l.party))];
            const chips = [
              ...(range.preset !== "all" ? [{ label: RANGE_LABELS[range.preset], onRemove: () => setRange(initialRange("all")) }] : []),
              ...(txParty !== "all" ? [{ label: txParty, onRemove: () => setTxParty("all") }] : []),
              ...(txKind !== "all" ? [{ label: txKind === "payment" ? "Payments" : "Additional amounts", onRemove: () => setTxKind("all") }] : []),
            ];
            return (<>
              <MobileFilterBar className="mb-0" count={chips.length} chips={chips} onOpen={() => setTxFilter(true)} />
              <FilterSheet open={txFilter} onOpenChange={setTxFilter} onClear={() => { setRange(initialRange("all")); setTxParty("all"); setTxKind("all"); }} resultLabel={`Show ${txShown.length} payment${txShown.length === 1 ? "" : "s"}`}>
                <FilterGroup title="Date"><RangeChips value={range} onChange={setRange} /></FilterGroup>
                <FilterGroup title="Person / lender"><ChipGroup value={txParty} onChange={setTxParty} allLabel="Everyone" options={parties.map((p) => ({ value: p, label: p }))} /></FilterGroup>
                <FilterGroup title="Type"><ChipGroup value={txKind} onChange={setTxKind} allLabel="All" options={[{ value: "payment", label: "Payments" }, { value: "topup", label: "Additional amounts" }]} /></FilterGroup>
              </FilterSheet>
            </>);
          })()}
          <div className="hidden flex-wrap items-center gap-2 md:flex">
            <RangeFilter value={range} onChange={setRange} />
            <FilterSelect value={txParty} onChange={setTxParty} placeholder="Everyone" options={[...new Set(loans.rows.map((l) => l.party))]} />
            <FilterSelect value={txKind} onChange={setTxKind} placeholder="All types" options={[{ value: "payment", label: "Payments" }, { value: "topup", label: "Additional amounts" }]} />
            <span className="text-sm text-muted-foreground sm:ml-auto">Total in view: <b className="text-foreground">{money(txShown.reduce((s, t) => s + (t.kind === "payment" ? t.amount : 0), 0))}</b> paid</span>
          </div>
          <Section title={`Transactions (${txShown.length})`}>
            {txShown.length ? (<>
              <div className="divide-y md:hidden">
                {txShown.map((t) => {
                  const l = loanById[t.loan_id];
                  const label = t.kind === "topup" ? "Additional" : l?.direction === "lent" ? "Received back" : "Repaid";
                  return (
                    <ListRow key={t.id} onClick={() => openTxn({ initial: t })}
                      lead={<span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl text-xs font-semibold", t.kind === "topup" ? "bg-amber-500/15 text-amber-700" : "bg-emerald-500/15 text-emerald-700")}>{t.kind === "topup" ? "+" : "✓"}</span>}
                      title={l?.party ?? "Loan"} sub={[label, format(parseISO(t.txn_date), "d MMM yyyy"), t.note].filter(Boolean).join(" · ")}
                      value={money(t.amount)}
                      menu={<RowMenu onEdit={() => openTxn({ initial: t })} onDelete={() => txns.remove(t.id)} />}
                    />
                  );
                })}
              </div>
              <div className="hidden md:block">
              <Table>
                <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Name</TableHead><TableHead>Type</TableHead><TableHead>Note</TableHead><TableHead className="text-right">Amount</TableHead><TableHead /></TableRow></TableHeader>
                <TableBody>
                  {txShown.map((t) => {
                    const l = loanById[t.loan_id];
                    const label = t.kind === "topup" ? "Additional" : l?.direction === "lent" ? "Received back" : "Repaid";
                    return (
                      <TableRow key={t.id}>
                        <TableCell className="whitespace-nowrap">{format(parseISO(t.txn_date), "d MMM yyyy")}</TableCell>
                        <TableCell>{l?.party}</TableCell>
                        <TableCell><Badge variant={t.kind === "topup" ? "warning" : "success"}>{label}</Badge></TableCell>
                        <TableCell className="text-muted-foreground">{t.note}</TableCell>
                        <TableCell className="text-right tabular-nums">{money(t.amount)}</TableCell>
                        <TableCell className="w-20 text-right">
                          <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground" onClick={() => openTxn({ initial: t })}><Pencil /></Button>
                          <DeleteButton onConfirm={() => txns.remove(t.id)} />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              </div>
            </>) : <Empty>No transactions match.</Empty>}
          </Section>
        </TabsContent>

        <TabsContent value="plan"><Planner /></TabsContent>
      </Tabs>

      <LoanDialog open={loanOpen} onOpenChange={setLoanOpen} initial={editingLoan} />
      <TxnDialog open={txnOpen} onOpenChange={setTxnOpen} loanId={txnCtx.loanId} kind={txnCtx.kind} initial={txnCtx.initial} />
    </>
  );
}
