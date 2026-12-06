/* Backend for the hosted page: talks to Supabase through the viewer's Supabase connector
   (execute_sql). Each query runs as the dashboard owner's auth user, so Row Level Security
   applies exactly as it does for the normal Supabase client. */

const PROJECT = import.meta.env.VITE_SUPABASE_PROJECT_ID as string;
const SERVER = "Supabase";

interface Mcp { callTool(s: string, t: string, i: unknown): Promise<{ payload?: unknown; content?: { type: string; text?: string }[] }> }
interface McpErr { code?: string; message?: string }

let mcpP: Promise<Mcp | null> | null = null;
function mcp(): Promise<Mcp | null> {
  if (!mcpP) {
    mcpP = new Promise((res) => {
      const t0 = Date.now();
      const tick = () => {
        if (window.claude?.use) return void window.claude.use("mcp").then((m) => res(m as Mcp | null), () => res(null));
        if (Date.now() - t0 > 10000) return res(null);
        setTimeout(tick, 50);
      };
      tick();
    });
  }
  return mcpP;
}

const TABLES = new Set(["goals", "expenses", "tasks", "loans", "loan_transactions", "meals", "health_logs", "payment_methods", "meal_plan_items", "plan_checks", "weekly_reviews", "plan_settings", "expense_categories", "autopays", "autopay_runs", "account_topups", "account_transfers"]);
const UUID = /^[0-9a-f-]{36}$/i;
const COL = /^[a-z_][a-z0-9_]*$/;
const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;

export function explain(e: unknown): string {
  const err = e as McpErr;
  switch (err?.code) {
    case "server_not_connected": return "Add the Supabase connector in claude.ai Settings → Connectors.";
    case "needs_reauth": return "Reconnect Supabase in claude.ai Settings → Connectors.";
    case "not_in_manifest": return "This page isn't allowed to use Supabase. Allow it when asked, then reload.";
    case "approval_required": return "Supabase needs your approval for this. Allow it when claude.ai asks, then try again.";
    case "selection_required": return "Choose which Supabase connection to use when claude.ai asks.";
    case "server_unavailable": return "Supabase didn't answer in time. Try again in a moment.";
    case "tool_error": {
      const m = String(err.message ?? "");
      const pg = m.match(/ERROR:\s*[0-9A-Z]*:?\s*([^\n\\"]+)/);
      return pg ? `Database: ${pg[1]}` : "The database refused that change.";
    }
    default: return err?.message || String(e);
  }
}

function parse(result: { payload?: unknown; content?: { type: string; text?: string }[] }): unknown[] {
  let text: string;
  const p = result.payload as { result?: string } | string | undefined;
  if (typeof p === "string") text = p;
  else if (p && typeof p === "object" && typeof p.result === "string") text = p.result;
  else text = result.content?.find((c) => c.type === "text")?.text ?? "[]";
  // The tool wraps rows as <untrusted-data-ID> … </untrusted-data-ID>, and also names that tag in its
  // intro sentence, so take the opening tag nearest *before* the closing tag.
  const close = text.match(/<\/untrusted-data-([0-9a-f-]+)>/i);
  if (close && close.index !== undefined) {
    const open = `<untrusted-data-${close[1]}>`;
    const start = text.lastIndexOf(open, close.index);
    if (start >= 0) return JSON.parse(text.slice(start + open.length, close.index).trim()) as unknown[];
  }
  const arr = text.match(/\[[\s\S]*\]/);
  return JSON.parse(arr ? arr[0] : text) as unknown[];
}

async function raw(sql: string): Promise<unknown[]> {
  const m = await mcp();
  if (!m) throw { message: "Supabase isn't reachable from this view. Open the page on claude.ai with the Supabase connector added." };
  return parse(await m.callTool(SERVER, "execute_sql", { project_id: PROJECT, query: sql }));
}

let ownerId: string | null = null;

/** The dashboard owner = the first user in this project's Supabase Auth. */
export async function findOwner(): Promise<{ id: string; email: string } | null> {
  const rows = (await raw("select id, email from auth.users order by created_at limit 1")) as { id: string; email: string }[];
  ownerId = rows[0]?.id ?? null;
  return rows[0] ?? null;
}

/** Run a statement as the owner (RLS enforced) and return its rows as JSON. */
async function asOwner(stmt: string): Promise<Record<string, unknown>[]> {
  if (!ownerId || !UUID.test(ownerId)) throw { message: "No dashboard user yet." };
  const claims = JSON.stringify({ sub: ownerId, role: "authenticated" });
  const sql = `select set_config('request.jwt.claims', ${lit(claims)}, true); set local role authenticated; ` +
    `with x as (${stmt}) select coalesce(json_agg(x), '[]'::json) as rows from x;`;
  const out = (await raw(sql)) as { rows: Record<string, unknown>[] }[];
  return out[0]?.rows ?? [];
}

const check = (table: string, cols: string[] = [], id?: string) => {
  if (!TABLES.has(table)) throw { message: `Unknown table ${table}` };
  for (const c of cols) if (!COL.test(c)) throw { message: `Bad column ${c}` };
  if (id !== undefined && !UUID.test(id)) throw { message: "Bad id" };
};
const body = (o: Record<string, unknown>) => {
  const r: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined && k !== "id" && k !== "user_id" && k !== "created_at") r[k] = v;
  return r;
};

export const mcpDb = {
  async list(table: string) {
    try { check(table); return { data: await asOwner(`select * from public.${table}`), error: null as string | null }; }
    catch (e) { return { data: [] as Record<string, unknown>[], error: explain(e) }; }
  },
  async insert(table: string, row: Record<string, unknown>) {
    try {
      const b = body(row); const cols = Object.keys(b); check(table, cols);
      const stmt = `insert into public.${table} (${cols.join(", ")}) select ${cols.join(", ")} ` +
        `from jsonb_populate_record(null::public.${table}, ${lit(JSON.stringify(b))}::jsonb) returning *`;
      const rows = await asOwner(stmt);
      return { data: rows[0] ?? null, error: rows[0] ? null : "Nothing was saved." };
    } catch (e) { return { data: null, error: explain(e) }; }
  },
  async update(table: string, id: string, patch: Record<string, unknown>) {
    try {
      const b = body(patch); const cols = Object.keys(b); check(table, cols, id);
      if (!cols.length) return { error: null as string | null };
      const stmt = `update public.${table} t set ${cols.map((c) => `${c} = r.${c}`).join(", ")} ` +
        `from jsonb_populate_record(null::public.${table}, ${lit(JSON.stringify(b))}::jsonb) r where t.id = ${lit(id)} returning t.*`;
      const rows = await asOwner(stmt);
      return { error: rows.length ? null : "That row no longer exists." };
    } catch (e) { return { error: explain(e) }; }
  },
  async remove(table: string, id: string) {
    try { check(table, [], id); await asOwner(`delete from public.${table} where id = ${lit(id)} returning id`); return { error: null as string | null }; }
    catch (e) { return { error: explain(e) }; }
  },
};
