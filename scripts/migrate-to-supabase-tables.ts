// One-time migration: moves existing data into the new dedicated Supabase
// tables (supabase/schema_app.sql), from whichever source has it:
//   1. The old `__al_haseeb_app_state__` blob row inside `synced_records`
//      (if this deployment was already running against Supabase), or
//   2. The local `data_store.json` file (if this was only ever run locally).
//
// Run once, after applying supabase/schema_app.sql:
//   npx tsx scripts/migrate-to-supabase-tables.ts
//
// Safe to re-run: it only ever upserts by id, it never deletes anything.
import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SUPABASE_URL = String(process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const SUPABASE_SERVICE_KEY = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (e.g. in .env) before running this script.');
  process.exit(1);
}

const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });

async function findSourcePayload(): Promise<any | null> {
  // 1. Old blob row in synced_records, if present.
  const { data: rows, error } = await db
    .from('synced_records')
    .select('data')
    .eq('table_name', '__al_haseeb_app_state__')
    .eq('record_key', '1')
    .limit(1);
  if (error) {
    console.warn('Could not read the old synced_records blob (this is fine if this deployment never used it):', error.message);
  } else if (rows && rows.length) {
    console.log('Found the old app-state blob in synced_records. Using it as the migration source.');
    return rows[0].data?.payload || rows[0].data;
  }

  // 2. Local data_store.json, if present.
  const localPath = path.join(__dirname, '..', 'data_store.json');
  if (fs.existsSync(localPath)) {
    console.log('Found data_store.json. Using it as the migration source.');
    return JSON.parse(fs.readFileSync(localPath, 'utf8'));
  }

  return null;
}

async function upsertRows(table: string, records: any[]) {
  if (!records?.length) {
    console.log(`  ${table}: nothing to migrate.`);
    return;
  }
  const rows = records.filter((r) => r && r.id).map((r) => {
    const { id, ...rest } = r;
    return { id: String(id), data: rest };
  });
  const { error } = await db.from(table).upsert(rows, { onConflict: 'id' });
  if (error) throw new Error(`Failed to migrate ${table}: ${error.message}`);
  console.log(`  ${table}: migrated ${rows.length} row(s).`);
}

async function main() {
  const payload = await findSourcePayload();
  if (!payload) {
    console.log('No existing data found (no synced_records blob, no data_store.json). Nothing to migrate - the app will start from a clean seed.');
    return;
  }

  console.log('Migrating into the dedicated app_* tables...');
  if (payload.storeConfig) {
    const { error } = await db.from('app_store_config').upsert({ id: 1, data: payload.storeConfig }, { onConflict: 'id' });
    if (error) throw new Error(`Failed to migrate store config: ${error.message}`);
    console.log('  app_store_config: migrated.');
  }
  await upsertRows('app_users', payload.users || []);
  await upsertRows('app_products', payload.products || []);
  await upsertRows('app_sales', payload.sales || []);
  await upsertRows('app_customers', payload.customers || []);
  await upsertRows('app_suppliers', payload.suppliers || []);
  await upsertRows('app_purchases', payload.purchases || []);
  await upsertRows('app_orders', payload.orders || []);
  await upsertRows('app_sync_logs', (payload.syncLogs || []).slice(0, 500));

  console.log('\nDone. Once you have confirmed the app works correctly against Supabase:');
  console.log('  - You can delete data_store.json (no longer read at runtime).');
  console.log('  - You can delete the old row manually from synced_records:');
  console.log(`      delete from public.synced_records where table_name = '__al_haseeb_app_state__';`);
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
