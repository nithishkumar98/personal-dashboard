import { useEffect, useState } from "react";
import { KeyRound, LogOut, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/common";
import { getSupabase } from "@/lib/supabase";
import { displayName, initials, useSession } from "@/lib/session";

function Avatar({ name, className = "h-9 w-9 text-xs" }: { name: string; className?: string }) {
  return (
    <span className={`grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#3b82f6] via-[#6366f1] to-[#a855f7] font-semibold text-white ring-2 ring-card ${className}`}>
      {initials(name)}
    </span>
  );
}

export function ProfileMenu() {
  const session = useSession();
  const name = displayName(session);
  const [dialog, setDialog] = useState<"profile" | "password" | null>(null);
  const [fullName, setFullName] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (dialog) { setFullName(name); setPw(""); setPw2(""); } }, [dialog, name]);

  const saveProfile = async () => {
    setBusy(true);
    const { error } = await getSupabase().auth.updateUser({ data: { full_name: fullName.trim() } });
    setBusy(false);
    if (error) toast.error(error.message); else { toast.success("Profile updated"); setDialog(null); }
  };
  const savePassword = async () => {
    if (pw.length < 8) return toast.error("Use at least 8 characters.");
    if (pw !== pw2) return toast.error("Passwords don't match.");
    setBusy(true);
    const { error } = await getSupabase().auth.updateUser({ password: pw });
    setBusy(false);
    if (error) toast.error(error.message); else { toast.success("Password changed"); setDialog(null); }
  };

  if (!session) return null;
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring/60" aria-label="Account menu"><Avatar name={name} /></button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <div className="flex items-center gap-3 px-2.5 py-2">
            <Avatar name={name} className="h-10 w-10 text-sm" />
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold">{name}</div>
              <div className="truncate text-xs text-muted-foreground">{session.user.email}</div>
            </div>
          </div>
          <div className="my-1 h-px bg-border" />
          <DropdownMenuLabel>Account</DropdownMenuLabel>
          <DropdownMenuItem onSelect={() => setDialog("profile")}><UserRound />Edit profile</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDialog("password")}><KeyRound />Change password</DropdownMenuItem>
          <div className="my-1 h-px bg-border" />
          <DropdownMenuItem onSelect={() => getSupabase().auth.signOut()} className="text-red-600 focus:text-red-600 dark:text-red-400 [&_svg]:text-current"><LogOut />Sign out</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={dialog === "profile"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Edit profile</DialogTitle><DialogDescription>{session.user.email}</DialogDescription></DialogHeader>
          <Field label="Your name"><Input value={fullName} onChange={(e) => setFullName(e.target.value)} autoFocus /></Field>
          <DialogFooter><Button variant="brand" onClick={saveProfile} disabled={busy}>Save</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={dialog === "password"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Change password</DialogTitle><DialogDescription>At least 8 characters.</DialogDescription></DialogHeader>
          <Field label="New password"><Input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" autoFocus /></Field>
          <Field label="Confirm new password"><Input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" /></Field>
          <DialogFooter><Button variant="brand" onClick={savePassword} disabled={busy}>Update password</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
