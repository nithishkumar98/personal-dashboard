import type { ReactNode } from "react";
import { Check, Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DatePill } from "@/components/DateTime";
import type { DateRange } from "@/components/common";
import { RANGE_LABELS, presetRange, type RangePreset } from "@/lib/period";
import { cn } from "@/lib/utils";

// Phone filtering: a search box + "Filters" button on the page, removable chips for what's active,
// and a sheet of big tappable options. Larger screens keep their inline dropdowns.

export interface ActiveChip { label: string; onRemove: () => void }

export function MobileFilterBar({ search, onSearch, placeholder = "Search", count, onOpen, chips, className }: {
  search?: string; onSearch?: (v: string) => void; placeholder?: string; count: number; onOpen: () => void; chips: ActiveChip[]; className?: string;
}) {
  return (
    <div className={cn("mb-4 md:hidden", className)}>
      <div className="flex gap-2">
        {onSearch ? (
          <label className="relative flex h-11 min-w-0 flex-1 items-center rounded-xl border border-input bg-card/80 shadow-sm focus-within:ring-2 focus-within:ring-ring/60">
            <Search className="ml-3 h-4 w-4 shrink-0 text-muted-foreground" />
            <input className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-[15px] outline-none placeholder:text-muted-foreground" placeholder={placeholder} value={search ?? ""} onChange={(e) => onSearch(e.target.value)} />
            {search && <button type="button" aria-label="Clear search" className="mr-2 grid h-6 w-6 place-items-center rounded-full bg-muted" onClick={() => onSearch("")}><X className="h-3 w-3" /></button>}
          </label>
        ) : <div className="flex-1" />}
        <Button type="button" variant={count ? "default" : "outline"} className="h-11 shrink-0 gap-2 rounded-xl px-3.5" onClick={onOpen} aria-label={`Filters${count ? `, ${count} active` : ""}`}>
          <SlidersHorizontal className="h-4 w-4" />Filters
          {count > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-background/25 px-1 text-[11px] tabular-nums">{count}</span>}
        </Button>
      </div>
      {chips.length > 0 && (
        <div className="scroll-row mt-2 gap-1.5">
          {chips.map((c) => (
            <button key={c.label} type="button" onClick={c.onRemove}
              className="flex snap-start items-center gap-1 rounded-full border border-primary/30 bg-primary/5 py-1 pl-3 pr-2 text-xs font-medium active:scale-95">
              {c.label}<X className="h-3 w-3 opacity-60" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function FilterSheet({ open, onOpenChange, onClear, resultLabel, children }: {
  open: boolean; onOpenChange: (o: boolean) => void; onClear: () => void; resultLabel: string; children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 pb-0">
        <DialogHeader className="pb-2"><DialogTitle>Filters</DialogTitle></DialogHeader>
        <div className="divide-y">{children}</div>
        <div className="sticky bottom-0 -mx-6 mt-2 flex gap-2 border-t bg-card px-6 pb-4 pt-3">
          <Button variant="outline" className="h-11 flex-1 rounded-xl" onClick={onClear}>Clear all</Button>
          <Button className="h-11 flex-[2] rounded-xl" onClick={() => onOpenChange(false)}>{resultLabel}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function FilterGroup({ title, children, hint }: { title: string; children: ReactNode; hint?: string }) {
  return (
    <div className="py-3.5">
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="text-sm font-semibold">{title}</h3>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

export interface ChipOption { value: string; label: string; dot?: string }

/** Tappable chips. Multi-select works on an array; single-select uses "all" for nothing picked. */
export function ChipGroup(props:
  | { multi: true; options: ChipOption[]; value: string[]; onChange: (v: string[]) => void }
  | { multi?: false; options: ChipOption[]; value: string; onChange: (v: string) => void; allLabel?: string | null }) {
  const opts = props.multi || props.allLabel === null ? props.options : [{ value: "all", label: props.allLabel ?? "Any" }, ...props.options];
  const on = (v: string) => (props.multi ? props.value.includes(v) : props.value === v);
  const tap = (v: string) => {
    if (props.multi) props.onChange(on(v) ? props.value.filter((x) => x !== v) : [...props.value, v]);
    else props.onChange(v);
  };
  return (
    <div className="flex flex-wrap gap-2">
      {opts.map((o) => (
        <button key={o.value} type="button" aria-pressed={on(o.value)} onClick={() => tap(o.value)}
          className={cn("flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm transition active:scale-95",
            on(o.value) ? "border-transparent bg-foreground font-medium text-background" : "bg-card/70 text-foreground/80")}>
          {on(o.value) && props.multi ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : o.dot ? <span className="h-2 w-2 rounded-full" style={{ background: o.dot }} /> : null}
          {o.label}
        </button>
      ))}
    </div>
  );
}

const PRESETS: RangePreset[] = ["today", "yesterday", "7d", "week", "month", "30d", "last_month", "year", "all", "custom"];
export function RangeChips({ value, onChange }: { value: DateRange; onChange: (r: DateRange) => void }) {
  return (
    <div className="grid gap-2">
      <ChipGroup options={PRESETS.map((p) => ({ value: p, label: RANGE_LABELS[p] }))} value={value.preset} allLabel={null}
        onChange={(p) => { const preset = p as RangePreset; onChange(preset === "custom" ? { ...value, preset } : { preset, ...presetRange(preset) }); }} />
      {value.preset === "custom" && (
        <div className="grid grid-cols-2 gap-2">
          <DatePill label="From" value={value.from} onChange={(from) => onChange({ ...value, from })} />
          <DatePill label="To" value={value.to} onChange={(to) => onChange({ ...value, to })} />
        </div>
      )}
    </div>
  );
}
