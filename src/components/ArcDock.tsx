import { useEffect, useRef, useState, type TouchEvent } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { NAV } from "@/components/nav";
import { cn } from "@/lib/utils";

// Geometry (px). The pivot is the centre of the Overview orb; the other pages sit on a half circle around it.
const R = 190;      // radius of the glass half-disc
const ORBIT = 136;  // distance of the page buttons from the pivot
const PIVOT_Y = 50; // pivot height above the bottom edge
export const DOCK_SPACE = R + PIVOT_Y + 48; // room the page keeps free at the bottom

const buzz = (ms: number | number[] = 8) => { try { navigator.vibrate?.(ms); } catch { /* not supported */ } };

// A short mechanical "tick", synthesised so no audio file is needed. Browsers only allow it after a touch.
let ac: AudioContext | null = null;
const audio = () => {
  try {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ac = ac ?? new C();
    if (ac.state === "suspended") void ac.resume();
    return ac;
  } catch { return null; }
};
const click = (strong = false) => {
  const a = audio(); if (!a) return;
  const t = a.currentTime;
  const mk = (type: OscillatorType, f0: number, f1: number, dur: number, vol: number) => {
    const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.01);
  };
  mk("square", strong ? 1500 : 2100, 700, 0.022, strong ? 0.07 : 0.045); // the click
  mk("sine", strong ? 190 : 260, 90, strong ? 0.07 : 0.045, strong ? 0.2 : 0.12);  // the thump behind it
};
const tick = () => { buzz(6); click(false); };

/** Mobile navigation: Overview in the centre, every other page on a semicircle around it. */
export function ArcDock() {
  const loc = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(() => { try { return localStorage.getItem("ld-dock") !== "0"; } catch { return true; } });
  useEffect(() => { try { localStorage.setItem("ld-dock", open ? "1" : "0"); } catch { /* storage may be blocked */ } }, [open]);

  // Swipe up to open the menu, swipe down to fold it away.
  const start = useRef<{ x: number; y: number } | null>(null);
  const last = useRef({ x: 0, y: 0 });
  const onTouchStart = (e: TouchEvent) => { const t = e.touches[0]; start.current = { x: t.clientX, y: t.clientY }; last.current = start.current; };
  const onTouchMove = (e: TouchEvent) => { const t = e.touches[0]; if (t) last.current = { x: t.clientX, y: t.clientY }; };
  const onTouchEnd = () => {
    const s0 = start.current; start.current = null;
    if (!s0) return;
    const dy = last.current.y - s0.y, dx = last.current.x - s0.x;
    if (Math.abs(dy) < 30 || Math.abs(dx) > Math.abs(dy)) return;
    if (dy < 0 && !open) { buzz(); setOpen(true); } else if (dy > 0 && open) { buzz(); setOpen(false); }
  };
  const home = NAV[0];
  const others = NAV.slice(1);
  const activeIdx = others.findIndex((n) => loc.pathname.startsWith(n.to));
  const onHome = activeIdx === -1;
  const pos = (i: number) => {
    const theta = Math.PI - (Math.PI / (others.length * 2)) * (2 * i + 1); // left → right across the top half
    return { x: Math.cos(theta) * ORBIT, y: Math.sin(theta) * ORBIT };
  };

  // Press and hold the centre orb, slide over the pages (each one ticks), lift to open the one under the thumb.
  // hover: -1 = the orb itself (Overview), null = nothing, otherwise the index in `others`.
  const orbRef = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const hoverRef = useRef<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const setHov = (h: number | null) => { if (h !== hoverRef.current) { hoverRef.current = h; setHover(h); if (h !== null) tick(); } };
  const pick = (cx: number, cy: number): number | null => {
    const r = orbRef.current?.getBoundingClientRect(); if (!r) return null;
    const px = cx - (r.left + r.width / 2), py = (r.top + r.height / 2) - cy; // up is positive
    if (Math.hypot(px, py) < 40) return -1;
    let best: number | null = null, bd = 58; // the finger must land within 58px of a page button
    others.forEach((_, i) => { const p = pos(i); const d = Math.hypot(px - p.x, py - p.y); if (d < bd) { bd = d; best = i; } });
    return best;
  };
  const stop = (e: TouchEvent) => e.stopPropagation(); // keep the swipe-to-fold handler out of it
  const orbDown = (e: React.PointerEvent) => {
    audio(); // unlock sound inside the touch
    drag.current = { x: e.clientX, y: e.clientY, moved: false };
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ignore */ }
  };
  const orbMove = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    if (!d.moved) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 12) return;
      d.moved = true; if (!open) { setOpen(true); buzz(10); }
    }
    setHov(pick(e.clientX, e.clientY));
  };
  const orbUp = (e: React.PointerEvent) => {
    const d = drag.current; drag.current = null;
    try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    if (!d) return;
    if (d.moved) {
      const h = pick(e.clientX, e.clientY); hoverRef.current = null; setHover(null);
      if (h !== null) { buzz([14, 20, 10]); click(true); navigate(h === -1 ? "/" : others[h].to); }
      return;
    }
    // a plain tap: open the menu; when it is already open go to Overview, or fold it if we are already there
    buzz(10); click(true);
    if (!open) setOpen(true);
    else if (!onHome) navigate("/");
    else setOpen(false);
  };
  const orbCancel = () => { drag.current = null; hoverRef.current = null; setHover(null); };

  const hovIdx = hover !== null && hover >= 0 ? hover : null;
  const ind = hover === -1 ? { x: 0, y: 0 } : hovIdx !== null ? pos(hovIdx) : onHome ? { x: 0, y: 0 } : pos(activeIdx);
  const ringHome = hover === -1 || (hover === null && onHome);
  const slot = { bottom: `calc(${PIVOT_Y}px + env(safe-area-inset-bottom))` };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 md:hidden" style={{ height: R + PIVOT_Y + 28 }}>
      <div className="relative mx-auto h-full w-full max-w-[420px]" onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
        {/* swipe area: the folded bottom strip, or the whole disc when open */}
        {/* it matches the visible disc, so the page still scrolls normally beside it; touching the dock never scrolls the page behind */}
        <div className="pointer-events-auto absolute bottom-0 left-1/2 -translate-x-1/2 touch-none overscroll-none rounded-t-[999px]"
          style={{ width: open ? R * 2 : 190, height: open ? R + PIVOT_Y : PIVOT_Y + 36 }} aria-hidden />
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
          className="absolute h-[60px] w-[60px] -translate-x-1/2 translate-y-1/2 rounded-full border-2 transition-[left,bottom,width,height,opacity] duration-300 ease-[cubic-bezier(.34,1.56,.64,1)]"
          style={{
            left: `calc(50% + ${ind.x}px)`, bottom: `calc(${PIVOT_Y + ind.y}px + env(safe-area-inset-bottom))`,
            ...(ringHome ? { width: 92, height: 92 } : {}), opacity: open || onHome ? 1 : 0,
            borderColor: "hsl(var(--brand) / .75)", boxShadow: "0 0 22px hsl(var(--brand) / .45)",
          }}
        />

        {/* pages on the arc */}
        {others.map((n, i) => {
          const { x, y } = pos(i);
          const active = i === activeIdx;
          return (
            <NavLink
              key={n.to} to={n.to} aria-label={n.label} onClick={() => { buzz(10); click(true); }} tabIndex={open ? 0 : -1}
              className={cn("group absolute h-12 w-12 -translate-x-1/2 translate-y-1/2 touch-none", open ? "pointer-events-auto" : "pointer-events-none")}
              style={{
                left: `calc(50% + ${open ? x : 0}px)`, ...slot,
                bottom: `calc(${PIVOT_Y + (open ? y : 0)}px + env(safe-area-inset-bottom))`,
                opacity: open ? 1 : 0, transform: `translate(-50%, 50%) scale(${open ? (hovIdx === i ? 1.22 : 1) : 0.2})`,
                transition: "all .5s cubic-bezier(.34,1.45,.64,1)", transitionDelay: `${open ? i * 35 : 0}ms`,
              }}
            >
              <span
                className={cn("grid h-12 w-12 place-items-center rounded-full border shadow-soft transition-transform duration-200 group-active:scale-90", active ? "border-transparent text-white" : "border-border/60 bg-card/85 backdrop-blur")}
                style={active ? { background: `linear-gradient(135deg, hsl(${n.hue} 85% 58%), hsl(${n.hue + 40} 80% 50%))` } : { color: `hsl(${n.hue} 70% 48%)` }}
              >
                <n.icon className="h-[22px] w-[22px]" />
              </span>
              <span className={cn("pointer-events-none absolute left-1/2 top-full mt-[7px] -translate-x-1/2 whitespace-nowrap text-[9.5px] font-medium leading-none", active || hovIdx === i ? "text-foreground" : "text-muted-foreground")}>{n.label}</span>
            </NavLink>
          );
        })}

        {/* centre orb: tap to open / fold, or press and slide over the pages to pick one */}
        <button
          ref={orbRef} type="button" aria-label={open ? "Menu: tap for Overview, slide to pick a page" : "Open menu"} aria-expanded={open}
          onPointerDown={orbDown} onPointerMove={orbMove} onPointerUp={orbUp} onPointerCancel={orbCancel}
          onTouchStart={stop} onTouchMove={stop} onTouchEnd={stop} onContextMenu={(e) => e.preventDefault()}
          className="pointer-events-auto absolute left-1/2 grid h-[72px] w-[72px] -translate-x-1/2 translate-y-1/2 touch-none select-none place-items-center rounded-full text-white shadow-lift transition-transform duration-200 active:scale-90"
          style={{ ...slot, background: "linear-gradient(145deg, hsl(var(--brand)), hsl(265 80% 60%) 60%, hsl(330 80% 62%))" }}
        >
          <span className="absolute inset-0 animate-pulse rounded-full opacity-40 blur-md" style={{ background: "inherit" }} aria-hidden />
          <home.icon className="relative h-8 w-8" />
        </button>
      </div>
    </div>
  );
}
