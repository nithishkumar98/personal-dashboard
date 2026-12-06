import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** "artifact" = runs as a hosted Claude page with its built-in private storage; otherwise Supabase. */
/** "supabase"          = normal app: supabase-js + email login
 *  "artifact"          = hosted Claude page with its own private storage
 *  "artifact-supabase" = hosted Claude page that reaches Supabase through the Supabase connector */
export const BACKEND: "supabase" | "artifact" | "artifact-supabase" =
  import.meta.env.VITE_BACKEND === "artifact" ? "artifact"
  : import.meta.env.VITE_BACKEND === "artifact-supabase" ? "artifact-supabase" : "supabase";
export const HOSTED = BACKEND !== "supabase";
export const isConfigured = Boolean(url && key);

let client: SupabaseClient | null = null;
export function getSupabase(): SupabaseClient {
  if (!client) client = createClient(url || "http://localhost", key || "public-anon-key");
  return client;
}
