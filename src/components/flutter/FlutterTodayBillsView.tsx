/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { 
  Receipt, 
  Search, 
  ChevronDown, 
  ChevronUp, 
  Clock, 
  User, 
  Phone, 
  CheckCircle2, 
  AlertCircle,
  FileText,
  CreditCard,
  Banknote,
  Smartphone,
  Eye,
  Printer,
  Calendar,
  RotateCcw
} from 'lucide-react';
import { Sale, StoreConfig, Language } from '../../types';
import { FlutterDateRangePicker } from './FlutterDateRangePicker';
import { 
  DateRange, 
  getPresetDateRange, 
  isDateWithinRange, 
  formatDateShort, 
  formatFullDateTime 
} from '../../utils/dateFilter';

interface Props {
  bills: Sale[];
  allSales?: Sale[];
  config: StoreConfig;
  lang?: Language;
  onOpenReceiptModal?: (sale: Sale) => void;
}

export const FlutterTodayBillsView: React.FC<Props> = ({
  bills,
  allSales = [],
  config,
  onOpenReceiptModal
}) => {
  // Source bills: preference given to allSales if provided, else bills
  const salesPool = useMemo(() => {
    return allSales.length > 0 ? allSales : bills;
  }, [allSales, bills]);

  // Date range state (defaults to 'today' so today's bills open by default, with easy 1-tap switch to other periods)
  const [dateRange, setDateRange] = useState<DateRange>(() => getPresetDateRange('today'));
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'cash' | 'credit_khata' | 'online_easypaisa'>('all');
  const [expandedInvoiceId, setExpandedInvoiceId] = useState<string | null>(null);

  const formatRs = (num: number) => `${config.currencySymbol} ${(num || 0).toLocaleString('en-PK')}`;

  // Filter bills by date range first
  const dateFilteredBills = useMemo(() => {
    return salesPool.filter((b) => isDateWithinRange(b.date, dateRange.startDate, dateRange.endDate));
  }, [salesPool, dateRange]);

  // Filter bills by search query and payment method
  const filteredBills = useMemo(() => {
    return dateFilteredBills.filter((b) => {
      const matchesFilter = filterType === 'all' || b.paymentType === filterType;
      const q = search.toLowerCase().trim();
      if (!q) return matchesFilter;

      const matchesSearch = 
        b.invoiceNumber.toLowerCase().includes(q) ||
        b.customerName.toLowerCase().includes(q) ||
        (b.customerPhone && b.customerPhone.includes(q)) ||
        b.items.some(i => i.name.toLowerCase().includes(q));

      return matchesFilter && matchesSearch;
    });
  }, [dateFilteredBills, filterType, search]);

  // Metrics for active date period
  const totalPeriodAmount = dateFilteredBills.reduce((acc, b) => acc + (b.totalAmount || 0), 0);
  const totalPeriodPaid = dateFilteredBills.reduce((acc, b) => acc + (b.amountPaid || 0), 0);
  const totalPeriodDue = dateFilteredBills.reduce((acc, b) => acc + (b.balanceDue || 0), 0);

  const toggleExpand = (id: string) => {
    setExpandedInvoiceId(prev => prev === id ? null : id);
  };

  const getHeaderTitle = () => {
    switch (dateRange.preset) {
      case 'today':
        return "Today's Bills & Invoices";
      case 'yesterday':
        return "Yesterday's Bills & Invoices";
      case 'last_7_days':
        return "Last 7 Days Sales Bills";
      case 'this_month':
        return "This Month's Invoices";
      case 'all_time':
        return "All Sales History & Bills";
      case 'custom':
        return `Bills: ${formatDateShort(dateRange.startDate)} - ${formatDateShort(dateRange.endDate)}`;
      default:
        return "Sales History & Bills";
    }
  };

  return (
    <div className="space-y-4 pb-20 lg:pb-6 animate-in fade-in duration-300">
      
      {/* Date Range Picker Bar */}
      <FlutterDateRangePicker
        range={dateRange}
        onChangeRange={(newRange) => {
          setDateRange(newRange);
          setExpandedInvoiceId(null);
        }}
        showAllTimeOption={true}
        itemCount={dateFilteredBills.length}
        itemName="bills"
      />

      {/* Summary Header Bar for Selected Period */}
      <div className="bg-slate-900 text-white rounded-2xl p-4 shadow-sm border border-slate-800">
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <Receipt className="w-5 h-5 text-amber-400 shrink-0" />
            <h2 className="text-sm font-bold truncate">
              {getHeaderTitle()}
            </h2>
          </div>
          <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-slate-800 text-amber-400 border border-slate-700 shrink-0">
            {dateFilteredBills.length} Bills
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800 text-center">
          <div>
            <span className="text-[10px] text-slate-400 block">Total Billed</span>
            <span className="font-mono text-sm font-bold text-white">{formatRs(totalPeriodAmount)}</span>
          </div>
          <div>
            <span className="text-[10px] text-emerald-400 block">Cash Collected</span>
            <span className="font-mono text-sm font-bold text-emerald-400">{formatRs(totalPeriodPaid)}</span>
          </div>
          <div>
            <span className="text-[10px] text-rose-400 block">Khata / Due</span>
            <span className="font-mono text-sm font-bold text-rose-400">{formatRs(totalPeriodDue)}</span>
          </div>
        </div>
      </div>

      {/* Search Bar & Payment Method Chips */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search bill #, customer name, or item..."
            className="w-full bg-white pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-amber-500 shadow-xs"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 text-xs">
          {[
            { id: 'all', label: 'All Bills' },
            { id: 'cash', label: 'Cash' },
            { id: 'credit_khata', label: 'Khata / Credit' },
            { id: 'online_easypaisa', label: 'Online / Bank' }
          ].map(f => (
            <button
              key={f.id}
              onClick={() => setFilterType(f.id as any)}
              className={`px-3 py-1.5 rounded-lg whitespace-nowrap text-xs font-medium transition-all ${
                filterType === f.id
                  ? 'bg-amber-500 text-slate-950 font-bold shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Bills Accordion List */}
      <div className="space-y-3">
        {filteredBills.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 text-slate-400 space-y-3">
            <Receipt className="w-8 h-8 mx-auto text-slate-300" />
            <div className="space-y-1">
              <p className="text-xs font-bold text-slate-700">
                No bills found for {dateRange.label}
              </p>
              <p className="text-[11px] text-slate-500">
                Try selecting a different date range or resetting search filters
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              {dateRange.preset !== 'today' && (
                <button
                  onClick={() => setDateRange(getPresetDateRange('today'))}
                  className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors"
                >
                  View Today
                </button>
              )}
              {dateRange.preset !== 'all_time' && (
                <button
                  onClick={() => setDateRange(getPresetDateRange('all_time'))}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors"
                >
                  View All Time
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 items-start">
          {filteredBills.map((bill) => {
            const isExpanded = expandedInvoiceId === bill.id;
            const isFullyPaid = bill.balanceDue === 0;

            return (
              <div 
                key={bill.id} 
                className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden transition-all"
              >
                {/* Bill Header Row */}
                <div 
                  onClick={() => toggleExpand(bill.id)}
                  className="p-3.5 flex items-center justify-between cursor-pointer hover:bg-slate-50 active:bg-slate-100 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                      isFullyPaid ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                    }`}>
                      {bill.paymentType === 'cash' ? (
                        <Banknote className="w-5 h-5" />
                      ) : bill.paymentType === 'credit_khata' ? (
                        <User className="w-5 h-5" />
                      ) : (
                        <Smartphone className="w-5 h-5" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-slate-900">{bill.invoiceNumber}</span>
                        <span className="text-[10px] text-slate-400 flex items-center gap-0.5 font-mono">
                          <Clock className="w-3 h-3" />
                          <span>{formatFullDateTime(bill.date)}</span>
                        </span>
                      </div>

                      <div className="text-xs font-semibold text-slate-800 truncate mt-0.5">
                        {bill.customerName}
                      </div>

                      <div className="text-[11px] text-slate-500">
                        {bill.items.length} {bill.items.length === 1 ? 'item' : 'items'} sold
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0 flex items-center gap-2">
                    <div>
                      <div className="font-mono text-sm font-bold text-slate-900">
                        {formatRs(bill.totalAmount)}
                      </div>
                      <div className="text-[10px] font-semibold">
                        {isFullyPaid ? (
                          <span className="text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-sm">
                            Paid
                          </span>
                        ) : (
                          <span className="text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded-sm">
                            Due {formatRs(bill.balanceDue)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-slate-400 p-1">
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </div>
                  </div>
                </div>

                {/* Expanded Line-by-Line Detail */}
                {isExpanded && (
                  <div className="border-t border-slate-100 bg-slate-50/70 p-3.5 space-y-3 animate-in fade-in duration-200">
                    
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 px-1 uppercase tracking-wider">
                      <span>Sold Item Details</span>
                      <span>{bill.items.length} items</span>
                    </div>

                    {/* Items Table / List */}
                    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden divide-y divide-slate-100 shadow-xs">
                      {bill.items.map((item, idx) => (
                        <div key={idx} className="p-2.5 flex items-center justify-between text-xs">
                          <div className="min-w-0 pr-2">
                            <div className="font-semibold text-slate-900 truncate">
                              {item.name}
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                              {item.quantity} {item.unit || 'Pcs'} × {formatRs(item.unitPrice)}
                            </div>
                          </div>

                          <div className="text-right shrink-0 font-mono font-bold text-slate-900">
                            {formatRs(item.total)}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Financial Summary Breakdown */}
                    <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-1.5 text-xs">
                      <div className="flex justify-between text-slate-500 text-[11px]">
                        <span>Subtotal:</span>
                        <span className="font-mono">{formatRs(bill.subtotal)}</span>
                      </div>
                      
                      {bill.discount > 0 && (
                        <div className="flex justify-between text-emerald-600 text-[11px]">
                          <span>Discount:</span>
                          <span className="font-mono">-{formatRs(bill.discount)}</span>
                        </div>
                      )}

                      <div className="flex justify-between font-bold text-slate-900 pt-1 border-t border-slate-100">
                        <span>Total Amount:</span>
                        <span className="font-mono text-sm">{formatRs(bill.totalAmount)}</span>
                      </div>

                      <div className="flex justify-between text-emerald-700 font-medium text-[11px]">
                        <span>Amount Paid:</span>
                        <span className="font-mono">{formatRs(bill.amountPaid)}</span>
                      </div>

                      {bill.balanceDue > 0 && (
                        <div className="flex justify-between text-rose-700 font-bold text-[11px]">
                          <span>Remaining Balance Due:</span>
                          <span className="font-mono">{formatRs(bill.balanceDue)}</span>
                        </div>
                      )}
                    </div>

                    {/* Customer & Receipt actions */}
                    <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
                      <div>
                        {bill.customerPhone && (
                          <span className="flex items-center gap-1 font-mono text-[10px]">
                            <Phone className="w-3 h-3 text-slate-400" />
                            {bill.customerPhone}
                          </span>
                        )}
                      </div>
                      
                      {onOpenReceiptModal && (
                        <button
                          onClick={() => onOpenReceiptModal(bill)}
                          className="flex items-center gap-1 text-xs text-amber-600 hover:text-amber-700 font-bold"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>View Receipt</span>
                        </button>
                      )}
                    </div>

                  </div>
                )}

              </div>
            );
          })}
          </div>
        )}
      </div>

    </div>
  );
};
