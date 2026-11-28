/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  FileDown,
  Printer,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  PackageCheck,
  Database,
  FilePlus2,
  Loader2,
  User
} from 'lucide-react';
import { PurchaseOrder, PurchaseOrderStatus, StoreConfig } from '../../types';
import { downloadOrderPdf, printOrderPdf } from '../../utils/orderPdf';

export function OrderStatusLabel({ status }: { status: PurchaseOrderStatus }) {
  switch (status) {
    case 'Approved':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>Approved</span>
        </span>
      );
    case 'Rejected':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700">
          <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
          <span>Rejected</span>
        </span>
      );
    case 'Processing':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-bold text-sky-700">
          <RefreshCw className="w-3.5 h-3.5 text-sky-600 shrink-0" />
          <span>Processing</span>
        </span>
      );
    case 'Completed':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-bold text-indigo-700">
          <PackageCheck className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
          <span>Completed</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-800">
          <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span>Pending</span>
        </span>
      );
  }
}

interface Props {
  order: PurchaseOrder | null;
  config: StoreConfig;
  isAdmin: boolean;
  onClose: () => void;
  onUpdateStatus?: (
    orderId: string,
    status: PurchaseOrderStatus,
    approvalRemarks: string
  ) => Promise<void>;
  showToast: (msg: string) => void;
}

const ALL_STATUSES: PurchaseOrderStatus[] = [
  'Pending',
  'Approved',
  'Rejected',
  'Processing',
  'Completed'
];

export const OrderDetailModal: React.FC<Props> = ({
  order,
  config,
  isAdmin,
  onClose,
  onUpdateStatus,
  showToast
}) => {
  const [selectedStatus, setSelectedStatus] = useState<PurchaseOrderStatus>('Pending');
  const [approvalRemarks, setApprovalRemarks] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);

  useEffect(() => {
    if (order) {
      setSelectedStatus(order.status);
      setApprovalRemarks(order.approvalRemarks || '');
    }
  }, [order]);

  if (!order) return null;

  const formattedDate = new Date(order.orderDate).toLocaleString('en-PK', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });

  const handleStatusSave = async (targetStatus: PurchaseOrderStatus) => {
    if (!onUpdateStatus) return;
    setIsUpdating(true);
    try {
      await onUpdateStatus(order.id, targetStatus, approvalRemarks);
      setSelectedStatus(targetStatus);
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-white font-mono truncate">
              {order.orderNumber}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5 truncate">
              {formattedDate} · Requested by {order.requestedByName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
            aria-label="Close Order Details"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs">
          {/* Metadata Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 bg-slate-50 rounded-xl border border-slate-200">
            <div>
              <span className="text-[11px] text-slate-500 block">Status</span>
              <div className="mt-0.5">
                <OrderStatusLabel status={order.status} />
              </div>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">Requested By</span>
              <span className="font-bold text-slate-900 flex items-center gap-1 mt-0.5 truncate">
                <User className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span className="truncate">{order.requestedByName}</span>
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">Total Items</span>
              <span className="font-bold font-mono tabular-nums text-slate-900 text-sm mt-0.5 block">
                {order.totalItems}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">Total Qty</span>
              <span className="font-bold font-mono tabular-nums text-slate-900 text-sm mt-0.5 block">
                {order.totalQuantity}
              </span>
            </div>
          </div>

          {/* General Remarks */}
          {order.generalRemarks && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[11px] font-bold text-slate-600 mb-1">General Remarks</div>
              <p className="text-xs text-slate-800 leading-relaxed">{order.generalRemarks}</p>
            </div>
          )}

          {/* Items Table */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-900 text-white text-[11px]">
                    <th className="py-2.5 px-3 font-semibold">#</th>
                    <th className="py-2.5 px-3 font-semibold">Item Name</th>
                    <th className="py-2.5 px-3 font-semibold">Source</th>
                    <th className="py-2.5 px-3 font-semibold">Unit</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Quantity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {order.items.map((item, idx) => (
                    <tr key={item.id || idx} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{item.itemName}</div>
                        {item.sku && (
                          <div className="text-[11px] font-mono text-slate-500">SKU: {item.sku}</div>
                        )}
                        {item.remarks && (
                          <div className="text-[11px] text-slate-600 mt-0.5">
                            Note: {item.remarks}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {item.itemSource === 'manual' ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800">
                            <FilePlus2 className="w-3.5 h-3.5 text-amber-600" />
                            <span>Manual</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-800">
                            <Database className="w-3.5 h-3.5 text-sky-600" />
                            <span>Database</span>
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                        {item.unit || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-900">
                        {item.quantity}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Existing Approval Remarks (shown to creator when reviewed) */}
          {!isAdmin && order.approvalRemarks && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
              <div className="text-[11px] font-bold text-amber-900 mb-0.5">
                Admin Remarks {order.approvedByName ? `(${order.approvedByName})` : ''}
              </div>
              <p className="text-xs text-amber-950">{order.approvalRemarks}</p>
            </div>
          )}

          {/* Admin Review Controls */}
          {isAdmin && onUpdateStatus && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-900">
                  Admin Review & Status Control
                </h3>
                {order.approvedByName && (
                  <span className="text-[11px] text-slate-500">
                    Last updated by {order.approvedByName}
                  </span>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Approval Remarks (Optional)
                </label>
                <textarea
                  rows={2}
                  value={approvalRemarks}
                  onChange={(e) => setApprovalRemarks(e.target.value)}
                  placeholder="Add notes for staff or supplier..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white focus:outline-hidden focus:ring-2 focus:ring-amber-500 text-xs text-slate-900"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={() => handleStatusSave('Approved')}
                  className="min-h-[42px] px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Approve</span>
                </button>

                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={() => handleStatusSave('Rejected')}
                  className="min-h-[42px] px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <XCircle className="w-4 h-4" />
                  <span>Reject</span>
                </button>

                <div className="flex items-center gap-2 ml-auto">
                  <select
                    value={selectedStatus}
                    onChange={(e) => setSelectedStatus(e.target.value as PurchaseOrderStatus)}
                    className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                  >
                    {ALL_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    disabled={isUpdating}
                    onClick={() => handleStatusSave(selectedStatus)}
                    className="min-h-[42px] px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {isUpdating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                    <span>Update</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions: Download PDF & Print PDF */}
        <div className="px-4 sm:px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                downloadOrderPdf(order, config);
                showToast(`Downloaded ${order.orderNumber}.pdf`);
              }}
              className="min-h-[44px] px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-xs transition-all"
            >
              <FileDown className="w-4 h-4" />
              <span>Download PDF</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const ok = printOrderPdf(order, config);
                if (!ok) showToast('Unable to start print dialog. Try Download PDF.');
              }}
              className="min-h-[44px] px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 transition-all"
            >
              <Printer className="w-4 h-4" />
              <span>Print</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold rounded-xl text-xs"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
