import React, { useState } from 'react';
import { Zap, Mail, Lock, User, Eye, EyeOff, LogIn, UserPlus, AlertCircle, Loader2 } from 'lucide-react';
import { AppUser } from '../../types';
import { supabase } from '../../lib/supabase';

interface Props { shopName: string; needsSetup: boolean; onLoginSuccess: (user: AppUser, token: string) => void; onSetupComplete: () => void }

export const LoginScreen: React.FC<Props> = ({ shopName, onLoginSuccess }) => {
  const [mode, setMode] = useState<'login'|'setup'>('login');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string|null>(null);
  const [notice, setNotice] = useState<string|null>(null);

  const finishLogin = async (session: any, authUser: any) => {
    let { data: profile, error: profileError } = await supabase.from('user_profiles').select('*').eq('user_id', authUser.id).maybeSingle();
    // The first registered email becomes the initial administrator, but only while no profiles exist.
    if (!profile && !profileError) {
      const { data: boot, error: bootError } = await supabase.functions.invoke('admin-users', { body: { action: 'bootstrap-first-admin', fullName: String(authUser.user_metadata?.full_name || fullName || email.split('@')[0]) } });
      if (bootError || !boot?.success) throw bootError || new Error(boot?.message || 'This account is not registered as a store user. Ask an administrator to create it.');
      const refreshed = await supabase.from('user_profiles').select('*').eq('user_id', authUser.id).single();
      profile = refreshed.data;
      profileError = refreshed.error;
    }
    if (profileError || !profile || !profile.is_active) {
      await supabase.auth.signOut();
      throw new Error('Account is disabled or has no active store profile. Contact your administrator.');
    }
    const user: AppUser = {
      id: authUser.id,
      fullName: profile.full_name,
      username: profile.username || authUser.email?.split('@')[0] || '',
      role: profile.role === 'admin' ? 'admin' : 'staff',
      isActive: profile.is_active,
      permissions: { viewDashboard:true, viewBills:true, viewStock:true, viewKhata:true, viewLowStock:true, canSyncData:false },
      createdAt: profile.created_at
    };
    onLoginSuccess(user, session.access_token);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(null); setNotice(null); setBusy(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      if (mode === 'setup') {
        if (fullName.trim().length < 2) throw new Error('Enter your full name.');
        if (password.length < 8) throw new Error('Password must be at least 8 characters.');
        const { data, error: signUpError } = await supabase.auth.signUp({ email: normalizedEmail, password, options: { data: { full_name: fullName.trim() } } });
        if (signUpError) throw signUpError;
        if (!data.session || !data.user) {
          setNotice('Account created. Check your email to confirm it, then sign in with your email and password. The first confirmed account will become the store administrator.');
          setMode('login');
          return;
        }
        await finishLogin(data.session, data.user);
      } else {
        const { data, error: signInError } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });
        if (signInError || !data.user || !data.session) throw signInError || new Error('Login failed.');
        await finishLogin(data.session, data.user);
      }
    } catch (err: any) { setError(err?.message || 'Unable to continue. Check your details and Supabase configuration.'); }
    finally { setBusy(false); }
  };

  return <div className="min-h-screen bg-slate-100 flex flex-col justify-center items-center p-4 text-slate-900"><div className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-slate-200 overflow-hidden"><div className="bg-slate-900 text-white px-6 py-7 text-center"><div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-tr from-amber-600 to-amber-400 text-slate-950 flex items-center justify-center mb-3"><Zap className="w-8 h-8 fill-current"/></div><h1 className="text-xl font-extrabold">{shopName||'Al Haseeb Electric Store'}</h1><p className="text-xs text-slate-300 mt-1">{mode==='setup'?'Create the first store administrator':'Sign in with your email and password'}</p></div><form onSubmit={submit} className="p-6 space-y-4">
    {error&&<div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex gap-2"><AlertCircle className="w-4 h-4 shrink-0"/><span>{error}</span></div>}
    {notice&&<div role="status" className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">{notice}</div>}
    {mode==='setup'&&<div><label className="block text-xs font-bold mb-1.5" htmlFor="admin-name">Administrator name</label><div className="relative"><User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"/><input id="admin-name" value={fullName} onChange={e=>setFullName(e.target.value)} autoComplete="name" required className="w-full min-h-[46px] pl-10 pr-3 rounded-xl border border-slate-300 bg-slate-50 text-sm" placeholder="Your full name"/></div></div>}
    <div><label className="block text-xs font-bold mb-1.5" htmlFor="login-email">Email address</label><div className="relative"><Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"/><input id="login-email" type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" autoCapitalize="none" required className="w-full min-h-[46px] pl-10 pr-3 rounded-xl border border-slate-300 bg-slate-50 text-sm" placeholder="admin@example.com"/></div></div>
    <div><label className="block text-xs font-bold mb-1.5" htmlFor="login-password">Password</label><div className="relative"><Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"/><input id="login-password" type={showPassword?'text':'password'} value={password} onChange={e=>setPassword(e.target.value)} autoComplete={mode==='setup'?'new-password':'current-password'} minLength={mode==='setup'?8:undefined} required className="w-full min-h-[46px] pl-10 pr-11 rounded-xl border border-slate-300 bg-slate-50 text-sm" placeholder={mode==='setup'?'At least 8 characters':'Enter password'}/><button type="button" onClick={()=>setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">{showPassword?<EyeOff className="w-4 h-4"/>:<Eye className="w-4 h-4"/>}</button></div></div>
    <button disabled={busy} className="w-full min-h-[48px] bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2">{busy?<Loader2 className="w-4 h-4 animate-spin"/>:mode==='setup'?<UserPlus className="w-4 h-4"/>:<LogIn className="w-4 h-4"/>}{busy?'Please wait...':mode==='setup'?'Create Administrator Account':'Login'}</button>
    <div className="text-center"><button type="button" onClick={()=>{setMode(mode==='login'?'setup':'login');setError(null);setNotice(null);}} className="text-xs font-semibold text-amber-700 hover:text-amber-800">{mode==='login'?'First time? Create the initial admin account':'Back to login'}</button></div>
    <p className="text-[11px] text-slate-500 text-center">Only the first account can register as administrator. After setup, administrators create additional users from User Management.</p>
  </form></div></div>;
};
