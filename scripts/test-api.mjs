/**
 * End-to-end tests for the Supabase API layer.
 *
 *   npm run test:api
 *
 * Starts scripts/mock-supabase.mjs (a PostgREST-compatible stand-in), points the
 * real Express app at it, and exercises every new endpoint plus the Flutter
 * compatibility aliases - including auth, per-table permissions, write
 * validation, optimistic locking and paging past Supabase's 1000-row cap.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startMockSupabase, buildSeed } from './mock-supabase.mjs';

const BULK = 2300; // > 2 pages of 1000 rows
const todayKarachi = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

let mock, server, base, adminToken, stockToken, plainToken;

async function api(method, path, { token, body, headers } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: res.status, json, headers: res.headers };
}

before(async () => {
  mock = await startMockSupabase({ rows: buildSeed({ bulkInvoices: BULK, today: todayKarachi }) });
  Object.assign(process.env, {
    SUPABASE_URL: mock.url,
    SUPABASE_SERVICE_ROLE_KEY: mock.key,
    SESSION_SECRET: 'x'.repeat(48),
    ADMIN_USERNAME: 'admin',
    ADMIN_PASSWORD: 'admin-pass-123',
    ADMIN_FULL_NAME: 'Test Admin',
    VERCEL: '1', // export the app without starting Vite / listening
  });
  delete process.env.NODE_ENV;
  delete process.env.MIRROR_ALLOW_DELETE;
  const { default: app } = await import('../server.ts');
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;

  const login = await api('POST', '/api/auth/login', { body: { username: 'admin', password: 'admin-pass-123' } });
  assert.equal(login.status, 200, JSON.stringify(login.json));
  adminToken = login.json.token;

  // staff user with ONLY stock access, and one with default staff permissions
  for (const [username, perms] of [
    ['stockonly', { viewDashboard: false, viewBills: false, viewStock: true, viewKhata: false, viewLowStock: false, canSyncData: false }],
    ['plainstaff', null],
  ]) {
    const created = await api('POST', '/api/users', { token: adminToken, body: { fullName: username, username, password: 'secret123', role: 'staff' } });
    assert.equal(created.status, 201, JSON.stringify(created.json));
    if (perms) {
      const upd = await api('PUT', `/api/users/${created.json.user.id}`, { token: adminToken, body: { permissions: perms } });
      assert.equal(upd.status, 200, JSON.stringify(upd.json));
    }
    const l = await api('POST', '/api/auth/login', { body: { username, password: 'secret123' } });
    assert.equal(l.status, 200);
    if (username === 'stockonly') stockToken = l.json.token; else plainToken = l.json.token;
  }
});

after(async () => {
  await new Promise((r) => server?.close(r));
  await mock?.close();
  setTimeout(() => process.exit(0), 50).unref();
});

// --------------------------------------------------------- Flutter aliases

test('aliases require auth (reach the real handler, not a 404)', async () => {
  for (const p of ['/api/metrics', '/api/products', '/api/config']) {
    assert.equal((await api('GET', p)).status, 401, p);
  }
  assert.equal((await api('PATCH', '/api/orders/x/review', { body: { status: 'Approved' } })).status, 401);
});

test('GET /api/metrics, /api/products, /api/config return the same payloads as the originals', async () => {
  const [m, a] = await Promise.all([api('GET', '/api/metrics?startDate=2026-01-01&endDate=2026-01-31', { token: adminToken }), api('GET', '/api/analytics?startDate=2026-01-01&endDate=2026-01-31', { token: adminToken })]);
  assert.equal(m.status, 200);
  assert.ok(m.json.metrics && typeof m.json.metrics.totalStockItems === 'number');
  assert.deepEqual(Object.keys(m.json.metrics).sort(), Object.keys(a.json.metrics).sort());

  const p = await api('GET', '/api/products?search=copper', { token: adminToken });
  assert.equal(p.status, 200);
  assert.ok(p.json.products.some((x) => x.name === 'Copper Cable 3/29'), 'products come from the Access Pro mirror');

  const c = await api('GET', '/api/config', { token: adminToken });
  assert.equal(c.status, 200);
  assert.ok(c.json.config.shopName);
});

test('PATCH /api/orders/:id/review approves an order (Flutter contract)', async () => {
  const next = await api('GET', '/api/orders/next-number', { token: adminToken });
  const orderNumber = next.json.orderNumber;
  assert.ok(orderNumber, JSON.stringify(next.json));
  const created = await api('POST', '/api/orders', { token: adminToken, body: { orderNumber, items: [{ itemSource: 'manual', itemName: 'Test cable', quantity: 3 }] } });
  assert.equal(created.status, 201, JSON.stringify(created.json));
  const id = created.json.order.id;
  const review = await api('PATCH', `/api/orders/${id}/review`, { token: adminToken, body: { status: 'Approved', approvalRemarks: 'ok' } });
  assert.equal(review.status, 200, JSON.stringify(review.json));
  assert.equal(review.json.order.status, 'Approved');
  assert.equal(review.json.order.approvalRemarks, 'ok');
  // staff cannot review
  assert.equal((await api('PATCH', `/api/orders/${id}/review`, { token: plainToken, body: { status: 'Rejected' } })).status, 403);
});

// ------------------------------------------------------- generic table API

test('GET /api/supabase/tables lists tables, hides Fees, flags writability', async () => {
  const r = await api('GET', '/api/supabase/tables', { token: adminToken });
  assert.equal(r.status, 200);
  const names = r.json.tables.map((t) => t.name);
  assert.equal(r.json.count, 37, 'all 38 Access tables minus Fees');
  assert.ok(!names.includes('Fees'));
  const pro = r.json.tables.find((t) => t.name === 'Pro');
  assert.deepEqual(pro.primaryKey, ['Pro_Code']);
  assert.equal(pro.writable, true);
  assert.equal(pro.creatable, false, 'Pro_Code is AutoNumber');
  assert.equal(r.json.tables.find((t) => t.name === 'Pricing').creatable, true);
  assert.equal(r.json.tables.find((t) => t.name === 'SInv').writable, false);
  assert.equal(r.json.deletesEnabled, false);
});

test('tables list is filtered per user permissions', async () => {
  const r = await api('GET', '/api/supabase/tables', { token: stockToken });
  const names = r.json.tables.map((t) => t.name);
  assert.ok(names.includes('Pro') && names.includes('Stock'));
  assert.ok(!names.includes('Customer') && !names.includes('SInv') && !names.includes('Employee'));
  assert.ok(r.json.tables.every((t) => t.writable === false), 'staff never see writable tables');
});

test('credentials table Fees is never served, to anyone', async () => {
  for (const token of [adminToken, stockToken]) {
    for (const p of ['/api/supabase/tables/Fees', '/api/supabase/tables/fees', '/api/supabase/tables/Fees/1']) {
      const r = await api('GET', p, { token });
      assert.equal(r.status, 403, p);
      assert.ok(!JSON.stringify(r.json).includes('plaintext-secret'));
    }
  }
  assert.equal((await api('PATCH', '/api/supabase/tables/Fees/1', { token: adminToken, body: { data: { P_ass_W_ord: 'x' } } })).status, 403);
  // and it must not leak through the overview either
  const o = await api('GET', '/api/supabase/overview?refresh=true', { token: adminToken });
  assert.ok(!o.json.tables.some((t) => t.table === 'Fees'));
});

test('unknown table is 404; unauthenticated is 401', async () => {
  assert.equal((await api('GET', '/api/supabase/tables/Nope', { token: adminToken })).status, 404);
  assert.equal((await api('GET', '/api/supabase/tables/Pro')).status, 401);
});

test('list rows: pagination, total count, filter, search, numeric sort', async () => {
  const page = await api('GET', '/api/supabase/tables/Pro?limit=5&offset=5&sort=Pro_Code:asc', { token: adminToken });
  assert.equal(page.status, 200);
  assert.equal(page.json.count, 5);
  assert.equal(page.json.total, 40);
  assert.deepEqual(page.json.rows.map((r) => r.key), ['6', '7', '8', '9', '10']);

  const filtered = await api('GET', '/api/supabase/tables/Pro?filter=Type:eq:Cables&limit=500', { token: adminToken });
  assert.equal(filtered.json.total, 10);
  assert.ok(filtered.json.rows.every((r) => r.data.Type === 'Cables'));

  const search = await api('GET', '/api/supabase/tables/Pro?search=copper', { token: adminToken });
  assert.deepEqual(search.json.rows.map((r) => r.key), ['12']);

  const inList = await api('GET', '/api/supabase/tables/Pro?filter=Pro_Code:in:1|2|3', { token: adminToken });
  assert.equal(inList.json.total, 3);

  // numeric sort must be numeric (900 < 1000), not textual
  const sorted = await api('GET', '/api/supabase/tables/Pro?sort=Sale:desc&limit=3', { token: adminToken });
  assert.deepEqual(sorted.json.rows.map((r) => r.data.Sale), [4000, 3900, 3800]);
});

test('list rows: rejects bad input instead of passing it to Postgres', async () => {
  const bad = [
    '?filter=Nope:eq:1',                       // unknown column
    '?filter=Type:regex:x',                    // unknown operator
    '?filter=Sale:gt:500',                     // range on number
    '?filter=Type',                            // malformed
    '?sort=Type:sideways',                     // bad direction
    '?sort=Type;drop:asc',                     // bad column name
    '?since=yesterday',                        // bad timestamp
  ];
  for (const q of bad) assert.equal((await api('GET', `/api/supabase/tables/Pro${q}`, { token: adminToken })).status, 400, q);
  // injection-looking search is neutralised, not an error and not a match-all
  const inj = await api('GET', '/api/supabase/tables/Pro?search=' + encodeURIComponent('x),data->>Pro_Name.neq.zzz,(a'), { token: adminToken });
  assert.equal(inj.status, 200);
  assert.equal(inj.json.total, 0);
  // limit is clamped
  const big = await api('GET', '/api/supabase/tables/Stock?limit=99999', { token: adminToken });
  assert.equal(big.json.limit, 500);
  // non-admins cannot list tombstones
  assert.equal((await api('GET', '/api/supabase/tables/Pro?includeDeleted=true', { token: stockToken })).status, 403);
});

test('get one row; composite-style keys are URL-decoded; missing row is 404', async () => {
  const r = await api('GET', '/api/supabase/tables/Pro/12', { token: adminToken });
  assert.equal(r.status, 200);
  assert.equal(r.json.row.data.Pro_Name, 'Copper Cable 3/29');
  assert.equal(r.json.row.deviceId, 'PC-test0001');
  assert.equal((await api('GET', '/api/supabase/tables/Pro/9999', { token: adminToken })).status, 404);
});

test('per-table permissions are enforced', async () => {
  assert.equal((await api('GET', '/api/supabase/tables/Pro', { token: stockToken })).status, 200);
  assert.equal((await api('GET', '/api/supabase/tables/Customer', { token: stockToken })).status, 403, 'khata data needs viewKhata');
  assert.equal((await api('GET', '/api/supabase/tables/SInv', { token: stockToken })).status, 403, 'sales data needs viewBills/viewDashboard');
  assert.equal((await api('GET', '/api/supabase/tables/Employee', { token: stockToken })).status, 403, 'unlisted tables are admin-only');
  assert.equal((await api('GET', '/api/supabase/tables/Employee', { token: adminToken })).status, 200);
  // plain staff has defaults: dashboard/bills/stock yes, khata no
  assert.equal((await api('GET', '/api/supabase/tables/SInv?limit=1', { token: plainToken })).status, 200);
  assert.equal((await api('GET', '/api/supabase/tables/PInv', { token: plainToken })).status, 403);
});

// -------------------------------------------------------------- writes

test('PATCH updates the mirror row as ALHASEEB_WEB so the PC agent will pull it', async () => {
  const before = { ...mock.row('Pro', 12) };
  const r = await api('PATCH', '/api/supabase/tables/Pro/12', { token: adminToken, body: { data: { Sale: 1850, Pro_Name: 'Copper Cable 3/29 (new)' } } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  const row = mock.row('Pro', 12);
  assert.equal(row.device_id, 'ALHASEEB_WEB', 'agent pulls rows where device_id != its own');
  assert.equal(row.data.Sale, 1850);
  assert.equal(row.data.Purchase, 1500, 'untouched columns are preserved (merge, not replace)');
  assert.notEqual(row.row_hash, before.row_hash);
  assert.notEqual(row.updated_at, before.updated_at);
  assert.equal(row.deleted, false);

  // the app's inventory picks the edit up immediately (cache invalidated)
  const inv = await api('GET', '/api/inventory?search=new', { token: adminToken });
  const p = inv.json.products.find((x) => x.accessId === '12');
  assert.ok(p, 'product visible in app inventory');
  assert.equal(p.salePrice, 1850);
});

test('PATCH validation', async () => {
  const patch = (data, table = 'Pro', key = '12') => api('PATCH', `/api/supabase/tables/${table}/${key}`, { token: adminToken, body: { data } });
  assert.equal((await patch({ Sale: 'abc' })).status, 400, 'type error');
  assert.equal((await patch({ Nope: 1 })).status, 400, 'unknown column');
  assert.equal((await patch({ Pro_Code: 99 })).status, 400, 'primary key change');
  assert.equal((await patch({ Re_Order: 1.5 })).status, 400, 'int column rejects fractions');
  assert.equal((await patch({ Pro_Name: 'x'.repeat(300) })).status, 400, 'max length');
  assert.equal((await patch({})).status, 400, 'empty update');
  assert.equal((await api('PATCH', '/api/supabase/tables/Pro/12', { token: adminToken, body: {} })).status, 400, 'missing data');
  assert.equal((await patch({ Sale: 1 }, 'Pro', '9999')).status, 404);
  assert.equal((await patch({ Sale: 1 }, 'SInv', '1')).status, 403, 'SInv is not in the writable allowlist');
  // numeric strings are accepted and stored as numbers
  assert.equal((await patch({ Sale: '1900' })).status, 200);
  assert.strictEqual(mock.row('Pro', 12).data.Sale, 1900);
});

test('PATCH is admin-only', async () => {
  assert.equal((await api('PATCH', '/api/supabase/tables/Pro/12', { token: stockToken, body: { data: { Sale: 5 } } })).status, 403);
  assert.equal((await api('PATCH', '/api/supabase/tables/Pro/12', { body: { data: { Sale: 5 } } })).status, 401);
});

test('PATCH is optimistic: a concurrent change yields 409 and nothing is overwritten', async () => {
  mock.store.beforePatch = (store) => {
    const r = store.rows.find((x) => x.table_name === 'Pro' && x.record_key === '12');
    r.data = { ...r.data, Pro_Name: 'Changed by the PC agent' };
    r.row_hash = 'changed-elsewhere';
  };
  const r = await api('PATCH', '/api/supabase/tables/Pro/12', { token: adminToken, body: { data: { Sale: 7777 } } });
  assert.equal(r.status, 409, JSON.stringify(r.json));
  assert.notEqual(mock.row('Pro', 12).data.Sale, 7777);
  assert.equal(mock.row('Pro', 12).data.Pro_Name, 'Changed by the PC agent');
});

test('POST creates rows only where the key is not an AutoNumber', async () => {
  const post = (table, data) => api('POST', `/api/supabase/tables/${table}`, { token: adminToken, body: { data } });
  const ok = await post('Pricing', { Pro_Code: 7, Purchase_Price: 10, Sale_Price: 12 });
  assert.equal(ok.status, 201, JSON.stringify(ok.json));
  assert.equal(mock.row('Pricing', 7).device_id, 'ALHASEEB_WEB');
  assert.equal(ok.json.row.key, '7');
  assert.equal((await post('Pricing', { Pro_Code: 7, Sale_Price: 1 })).status, 409, 'duplicate');
  assert.equal((await post('Pricing', { Sale_Price: 1 })).status, 400, 'missing required key column');
  const auto = await post('Pro', { Pro_Code: 500, Pro_Name: 'x' });
  assert.equal(auto.status, 409);
  assert.match(auto.json.message, /AutoNumber/);
  assert.equal((await post('SInv', { InvNo: 1 })).status, 403, 'not writable');
  assert.equal((await api('POST', '/api/supabase/tables/Pricing', { token: plainToken, body: { data: { Pro_Code: 8 } } })).status, 403);
});

test('DELETE is disabled by default; when enabled it tombstones (never hard-deletes)', async () => {
  assert.equal((await api('DELETE', '/api/supabase/tables/Pricing/7', { token: adminToken })).status, 403);
  assert.ok(mock.row('Pricing', 7));
  process.env.MIRROR_ALLOW_DELETE = 'true';
  try {
    assert.equal((await api('DELETE', '/api/supabase/tables/Pricing/7', { token: stockToken })).status, 403, 'still admin-only');
    const r = await api('DELETE', '/api/supabase/tables/Pricing/7', { token: adminToken });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    const row = mock.row('Pricing', 7);
    assert.ok(row, 'row is kept as a tombstone');
    assert.equal(row.deleted, true);
    assert.equal(row.device_id, 'ALHASEEB_WEB');
    assert.deepEqual(row.data, {});
    assert.equal((await api('GET', '/api/supabase/tables/Pricing/7', { token: adminToken })).status, 404);
    const withDeleted = await api('GET', '/api/supabase/tables/Pricing?includeDeleted=true', { token: adminToken });
    assert.ok(withDeleted.json.rows.some((x) => x.key === '7' && x.deleted));
    // re-creating a tombstoned key resurrects it
    const again = await api('POST', '/api/supabase/tables/Pricing', { token: adminToken, body: { data: { Pro_Code: 7, Sale_Price: 99 } } });
    assert.equal(again.status, 201);
    assert.equal(mock.row('Pricing', 7).deleted, false);
  } finally {
    delete process.env.MIRROR_ALLOW_DELETE;
  }
});

// ------------------------------------------------------------ domain API

test('GET /api/access/products sums Stock rows per product and flags low stock', async () => {
  const all = await api('GET', '/api/access/products?limit=500', { token: adminToken });
  assert.equal(all.status, 200);
  assert.equal(all.json.total, 40);
  const cable = all.json.products.find((p) => p.proCode === 3);
  assert.equal(cable.quantity, 25, '20 + 5 from two Stock rows');
  const low = await api('GET', '/api/access/products?lowStock=true', { token: adminToken });
  assert.deepEqual(low.json.products.map((p) => p.proCode).sort((a, b) => a - b), [5, 6], 'qty 5 <= reorder 10');
  const barcode = await api('GET', '/api/access/products?search=8900000003', { token: adminToken });
  assert.deepEqual(barcode.json.products.map((p) => p.proCode), [3]);
  const page = await api('GET', '/api/access/products?limit=7&offset=35', { token: adminToken });
  assert.equal(page.json.count, 5);
  assert.equal((await api('GET', '/api/access/products', { token: stockToken })).status, 200);
});

test('GET /api/access/customers and /suppliers', async () => {
  const c = await api('GET', '/api/access/customers?search=bilal', { token: adminToken });
  assert.equal(c.json.total, 1);
  assert.deepEqual(
    { code: c.json.customers[0].code, name: c.json.customers[0].name, creditLimit: c.json.customers[0].creditLimit, previousBalance: c.json.customers[0].previousBalance },
    { code: 101, name: 'Bilal Traders', creditLimit: 50000, previousBalance: 12000 }
  );
  const s = await api('GET', '/api/access/suppliers', { token: adminToken });
  assert.equal(s.json.total, 2);
  assert.equal(s.json.suppliers.find((x) => x.code === 'P1').dueBalance, 250000);
  assert.equal((await api('GET', '/api/access/customers', { token: stockToken })).status, 403);
});

test('GET /api/access/sales: date range, newest first, customer names, paging', async () => {
  const jan = await api('GET', '/api/access/sales?startDate=2026-01-01&endDate=2026-01-31', { token: adminToken });
  assert.equal(jan.status, 200);
  assert.equal(jan.json.total, 2);
  assert.deepEqual(jan.json.sales.map((s) => s.invNo), [2, 1], 'newest first');
  assert.equal(jan.json.sales[1].customerName, 'Bilal Traders');
  assert.equal(jan.json.sales[0].remaining, 2000);

  const dayOnly = await api('GET', '/api/access/sales?startDate=2026-01-11&endDate=2026-01-11', { token: adminToken });
  assert.deepEqual(dayOnly.json.sales.map((s) => s.invNo), [2], 'endDate is inclusive of the whole day');

  const byCustomer = await api('GET', '/api/access/sales?customerCode=101&startDate=2026-01-01&endDate=2026-06-30', { token: adminToken });
  assert.deepEqual(byCustomer.json.sales.map((s) => s.invNo), [3, 1]);

  const paged = await api('GET', '/api/access/sales?startDate=2026-01-01&endDate=2026-06-30&limit=1&offset=1', { token: adminToken });
  assert.equal(paged.json.total, 3);
  assert.equal(paged.json.sales.length, 1);

  for (const q of ['startDate=2026-13-45', 'startDate=2026-02-01&endDate=2026-01-01', 'customerCode=abc', 'invNo=1;drop']) {
    assert.equal((await api('GET', `/api/access/sales?${q}`, { token: adminToken })).status, 400, q);
  }
});

test('GET /api/access/sales/:invNo returns line items with product names', async () => {
  const r = await api('GET', '/api/access/sales/1', { token: adminToken });
  assert.equal(r.status, 200);
  assert.equal(r.json.sale.items.length, 2);
  const line = r.json.sale.items.find((i) => i.proCode === 12);
  assert.equal(line.quantity, 2);
  assert.equal(line.totalPrice, 3600);
  assert.equal(typeof line.productName, 'string');
  assert.match(r.json.sale.items.find((i) => i.proCode === 3).productName, /^Item 3 /);
  assert.equal(r.json.sale.customerName, 'Bilal Traders');
  assert.equal((await api('GET', '/api/access/sales/777', { token: adminToken })).status, 404);
  assert.equal((await api('GET', '/api/access/sales/abc', { token: adminToken })).status, 400);
});

test('GET /api/access/purchases and /:id', async () => {
  const list = await api('GET', '/api/access/purchases', { token: adminToken });
  assert.deepEqual(list.json.purchases.map((p) => p.id), [2, 1]);
  const party = await api('GET', '/api/access/purchases?party=fast', { token: adminToken });
  assert.deepEqual(party.json.purchases.map((p) => p.id), [1]);
  const one = await api('GET', '/api/access/purchases/1', { token: adminToken });
  assert.equal(one.json.purchase.items.length, 1);
  assert.equal(one.json.purchase.items[0].totalPrice, 75000);
  assert.equal(one.json.purchase.dueBalance, 50000);
  assert.equal((await api('GET', '/api/access/purchases/99', { token: adminToken })).status, 404);
});

test('GET /api/access/expenses (needs viewKhata)', async () => {
  const r = await api('GET', `/api/access/expenses?startDate=${todayKarachi}&endDate=${todayKarachi}`, { token: adminToken });
  assert.equal(r.json.total, 2);
  assert.equal(r.json.expenses.reduce((a, e) => a + e.amount, 0), 30500);
  const tea = await api('GET', '/api/access/expenses?account=tea', { token: adminToken });
  assert.equal(tea.json.total, 2);
  assert.equal((await api('GET', '/api/access/expenses', { token: plainToken })).status, 403);
});

test(`GET /api/access/summary aggregates across pages (${BULK} invoices > 1000-row cap)`, async () => {
  const r = await api('GET', '/api/access/summary', { token: adminToken });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.period.startDate, todayKarachi);
  assert.equal(r.json.sales.invoiceCount, BULK, 'all pages were read');
  assert.equal(r.json.sales.netAmount, BULK * 10);
  assert.equal(r.json.sales.paidAmount, BULK * 4);
  assert.equal(r.json.sales.remaining, BULK * 6);
  assert.equal(r.json.sales.discount, BULK * 1);
  assert.equal(r.json.expenses.totalAmount, 30500);
  assert.equal(r.json.stock.productCount, 40);
  assert.equal(r.json.stock.lowStockCount, 2);
  assert.equal(r.json.parties.customerCount, 2);
  assert.equal(r.json.parties.supplierCount, 2);
  assert.equal(r.json.parties.supplierDueBalanceTotal, 300000);
  assert.ok(r.json.stock.retailValue > r.json.stock.costValue);

  const jan = await api('GET', '/api/access/summary?startDate=2026-01-01&endDate=2026-01-31', { token: adminToken });
  assert.equal(jan.json.sales.invoiceCount, 2);
  assert.equal(jan.json.sales.netAmount, 8000);
  assert.equal(jan.json.expenses.totalAmount, 400);
});

// ------------------------------------------------------ sync & diagnostics

test('GET /api/supabase/overview: counts, last writers, admin only, cached', async () => {
  const r = await api('GET', '/api/supabase/overview?refresh=true', { token: adminToken });
  assert.equal(r.status, 200);
  assert.equal(r.json.connected, true);
  const byName = Object.fromEntries(r.json.tables.map((t) => [t.table, t]));
  assert.equal(byName.Pro.liveRows, 40);
  assert.equal(byName.Stock.liveRows, 80);
  assert.equal(byName.SInv.liveRows, BULK + 3);
  assert.equal(byName.Customer.liveRows, 2);
  assert.equal(byName.Company.liveRows, 1);
  assert.equal(byName.Fees, undefined);
  assert.ok(r.json.lastAgentWriteAt && r.json.lastWebWriteAt);
  assert.equal(r.json.webDeviceId, 'ALHASEEB_WEB');
  assert.equal((await api('GET', '/api/supabase/overview', { token: stockToken })).status, 403);

  const before = mock.store.requests.length;
  await api('GET', '/api/supabase/overview', { token: adminToken });
  assert.equal(mock.store.requests.length, before, 'second call is served from the 30s cache');
});

test('GET /api/supabase/agent: reports heartbeat status', async () => {
  const none = await api('GET', '/api/supabase/agent', { token: adminToken });
  assert.equal(none.status, 200);
  assert.equal(none.json.heartbeatSupported, false);
  assert.match(none.json.message, /heartbeat/i);

  const now = new Date().toISOString();
  const old = new Date(Date.now() - 3600_000).toISOString();
  mock.store.rows.push(
    { table_name: '__agent_heartbeat__', record_key: 'PC-live', data: { accessReachable: false, supabaseReachable: true, pollIntervalSeconds: 60, lastError: 'ODBC driver missing', version: '1.1' }, row_hash: 'h', device_id: 'PC-live', updated_at: now, deleted: false },
    { table_name: '__agent_heartbeat__', record_key: 'PC-dead', data: { accessReachable: true, pollIntervalSeconds: 60 }, row_hash: 'h', device_id: 'PC-dead', updated_at: old, deleted: false },
  );
  // mock re-stamps updated_at on writes only; these were pushed directly so timestamps are as set
  const r = await api('GET', '/api/supabase/agent', { token: adminToken });
  const live = r.json.agents.find((a) => a.deviceId === 'PC-live');
  const dead = r.json.agents.find((a) => a.deviceId === 'PC-dead');
  assert.equal(r.json.heartbeatSupported, true);
  assert.equal(live.online, true);
  assert.equal(live.accessReachable, false);
  assert.equal(live.lastError, 'ODBC driver missing');
  assert.equal(dead.online, false);
  assert.ok(dead.ageSeconds >= 3500);
});

test('POST /api/supabase/sync/refresh and /push-products', async () => {
  // change Pro row directly in "Supabase" (as the PC agent would) and refresh
  mock.row('Pro', 3).data.Sale = 31337;
  mock.row('Pro', 3).device_id = 'PC-test0001';
  const refresh = await api('POST', '/api/supabase/sync/refresh', { token: adminToken });
  assert.equal(refresh.status, 200, JSON.stringify(refresh.json));
  const inv = await api('GET', '/api/inventory?search=Item 3', { token: adminToken });
  assert.equal(inv.json.products.find((p) => p.accessId === '3').salePrice, 31337);

  const push = await api('POST', '/api/supabase/sync/push-products', { token: adminToken });
  assert.equal(push.status, 200, JSON.stringify(push.json));
  assert.equal(mock.row('Pro', 3).device_id, 'ALHASEEB_WEB', 'products were re-pushed for the PC agent to pick up');

  assert.equal((await api('POST', '/api/supabase/sync/refresh', { token: stockToken })).status, 403);
  assert.equal((await api('POST', '/api/supabase/sync/push-products', { token: plainToken })).status, 403);
});

test('regression: logins do not rewrite the catalogue; an edit pushes only the edited product', async () => {
  for (const k of [4, 9]) mock.row('Pro', k).device_id = 'PC-test0001';
  const l = await api('POST', '/api/auth/login', { body: { username: 'admin', password: 'admin-pass-123' } });
  assert.equal(l.status, 200);
  await api('POST', '/api/auth/logout', { token: l.json.token });
  assert.equal(mock.row('Pro', 4).device_id, 'PC-test0001', 'login/logout must not touch Pro rows');
  assert.equal(mock.row('Pro', 9).device_id, 'PC-test0001');

  const inv = await api('GET', '/api/inventory?search=Item 9', { token: adminToken });
  const product = inv.json.products.find((x) => x.accessId === '9');
  const put = await api('PUT', `/api/inventory/${product.id}`, { token: adminToken, body: { salePrice: 4242 } });
  assert.equal(put.status, 200);
  await api('GET', '/api/health'); // let the queued write settle
  assert.equal(mock.row('Pro', 9).data.Sale, 4242);
  assert.equal(mock.row('Pro', 9).device_id, 'ALHASEEB_WEB');
  assert.equal(mock.row('Pro', 4).device_id, 'PC-test0001', 'untouched products stay untouched');
});

// ----------------------------------------------------------------- docs

test('GET /api/openapi.json is public and describes the new endpoints', async () => {
  const r = await api('GET', '/api/openapi.json');
  assert.equal(r.status, 200);
  assert.equal(r.json.openapi, '3.0.3');
  for (const p of ['/api/access/summary', '/api/supabase/tables/{table}', '/api/metrics', '/api/orders/{id}/review', '/api/auth/login']) {
    assert.ok(r.json.paths[p], `documented: ${p}`);
  }
  const ops = Object.values(r.json.paths).reduce((a, o) => a + Object.keys(o).length, 0);
  assert.ok(ops >= 60, `documented operations: ${ops}`);
});

test('every documented path (except params) is actually routed', async () => {
  const r = await api('GET', '/api/openapi.json');
  for (const [p, ops] of Object.entries(r.json.paths)) {
    for (const method of Object.keys(ops)) {
      const url = p.replace(/\{table\}/, 'Pro').replace(/\{key\}/, '12').replace(/\{invNo\}/, '1').replace(/\{id\}/, '1').replace(/\{(\w+)\}/g, 'x');
      if (p === '/api/auth/logout' || p === '/api/sync/connector-script' || p === '/api/sync/export-access') continue;
      const res = await api(method.toUpperCase(), url, { token: undefined });
      // unauthenticated calls must hit a real handler (401/400/404-from-handler), never fall through to "Cannot GET"
      assert.notEqual(res.json, null, `${method.toUpperCase()} ${p} is not routed (got ${res.status} non-JSON)`);
    }
  }
});

// -------------------------------------------------------- failure modes

test('upstream Supabase failure becomes a clean 502, without leaking details in production mode', async () => {
  mock.store.down = true;
  const r = await api('GET', '/api/supabase/tables/Customer', { token: adminToken });
  mock.store.down = false;
  assert.equal(r.status, 502, JSON.stringify(r.json));
  assert.equal(r.json.success, false);
  assert.match(r.json.message, /Supabase/);
  assert.ok(!JSON.stringify(r.json).includes(mock.key), 'service key never appears in an error body');
});
