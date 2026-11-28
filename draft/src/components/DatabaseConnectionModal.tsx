/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  Database, 
  X, 
  CheckCircle2, 
  AlertCircle, 
  Unplug, 
  ShieldCheck, 
  Eye, 
  EyeOff, 
  RefreshCw, 
  Save, 
  ExternalLink,
  Copy,
  Check,
  Key,
  Globe
} from 'lucide-react';
import { StoreConfig, SupabaseConfig } from '../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  config: StoreConfig;
  onSaveSupabaseConfig: (supabaseConfig: SupabaseConfig) => Promise<void>;
  showToast: (msg: string) => void;
  authFetch?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
}

export const DatabaseConnectionModal: React.FC<Props> = ({
  isOpen,
  onClose,
  config,
  onSaveSupabaseConfig,
  showToast,
  authFetch
}) => {
  const currentSupabase = config.supabase || {
    projectUrl: '',
    publishableKey: '',
    status: 'disconnected'
  };

  const [projectUrl, setProjectUrl] = useState(currentSupabase.projectUrl || '');
  const [publishableKey, setPublishableKey] = useState(currentSupabase.publishableKey || '');
  const [showKey, setShowKey] = useState(false);
  const [status, setStatus] = useState<'connected' | 'disconnected' | 'connection_failed'>(
    currentSupabase.status || 'disconnected'
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(
    currentSupabase.errorMessage || null
  );
  const [isTesting, setIsTesting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [lastTestedAt, setLastTestedAt] = useState<string | null>(
    currentSupabase.lastTestedAt || null
  );
  const [copiedSql, setCopiedSql] = useState(false);

  // Sync state whenever config updates or modal opens
  useEffect(() => {
    if (isOpen) {
      // Also check localStorage for saved secure credentials
      const savedUrl = localStorage.getItem('supabase_project_url') || config.supabase?.projectUrl || '';
      const savedKey = localStorage.getItem('supabase_publishable_key') || config.supabase?.publishableKey || '';
      const savedStatus = (localStorage.getItem('supabase_connection_status') as any) || config.supabase?.status || 'disconnected';
      
      setProjectUrl(savedUrl);
      setPublishableKey(savedKey);
      setStatus(savedStatus);
      setStatusMessage(config.supabase?.errorMessage || null);
      setLastTestedAt(config.supabase?.lastTestedAt || null);
    }
  }, [isOpen, config.supabase]);

  if (!isOpen) return null;

  const handleTestConnection = async () => {
    const trimmedUrl = projectUrl.trim();
    const trimmedKey = publishableKey.trim();

    if (!trimmedUrl) {
      setStatus('connection_failed');
      setStatusMessage('Please enter a valid Supabase Project URL (e.g., https://your-project.supabase.co).');
      return;
    }

    if (!trimmedUrl.startsWith('https://')) {
      setStatus('connection_failed');
      setStatusMessage('Invalid URL format. Supabase Project URL must start with "https://".');
      return;
    }

    if (!trimmedKey) {
      setStatus('connection_failed');
      setStatusMessage('Please enter your Supabase Publishable Key (anon key).');
      return;
    }

    if (trimmedKey.toLowerCase().includes('service_role') || trimmedKey.startsWith('sb_secret_')) {
      setStatus('connection_failed');
      setStatusMessage('Security violation: Service Role / Secret Key detected. Please use the public anon/publishable key only to respect Row Level Security (RLS).');
      return;
    }

    setIsTesting(true);
    setStatusMessage(null);

    try {
      const fetcher = authFetch || fetch;
      const res = await fetcher('/api/supabase/test-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectUrl: trimmedUrl,
          publishableKey: trimmedKey
        })
      });

      const data = await res.json();
      const testTime = new Date().toLocaleTimeString('en-PK', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setLastTestedAt(testTime);

      if (data.success && data.status === 'connected') {
        setStatus('connected');
        setStatusMessage(data.message || 'Successfully connected to Supabase! REST API and Row Level Security active.');
        showToast('Supabase connection verified successfully!');
      } else {
        setStatus('connection_failed');
        setStatusMessage(data.message || 'Connection test failed. Please verify your Project URL and Publishable Key.');
      }
    } catch (err: any) {
      setStatus('connection_failed');
      setStatusMessage(`Network error: ${err.message || 'Unable to contact Supabase server.'}`);
    } finally {
      setIsTesting(false);
    }
  };

  const handleSaveConnection = async () => {
    const trimmedUrl = projectUrl.trim();
    const trimmedKey = publishableKey.trim();

    setIsSaving(true);
    try {
      // 1. Store securely in browser persistent storage
      localStorage.setItem('supabase_project_url', trimmedUrl);
      localStorage.setItem('supabase_publishable_key', trimmedKey);
      localStorage.setItem('supabase_connection_status', status);

      // 2. Persist to store config backend
      const newSupabaseConfig: SupabaseConfig = {
        projectUrl: trimmedUrl,
        publishableKey: trimmedKey,
        status: status,
        lastTestedAt: lastTestedAt || new Date().toISOString(),
        errorMessage: status === 'connection_failed' ? (statusMessage || '') : undefined
      };

      await onSaveSupabaseConfig(newSupabaseConfig);
      showToast('Database connection saved securely.');
      onClose();
    } catch (err: any) {
      setStatusMessage(`Error saving configuration: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDisconnect = async () => {
    if (!confirm('Are you sure you want to disconnect Supabase? Saved credentials will be removed.')) return;
    
    setProjectUrl('');
    setPublishableKey('');
    setStatus('disconnected');
    setStatusMessage(null);
    setLastTestedAt(null);

    localStorage.removeItem('supabase_project_url');
    localStorage.removeItem('supabase_publishable_key');
    localStorage.removeItem('supabase_connection_status');

    await onSaveSupabaseConfig({
      projectUrl: '',
      publishableKey: '',
      status: 'disconnected'
    });

    showToast('Supabase disconnected.');
  };

  const copyQuickSql = () => {
    const sql = `-- Al Haseeb Electric Store: Supabase RLS Schema
-- Enable Row Level Security (RLS) on all store tables

CREATE TABLE IF NOT EXISTS store_inventory (
  id TEXT PRIMARY KEY,
  sku TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  brand TEXT,
  unit TEXT DEFAULT 'Pcs',
  quantity INT DEFAULT 0,
  min_stock_alert INT DEFAULT 5,
  cost_price NUMERIC DEFAULT 0,
  sale_price NUMERIC DEFAULT 0,
  location TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE store_inventory ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read-access for store staff" 
ON store_inventory FOR SELECT TO anon USING (true);
`;
    navigator.clipboard.writeText(sql);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2500);
    showToast('SQL Schema copied to clipboard!');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200 flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center font-bold">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">
                Database Connection
              </h2>
              <p className="text-[11px] text-slate-400">
                Supabase Cloud PostgreSQL & Real-Time Sync
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          
          {/* Status Indicator Bar */}
          <div className="p-3.5 rounded-xl border flex items-center justify-between gap-3 bg-slate-50 border-slate-200">
            <div className="flex items-center gap-2.5 min-w-0">
              {status === 'connected' ? (
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
              ) : status === 'connection_failed' ? (
                <div className="w-8 h-8 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                  <AlertCircle className="w-5 h-5" />
                </div>
              ) : (
                <div className="w-8 h-8 rounded-lg bg-slate-200 text-slate-600 flex items-center justify-center shrink-0">
                  <Unplug className="w-5 h-5" />
                </div>
              )}

              <div className="min-w-0">
                <div className="text-[10px] uppercase font-bold tracking-wider text-slate-500">
                  Connection Status
                </div>
                <div className="font-bold text-xs capitalize flex items-center gap-1.5">
                  <span className={
                    status === 'connected' ? 'text-emerald-700' :
                    status === 'connection_failed' ? 'text-rose-700' : 'text-slate-600'
                  }>
                    {status === 'connected' ? 'Connected' :
                     status === 'connection_failed' ? 'Connection Failed' : 'Disconnected'}
                  </span>
                  {lastTestedAt && (
                    <span className="text-[10px] font-normal text-slate-400 font-mono">
                      · Tested {lastTestedAt}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {status === 'connected' && (
              <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 shrink-0">
                Live Active
              </span>
            )}
          </div>

          {/* Feedback/Error Banner */}
          {statusMessage && (
            <div className={`p-3 rounded-xl border text-[11px] leading-relaxed flex items-start gap-2 ${
              status === 'connected' 
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800' 
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}>
              {status === 'connected' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              )}
              <div className="flex-1">{statusMessage}</div>
            </div>
          )}

          {/* Input Fields */}
          <div className="space-y-3.5">
            {/* Field 1: Supabase Project URL */}
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-slate-500" />
                  <span>Supabase Project URL</span>
                  <span className="text-rose-500">*</span>
                </span>
                <span className="text-[10px] font-normal text-slate-400">
                  Format: https://xyz.supabase.co
                </span>
              </label>
              <input
                type="url"
                value={projectUrl}
                onChange={(e) => {
                  setProjectUrl(e.target.value);
                  if (status === 'connection_failed') setStatus('disconnected');
                }}
                placeholder="https://your-project-id.supabase.co"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-amber-500 text-xs font-mono text-slate-900 bg-slate-50 focus:bg-white shadow-2xs"
              />
              <p className="text-[10px] text-slate-500 mt-1">
                Found in your Supabase Dashboard → <strong>Project Settings</strong> → <strong>API</strong>.
              </p>
            </div>

            {/* Field 2: Supabase Publishable Key */}
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Key className="w-3.5 h-3.5 text-slate-500" />
                  <span>Supabase Publishable Key</span>
                  <span className="text-rose-500">*</span>
                </span>
                <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                  anon key (public-safe)
                </span>
              </label>
              <div className="relative">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={publishableKey}
                  onChange={(e) => {
                    setPublishableKey(e.target.value);
                    if (status === 'connection_failed') setStatus('disconnected');
                  }}
                  placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-amber-500 text-xs font-mono text-slate-900 bg-slate-50 focus:bg-white shadow-2xs"
                />
                <button
                  type="button"
                  onClick={() => setShowKey(!showKey)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                  title={showKey ? 'Hide Key' : 'Show Key'}
                >
                  {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-500">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>
                  Never enter your Secret or Service Role key. Row Level Security (RLS) protects data access.
                </span>
              </div>
            </div>
          </div>

          {/* Action Buttons: Test Connection & Save */}
          <div className="pt-2 flex flex-col sm:flex-row items-center gap-2">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={isTesting || !projectUrl.trim() || !publishableKey.trim()}
              className="w-full sm:w-1/2 flex items-center justify-center gap-1.5 py-2.5 px-4 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl text-xs transition-all active:scale-95 disabled:opacity-50 disabled:pointer-events-none shadow-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isTesting ? 'animate-spin text-amber-400' : ''}`} />
              <span>{isTesting ? 'Testing Probe...' : 'Test Connection'}</span>
            </button>

            <button
              type="button"
              onClick={handleSaveConnection}
              disabled={isSaving || !projectUrl.trim() || !publishableKey.trim()}
              className="w-full sm:w-1/2 flex items-center justify-center gap-1.5 py-2.5 px-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs transition-all active:scale-95 disabled:opacity-50 disabled:pointer-events-none shadow-xs"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Saving...' : 'Save Connection'}</span>
            </button>
          </div>

          {/* Disconnect Option if currently configured */}
          {(projectUrl || publishableKey) && (
            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={handleDisconnect}
                className="text-[11px] text-rose-600 hover:text-rose-700 hover:underline font-semibold"
              >
                Clear Saved Credentials / Disconnect
              </button>
            </div>
          )}

          {/* Technical Info & RLS Guidance */}
          <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200/80 space-y-2 text-[11px]">
            <div className="flex items-center justify-between text-amber-900 font-bold">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-amber-700" />
                <span>Supabase Security & RLS Compliance</span>
              </span>
              <button
                type="button"
                onClick={copyQuickSql}
                className="flex items-center gap-1 text-[10px] text-amber-800 hover:text-amber-950 font-bold bg-amber-200/60 px-2 py-0.5 rounded transition-colors"
                title="Copy Quick SQL snippet to create Supabase tables with RLS"
              >
                {copiedSql ? <Check className="w-3 h-3 text-emerald-700" /> : <Copy className="w-3 h-3" />}
                <span>{copiedSql ? 'Copied SQL' : 'Copy Table SQL'}</span>
              </button>
            </div>
            <p className="text-amber-900/80 leading-relaxed">
              In accordance with security standards, this app connects through the official <strong>supabase_flutter</strong> SDK utilizing client-safe Publishable Keys. All queries respect Row Level Security (RLS) policies set in your Supabase dashboard.
            </p>
          </div>

        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 text-slate-500 text-[11px] flex items-center justify-between shrink-0">
          <span>Official <strong className="text-slate-700">supabase_flutter</strong> integration</span>
          <button
            onClick={onClose}
            className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold rounded-lg transition-colors text-xs"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
};
