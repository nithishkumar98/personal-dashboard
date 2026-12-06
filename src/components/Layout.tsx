import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { ChevronsLeft, ChevronsRight, LayoutDashboard, Moon, Plus, Search, Settings, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ArcDock } from "@/components/ArcDock";
import { CommandPalette } from "@/components/CommandPalette";
import { NAV } from "@/components/nav";
import { InstallButton } from "@/components/InstallApp";
import { NotificationBell } from "@/components/NotificationBell";
import { getOwnerEmail } from "@/components/Auth";
import { ProfileMenu } from "@/components/ProfileMenu";
import { BACKEND } from "@/lib/supabase";
import { cn } from "@/lib/utils";

function usePersisted(key: string, initial: () => boolean) {
  const [v, setV] = useState(() => {
    try { const s = localStorage.getItem(key); return s == null ? initial() : s === "1"; } catch { return initial(); }
  });
  useEffect(() => { try { localStorage.setItem(key, v ? "1" : "0"); } catch { /* storage may be blocked */ } }, [key, v]);
  return [v, setV] as const;
}

export function Layout() {
  const [dark, setDark] = usePersisted("ld-dark", () => {
    try { return matchMedia("(prefers-color-scheme: dark)").matches; } catch { return false; }
  });
  const [collapsed, setCollapsed] = usePersisted("ld-collapsed", () => false);
  const [palette, setPalette] = useState(false);
  const loc = useLocation();
  const navigate = useNavigate();

  useEffect(() => { document.documentElement.classList.toggle("dark", dark); }, [dark]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette((p) => !p); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => { document.querySelector("main")?.scrollTo({ top: 0 }); window.scrollTo({ top: 0 }); }, [loc.pathname]);

  const current = (loc.pathname.startsWith("/settings") ? { label: "Settings" } : null) ?? NAV.find((n) => (n.to === "/" ? loc.pathname === "/" : loc.pathname.startsWith(n.to))) ?? NAV[0];
  const quickAdd = (to: string) => navigate(to, { state: { quickAdd: true } });
  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

  const groups = ["Plan", "Track"] as const;
  return (
    <div className="flex min-h-screen">
      <div className="aurora" aria-hidden><span className="a1" /><span className="a2" /><span className="a3" /><span className="a4" /><span className="a5" /></div>
      {/* Sidebar */}
      <aside className={cn(
        "glass sticky top-0 hidden h-screen shrink-0 flex-col border-r border-border/70 transition-[width] duration-300 md:flex",
        collapsed ? "w-[76px]" : "w-64"
      )}>
        <div className={cn("flex h-16 items-center gap-2.5 px-5", collapsed && "justify-center px-0")}>
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[hsl(var(--brand))] to-[var(--series-3)] text-white shadow-soft">
            <LayoutDashboard className="h-[18px] w-[18px]" />
          </div>
          {!collapsed && (
            <div className="leading-tight">
              <div className="text-[15px] font-semibold tracking-tight">Life Dashboard</div>
              <div className="text-[11px] text-muted-foreground">Goals · money · health</div>
            </div>
          )}
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 pt-3">
          {groups.map((g) => (
            <div key={g}>
              {!collapsed && <div className="mb-1.5 px-3 text-[11px] font-medium uppercase tracking-wider text-muted-foreground/70">{g}</div>}
              <div className="grid gap-0.5">
                {NAV.filter((n) => n.group === g).map(({ to, label, icon: Icon }) => (
                  <NavLink
                    key={to} to={to} end={to === "/"} title={collapsed ? label : undefined}
                    className={({ isActive }) => cn(
                      "group relative flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-all",
                      collapsed && "justify-center px-0",
                      isActive ? "bg-card text-foreground shadow-soft ring-1 ring-border/70" : "text-muted-foreground hover:bg-accent/70 hover:text-foreground"
                    )}
                  >
                    {({ isActive }) => (
                      <>
                        <Icon className={cn("h-[18px] w-[18px] shrink-0 transition-colors", isActive && "text-brand")} />
                        {!collapsed && label}
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="space-y-1 p-3">
          <NotificationBell variant="row" collapsed={collapsed} />
          <NavLink to="/settings" title={collapsed ? "Settings" : undefined}
            className={({ isActive }) => cn("flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-all", collapsed && "justify-center px-0",
              isActive ? "bg-card text-foreground shadow-soft ring-1 ring-border/70" : "text-muted-foreground hover:bg-accent/70 hover:text-foreground")}>
            <Settings className="h-[18px] w-[18px] shrink-0" />{!collapsed && "Settings"}
          </NavLink>
          {BACKEND === "artifact-supabase" && !collapsed && (
            <div className="mb-2 rounded-xl border bg-card/70 px-3 py-2.5 text-xs">
              <div className="flex items-center gap-1.5 font-medium">
                <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" /></span>
                Synced to Supabase
              </div>
              <div className="mt-0.5 truncate text-muted-foreground">{getOwnerEmail()}</div>
            </div>
          )}
          <Button variant="ghost" className={cn("w-full justify-start gap-3 rounded-xl text-muted-foreground", collapsed && "justify-center")} onClick={() => setCollapsed(!collapsed)}>
            {collapsed ? <ChevronsRight /> : <><ChevronsLeft />Collapse</>}
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="glass sticky top-0 z-30 border-b border-border/70 pt-[env(safe-area-inset-top)] [@media(display-mode:standalone)]:pt-[calc(env(safe-area-inset-top)+12px)]">
          <div className="mx-auto flex h-16 w-full max-w-[1400px] items-center gap-3 px-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] md:px-8">
            <div className="min-w-0">
              <div className="text-xs text-muted-foreground">{format(new Date(), "EEEE, d MMMM")}</div>
              <div className="truncate text-sm font-semibold">{current.label}</div>
            </div>
            <button
              onClick={() => setPalette(true)}
              className="ml-auto flex h-9 w-9 shrink-0 items-center justify-center gap-2 rounded-xl border bg-card/70 text-sm text-muted-foreground shadow-sm transition-colors hover:bg-card sm:w-72 sm:justify-start sm:px-3" aria-label="Search"
            >
              <Search className="h-4 w-4" />
              <span className="hidden truncate sm:inline">Search or jump to…</span>
              <kbd className="ml-auto hidden rounded-md border bg-muted px-1.5 py-0.5 text-[10px] sm:inline">{isMac ? "⌘" : "Ctrl"} K</kbd>
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="brand" className="hidden rounded-xl md:inline-flex"><Plus /><span>Quick add</span></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Create new</DropdownMenuLabel>
                {NAV.filter((n) => n.addLabel).map((n) => (
                  <DropdownMenuItem key={n.to} onSelect={() => quickAdd(n.to)}><n.icon />{n.addLabel}</DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <InstallButton compact className="shrink-0 rounded-xl" />
            <NotificationBell />
            <Button size="icon" variant="outline" className="shrink-0 rounded-xl md:hidden" onClick={() => navigate("/settings")} aria-label="Settings"><Settings /></Button>
            <Button size="icon" variant="outline" className="shrink-0 rounded-xl" onClick={() => setDark(!dark)} aria-label="Toggle theme">
              {dark ? <Sun /> : <Moon />}
            </Button>
            {BACKEND === "supabase" && <ProfileMenu />}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 pb-[300px] pt-5 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] md:px-8 md:py-8">
          <div key={loc.pathname} className="animate-in fade-in-0 slide-in-from-bottom-2 duration-500">
            <Outlet />
          </div>
        </main>
      </div>
      <ArcDock />
      <CommandPalette open={palette} onOpenChange={setPalette} dark={dark} setDark={setDark} />
    </div>
  );
}
