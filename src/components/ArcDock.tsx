import { useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { ChevronDown, ChevronUp, Plus } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { NAV } from "@/components/nav";
import { cn } from "@/lib/utils";

// Geometry (px). The pivot is the centre of the Overview orb; the other pages sit on a half circle around it.
const R = 156;      // radius of the glass half-disc
const ORBIT = 111;  // distance of the page buttons from the pivot
const PIVOT_Y = 44; // pivot height above the bottom edge

const buzz = () => { try { navigator.vibrate?.(8); } catch { /* not supported */ } };

/** Mobile navigation: Overview in the centre, every other page on a semicircle around it. */
export function ArcDock() {
  const loc = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(() => { try { return localStorage.getItem("ld-dock") !== "0"; } catch { return true; } });
  useEffect(() => { try { localStorage.setItem("ld-dock", open ? "1" : "0"); } catch { /* storage may be blocked */ } }, [open]);

  const home = NAV[0];
  const others = NAV.slice(1);
  const activeIdx = others.findIndex((n) => loc.pathname.startsWith(n.to));
  const onHome = activeIdx === -1;
  const pos = (i: number) => {
    const theta = Math.PI - (Math.PI / (others.length * 2)) * (2 * i + 1); // left → right across the top half
    return { x: Math.cos(theta) * ORBIT, y: Math.sin(theta) * ORBIT };
  };
  const ind = onHome ? { x: 0, y: 0 } : pos(activeIdx);
  const quickAdd = (to: string) => navigate(to, { state: { quickAdd: true } });
  const slot = { bottom: `calc(${PIVOT_Y}px + env(safe-area-inset-bottom))` };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 md:hidden" style={{ height: R + PIVOT_Y + 28 }}>
      <div className="relative mx-auto h-full w-full max-w-[420px]">
        {/* glass half-disc */}
        <div className="absolute left-1/2 -translate-x-1/2 overflow-hidden" style={{ width: R * 2, height: R + PIVOT_Y, bottom: 0 }} aria-hidden>
          <div
            className={cn(
              "dock-disc absolute left-0 rounded-full border border-white/50 shadow-lift backdrop-blur-2xl transition-all duration-500 ease-[cubic-bezier(.34,1.3,.64,1)] dark:border-white/10",
              open ? "scale-100 opacity-100" : "scale-[.28] opacity-0",
            )}
            style={{ width: R * 2, height: R * 2, top: 0 }}
          />
        </div>

        {/* moving highlight ring */}
        <span
          aria-hidden
          className="absolute h-[54px] w-[54px] -translate-x-1/2 translate-y-1/2 rounded-full border-2 transition-[left,bottom,width,height,opacity] duration-500 ease-[cubic-bezier(.34,1.56,.64,1)]"
          style={{
            left: `calc(50% + ${ind.x}px)`, bottom: `calc(${PIVOT_Y + ind.y}px + env(safe-area-inset-bottom))`,
            ...(onHome ? { width: 80, height: 80 } : {}), opacity: open || onHome ? 1 : 0,
            borderColor: "hsl(var(--brand) / .75)", boxShadow: "0 0 22px hsl(var(--brand) / .45)",
          }}
        />

        {/* pages on the arc */}
        {others.map((n, i) => {
          const { x, y } = pos(i);
          const active = i === activeIdx;
          return (
            <NavLink
              key={n.to} to={n.to} aria-label={n.label} onClick={buzz} tabIndex={open ? 0 : -1}
              className={cn("group absolute flex w-[58px] -translate-x-1/2 translate-y-1/2 flex-col items-center gap-0.5", open ? "pointer-events-auto" : "pointer-events-none")}
              style={{
                left: `calc(50% + ${open ? x : 0}px)`, ...slot,
                bottom: `calc(${PIVOT_Y + (open ? y : 0)}px + env(safe-area-inset-bottom))`,
                opacity: open ? 1 : 0, transform: `translate(-50%, 50%) scale(${open ? 1 : 0.2})`,
                transition: "all .5s cubic-bezier(.34,1.45,.64,1)", transitionDelay: `${open ? i * 35 : 0}ms`,
              }}
            >
              <span
                className={cn("grid h-11 w-11 place-items-center rounded-full border shadow-soft transition-transform duration-200 group-active:scale-90", active ? "border-transparent text-white" : "border-border/60 bg-card/85 backdrop-blur")}
                style={active ? { background: `linear-gradient(135deg, hsl(${n.hue} 85% 58%), hsl(${n.hue + 40} 80% 50%))` } : { color: `hsl(${n.hue} 70% 48%)` }}
              >
                <n.icon className="h-[20px] w-[20px]" />
              </span>
              <span className={cn("text-[9.5px] font-medium leading-none", active ? "text-foreground" : "text-muted-foreground")}>{n.label}</span>
            </NavLink>
          );
        })}

        {/* centre orb: Overview */}
        <NavLink
          to="/" end aria-label={home.label}
          onClick={(e) => { buzz(); if (onHome) { e.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); } }}
          className="pointer-events-auto absolute left-1/2 grid h-16 w-16 -translate-x-1/2 translate-y-1/2 place-items-center rounded-full text-white shadow-lift transition-transform duration-200 active:scale-90"
          style={{ ...slot, background: "linear-gradient(145deg, hsl(var(--brand)), hsl(265 80% 60%) 60%, hsl(330 80% 62%))" }}
        >
          <span className="absolute inset-0 animate-pulse rounded-full opacity-40 blur-md" style={{ background: "inherit" }} aria-hidden />
          <home.icon className="relative h-7 w-7" />
        </NavLink>

        {/* fold / unfold handle */}
        <button
          type="button" onClick={() => { buzz(); setOpen((o) => !o); }} aria-label={open ? "Fold menu" : "Unfold menu"} aria-expanded={open}
          className="pointer-events-auto absolute left-1/2 grid h-6 w-10 -translate-x-1/2 place-items-center rounded-full border bg-card/80 text-muted-foreground shadow-sm backdrop-blur transition-all duration-500"
          style={{ bottom: `calc(${PIVOT_Y + (open ? R - 4 : 46)}px + env(safe-area-inset-bottom))` }}
        >
          {open ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
        </button>

        {/* quick add */}
        <div className="pointer-events-auto absolute right-4" style={{ bottom: "calc(18px + env(safe-area-inset-bottom))" }}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" aria-label="Quick add" className="grid h-12 w-12 place-items-center rounded-full bg-foreground text-background shadow-lift transition-transform active:scale-90">
                <Plus className="h-6 w-6" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="end" className="mb-1">
              <DropdownMenuLabel>Create new</DropdownMenuLabel>
              {NAV.filter((n) => n.addLabel).map((n) => (
                <DropdownMenuItem key={n.to} onSelect={() => quickAdd(n.to)}><n.icon />{n.addLabel}</DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </div>
  );
}
