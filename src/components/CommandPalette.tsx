import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { CornerDownLeft, Moon, Plus, Search, Sun } from "lucide-react";
import { NAV } from "@/components/nav";
import { cn } from "@/lib/utils";

interface Cmd { id: string; group: string; label: string; hint?: string; icon: JSX.Element; run: () => void; keywords?: string }

export function CommandPalette({ open, onOpenChange, dark, setDark }: {
  open: boolean; onOpenChange: (o: boolean) => void; dark: boolean; setDark: (d: boolean) => void;
}) {
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const cmds = useMemo<Cmd[]>(() => {
    const go = (to: string, quickAdd = false) => () => { onOpenChange(false); nav(to, { state: quickAdd ? { quickAdd: true } : null }); };
    return [
      ...NAV.filter((n) => n.addLabel).map((n) => ({
        id: `add${n.to}`, group: "Create", label: `New ${n.addLabel!.toLowerCase()}`, hint: n.label,
        icon: <Plus />, run: go(n.to, true), keywords: `add create ${n.label}`,
      })),
      ...NAV.map((n) => ({ id: `go${n.to}`, group: "Go to", label: n.label, hint: n.hint, icon: <n.icon />, run: go(n.to) })),
      { id: "theme", group: "Preferences", label: dark ? "Switch to light mode" : "Switch to dark mode", icon: dark ? <Sun /> : <Moon />,
        run: () => { setDark(!dark); onOpenChange(false); }, keywords: "theme dark light" },
    ];
  }, [nav, onOpenChange, dark, setDark]);

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? cmds.filter((c) => `${c.label} ${c.hint ?? ""} ${c.keywords ?? ""}`.toLowerCase().includes(t)) : cmds;
  }, [q, cmds]);

  useEffect(() => { setI(0); }, [q, open]);
  useEffect(() => { if (open) setQ(""); }, [open]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${i}"]`)?.scrollIntoView({ block: "nearest" });
  }, [i]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setI((x) => Math.min(shown.length - 1, x + 1)); }
    if (e.key === "ArrowUp") { e.preventDefault(); setI((x) => Math.max(0, x - 1)); }
    if (e.key === "Enter") { e.preventDefault(); shown[i]?.run(); }
  };

  let lastGroup = "";
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          onKeyDown={onKey}
          className="fixed left-1/2 top-[14vh] z-50 w-[92vw] max-w-xl -translate-x-1/2 overflow-hidden rounded-2xl border bg-popover/95 shadow-lift backdrop-blur-xl data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=open]:slide-in-from-top-2"
        >
          <DialogPrimitive.Title className="sr-only">Command palette</DialogPrimitive.Title>
          <div className="flex items-center gap-3 border-b px-4">
            <Search className="h-4 w-4 text-muted-foreground" />
            <input
              autoFocus value={q} onChange={(e) => setQ(e.target.value)}
              placeholder="Jump to a page or create something…"
              className="h-12 w-full bg-transparent text-[15px] outline-none placeholder:text-muted-foreground"
            />
            <kbd className="rounded-md border bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">ESC</kbd>
          </div>
          <div ref={listRef} className="max-h-[52vh] overflow-y-auto p-2">
            {shown.length === 0 && <div className="px-3 py-8 text-center text-sm text-muted-foreground">No matches.</div>}
            {shown.map((c, idx) => {
              const header = c.group !== lastGroup ? (lastGroup = c.group) : null;
              return (
                <div key={c.id}>
                  {header && <div className="px-3 pb-1 pt-3 text-[11px] font-medium uppercase tracking-wide text-muted-foreground/80">{header}</div>}
                  <button
                    data-idx={idx}
                    onMouseMove={() => setI(idx)}
                    onClick={c.run}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors [&_svg]:size-4",
                      idx === i ? "bg-accent text-accent-foreground" : "text-foreground/90"
                    )}
                  >
                    <span className={cn("grid h-7 w-7 place-items-center rounded-lg border bg-card", idx === i && "border-brand/40 text-brand")}>{c.icon}</span>
                    <span className="font-medium">{c.label}</span>
                    {c.hint && <span className="truncate text-xs text-muted-foreground">{c.hint}</span>}
                    {idx === i && <CornerDownLeft className="ml-auto text-muted-foreground" />}
                  </button>
                </div>
              );
            })}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
