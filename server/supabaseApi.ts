/**
 * Al Haseeb Electric Store - Supabase API layer.
 *
 * Everything in this file talks to ONE place: the `public.synced_records`
 * mirror table that the PC sync agent keeps in step with the Access database
 * (see supabase/schema.sql). It adds, on top of the existing server.ts API:
 *
 *   1. Flutter compatibility aliases  (/api/metrics, /api/products, /api/config,
 *                                      /api/orders/:id/review)
 *   2. Generic mirror-table API       (/api/supabase/tables/...)   all 38 Access tables
 *   3. Al Haseeb domain API           (/api/access/...)            products, customers,
 *                                      suppliers, sales, purchases, expenses, summary
 *   4. Sync & diagnostics API         (/api/supabase/overview, /agent, /sync/...)
 *   5. OpenAPI document               (/api/openapi.json)
 *
 * Security model
 *   - The service-role key never leaves the server (it is read in server.ts).
 *   - Every route except /api/openapi.json requires a logged-in user.
 *   - Per-table read permissions reuse the app's existing permission flags.
 *   - The `Fees` table (Access login names + plaintext passwords) is NEVER served.
 *   - Raw table writes are admin-only, limited to an allowlist
 *     (MIRROR_WRITABLE_TABLES) and never create AutoNumber rows (Access would
 *     assign a different ID than the mirror row, leaving an orphan).
 *   - Raw deletes are off unless MIRROR_ALLOW_DELETE=true.
 */
import type { Express, NextFunction, Request, RequestHandler, Response as ExpressResponse } from 'express';
import { ACCESS_SCHEMA, type AccessColumn, type AccessTable } from './accessSchema';
import { OPENAPI_SPEC } from './openapiSpec';

// --------------------------------------------------------------------------
// Types
// --------------------------------------------------------------------------

export type Permission =
  | 'viewDashboard'
  | 'viewBills'
  | 'viewStock'
  | 'viewKhata'
  | 'viewLowStock'
  | 'canSyncData';

export interface SupabaseApiDeps {
  requireAuth: RequestHandler;
  requireAdmin: RequestHandler;
  requireAnyPermission: (perms: Permission[]) => RequestHandler;
  /** Throws on non-2xx, returns the fetch Response otherwise. */
  supabaseRequest: (path: string, init?: RequestInit) => Promise<Response>;
  hashRecord: (value: unknown) => string;
  isConfigured: () => boolean;
  webDeviceId: string;
  /** Marks the in-memory Pro/Stock + app-state cache as stale. */
  invalidateCloudCache: () => void;
  /** Reloads app state and Access products from Supabase right now. */
  refreshCloudState: () => Promise<void>;
  /** Re-pushes every Access-mapped product to the Pro/Stock mirror rows. */
  pushProductsToAccess: () => Promise<void>;
}

interface MirrorRow {
  table_name: string;
  record_key: string;
  data: Record<string, any>;
  row_hash: string;
  device_id: string;
  updated_at: string;
  deleted: boolean;
}

class ApiError extends Error {
  constructor(public status: number, message: string, public extra?: Record<string, unknown>) {
    super(message);
  }
}

// --------------------------------------------------------------------------
// Table policy
// --------------------------------------------------------------------------

const MIRROR_TABLE = 'synced_records';
const ROW_SELECT = 'table_name,record_key,data,row_hash,device_id,updated_at,deleted';
const AGENT_HEARTBEAT_TABLE = '__agent_heartbeat__';

/** Never served by any endpoint: holds Access login names and plaintext passwords. */
const BLOCKED_TABLES = new Set(['Fees']);

const INVENTORY_PERMS: Permission[] = ['viewDashboard', 'viewStock', 'viewLowStock'];
const SALES_PERMS: Permission[] = ['viewDashboard', 'viewBills'];
const KHATA_PERMS: Permission[] = ['viewKhata'];

/** Tables not listed here are admin-only (Employee, Terms, clinic tables, ...). */
const TABLE_READ_POLICY: Record<string, Permission[]> = {
  Pro: INVENTORY_PERMS,
  Stock: INVENTORY_PERMS,
  Pricing: INVENTORY_PERMS,
  Company: INVENTORY_PERMS,
  Store: INVENTORY_PERMS,
  Expiry: INVENTORY_PERMS,
  BatchInfo: INVENTORY_PERMS,
  Packages: INVENTORY_PERMS,
  Packages_Details: INVENTORY_PERMS,
  stockInOutDetail: INVENTORY_PERMS,
  PendingPurchase: INVENTORY_PERMS,
  tblSelectedProds: INVENTORY_PERMS,
  SInv: SALES_PERMS,
  SRec: SALES_PERMS,
  CounterRec: SALES_PERMS,
  Customer: KHATA_PERMS,
  CustomerDetails: KHATA_PERMS,
  Party: KHATA_PERMS,
  PartyDetails: KHATA_PERMS,
  PInv: KHATA_PERMS,
  PRec: KHATA_PERMS,
  Account_Details: KHATA_PERMS,
  CASAC: KHATA_PERMS,
  Exp: KHATA_PERMS,
  ExpensesAccount: KHATA_PERMS,
};

function writableTables(): Set<string> {
  const raw = process.env.MIRROR_WRITABLE_TABLES ?? 'Pro,Stock,Pricing,Company,Store';
  return new Set(raw.split(',').map((s) => s.trim()).filter(Boolean));
}

function deletesAllowed(): boolean {
  return String(process.env.MIRROR_ALLOW_DELETE || '').toLowerCase() === 'true';
}

const STORE_TIMEZONE = process.env.STORE_TIMEZONE || 'Asia/Karachi';

// --------------------------------------------------------------------------
// Small helpers
// --------------------------------------------------------------------------

const FIELD_RE = /^[A-Za-z0-9_]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const NAIVE_DATETIME_RE = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?$/;

function wrap(fn: (req: Request, res: ExpressResponse) => Promise<unknown> | unknown): RequestHandler {
  return async (req, res, next) => {
    try {
      await fn(req, res);
    } catch (error) {
      next(error);
    }
  };
}

function clampInt(raw: unknown, fallback: number, min: number, max: number): number {
  const n = Number.parseInt(String(raw ?? ''), 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function queryString(req: Request, name: string): string {
  const v = req.query[name];
  return typeof v === 'string' ? v.trim() : '';
}

function validDateParam(name: string, value: string): string {
  if (!value) return '';
  if (!DATE_RE.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) {
    throw new ApiError(400, `${name} must be a valid date in YYYY-MM-DD format.`);
  }
  return value;
}

function todayInStoreTimezone(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: STORE_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const str = (v: unknown): string => (v === null || v === undefined ? '' : String(v));

/** Removes characters that have special meaning inside a PostgREST `or=(...)` / `in.(...)` value. */
function safeTerm(raw: string): string {
  return raw.replace(/[,()"\\*%]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
}

// --------------------------------------------------------------------------
// Registration
// --------------------------------------------------------------------------

export function registerSupabaseApi(app: Express, deps: SupabaseApiDeps): void {
  // ----- PostgREST access layer ---------------------------------------------

  function requireConfigured(): void {
    if (!deps.isConfigured()) {
      throw new ApiError(
        503,
        'Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the server.'
      );
    }
  }

  interface FetchOptions {
    extra?: Array<[string, string]>;
    order?: string;
    limit?: number;
    offset?: number;
    includeDeleted?: boolean;
    count?: boolean;
  }

  async function fetchRows(table: string, opts: FetchOptions = {}): Promise<{ rows: MirrorRow[]; total: number | null }> {
    requireConfigured();
    const p = new URLSearchParams();
    p.set('table_name', `eq.${table}`);
    if (!opts.includeDeleted) p.set('deleted', 'eq.false');
    p.set('select', ROW_SELECT);
    for (const [k, v] of opts.extra || []) p.append(k, v);
    if (opts.order) p.set('order', opts.order);
    if (opts.limit !== undefined) p.set('limit', String(opts.limit));
    if (opts.offset) p.set('offset', String(opts.offset));
    const res = await deps.supabaseRequest(`${MIRROR_TABLE}?${p.toString()}`, {
      headers: opts.count ? { Prefer: 'count=exact' } : {},
    });
    const rows = (await res.json()) as MirrorRow[];
    let total: number | null = null;
    if (opts.count) {
      const m = /\/(\d+)$/.exec(res.headers.get('content-range') || '');
      if (m) total = Number(m[1]);
    }
    return { rows, total };
  }

  /** Reads every live row of a table, paging through PostgREST's 1000-row cap. */
  async function fetchAll(table: string, extra: Array<[string, string]> = [], maxRows = 50000): Promise<MirrorRow[]> {
    const pageSize = 1000;
    const out: MirrorRow[] = [];
    for (let offset = 0; offset < maxRows; offset += pageSize) {
      const { rows } = await fetchRows(table, { extra, order: 'record_key.asc', limit: pageSize, offset });
      out.push(...rows);
      if (rows.length < pageSize) break;
    }
    return out;
  }

  async function getRow(table: string, key: string, includeDeleted = false): Promise<MirrorRow | null> {
    const { rows } = await fetchRows(table, {
      extra: [['record_key', `eq.${key}`]],
      limit: 1,
      includeDeleted,
    });
    return rows[0] || null;
  }

  async function writeCas(table: string, key: string, oldHash: string, patch: Record<string, unknown>): Promise<MirrorRow> {
    const p = new URLSearchParams();
    p.set('table_name', `eq.${table}`);
    p.set('record_key', `eq.${key}`);
    p.set('row_hash', `eq.${oldHash}`);
    p.set('select', ROW_SELECT);
    const res = await deps.supabaseRequest(`${MIRROR_TABLE}?${p.toString()}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(patch),
    });
    const rows = (await res.json()) as MirrorRow[];
    if (!rows.length) {
      throw new ApiError(409, 'The record was changed by someone else while you were editing it. Reload it and try again.');
    }
    return rows[0];
  }

  const rowOut = (r: MirrorRow) => ({
    table: r.table_name,
    key: r.record_key,
    data: r.data,
    updatedAt: r.updated_at,
    deviceId: r.device_id,
    deleted: r.deleted,
  });

  // ----- Table resolution & access control ----------------------------------

  function resolveTable(raw: string): { name: string; schema: AccessTable } {
    if (BLOCKED_TABLES.has(raw)) {
      throw new ApiError(403, `Table '${raw}' contains credentials and is never exposed through the API.`);
    }
    let name = ACCESS_SCHEMA[raw] ? raw : '';
    if (!name) {
      const lower = raw.toLowerCase();
      name = Object.keys(ACCESS_SCHEMA).find((t) => t.toLowerCase() === lower) || '';
    }
    if (!name) throw new ApiError(404, `Unknown table '${raw}'. See GET /api/supabase/tables.`);
    if (BLOCKED_TABLES.has(name)) {
      throw new ApiError(403, `Table '${name}' contains credentials and is never exposed through the API.`);
    }
    return { name, schema: ACCESS_SCHEMA[name] };
  }

  function canRead(user: any, table: string): boolean {
    if (BLOCKED_TABLES.has(table)) return false;
    if (user?.role === 'admin') return true;
    const perms = TABLE_READ_POLICY[table];
    if (!perms) return false;
    const granted = user?.permissions || {};
    return perms.some((p) => Boolean(granted[p]));
  }

  /** Per-table read guard: runs the app's own permission middleware for the table's group. */
  const tableReadGuard: RequestHandler = (req, res, next) => {
    try {
      const { name } = resolveTable(String(req.params.table || ''));
      const perms = TABLE_READ_POLICY[name];
      if (!perms) return deps.requireAdmin(req, res, next);
      return deps.requireAnyPermission(perms)(req, res, next);
    } catch (error) {
      next(error);
    }
  };

  // ----- Filter / sort / search parsing -------------------------------------

  const TEXT_OPS: Record<string, string> = { eq: 'eq', neq: 'neq', gt: 'gt', gte: 'gte', lt: 'lt', lte: 'lte', like: 'ilike', in: 'in' };

  function findColumn(schema: AccessTable, name: string): AccessColumn {
    if (!FIELD_RE.test(name)) {
      throw new ApiError(400, `Column '${name}' cannot be used in filters (only letters, digits and underscore are supported).`);
    }
    const col = schema.columns.find((c) => c.name === name);
    if (!col) throw new ApiError(400, `Unknown column '${name}'.`);
    return col;
  }

  function parseFilters(schema: AccessTable, raw: unknown): Array<[string, string]> {
    const list = Array.isArray(raw) ? raw : raw === undefined ? [] : [raw];
    if (list.length > 10) throw new ApiError(400, 'At most 10 filters are allowed per request.');
    const out: Array<[string, string]> = [];
    for (const item of list) {
      const text = String(item);
      const first = text.indexOf(':');
      const second = first >= 0 ? text.indexOf(':', first + 1) : -1;
      if (first < 0 || second < 0) {
        throw new ApiError(400, `Invalid filter '${text}'. Use Column:operator:value, e.g. Type:eq:Cables.`);
      }
      const colName = text.slice(0, first);
      const opName = text.slice(first + 1, second).toLowerCase();
      const value = text.slice(second + 1);
      const col = findColumn(schema, colName);
      const op = TEXT_OPS[opName];
      if (!op) throw new ApiError(400, `Unknown operator '${opName}'. Use eq, neq, gt, gte, lt, lte, like or in.`);
      const numericLike = col.type === 'int' || col.type === 'float' || col.type === 'bool';
      if (numericLike && !['eq', 'neq', 'in'].includes(op)) {
        throw new ApiError(
          400,
          `Column '${col.name}' is ${col.type}: only eq, neq and in are supported (range filters on numbers would compare as text). Use sort, or the /api/access endpoints.`
        );
      }
      const key = `data->>${col.name}`;
      if (op === 'ilike') {
        const t = safeTerm(value);
        if (!t) throw new ApiError(400, 'The like filter needs a non-empty value.');
        out.push([key, `ilike.*${t}*`]);
      } else if (op === 'in') {
        const values = value.split('|').map((v) => v.replace(/["\\]/g, '').trim()).filter(Boolean).slice(0, 100);
        if (!values.length) throw new ApiError(400, 'The in filter needs values separated by | .');
        out.push([key, `in.(${values.map((v) => `"${v}"`).join(',')})`]);
      } else {
        out.push([key, `${op}.${value}`]);
      }
    }
    return out;
  }

  function parseSort(schema: AccessTable, raw: unknown): string | undefined {
    if (raw === undefined || raw === '') return undefined;
    const parts = String(raw).split(',').slice(0, 3);
    const keys = parts.map((part) => {
      const [name, dirRaw] = part.split(':');
      const dir = (dirRaw || 'asc').toLowerCase();
      if (dir !== 'asc' && dir !== 'desc') throw new ApiError(400, `Invalid sort direction '${dirRaw}'. Use asc or desc.`);
      const col = findColumn(schema, name);
      return `data->${col.name}.${dir}`;
    });
    keys.push('record_key.asc');
    return keys.join(',');
  }

  function searchClause(schema: AccessTable, rawTerm: string): Array<[string, string]> {
    const term = safeTerm(rawTerm);
    if (!term) return [];
    const textCols = schema.columns.filter((c) => c.type === 'str' && FIELD_RE.test(c.name)).slice(0, 6);
    if (!textCols.length) throw new ApiError(400, 'This table has no searchable text columns. Use filter instead.');
    return [['or', `(${textCols.map((c) => `data->>${c.name}.ilike.*${term}*`).join(',')})`]];
  }

  // ----- Write validation ----------------------------------------------------

  function coerceValue(col: AccessColumn, value: unknown): unknown {
    if (value === null) return null;
    switch (col.type) {
      case 'int': {
        const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
        if (typeof n !== 'number' || !Number.isInteger(n)) throw new ApiError(400, `'${col.name}' must be a whole number.`);
        return n;
      }
      case 'float': {
        const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
        if (typeof n !== 'number' || !Number.isFinite(n)) throw new ApiError(400, `'${col.name}' must be a number.`);
        return n;
      }
      case 'bool': {
        if (typeof value === 'boolean') return value;
        if (value === 'true' || value === 1) return true;
        if (value === 'false' || value === 0) return false;
        throw new ApiError(400, `'${col.name}' must be true or false.`);
      }
      case 'datetime': {
        const m = typeof value === 'string' ? NAIVE_DATETIME_RE.exec(value.trim()) : null;
        if (!m) {
          throw new ApiError(
            400,
            `'${col.name}' must be a local date-time without timezone, e.g. 2026-11-29 or 2026-11-29T14:30:00.`
          );
        }
        const [, d, hh = '00', mm = '00', ss = '00'] = m;
        if (Number.isNaN(Date.parse(`${d}T${hh}:${mm}:${ss}Z`))) throw new ApiError(400, `'${col.name}' is not a valid date-time.`);
        return `${d}T${hh}:${mm}:${ss}`;
      }
      default: {
        if (typeof value === 'object') throw new ApiError(400, `'${col.name}' must be text.`);
        const s = String(value);
        if (col.maxLength && s.length > col.maxLength) {
          throw new ApiError(400, `'${col.name}' is too long (max ${col.maxLength} characters).`);
        }
        return s;
      }
    }
  }

  function coerceData(schema: AccessTable, input: unknown): Record<string, unknown> {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new ApiError(400, "Request body must be { \"data\": { ...columns } }.");
    }
    const out: Record<string, unknown> = {};
    const unknown: string[] = [];
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      const col = schema.columns.find((c) => c.name === k);
      if (!col) unknown.push(k);
      else out[k] = coerceValue(col, v);
    }
    if (unknown.length) throw new ApiError(400, `Unknown column(s): ${unknown.join(', ')}.`);
    return out;
  }

  function assertWritable(name: string): void {
    if (!writableTables().has(name)) {
      throw new ApiError(
        403,
        `Table '${name}' is read-only through the API. Writable tables: ${[...writableTables()].join(', ') || '(none)'}. Change MIRROR_WRITABLE_TABLES to allow more.`
      );
    }
  }

  function audit(req: Request, action: string, table: string, key: string): void {
    const user = (req as any).authUser;
    console.info(`[mirror-write] ${action} ${table}/${key} by ${user?.username || 'unknown'}`);
  }

  // ==========================================================================
  // 1. Flutter compatibility aliases
  // ==========================================================================
  // The Flutter client was written against /api/metrics, /api/products,
  // /api/config and PATCH /api/orders/:id/review, which the original server
  // never exposed. Rewrite them onto the real handlers (same auth, same shape).
  app.use((req: Request, _res: ExpressResponse, next: NextFunction) => {
    const qIndex = req.url.indexOf('?');
    const pathname = qIndex >= 0 ? req.url.slice(0, qIndex) : req.url;
    const query = qIndex >= 0 ? req.url.slice(qIndex) : '';
    if (req.method === 'GET' && pathname === '/api/metrics') req.url = `/api/analytics${query}`;
    else if (req.method === 'GET' && pathname === '/api/products') req.url = `/api/inventory${query}`;
    else if (req.method === 'GET' && pathname === '/api/config') req.url = `/api/store/config${query}`;
    else {
      const m = /^\/api\/orders\/([^/]+)\/review\/?$/.exec(pathname);
      if (req.method === 'PATCH' && m) req.url = `/api/orders/${m[1]}/status${query}`;
    }
    next();
  });

  // ==========================================================================
  // 2. Generic mirror-table API
  // ==========================================================================

  app.get(
    '/api/supabase/tables',
    deps.requireAuth,
    wrap((req, res) => {
      const user = (req as any).authUser;
      const writable = writableTables();
      const tables = Object.entries(ACCESS_SCHEMA)
        .filter(([name]) => canRead(user, name))
        .map(([name, t]) => ({
          name,
          primaryKey: t.pk,
          keyFormat: t.pk.length > 1 ? `${t.pk.join('|')} (joined with "|")` : t.pk[0],
          columns: t.columns.map((c) => ({ name: c.name, type: c.type, required: c.required, autoNumber: c.auto, maxLength: c.maxLength })),
          writable: user?.role === 'admin' && writable.has(name),
          creatable: user?.role === 'admin' && writable.has(name) && !t.columns.some((c) => c.pk && c.auto),
          adminOnly: !TABLE_READ_POLICY[name],
        }));
      res.json({ success: true, count: tables.length, deletesEnabled: deletesAllowed(), tables });
    })
  );

  app.get(
    '/api/supabase/tables/:table',
    deps.requireAuth,
    tableReadGuard,
    wrap(async (req, res) => {
      const { name, schema } = resolveTable(String(req.params.table));
      const limit = clampInt(req.query.limit, 50, 1, 500);
      const offset = clampInt(req.query.offset, 0, 0, 1_000_000);
      const extra: Array<[string, string]> = [
        ...parseFilters(schema, req.query.filter),
        ...searchClause(schema, queryString(req, 'search')),
      ];
      const since = queryString(req, 'since');
      if (since) {
        if (Number.isNaN(Date.parse(since))) throw new ApiError(400, 'since must be an ISO 8601 timestamp.');
        extra.push(['updated_at', `gt.${since}`]);
      }
      const includeDeleted = req.query.includeDeleted === 'true';
      if (includeDeleted && (req as any).authUser?.role !== 'admin') {
        throw new ApiError(403, 'Only administrators can list deleted records.');
      }
      const { rows, total } = await fetchRows(name, {
        extra,
        order: parseSort(schema, req.query.sort) || 'record_key.asc',
        limit,
        offset,
        includeDeleted,
        count: true,
      });
      res.json({ success: true, table: name, count: rows.length, total, limit, offset, rows: rows.map(rowOut) });
    })
  );

  app.get(
    '/api/supabase/tables/:table/:key',
    deps.requireAuth,
    tableReadGuard,
    wrap(async (req, res) => {
      const { name } = resolveTable(String(req.params.table));
      const row = await getRow(name, String(req.params.key));
      if (!row) throw new ApiError(404, `No record '${req.params.key}' in ${name}.`);
      res.json({ success: true, row: rowOut(row) });
    })
  );

  app.post(
    '/api/supabase/tables/:table',
    deps.requireAuth,
    deps.requireAdmin,
    wrap(async (req, res) => {
      const { name, schema } = resolveTable(String(req.params.table));
      assertWritable(name);
      const autoPk = schema.columns.find((c) => c.pk && c.auto);
      if (autoPk) {
        throw new ApiError(
          409,
          `${name}.${autoPk.name} is an AutoNumber column: Access assigns it, so the web API cannot create rows here (the new Access row would get a different ID than the mirror row). Create it in Access and let the sync agent push it.`
        );
      }
      const data = coerceData(schema, req.body?.data);
      const missing = schema.columns.filter((c) => (c.required || c.pk) && !c.auto && (data[c.name] === undefined || data[c.name] === null));
      if (missing.length) throw new ApiError(400, `Missing required column(s): ${missing.map((c) => c.name).join(', ')}.`);
      const key = schema.pk.map((f) => String(data[f])).join('|');
      if (key.includes('/')) throw new ApiError(400, 'Primary key values cannot contain "/".');

      const existing = await getRow(name, key, true);
      let saved: MirrorRow;
      if (existing && !existing.deleted) {
        throw new ApiError(409, `${name} already has a record with key '${key}'. Use PATCH to change it.`);
      } else if (existing) {
        saved = await writeCas(name, key, existing.row_hash, {
          data, row_hash: deps.hashRecord(data), device_id: deps.webDeviceId, deleted: false,
        });
      } else {
        const r = await deps.supabaseRequest(MIRROR_TABLE, {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify({
            table_name: name, record_key: key, data, row_hash: deps.hashRecord(data), device_id: deps.webDeviceId, deleted: false,
          }),
        }).catch((e: Error) => {
          if (/\((409)\)/.test(e.message)) throw new ApiError(409, `${name} already has a record with key '${key}'.`);
          throw e;
        });
        saved = ((await r.json()) as MirrorRow[])[0];
      }
      deps.invalidateCloudCache();
      audit(req, 'create', name, key);
      res.status(201).json({
        success: true,
        message: 'Saved to Supabase. The PC sync agent will apply it to Access on its next cycle.',
        row: rowOut(saved),
      });
    })
  );

  app.patch(
    '/api/supabase/tables/:table/:key',
    deps.requireAuth,
    deps.requireAdmin,
    wrap(async (req, res) => {
      const { name, schema } = resolveTable(String(req.params.table));
      assertWritable(name);
      const key = String(req.params.key);
      const changes = coerceData(schema, req.body?.data);
      if (!Object.keys(changes).length) throw new ApiError(400, 'No columns to update.');
      const pkValues = key.split('|');
      for (const [i, f] of schema.pk.entries()) {
        if (f in changes && String(changes[f]) !== pkValues[i]) {
          throw new ApiError(400, `Primary key column '${f}' cannot be changed.`);
        }
      }
      const existing = await getRow(name, key);
      if (!existing) throw new ApiError(404, `No record '${key}' in ${name}.`);
      const merged = { ...existing.data, ...changes };
      const saved = await writeCas(name, key, existing.row_hash, {
        data: merged, row_hash: deps.hashRecord(merged), device_id: deps.webDeviceId, deleted: false,
      });
      deps.invalidateCloudCache();
      audit(req, 'update', name, key);
      res.json({
        success: true,
        message: 'Saved to Supabase. The PC sync agent will apply it to Access on its next cycle.',
        row: rowOut(saved),
      });
    })
  );

  app.delete(
    '/api/supabase/tables/:table/:key',
    deps.requireAuth,
    deps.requireAdmin,
    wrap(async (req, res) => {
      const { name } = resolveTable(String(req.params.table));
      assertWritable(name);
      if (!deletesAllowed()) {
        throw new ApiError(403, 'Deleting through the API is disabled. Set MIRROR_ALLOW_DELETE=true to enable it (deletes are applied to Access by the sync agent).');
      }
      const key = String(req.params.key);
      const existing = await getRow(name, key);
      if (!existing) throw new ApiError(404, `No record '${key}' in ${name}.`);
      await writeCas(name, key, existing.row_hash, { data: {}, row_hash: 'deleted', device_id: deps.webDeviceId, deleted: true });
      deps.invalidateCloudCache();
      audit(req, 'delete', name, key);
      res.json({ success: true, message: 'Marked deleted in Supabase. The PC sync agent will delete it from Access on its next cycle.' });
    })
  );

  // ==========================================================================
  // 3. Al Haseeb domain API (read-only, derived from the Access mirror)
  // ==========================================================================

  const canSeeProducts = deps.requireAnyPermission(INVENTORY_PERMS);
  const canSeeCustomers = deps.requireAnyPermission(['viewDashboard', 'viewKhata']);
  const canSeeSales = deps.requireAnyPermission(['viewDashboard', 'viewBills']);
  const canSeeKhata = deps.requireAnyPermission(['viewKhata']);
  const canSeeDashboard = deps.requireAnyPermission(['viewDashboard']);

  interface ProductView {
    proCode: number;
    name: string;
    category: string;
    company: string;
    packing: number;
    reorderLevel: number;
    salePrice: number;
    wholesalePrice: number;
    purchasePrice: number;
    barcode: string;
    boxNo: string;
    quantity: number;
    lowStock: boolean;
    updatedAt: string;
  }

  async function loadProducts(): Promise<ProductView[]> {
    const [pro, stock] = await Promise.all([fetchAll('Pro'), fetchAll('Stock')]);
    const qty = new Map<string, number>();
    for (const s of stock) {
      const code = str(s.data?.Pro_Code);
      qty.set(code, (qty.get(code) || 0) + num(s.data?.Total_Qty));
    }
    return pro.map((r) => {
      const d = r.data || {};
      const code = str(d.Pro_Code ?? r.record_key);
      const quantity = qty.get(code) || 0;
      const reorderLevel = num(d.Re_Order);
      return {
        proCode: num(code),
        name: str(d.Pro_Name),
        category: str(d.Type),
        company: str(d.Company),
        packing: num(d.Packing),
        reorderLevel,
        salePrice: num(d.Sale),
        wholesalePrice: num(d.WholeSalePrice),
        purchasePrice: num(d.Purchase),
        barcode: str(d.Barcode),
        boxNo: str(d.BoxNo),
        quantity,
        lowStock: quantity <= reorderLevel,
        updatedAt: r.updated_at,
      };
    });
  }

  function paginate<T>(req: Request, items: T[]) {
    const limit = clampInt(req.query.limit, 100, 1, 500);
    const offset = clampInt(req.query.offset, 0, 0, 1_000_000);
    return { limit, offset, total: items.length, page: items.slice(offset, offset + limit) };
  }

  app.get(
    '/api/access/products',
    deps.requireAuth,
    canSeeProducts,
    wrap(async (req, res) => {
      let list = await loadProducts();
      const search = queryString(req, 'search').toLowerCase();
      const category = queryString(req, 'category');
      if (category && category !== 'All') list = list.filter((p) => p.category === category);
      if (req.query.lowStock === 'true') list = list.filter((p) => p.lowStock);
      if (search) {
        list = list.filter((p) =>
          [p.name, p.company, p.barcode, p.category, String(p.proCode)].some((v) => v.toLowerCase().includes(search))
        );
      }
      list.sort((a, b) => a.name.localeCompare(b.name));
      const { page, ...meta } = paginate(req, list);
      res.json({ success: true, ...meta, count: page.length, products: page });
    })
  );

  app.get(
    '/api/access/customers',
    deps.requireAuth,
    canSeeCustomers,
    wrap(async (req, res) => {
      const rows = await fetchAll('Customer');
      const search = queryString(req, 'search').toLowerCase();
      let list = rows.map((r) => {
        const d = r.data || {};
        return {
          id: num(d.ID ?? r.record_key),
          code: num(d.Code),
          name: str(d.Customer_Name),
          phone: str(d.Ph_No),
          mobile: str(d.Mob_NO),
          city: str(d.City),
          address: str(d.Adress),
          referredBy: str(d.Refer_By),
          creditLimit: num(d.Credit_Limit),
          previousBalance: num(d.Prev_Balance),
          dueDate: d.dueDate ?? null,
        };
      });
      if (search) {
        list = list.filter((c) => [c.name, c.phone, c.mobile, c.city, String(c.code)].some((v) => v.toLowerCase().includes(search)));
      }
      list.sort((a, b) => a.name.localeCompare(b.name));
      const { page, ...meta } = paginate(req, list);
      res.json({ success: true, ...meta, count: page.length, customers: page });
    })
  );

  app.get(
    '/api/access/suppliers',
    deps.requireAuth,
    canSeeCustomers,
    wrap(async (req, res) => {
      const rows = await fetchAll('Party');
      const search = queryString(req, 'search').toLowerCase();
      let list = rows.map((r) => {
        const d = r.data || {};
        return {
          id: num(d.id ?? r.record_key),
          code: str(d.Code),
          name: str(d.Party_Name),
          owner: str(d.Owner_Name),
          phone: str(d.Ph_No),
          mobile: str(d.Mob_No),
          city: str(d.City),
          address: str(d.Adress),
          creditLimit: num(d.Credit_Limit),
          dueBalance: num(d.Due_Balance),
          dueDate: d.dueDate ?? null,
        };
      });
      if (search) {
        list = list.filter((s) => [s.name, s.owner, s.phone, s.mobile, s.city, s.code].some((v) => v.toLowerCase().includes(search)));
      }
      list.sort((a, b) => a.name.localeCompare(b.name));
      const { page, ...meta } = paginate(req, list);
      res.json({ success: true, ...meta, count: page.length, suppliers: page });
    })
  );

  function dateRangeFilters(req: Request, column: string): Array<[string, string]> {
    const start = validDateParam('startDate', queryString(req, 'startDate'));
    const end = validDateParam('endDate', queryString(req, 'endDate'));
    if (start && end && start > end) throw new ApiError(400, 'startDate must not be after endDate.');
    const out: Array<[string, string]> = [];
    if (start) out.push([`data->>${column}`, `gte.${start}T00:00:00`]);
    if (end) out.push([`data->>${column}`, `lte.${end}T23:59:59`]);
    return out;
  }

  function intParam(raw: string, label: string): number {
    if (!/^\d{1,10}$/.test(raw)) throw new ApiError(400, `${label} must be a whole number.`);
    return Number(raw);
  }

  const saleOut = (r: MirrorRow, customerNames?: Map<string, string>) => {
    const d = r.data || {};
    const code = str(d.Customer_Code);
    return {
      invNo: num(d.InvNo ?? r.record_key),
      date: d.Date ?? null,
      time: str(d.Bill_Time),
      dayBillNo: num(d.Day_BillNo),
      customerCode: d.Customer_Code ?? null,
      customerName: customerNames?.get(code) ?? null,
      previousBalance: num(d.Prev_Balance),
      totalBill: num(d.Total_Bill),
      serviceCharges: num(d.Service_Charges),
      discount: num(d.Discount),
      netAmount: num(d.Net_Amount),
      paidAmount: num(d.Paid_Amount),
      remaining: num(d.Remaning),
      paidType: str(d.Paid_Type),
      saleType: str(d.SaleType),
      user: str(d.UserLogin),
      remarks: str(d.Remarks),
    };
  };

  async function customerNameMap(codes: string[]): Promise<Map<string, string>> {
    const map = new Map<string, string>();
    const unique = [...new Set(codes.filter((c) => /^\d+$/.test(c)))].slice(0, 200);
    if (!unique.length) return map;
    const { rows } = await fetchRows('Customer', { extra: [['data->>Code', `in.(${unique.join(',')})`]], limit: 500 });
    for (const r of rows) map.set(str(r.data?.Code), str(r.data?.Customer_Name));
    return map;
  }

  async function productNameMap(codes: string[]): Promise<Map<string, string>> {
    const map = new Map<string, string>();
    const unique = [...new Set(codes.filter((c) => /^\d+$/.test(c)))].slice(0, 300);
    if (!unique.length) return map;
    const { rows } = await fetchRows('Pro', { extra: [['record_key', `in.(${unique.join(',')})`]], limit: 500 });
    for (const r of rows) map.set(r.record_key, str(r.data?.Pro_Name));
    return map;
  }

  app.get(
    '/api/access/sales',
    deps.requireAuth,
    canSeeSales,
    wrap(async (req, res) => {
      const extra = dateRangeFilters(req, 'Date');
      const customerCode = queryString(req, 'customerCode');
      if (customerCode) extra.push(['data->>Customer_Code', `eq.${intParam(customerCode, 'customerCode')}`]);
      const search = queryString(req, 'invNo');
      if (search) extra.push(['record_key', `eq.${intParam(search, 'invNo')}`]);
      const limit = clampInt(req.query.limit, 50, 1, 500);
      const offset = clampInt(req.query.offset, 0, 0, 1_000_000);
      const { rows, total } = await fetchRows('SInv', {
        extra, order: 'data->Date.desc,data->InvNo.desc', limit, offset, count: true,
      });
      const names = await customerNameMap(rows.map((r) => str(r.data?.Customer_Code)));
      res.json({ success: true, total, limit, offset, count: rows.length, sales: rows.map((r) => saleOut(r, names)) });
    })
  );

  app.get(
    '/api/access/sales/:invNo',
    deps.requireAuth,
    canSeeSales,
    wrap(async (req, res) => {
      const invNo = intParam(String(req.params.invNo), 'invNo');
      const inv = await getRow('SInv', String(invNo));
      if (!inv) throw new ApiError(404, `Invoice ${invNo} not found.`);
      const lines = await fetchAll('SRec', [['data->>Invoice_No', `eq.${invNo}`]], 2000);
      const [products, customers] = await Promise.all([
        productNameMap(lines.map((l) => str(l.data?.Pro_Code))),
        customerNameMap([str(inv.data?.Customer_Code)]),
      ]);
      res.json({
        success: true,
        sale: {
          ...saleOut(inv, customers),
          items: lines.map((l) => {
            const d = l.data || {};
            return {
              lineId: num(d.ID ?? l.record_key),
              proCode: d.Pro_Code ?? null,
              productName: products.get(str(d.Pro_Code)) ?? null,
              quantity: num(d.Qty),
              purchaseRate: num(d.Purchase_Rate),
              salePrice: num(d.Sale_Price),
              discountPercent: num(d.Discpr),
              discount: num(d.Discount),
              totalPrice: num(d.Total_Price),
              batchNo: str(d.BatchNo),
              expiryDate: d.EX_Date ?? null,
            };
          }),
        },
      });
    })
  );

  const purchaseOut = (r: MirrorRow) => {
    const d = r.data || {};
    return {
      id: num(d.ID ?? r.record_key),
      date: d.Date ?? null,
      invoiceNo: str(d.Invoice_No),
      partyName: str(d.Party_Name),
      totalBill: num(d.Total_Bill),
      discount: num(d.Disc),
      tax: num(d.TaxCash),
      netAmount: num(d.Net_Amount),
      paidAmount: num(d.Paid_Amount),
      dueBalance: num(d.Due_Balance),
      paidType: str(d.Paid_Type),
      status: str(d.Status),
      remarks: str(d.Remarks),
    };
  };

  app.get(
    '/api/access/purchases',
    deps.requireAuth,
    canSeeCustomers,
    wrap(async (req, res) => {
      const extra = dateRangeFilters(req, 'Date');
      const party = safeTerm(queryString(req, 'party'));
      if (party) extra.push(['data->>Party_Name', `ilike.*${party}*`]);
      const limit = clampInt(req.query.limit, 50, 1, 500);
      const offset = clampInt(req.query.offset, 0, 0, 1_000_000);
      const { rows, total } = await fetchRows('PInv', {
        extra, order: 'data->Date.desc,data->ID.desc', limit, offset, count: true,
      });
      res.json({ success: true, total, limit, offset, count: rows.length, purchases: rows.map(purchaseOut) });
    })
  );

  app.get(
    '/api/access/purchases/:id',
    deps.requireAuth,
    canSeeCustomers,
    wrap(async (req, res) => {
      const id = intParam(String(req.params.id), 'id');
      const inv = await getRow('PInv', String(id));
      if (!inv) throw new ApiError(404, `Purchase ${id} not found.`);
      const lines = await fetchAll('PRec', [['data->>C_ID', `eq.${id}`]], 2000);
      const products = await productNameMap(lines.map((l) => str(l.data?.Pro_Code)));
      res.json({
        success: true,
        purchase: {
          ...purchaseOut(inv),
          items: lines.map((l) => {
            const d = l.data || {};
            return {
              lineId: num(d.ID ?? l.record_key),
              proCode: d.Pro_Code ?? null,
              productName: products.get(str(d.Pro_Code)) ?? null,
              pack: num(d.Pack),
              loose: num(d.Lose),
              bonus: num(d.Bouns),
              purchaseRate: num(d.PRate),
              packPrice: num(d.Pack_Price),
              totalPrice: num(d.Total_Price),
              saleRate: num(d.Sale_Rate),
              batchNo: str(d.Bach_No),
              expiryDate: d.Expiry_Date ?? null,
            };
          }),
        },
      });
    })
  );

  app.get(
    '/api/access/expenses',
    deps.requireAuth,
    canSeeKhata,
    wrap(async (req, res) => {
      const extra = dateRangeFilters(req, 'Date');
      for (const [param, column] of [['account', 'Exp_Account'], ['type', 'Exp_Type']] as const) {
        const v = safeTerm(queryString(req, param));
        if (v) extra.push([`data->>${column}`, `ilike.*${v}*`]);
      }
      const limit = clampInt(req.query.limit, 50, 1, 500);
      const offset = clampInt(req.query.offset, 0, 0, 1_000_000);
      const { rows, total } = await fetchRows('Exp', {
        extra, order: 'data->Date.desc,data->ID.desc', limit, offset, count: true,
      });
      res.json({
        success: true, total, limit, offset, count: rows.length,
        expenses: rows.map((r) => {
          const d = r.data || {};
          return {
            id: num(d.ID ?? r.record_key), date: d.Date ?? null, account: str(d.Exp_Account),
            type: str(d.Exp_Type), amount: num(d.Amount), details: str(d.Details), voucherType: str(d.VType),
          };
        }),
      });
    })
  );

  app.get(
    '/api/access/summary',
    deps.requireAuth,
    canSeeDashboard,
    wrap(async (req, res) => {
      const today = todayInStoreTimezone();
      const start = validDateParam('startDate', queryString(req, 'startDate')) || today;
      const end = validDateParam('endDate', queryString(req, 'endDate')) || start;
      if (start > end) throw new ApiError(400, 'startDate must not be after endDate.');
      const range: Array<[string, string]> = [
        ['data->>Date', `gte.${start}T00:00:00`],
        ['data->>Date', `lte.${end}T23:59:59`],
      ];
      const [products, invoices, expenses, customers, supplierRows] = await Promise.all([
        loadProducts(),
        fetchAll('SInv', range, 20000),
        fetchAll('Exp', range, 20000),
        fetchRows('Customer', { limit: 1, count: true }),
        fetchAll('Party'),
      ]);
      const sum = (rows: MirrorRow[], field: string) => rows.reduce((a, r) => a + num(r.data?.[field]), 0);
      res.json({
        success: true,
        period: { startDate: start, endDate: end, timezone: STORE_TIMEZONE },
        sales: {
          invoiceCount: invoices.length,
          totalBill: sum(invoices, 'Total_Bill'),
          discount: sum(invoices, 'Discount'),
          netAmount: sum(invoices, 'Net_Amount'),
          paidAmount: sum(invoices, 'Paid_Amount'),
          remaining: sum(invoices, 'Remaning'),
        },
        expenses: { count: expenses.length, totalAmount: sum(expenses, 'Amount') },
        stock: {
          productCount: products.length,
          totalUnits: products.reduce((a, p) => a + p.quantity, 0),
          costValue: products.reduce((a, p) => a + p.quantity * p.purchasePrice, 0),
          retailValue: products.reduce((a, p) => a + p.quantity * p.salePrice, 0),
          lowStockCount: products.filter((p) => p.lowStock).length,
        },
        parties: {
          customerCount: customers.total,
          supplierCount: supplierRows.length,
          supplierDueBalanceTotal: sum(supplierRows, 'Due_Balance'),
        },
      });
    })
  );

  // ==========================================================================
  // 4. Sync & diagnostics
  // ==========================================================================

  let overviewCache: { at: number; body: unknown } | null = null;

  app.get(
    '/api/supabase/overview',
    deps.requireAuth,
    deps.requireAdmin,
    wrap(async (req, res) => {
      if (!deps.isConfigured()) {
        return res.status(503).json({ success: true, connected: false, message: 'Supabase environment variables are missing.' });
      }
      const fresh = req.query.refresh === 'true';
      if (!fresh && overviewCache && Date.now() - overviewCache.at < 30_000) return res.json(overviewCache.body);

      const names = Object.keys(ACCESS_SCHEMA).filter((n) => !BLOCKED_TABLES.has(n));
      const results: Array<{ table: string; liveRows: number | null; lastUpdatedAt: string | null; lastDeviceId: string | null; error?: string }> = [];
      let cursor = 0;
      const worker = async () => {
        while (cursor < names.length) {
          const table = names[cursor++];
          try {
            const { rows, total } = await fetchRows(table, { order: 'updated_at.desc', limit: 1, count: true });
            results.push({ table, liveRows: total, lastUpdatedAt: rows[0]?.updated_at ?? null, lastDeviceId: rows[0]?.device_id ?? null });
          } catch (e: any) {
            results.push({ table, liveRows: null, lastUpdatedAt: null, lastDeviceId: null, error: 'query failed' });
          }
        }
      };
      await Promise.all(Array.from({ length: 6 }, worker));
      results.sort((a, b) => a.table.localeCompare(b.table));

      const newest = (filter: (id: string) => boolean) =>
        results.filter((r) => r.lastUpdatedAt && r.lastDeviceId && filter(r.lastDeviceId))
          .map((r) => r.lastUpdatedAt as string).sort().pop() || null;

      const body = {
        success: true,
        connected: results.some((r) => r.error === undefined),
        checkedAt: new Date().toISOString(),
        webDeviceId: deps.webDeviceId,
        lastAgentWriteAt: newest((id) => id !== deps.webDeviceId),
        lastWebWriteAt: newest((id) => id === deps.webDeviceId),
        tablesWithData: results.filter((r) => (r.liveRows || 0) > 0).length,
        totalLiveRows: results.reduce((a, r) => a + (r.liveRows || 0), 0),
        tables: results,
      };
      overviewCache = { at: Date.now(), body };
      res.json(body);
    })
  );

  app.get(
    '/api/supabase/agent',
    deps.requireAuth,
    deps.requireAdmin,
    wrap(async (_req, res) => {
      const { rows } = await fetchRows(AGENT_HEARTBEAT_TABLE, { limit: 50 });
      const now = Date.now();
      const agents = rows.map((r) => {
        const d = r.data || {};
        const poll = num(d.pollIntervalSeconds) || 60;
        const ageSeconds = Math.max(0, Math.round((now - Date.parse(r.updated_at)) / 1000));
        return {
          deviceId: r.record_key,
          lastCycleAt: r.updated_at,
          ageSeconds,
          online: ageSeconds <= poll * 3 + 30,
          accessReachable: typeof d.accessReachable === 'boolean' ? d.accessReachable : null,
          supabaseReachable: typeof d.supabaseReachable === 'boolean' ? d.supabaseReachable : null,
          lastError: d.lastError ? str(d.lastError).slice(0, 300) : null,
          pollIntervalSeconds: poll,
          version: str(d.version) || null,
        };
      });
      res.json({
        success: true,
        heartbeatSupported: agents.length > 0,
        message: agents.length
          ? undefined
          : 'No agent heartbeat found. Install the optional heartbeat patch from agent_patch/ on the PC, or check that the sync agent is running.',
        agents,
      });
    })
  );

  app.post(
    '/api/supabase/sync/refresh',
    deps.requireAuth,
    deps.requireAdmin,
    wrap(async (_req, res) => {
      requireConfigured();
      overviewCache = null;
      deps.invalidateCloudCache();
      await deps.refreshCloudState();
      res.json({ success: true, message: 'Application state and Access products reloaded from Supabase.' });
    })
  );

  app.post(
    '/api/supabase/sync/push-products',
    deps.requireAuth,
    deps.requireAdmin,
    wrap(async (_req, res) => {
      requireConfigured();
      await deps.pushProductsToAccess();
      deps.invalidateCloudCache();
      res.json({ success: true, message: 'Mapped products re-pushed to the Pro/Stock mirror. The PC agent will apply them to Access on its next cycle.' });
    })
  );

  // ==========================================================================
  // 5. OpenAPI document (public - describes endpoints only, no data)
  // ==========================================================================

  app.get('/api/openapi.json', (_req, res) => {
    res.json(OPENAPI_SPEC);
  });

  // ----- Error handler for this module's routes -------------------------------
  // Scoped to /api/supabase, /api/access: other routes keep their own behaviour.
  app.use(['/api/supabase', '/api/access'], (error: any, _req: Request, res: ExpressResponse, next: NextFunction) => {
    if (res.headersSent) return next(error);
    if (error instanceof ApiError) {
      return res.status(error.status).json({ success: false, message: error.message, ...(error.extra || {}) });
    }
    const message = String(error?.message || '');
    console.error('Supabase API error:', message);
    const causeCode = String(error?.cause?.code || '');
    const isUpstream =
      /^Supabase request failed/.test(message) ||
      (error?.name === 'TypeError' && /fetch failed/i.test(message)) ||
      /^(ECONN|ETIMEDOUT|ENOTFOUND|UND_ERR)/.test(causeCode);
    res.status(isUpstream ? 502 : 500).json({
      success: false,
      message: isUpstream ? 'Supabase request failed.' : 'Unexpected server error.',
      detail: process.env.NODE_ENV === 'production' ? undefined : message,
    });
  });
}
