/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ClipboardCheck,
  Search,
  Eye,
  FileDown,
  CheckCircle2,
  XCircle,
  RefreshCw,
  AlertCircle,
  Database,
  FilePlus2,
  User
} from 'lucide-react';
import {
  FlutterTab,
  PurchaseOrder,
  PurchaseOrderStatus,
  StoreConfig
} from '../../types';
import { downloadOrderPdf } from '../../utils/orderPdf';
import { OrderDetailModal, OrderStatusLabel } from './OrderDetailModal';

interface Props {
  config: StoreConfig;
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  showToast: (msg: string) => void;
  onNavigateTab: (tab: FlutterTab) => void;
}

const FILTER_OPTIONS: ('All' | PurchaseOrderStatus)[] = [
  'All',
  'Pending',
  'Approved',
  'Rejected',
  'Processing',
  'Completed'
];

export const AdminOrderManagementView: React.FC<Props> = ({
  config,
  authFetch,
  showToast,
  onNavigateTab
}) => {
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'All' | PurchaseOrderStatus>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<PurchaseOrder | null>(null);

  const loadAllOrders = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const res = await authFetch('/api/orders');
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setErrorMsg(data.message || 'Failed to load orders.');
        return;
      }
      setOrders(data.orders || []);
    } catch {
      setErrorMsg('Network error loading orders.');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadAllOrders();
  }, [loadAllOrders]);

  const handleUpdateOrderStatus = async (
    orderId: string,
    status: PurchaseOrderStatus,
    approvalRemarks: string
  ) => {
    const res = await authFetch(`/api/orders/${orderId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, approvalRemarks })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success || !data.order) {
      showToast(data.message || 'Could not update order status.');
      return;
    }

    setOrders((prev) => prev.map((o) => (o.id === orderId ? data.order : o)));
    if (selectedOrder?.id === orderId) {
      setSelectedOrder(data.order);
    }
    showToast(data.message || `Order updated to ${status}`);
  };

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'All' && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.requestedByName.toLowerCase().includes(q) ||
        o.requestedByUsername.toLowerCase().includes(q) ||
        o.items.some((it) => it.itemName.toLowerCase().includes(q))
      );
    });
  }, [orders, statusFilter, searchQuery]);

  const pendingCount = orders.filter((o) => o.status === 'Pending').length;

  return (
    <div className="space-y-4 pb-24 lg:pb-6 animate-in fade-in duration-200">
      {/* Quick Sub-navigation inside Orders */}
      <div className="bg-slate-200/80 p-1 rounded-xl flex items-center gap-1">
        <button
          type="button"
          onClick={() => onNavigateTab('create_order')}
          className="flex-1 min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 whitespace-nowrap"
        >
          Create Order
        </button>
        <button
          type="button"
          onClick={() => onNavigateTab('my_orders')}
          className="flex-1 min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 whitespace-nowrap"
        >
          My Orders
        </button>
        <button
          type="button"
          onClick={() => onNavigateTab('admin_orders')}
          className="flex-1 min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-slate-900 shadow-xs whitespace-nowrap"
        >
          All Orders
        </button>
      </div>

      {/* Header */}
      <div className="bg-slate-900 text-white rounded-2xl p-4 shadow-md border border-slate-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-extrabold text-white truncate">
              Order Management
            </h1>
            <p className="text-xs text-slate-300">
              {orders.length} total · {pendingCount} Pending approval
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadAllOrders}
          className="min-h-[42px] px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-amber-400' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Search & Status Filter */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by order number, staff name, or item..."
            className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-amber-500 text-xs text-slate-900"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setStatusFilter(opt)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                statusFilter === opt
                  ? 'bg-slate-900 text-white font-bold'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={loadAllOrders}
            className="px-2.5 py-1 bg-rose-100 rounded-lg font-bold"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="py-16 text-center bg-white rounded-2xl border border-slate-200 space-y-2">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto text-amber-500" />
          <p className="text-xs text-slate-500">Loading submitted orders...</p>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="py-12 px-4 text-center bg-white rounded-2xl border border-slate-200 space-y-2">
          <ClipboardCheck className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">No Matching Orders</p>
          <p className="text-xs text-slate-500">
            No purchase orders match the current filter.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 items-start">
          {filteredOrders.map((order) => {
            const dbCount = order.items.filter((i) => i.itemSource === 'database').length;
            const manualCount = order.items.filter((i) => i.itemSource === 'manual').length;
            const formattedDate = new Date(order.orderDate).toLocaleString('en-PK', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit'
            });

            return (
              <div
                key={order.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-mono text-sm font-extrabold text-slate-900">
                      {order.orderNumber}
                    </div>
                    <div className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap mt-0.5">
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                        <User className="w-3 h-3" />
                        {order.requestedByName}
                      </span>
                      <span>·</span>
                      <span>{formattedDate}</span>
                    </div>
                  </div>
                  <OrderStatusLabel status={order.status} />
                </div>

                <div className="flex items-center gap-3 flex-wrap text-xs text-slate-700 pt-2 border-t border-slate-100">
                  <span className="font-mono tabular-nums">
                    <strong>{order.totalItems}</strong> items ·{' '}
                    <strong>{order.totalQuantity}</strong> total qty
                  </span>
                  <span aria-hidden="true" className="text-slate-300">|</span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-sky-800 font-medium">
                    <Database className="w-3 h-3" />
                    <span>{dbCount} Database</span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-amber-800 font-medium">
                    <FilePlus2 className="w-3 h-3" />
                    <span>{manualCount} Manual</span>
                  </span>
                </div>

                {/* Quick Items Preview */}
                <div className="text-[11px] text-slate-600 bg-slate-50 rounded-xl p-2.5 border border-slate-100 space-y-1">
                  {order.items.slice(0, 3).map((it, i) => (
                    <div key={it.id || i} className="flex items-center justify-between gap-2">
                      <span className="truncate">
                        {it.itemName}{' '}
                        <span
                          className={
                            it.itemSource === 'manual'
                              ? 'text-amber-700 font-semibold'
                              : 'text-sky-700 font-semibold'
                          }
                        >
                          ({it.itemSource === 'manual' ? 'Manual' : 'Database'})
                        </span>
                      </span>
                      <span className="font-mono tabular-nums font-bold text-slate-900 shrink-0">
                        {it.quantity} {it.unit}
                      </span>
                    </div>
                  ))}
                  {order.items.length > 3 && (
                    <div className="text-[10px] text-slate-500 font-medium">
                      +{order.items.length - 3} more item(s)...
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {order.status === 'Pending' && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateOrderStatus(order.id, 'Approved', order.approvalRemarks || '')
                        }
                        className="min-h-[40px] px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateOrderStatus(order.id, 'Rejected', order.approvalRemarks || '')
                        }
                        className="min-h-[40px] px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => setSelectedOrder(order)}
                    className="flex-1 min-h-[40px] px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-900 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Review & Status</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      downloadOrderPdf(order, config);
                      showToast(`Downloaded ${order.orderNumber}.pdf`);
                    }}
                    className="min-h-[40px] px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5"
                  >
                    <FileDown className="w-3.5 h-3.5 text-amber-400" />
                    <span>PDF</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <OrderDetailModal
        order={selectedOrder}
        config={config}
        isAdmin={true}
        onClose={() => setSelectedOrder(null)}
        onUpdateStatus={handleUpdateOrderStatus}
        showToast={showToast}
      />
    </div>
  );
};
