import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowDownRight, ArrowUpRight, Check, ChevronDown, MoreHorizontal, Pencil } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PALE_COLORS } from "@/lib/types";
import { RANGE_LABELS, presetRange, type RangePreset } from "@/lib/period";
import { cn } from "@/lib/utils";

export function PageHeader({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:mb-7 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
      <div>
        <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.02em] sm:text-[32px]">{title}</h1>
        {description && <p className="mt-1 hidden max-w-2xl text-sm text-muted-foreground sm:block">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2 max-sm:[&>*]:flex-1">{children}</div>}
    </div>
  );
}

/** Tiny trend line for stat cards. */
export function Sparkline({ data, color = "var(--series-1)", className }: { data: number[]; color?: string; className?: string }) {
  const id = useId().replace(/:/g, "");
  if (data.length < 2 || data.every((v) => v === 0)) return null;
  const max = Math.max(...data), min = Math.min(...data);
  const span = max - min || 1;
  const pts = data.map((v, i) => [(i / (data.length - 1)) * 100, 28 - ((v - min) / span) * 24]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className={cn("h-9 w-full overflow-visible", className)} aria-hidden>
      <defs>
        <linearGradient id={`g${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L100,30 L0,30 Z`} fill={`url(#g${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="1.75" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/** "+12% vs last month" chip. `goodWhenUp` decides the colour. */
export function Delta({ value, goodWhenUp = true, suffix }: { value: number | null; goodWhenUp?: boolean; suffix?: string }) {
  if (value == null || !isFinite(value)) return null;
  const up = value >= 0;
  const good = up === goodWhenUp;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn(
      "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-medium",
      Math.abs(value) < 0.5 ? "bg-muted text-muted-foreground"
        : good ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400" : "bg-red-500/12 text-red-700 dark:text-red-400"
    )}>
      <Icon className="h-3 w-3" />{Math.abs(value).toFixed(0)}%{suffix ? <span className="font-normal opacity-80">&nbsp;{suffix}</span> : null}
    </span>
  );
}

/** Opens a page's "add" dialog when it was reached from Quick add / the command palette. */
export function useQuickAdd(open: () => void) {
  const loc = useLocation();
  const nav = useNavigate();
  useEffect(() => {
    if ((loc.state as { quickAdd?: boolean } | null)?.quickAdd) {
      open();
      nav(loc.pathname, { replace: true, state: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loc.state]);
}

export function StatCard({
  label, value, hint, icon, tone, trend, trendColor, delta,
}: {
  label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; tone?: "good" | "bad" | "warn";
  trend?: number[]; trendColor?: string; delta?: ReactNode;
}) {
  return (
    <Card className="group relative overflow-hidden hover:shadow-lift">
      <CardContent className="p-3.5 pb-3 sm:p-4 sm:pb-3">
        <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
          <span className="truncate">{label}</span>
          {icon && <span className="hidden h-7 w-7 shrink-0 place-items-center sm:grid rounded-lg bg-muted text-foreground/70 [&_svg]:size-3.5">{icon}</span>}
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <div className="num truncate text-[21px] font-semibold leading-none tracking-tight sm:text-[26px]">{value}</div>
          {delta}
        </div>
        {hint && (
          <div
            className={cn(
              "mt-2 truncate text-xs text-muted-foreground",
              tone === "good" && "text-emerald-700 dark:text-emerald-400",
              tone === "bad" && "text-red-700 dark:text-red-400",
              tone === "warn" && "text-amber-700 dark:text-amber-400"
            )}
          >
            {hint}
          </div>
        )}
        {trend && <Sparkline data={trend} color={trendColor} className="-mx-1 mt-2" />}
      </CardContent>
    </Card>
  );
}

export function Section({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={cn("min-w-0", className)}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 p-4 pb-3 sm:p-5 sm:pb-3">
        <CardTitle className="text-[15px] font-semibold tracking-tight">{title}</CardTitle>
        {action}
      </CardHeader>
      <CardContent className="p-4 pt-0 sm:p-5 sm:pt-0">{children}</CardContent>
    </Card>
  );
}

export function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-dashed bg-card/40 p-8 text-center text-sm text-muted-foreground">{children}</div>;
}

export interface DateRange { preset: RangePreset; from: string; to: string }
export const initialRange = (preset: RangePreset = "month"): DateRange => ({ preset, ...presetRange(preset) });

export function RangeFilter({ value, onChange }: { value: DateRange; onChange: (r: DateRange) => void }) {
  return (
    <div className="flex items-center gap-2 sm:flex-wrap">
      <Select
        value={value.preset}
        onValueChange={(p) => {
          const preset = p as RangePreset;
          onChange(preset === "custom" ? { ...value, preset } : { preset, ...presetRange(preset) });
        }}
      >
        <SelectTrigger className="h-8 w-[140px]"><SelectValue /></SelectTrigger>
        <SelectContent>
          {Object.entries(RANGE_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
        </SelectContent>
      </Select>
      {value.preset === "custom" && (
        <>
          <Input type="date" className="h-8 w-[140px]" value={value.from} onChange={(e) => onChange({ ...value, from: e.target.value })} />
          <span className="text-xs text-muted-foreground">to</span>
          <Input type="date" className="h-8 w-[140px]" value={value.to} onChange={(e) => onChange({ ...value, to: e.target.value })} />
        </>
      )}
    </div>
  );
}

/** Generic filter dropdown with an "All" option. */
export function FilterSelect({
  value, onChange, options, placeholder, className,
}: { value: string; onChange: (v: string) => void; options: (string | { value: string; label: string })[]; placeholder: string; className?: string }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className={cn("h-8 w-[150px]", className)}><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{placeholder}</SelectItem>
        {options.map((o) => {
          const v = typeof o === "string" ? o : o.value;
          const l = typeof o === "string" ? o : o.label;
          return <SelectItem key={v} value={v}>{l}</SelectItem>;
        })}
      </SelectContent>
    </Select>
  );
}

/** Guards a save/submit action: ignores extra clicks while one is already running. */
export function useBusy() {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const run = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    if (lock.current) return undefined;
    lock.current = true; setBusy(true);
    try { return await fn(); } finally { lock.current = false; setBusy(false); }
  }, []);
  return { busy, run };
}

/** Trash icon; the first click arms it and turns it into a red "Confirm" button that keeps the trash icon. */
export function DeleteButton({ onConfirm, label = "Delete" }: { onConfirm: () => void; label?: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000); // give up quietly if nobody confirms
    return () => clearTimeout(t);
  }, [armed]);
  return armed ? (
    <Button size="sm" variant="destructive" className="h-7 gap-1 px-2 text-xs" aria-label={`Confirm ${label.toLowerCase()}`} title="Click again to delete"
      onClick={() => { setArmed(false); onConfirm(); }} onBlur={() => setArmed(false)} autoFocus>
      <Trash2 className="h-3.5 w-3.5" /> Confirm
    </Button>
  ) : (
    <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={() => setArmed(true)} aria-label={label} title={label}>
      <Trash2 />
    </Button>
  );
}

/** Recharts tooltip styled like shadcn. */
export function ChartTooltip({
  active, payload, label, format,
}: { active?: boolean; payload?: Array<{ name: string; value: number; color: string }>; label?: string; format?: (v: number) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border bg-popover/95 px-3 py-2 text-xs shadow-lift backdrop-blur-xl">
      {label && <div className="mb-1 font-medium">{label}</div>}
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          <span className="text-muted-foreground">{p.name}</span>
          <span className="ml-auto font-medium tabular-nums">{format ? format(p.value) : p.value}</span>
        </div>
      ))}
    </div>
  );
}

export const SERIES = Array.from({ length: 8 }, (_, i) => `var(--series-${i + 1})`);
export const axisProps = {
  stroke: "hsl(var(--muted-foreground))",
  fontSize: 11,
  tickLine: false,
  axisLine: false,
} as const;
export const gridProps = { stroke: "hsl(var(--grid))", vertical: false } as const;

export interface MultiOption { value: string; label: string; group?: string }
/** Multi-select filter dropdown: empty selection = no filtering. */
export function MultiFilter({ label, options, value, onChange, className }: {
  label: string; options: MultiOption[]; value: string[]; onChange: (v: string[]) => void; className?: string;
}) {
  const toggle = (v: string) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  const groups = [...new Set(options.map((o) => o.group ?? ""))];
  const first = options.find((o) => o.value === value[0])?.label;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className={cn("h-8 justify-between gap-2 rounded-lg font-normal", value.length && "border-primary/50 bg-primary/5", className)}>
          <span className="truncate">{value.length === 0 ? label : value.length === 1 ? first : `${label} · ${value.length}`}</span>
          <ChevronDown className="h-3.5 w-3.5 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-[320px] min-w-[220px] overflow-y-auto">
        {groups.map((g) => (
          <div key={g}>
            {g && <DropdownMenuLabel className="text-[11px] uppercase tracking-wide text-muted-foreground">{g}</DropdownMenuLabel>}
            {options.filter((o) => (o.group ?? "") === g).map((o) => (
              <DropdownMenuItem key={o.value} onSelect={(e) => { e.preventDefault(); toggle(o.value); }} className="gap-2">
                <span className={cn("grid h-4 w-4 place-items-center rounded border", value.includes(o.value) ? "border-primary bg-primary text-primary-foreground" : "border-input")}>
                  {value.includes(o.value) && <Check className="h-3 w-3" />}
                </span>
                <span className="truncate">{o.label}</span>
              </DropdownMenuItem>
            ))}
          </div>
        ))}
        {value.length > 0 && (
          <DropdownMenuItem onSelect={() => onChange([])} className="mt-1 justify-center border-t text-xs text-muted-foreground">Clear {label.toLowerCase()}</DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Row of round pale swatches. */
export function ColorPicker({ value, onChange }: { value: string | null | undefined; onChange: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Colour">
      {PALE_COLORS.map((c) => (
        <button key={c} type="button" role="radio" aria-checked={value === c} aria-label={`Colour ${c}`} onClick={() => onChange(c)}
          className={cn("grid h-8 w-8 place-items-center rounded-full border border-black/10 transition-transform hover:scale-110", value === c && "ring-2 ring-foreground ring-offset-2 ring-offset-background")}
          style={{ background: c }}>
          {value === c && <Check className="h-4 w-4 text-black/60" strokeWidth={3} />}
        </button>
      ))}
    </div>
  );
}

/** Phone rows: a "⋯" button that opens Edit / Delete (delete asks once more). */
export function RowMenu({ onEdit, onDelete, extra }: { onEdit?: () => void; onDelete?: () => void; extra?: { label: string; onSelect: () => void }[] }) {
  const [confirm, setConfirm] = useState(false);
  return (
    <DropdownMenu onOpenChange={(o) => !o && setConfirm(false)}>
      <DropdownMenuTrigger asChild>
        <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0 text-muted-foreground" aria-label="More actions" onClick={(e) => e.stopPropagation()}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[160px]" onClick={(e) => e.stopPropagation()}>
        {extra?.map((x) => <DropdownMenuItem key={x.label} onSelect={x.onSelect}>{x.label}</DropdownMenuItem>)}
        {onEdit && <DropdownMenuItem onSelect={onEdit}><Pencil />Edit</DropdownMenuItem>}
        {onDelete && (confirm
          ? <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={onDelete}><Trash2 />Tap again to delete</DropdownMenuItem>
          : <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={(e) => { e.preventDefault(); setConfirm(true); }}><Trash2 />Delete</DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** A tappable phone list row: leading badge, title + subtitle, trailing value, optional menu. */
export function ListRow({ lead, title, sub, value, valueSub, onClick, menu, className }: {
  lead?: ReactNode; title: ReactNode; sub?: ReactNode; value?: ReactNode; valueSub?: ReactNode; onClick?: () => void; menu?: ReactNode; className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-3 py-2.5", onClick && "cursor-pointer active:opacity-70", className)} onClick={onClick} role={onClick ? "button" : undefined}>
      {lead}
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{title}</div>
        {sub && <div className="truncate text-xs text-muted-foreground">{sub}</div>}
      </div>
      {(value != null || valueSub) && (
        <div className="shrink-0 text-right">
          {value != null && <div className="text-sm font-semibold tabular-nums">{value}</div>}
          {valueSub && <div className="text-[11px] text-muted-foreground">{valueSub}</div>}
        </div>
      )}
      {menu}
    </div>
  );
}
