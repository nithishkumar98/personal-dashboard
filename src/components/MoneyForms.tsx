import { useEffect, useState } from "react";
import { format } from "date-fns";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field, useBusy } from "@/components/common";
import { useData } from "@/lib/data";
import { today } from "@/lib/period";
import { isCard, type PaymentMethod, pmName } from "@/lib/types";

const label = (m: PaymentMethod) => `${pmName(m)}${m.last4 ? ` ••${m.last4}` : ""}`;

/** Accounts money can sit in: everything that is not a card. */
function useAccounts() {
  const { methods } = useData();
  return methods.rows.filter((m) => !isCard(m) && m.is_active);
}

function NoAccounts({ onDone }: { onDone: () => void }) {
  return <p className="rounded-xl border bg-muted/40 p-3 text-sm text-muted-foreground">Add a bank account or cash account in Settings → Accounts first.<Button variant="link" className="px-1" onClick={onDone}>Close</Button></p>;
}

/** Money coming in (salary, gift, cash deposit ...): same questions as "Add money" in Settings. */
export function IncomeForm({ defaultDate, onDone }: { defaultDate?: string; onDone: () => void }) {
  const { topups } = useData();
  const accounts = useAccounts();
  const [acc, setAcc] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(defaultDate ?? today());
  const [note, setNote] = useState("");
  const { busy, run } = useBusy();
  useEffect(() => { setDate(defaultDate ?? today()); }, [defaultDate]);
  const id = acc || accounts[0]?.id || "";
  const m = accounts.find((a) => a.id === id);
  const save = () => run(async () => {
    if (!id || !(Number(amount) > 0)) return;
    await topups.insert({ method_id: id, amount: Number(amount), added_on: date, note: note.trim() || null });
    onDone();
  });
  if (!accounts.length) return <NoAccounts onDone={onDone} />;
  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Amount (₹)"><Input autoFocus type="number" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} onKeyDown={(k) => k.key === "Enter" && save()} /></Field>
        <Field label="Date"><Input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></Field>
        <Field label="Credited to" className="sm:col-span-2">
          <Select value={id} onValueChange={setAcc}>
            <SelectTrigger><SelectValue placeholder="Choose an account" /></SelectTrigger>
            <SelectContent>{accounts.map((a) => <SelectItem key={a.id} value={a.id}>{label(a)}</SelectItem>)}</SelectContent>
          </Select>
          {m && m.balance == null && <p className="mt-1 text-xs text-muted-foreground">This account has no starting balance yet. Set one in Settings → Accounts to see its balance.</p>}
        </Field>
        <Field label="Note (optional)" className="sm:col-span-2"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Salary, ATM withdrawal, gift" onKeyDown={(k) => k.key === "Enter" && save()} /></Field>
      </div>
      <DialogFooter className="gap-2"><Button onClick={save} disabled={busy || !id || !(Number(amount) > 0)}>{busy ? "Saving…" : "Add income"}</Button></DialogFooter>
    </>
  );
}

/** Move money between your own accounts. */
export function TransferForm({ defaultDate, onDone }: { defaultDate?: string; onDone: () => void }) {
  const { transfers } = useData();
  const accounts = useAccounts();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(defaultDate ?? today());
  const [note, setNote] = useState("");
  const { busy, run } = useBusy();
  useEffect(() => { setDate(defaultDate ?? today()); }, [defaultDate]);
  const f = from || accounts[0]?.id || "";
  const t = to && to !== f ? to : accounts.find((a) => a.id !== f)?.id || "";
  const same = !!f && f === t;
  const save = () => run(async () => {
    if (!f || !t || same || !(Number(amount) > 0)) return;
    await transfers.insert({ from_id: f, to_id: t, amount: Number(amount), transfer_date: date, note: note.trim() || null });
    onDone();
  });
  if (accounts.length < 2) return <p className="rounded-xl border bg-muted/40 p-3 text-sm text-muted-foreground">You need at least two accounts (for example a bank account and Cash in hand) to make a transfer. Add them in Settings → Accounts.<Button variant="link" className="px-1" onClick={onDone}>Close</Button></p>;
  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="From">
          <Select value={f} onValueChange={setFrom}>
            <SelectTrigger className="[&>span]:truncate"><SelectValue /></SelectTrigger>
            <SelectContent>{accounts.map((a) => <SelectItem key={a.id} value={a.id} disabled={a.id === t}>{label(a)}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        <Field label="To">
          <Select value={t} onValueChange={setTo}>
            <SelectTrigger className="[&>span]:truncate"><SelectValue /></SelectTrigger>
            <SelectContent>{accounts.map((a) => <SelectItem key={a.id} value={a.id} disabled={a.id === f}>{label(a)}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        <Field label="Amount (₹)"><Input autoFocus type="number" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} onKeyDown={(k) => k.key === "Enter" && save()} /></Field>
        <Field label="Date"><Input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></Field>
        <Field label="Note (optional)" className="sm:col-span-2"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Moved to savings, ATM cash" onKeyDown={(k) => k.key === "Enter" && save()} /></Field>
        {Number(amount) > 0 && (
          <p className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground sm:col-span-2">
            Balance of <b className="text-foreground">{pmName(accounts.find((a) => a.id === f)!)}</b> goes down and <b className="text-foreground">{pmName(accounts.find((a) => a.id === t)!)}</b> goes up <ArrowRight className="h-3 w-3" /> by ₹{Number(amount).toLocaleString("en-IN")}.
          </p>
        )}
      </div>
      <DialogFooter className="gap-2"><Button onClick={save} disabled={busy || same || !f || !t || !(Number(amount) > 0)}>{busy ? "Saving…" : "Transfer"}</Button></DialogFooter>
    </>
  );
}

export const shortDate = (d: string) => format(new Date(`${d}T00:00:00`), "d MMM");
