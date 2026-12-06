import { pmName } from "@/lib/types";
import { useMemo } from "react";
import { ArrowLeftRight, ArrowDownLeft } from "lucide-react";
import { DeleteButton, Section } from "@/components/common";
import { shortDate } from "@/components/MoneyForms";
import { useData } from "@/lib/data";
import { inRange } from "@/lib/period";
import { money } from "@/lib/utils";

/** Income and self-transfers in the selected range. They are not counted as spending. */
export function MoneyMovements({ from, to }: { from: string; to: string }) {
  const { topups, transfers, methods } = useData();
  const name = (id: string) => { const m = methods.rows.find((x) => x.id === id); return m ? pmName(m) : "Deleted account"; };
  const rows = useMemo(() => [
    ...topups.rows.filter((t) => inRange(t.added_on, from, to)).map((t) => ({ id: t.id, kind: "income" as const, date: t.added_on, amount: t.amount, text: `${t.note ? `${t.note} → ` : ""}${name(t.method_id)}`, remove: () => topups.remove(t.id) })),
    ...transfers.rows.filter((t) => inRange(t.transfer_date, from, to)).map((t) => ({ id: t.id, kind: "transfer" as const, date: t.transfer_date, amount: t.amount, text: `${name(t.from_id)} → ${name(t.to_id)}${t.note ? ` · ${t.note}` : ""}`, remove: () => transfers.remove(t.id) })),
  ].sort((a, b) => b.date.localeCompare(a.date)),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [topups.rows, transfers.rows, methods.rows, from, to]);
  if (!rows.length) return null;
  const incoming = rows.filter((r) => r.kind === "income").reduce((s, r) => s + r.amount, 0);
  return (
    <Section title="Income & transfers" className="mb-4" action={<span className="text-xs text-muted-foreground tabular-nums">{incoming > 0 && `${money(incoming)} income · `}not counted as spending</span>}>
      <ul className="divide-y">
        {rows.slice(0, 50).map((r) => (
          <li key={`${r.kind}${r.id}`} className="flex items-center gap-3 py-2 text-sm">
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${r.kind === "income" ? "bg-emerald-100 text-emerald-700" : "bg-sky-100 text-sky-700"}`}>
              {r.kind === "income" ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowLeftRight className="h-4 w-4" />}
            </span>
            <div className="min-w-0 flex-1"><p className="truncate">{r.text}</p><p className="text-xs text-muted-foreground">{shortDate(r.date)} · {r.kind === "income" ? "Income" : "Transfer"}</p></div>
            <span className={`tabular-nums font-medium ${r.kind === "income" ? "text-emerald-600" : ""}`}>{r.kind === "income" ? "+" : ""}{money(r.amount)}</span>
            <DeleteButton onConfirm={r.remove} />
          </li>
        ))}
      </ul>
    </Section>
  );
}
