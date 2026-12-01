// Create the first admin or upgrade the legacy placeholder admin to a real email login.
// Run only on a trusted machine. Never put the service-role key in Vercel/browser env.
// PowerShell example:
// $env:SUPABASE_URL='https://YOUR_PROJECT.supabase.co'
// $env:SUPABASE_SERVICE_ROLE_KEY='YOUR_SERVICE_ROLE_KEY'
// $env:ADMIN_EMAIL='owner@example.com'
// $env:ADMIN_PASSWORD='Use-A-Strong-Password'
// $env:ADMIN_NAME='Store Administrator'
// node scripts/create-default-admin.mjs
import { createClient } from '@supabase/supabase-js';

const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const password = String(process.env.ADMIN_PASSWORD || '');
const fullName = String(process.env.ADMIN_NAME || 'Store Administrator').trim();
if (!url || !key) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Set ADMIN_EMAIL to a real email address.');
if (password.length < 8) throw new Error('Set ADMIN_PASSWORD to at least 8 characters.');
const supabase = createClient(url, key, { auth: { persistSession: false } });
const { data: profiles, error: profileReadError } = await supabase.from('user_profiles').select('user_id,role');
if (profileReadError) throw profileReadError;
const adminProfile = (profiles || []).find((p) => p.role === 'admin');
let userId = adminProfile?.user_id;
if (userId) {
  const { error } = await supabase.auth.admin.updateUserById(userId, { email, password, email_confirm: true, user_metadata: { full_name: fullName } });
  if (error) throw error;
  const { error: updateError } = await supabase.from('user_profiles').update({ email, full_name: fullName }).eq('user_id', userId);
  if (updateError) throw updateError;
  console.log(`Updated existing administrator login to ${email}.`);
} else {
  const { data: created, error } = await supabase.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName } });
  if (error || !created.user) throw error || new Error('Could not create admin auth account.');
  userId = created.user.id;
  const username = email.split('@')[0].toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 40) || 'adminuser';
  const { error: insertError } = await supabase.from('user_profiles').insert({ user_id: userId, email, username, full_name: fullName, role: 'admin', is_active: true, must_change_password: false });
  if (insertError) { await supabase.auth.admin.deleteUser(userId); throw insertError; }
  console.log(`Created administrator login ${email}.`);
}
