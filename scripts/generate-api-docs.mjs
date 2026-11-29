#!/usr/bin/env node
/**
 * Single source of truth for the Al Haseeb API documentation.
 *
 *   node scripts/generate-api-docs.mjs
 *
 * Writes:
 *   server/openapiSpec.ts                     (served at GET /api/openapi.json)
 *   docs/openapi.json
 *   docs/al-haseeb.postman_collection.json
 *   docs/api.http                             (VS Code REST Client / JetBrains HTTP)
 *
 * Add or change an endpoint HERE, then re-run the script.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

// auth: 'none' | 'user' | 'admin' | ['viewStock', ...] (any one of the listed permissions; admins always pass)
const E = (method, p, tag, summary, o = {}) => ({ method, path: p, tag, summary, auth: 'user', ...o });

const ID_NOTE = 'Composite keys are joined with "|" and must be URL-encoded (%7C).';

const endpoints = [
  // ---------------------------------------------------------------- System
  E('GET', '/api/health', 'System', 'Liveness check', { auth: 'none', example: { ok: true, service: 'al-haseeb-electric-store-api', timestamp: '2026-11-29T10:00:00.000Z' } }),
  E('GET', '/api/openapi.json', 'System', 'This API description (OpenAPI 3)', { auth: 'none' }),
  E('GET', '/api/supabase/status', 'Supabase sync', 'Check that the server can reach Supabase', { auth: 'admin', example: { success: true, connected: true, message: 'Supabase is connected and the application database is responding.' } }),

  // ------------------------------------------------------------------ Auth
  E('GET', '/api/auth/status', 'Auth', 'Is first-time admin setup needed?', { auth: 'none', example: { success: true, needsSetup: false, shopName: 'Al Haseeb Electric Store' } }),
  E('POST', '/api/auth/setup-admin', 'Auth', 'Create the first administrator (only when ADMIN_PASSWORD is not set)', { auth: 'none', body: { fullName: 'Store Administrator', username: 'admin', password: 'a-long-password' } }),
  E('POST', '/api/auth/login', 'Auth', 'Log in; returns a bearer token and sets a session cookie', { auth: 'none', body: { username: 'admin', password: 'your-password' }, example: { success: true, user: { id: 'user-1', fullName: 'Store Administrator', username: 'admin', role: 'admin' }, token: '<bearer token>' }, saveToken: true }),
  E('POST', '/api/auth/logout', 'Auth', 'Log out and revoke the session', { auth: 'none' }),
  E('GET', '/api/auth/me', 'Auth', 'Current user and permissions'),

  // ----------------------------------------------------------------- Users
  E('GET', '/api/users', 'Users', 'List users', { auth: 'admin' }),
  E('GET', '/api/users/check-username', 'Users', 'Is a username free?', { auth: 'admin', query: [['username', 'string', 'Username to test', true]] }),
  E('POST', '/api/users', 'Users', 'Create a user', { auth: 'admin', body: { fullName: 'Ali Khan', username: 'ali', password: 'secret123', role: 'staff' } }),
  E('PUT', '/api/users/{id}', 'Users', 'Edit name, role and permissions', { auth: 'admin', body: { fullName: 'Ali Khan', role: 'staff', permissions: { viewStock: true, viewKhata: false } } }),
  E('PATCH', '/api/users/{id}/password', 'Users', 'Reset a password', { auth: 'admin', body: { newPassword: 'new-secret' } }),
  E('PATCH', '/api/users/{id}/status', 'Users', 'Activate or deactivate', { auth: 'admin', body: { isActive: false } }),
  E('DELETE', '/api/users/{id}', 'Users', 'Delete a user', { auth: 'admin' }),

  // ---------------------------------------------------------------- Orders
  E('GET', '/api/orders/next-number', 'Purchase orders', 'Next free order number'),
  E('GET', '/api/orders/products', 'Purchase orders', 'Products selectable on an order'),
  E('GET', '/api/orders/my', 'Purchase orders', 'Orders created by the current user'),
  E('GET', '/api/orders', 'Purchase orders', 'All orders', { auth: 'admin' }),
  E('GET', '/api/orders/{id}', 'Purchase orders', 'One order'),
  E('POST', '/api/orders', 'Purchase orders', 'Submit an order (starts as Pending)', { body: { orderNumber: 'PO-0001', generalRemarks: '', items: [{ itemSource: 'database', productId: 'access-pro-12', quantity: 10, remarks: '' }] } }),
  E('PATCH', '/api/orders/{id}/status', 'Purchase orders', 'Approve / reject / update status', { auth: 'admin', body: { status: 'Approved', approvalRemarks: 'OK' }, note: 'status is one of Pending, Approved, Rejected, Processing, Completed.' }),
  E('PATCH', '/api/orders/{id}/review', 'Purchase orders', 'Alias of /status used by the Flutter app', { auth: 'admin', body: { status: 'Approved', approvalRemarks: 'OK' }, alias: true }),

  // ------------------------------------------------------------- Store data
  E('GET', '/api/store/config', 'Store', 'Shop name, address, currency, sync settings'),
  E('PUT', '/api/store/config', 'Store', 'Update shop settings', { auth: 'admin', body: { shopName: 'Al Haseeb Electric Store', phone: '+92 300 0000000' } }),
  E('GET', '/api/config', 'Store', 'Alias of /api/store/config used by the Flutter app', { alias: true }),
  E('GET', '/api/inventory', 'Inventory (app state)', 'Products (Access mirror merged with app-only products)', { auth: ['viewDashboard', 'viewStock', 'viewLowStock'], query: [['search', 'string', 'Name, SKU, barcode, brand'], ['category', 'string', 'Category or All'], ['lowStock', 'boolean', 'Only items at/below reorder level']] }),
  E('GET', '/api/products', 'Inventory (app state)', 'Alias of /api/inventory used by the Flutter app', { auth: ['viewDashboard', 'viewStock', 'viewLowStock'], alias: true }),
  E('POST', '/api/inventory', 'Inventory (app state)', 'Add a product', { auth: ['viewStock'], body: { name: 'Copper Cable 3/29', category: 'Cables', brand: 'Fast', quantity: 20, minStockAlert: 5, costPrice: 1500, salePrice: 1800 } }),
  E('PUT', '/api/inventory/{id}', 'Inventory (app state)', 'Edit a product (mapped Access products are written back to Supabase)', { auth: ['viewStock'], body: { salePrice: 1850, quantity: 18 } }),
  E('DELETE', '/api/inventory/{id}', 'Inventory (app state)', 'Delete a product', { auth: ['viewStock'] }),
  E('POST', '/api/inventory/quick-stock', 'Inventory (app state)', 'Add or remove stock quickly', { auth: ['viewStock'], body: { productId: 'access-pro-12', changeAmount: -2, reason: 'damaged', note: '' } }),
  E('GET', '/api/sales', 'Sales (app state)', 'Bills created in the app', { auth: ['viewDashboard', 'viewBills'] }),
  E('POST', '/api/sales', 'Sales (app state)', 'Create a bill and deduct stock', { auth: ['viewBills'], body: { items: [{ productId: 'access-pro-12', quantity: 2, unitPrice: 1800 }], customerName: 'Walk-in', paymentType: 'cash', discount: 0, tax: 0, amountPaid: 3600, cashier: 'ali', notes: '' } }),
  E('GET', '/api/customers', 'Sales (app state)', 'Customers / khata (app state)', { auth: ['viewDashboard', 'viewKhata'] }),
  E('POST', '/api/customers/payment', 'Sales (app state)', 'Record a khata payment', { auth: ['viewKhata'], body: { customerId: 'cust-1', amount: 5000, paymentMethod: 'cash', notes: '' } }),
  E('GET', '/api/suppliers', 'Sales (app state)', 'Suppliers / payables (app state)', { auth: ['viewDashboard', 'viewKhata'] }),
  E('GET', '/api/purchases', 'Sales (app state)', 'Purchase bills (app state)', { auth: ['viewDashboard', 'viewKhata'] }),
  E('GET', '/api/analytics', 'Sales (app state)', 'Dashboard metrics', { query: [['startDate', 'string', 'YYYY-MM-DD'], ['endDate', 'string', 'YYYY-MM-DD']], example: { success: true, metrics: { todayRevenue: 0, lowStockCount: 0 } } }),
  E('GET', '/api/metrics', 'Sales (app state)', 'Alias of /api/analytics used by the Flutter app', { alias: true, query: [['startDate', 'string', 'YYYY-MM-DD'], ['endDate', 'string', 'YYYY-MM-DD']] }),

  // ------------------------------------------------------ Legacy sync tools
  E('GET', '/api/sync/status', 'Legacy Access tools', 'Local sync status', { auth: ['canSyncData'] }),
  E('POST', '/api/sync/access-db', 'Legacy Access tools', 'Import records exported from Access', { auth: ['canSyncData'], body: { records: [], sourceFileName: 'export.json', overwriteMode: false } }),
  E('GET', '/api/sync/export-access', 'Legacy Access tools', 'Export app data for Access', { auth: ['canSyncData'] }),
  E('GET', '/api/sync/connector-script', 'Legacy Access tools', 'Download the legacy PowerShell connector', { auth: ['canSyncData'] }),

  // ------------------------------------------------- NEW: generic mirror API
  E('GET', '/api/supabase/tables', 'Supabase mirror tables', 'List the Access tables you may read, with columns, key format and write flags', { example: { success: true, count: 2, deletesEnabled: false, tables: [{ name: 'Pro', primaryKey: ['Pro_Code'], keyFormat: 'Pro_Code', writable: true, creatable: false, adminOnly: false, columns: [{ name: 'Pro_Name', type: 'str', required: false, autoNumber: false, maxLength: 255 }] }] } }),
  E('GET', '/api/supabase/tables/{table}', 'Supabase mirror tables', 'List rows of one Access table', {
    query: [
      ['limit', 'integer', 'Rows per page, 1-500 (default 50)'],
      ['offset', 'integer', 'Rows to skip'],
      ['search', 'string', 'Case-insensitive text search over the first 6 text columns'],
      ['filter', 'string', 'Repeatable: Column:op:value. op = eq, neq, gt, gte, lt, lte, like, in (in uses | between values). Numeric/boolean columns support eq, neq, in only.'],
      ['sort', 'string', 'Column:asc|desc, comma separated (max 3)'],
      ['since', 'string', 'ISO timestamp - only rows changed after it'],
      ['includeDeleted', 'boolean', 'Admin only: include tombstoned rows'],
    ],
    note: 'Example: /api/supabase/tables/Pro?search=cable&filter=Type:eq:Cables&sort=Pro_Name:asc&limit=20',
    example: { success: true, table: 'Pro', count: 1, total: 412, limit: 50, offset: 0, rows: [{ table: 'Pro', key: '12', data: { Pro_Code: 12, Pro_Name: 'Copper Cable 3/29', Sale: 1800 }, updatedAt: '2026-11-29T09:12:00+00:00', deviceId: 'PC-ab12cd34', deleted: false }] },
  }),
  E('GET', '/api/supabase/tables/{table}/{key}', 'Supabase mirror tables', 'One row by primary key', { note: ID_NOTE }),
  E('POST', '/api/supabase/tables/{table}', 'Supabase mirror tables', 'Create a row (admin; allow-listed tables whose key is NOT an AutoNumber)', { auth: 'admin', body: { data: { Pro_Code: 1, Purchase_Price: 100, Sale_Price: 120 } }, note: 'Tables with an AutoNumber key (e.g. Pro, Stock, Customer) return 409: create those in Access.' }),
  E('PATCH', '/api/supabase/tables/{table}/{key}', 'Supabase mirror tables', 'Update columns of an existing row (admin; allow-listed tables). Applied to Access by the PC agent on its next cycle.', { auth: 'admin', body: { data: { Sale: 1850 } }, note: ID_NOTE + ' Uses compare-and-set: returns 409 if the row changed since it was read.' }),
  E('DELETE', '/api/supabase/tables/{table}/{key}', 'Supabase mirror tables', 'Tombstone a row (admin; only when MIRROR_ALLOW_DELETE=true)', { auth: 'admin', note: ID_NOTE }),

  // --------------------------------------------------- NEW: domain read API
  E('GET', '/api/access/products', 'Al Haseeb (from Access)', 'Products with stock quantity (Pro + Stock)', { auth: ['viewDashboard', 'viewStock', 'viewLowStock'], query: [['search', 'string', 'Name, company, barcode, category, code'], ['category', 'string', 'Exact category (Pro.Type)'], ['lowStock', 'boolean', 'Only quantity <= reorder level'], ['limit', 'integer', '1-500 (default 100)'], ['offset', 'integer', '']], example: { success: true, total: 412, count: 1, products: [{ proCode: 12, name: 'Copper Cable 3/29', category: 'Cables', company: 'Fast', quantity: 18, reorderLevel: 5, salePrice: 1800, purchasePrice: 1500, lowStock: false }] } }),
  E('GET', '/api/access/customers', 'Al Haseeb (from Access)', 'Customers (Access Customer table)', { auth: ['viewDashboard', 'viewKhata'], query: [['search', 'string', 'Name, phone, mobile, city, code'], ['limit', 'integer', ''], ['offset', 'integer', '']] }),
  E('GET', '/api/access/suppliers', 'Al Haseeb (from Access)', 'Suppliers (Access Party table)', { auth: ['viewDashboard', 'viewKhata'], query: [['search', 'string', 'Name, owner, phone, city, code'], ['limit', 'integer', ''], ['offset', 'integer', '']] }),
  E('GET', '/api/access/sales', 'Al Haseeb (from Access)', 'Sales invoices (SInv), newest first', { auth: ['viewDashboard', 'viewBills'], query: [['startDate', 'string', 'YYYY-MM-DD'], ['endDate', 'string', 'YYYY-MM-DD (inclusive)'], ['customerCode', 'integer', 'Customer.Code'], ['invNo', 'integer', 'Exact invoice number'], ['limit', 'integer', '1-500 (default 50)'], ['offset', 'integer', '']] }),
  E('GET', '/api/access/sales/{invNo}', 'Al Haseeb (from Access)', 'One sales invoice with its line items (SRec)', { auth: ['viewDashboard', 'viewBills'] }),
  E('GET', '/api/access/purchases', 'Al Haseeb (from Access)', 'Purchase invoices (PInv), newest first', { auth: ['viewDashboard', 'viewKhata'], query: [['startDate', 'string', 'YYYY-MM-DD'], ['endDate', 'string', 'YYYY-MM-DD'], ['party', 'string', 'Party name contains'], ['limit', 'integer', ''], ['offset', 'integer', '']] }),
  E('GET', '/api/access/purchases/{id}', 'Al Haseeb (from Access)', 'One purchase invoice with its line items (PRec)', { auth: ['viewDashboard', 'viewKhata'] }),
  E('GET', '/api/access/expenses', 'Al Haseeb (from Access)', 'Expenses (Exp), newest first', { auth: ['viewKhata'], query: [['startDate', 'string', 'YYYY-MM-DD'], ['endDate', 'string', 'YYYY-MM-DD'], ['account', 'string', 'Account contains'], ['type', 'string', 'Type contains'], ['limit', 'integer', ''], ['offset', 'integer', '']] }),
  E('GET', '/api/access/summary', 'Al Haseeb (from Access)', 'Dashboard totals for a date range (default: today in the shop time zone)', { auth: ['viewDashboard'], query: [['startDate', 'string', 'YYYY-MM-DD'], ['endDate', 'string', 'YYYY-MM-DD']], example: { success: true, period: { startDate: '2026-11-29', endDate: '2026-11-29', timezone: 'Asia/Karachi' }, sales: { invoiceCount: 14, netAmount: 182000 }, stock: { productCount: 412, lowStockCount: 9 } } }),

  // ------------------------------------------------ NEW: sync & diagnostics
  E('GET', '/api/supabase/overview', 'Supabase sync', 'Row counts and last-change time per Access table, last agent/web write', { auth: 'admin', query: [['refresh', 'boolean', 'Bypass the 30-second cache']] }),
  E('GET', '/api/supabase/agent', 'Supabase sync', 'PC sync agent heartbeat (needs the optional agent patch)', { auth: 'admin' }),
  E('POST', '/api/supabase/sync/refresh', 'Supabase sync', 'Reload app state and Access products from Supabase now', { auth: 'admin' }),
  E('POST', '/api/supabase/sync/push-products', 'Supabase sync', 'Re-push all mapped products to the Pro/Stock mirror', { auth: 'admin' }),
];

// ------------------------------------------------------------------ OpenAPI

function authText(a) {
  if (a === 'none') return 'No login required.';
  if (a === 'user') return 'Any logged-in user.';
  if (a === 'admin') return 'Administrators only.';
  return `Administrators, or staff with any of: ${a.join(', ')}.`;
}

const spec = {
  openapi: '3.0.3',
  info: {
    title: 'Al Haseeb Electric Store API',
    version: '1.1.0',
    description:
      'REST API for the Al Haseeb Electric Store app. Data lives in Supabase (`public.synced_records`), which the PC sync agent keeps in step with the Access database.\n\n' +
      'Authenticate with `POST /api/auth/login`, then send the returned token as `Authorization: Bearer <token>` (browsers also receive an HttpOnly session cookie).\n\n' +
      'Errors always look like `{ "success": false, "message": "..." }`.',
  },
  servers: [{ url: '/', description: 'Same origin as this API' }],
  tags: [...new Set(endpoints.map((e) => e.tag))].map((name) => ({ name })),
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', description: 'Token from POST /api/auth/login' },
      cookieAuth: { type: 'apiKey', in: 'cookie', name: 'al_haseeb_session' },
    },
    schemas: {
      Error: { type: 'object', properties: { success: { type: 'boolean', example: false }, message: { type: 'string' } } },
    },
  },
  paths: {},
};

for (const e of endpoints) {
  const params = [...e.path.matchAll(/\{(\w+)\}/g)].map((m) => ({
    name: m[1], in: 'path', required: true, schema: { type: 'string' },
    description: m[1] === 'key' ? 'Primary key; composite keys joined with "|" (URL-encode as %7C)' : undefined,
  }));
  for (const [name, type, description, required] of e.query || []) {
    params.push({ name, in: 'query', required: Boolean(required), schema: { type }, description: description || undefined });
  }
  const op = {
    tags: [e.tag],
    summary: e.summary,
    description: [e.note, authText(e.auth), e.alias ? 'Compatibility alias added for the Flutter client.' : ''].filter(Boolean).join('\n\n'),
    parameters: params.length ? params : undefined,
    requestBody: e.body
      ? { required: true, content: { 'application/json': { schema: { type: 'object' }, example: e.body } } }
      : undefined,
    responses: {
      200: { description: 'Success', content: { 'application/json': { schema: { type: 'object' }, ...(e.example ? { example: e.example } : {}) } } },
      ...(e.auth !== 'none' ? { 401: { description: 'Not logged in', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } }, 403: { description: 'Not allowed', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } } } : {}),
      400: { description: 'Invalid request', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
    },
    security: e.auth === 'none' ? [] : [{ bearerAuth: [] }, { cookieAuth: [] }],
  };
  (spec.paths[e.path] ||= {})[e.method.toLowerCase()] = JSON.parse(JSON.stringify(op));
}

// ------------------------------------------------------------------ Postman

const folders = new Map();
for (const e of endpoints) {
  const url = e.path.replace(/\{(\w+)\}/g, ':$1');
  const item = {
    name: `${e.method} ${e.path}`,
    request: {
      method: e.method,
      header: [
        ...(e.auth === 'none' ? [] : [{ key: 'Authorization', value: 'Bearer {{token}}' }]),
        ...(e.body ? [{ key: 'Content-Type', value: 'application/json' }] : []),
      ],
      url: {
        raw: `{{baseUrl}}${url}`,
        host: ['{{baseUrl}}'],
        path: url.split('/').filter(Boolean),
        query: (e.query || []).map(([key, , description]) => ({ key, value: '', description, disabled: true })),
        variable: [...e.path.matchAll(/\{(\w+)\}/g)].map((m) => ({ key: m[1], value: '' })),
      },
      description: [e.summary, e.note, authText(e.auth)].filter(Boolean).join('\n\n'),
      ...(e.body ? { body: { mode: 'raw', raw: JSON.stringify(e.body, null, 2), options: { raw: { language: 'json' } } } } : {}),
    },
    ...(e.saveToken
      ? { event: [{ listen: 'test', script: { type: 'text/javascript', exec: ["const j = pm.response.json();", "if (j.token) pm.collectionVariables.set('token', j.token);"] } }] }
      : {}),
  };
  if (!folders.has(e.tag)) folders.set(e.tag, []);
  folders.get(e.tag).push(item);
}
const postman = {
  info: {
    name: 'Al Haseeb Electric Store API',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    description: 'Run "POST /api/auth/login" first - it stores the token in the {{token}} variable.',
  },
  variable: [{ key: 'baseUrl', value: 'http://localhost:3000' }, { key: 'token', value: '' }],
  item: [...folders.entries()].map(([name, item]) => ({ name, item })),
};

// ---------------------------------------------------------------- .http file

let http = `# Al Haseeb Electric Store API - VS Code "REST Client" / JetBrains HTTP Client
# 1) Run the login request, 2) paste the token below (or use the client's response-variable feature).
@baseUrl = http://localhost:3000
@token = PASTE_TOKEN_HERE

`;
for (const e of endpoints) {
  const url = e.path.replace(/\{(\w+)\}/g, (_, n) => `{{${n}}}`);
  const q = (e.query || []).filter((x) => x[3]).map(([k]) => `${k}=`).join('&');
  http += `### ${e.summary}\n# ${authText(e.auth)}\n${e.method} {{baseUrl}}${url}${q ? `?${q}` : ''}\n`;
  if (e.auth !== 'none') http += `Authorization: Bearer {{token}}\n`;
  if (e.body) http += `Content-Type: application/json\n\n${JSON.stringify(e.body, null, 2)}\n`;
  http += '\n';
}

// -------------------------------------------------------------------- write

fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
fs.writeFileSync(path.join(root, 'docs', 'openapi.json'), JSON.stringify(spec, null, 2) + '\n');
fs.writeFileSync(path.join(root, 'docs', 'al-haseeb.postman_collection.json'), JSON.stringify(postman, null, 2) + '\n');
fs.writeFileSync(path.join(root, 'docs', 'api.http'), http);
fs.writeFileSync(
  path.join(root, 'server', 'openapiSpec.ts'),
  `// AUTO-GENERATED by scripts/generate-api-docs.mjs - do not edit by hand.\nexport const OPENAPI_SPEC: Record<string, unknown> = ${JSON.stringify(spec, null, 2)};\n`
);
console.log(`Documented ${endpoints.length} endpoints -> docs/openapi.json, docs/al-haseeb.postman_collection.json, docs/api.http, server/openapiSpec.ts`);
