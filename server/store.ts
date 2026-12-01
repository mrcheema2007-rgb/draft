/**
 * Supabase persistence layer for Al Haseeb Electric Store.
 *
 * Keeps the same loadData()/saveData() contract the routes were written
 * against (a plain object of arrays), but backs it with Supabase Postgres:
 *  - loadData() reads every collection (paginated) and returns a deep copy
 *  - saveData() diffs against what was loaded and upserts/deletes ONLY the
 *    rows that changed
 *  - write requests are serialised (see withWriteLock) and always read fresh
 *    data, so two simultaneous sales can never oversell the same stock.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AsyncLocalStorage } from 'async_hooks';

export const COLLECTIONS = {
  users: 'users',
  products: 'products',
  customers: 'customers',
  suppliers: 'suppliers',
  sales: 'sales',
  purchases: 'purchases',
  orders: 'orders',
  syncLogs: 'sync_logs',
  customerLedger: 'customer_ledger',
  supplierLedger: 'supplier_ledger',
  expenses: 'expenses',
  accounts: 'accounts',
  stockMovements: 'stock_movements',
} as const;
type CollectionKey = keyof typeof COLLECTIONS;

export const DEFAULT_STORE_CONFIG = {
  shopName: 'Al Haseeb Electric Store',
  shopNameUrdu: 'الحسیب الیکٹرک سٹور',
  tagline: 'Wholesale & Retail Electric Store',
  address: '',
  phone: '',
  proprietor: '',
  currency: 'PKR',
  currencySymbol: 'Rs.',
  accessDbFileName: 'StoreDB.accdb',
  autoSyncIntervalSeconds: 30,
  autoSyncEnabled: true,
  supabase: { projectUrl: '', publishableKey: '', status: 'disconnected' },
};

const PAGE = 1000;
const CACHE_TTL_MS = 2000;

let client: SupabaseClient | null = null;
export function db(): SupabaseClient {
  if (client) return client;
  const url = (process.env.SUPABASE_URL || '').trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !key) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (see .env.example).');
  }
  client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

type Baseline = Record<string, Map<string, string>>; // table -> id -> json
interface Snapshot { ts: number; data: any; baseline: Baseline }
let cache: Snapshot | null = null;

const als = new AsyncLocalStorage<{ write: boolean }>();

// ---- write lock: serialise all mutating requests -------------------------
let tail: Promise<void> = Promise.resolve();
export function withWriteLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = tail.then(() => als.run({ write: true }, fn));
  tail = run.then(() => undefined, () => undefined);
  return run;
}

async function fetchAll(table: string): Promise<{ id: string; data: any }[]> {
  const out: { id: string; data: any }[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db().from(table).select('id,data').order('id').range(from, from + PAGE - 1);
    if (error) throw new Error(`Supabase read ${table}: ${error.message}`);
    out.push(...(data as any[]));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

async function readAll(): Promise<Snapshot> {
  const keys = Object.keys(COLLECTIONS) as CollectionKey[];
  const [cfgRes, ...rows] = await Promise.all([
    db().from('store_config').select('data').eq('id', 'main').maybeSingle(),
    ...keys.map((k) => fetchAll(COLLECTIONS[k])),
  ]);
  if (cfgRes.error) throw new Error(`Supabase read store_config: ${cfgRes.error.message}`);
  const data: any = {};
  const baseline: Baseline = {};
  keys.forEach((k, i) => {
    data[k] = rows[i].map((r) => ({ ...r.data, id: r.id }));
    baseline[COLLECTIONS[k]] = new Map(rows[i].map((r) => [r.id, JSON.stringify({ ...r.data, id: r.id })]));
  });
  data.storeConfig = { ...DEFAULT_STORE_CONFIG, ...(cfgRes.data?.data || {}) };
  baseline.store_config = new Map([['main', JSON.stringify(data.storeConfig)]]);
  return { ts: Date.now(), data, baseline };
}

function cloneBaseline(b: Baseline): Baseline {
  const o: Baseline = {};
  for (const t of Object.keys(b)) o[t] = new Map(b[t]);
  return o;
}

export async function loadData(): Promise<any> {
  const writing = als.getStore()?.write === true;
  if (!writing && cache && Date.now() - cache.ts < CACHE_TTL_MS) {
    return attach(structuredClone(cache.data), cache.baseline);
  }
  const snap = await readAll();
  cache = snap;
  return attach(structuredClone(snap.data), snap.baseline);
}

function attach(data: any, baseline: Baseline) {
  Object.defineProperty(data, '__baseline', { value: baseline, enumerable: false });
  return data;
}

async function upsertRows(table: string, rows: { id: string; data: any }[]) {
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await db().from(table).upsert(rows.slice(i, i + 500), { onConflict: 'id' });
    if (error) throw new Error(`Supabase write ${table}: ${error.message}`);
  }
}

async function deleteIds(table: string, ids: string[]) {
  for (let i = 0; i < ids.length; i += 200) {
    const { error } = await db().from(table).delete().in('id', ids.slice(i, i + 200));
    if (error) throw new Error(`Supabase delete ${table}: ${error.message}`);
  }
}

export async function saveData(data: any): Promise<void> {
  const base: Baseline = data.__baseline ? cloneBaseline(data.__baseline) : cloneBaseline(cache?.baseline || {});
  const keys = Object.keys(COLLECTIONS) as CollectionKey[];
  for (const k of keys) {
    const table = COLLECTIONS[k];
    const before = base[table] || new Map<string, string>();
    const list: any[] = Array.isArray(data[k]) ? data[k] : [];
    const seen = new Set<string>();
    const changed: { id: string; data: any }[] = [];
    for (const rec of list) {
      if (!rec || rec.id === undefined || rec.id === null) throw new Error(`Record in ${k} has no id`);
      const id = String(rec.id);
      seen.add(id);
      const json = JSON.stringify({ ...rec, id });
      if (before.get(id) !== json) {
        const { id: _omit, ...rest } = rec;
        changed.push({ id, data: rest });
        before.set(id, json);
      }
    }
    const removed = [...before.keys()].filter((id) => !seen.has(id));
    if (changed.length) await upsertRows(table, changed);
    if (removed.length) {
      await deleteIds(table, removed);
      removed.forEach((id) => before.delete(id));
    }
    base[table] = before;
  }
  if (data.storeConfig) {
    const json = JSON.stringify(data.storeConfig);
    if (base.store_config?.get('main') !== json) {
      const { error } = await db().from('store_config').upsert({ id: 'main', data: data.storeConfig }, { onConflict: 'id' });
      if (error) throw new Error(`Supabase write store_config: ${error.message}`);
      base.store_config = new Map([['main', json]]);
    }
  }
  cache = { ts: Date.now(), data: structuredClone(stripMeta(data)), baseline: base };
}

function stripMeta(d: any) { return d; }

/** Verify tables exist and the key works. Called once at startup. */
export async function initStore(): Promise<void> {
  const { error } = await db().from('store_config').select('id').limit(1);
  if (error) {
    throw new Error(
      `Cannot reach Supabase tables (${error.message}). ` +
      `Check SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY and run supabase/schema.sql in the SQL Editor.`
    );
  }
  const { data } = await db().from('store_config').select('id').eq('id', 'main').maybeSingle();
  if (!data) {
    const { error: e2 } = await db().from('store_config').insert({ id: 'main', data: DEFAULT_STORE_CONFIG });
    if (e2) throw new Error(`Cannot seed store_config: ${e2.message}`);
  }
}

// ---- sessions --------------------------------------------------------------
export interface SessionRow { sessionId: string; userId: string; expiresAt: number }
const sessionCache = new Map<string, { s: SessionRow | null; ts: number }>();

export async function createSession(s: SessionRow) {
  const { error } = await db().from('app_sessions').insert({
    id: s.sessionId, user_id: s.userId, expires_at: new Date(s.expiresAt).toISOString(),
  });
  if (error) throw new Error(`Session create failed: ${error.message}`);
  sessionCache.set(s.sessionId, { s, ts: Date.now() });
}

export async function getSession(sessionId: string): Promise<SessionRow | null> {
  const hit = sessionCache.get(sessionId);
  if (hit && Date.now() - hit.ts < 15000) return hit.s && hit.s.expiresAt > Date.now() ? hit.s : null;
  const { data, error } = await db().from('app_sessions').select('id,user_id,expires_at').eq('id', sessionId).maybeSingle();
  if (error) throw new Error(`Session read failed: ${error.message}`);
  const s = data ? { sessionId: data.id, userId: data.user_id, expiresAt: new Date(data.expires_at).getTime() } : null;
  sessionCache.set(sessionId, { s, ts: Date.now() });
  return s && s.expiresAt > Date.now() ? s : null;
}

export async function deleteSession(sessionId: string) {
  sessionCache.delete(sessionId);
  await db().from('app_sessions').delete().eq('id', sessionId);
}

export async function deleteUserSessions(userId: string, exceptSessionId?: string) {
  for (const [sid, v] of sessionCache.entries()) {
    if (v.s?.userId === userId && sid !== exceptSessionId) sessionCache.delete(sid);
  }
  let q = db().from('app_sessions').delete().eq('user_id', userId);
  if (exceptSessionId) q = q.neq('id', exceptSessionId);
  await q;
}

export async function purgeExpiredSessions() {
  await db().from('app_sessions').delete().lt('expires_at', new Date().toISOString());
}
