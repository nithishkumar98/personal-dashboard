/* Storage adapter for running as a hosted Claude artifact.
   Each table lives in the viewer's private subtree: data/users/<uid>/<table>/rows/<id> */

type Snap = { id: string; data(): Record<string, unknown> | undefined };
interface Coll {
  get(): Promise<{ docs: Snap[] }>;
  doc(id: string): { set(d: Record<string, unknown>): Promise<void>; update(d: Record<string, unknown>): Promise<void>; delete(): Promise<void> };
}
interface DB { doc(path: string): { collection(p: string): Coll } }
declare global {
  interface Window { claude?: { use(name: string): Promise<unknown> } }
}

let ready: Promise<{ db: DB; uid: string } | null> | null = null;

function waitForClaude(ms = 10000): Promise<Window["claude"] | undefined> {
  return new Promise((res) => {
    const t0 = Date.now();
    const tick = () => {
      if (window.claude?.use) return res(window.claude);
      if (Date.now() - t0 > ms) return res(undefined);
      setTimeout(tick, 50);
    };
    tick();
  });
}

export function connect() {
  if (!ready) {
    ready = (async () => {
      const c = await waitForClaude();
      if (!c) return null;
      const [db, user] = (await Promise.all([c.use("db"), c.use("user")])) as [DB | null, { id(): Promise<string | null> } | null];
      if (!db || !user) return null;
      const uid = await user.id();
      return uid ? { db, uid } : null;
    })();
  }
  return ready;
}

async function coll(table: string): Promise<Coll> {
  const c = await connect();
  if (!c) throw new Error("Storage isn't available here — open the page on claude.ai while signed in.");
  return c.db.doc(`data/users/${c.uid}/${table}`).collection("rows");
}

const clean = (o: Record<string, unknown>) => {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined && k !== "id") out[k] = v;
  return out;
};
const errMsg = (e: unknown) => (e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : String(e));

export const artifactDb = {
  async list(table: string) {
    try {
      const snap = await (await coll(table)).get();
      return { data: snap.docs.map((d) => ({ ...(d.data() ?? {}), id: d.id })), error: null as string | null };
    } catch (e) { return { data: [] as Record<string, unknown>[], error: errMsg(e) }; }
  },
  async insert(table: string, row: Record<string, unknown>) {
    const id = (row.id as string) || crypto.randomUUID();
    const full = { created_at: new Date().toISOString(), ...clean(row) };
    try { await (await coll(table)).doc(id).set(full); return { data: { ...full, id }, error: null as string | null }; }
    catch (e) { return { data: null, error: errMsg(e) }; }
  },
  async update(table: string, id: string, patch: Record<string, unknown>) {
    try { await (await coll(table)).doc(id).update(clean(patch)); return { error: null as string | null }; }
    catch (e) { return { error: errMsg(e) }; }
  },
  async remove(table: string, id: string) {
    try { await (await coll(table)).doc(id).delete(); return { error: null as string | null }; }
    catch (e) { return { error: errMsg(e) }; }
  },
};
