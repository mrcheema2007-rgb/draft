/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Supabase is configured once in Vercel environment variables. This screen is
 * intentionally read-only: no project URL or API key is entered in the UI.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Database, X, CheckCircle2, AlertCircle, RefreshCw, ShieldCheck } from 'lucide-react';
import { StoreConfig, SupabaseConfig } from '../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  config: StoreConfig;
  onSaveSupabaseConfig: (supabaseConfig: SupabaseConfig) => Promise<void>;
  showToast: (msg: string) => void;
  authFetch?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
}

export const DatabaseConnectionModal: React.FC<Props> = ({ isOpen, onClose, authFetch }) => {
  const [checking, setChecking] = useState(false);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [message, setMessage] = useState('Checking server-side Supabase configuration…');
  const [checkedAt, setCheckedAt] = useState<string | null>(null);

  const checkConnection = useCallback(async () => {
    setChecking(true);
    try {
      const request = authFetch || fetch;
      const response = await request('/api/supabase/status', { cache: 'no-store' });
      const result = await response.json();
      const ok = Boolean(response.ok && result.success && result.connected);
      setConnected(ok);
      setMessage(result.message || (ok ? 'Supabase database is connected and responding.' : 'Supabase is not connected. Check Vercel environment variables and database setup.'));
      setCheckedAt(new Date().toLocaleString());
    } catch {
      setConnected(false);
      setMessage('Could not reach the application API. Check your deployment and try again.');
      setCheckedAt(new Date().toLocaleString());
    } finally {
      setChecking(false);
    }
  }, [authFetch]);

  useEffect(() => {
    if (isOpen) void checkConnection();
  }, [isOpen, checkConnection]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <Database className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="text-sm font-bold">Database Connection</h2>
              <p className="text-[11px] text-slate-300">Managed securely by Vercel</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className={`flex items-start gap-3 rounded-xl border p-4 ${connected === true ? 'border-emerald-200 bg-emerald-50' : connected === false ? 'border-rose-200 bg-rose-50' : 'border-slate-200 bg-slate-50'}`}>
            {connected === true ? <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" /> : connected === false ? <AlertCircle className="mt-0.5 h-6 w-6 shrink-0 text-rose-600" /> : <RefreshCw className="mt-0.5 h-6 w-6 shrink-0 animate-spin text-slate-500" />}
            <div className="min-w-0">
              <p className={`text-sm font-bold ${connected === true ? 'text-emerald-900' : connected === false ? 'text-rose-900' : 'text-slate-800'}`}>
                {connected === true ? 'Connected to Supabase' : connected === false ? 'Connection unavailable' : 'Checking connection…'}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{message}</p>
              {checkedAt && <p className="mt-2 text-[10px] text-slate-500">Last checked: {checkedAt}</p>}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
            <div className="mb-1.5 flex items-center gap-2 font-bold text-slate-800"><ShieldCheck className="h-4 w-4 text-emerald-600" /> Secure automatic connection</div>
            Supabase credentials are read from Vercel environment variables on the server. They are never requested or stored in this screen, and the secret key is never sent to the browser.
          </div>

          <div className="flex gap-2">
            <button onClick={() => void checkConnection()} disabled={checking} className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-60">
              <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} /> {checking ? 'Checking…' : 'Check connection'}
            </button>
            <button onClick={onClose} className="min-h-[44px] rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Close</button>
          </div>
        </div>
      </div>
    </div>
  );
};
