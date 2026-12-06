import { useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { format, parseISO } from "date-fns";
import { ArrowLeft, Pencil, Plus, PiggyBank, Repeat } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ColorPicker, DeleteButton, Empty, Field, PageHeader, useBusy } from "@/components/common";
import { AutopayFields, autopayValid, blankAutopay, ordinal, type AutopayDraft } from "@/components/AutopayForm";
import { buzz, click, getFeel, setFeel, type FeelKind } from "@/lib/feel";
import { InstallButton } from "@/components/InstallApp";
import { MethodDialog, kindIcon, type MethodGroup } from "@/components/PaymentMethods";
import { accountBalance, nextDue, useCategories } from "@/lib/autopay";
import { useData } from "@/lib/data";
import { today } from "@/lib/period";
import { EXPENSE_CATEGORIES, PAYMENT_KINDS, PALE_COLORS, isCard, type Autopay, type PaymentMethod, pmName } from "@/lib/types";
import { cn, money } from "@/lib/utils";

const ink = "#1f2937"; // pale tiles always use dark text, in light and dark mode

function MethodTile({ m, onEdit, onTopup }: { m: PaymentMethod; onEdit: () => void; onTopup: () => void }) {
  const { methods, expenses, autopays, topups, transfers } = useData();
  const Icon = kindIcon(m.kind), card = isCard(m);
  const bal = card ? null : accountBalance(m, expenses.rows, methods.rows, topups.rows, transfers.rows);
  const monthStart = today().slice(0, 7);
  const used = card ? expenses.rows.filter((e) => e.payment_method_id === m.id && e.spent_on.startsWith(monthStart)).reduce((s, e) => s + e.amount, 0) : 0;
  const nAuto = autopays.rows.filter((a) => a.method_id === m.id && a.is_active).length;
  return (
    <div className={cn("relative overflow-hidden rounded-2xl p-4 shadow-soft transition-shadow hover:shadow-lift", !m.is_active && "opacity-60")}
      style={{ background: `linear-gradient(135deg, ${m.color ?? "#e5e7eb"}, ${m.color ?? "#e5e7eb"}cc 60%, #ffffffaa)`, color: ink }}>
      <div className="flex items-start gap-2">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/60"><Icon className="h-4 w-4" /></span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{pmName(m)}</p>
          <p className="truncate text-xs opacity-70">{PAYMENT_KINDS.find((k) => k.value === m.kind)?.label}{m.bank_name ? ` · ${m.bank_name}` : ""}{m.card_name ? ` · ${m.card_name}` : ""}</p>
        </div>
        {!m.is_active && <Badge variant="outline" className="bg-white/60">Archived</Badge>}
      </div>
      <p className="mt-4 font-mono text-sm tracking-[0.2em] opacity-80">{m.last4 ? `•••• •••• •••• ${m.last4}` : card ? "•••• •••• •••• ••••" : "\u00a0"}</p>
      <div className="mt-3 flex items-end justify-between gap-2">
        <div className="min-w-0">
          {card ? (
            <>
              <p className="text-[11px] opacity-70">Spent this month</p>
              <p className="text-base font-semibold tabular-nums">{money(used)}</p>
              {m.credit_limit ? <p className="text-[11px] opacity-70">{money(Math.max(0, m.credit_limit - used))} of {money(m.credit_limit)} left</p> : null}
            </>
          ) : (
            <>
              <p className="text-[11px] opacity-70">Balance</p>
              <p className="text-base font-semibold tabular-nums">{bal == null ? "—" : money(bal)}</p>
            </>
          )}
          {!card && <button className="mt-1 inline-flex items-center gap-1 rounded-full bg-white/60 px-2 py-0.5 text-[11px] font-medium text-black hover:bg-white/80" onClick={onTopup}><PiggyBank className="h-3 w-3" />Add money</button>}
          {nAuto > 0 && <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] opacity-80"><Repeat className="h-3 w-3" />{nAuto} auto-pay{nAuto > 1 ? "s" : ""}</p>}
        </div>
        <div className="flex items-center gap-0.5 rounded-xl bg-white/55 p-0.5 text-black">
          <Button size="icon" variant="ghost" className="h-7 w-7" aria-label={`Edit ${pmName(m)}`} onClick={onEdit}><Pencil /></Button>
          <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => methods.update(m.id, { is_active: !m.is_active })}>{m.is_active ? "Archive" : "Restore"}</Button>
          <DeleteButton onConfirm={() => methods.remove(m.id)} />
        </div>
      </div>
    </div>
  );
}

function TopupDialog({ method, onClose }: { method: PaymentMethod | null; onClose: () => void }) {
  const { topups } = useData();
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today());
  const [note, setNote] = useState("");
  const { busy, run } = useBusy();
  useEffect(() => { if (method) { setAmount(""); setDate(today()); setNote(""); } }, [method]);
  const history = method ? topups.rows.filter((t) => t.method_id === method.id).sort((a, b) => b.added_on.localeCompare(a.added_on)).slice(0, 6) : [];
  const save = () => run(async () => {
    if (!method || !(Number(amount) > 0)) return;
    await topups.insert({ method_id: method.id, amount: Number(amount), added_on: date, note: note.trim() || null });
    onClose();
  });
  return (
    <Dialog open={!!method} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader><DialogTitle>Add money to {method ? pmName(method) : ""}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount (₹)"><Input autoFocus type="number" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} onKeyDown={(k) => k.key === "Enter" && save()} /></Field>
          <Field label="Date"><Input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></Field>
          <Field label="Note (optional)" className="col-span-2"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Salary, ATM withdrawal, gift" onKeyDown={(k) => k.key === "Enter" && save()} /></Field>
        </div>
        {history.length > 0 && (
          <div>
            <p className="mb-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Recent top-ups</p>
            {history.map((t) => (
              <div key={t.id} className="flex items-center gap-2 py-0.5 text-sm">
                <span className="w-16 text-xs text-muted-foreground">{format(parseISO(t.added_on), "d MMM")}</span>
                <span className="min-w-0 flex-1 truncate text-muted-foreground">{t.note}</span>
                <span className="tabular-nums">+{money(t.amount)}</span>
                <DeleteButton onConfirm={() => topups.remove(t.id)} />
              </div>
            ))}
          </div>
        )}
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={save} disabled={busy || !(Number(amount) > 0)}>{busy ? "Saving…" : "Add money"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MethodsTab({ group }: { group: MethodGroup }) {
  const { methods } = useData();
  const [editing, setEditing] = useState<PaymentMethod | null>(null);
  const [open, setOpen] = useState(false);
  const [topup, setTopup] = useState<PaymentMethod | null>(null);
  const rows = methods.rows.filter((m) => (group === "card" ? isCard(m) : !isCard(m)));
  const noCash = group === "account" && !methods.rows.some((m) => m.kind === "cash");
  const { busy, run } = useBusy();
  const makeCash = () => run(async () => { await methods.insert({ kind: "cash", alias: "Cash in hand", is_active: true, color: PALE_COLORS[3], balance: 0, balance_as_of: today() }); });
  const word = group === "card" ? "card" : "account";
  return (
    <>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{group === "card" ? "Credit and debit cards you pay with." : "Bank accounts, wallets, UPI and cash, with their current balance."}</p>
        <Button onClick={() => { setEditing(null); setOpen(true); }}><Plus /> Add {word}</Button>
      </div>
      {noCash && (
        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-amber-300/70 bg-amber-50/80 p-3 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
          <p className="min-w-0 flex-1">You don't have a "Cash in hand" account yet. Add one to track the cash you carry, spend and top up from ATMs.</p>
          <Button size="sm" variant="outline" disabled={busy} onClick={makeCash}>Create "Cash in hand"</Button>
        </div>
      )}
      {rows.length ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{rows.map((m) => <MethodTile key={m.id} m={m} onEdit={() => { setEditing(m); setOpen(true); }} onTopup={() => setTopup(m)} />)}</div>
      ) : <Empty>No {word}s yet. Add your first one.</Empty>}
      <MethodDialog group={group} initial={editing} open={open} onOpenChange={setOpen} />
      <TopupDialog method={topup} onClose={() => setTopup(null)} />
    </>
  );
}

function CategoriesTab() {
  const { categories, expenses } = useData();
  const cats = useCategories();
  const [edit, setEdit] = useState<{ id?: string; name: string; color: string | null; old?: string } | null>(null);
  const { busy, run } = useBusy();
  const used = (n: string) => expenses.rows.filter((e) => e.category === n).length;
  const customised = cats.configured;

  const startCustom = () => run(async () => { await categories.insertMany(EXPENSE_CATEGORIES.map((name, i) => ({ name, color: PALE_COLORS[i % PALE_COLORS.length], position: i }))); });
  const save = () => run(async () => {
    if (!edit || !edit.name.trim()) return;
    const name = edit.name.trim();
    if (categories.rows.some((c) => c.name.toLowerCase() === name.toLowerCase() && c.id !== edit.id)) return;
    if (edit.id) {
      await categories.update(edit.id, { name, color: edit.color });
      if (edit.old && edit.old !== name) for (const e of expenses.rows.filter((x) => x.category === edit.old)) await expenses.update(e.id, { category: name });
    } else await categories.insert({ name, color: edit.color, position: Math.max(-1, ...categories.rows.map((c) => c.position ?? 0)) + 1 });
    setEdit(null);
  });
  const dup = !!edit && categories.rows.some((c) => c.name.toLowerCase() === edit.name.trim().toLowerCase() && c.id !== edit.id);

  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Categories used when logging expenses, in filters and in goals.</p>
        {customised ? <Button onClick={() => setEdit({ name: "", color: PALE_COLORS[0] })}><Plus /> Add category</Button> : <Button onClick={startCustom} disabled={busy}>Customise categories</Button>}
      </div>
      {!customised && <p className="mb-3 rounded-xl border bg-muted/40 p-3 text-xs text-muted-foreground">You're using the built-in list. Customise to rename, recolour, add or remove categories.</p>}
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {(customised ? categories.rows : cats.list.map((name) => ({ id: "", name, color: null as string | null }))).map((c) => (
          <div key={c.id || c.name} className="flex items-center gap-3 rounded-xl border bg-card/70 p-2.5">
            <span className="h-6 w-6 shrink-0 rounded-full border border-black/10" style={{ background: c.color ?? "hsl(var(--muted))" }} />
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{c.name}</p><p className="text-xs text-muted-foreground">{used(c.name)} expense{used(c.name) === 1 ? "" : "s"}</p></div>
            {customised && c.id && (
              <>
                <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground" aria-label={`Edit ${c.name}`} onClick={() => setEdit({ id: c.id, name: c.name, color: c.color, old: c.name })}><Pencil /></Button>
                <DeleteButton onConfirm={() => categories.remove(c.id)} />
              </>
            )}
          </div>
        ))}
      </div>
      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>{edit?.id ? "Edit category" : "Add category"}</DialogTitle></DialogHeader>
          {edit && (
            <div className="grid gap-3">
              <Field label="Name"><Input autoFocus value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} onKeyDown={(k) => k.key === "Enter" && save()} /></Field>
              {dup && <p className="-mt-1 text-xs text-destructive">That category already exists.</p>}
              {edit.id && edit.old !== edit.name.trim() && <p className="text-xs text-muted-foreground">Existing expenses in “{edit.old}” will be moved to the new name.</p>}
              <Field label="Colour"><ColorPicker value={edit.color} onChange={(c) => setEdit({ ...edit, color: c })} /></Field>
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button><Button onClick={save} disabled={busy || !edit?.name.trim() || dup}>{busy ? "Saving…" : "Save"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function AutopayTab() {
  const { autopays, methods } = useData();
  const [edit, setEdit] = useState<(AutopayDraft & { id?: string; method_id: string | null }) | null>(null);
  const { busy, run } = useBusy();
  const active = methods.rows.filter((m) => m.is_active);
  const save = () => run(async () => {
    if (!edit || !autopayValid(edit)) return;
    const { id, ...row } = edit;
    if (id) await autopays.update(id, { ...row, name: row.name.trim() });
    else await autopays.insert({ ...row, name: row.name.trim(), is_active: true, start_date: today() });
    setEdit(null);
  });
  const monthly = autopays.rows.filter((a) => a.is_active).reduce((s, a) => s + a.amount, 0);
  const open = (a?: Autopay) => setEdit(a ? { id: a.id, name: a.name, amount: a.amount, day_of_month: a.day_of_month, category: a.category, method_id: a.method_id } : { ...blankAutopay(), method_id: active[0]?.id ?? null });
  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Recurring payments. To add one, turn on “Recurring / auto-pay” when you add an expense. On each due date you get a notification to confirm it was debited, which logs the expense.{monthly > 0 && ` ${money(monthly)} per month in total.`}</p>
      </div>
      {autopays.rows.length ? (
        <div className="space-y-2">
          {autopays.rows.map((a) => {
            const m = methods.rows.find((x) => x.id === a.method_id);
            return (
              <div key={a.id} className={cn("flex flex-wrap items-center gap-3 rounded-xl border bg-card/70 p-3", !a.is_active && "opacity-60")}>
                <span className="grid h-9 w-9 place-items-center rounded-full" style={{ background: m?.color ?? "hsl(var(--muted))", color: ink }}><Repeat className="h-4 w-4" /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{a.name}</p>
                  <p className="text-xs text-muted-foreground">{ordinal(a.day_of_month)} of every month · {m ? `${pmName(m)}${m.last4 ? ` ••${m.last4}` : ""}` : "no account"}{a.is_active && ` · next ${format(parseISO(nextDue(a)), "d MMM")}`}</p>
                </div>
                <span className="text-sm font-semibold tabular-nums">{money(a.amount)}</span>
                <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-muted-foreground" onClick={() => autopays.update(a.id, { is_active: !a.is_active })}>{a.is_active ? "Pause" : "Resume"}</Button>
                <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground" aria-label={`Edit ${a.name}`} onClick={() => open(a)}><Pencil /></Button>
                <DeleteButton onConfirm={() => autopays.remove(a.id)} />
              </div>
            );
          })}
        </div>
      ) : <Empty>No auto-pays yet. Turn on “Recurring / auto-pay” when adding an expense.</Empty>}
      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Edit auto-pay</DialogTitle></DialogHeader>
          {edit && (
            <div className="grid gap-3">
              <AutopayFields value={edit} onChange={(v) => setEdit({ ...edit, ...v })} />
              <Field label="Debited from">
                <Select value={edit.method_id ?? ""} onValueChange={(v) => setEdit({ ...edit, method_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Choose a card or account…" /></SelectTrigger>
                  <SelectContent>{active.map((m) => <SelectItem key={m.id} value={m.id}>{pmName(m)}{m.last4 ? ` ••${m.last4}` : ""}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button><Button onClick={save} disabled={busy || !edit || !autopayValid(edit)}>{busy ? "Saving…" : "Save"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default function SettingsPage() {
  const [sp, setSp] = useSearchParams();
  const navigate = useNavigate();
  const loc = useLocation();
  const tab = sp.get("tab") ?? "cards";
  return (
    <>
      <Button variant="ghost" size="sm" className="-ml-2 mb-2 gap-1 text-muted-foreground" onClick={() => (loc.key !== "default" ? navigate(-1) : navigate("/expenses"))}>
        <ArrowLeft /> Back
      </Button>
      <PageHeader title="Settings" description="Configure the cards, accounts, categories and auto-pays used across your expenses.">
        <InstallButton />
      </PageHeader>
      <Tabs value={tab} onValueChange={(v) => setSp({ tab: v }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="cards">Cards</TabsTrigger>
          <TabsTrigger value="accounts">Accounts</TabsTrigger>
          <TabsTrigger value="categories">Categories</TabsTrigger>
          <TabsTrigger value="autopay">Auto-pay</TabsTrigger>
          <TabsTrigger value="feel">Sound &amp; haptics</TabsTrigger>
        </TabsList>
        <div className="mt-4 rounded-2xl border border-white/40 bg-card/75 p-4 shadow-soft backdrop-blur-xl dark:border-white/[0.07] dark:bg-card/65">
          <TabsContent value="cards" className="mt-0"><MethodsTab group="card" /></TabsContent>
          <TabsContent value="accounts" className="mt-0"><MethodsTab group="account" /></TabsContent>
          <TabsContent value="categories" className="mt-0"><CategoriesTab /></TabsContent>
          <TabsContent value="autopay" className="mt-0"><AutopayTab /></TabsContent>
          <TabsContent value="feel" className="mt-0"><FeelTab /></TabsContent>
        </div>
      </Tabs>
    </>
  );
}

function FeelSlider({ kind, title, hint }: { kind: FeelKind; title: string; hint: string }) {
  const [v, setV] = useState(() => getFeel(kind));
  const preview = () => { if (kind === "sound") click(true); else buzz([14, 20, 10]); };
  return (
    <div className="rounded-2xl border bg-card/70 p-4">
      <div className="flex items-baseline justify-between gap-3">
        <div className="text-sm font-semibold">{title}</div>
        <div className="text-sm tabular-nums text-muted-foreground">{v === 0 ? "Off" : `${v}%`}</div>
      </div>
      <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
      <input
        type="range" min={0} max={100} step={5} value={v} aria-label={title}
        onChange={(e) => { const n = Number(e.target.value); setV(n); setFeel(kind, n); }}
        onPointerUp={preview} onKeyUp={preview}
        className="mt-4 h-2 w-full cursor-pointer appearance-none rounded-full bg-muted accent-[hsl(var(--brand))]"
        style={{ background: `linear-gradient(90deg, hsl(var(--brand)) ${v}%, hsl(var(--muted)) ${v}%)` }}
      />
      <div className="mt-3 flex justify-between text-[11px] text-muted-foreground"><span>Off</span><Button type="button" variant="outline" size="sm" className="h-7 rounded-lg" onClick={preview}>Try it</Button><span>Max</span></div>
    </div>
  );
}

function FeelTab() {
  return (
    <div className="space-y-3">
      <FeelSlider kind="sound" title="Click sound" hint="The tick you hear while sliding over the bottom menu. Drag to 0 to mute it." />
      <FeelSlider kind="haptics" title="Vibration strength" hint="How strong the buzz is on each page you pass. iPhones don't allow web apps to vibrate, so this only affects Android." />
      <p className="px-1 text-xs text-muted-foreground">Saved on this device only.</p>
    </div>
  );
}
