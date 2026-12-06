import { pmName } from "@/lib/types";
import { useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { Bell, Check, CheckCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Empty } from "@/components/common";
import { nextDue, pendingAutopays } from "@/lib/autopay";
import { useData } from "@/lib/data";
import { cn, money } from "@/lib/utils";

export function usePending() {
  const { autopays, runs } = useData();
  return useMemo(() => pendingAutopays(autopays.rows, runs.rows), [autopays.rows, runs.rows]);
}

/** Bell with a count badge. `variant="row"` is the wide sidebar entry. */
export function NotificationBell({ variant = "icon", collapsed = false }: { variant?: "icon" | "row"; collapsed?: boolean }) {
  const [open, setOpen] = useState(false);
  const n = usePending().length;
  const badge = n > 0 && (
    <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold leading-none text-white">{n > 9 ? "9+" : n}</span>
  );
  return (
    <>
      {variant === "icon" ? (
        <Button size="icon" variant="outline" className="relative shrink-0 rounded-xl" onClick={() => setOpen(true)} aria-label={`Notifications${n ? ` (${n})` : ""}`}>
          <Bell />{badge}
        </Button>
      ) : (
        <button onClick={() => setOpen(true)} title={collapsed ? "Notifications" : undefined}
          className={cn("relative flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted-foreground transition-all hover:bg-accent/70 hover:text-foreground", collapsed && "justify-center px-0")}>
          <span className="relative"><Bell className="h-[18px] w-[18px]" />{collapsed && badge}</span>
          {!collapsed && <>Notifications{n > 0 && <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1.5 text-[11px] font-semibold text-white">{n}</span>}</>}
        </button>
      )}
      <NotificationsDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

export function NotificationsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { autopays, runs, expenses, methods } = useData();
  const pending = usePending();
  const [busy, setBusy] = useState<string | null>(null);
  const methodName = (id: string | null) => { const m = methods.rows.find((x) => x.id === id); return m ? `${pmName(m)}${m.last4 ? ` ••${m.last4}` : ""}` : "no account set"; };

  const act = async (key: string, fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(key);
    try { await fn(); } finally { setBusy(null); }
  };
  const confirm = (a: (typeof pending)[number]) => act(`${a.autopay.id}|${a.due}`, async () => {
    const m = methods.rows.find((x) => x.id === a.autopay.method_id);
    const e = await expenses.insert({
      spent_on: a.due, amount: a.autopay.amount, category: a.autopay.category ?? "Other",
      payment_method_id: m?.id ?? null, payment_method: m ? pmName(m) : "Auto-pay", note: `Auto-pay: ${a.autopay.name}`,
    });
    if (e) await runs.insert({ autopay_id: a.autopay.id, due_date: a.due, status: "confirmed", expense_id: e.id });
  });
  const skip = (a: (typeof pending)[number]) => act(`${a.autopay.id}|${a.due}`, () => runs.insert({ autopay_id: a.autopay.id, due_date: a.due, status: "skipped" }));
  const confirmAll = () => act("all", async () => { for (const a of pending) await confirm(a); });

  const soon = autopays.rows.filter((a) => a.is_active).map((a) => ({ a, due: nextDue(a) }))
    .filter((x) => x.due <= format(new Date(Date.now() + 7 * 864e5), "yyyy-MM-dd")).sort((x, y) => x.due.localeCompare(y.due));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Notifications</DialogTitle>
          <DialogDescription>Auto-pays that should have been debited. Confirm once the money has left your account and it is logged as an expense.</DialogDescription>
        </DialogHeader>
        <div className="max-h-[55vh] space-y-2 overflow-y-auto">
          {pending.length ? pending.map((p) => {
            const key = `${p.autopay.id}|${p.due}`;
            return (
              <div key={key} className="rounded-xl border bg-card/70 p-3">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{p.autopay.name}</p>
                    <p className="text-xs text-muted-foreground">Due {format(parseISO(p.due), "d MMM")} · {methodName(p.autopay.method_id)}</p>
                  </div>
                  <span className="text-sm font-semibold tabular-nums">{money(p.autopay.amount)}</span>
                </div>
                <p className="mt-2 text-xs">Was this debited?</p>
                <div className="mt-1.5 flex gap-2">
                  <Button size="sm" className="h-8 flex-1" disabled={!!busy} onClick={() => confirm(p)}><Check /> {busy === key ? "Saving…" : "Yes, debited"}</Button>
                  <Button size="sm" variant="outline" className="h-8" disabled={!!busy} onClick={() => skip(p)}><X /> Not debited</Button>
                </div>
              </div>
            );
          }) : <Empty>You're all caught up.</Empty>}
          {pending.length > 1 && (
            <Button variant="ghost" size="sm" className="w-full" disabled={!!busy} onClick={confirmAll}><CheckCheck /> Confirm all {pending.length} as debited</Button>
          )}
          {soon.length > 0 && (
            <div className="pt-2">
              <p className="mb-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Coming up this week</p>
              {soon.map(({ a, due }) => (
                <div key={a.id} className="flex items-center gap-2 py-1 text-sm">
                  <span className="min-w-0 flex-1 truncate">{a.name}</span>
                  <span className="text-xs text-muted-foreground">{format(parseISO(due), "EEE d MMM")}</span>
                  <span className="w-20 text-right tabular-nums">{money(a.amount)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
