import React, { useEffect, useMemo, useState } from 'react';
import { Database, RefreshCw, Search, ChevronLeft, ChevronRight } from 'lucide-react';

type Props = { authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response> };
export const AccessTablesView: React.FC<Props> = ({ authFetch }) => {
  const [tables, setTables] = useState<{name:string;count:number}[]>([]);
  const [selected, setSelected] = useState('');
  const [rows, setRows] = useState<Record<string,unknown>[]>([]);
  const [page, setPage] = useState(0);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const loadTables = async () => { setBusy(true); setError(''); try { const r=await authFetch('/api/access-tables'); const j=await r.json(); if(!r.ok||!j.success) throw new Error(j.message||'Could not load Access tables'); setTables(j.tables||[]); if(!selected&&j.tables?.length) setSelected(j.tables[0].name); } catch(e:any){setError(e.message||'Load failed');} finally{setBusy(false);} };
  useEffect(()=>{loadTables();},[]);
  useEffect(()=>{if(!selected)return; let live=true; setBusy(true); authFetch(`/api/access-tables/${encodeURIComponent(selected)}?page=${page}&pageSize=100`).then(async r=>{const j=await r.json();if(!r.ok||!j.success)throw new Error(j.message||'Could not load rows');if(live)setRows(j.rows||[]);}).catch(e=>{if(live)setError(e.message||'Load failed');}).finally(()=>{if(live)setBusy(false);});return()=>{live=false;};},[selected,page]);
  const columns = useMemo(()=>Array.from(new Set(rows.flatMap(r=>Object.keys(r)))).filter(k=>k!=='id').slice(0,12),[rows]);
  const visible = rows.filter(r=>!query||JSON.stringify(r).toLowerCase().includes(query.toLowerCase()));
  return <div className="space-y-4">
    <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-bold text-slate-900 flex items-center gap-2"><Database className="w-5 h-5 text-amber-500"/> Access Database Tables</h2><p className="text-xs text-slate-500 mt-1">Read-only mirror of tables synchronized from the shop computer</p></div><button onClick={loadTables} className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold flex items-center gap-2"><RefreshCw className="w-4 h-4"/> Refresh</button></div>
    {error&&<div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-sm">{error}</div>}
    <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-4">
      <aside className="bg-white rounded-2xl border border-slate-200 p-3 max-h-[65vh] overflow-auto"><p className="text-[10px] uppercase font-bold tracking-wider text-slate-400 px-2 pb-2">Tables ({tables.length})</p>{tables.map(t=><button key={t.name} onClick={()=>{setSelected(t.name);setPage(0);}} className={`w-full flex justify-between items-center text-left px-3 py-2 rounded-lg text-xs mb-1 ${selected===t.name?'bg-amber-50 text-amber-800 font-bold':'hover:bg-slate-50 text-slate-700'}`}><span>{t.name}</span><span className="text-slate-400">{t.count}</span></button>)}</aside>
      <section className="bg-white rounded-2xl border border-slate-200 min-w-0 overflow-hidden"><div className="p-3 border-b border-slate-100 flex flex-wrap gap-2 items-center justify-between"><div className="font-bold text-sm">{selected||'Select a table'}</div><div className="relative"><Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search loaded rows" className="pl-8 pr-3 py-2 border border-slate-200 rounded-lg text-xs w-56 max-w-full"/></div></div>
      <div className="overflow-auto max-h-[55vh]">{busy?<div className="p-10 text-center text-sm text-slate-400">Loading…</div>:<table className="min-w-full text-xs"><thead className="bg-slate-50 sticky top-0"><tr>{columns.map(c=><th key={c} className="text-left px-3 py-2 font-bold text-slate-500 whitespace-nowrap">{c}</th>)}</tr></thead><tbody>{visible.map((r,i)=><tr key={String(r.id||i)} className="border-t border-slate-100">{columns.map(c=><td key={c} className="px-3 py-2 text-slate-700 whitespace-nowrap max-w-64 truncate">{typeof r[c]==='object'?JSON.stringify(r[c]):String(r[c]??'')}</td>)}</tr>)}</tbody></table>}</div>
      <div className="p-3 border-t border-slate-100 flex items-center justify-between"><span className="text-[11px] text-slate-400">Page {page+1} · 100 rows per page · read only</span><div className="flex gap-2"><button disabled={page===0||busy} onClick={()=>setPage(p=>p-1)} className="p-2 border rounded-lg disabled:opacity-30"><ChevronLeft className="w-4 h-4"/></button><button disabled={rows.length<100||busy} onClick={()=>setPage(p=>p+1)} className="p-2 border rounded-lg disabled:opacity-30"><ChevronRight className="w-4 h-4"/></button></div></div>
      </section>
    </div>
    <p className="text-[11px] text-slate-500">Passwords and secret fields from the legacy Fees table are intentionally excluded from synchronization. Create login credentials through User Management.</p>
  </div>;
};
