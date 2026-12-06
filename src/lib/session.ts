import { useSyncExternalStore } from "react";
import type { Session } from "@supabase/supabase-js";

/** Tiny store for the signed-in Supabase user, readable anywhere without prop drilling. */
let current: Session | null = null;
const subs = new Set<() => void>();

export function setSession(s: Session | null) { current = s; subs.forEach((f) => f()); }
export function useSession() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => current);
}
export function displayName(s: Session | null) {
  const meta = (s?.user.user_metadata ?? {}) as { full_name?: string };
  return meta.full_name?.trim() || s?.user.email?.split("@")[0] || "";
}
export function initials(name: string) {
  return name.split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("") || "?";
}
