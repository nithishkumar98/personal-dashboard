import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field } from "@/components/common";
import { useCategories } from "@/lib/autopay";
import type { Autopay } from "@/lib/types";

export type AutopayDraft = Pick<Autopay, "name" | "amount" | "day_of_month" | "category">;
export const blankAutopay = (): AutopayDraft => ({ name: "", amount: 0, day_of_month: 1, category: "Bills & Utilities" });
export const autopayValid = (a: AutopayDraft) => !!a.name.trim() && a.amount > 0 && a.day_of_month >= 1 && a.day_of_month <= 31;

export function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** Name, amount, debit day and category - shared by the account/card form and the Auto-pay tab. */
export function AutopayFields({ value, onChange }: { value: AutopayDraft; onChange: (v: AutopayDraft) => void }) {
  const cats = useCategories();
  const set = (p: Partial<AutopayDraft>) => onChange({ ...value, ...p });
  return (
    <div className="grid grid-cols-2 gap-3">
      <Field label="What is it for?" className="col-span-2">
        <Input value={value.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Netflix, Home loan EMI, SIP" />
      </Field>
      <Field label="Amount (₹)">
        <Input type="number" inputMode="decimal" value={value.amount || ""} onChange={(e) => set({ amount: Number(e.target.value) })} />
      </Field>
      <Field label="Debited on day">
        <Select value={String(value.day_of_month)} onValueChange={(v) => set({ day_of_month: Number(v) })}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent className="max-h-64">
            {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => <SelectItem key={d} value={String(d)}>{ordinal(d)} of every month</SelectItem>)}
          </SelectContent>
        </Select>
      </Field>
      <Field label="Category" className="col-span-2">
        <Select value={value.category ?? ""} onValueChange={(v) => set({ category: v })}>
          <SelectTrigger><SelectValue placeholder="Choose…" /></SelectTrigger>
          <SelectContent>{cats.list.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
        </Select>
      </Field>
      {value.day_of_month > 28 && <p className="col-span-2 text-xs text-muted-foreground">In shorter months this falls on the last day of the month.</p>}
    </div>
  );
}
