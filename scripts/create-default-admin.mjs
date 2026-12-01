// Run once from a trusted machine after applying the SQL migration.
// Usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/create-default-admin.mjs
// Windows PowerShell:
// $env:SUPABASE_URL='...'; $env:SUPABASE_SERVICE_ROLE_KEY='...'; node scripts/create-default-admin.mjs
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
const supabase = createClient(url, key, { auth: { persistSession: false } });
const email = 'admin@users.alhaseeb-store.invalid';
const { data: existing } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
if (existing.users.some((u) => u.email === email)) throw new Error('Default admin already exists; refusing to reset its password.');
const { data, error } = await supabase.auth.admin.createUser({
  email, password: 'Admin@1234', email_confirm: true,
  user_metadata: { username: 'admin', full_name: 'Store Administrator' }
});
if (error) throw error;
const { error: profileError } = await supabase.from('user_profiles').insert({
  user_id: data.user.id, username: 'admin', full_name: 'Store Administrator',
  role: 'admin', is_active: true, must_change_password: true
});
if (profileError) {
  await supabase.auth.admin.deleteUser(data.user.id);
  throw profileError;
}
console.log('Created admin / Admin@1234. Log in and change this password immediately.');
