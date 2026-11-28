/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  FileText,
  FileDown,
  Eye,
  RefreshCw,
  Plus,
  AlertCircle,
  Database,
  FilePlus2
} from 'lucide-react';
import { AppUser, FlutterTab, PurchaseOrder, StoreConfig } from '../../types';
import { downloadOrderPdf } from '../../utils/orderPdf';
import { OrderDetailModal, OrderStatusLabel } from './OrderDetailModal';

interface Props {
  currentUser: AppUser;
  config: StoreConfig;
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  showToast: (msg: string) => void;
  onNavigateTab: (tab: FlutterTab) => void;
}

export const MyOrdersView: React.FC<Props> = ({
  currentUser,
  config,
  authFetch,
  showToast,
  onNavigateTab
}) => {
  const isAdmin = currentUser.role === 'admin';
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<PurchaseOrder | null>(null);

  const loadMyOrders = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const res = await authFetch('/api/orders/my');
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setErrorMsg(data.message || 'Could not load your orders.');
        return;
      }
      setOrders(data.orders || []);
    } catch {
      setErrorMsg('Network error loading your orders.');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadMyOrders();
  }, [loadMyOrders]);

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
          className="flex-1 min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-slate-900 shadow-xs whitespace-nowrap"
        >
          My Orders
        </button>
        {isAdmin && (
          <button
            type="button"
            onClick={() => onNavigateTab('admin_orders')}
            className="flex-1 min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 whitespace-nowrap"
          >
            All Orders
          </button>
        )}
      </div>

      {/* Header */}
      <div className="bg-slate-900 text-white rounded-2xl p-4 shadow-md border border-slate-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-extrabold text-white truncate">My Orders</h1>
            <p className="text-xs text-slate-300 truncate">
              {orders.length} submitted {orders.length === 1 ? 'order' : 'orders'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('create_order')}
          className="min-h-[42px] px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs flex items-center gap-1.5 shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New Order</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={loadMyOrders}
            className="px-2.5 py-1 bg-rose-100 hover:bg-rose-200 rounded-lg font-bold"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="py-16 text-center bg-white rounded-2xl border border-slate-200 space-y-2">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto text-amber-500" />
          <p className="text-xs text-slate-500">Loading your order history...</p>
        </div>
      ) : orders.length === 0 ? (
        <div className="py-12 px-4 text-center bg-white rounded-2xl border border-slate-200 space-y-3">
          <FileText className="w-8 h-8 text-slate-300 mx-auto" />
          <div>
            <p className="text-sm font-bold text-slate-800">No Orders Submitted Yet</p>
            <p className="text-xs text-slate-500 mt-0.5">
              Create your first purchase order with database or manual items.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('create_order')}
            className="min-h-[42px] px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Create Order</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {orders.map((order) => {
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
                    <div className="text-[11px] text-slate-500 mt-0.5">{formattedDate}</div>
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
                    <span>{dbCount} DB</span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-amber-800 font-medium">
                    <FilePlus2 className="w-3 h-3" />
                    <span>{manualCount} Manual</span>
                  </span>
                </div>

                {order.approvalRemarks && (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-950">
                    <strong>Admin Note:</strong> {order.approvalRemarks}
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setSelectedOrder(order)}
                    className="flex-1 min-h-[40px] px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-900 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>View Details</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      downloadOrderPdf(order, config);
                      showToast(`Downloaded ${order.orderNumber}.pdf`);
                    }}
                    className="flex-1 min-h-[40px] px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5"
                  >
                    <FileDown className="w-3.5 h-3.5 text-amber-400" />
                    <span>Download PDF</span>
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
        isAdmin={false}
        onClose={() => setSelectedOrder(null)}
        showToast={showToast}
      />
    </div>
  );
};
