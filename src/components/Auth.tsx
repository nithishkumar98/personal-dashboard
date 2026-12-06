import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  ArrowLeft, CheckCircle2, Eye, EyeOff, HeartPulse, KanbanSquare, Landmark, LayoutDashboard, Loader2, Lock, Mail, Target, User, Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BACKEND, getSupabase, isConfigured } from "@/lib/supabase";
import { explain, findOwner } from "@/lib/mcpSupabase";
import { setSession } from "@/lib/session";
import { cn } from "@/lib/utils";

const Aurora = () => (
  <div className="aurora" aria-hidden><span className="a1" /><span className="a2" /><span className="a3" /><span className="a4" /><span className="a5" /></div>
);
const Logo = ({ size = "h-10 w-10" }: { size?: string }) => (
  <div className={cn("grid shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#3b82f6] via-[#6366f1] to-[#14b8a6] text-white shadow-soft", size)}>
    <LayoutDashboard className="h-5 w-5" />
  </div>
);

function SetupNeeded() {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <Aurora />
      <Card className="max-w-lg">
        <CardHeader>
          <CardTitle>Connect Supabase</CardTitle>
          <CardDescription>Create a <code>.env</code> file in the project root, then restart <code>npm run dev</code>.</CardDescription>
        </CardHeader>
        <CardContent>
          <pre className="rounded-lg bg-muted p-3 text-xs">{`VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-or-publishable-key`}</pre>
          <p className="mt-3 text-sm text-muted-foreground">Then run <code>supabase/migrations/001_init.sql</code> in the Supabase SQL editor.</p>
        </CardContent>
      </Card>
    </div>
  );
}

/* ───────────── Password helpers ───────────── */
function strength(pw: string) {
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  return Math.min(4, s);
}
const STRENGTH = [
  { label: "Too short", cls: "bg-red-500" }, { label: "Weak", cls: "bg-orange-500" }, { label: "Okay", cls: "bg-amber-500" },
  { label: "Good", cls: "bg-emerald-500" }, { label: "Strong", cls: "bg-emerald-600" },
];

function IconInput({ icon, ...props }: React.ComponentProps<typeof Input> & { icon: ReactNode }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground [&_svg]:size-4">{icon}</span>
      <Input {...props} className={cn("h-11 rounded-xl pl-10 text-[15px]", props.className)} />
    </div>
  );
}

function PasswordInput({ value, onChange, autoComplete, placeholder = "Password", autoFocus }: {
  value: string; onChange: (v: string) => void; autoComplete: string; placeholder?: string; autoFocus?: boolean;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <IconInput icon={<Lock />} type={show ? "text" : "password"} required minLength={6} value={value} autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} placeholder={placeholder} className="pr-11" />
      <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"}
        className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground">
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

const FEATURES = [
  { icon: Target, title: "Goal-driven", text: "Yearly, monthly and weekly goals that update themselves from your logs." },
  { icon: Wallet, title: "Money", text: "Daily expenses, budgets and a debt payoff planner with your debt-free date." },
  { icon: KanbanSquare, title: "Tasks", text: "A drag-and-drop Kanban board linked to your goals." },
  { icon: HeartPulse, title: "Health & diet", text: "Meals, water, weight, sleep, steps and workouts in one place." },
];

type Mode = "signin" | "signup" | "forgot" | "check-email" | "reset";

function AuthScreen({ initialMode = "signin", onResetDone }: { initialMode?: Mode; onResetDone?: () => void }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sentTo, setSentTo] = useState("");
  const sb = getSupabase();
  const s = strength(password);

  useEffect(() => { setErr(""); }, [mode]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    if ((mode === "signup" || mode === "reset") && password !== confirm) { setErr("Passwords don't match."); return; }
    if ((mode === "signup" || mode === "reset") && password.length < 8) { setErr("Use at least 8 characters."); return; }
    setBusy(true);
    try {
      if (mode === "signin") {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) setErr(error.message === "Invalid login credentials" ? "Email or password is incorrect." : error.message);
      } else if (mode === "signup") {
        const { data, error } = await sb.auth.signUp({
          email, password, options: { data: { full_name: name.trim() }, emailRedirectTo: window.location.origin },
        });
        if (error) setErr(error.message);
        else if (!data.session) { setSentTo(email); setMode("check-email"); }
        else toast.success(`Welcome, ${name.trim() || "there"}!`);
      } else if (mode === "forgot") {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
        if (error) setErr(error.message); else { setSentTo(email); setMode("check-email"); }
      } else if (mode === "reset") {
        const { error } = await sb.auth.updateUser({ password });
        if (error) setErr(error.message); else { toast.success("Password updated."); onResetDone?.(); }
      }
    } finally { setBusy(false); }
  };

  const title = { signin: "Welcome back", signup: "Create your account", forgot: "Reset your password", "check-email": "Check your email", reset: "Choose a new password" }[mode];
  const sub = {
    signin: "Sign in to pick up where you left off.",
    signup: "Your data stays private to your account.",
    forgot: "We'll email you a link to set a new password.",
    "check-email": `We sent a link to ${sentTo}. Open it on this device to continue.`,
    reset: "You're signed in through the reset link. Set a new password to finish.",
  }[mode];

  return (
    <div className="relative flex min-h-screen">
      <Aurora />
      {/* Brand panel */}
      <div className="relative hidden w-[46%] flex-col justify-between overflow-hidden p-12 lg:flex">
        <div className="flex items-center gap-3">
          <Logo />
          <div><div className="text-lg font-semibold tracking-tight">Life Dashboard</div><div className="text-xs text-muted-foreground">Goals · money · health</div></div>
        </div>
        <div className="max-w-md">
          <h1 className="bg-gradient-to-r from-foreground via-foreground to-[#6366f1] bg-clip-text text-[44px] font-semibold leading-[1.05] tracking-[-0.03em] text-transparent dark:to-[#a5b4fc]">
            Run your life like a well-kept dashboard.
          </h1>
          <p className="mt-4 text-[15px] text-muted-foreground">Track spending, pay off debt faster, ship your tasks and stay healthy, all measured against the goals you set.</p>
          <div className="mt-8 grid gap-3">
            {FEATURES.map(({ icon: Icon, title: t, text }) => (
              <div key={t} className="flex gap-3 rounded-2xl border border-white/40 bg-card/60 p-3.5 backdrop-blur-xl dark:border-white/[0.07]">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#3b82f6]/15 to-[#a855f7]/15 text-[#6366f1] dark:text-[#a5b4fc]"><Icon className="h-[18px] w-[18px]" /></div>
                <div><div className="text-sm font-semibold">{t}</div><div className="text-[13px] text-muted-foreground">{text}</div></div>
              </div>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground"><Landmark className="h-3.5 w-3.5" />Secured by Supabase Auth · Row Level Security on every table</div>
      </div>

      {/* Form */}
      <div className="flex flex-1 items-center justify-center p-5 sm:p-10">
        <Card className="gradient-border w-full max-w-[420px] shadow-lift">
          <CardContent className="p-7 sm:p-8">
            <div className="mb-6 flex items-center gap-3 lg:hidden"><Logo size="h-9 w-9" /><span className="font-semibold">Life Dashboard</span></div>

            {(mode === "signin" || mode === "signup") && (
              <div className="mb-6 grid grid-cols-2 rounded-xl bg-muted/80 p-1 text-sm font-medium">
                {(["signin", "signup"] as const).map((m) => (
                  <button key={m} type="button" onClick={() => setMode(m)}
                    className={cn("rounded-lg py-1.5 transition-all", mode === m ? "bg-card text-foreground shadow-soft" : "text-muted-foreground hover:text-foreground")}>
                    {m === "signin" ? "Sign in" : "Sign up"}
                  </button>
                ))}
              </div>
            )}
            {(mode === "forgot" || mode === "check-email") && (
              <button type="button" onClick={() => setMode("signin")} className="mb-4 flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
                <ArrowLeft className="h-4 w-4" />Back to sign in
              </button>
            )}

            <h2 className="text-[26px] font-semibold leading-tight tracking-[-0.02em]">{title}</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">{sub}</p>

            {mode === "check-email" ? (
              <div className="mt-6 grid gap-3">
                <div className="flex items-center gap-3 rounded-xl border bg-emerald-500/10 p-3 text-sm text-emerald-800 dark:text-emerald-300">
                  <CheckCircle2 className="h-5 w-5 shrink-0" />Email sent. It can take a minute; check spam too.
                </div>
                <Button variant="outline" className="h-11 rounded-xl" onClick={() => setMode("signin")}>Back to sign in</Button>
              </div>
            ) : (
              <form onSubmit={submit} className="mt-6 grid gap-3.5">
                {mode === "signup" && (
                  <div className="grid gap-1.5"><Label className="text-xs text-muted-foreground">Your name</Label>
                    <IconInput icon={<User />} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="Nithish" autoFocus /></div>
                )}
                {mode !== "reset" && (
                  <div className="grid gap-1.5"><Label className="text-xs text-muted-foreground">Email</Label>
                    <IconInput icon={<Mail />} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" autoFocus={mode !== "signup"} /></div>
                )}
                {mode !== "forgot" && (
                  <div className="grid gap-1.5">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs text-muted-foreground">{mode === "reset" ? "New password" : "Password"}</Label>
                      {mode === "signin" && <button type="button" onClick={() => setMode("forgot")} className="text-xs font-medium text-[#6366f1] hover:underline dark:text-[#a5b4fc]">Forgot password?</button>}
                    </div>
                    <PasswordInput value={password} onChange={setPassword} autoFocus={mode === "reset"}
                      autoComplete={mode === "signin" ? "current-password" : "new-password"} />
                    {(mode === "signup" || mode === "reset") && password && (
                      <div className="flex items-center gap-2">
                        <div className="grid flex-1 grid-cols-4 gap-1">
                          {[0, 1, 2, 3].map((i) => <div key={i} className={cn("h-1 rounded-full transition-colors", i < s ? STRENGTH[s].cls : "bg-muted")} />)}
                        </div>
                        <span className="w-16 text-right text-[11px] text-muted-foreground">{STRENGTH[s].label}</span>
                      </div>
                    )}
                  </div>
                )}
                {(mode === "signup" || mode === "reset") && (
                  <div className="grid gap-1.5"><Label className="text-xs text-muted-foreground">Confirm password</Label>
                    <PasswordInput value={confirm} onChange={setConfirm} autoComplete="new-password" placeholder="Repeat password" /></div>
                )}
                {err && <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">{err}</div>}
                <Button type="submit" variant="brand" disabled={busy} className="mt-1 h-11 rounded-xl text-[15px]">
                  {busy && <Loader2 className="animate-spin" />}
                  {{ signin: "Sign in", signup: "Create account", forgot: "Send reset link", reset: "Update password" }[mode]}
                </Button>
                {mode === "signup" && <p className="text-center text-xs text-muted-foreground">By signing up you get a private workspace. Only you can see your data.</p>}
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

const PROJECT_ID = import.meta.env.VITE_SUPABASE_PROJECT_ID as string;

/** Hosted page on Supabase: find the dashboard's user in Supabase Auth, or explain how to create it. */
function OwnerGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<"loading" | "none" | "error" | "ok">("loading");
  const [msg, setMsg] = useState("");
  const check = async () => {
    setState("loading");
    try {
      const owner = await findOwner();
      if (owner) { setOwnerEmail(owner.email); setState("ok"); } else setState("none");
    } catch (e) { setMsg(explain(e)); setState("error"); }
  };
  useEffect(() => { void check(); }, []);
  if (state === "ok") return <>{children}</>;
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <Aurora />
      <Card className="w-full max-w-lg">
        <CardHeader>
          <Logo />
          <CardTitle className="pt-2">{state === "none" ? "One-time setup: create your dashboard user" : "Life Dashboard"}</CardTitle>
          <CardDescription>
            {state === "loading" && "Connecting to your Supabase project… If claude.ai asks to let this page use Supabase, choose Allow."}
            {state === "error" && msg}
            {state === "none" && "Your data is stored in Supabase under your own user, so the same data shows up if you later run the app yourself and sign in."}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm">
          {state === "loading" && <Loader2 className="animate-spin text-muted-foreground" />}
          {state === "none" && (
            <ol className="list-decimal space-y-1.5 pl-5">
              <li>Open <a className="font-medium underline" href={`https://supabase.com/dashboard/project/${PROJECT_ID}/auth/users`} target="_blank" rel="noreferrer">Authentication → Users</a> in your Life Dashboard project.</li>
              <li>Click <b>Add user → Create new user</b>.</li>
              <li>Enter your email and a password, keep <b>Auto Confirm User</b> ticked, and create it.</li>
              <li>Come back here and press the button below.</li>
            </ol>
          )}
          {state !== "loading" && <Button onClick={check}>{state === "none" ? "I've created it — continue" : "Try again"}</Button>}
        </CardContent>
      </Card>
    </div>
  );
}

let ownerEmail = "";
const setOwnerEmail = (e: string) => { ownerEmail = e; };
// eslint-disable-next-line react-refresh/only-export-components
export const getOwnerEmail = () => ownerEmail;

/** Standalone app: real Supabase Auth with sign up, sign in, password reset. */
function SupabaseGate({ children }: { children: ReactNode }) {
  const [session, setLocal] = useState<Session | null | undefined>(undefined);
  const [recovery, setRecovery] = useState(false);
  useEffect(() => {
    const sb = getSupabase();
    sb.auth.getSession().then(({ data }) => { setLocal(data.session); setSession(data.session); });
    const { data } = sb.auth.onAuthStateChange((event, s) => {
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      setLocal(s); setSession(s);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  const key = useMemo(() => session?.user.id ?? "anon", [session]);
  if (session === undefined) return <div className="flex min-h-screen items-center justify-center"><Aurora /><Loader2 className="animate-spin text-muted-foreground" /></div>;
  if (recovery && session) return <AuthScreen initialMode="reset" onResetDone={() => setRecovery(false)} />;
  if (!session) return <AuthScreen />;
  // Remount the app per user so no data from a previous account lingers
  return <div key={key}>{children}</div>;
}

export function AuthGate({ children }: { children: ReactNode }) {
  if (BACKEND === "artifact") return <>{children}</>;
  if (BACKEND === "artifact-supabase") return <OwnerGate>{children}</OwnerGate>;
  if (!isConfigured) return <SetupNeeded />;
  return <SupabaseGate>{children}</SupabaseGate>;
}
