import React, { useState } from 'react';
import { 
  Wallet, 
  Truck, 
  Users, 
  Phone, 
  Search, 
  Calendar, 
  ArrowUpRight, 
  ArrowDownLeft, 
  ChevronRight,
  ShieldCheck,
  Building2,
  HardHat,
  Clock
} from 'lucide-react';
import { Supplier, Customer, StoreConfig, Language } from '../../types';

interface Props {
  suppliers: Supplier[];
  customers: Customer[];
  config: StoreConfig;
  lang?: Language;
}

export const FlutterKhataPartiesView: React.FC<Props> = ({
  suppliers,
  customers,
  config
}) => {
  const [activeSegment, setActiveSegment] = useState<'parties' | 'customers'>('parties');
  const [search, setSearch] = useState('');

  const formatRs = (num: number) => `${config.currencySymbol} ${(num || 0).toLocaleString('en-PK')}`;

  const totalPartyPayable = suppliers.reduce((acc, s) => acc + (s.balancePayable || 0), 0);
  const totalCustomerDue = customers.reduce((acc, c) => acc + (c.balanceDue || 0), 0);

  // Filter lists
  const q = search.toLowerCase().trim();
  
  const filteredSuppliers = suppliers.filter(s => {
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.contactPerson.toLowerCase().includes(q) ||
      s.phone.includes(q) ||
      s.category.toLowerCase().includes(q)
    );
  });

  const filteredCustomers = customers.filter(c => {
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.phone.includes(q) ||
      c.type.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4 pb-20 lg:pb-6 animate-in fade-in duration-300">
      
      {/* Top Segmented Controller */}
      <div className="bg-slate-200/80 p-1 rounded-2xl grid grid-cols-2 gap-1">
        <button
          onClick={() => setActiveSegment('parties')}
          className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
            activeSegment === 'parties'
              ? 'bg-white text-rose-800 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Truck className="w-4 h-4 text-rose-600" />
          <span>Party Payable (Suppliers)</span>
        </button>

        <button
          onClick={() => setActiveSegment('customers')}
          className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
            activeSegment === 'customers'
              ? 'bg-white text-amber-800 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Users className="w-4 h-4 text-amber-600" />
          <span>Customer Due (Receivables)</span>
        </button>
      </div>

      {/* Overview Stat Box */}
      {activeSegment === 'parties' ? (
        <div className="bg-rose-900 text-white rounded-2xl p-4 shadow-sm border border-rose-800">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Building2 className="w-5 h-5 text-rose-300" />
              <h2 className="text-sm font-bold">
                Total Party Payable (Wholesale Vendors)
              </h2>
            </div>
            <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-rose-800 text-rose-200 border border-rose-700">
              {suppliers.length} Vendors
            </span>
          </div>

          <div className="text-2xl font-extrabold font-mono text-white mt-1">
            {formatRs(totalPartyPayable)}
          </div>
          <p className="text-[11px] text-rose-200 mt-1">
            Outstanding balance owed by store to manufacturers and distributors
          </p>
        </div>
      ) : (
        <div className="bg-amber-900 text-white rounded-2xl p-4 shadow-sm border border-amber-800">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <HardHat className="w-5 h-5 text-amber-300" />
              <h2 className="text-sm font-bold">
                Total Customer Due (Khata Receivables)
              </h2>
            </div>
            <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-amber-800 text-amber-200 border border-amber-700">
              {customers.length} Accounts
            </span>
          </div>

          <div className="text-2xl font-extrabold font-mono text-white mt-1">
            {formatRs(totalCustomerDue)}
          </div>
          <p className="text-[11px] text-amber-200 mt-1">
            Total credit balance to collect from electricians, builders, and clients
          </p>
        </div>
      )}

      {/* Search Input */}
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={
            activeSegment === 'parties'
              ? 'Search supplier by company or contact name...'
              : 'Search customer or electrician by name or phone...'
          }
          className="w-full bg-white pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-amber-500 shadow-xs"
        />
      </div>

      {/* Segment 1: Party Payables List */}
      {activeSegment === 'parties' && (
        <div>
          {filteredSuppliers.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 text-slate-400 text-xs">
              No suppliers found matching your query
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {filteredSuppliers.map((sup) => (
              <div 
                key={sup.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-sm bg-rose-50 text-rose-700 font-mono">
                        {sup.category}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 mt-1">
                      {sup.name}
                    </h3>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Contact: {sup.contactPerson}
                    </div>
                  </div>

                  <a
                    href={`tel:${sup.phone}`}
                    className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-700 flex items-center justify-center shrink-0 transition-all"
                    title="Call Supplier"
                  >
                    <Phone className="w-4 h-4" />
                  </a>
                </div>

                {/* Financial Ledger for this party */}
                <div className="grid grid-cols-3 gap-2 p-2.5 bg-slate-50 rounded-xl text-center text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 block">Total Bought</span>
                    <span className="font-mono text-xs font-bold text-slate-700 block mt-0.5">
                      {formatRs(sup.totalPurchases)}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-emerald-600 block">Paid</span>
                    <span className="font-mono text-xs font-bold text-emerald-600 block mt-0.5">
                      {formatRs(sup.amountPaid)}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-rose-600 block font-bold">Party Payable</span>
                    <span className="font-mono text-xs font-extrabold text-rose-700 block mt-0.5">
                      {formatRs(sup.balancePayable)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[10px] text-slate-400 px-1">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>Last Payment: {sup.lastPaymentDate}</span>
                  </span>
                  <span className="font-mono">{sup.phone}</span>
                </div>
              </div>
            ))}
            </div>
          )}
        </div>
      )}

      {/* Segment 2: Customer Due (Khata) List */}
      {activeSegment === 'customers' && (
        <div>
          {filteredCustomers.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 text-slate-400 text-xs">
              No customer accounts found
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {filteredCustomers.map((cust) => {
              return (
                <div 
                  key={cust.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-sm capitalize ${
                          cust.type === 'electrician' ? 'bg-amber-100 text-amber-900' : 'bg-blue-100 text-blue-900'
                        }`}>
                          {cust.type}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 mt-1">
                        {cust.name}
                      </h3>
                    </div>

                    <a
                      href={`tel:${cust.phone}`}
                      className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-700 flex items-center justify-center shrink-0 transition-all"
                      title="Call Customer"
                    >
                      <Phone className="w-4 h-4" />
                    </a>
                  </div>

                  {/* Financial Ledger for this customer */}
                  <div className="grid grid-cols-2 gap-2 p-2.5 bg-slate-50 rounded-xl text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 block">Total Purchases</span>
                      <span className="font-mono text-xs font-bold text-slate-700 block mt-0.5">
                        {formatRs(cust.totalPurchases)}
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="text-[10px] text-rose-600 block font-bold">Balance Due</span>
                      <span className="font-mono text-sm font-extrabold text-rose-700 block mt-0.5">
                        {formatRs(cust.balanceDue)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-slate-400 px-1">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      <span>Last Payment: {cust.lastPaymentDate}</span>
                    </span>
                    <span className="font-mono">{cust.phone}</span>
                  </div>
                </div>
              );
            })}
            </div>
          )}
        </div>
      )}

    </div>
  );
};
