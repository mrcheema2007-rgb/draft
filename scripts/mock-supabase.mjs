#!/usr/bin/env node
/**
 * A tiny PostgREST-compatible stand-in for Supabase's `public.synced_records`
 * table - enough to run the whole Al Haseeb API offline and to test it.
 *
 *   node scripts/mock-supabase.mjs            # serves http://127.0.0.1:54321 with demo data
 *
 * Emulates: apikey auth, column / `data->>field` filters (eq neq gt gte lt lte
 * ilike in), `or=(...)`, multi-key `order` (incl. `data->field` jsonb order),
 * limit/offset, the 1000-row server cap, `Prefer: count=exact`, upsert
 * (`on_conflict` + merge-duplicates), plain insert (409 on duplicate),
 * PATCH with filters, and the updated_at trigger.
 */
import http from 'node:http';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const MAX_ROWS = 1000; // Supabase's default max-rows

const sha = (v) => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');

export function buildSeed({ bulkInvoices = 0, today = new Date().toISOString().slice(0, 10) } = {}) {
  const rows = [];
  const add = (table, key, data, device = 'PC-test0001', deleted = false) =>
    rows.push({ table_name: table, record_key: String(key), data, row_hash: sha(data), device_id: device, updated_at: new Date().toISOString(), deleted });

  const types = ['Cables', 'Switches', 'Lighting', 'Breakers'];
  for (let i = 1; i <= 40; i++) {
    add('Pro', i, {
      Pro_Code: i, Pro_Name: i === 12 ? 'Copper Cable 3/29' : `Item ${i} ${types[i % 4]}`, Type: types[i % 4],
      Re_Order: 10, Packing: 1, Company: i % 2 ? 'Fast' : 'Pak Electron', Sale: i === 12 ? 1800 : i * 100,
      WholeSalePrice: i * 90, BoxNo: `B${i}`, Purchase: i === 12 ? 1500 : i * 80, Purchase2: 0, Narcotic: false, Barcode: `890000${String(i).padStart(4, '0')}`,
    });
    // two stock rows per product to prove quantities are summed; product 5 and 6 are low on stock
    add('Stock', i * 2 - 1, { ID: i * 2 - 1, Pro_Code: i, Pack: 0, Lose: 0, Total_Qty: i === 5 || i === 6 ? 3 : 20, Supplier: 'S1' });
    add('Stock', i * 2, { ID: i * 2, Pro_Code: i, Pack: 0, Lose: 0, Total_Qty: i === 5 || i === 6 ? 2 : 5, Supplier: 'S1' });
  }
  add('Pricing', 1, { Pro_Code: 1, Purchase_Price: 80, Sale_Price: 100 });
  add('Company', 1, { ID: 1, Company_Name: 'Fast', Com_Adress: 'Lahore', Ph_Number: '0300' });

  add('Customer', 1, { ID: 1, Code: 101, Customer_Name: 'Bilal Traders', Ph_No: '042111', Credit_Limit: 50000, Prev_Balance: 12000, Mob_NO: '0301', Refer_By: '', City: 'Lahore', Adress: 'Mall Road', dueDate: null });
  add('Customer', 2, { ID: 2, Code: 102, Customer_Name: 'Zain Electric', Ph_No: '', Credit_Limit: 20000, Prev_Balance: 0, Mob_NO: '0302', Refer_By: 'Bilal', City: 'Kasur', Adress: '', dueDate: null });
  add('Party', 1, { id: 1, Code: 'P1', Party_Name: 'Fast Cables Ltd', Ph_No: '042', Credit_Limit: 0, Due_Balance: 250000, Mob_No: '', Owner_Name: 'Mr Fast', City: 'Lahore', Adress: '', dueDate: null });
  add('Party', 2, { id: 2, Code: 'P2', Party_Name: 'Pak Switchgear', Ph_No: '042', Credit_Limit: 0, Due_Balance: 50000, Mob_No: '', Owner_Name: 'Mr Pak', City: 'Karachi', Adress: '', dueDate: null });

  const inv = (n, date, cust, net, paid, rem) => ({
    InvNo: n, Date: `${date}T00:00:00`, Bill_Time: '10:00', Day_BillNo: n, Prev_Balance: 0, Total_Bill: net + 100, Service_Charges: 0,
    Discount: 100, Net_Amount: net, Paid_Amount: paid, Remaning: rem, Paid_Type: 'Cash', SaleType: 'Retail', Customer_Code: cust, UserLogin: 'admin', Remarks: '',
  });
  add('SInv', 1, inv(1, '2026-01-10', 101, 5000, 5000, 0));
  add('SInv', 2, inv(2, '2026-01-11', 102, 3000, 1000, 2000));
  add('SInv', 3, inv(3, '2026-02-01', 101, 700, 700, 0));
  add('SRec', 1, { ID: 1, Invoice_No: 1, Pro_Code: 12, Qty: 2, Purchase_Rate: 1500, Sale_Price: 1800, Discpr: 0, Discount: 0, Total_Price: 3600, BatchNo: '', EX_Date: null });
  add('SRec', 2, { ID: 2, Invoice_No: 1, Pro_Code: 3, Qty: 4, Purchase_Rate: 240, Sale_Price: 300, Discpr: 0, Discount: 0, Total_Price: 1200, BatchNo: '', EX_Date: null });
  add('SRec', 3, { ID: 3, Invoice_No: 2, Pro_Code: 3, Qty: 1, Purchase_Rate: 240, Sale_Price: 300, Discpr: 0, Discount: 0, Total_Price: 300, BatchNo: '', EX_Date: null });
  // bulk invoices dated today: proves paging past the 1000-row cap. Each: Net 10, Paid 4, Remaning 6, Discount 1.
  for (let i = 0; i < bulkInvoices; i++) add('SInv', 1000 + i, { ...inv(1000 + i, today, 102, 10, 4, 6), Total_Bill: 11, Discount: 1 });

  add('PInv', 1, { ID: 1, Date: '2026-01-05T00:00:00', Invoice_No: 'FC-77', Total_Bill: 90000, Disc: 0, TaxCash: 0, Net_Amount: 90000, Paid_Amount: 40000, Due_Balance: 50000, Paid_Type: 'Credit', Party_Name: 'Fast Cables Ltd', Remarks: '', Status: 'Received' });
  add('PInv', 2, { ID: 2, Date: '2026-02-05T00:00:00', Invoice_No: 'PS-9', Total_Bill: 12000, Disc: 0, TaxCash: 0, Net_Amount: 12000, Paid_Amount: 12000, Due_Balance: 0, Paid_Type: 'Cash', Party_Name: 'Pak Switchgear', Remarks: '', Status: 'Received' });
  add('PRec', 1, { ID: 1, C_ID: 1, Pro_Code: 12, Pack: 50, Lose: 0, Bouns: 0, PRate: 1500, AdvTax: 0, STax: 0, Pack_Price: 1500, Total_Price: 75000, Sale_Rate: 1800, BoxNo: '', Bach_No: '', Expiry_Date: '' });

  add('Exp', 1, { ID: 1, Date: `${today}T09:00:00`, Exp_Account: 'Shop Rent', Exp_Type: 'Fixed', Amount: 30000, Details: 'Nov rent', VType: 'Cash' });
  add('Exp', 2, { ID: 2, Date: `${today}T11:00:00`, Exp_Account: 'Tea', Exp_Type: 'Misc', Amount: 500, Details: '', VType: 'Cash' });
  add('Exp', 3, { ID: 3, Date: '2026-01-02T11:00:00', Exp_Account: 'Tea', Exp_Type: 'Misc', Amount: 400, Details: '', VType: 'Cash' });

  // Sensitive / admin-only tables
  add('Fees', 1, { ID: 1, U_ser_N_ame: 'owner', P_ass_W_ord: 'plaintext-secret', isApproved: true, isAdmin: true, User_Role: 'Admin', Disc_Limit: 100 });
  add('Employee', 1, { ID: 1, Code: 'E1', Emp_Name: 'Hassan', Mob: 300111, City: 'Lahore' });
  return rows;
}

// ---------------------------------------------------------------- filtering

const jsonText = (v) => (v === null || v === undefined ? null : typeof v === 'object' ? JSON.stringify(v) : String(v));

function colValue(row, col) {
  if (col.startsWith('data->>')) return jsonText(row.data?.[col.slice(7)]);
  return row[col];
}

function cast(col, raw) {
  if (col === 'deleted') return raw === 'true';
  if (col === 'updated_at') return Date.parse(raw);
  return raw;
}

function parseIn(list) {
  const inner = list.slice(1, -1);
  const out = [];
  let cur = '', quoted = false;
  for (const ch of inner) {
    if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

function test(row, col, expr) {
  const dot = expr.indexOf('.');
  const op = expr.slice(0, dot);
  const arg = expr.slice(dot + 1);
  let v = colValue(row, col);
  if (op === 'in') {
    return v !== null && parseIn(arg).includes(String(v));
  }
  if (op === 'ilike') {
    if (v === null) return false;
    const re = new RegExp('^' + arg.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i');
    return re.test(String(v));
  }
  if (v === null) return false;
  let a = v, b = arg;
  if (col === 'deleted') { a = v; b = arg === 'true'; }
  else if (col === 'updated_at') { a = Date.parse(v); b = Date.parse(arg); }
  switch (op) {
    case 'eq': return a === b;
    case 'neq': return a !== b;
    case 'gt': return a > b;
    case 'gte': return a >= b;
    case 'lt': return a < b;
    case 'lte': return a <= b;
    default: throw new Error(`mock: unsupported operator ${op}`);
  }
}

function splitOr(inner) {
  // values are sanitised by the server (no commas/parens), so a plain split is enough
  return inner.split(',');
}

function matches(row, entries) {
  for (const [key, value] of entries) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict'].includes(key)) continue;
    if (key === 'or') {
      const parts = splitOr(value.slice(1, -1));
      const ok = parts.some((p) => {
        const d1 = p.indexOf('.');
        return test(row, p.slice(0, d1), p.slice(d1 + 1));
      });
      if (!ok) return false;
      continue;
    }
    if (!test(row, key, value)) return false;
  }
  return true;
}

function cmpJson(a, b) {
  if (a === undefined || a === null) return b === undefined || b === null ? 0 : 1; // nulls last
  if (b === undefined || b === null) return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
}

function sortRows(rows, order) {
  if (!order) return rows;
  const keys = order.split(',').map((k) => {
    const m = /^(.*)\.(asc|desc)$/.exec(k);
    return { col: m[1], dir: m[2] === 'desc' ? -1 : 1 };
  });
  return [...rows].sort((x, y) => {
    for (const { col, dir } of keys) {
      const [a, b] = col.startsWith('data->')
        ? [x.data?.[col.slice(6)], y.data?.[col.slice(6)]]
        : [x[col], y[col]];
      const c = cmpJson(a, b);
      if (c) return c * dir;
    }
    return 0;
  });
}

// ------------------------------------------------------------------- server

export function startMockSupabase({ port = 0, key = 'test-service-key', rows = buildSeed() } = {}) {
  const store = { rows: [...rows], requests: [], beforePatch: null, down: false };
  const trigger = (r) => { r.updated_at = new Date().toISOString(); return r; };

  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const send = (status, body, headers = {}) => {
        res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
        res.end(body === undefined ? '' : JSON.stringify(body));
      };
      try {
        if (store.down) return req.socket.destroy();
        const url = new URL(req.url, 'http://x');
        store.requests.push(`${req.method} ${url.pathname}${url.search}`);
        if (req.headers.apikey !== key || req.headers.authorization !== `Bearer ${key}`) {
          return send(401, { message: 'Invalid API key' });
        }
        if (url.pathname !== '/rest/v1/synced_records') {
          return send(404, { code: 'PGRST205', message: `relation ${url.pathname} not found` });
        }
        const entries = [...url.searchParams.entries()];
        const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : undefined;
        const prefer = String(req.headers.prefer || '');

        if (req.method === 'GET' || req.method === 'HEAD') {
          const found = sortRows(store.rows.filter((r) => matches(r, entries)), url.searchParams.get('order'));
          const offset = Number(url.searchParams.get('offset') || 0);
          const limit = Math.min(Number(url.searchParams.get('limit') || MAX_ROWS), MAX_ROWS);
          const page = found.slice(offset, offset + limit);
          const headers = {};
          if (prefer.includes('count=exact')) {
            headers['Content-Range'] = `${page.length ? `${offset}-${offset + page.length - 1}` : '*'}/${found.length}`;
          }
          return send(200, page, headers);
        }

        if (req.method === 'POST') {
          const list = Array.isArray(body) ? body : [body];
          const upsert = prefer.includes('merge-duplicates');
          const out = [];
          for (const item of list) {
            const idx = store.rows.findIndex((r) => r.table_name === item.table_name && r.record_key === item.record_key);
            if (idx >= 0 && !upsert) return send(409, { code: '23505', message: 'duplicate key value violates unique constraint' });
            if (idx >= 0) out.push(trigger(Object.assign(store.rows[idx], item)));
            else { const row = trigger({ deleted: false, data: {}, ...item }); store.rows.push(row); out.push(row); }
          }
          return prefer.includes('return=representation') ? send(201, out) : send(201);
        }

        if (req.method === 'PATCH') {
          if (store.beforePatch) { const fn = store.beforePatch; store.beforePatch = null; fn(store); }
          const found = store.rows.filter((r) => matches(r, entries));
          for (const r of found) trigger(Object.assign(r, body));
          return prefer.includes('return=representation') ? send(200, found) : send(204);
        }
        return send(405, { message: 'mock: method not supported' });
      } catch (e) {
        return send(500, { message: String(e?.message || e) });
      }
    });
  });

  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        url: `http://127.0.0.1:${addr.port}`,
        key,
        store,
        row: (table, k) => store.rows.find((r) => r.table_name === table && r.record_key === String(k)),
        close: () => new Promise((r) => server.close(() => r())),
      });
    });
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const m = await startMockSupabase({ port: 54321, key: 'mock-service-role-key', rows: buildSeed({ bulkInvoices: 5 }) });
  console.log(`Mock Supabase running at ${m.url}\n`);
  console.log('Start the app against it with:\n');
  console.log(`  SUPABASE_URL=${m.url} SUPABASE_SERVICE_ROLE_KEY=${m.key} ADMIN_USERNAME=admin ADMIN_PASSWORD=admin-pass-123 npm run dev\n`);
}
