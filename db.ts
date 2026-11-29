// Supabase data access layer for the Al Haseeb Electric Store app.
//
// Replaces the old approach of serializing the entire app into one JSONB
// blob inside the generic `synced_records` mirror table (see
// supabase/schema_app.sql for why that was a problem). Every entity below
// now lives in its own dedicated table, each row keyed by the app's own
// string id, with the row's business fields kept as JSONB (see
// schema_app.sql for the reasoning on why these aren't split into typed
// columns in this pass).
//
// `synced_records` itself is untouched and is still used - but only to read
// the `Pro` / `Stock` rows that sync_agent2 (the PC agent) pushes there, so
// they can be merged into the store's product list.

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const SUPABASE_URL = String(process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
export const SUPABASE_SERVICE_KEY = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_SERVICE_KEY);

let _client: SupabaseClient | null = null;
export function supabase(): SupabaseClient {
  if (!isSupabaseConfigured) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variable.');
  }
  if (!_client) {
    // Service-role key: full access, bypasses RLS. Must only ever be used
    // here on the server - never sent to the browser or the Flutter app.
    _client = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
  }
  return _client;
}

// ---------------------------------------------------------------------------
// Generic "one row per record, JSONB body" tables (app_users, app_products,
// app_sales, app_customers, app_suppliers, app_purchases, app_orders,
// app_sync_logs, app_sessions).
// ---------------------------------------------------------------------------

/** Read every row of a table back into a plain array of record objects (the `data` column, with `id` merged back in). */
export async function fetchCollection<T extends { id: string }>(table: string): Promise<T[]> {
  const { data, error } = await supabase().from(table).select('id, data');
  if (error) throw new Error(`Supabase read failed for ${table}: ${error.message}`);
  return (data || []).map((row: any) => ({ ...(row.data || {}), id: row.id })) as T[];
}

/**
 * Make a table's contents exactly match `records` (keyed by `.id`): deletes
 * rows that are no longer present, then upserts the rest. This lets every
 * route keep working with a plain in-memory array (push/splice/filter) the
 * same way it always did - we just reconcile the table to match that array
 * on each save, instead of re-writing one giant blob.
 */
export async function replaceCollection<T extends { id: string }>(table: string, records: T[]): Promise<void> {
  const db = supabase();
  const currentIds = new Set(records.map((r) => String(r.id)));

  const { data: existingRows, error: listError } = await db.from(table).select('id');
  if (listError) throw new Error(`Supabase list failed for ${table}: ${listError.message}`);

  const staleIds = (existingRows || []).map((r: any) => r.id).filter((id: string) => !currentIds.has(id));
  if (staleIds.length) {
    const { error: deleteError } = await db.from(table).delete().in('id', staleIds);
    if (deleteError) throw new Error(`Supabase delete failed for ${table}: ${deleteError.message}`);
  }

  if (records.length) {
    const rows = records.map((r) => {
      const { id, ...rest } = r as any;
      return { id: String(id), data: rest };
    });
    const { error: upsertError } = await db.from(table).upsert(rows, { onConflict: 'id' });
    if (upsertError) throw new Error(`Supabase upsert failed for ${table}: ${upsertError.message}`);
  }
}

// ---------------------------------------------------------------------------
// Singleton store_config row.
// ---------------------------------------------------------------------------

export async function fetchStoreConfig(): Promise<any | null> {
  const { data, error } = await supabase().from('app_store_config').select('data').eq('id', 1).maybeSingle();
  if (error) throw new Error(`Supabase read failed for app_store_config: ${error.message}`);
  return data ? data.data : null;
}

export async function saveStoreConfig(config: any): Promise<void> {
  const { error } = await supabase().from('app_store_config').upsert({ id: 1, data: config }, { onConflict: 'id' });
  if (error) throw new Error(`Supabase upsert failed for app_store_config: ${error.message}`);
}

// ---------------------------------------------------------------------------
// Read-only access to the generic Access mirror table (owned by
// supabase/schema.sql, written to by sync_agent2 on the pharmacy/store PC).
// ---------------------------------------------------------------------------

const SYNCED_RECORDS_TABLE = 'synced_records';

export interface SyncedRecordRow {
  record_key: string;
  data: any;
  row_hash: string;
  device_id: string;
  updated_at: string;
}

export async function readSyncedRecords(tableName: string): Promise<SyncedRecordRow[]> {
  const { data, error } = await supabase()
    .from(SYNCED_RECORDS_TABLE)
    .select('record_key, data, row_hash, device_id, updated_at')
    .eq('table_name', tableName)
    .eq('deleted', false);
  if (error) throw new Error(`Supabase read failed for synced_records(${tableName}): ${error.message}`);
  return (data || []) as SyncedRecordRow[];
}

/** Latest updated_at across one or more Access-mirrored tables (e.g. to show "last sync from PC agent"). */
export async function latestSyncedRecordTimestamp(tableNames: string[]): Promise<string | null> {
  const { data, error } = await supabase()
    .from(SYNCED_RECORDS_TABLE)
    .select('updated_at')
    .in('table_name', tableNames)
    .order('updated_at', { ascending: false })
    .limit(1);
  if (error) throw new Error(`Supabase read failed for synced_records timestamp: ${error.message}`);
  return data && data.length ? data[0].updated_at : null;
}

/** Push edits made in the web app for an Access-mirrored product back into synced_records, so sync_agent2 pulls them down to Access. */
export async function upsertSyncedRecords(rows: Array<{
  table_name: string;
  record_key: string;
  data: any;
  row_hash: string;
  device_id: string;
  deleted?: boolean;
}>): Promise<void> {
  if (!rows.length) return;
  const { error } = await supabase()
    .from(SYNCED_RECORDS_TABLE)
    .upsert(rows, { onConflict: 'table_name,record_key' });
  if (error) throw new Error(`Supabase upsert failed for synced_records: ${error.message}`);
}

/** Quick connectivity/schema check used by GET /api/supabase/status. */
export async function checkSupabaseHealth(): Promise<void> {
  const { error } = await supabase().from('app_store_config').select('id').eq('id', 1).limit(1);
  if (error) throw new Error(error.message);
}
