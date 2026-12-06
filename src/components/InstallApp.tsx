import { useEffect, useState } from "react";
import { Download, Share, SquarePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> }

/** Only the real website can be installed, not the page hosted inside claude.ai. */
const installable = import.meta.env.MODE === "production" || !!import.meta.env.VITE_FORCE_INSTALL_UI;
const standalone = () => typeof window !== "undefined" && (window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true);
const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

let deferred: InstallEvent | null = null;
if (typeof window !== "undefined" && installable) {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e as InstallEvent; window.dispatchEvent(new Event("ld-installable")); });
  window.addEventListener("appinstalled", () => { deferred = null; window.dispatchEvent(new Event("ld-installable")); });
}

export function useInstall() {
  const [, force] = useState(0);
  const [help, setHelp] = useState(false);
  useEffect(() => { const f = () => force((n) => n + 1); window.addEventListener("ld-installable", f); return () => window.removeEventListener("ld-installable", f); }, []);
  const installed = !installable || standalone();
  const install = async () => {
    if (deferred) { const d = deferred; deferred = null; await d.prompt(); await d.userChoice.catch(() => null); force((n) => n + 1); }
    else setHelp(true);
  };
  return { show: !installed, native: !!deferred, install, help, setHelp };
}

/** Button that installs the app; falls back to step-by-step help when the browser has no one-tap prompt. */
export function InstallButton({ compact = false, className }: { compact?: boolean; className?: string }) {
  const { show, install, help, setHelp } = useInstall();
  if (!show) return null;
  return (
    <>
      <Button variant="outline" size={compact ? "icon" : "default"} className={className} onClick={install} aria-label="Install app"><Download />{!compact && "Install app"}</Button>
      <Dialog open={help} onOpenChange={setHelp}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Install Life Dashboard</DialogTitle>
            <DialogDescription>Your browser doesn't offer a one-tap install here, but you can add it yourself:</DialogDescription>
          </DialogHeader>
          {isIos() ? (
            <ol className="space-y-3 text-sm">
              <li className="flex gap-2"><Share className="mt-0.5 h-4 w-4 shrink-0" /> In <b>Safari</b>, tap the Share button.</li>
              <li className="flex gap-2"><SquarePlus className="mt-0.5 h-4 w-4 shrink-0" /> Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li>
            </ol>
          ) : (
            <ol className="list-decimal space-y-2 pl-5 text-sm">
              <li>Open this page in <b>Chrome</b> (not inside another app's browser).</li>
              <li>Tap the <b>⋮</b> menu at the top right.</li>
              <li>Choose <b>Install app</b> or <b>Add to Home screen</b>.</li>
            </ol>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
