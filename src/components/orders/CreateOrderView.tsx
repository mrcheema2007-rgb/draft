/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  ClipboardList,
  Search,
  Plus,
  Trash2,
  Database,
  FilePlus2,
  FileDown,
  Printer,
  Send,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ChevronDown,
  Clock,
  User,
  Hash,
  X
} from 'lucide-react';
import {
  AppUser,
  FlutterTab,
  PurchaseOrder,
  PurchaseOrderItem,
  StoreConfig
} from '../../types';
import { downloadOrderPdf, printOrderPdf } from '../../utils/orderPdf';

interface OrderableProduct {
  id: string;
  accessId?: string;
  sku: string;
  name: string;
  category: string;
  brand: string;
  unit: string;
  quantity: number;
  location?: string;
}

interface Props {
  currentUser: AppUser;
  config: StoreConfig;
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  showToast: (msg: string) => void;
  onNavigateTab: (tab: FlutterTab) => void;
}

export const CreateOrderView: React.FC<Props> = ({
  currentUser,
  config,
  authFetch,
  showToast,
  onNavigateTab
}) => {
  const isAdmin = currentUser.role === 'admin';

  // Order header metadata
  const [orderNumber, setOrderNumber] = useState<string>('');
  const [companyName, setCompanyName] = useState<string>('');
  const [orderDate, setOrderDate] = useState<string>(() => new Date().toISOString());

  // Database products state
  const [products, setProducts] = useState<OrderableProduct[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productSearch, setProductSearch] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<OrderableProduct | null>(null);
  const [dbItemQty, setDbItemQty] = useState<string>('1');
  const [dbItemRemarks, setDbItemRemarks] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Manual item form state
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualUnit, setManualUnit] = useState('');
  const [manualQty, setManualQty] = useState('1');
  const [manualRemarks, setManualRemarks] = useState('');
  const [manualFormError, setManualFormError] = useState<string | null>(null);

  // Order items & submission state
  const [items, setItems] = useState<PurchaseOrderItem[]>([]);
  const [generalRemarks, setGeneralRemarks] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedOrder, setSubmittedOrder] = useState<PurchaseOrder | null>(null);

  const loadOrderSetupData = useCallback(async () => {
    try {
      setLoadingProducts(true);
      const prodRes = await authFetch('/api/orders/products')
        .then((r) => r.json())
        .catch(() => ({}));
      if (prodRes.success && Array.isArray(prodRes.products)) {
        setProducts(prodRes.products);
      }
    } finally {
      setLoadingProducts(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadOrderSetupData();
    const clock = setInterval(() => {
      setOrderDate((prev) => (submittedOrder ? prev : new Date().toISOString()));
    }, 30000);
    return () => clearInterval(clock);
  }, [loadOrderSetupData, submittedOrder]);

  // Close searchable dropdown when clicking outside
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.sku && p.sku.toLowerCase().includes(q)) ||
        (p.brand && p.brand.toLowerCase().includes(q)) ||
        (p.category && p.category.toLowerCase().includes(q))
    );
  }, [products, productSearch]);

  const addDatabaseProduct = (prod: OrderableProduct, qtyValue: number, remarksText = '') => {
    const qty = Number(qtyValue);
    if (!Number.isFinite(qty) || qty <= 0) {
      setFormError('Please enter a valid required quantity greater than 0.');
      return;
    }
    setFormError(null);

    setItems((prev) => {
      const existingIdx = prev.findIndex(
        (it) => it.itemSource === 'database' && it.productId === prod.id
      );
      if (existingIdx >= 0) {
        const updated = [...prev];
        updated[existingIdx] = {
          ...updated[existingIdx],
          quantity: updated[existingIdx].quantity + qty,
          remarks: remarksText.trim() || updated[existingIdx].remarks
        };
        return updated;
      }
      return [
        ...prev,
        {
          id: `draft-db-${prod.id}-${Date.now()}`,
          itemSource: 'database',
          productId: prod.id,
          sku: prod.sku,
          itemName: prod.name,
          unit: prod.unit || 'Pcs',
          quantity: qty,
          remarks: remarksText.trim()
        }
      ];
    });
    showToast(`Added "${prod.name}"`);
  };

  const handleAddSelectedDatabaseItem = () => {
    if (!selectedProduct) {
      setFormError('Please search and select a product from the database dropdown.');
      return;
    }
    const qty = Number(dbItemQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      setFormError('Required quantity must be greater than 0.');
      return;
    }
    addDatabaseProduct(selectedProduct, qty, dbItemRemarks);
    setSelectedProduct(null);
    setProductSearch('');
    setDbItemQty('1');
    setDbItemRemarks('');
    setIsDropdownOpen(false);
  };

  const handleAddManualItem = (e: React.FormEvent) => {
    e.preventDefault();
    setManualFormError(null);

    const cleanName = manualName.trim();
    const qty = Number(manualQty);

    if (!cleanName) {
      setManualFormError('Item Name is required for a manual item.');
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      setManualFormError('Required Quantity must be greater than 0.');
      return;
    }

    const newItem: PurchaseOrderItem = {
      id: `draft-man-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      itemSource: 'manual',
      productId: null,
      sku: '',
      itemName: cleanName,
      unit: manualUnit.trim(),
      quantity: qty,
      remarks: manualRemarks.trim()
    };

    setItems((prev) => [...prev, newItem]);
    setManualName('');
    setManualUnit('');
    setManualQty('1');
    setManualRemarks('');
    setFormError(null);
    showToast(`Added manual item "${cleanName}"`);
  };

  const handleUpdateItemField = (
    id: string,
    field: 'itemName' | 'unit' | 'quantity' | 'remarks',
    value: string | number
  ) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        if (field === 'quantity') {
          const parsed = Number(value);
          return { ...it, quantity: Number.isFinite(parsed) && parsed >= 0 ? parsed : 0 };
        }
        return { ...it, [field]: String(value) };
      })
    );
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const totalItems = items.length;
  const totalQuantity = useMemo(
    () => items.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0),
    [items]
  );

  const validateDraftBeforeExportOrSubmit = (): string | null => {
    const cleanOrderNo = orderNumber.trim();
    if (!cleanOrderNo) {
      return 'Please enter an Order Number.';
    }
    if (cleanOrderNo.length > 50) {
      return 'Order Number must be 50 characters or fewer.';
    }
    if (!/^[A-Za-z0-9._\-\/\s]+$/.test(cleanOrderNo)) {
      return 'Order Number may only contain letters, numbers, spaces, hyphens, slashes, dots, or underscores.';
    }
    if (!companyName.trim()) {
      return 'Please enter the company receiving this order.';
    }
    if (items.length === 0) {
      return 'Please add at least one product (from Database or Manual) to the order.';
    }
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it.itemName || !it.itemName.trim()) {
        return `Item #${i + 1} is missing an Item Name.`;
      }
      if (!Number.isFinite(it.quantity) || it.quantity <= 0) {
        return `"${it.itemName}" must have a quantity greater than 0.`;
      }
    }
    return null;
  };

  const handleGeneratePdf = () => {
    const cleanOrderNo = orderNumber.trim();
    const activeOrder = submittedOrder || {
      orderNumber: cleanOrderNo,
      companyName,
      orderDate,
      requestedByName: currentUser.fullName,
      requestedByUsername: currentUser.username,
      status: 'Draft (Not Submitted)',
      items,
      generalRemarks
    };

    if (!submittedOrder) {
      const err = validateDraftBeforeExportOrSubmit();
      if (err) {
        setFormError(err);
        return;
      }
    }

    setFormError(null);
    downloadOrderPdf(activeOrder, config);
    showToast(`Generated PDF for ${activeOrder.orderNumber}`);
  };

  const handlePrintPdf = () => {
    const cleanOrderNo = orderNumber.trim();
    const activeOrder = submittedOrder || {
      orderNumber: cleanOrderNo,
      companyName,
      orderDate,
      requestedByName: currentUser.fullName,
      requestedByUsername: currentUser.username,
      status: 'Draft (Not Submitted)',
      items,
      generalRemarks
    };

    if (!submittedOrder) {
      const err = validateDraftBeforeExportOrSubmit();
      if (err) {
        setFormError(err);
        return;
      }
    }

    const ok = printOrderPdf(activeOrder, config);
    if (!ok) showToast('Could not open print preview. Please use Download PDF.');
  };

  const handleSubmitOrder = async () => {
    const err = validateDraftBeforeExportOrSubmit();
    if (err) {
      setFormError(err);
      return;
    }

    setFormError(null);
    setIsSubmitting(true);
    try {
      const res = await authFetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderNumber: orderNumber.trim(),
          companyName: companyName.trim(),
          items: items.map((it) => ({
            itemSource: it.itemSource,
            productId: it.productId || null,
            itemName: it.itemName.trim(),
            unit: it.unit.trim(),
            quantity: Number(it.quantity),
            remarks: (it.remarks || '').trim()
          })),
          generalRemarks: generalRemarks.trim()
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.order) {
        setFormError(data.message || 'Failed to submit order. Please check all fields.');
        return;
      }

      setSubmittedOrder(data.order);
      showToast(`Order ${data.order.orderNumber} submitted!`);
    } catch {
      setFormError('Network error while submitting order.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetForNewOrder = async () => {
    setSubmittedOrder(null);
    setOrderNumber('');
    setCompanyName('');
    setItems([]);
    setGeneralRemarks('');
    setFormError(null);
    setOrderDate(new Date().toISOString());
    await loadOrderSetupData();
  };

  const formattedDateTime = new Date(orderDate).toLocaleString('en-PK', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });

  return (
    <div className="space-y-4 pb-24 lg:pb-6 animate-in fade-in duration-200">
      {/* Quick Sub-navigation inside Orders */}
      <div className="bg-slate-200/80 p-1 rounded-xl flex items-center gap-1">
        <button
          type="button"
          onClick={() => onNavigateTab('create_order')}
          className="flex-1 min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-slate-900 shadow-xs whitespace-nowrap"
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

      {/* Header Metadata Card */}
      <div className="bg-slate-900 text-white rounded-2xl p-4 sm:p-5 shadow-md border border-slate-800 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-extrabold text-white truncate">
                Create Purchase Order
              </h1>
              <p className="text-xs text-slate-300 truncate">
                {config.shopName} · Database & Manual Items
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-3 border-t border-slate-800 text-xs items-center">
          <div className="flex items-center gap-2 text-slate-300">
            <Hash className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <div className="flex-1 min-w-0">
              <label
                htmlFor="manual-order-number"
                className="text-[10px] text-slate-400 block mb-0.5"
              >
                Order Number <span className="text-amber-400">*</span>
              </label>
              {submittedOrder ? (
                <span className="font-mono font-bold text-white">
                  {submittedOrder.orderNumber}
                </span>
              ) : (
                <input
                  id="manual-order-number"
                  type="text"
                  value={orderNumber}
                  maxLength={50}
                  onChange={(e) => {
                    setOrderNumber(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="Enter Order No. (e.g. PO-1001)"
                  required
                  className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-400 font-mono font-bold text-xs focus:outline-hidden focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
                />
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 text-slate-300">
            <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <div>
              <span className="text-[10px] text-slate-400 block">Order Date & Time</span>
              <span className="font-medium text-white">{formattedDateTime}</span>
            </div>
          </div>
          <div className="flex items-center gap-2 text-slate-300">
            <User className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <span className="text-[10px] text-slate-400 block">Requested By</span>
              <span className="font-semibold text-white truncate block">
                {currentUser.fullName}
              </span>
            </div>
          </div>
        </div>
      </div>

      {!submittedOrder && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <label htmlFor="order-company" className="block text-xs font-bold text-slate-700 mb-1.5">Company / Supplier Name</label>
          <input id="order-company" value={companyName} onChange={(e) => setCompanyName(e.target.value)} maxLength={150} placeholder="Enter the company receiving this order" className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-sm" />
        </div>
      )}

      {/* Submission Success State */}
      {submittedOrder ? (
        <div className="bg-white rounded-2xl border border-emerald-200 p-5 shadow-xs space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Order Submitted Successfully
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Order <strong className="font-mono text-slate-900">{submittedOrder.orderNumber}</strong> has been saved with status <strong>{submittedOrder.status}</strong> ({submittedOrder.totalItems} items, {submittedOrder.totalQuantity} total qty).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleGeneratePdf}
              className="min-h-[44px] px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-xs"
            >
              <FileDown className="w-4 h-4" />
              <span>Download Order PDF</span>
            </button>

            <button
              type="button"
              onClick={handlePrintPdf}
              className="min-h-[44px] px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2"
            >
              <Printer className="w-4 h-4" />
              <span>Print Order PDF</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('my_orders')}
              className="min-h-[44px] px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-900 font-semibold rounded-xl text-xs"
            >
              View in My Orders
            </button>

            <button
              type="button"
              onClick={handleResetForNewOrder}
              className="min-h-[44px] px-4 py-2.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold rounded-xl text-xs"
            >
              Create Another Order
            </button>
          </div>
        </div>
      ) : (
        <>
          {formError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span className="font-medium flex-1">{formError}</span>
              <button
                type="button"
                onClick={() => setFormError(null)}
                className="text-rose-700 hover:text-rose-900"
                aria-label="Dismiss error"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Section 1: Add Items from Existing Database */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-sky-600 shrink-0" />
                <h2 className="text-xs font-bold text-slate-900">
                  1. Add Products from Database
                </h2>
              </div>
              <span className="text-[11px] text-slate-500 font-mono">
                {loadingProducts ? 'Loading...' : `${products.length} products`}
              </span>
            </div>

            {/* Searchable Product Dropdown */}
            <div ref={dropdownRef} className="relative">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Search & Select Product
              </label>
              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                <input
                  type="text"
                  value={productSearch}
                  onFocus={() => setIsDropdownOpen(true)}
                  onChange={(e) => {
                    setProductSearch(e.target.value);
                    setIsDropdownOpen(true);
                    if (selectedProduct && e.target.value !== selectedProduct.name) {
                      setSelectedProduct(null);
                    }
                  }}
                  placeholder="Type product name, SKU, or brand..."
                  className="w-full min-h-[44px] pl-9 pr-10 py-2 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-amber-500 text-xs text-slate-900"
                />
                <button
                  type="button"
                  onClick={() => setIsDropdownOpen((v) => !v)}
                  className="absolute right-1.5 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-500 hover:text-slate-800 rounded-lg"
                  aria-label="Toggle product dropdown"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>

              {isDropdownOpen && (
                <div className="absolute left-0 right-0 mt-1.5 z-30 bg-white border border-slate-200 rounded-xl shadow-xl max-h-64 overflow-y-auto divide-y divide-slate-100">
                  {loadingProducts ? (
                    <div className="p-4 text-center text-xs text-slate-500">
                      Loading database products...
                    </div>
                  ) : filteredProducts.length === 0 ? (
                    <div className="p-4 text-center space-y-2">
                      <p className="text-xs text-slate-500">
                        No matching product found in database.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setIsDropdownOpen(false);
                          setShowManualForm(true);
                          setManualName(productSearch.trim());
                        }}
                        className="px-3 py-1.5 bg-amber-500 text-slate-950 font-bold rounded-lg text-xs"
                      >
                        + Add "{productSearch.trim() || 'Item'}" Manually
                      </button>
                    </div>
                  ) : (
                    filteredProducts.map((prod) => (
                      <div
                        key={prod.id}
                        className="p-2.5 hover:bg-slate-50 flex items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedProduct(prod);
                            setProductSearch(prod.name);
                            setIsDropdownOpen(false);
                          }}
                          className="flex-1 text-left min-w-0"
                        >
                          <div className="text-xs font-bold text-slate-900 truncate">
                            {prod.name}
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap mt-0.5">
                            <span>Unit: {prod.unit}</span>
                            <span aria-hidden="true">·</span>
                            <span>Available: {prod.quantity}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{prod.sku}</span>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => addDatabaseProduct(prod, 1)}
                          title="Quick add 1 to order"
                          className="min-h-[36px] px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add</span>
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {selectedProduct && (
              <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">{selectedProduct.name}</div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      Unit: <strong>{selectedProduct.unit}</strong> · Available Stock: <strong>{selectedProduct.quantity}</strong> · {selectedProduct.brand}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProduct(null);
                      setProductSearch('');
                    }}
                    className="text-slate-500 hover:text-slate-800 p-1"
                    aria-label="Clear selected product"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Required Qty
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      value={dbItemQty}
                      onChange={(e) => setDbItemQty(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono text-slate-900"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Item Remarks (Optional)
                    </label>
                    <input
                      type="text"
                      value={dbItemRemarks}
                      onChange={(e) => setDbItemRemarks(e.target.value)}
                      placeholder="e.g., Urgent requirement"
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-900"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleAddSelectedDatabaseItem}
                  className="w-full min-h-[42px] py-2 px-4 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Product to Order</span>
                </button>
              </div>
            )}
          </div>

          {/* Section 2: Manually Add Items Not Available in Database */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FilePlus2 className="w-4 h-4 text-amber-600 shrink-0" />
                <div>
                  <h2 className="text-xs font-bold text-slate-900">
                    2. Manual Items (Not in Database)
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Saved with this order only (does not alter store inventory)
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowManualForm((v) => !v);
                  setManualFormError(null);
                }}
                className="min-h-[42px] px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs flex items-center gap-1.5 shrink-0 shadow-2xs"
              >
                <Plus className="w-4 h-4" />
                <span>+ Add Manual Item</span>
              </button>
            </div>

            {showManualForm && (
              <form
                onSubmit={handleAddManualItem}
                className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-3"
              >
                {manualFormError && (
                  <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
                    {manualFormError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-800 mb-1">
                      Item Name <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      value={manualName}
                      onChange={(e) => setManualName(e.target.value)}
                      placeholder="Enter item name"
                      required
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-800 mb-1">
                      Unit (Optional)
                    </label>
                    <input
                      type="text"
                      value={manualUnit}
                      onChange={(e) => setManualUnit(e.target.value)}
                      placeholder="e.g., Bag, Piece, Kg, Coil"
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-800 mb-1">
                      Required Quantity <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      value={manualQty}
                      onChange={(e) => setManualQty(e.target.value)}
                      required
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-800 mb-1">
                      Remarks (Optional)
                    </label>
                    <input
                      type="text"
                      value={manualRemarks}
                      onChange={(e) => setManualRemarks(e.target.value)}
                      placeholder="Brand, size, or notes"
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowManualForm(false)}
                    className="min-h-[40px] px-3 py-2 bg-white border border-slate-300 text-slate-700 font-semibold rounded-xl text-xs"
                  >
                    Close Form
                  </button>
                  <button
                    type="submit"
                    className="min-h-[40px] px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Manual Item</span>
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Section 3: Unified Order Items Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-xs font-bold text-slate-900">
                Order Items Table ({totalItems})
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-600">
                Total Qty: <strong className="text-slate-900">{totalQuantity}</strong>
              </span>
            </div>

            {items.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No items added yet. Select products from the database or add a manual item above.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-900 text-white text-[11px]">
                      <th className="py-2.5 px-3 font-semibold">Item Name</th>
                      <th className="py-2.5 px-2.5 font-semibold">Source</th>
                      <th className="py-2.5 px-2.5 font-semibold">Unit</th>
                      <th className="py-2.5 px-2.5 font-semibold">Quantity</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {items.map((item) => {
                      const isManual = item.itemSource === 'manual';
                      return (
                        <tr key={item.id} className="align-top hover:bg-slate-50/80">
                          <td className="py-2.5 px-3 min-w-[170px]">
                            {isManual ? (
                              <input
                                type="text"
                                value={item.itemName}
                                onChange={(e) =>
                                  handleUpdateItemField(item.id, 'itemName', e.target.value)
                                }
                                aria-label="Manual item name"
                                className="w-full px-2 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900"
                              />
                            ) : (
                              <div className="font-semibold text-slate-900">{item.itemName}</div>
                            )}
                            <input
                              type="text"
                              value={item.remarks || ''}
                              onChange={(e) =>
                                handleUpdateItemField(item.id, 'remarks', e.target.value)
                              }
                              placeholder="Optional remarks..."
                              className="mt-1.5 w-full px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white text-[11px] text-slate-700"
                            />
                          </td>

                          <td className="py-2.5 px-2.5 whitespace-nowrap">
                            {isManual ? (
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

                          <td className="py-2.5 px-2.5 whitespace-nowrap">
                            {isManual ? (
                              <input
                                type="text"
                                value={item.unit}
                                onChange={(e) =>
                                  handleUpdateItemField(item.id, 'unit', e.target.value)
                                }
                                placeholder="Unit"
                                aria-label="Manual item unit"
                                className="w-20 px-2 py-1 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                              />
                            ) : (
                              <span className="text-slate-700">{item.unit || '—'}</span>
                            )}
                          </td>

                          <td className="py-2.5 px-2.5 whitespace-nowrap">
                            <input
                              type="number"
                              min="1"
                              step="any"
                              value={item.quantity}
                              onChange={(e) =>
                                handleUpdateItemField(item.id, 'quantity', e.target.value)
                              }
                              aria-label="Required quantity"
                              className="w-20 px-2 py-1 rounded-lg border border-slate-300 bg-white text-xs font-mono tabular-nums font-bold text-slate-900 text-right"
                            />
                          </td>

                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(item.id)}
                              className="min-h-[36px] px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-[11px] inline-flex items-center gap-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Remove</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Section 4: Order Summary, General Remarks & Submit / PDF Actions */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-4">
            <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div>
                <span className="text-[11px] text-slate-500 block">Total Number of Items</span>
                <span className="text-base font-extrabold font-mono tabular-nums text-slate-900">
                  {totalItems}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">Total Requested Quantity</span>
                <span className="text-base font-extrabold font-mono tabular-nums text-slate-900">
                  {totalQuantity}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                General Remarks (Optional)
              </label>
              <textarea
                rows={2}
                value={generalRemarks}
                onChange={(e) => setGeneralRemarks(e.target.value)}
                placeholder="Add delivery instructions, supplier preference, or urgency notes..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-amber-500 text-xs text-slate-900"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={handleGeneratePdf}
                disabled={items.length === 0}
                className="min-h-[46px] px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:pointer-events-none"
              >
                <FileDown className="w-4 h-4 text-amber-400" />
                <span>Generate PDF</span>
              </button>

              <button
                type="button"
                onClick={handlePrintPdf}
                disabled={items.length === 0}
                className="min-h-[46px] px-4 py-2.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:pointer-events-none"
              >
                <Printer className="w-4 h-4" />
                <span>Print PDF</span>
              </button>

              <button
                type="button"
                onClick={handleSubmitOrder}
                disabled={isSubmitting || items.length === 0}
                className="min-h-[46px] px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-sm transition-all disabled:opacity-50 disabled:pointer-events-none"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Submitting...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Submit Order</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
