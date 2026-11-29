#!/usr/bin/env node
/**
 * Read-only check that YOUR Supabase project accepts every PostgREST query shape
 * the Al Haseeb API relies on. Makes GET requests only; prints no secrets or row data.
 *
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npm run smoke:live
 *   (or put them in .env)
 */
import 'dotenv/config';

const url = String(process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const key = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
if (!url || !key) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.');
  process.exit(2);
}

const checks = [
  ['table + live filter + exact count', 'table_name=eq.Pro&deleted=eq.false&select=record_key&limit=1', { count: true }],
  ['JSON text filter (data->>col = ilike)', 'table_name=eq.Pro&select=record_key&data->>Pro_Name=ilike.*a*&limit=1'],
  ['OR across JSON columns', 'table_name=eq.Pro&select=record_key&or=(data->>Pro_Name.ilike.*a*,data->>Type.ilike.*a*)&limit=1'],
  ['IN filter on JSON column', 'table_name=eq.Pro&select=record_key&data->>Pro_Code=in.("1","2","3")&limit=3'],
  ['JSON (numeric) ordering + tie-break', 'table_name=eq.Pro&select=record_key&order=data->Sale.desc,record_key.asc&limit=3'],
  ['date range on JSON text column', 'table_name=eq.SInv&select=record_key&data->>Date=gte.2000-01-01T00:00:00&data->>Date=lte.2100-01-01T23:59:59&limit=1'],
  ['changed-since cursor', 'table_name=eq.Pro&select=record_key&updated_at=gt.2000-01-01T00:00:00Z&order=updated_at.asc&limit=1'],
  ['app state row', 'table_name=eq.__al_haseeb_app_state__&record_key=eq.1&select=record_key'],
];

let failed = 0;
for (const [name, query, opts] of checks) {
  try {
    const res = await fetch(`${url}/rest/v1/synced_records?${query}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}`, ...(opts?.count ? { Prefer: 'count=exact' } : {}) },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 160)}`);
    const rows = await res.json();
    const range = opts?.count ? ` (Content-Range: ${res.headers.get('content-range')})` : '';
    console.log(`PASS  ${name} -> ${rows.length} row(s)${range}`);
  } catch (e) {
    failed++;
    console.log(`FAIL  ${name}\n      ${e.message}`);
  }
}
console.log(failed ? `\n${failed} check(s) failed.` : '\nAll query shapes accepted by Supabase.');
process.exit(failed ? 1 : 0);
