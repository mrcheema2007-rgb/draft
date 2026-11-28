/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { 
  TrendingUp, 
  ShoppingBag, 
  Package, 
  Truck, 
  Users, 
  AlertTriangle, 
  Receipt, 
  DollarSign, 
  Layers, 
  ChevronRight,
  ArrowUpRight,
  Clock,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Calendar,
  Filter
} from 'lucide-react';
import { ExecutiveMetrics, StoreConfig, Language, FlutterTab, Sale } from '../../types';
import { FlutterDateRangePicker } from './FlutterDateRangePicker';
import { 
  DateRange, 
  getPresetDateRange, 
  isDateWithinRange, 
  formatDateShort, 
  formatFullDateTime 
} from '../../utils/dateFilter';

interface Props {
  metrics: ExecutiveMetrics;
  sales?: Sale[];
  config: StoreConfig;
  lang: Language;
  onNavigateTab: (tab: FlutterTab) => void;
  onOpenReceiptModal?: (sale: Sale) => void;
}

export const FlutterDashboardView: React.FC<Props> = ({
  metrics,
  sales = [],
  config,
  onNavigateTab,
  onOpenReceiptModal
}) => {
  // Date range filter state (defaults to 'today')
  const [dateRange, setDateRange] = useState<DateRange>(() => getPresetDateRange('today'));

  // Format currency
  const formatRs = (num: number) => {
    return `${config.currencySymbol} ${(num || 0).toLocaleString('en-PK')}`;
  };

  // Filter sales for the selected date range
  const periodSales = useMemo(() => {
    const list = sales && sales.length > 0 ? sales : metrics.todayBills || [];
    return list.filter((s) => isDateWithinRange(s.date, dateRange.startDate, dateRange.endDate));
  }, [sales, metrics.todayBills, dateRange]);

  // Compute period metrics
  const periodRevenue = useMemo(() => {
    if (dateRange.preset === 'today' && periodSales.length === 0 && metrics.todayRevenue > 0) {
      return metrics.todayRevenue;
    }
    return periodSales.reduce((acc, s) => acc + (s.totalAmount || 0), 0);
  }, [periodSales, dateRange.preset, metrics.todayRevenue]);

  const periodProfit = useMemo(() => {
    if (dateRange.preset === 'today' && periodSales.length === 0 && metrics.todayProfit > 0) {
      return metrics.todayProfit;
    }
    return periodSales.reduce((acc, s) => acc + (s.profit || 0), 0);
  }, [periodSales, dateRange.preset, metrics.todayProfit]);

  const periodBillsCount = periodSales.length > 0 
    ? periodSales.length 
    : (dateRange.preset === 'today' ? metrics.todayBillsCount : 0);

  const periodBilled = periodRevenue;
  const periodPaid = periodSales.reduce((acc, s) => acc + (s.amountPaid || 0), 0);
  const periodUnpaid = periodSales.reduce((acc, s) => acc + (s.balanceDue || 0), 0);
  const paidPercent = periodBilled > 0
    ? Math.min(100, Math.max(0, Math.round((periodPaid / periodBilled) * 100)))
    : 100;
  const avgBillValue = periodBillsCount > 0 ? Math.round(periodRevenue / periodBillsCount) : 0;

  // Title for the top banner card based on period
  const getBannerTitle = () => {
    switch (dateRange.preset) {
      case 'today':
        return "Today's Total Sale";
      case 'yesterday':
        return "Yesterday's Total Sale";
      case 'last_7_days':
        return "Last 7 Days Sales";
      case 'this_month':
        return "This Month's Sales";
      case 'all_time':
        return "All-Time Total Sales";
      case 'custom':
        return `Sales: ${formatDateShort(dateRange.startDate)} - ${formatDateShort(dateRange.endDate)}`;
      default:
        return "Period Total Sale";
    }
  };

  return (
    <div className="space-y-4 pb-20 lg:pb-6 animate-in fade-in duration-300">
      
      {/* Date Range Picker Widget */}
      <FlutterDateRangePicker
        range={dateRange}
        onChangeRange={setDateRange}
        showAllTimeOption={true}
        itemCount={periodBillsCount}
        itemName="bills"
      />

      {/* Top Banner Card: Dynamic Period Sale Highlight */}
      <div className="relative overflow-hidden bg-gradient-to-br from-slate-900 via-slate-800 to-amber-950 text-white rounded-3xl p-5 shadow-lg border border-slate-800">
        <div className="absolute top-0 right-0 -mt-6 -mr-6 w-32 h-32 rounded-full bg-amber-500/10 blur-2xl pointer-events-none" />
        
        <div className="relative z-10 flex items-start justify-between">
          <div>
            <div className="flex items-center gap-1.5 text-amber-400 text-xs font-semibold uppercase tracking-wider">
              <span className={`w-2 h-2 rounded-full ${dateRange.preset === 'today' ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
              <span>{getBannerTitle()}</span>
            </div>
            <div className="text-3xl font-extrabold text-white mt-1.5 font-mono tracking-tight">
              {formatRs(periodRevenue)}
            </div>
            <div className="flex items-center gap-2 mt-2 text-xs text-slate-300 flex-wrap">
              <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-amber-300 font-mono">
                {periodBillsCount} {periodBillsCount === 1 ? 'bill' : 'bills'} issued
              </span>
              <span>·</span>
              <span className="text-emerald-400 font-medium">
                Est. Profit: {formatRs(periodProfit)}
              </span>
              {avgBillValue > 0 && (
                <>
                  <span>·</span>
                  <span className="text-slate-400 font-mono text-[11px]">
                    Avg: {formatRs(avgBillValue)}
                  </span>
                </>
              )}
            </div>
          </div>

          <button
            onClick={() => onNavigateTab('today_bills')}
            className="flex items-center gap-1 px-3 py-1.5 bg-amber-500 hover:bg-amber-400 active:scale-95 text-slate-950 rounded-xl font-bold text-xs shadow-md transition-all shrink-0 mt-1"
          >
            <span>View Bills</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Quick status bar */}
        <div className="mt-4 pt-3.5 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-300">
          <div className="flex items-center gap-1 truncate max-w-[240px]">
            <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="text-slate-400">Latest:</span>
            <span className="font-mono text-slate-100 font-medium truncate">
              {periodSales[0]?.invoiceNumber || (dateRange.preset === 'today' && metrics.todayBills?.[0]?.invoiceNumber) || 'No bills in period'}
            </span>
          </div>
          <span className="text-slate-400 font-mono text-[10px] shrink-0">
            {dateRange.preset === 'today'
              ? new Date().toLocaleDateString('en-PK', { weekday: 'short', day: 'numeric', month: 'short' })
              : `${formatDateShort(dateRange.startDate)} - ${formatDateShort(dateRange.endDate)}`}
          </span>
        </div>
      </div>

      {/* Grid of Key Executive KPIs (Total Sale, Total Purchase, Party Payable, Customer Due) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        
        {/* Total Sale (All time Store Total) */}
        <div 
          onClick={() => onNavigateTab('today_bills')}
          className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs hover:border-amber-300 active:scale-[0.98] transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold text-slate-700">Total Store Sale</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-lg font-bold text-slate-900 font-mono">
            {formatRs(metrics.totalSalesRevenue)}
          </div>
          <div className="text-[11px] text-emerald-600 font-medium mt-1">
            {metrics.invoicesStats?.count || sales.length || 0} total invoices
          </div>
        </div>

        {/* Total Purchase */}
        <div 
          onClick={() => onNavigateTab('khata_parties')}
          className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs hover:border-amber-300 active:scale-[0.98] transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold text-slate-700">Total Purchases</span>
            <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" />
            </div>
          </div>
          <div className="text-lg font-bold text-slate-900 font-mono">
            {formatRs(metrics.totalPurchasesValue)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {metrics.purchases?.length || 0} vendor purchase bills
          </div>
        </div>

        {/* Party Payable */}
        <div 
          onClick={() => onNavigateTab('khata_parties')}
          className="bg-white p-4 rounded-2xl border border-rose-200/80 bg-rose-50/20 shadow-xs hover:border-rose-300 active:scale-[0.98] transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold text-rose-900">Party Payable</span>
            <div className="w-7 h-7 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center">
              <Truck className="w-4 h-4" />
            </div>
          </div>
          <div className="text-lg font-bold text-rose-700 font-mono">
            {formatRs(metrics.totalPartyPayable)}
          </div>
          <div className="text-[11px] text-rose-600 font-medium mt-1">
            {metrics.suppliers?.length || 0} suppliers owed
          </div>
        </div>

        {/* Customer Due */}
        <div 
          onClick={() => onNavigateTab('khata_parties')}
          className="bg-white p-4 rounded-2xl border border-amber-200/80 bg-amber-50/20 shadow-xs hover:border-amber-300 active:scale-[0.98] transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold text-amber-900">Customer Due</span>
            <div className="w-7 h-7 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-lg font-bold text-amber-700 font-mono">
            {formatRs(metrics.totalCustomerDue)}
          </div>
          <div className="text-[11px] text-amber-700 font-medium mt-1">
            Khata receivables pending
          </div>
        </div>

      </div>

      {/* Stock Value & Invoices Breakdown (Side-by-side on Desktop) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Total Stock Value Card (Cost vs Retail Value) */}
      <div 
        onClick={() => onNavigateTab('current_stock')}
        className="bg-white p-4.5 rounded-2xl border border-slate-200/90 shadow-xs active:scale-[0.99] transition-all cursor-pointer"
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Package className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-xs font-bold text-slate-900">
                Total Stock Value
              </h2>
              <p className="text-[11px] text-slate-500">
                {(metrics.totalStockItems || 0).toLocaleString()} total units in store inventory
              </p>
            </div>
          </div>
          <span className="text-xs font-bold text-indigo-600 flex items-center">
            View Stock
            <ChevronRight className="w-4 h-4" />
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
          <div>
            <span className="text-[11px] text-slate-500 block mb-0.5">
              Wholesale Cost Value
            </span>
            <span className="text-base font-bold text-slate-900 font-mono">
              {formatRs(metrics.totalStockCostValue)}
            </span>
          </div>

          <div>
            <span className="text-[11px] text-slate-500 block mb-0.5">
              Store Retail Value
            </span>
            <span className="text-base font-bold text-emerald-700 font-mono">
              {formatRs(metrics.totalStockRetailValue)}
            </span>
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500 px-1">
          <span>Potential Gross Margin:</span>
          <span className="font-bold text-emerald-600 font-mono">
            +{formatRs(metrics.potentialProfit)}
          </span>
        </div>
      </div>

      {/* Invoices Billed vs Paid Breakdown (Filtered by selected Date Range) */}
      <div className="bg-white p-4.5 rounded-2xl border border-slate-200/90 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Receipt className="w-4.5 h-4.5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-xs font-bold text-slate-900">
                  Invoices Billed vs Paid
                </h2>
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 font-medium">
                  {dateRange.label}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                {paidPercent}% collected in cash
              </p>
            </div>
          </div>
          <span className="text-xs font-bold font-mono text-slate-700">
            {formatRs(periodBilled)}
          </span>
        </div>

        {/* Progress Bar */}
        <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden flex">
          <div 
            className="bg-emerald-500 h-full transition-all duration-500"
            style={{ width: `${paidPercent}%` }}
            title={`Paid: ${paidPercent}%`}
          />
          <div 
            className="bg-rose-400 h-full transition-all duration-500"
            style={{ width: `${100 - paidPercent}%` }}
            title={`Unpaid: ${100 - paidPercent}%`}
          />
        </div>

        <div className="grid grid-cols-3 gap-2 mt-3 pt-2 text-center text-xs border-t border-slate-100">
          <div>
            <span className="text-[10px] text-slate-400 block">Total Billed</span>
            <span className="font-bold text-slate-900 font-mono text-xs">{formatRs(periodBilled)}</span>
          </div>
          <div>
            <span className="text-[10px] text-emerald-600 block">Total Paid</span>
            <span className="font-bold text-emerald-600 font-mono text-xs">{formatRs(periodPaid)}</span>
          </div>
          <div>
            <span className="text-[10px] text-rose-600 block">Balance Due</span>
            <span className="font-bold text-rose-600 font-mono text-xs">{formatRs(periodUnpaid)}</span>
          </div>
        </div>
      </div>
      </div>

      {/* Low Stock Quick Alert */}
      {metrics.lowStockCount > 0 && (
        <div 
          onClick={() => onNavigateTab('low_stock')}
          className="bg-amber-500/10 border border-amber-300 rounded-2xl p-4 flex items-center justify-between active:scale-[0.99] transition-all cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0 font-bold">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-950">
                {metrics.lowStockCount} Items Low in Stock!
              </div>
              <p className="text-[11px] text-slate-600">
                Tap to view items below reorder threshold
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 bg-amber-500 text-slate-950 rounded-lg text-xs font-bold shrink-0">
            View Alerts
          </span>
        </div>
      )}

      {/* Issued Bills Preview for Selected Period */}
      <div className="bg-white p-4.5 rounded-2xl border border-slate-200/90 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <Receipt className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-xs font-bold text-slate-900">
                  Issued Bills ({dateRange.label})
                </h2>
              </div>
              <p className="text-[11px] text-slate-500">
                {periodBillsCount} {periodBillsCount === 1 ? 'invoice' : 'invoices'} found in this period
              </p>
            </div>
          </div>

          <button
            onClick={() => onNavigateTab('today_bills')}
            className="text-xs font-bold text-amber-600 hover:text-amber-700 flex items-center gap-0.5"
          >
            <span>View All</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {periodSales.length > 0 ? (
          <div className="divide-y divide-slate-100">
            {periodSales.slice(0, 4).map((bill) => (
              <div 
                key={bill.id}
                onClick={() => onOpenReceiptModal ? onOpenReceiptModal(bill) : onNavigateTab('today_bills')}
                className="py-2.5 flex items-center justify-between hover:bg-slate-50 active:bg-slate-100 transition-colors cursor-pointer rounded-lg px-1"
              >
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-xs font-bold text-slate-900">{bill.invoiceNumber}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded-sm bg-slate-100 text-slate-600 font-medium">
                      {bill.paymentType === 'cash' ? 'Cash' : bill.paymentType === 'credit_khata' ? 'Khata' : 'Online'}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {formatDateShort(bill.date)}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 truncate max-w-[200px]">
                    {bill.customerName} · {bill.items?.length || 0} items
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="font-mono text-xs font-bold text-slate-900">
                    {formatRs(bill.totalAmount)}
                  </div>
                  <div className="text-[10px] font-medium">
                    {bill.balanceDue === 0 ? (
                      <span className="text-emerald-600">Fully Paid</span>
                    ) : (
                      <span className="text-rose-600">Due: {formatRs(bill.balanceDue)}</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-6 text-center text-slate-400 text-xs space-y-2">
            <p>No bills found for the period: <strong>{dateRange.label}</strong></p>
            {dateRange.preset !== 'today' && (
              <button
                onClick={() => setDateRange(getPresetDateRange('today'))}
                className="text-amber-600 font-bold hover:underline text-xs"
              >
                Switch back to Today
              </button>
            )}
          </div>
        )}
      </div>

    </div>
  );
};
