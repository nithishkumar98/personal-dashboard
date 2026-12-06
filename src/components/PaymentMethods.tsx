import { useEffect, useState } from "react";
import { CreditCard, Landmark, Pencil, Plus, Smartphone, Wallet, Banknote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { DeleteButton, Empty, Field, useBusy } from "@/components/common";
import { useData } from "@/lib/data";
import { PAYMENT_KINDS, pmDetail, type PaymentKind, type PaymentMethod } from "@/lib/types";

export const kindIcon = (k: PaymentKind) =>
  k === "credit_card" || k === "debit_card" ? CreditCard : k === "upi" ? Smartphone : k === "net_banking" ? Landmark : k === "cash" ? Banknote : Wallet;

const blank = (): Partial<PaymentMethod> => ({ kind: "credit_card", alias: "", bank_name: "", card_name: "", last4: "", is_active: true });

export function PaymentMethodsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { methods } = useData();
  const [form, setForm] = useState<Partial<PaymentMethod> | null>(null);
  useEffect(() => { if (!open) setForm(null); }, [open]);
  const set = (p: Partial<PaymentMethod>) => setForm((f) => ({ ...f, ...p }));
  const isCard = form?.kind === "credit_card" || form?.kind === "debit_card";
  const last4Bad = !!form?.last4 && !/^\d{4}$/.test(form.last4);
  const { busy, run } = useBusy();
  const save = (...a: Parameters<typeof saveRaw>) => run(() => saveRaw(...a));
  const saveRaw = async () => {
    if (!form || !form.alias?.trim() || last4Bad) return;
    const row = {
      kind: form.kind, alias: form.alias.trim(), is_active: form.is_active ?? true,
      bank_name: form.bank_name?.trim() || null, card_name: isCard ? form.card_name?.trim() || null : null, last4: form.last4 || null,
    } as Partial<PaymentMethod>;
    if (form.id) await methods.update(form.id, row); else await methods.insert(row);
    setForm(null);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Payment methods</DialogTitle>
          <DialogDescription>Add your cards and accounts once, then pick them when logging an expense. Only the last 4 digits are stored, never the full number.</DialogDescription>
        </DialogHeader>

        {form ? (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Type" className="col-span-2">
              <Select value={form.kind} onValueChange={(v) => set({ kind: v as PaymentKind })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{PAYMENT_KINDS.map((k) => <SelectItem key={k.value} value={k.value}>{k.label}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Alias (what you call it)" className="col-span-2">
              <Input autoFocus value={form.alias ?? ""} onChange={(e) => set({ alias: e.target.value })} placeholder="e.g. Daily card, Salary account" />
            </Field>
            <Field label="Bank name"><Input value={form.bank_name ?? ""} onChange={(e) => set({ bank_name: e.target.value })} placeholder="e.g. HDFC Bank" /></Field>
            <Field label="Last 4 digits">
              <Input inputMode="numeric" maxLength={4} value={form.last4 ?? ""} aria-invalid={last4Bad}
                onChange={(e) => set({ last4: e.target.value.replace(/\D/g, "").slice(0, 4) })} placeholder="4821" />
            </Field>
            {isCard && (
              <Field label="Card name" className="col-span-2">
                <Input value={form.card_name ?? ""} onChange={(e) => set({ card_name: e.target.value })} placeholder="e.g. Regalia, Millennia, Amazon Pay ICICI" />
              </Field>
            )}
            {last4Bad && <p className="col-span-2 text-xs text-destructive">Enter exactly 4 digits.</p>}
            <DialogFooter className="col-span-2 gap-2">
              <Button variant="outline" onClick={() => setForm(null)}>Cancel</Button>
              <Button onClick={save} disabled={busy || (!form.alias?.trim() || last4Bad)}>{form.id ? "Save changes" : "Add method"}</Button>
            </DialogFooter>
          </div>
        ) : (
          <>
            <div className="max-h-[50vh] space-y-2 overflow-y-auto">
              {methods.rows.length ? methods.rows.map((m) => {
                const Icon = kindIcon(m.kind);
                return (
                  <div key={m.id} className="flex items-center gap-3 rounded-xl border bg-card/60 p-3">
                    <span className="grid h-9 w-9 place-items-center rounded-lg bg-muted"><Icon className="h-4 w-4" /></span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 truncate text-sm font-medium">{m.alias}{!m.is_active && <Badge variant="outline">Archived</Badge>}</div>
                      <div className="text-xs text-muted-foreground">{PAYMENT_KINDS.find((k) => k.value === m.kind)?.label}{pmDetail(m) ? ` · ${pmDetail(m)}` : ""}</div>
                    </div>
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground" aria-label="Edit" onClick={() => setForm(m)}><Pencil /></Button>
                    <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-muted-foreground" onClick={() => methods.update(m.id, { is_active: !m.is_active })}>{m.is_active ? "Archive" : "Restore"}</Button>
                    <DeleteButton onConfirm={() => methods.remove(m.id)} />
                  </div>
                );
              }) : <Empty>No saved cards or accounts yet.</Empty>}
            </div>
            <DialogFooter><Button onClick={() => setForm(blank())}><Plus /> Add payment method</Button></DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
