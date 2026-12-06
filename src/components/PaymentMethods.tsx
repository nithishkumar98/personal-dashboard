import { useEffect, useState } from "react";
import { Banknote, CreditCard, Landmark, Smartphone, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ColorPicker, Field, useBusy } from "@/components/common";
import { AutopayFields, autopayValid, blankAutopay, type AutopayDraft } from "@/components/AutopayForm";
import { useData } from "@/lib/data";
import { today } from "@/lib/period";
import { ACCOUNT_KINDS, PALE_COLORS, PAYMENT_KINDS, type PaymentKind, type PaymentMethod } from "@/lib/types";

export const kindIcon = (k: PaymentKind) =>
  k === "credit_card" || k === "debit_card" ? CreditCard : k === "upi" ? Smartphone : k === "net_banking" || k === "bank_account" ? Landmark : k === "cash" ? Banknote : Wallet;

const LINKABLE: PaymentKind[] = ["debit_card", "upi", "wallet", "net_banking"];
export type MethodGroup = "card" | "account";

/** Add / edit a card or an account. Auto-pay is an optional extra step. */
export function MethodDialog({ group, initial, open, onOpenChange }: {
  group: MethodGroup; initial?: PaymentMethod | null; open: boolean; onOpenChange: (o: boolean) => void;
}) {
  const { methods, autopays } = useData();
  const banks = methods.rows.filter((m) => m.kind === "bank_account" && m.is_active && m.id !== initial?.id);
  const isCardGroup = group === "card";
  const blank = (): Partial<PaymentMethod> => ({
    kind: isCardGroup ? "credit_card" : "bank_account", alias: "", bank_name: "", card_name: "", last4: "", is_active: true,
    color: PALE_COLORS[isCardGroup ? 8 : 5], balance: null, credit_limit: null,
  });
  const [form, setForm] = useState<Partial<PaymentMethod>>(blank());
  const [balanceText, setBalanceText] = useState("");
  const [limitText, setLimitText] = useState("");
  const [useAuto, setUseAuto] = useState(false);
  const [auto, setAuto] = useState<AutopayDraft>(blankAutopay());
  useEffect(() => {
    if (!open) return;
    const f = initial ?? blank();
    setForm(f); setBalanceText(f.balance != null ? String(f.balance) : ""); setLimitText(f.credit_limit != null ? String(f.credit_limit) : "");
    setUseAuto(false); setAuto(blankAutopay());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial]);
  const set = (p: Partial<PaymentMethod>) => setForm((f) => ({ ...f, ...p }));
  const last4Bad = !!form.last4 && !/^\d{4}$/.test(form.last4);
  const { busy, run } = useBusy();
  const linked = initial ? autopays.rows.filter((a) => a.method_id === initial.id).length : 0;
  const valid = !!form.alias?.trim() && !last4Bad && (!useAuto || autopayValid(auto));

  const saveRaw = async () => {
    if (!valid) return;
    const bal = balanceText.trim() === "" ? null : Number(balanceText);
    const balanceChanged = bal !== (initial?.balance ?? null);
    const row: Partial<PaymentMethod> = {
      kind: form.kind, alias: form.alias!.trim(), is_active: form.is_active ?? true, color: form.color ?? null,
      bank_name: form.bank_name?.trim() || null, last4: form.last4 || null,
      linked_id: LINKABLE.includes(form.kind as PaymentKind) ? form.linked_id ?? null : null,
      card_name: isCardGroup ? form.card_name?.trim() || null : null,
      credit_limit: isCardGroup && limitText.trim() !== "" ? Number(limitText) : null,
      ...(isCardGroup ? {} : { balance: bal, balance_as_of: bal == null ? null : balanceChanged || !initial?.balance_as_of ? today() : initial.balance_as_of }),
    };
    const saved = initial ? (await methods.update(initial.id, row), initial) : await methods.insert(row);
    if (useAuto && saved) await autopays.insert({ ...auto, name: auto.name.trim(), method_id: saved.id, is_active: true, start_date: today() });
    onOpenChange(false);
  };
  const save = () => run(saveRaw);
  const word = isCardGroup ? "card" : "account";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{initial ? `Edit ${word}` : `Add ${word}`}</DialogTitle>
          <DialogDescription>Only the last 4 digits are stored, never the full number.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          {isCardGroup ? (
            <Field label="Card type" className="col-span-2">
              <Select value={form.kind} onValueChange={(v) => set({ kind: v as PaymentKind })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="credit_card">Credit card</SelectItem>
                  <SelectItem value="debit_card">Debit card</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          ) : (
            <Field label="Account type" className="col-span-2">
              <Select value={form.kind} onValueChange={(v) => set({ kind: v as PaymentKind })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{PAYMENT_KINDS.filter((k) => ACCOUNT_KINDS.includes(k.value)).map((k) => <SelectItem key={k.value} value={k.value}>{k.label}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
          )}
          <Field label="Alias (what you call it)" className="col-span-2">
            <Input autoFocus value={form.alias ?? ""} onChange={(e) => set({ alias: e.target.value })} placeholder={isCardGroup ? "e.g. Daily card" : "e.g. Salary account"} />
          </Field>
          <Field label="Bank name"><Input value={form.bank_name ?? ""} onChange={(e) => set({ bank_name: e.target.value })} placeholder="e.g. HDFC Bank" /></Field>
          {LINKABLE.includes(form.kind as PaymentKind) && (
            <Field label={form.kind === "debit_card" ? "Linked bank account" : "Money comes from (bank account)"} className="col-span-2">
              <Select value={form.linked_id ?? "none"} onValueChange={(v) => set({ linked_id: v === "none" ? null : v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Not linked</SelectItem>
                  {banks.map((b) => <SelectItem key={b.id} value={b.id}>{b.alias}{b.last4 ? ` ••${b.last4}` : ""}</SelectItem>)}
                </SelectContent>
              </Select>
              <p className="mt-1 text-xs text-muted-foreground">Spending here reduces that account's balance.</p>
            </Field>
          )}
          <Field label={isCardGroup ? "Last 4 digits" : "Account no. last 4"}>
            <Input inputMode="numeric" maxLength={4} value={form.last4 ?? ""} aria-invalid={last4Bad}
              onChange={(e) => set({ last4: e.target.value.replace(/\D/g, "").slice(0, 4) })} placeholder="4821" />
          </Field>
          {last4Bad && <p className="col-span-2 -mt-1 text-xs text-destructive">Enter exactly 4 digits.</p>}
          {isCardGroup ? (
            <>
              <Field label="Card name"><Input value={form.card_name ?? ""} onChange={(e) => set({ card_name: e.target.value })} placeholder="e.g. Regalia, Millennia" /></Field>
              <Field label="Credit limit (₹, optional)">
                <Input type="number" inputMode="decimal" value={limitText} onChange={(e) => setLimitText(e.target.value)} placeholder="200000" />
              </Field>
            </>
          ) : (
            <Field label="Current balance (₹)" className="col-span-2">
              <Input type="number" inputMode="decimal" value={balanceText} onChange={(e) => setBalanceText(e.target.value)} placeholder="e.g. 45000" />
              <p className="mt-1 text-xs text-muted-foreground">Goes down automatically as you log expenses paid from this account.</p>
            </Field>
          )}
          <Field label="Colour" className="col-span-2"><ColorPicker value={form.color} onChange={(c) => set({ color: c })} /></Field>

          <div className="col-span-2 rounded-xl border bg-muted/40 p-3">
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
              <input type="checkbox" className="h-4 w-4 accent-[hsl(var(--brand))]" checked={useAuto} onChange={(e) => setUseAuto(e.target.checked)} />
              Set up an auto-pay <span className="text-xs font-normal text-muted-foreground">(optional)</span>
            </label>
            {linked > 0 && !useAuto && <p className="mt-1 text-xs text-muted-foreground">{linked} auto-pay{linked > 1 ? "s" : ""} already linked. Manage them in the Auto-pay tab.</p>}
            {useAuto && <div className="mt-3"><AutopayFields value={auto} onChange={setAuto} /></div>}
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save} disabled={busy || !valid}>{busy ? "Saving…" : initial ? "Save changes" : `Add ${word}`}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
