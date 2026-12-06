import { pmName } from "@/lib/types";
import { useState } from "react";
import { Eye, EyeOff, Landmark } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Section } from "@/components/common";
import { accountBalance } from "@/lib/autopay";
import { useData } from "@/lib/data";
import { money } from "@/lib/utils";

/** Current balance of each bank account. Hidden until the eye is toggled. */
export function BankBalances() {
  const { methods, expenses, topups, transfers } = useData();
  const navigate = useNavigate();
  const [show, setShow] = useState(false);
  const banks = methods.rows.filter((m) => m.kind === "bank_account" && m.is_active);
  if (!banks.length) return null;
  const rows = banks.map((m) => ({ m, bal: accountBalance(m, expenses.rows, methods.rows, topups.rows, transfers.rows) }));
  const total = rows.reduce((s, r) => s + (r.bal ?? 0), 0);
  const mask = (v: string) => (show ? v : "₹ ••••••");
  return (
    <Section title="Bank balances" className="mb-4"
      action={
        <div className="flex items-center gap-1">
          <Button size="sm" variant="ghost" className="h-8 text-xs text-muted-foreground" onClick={() => navigate("/settings?tab=accounts")}>Manage</Button>
          <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => setShow((s) => !s)} aria-pressed={show} aria-label={show ? "Hide balances" : "Show balances"}>
            {show ? <EyeOff /> : <Eye />}
          </Button>
        </div>
      }>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {rows.map(({ m, bal }) => (
          <div key={m.id} className="flex items-center gap-3 rounded-xl border p-3" style={{ background: `${m.color ?? "#e5e7eb"}55` }}>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[#1f2937]" style={{ background: m.color ?? "#e5e7eb" }}><Landmark className="h-4 w-4" /></span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{pmName(m)}</p>
              <p className="truncate text-xs text-muted-foreground">{[m.bank_name, m.last4 && `••${m.last4}`].filter(Boolean).join(" · ") || "Bank account"}</p>
            </div>
            <span className="text-sm font-semibold tabular-nums" aria-label={show ? undefined : "Balance hidden"}>{bal == null ? "—" : mask(money(bal))}</span>
          </div>
        ))}
      </div>
      {rows.length > 1 && (
        <p className="mt-3 flex justify-between text-xs text-muted-foreground"><span>Total across {rows.length} accounts</span><span className="font-medium tabular-nums text-foreground">{mask(money(total))}</span></p>
      )}
    </Section>
  );
}
