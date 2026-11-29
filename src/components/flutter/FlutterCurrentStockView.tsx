import React, { useState } from 'react';
import { 
  Boxes, 
  Search, 
  MapPin, 
  Layers, 
  AlertTriangle, 
  CheckCircle2, 
  Tag,
  DollarSign,
  TrendingUp,
  SlidersHorizontal,
  ChevronRight,
  FileDown
} from 'lucide-react';
import { Product, StoreConfig, Language } from '../../types';
import { downloadProductReorderPdf } from '../../utils/orderPdf';

interface Props {
  products: Product[];
  config: StoreConfig;
  lang?: Language;
  isAdmin?: boolean;
}

export const FlutterCurrentStockView: React.FC<Props> = ({
  products,
  config,
  isAdmin = false
}) => {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [onlyLowStock, setOnlyLowStock] = useState<boolean>(false);
  const [selectedForOrder, setSelectedForOrder] = useState<string[]>([]);

  const formatRs = (num: number) => `${config.currencySymbol} ${(num || 0).toLocaleString('en-PK')}`;

  // Unique categories
  const categories = ['All', ...Array.from(new Set(products.map(p => p.category)))];

  // Filtering
  const filteredProducts = products.filter((p) => {
    const matchesCat = selectedCategory === 'All' || p.category === selectedCategory;
    const matchesLow = !onlyLowStock || p.quantity <= p.minStockAlert;
    const q = search.toLowerCase().trim();
    if (!q) return matchesCat && matchesLow;

    const matchesSearch =
      (p.name || '').toLowerCase().includes(q) ||
      (p.sku || '').toLowerCase().includes(q) ||
      (p.barcode || '').toLowerCase().includes(q) ||
      (p.brand || '').toLowerCase().includes(q) ||
      (p.location || '').toLowerCase().includes(q);

    return matchesCat && matchesLow && matchesSearch;
  });

  const totalStockQty = products.reduce((acc, p) => acc + (p.quantity || 0), 0);
  const totalCostValue = products.reduce((acc, p) => acc + (p.quantity * p.costPrice), 0);
  const totalRetailValue = products.reduce((acc, p) => acc + (p.quantity * p.salePrice), 0);

  return (
    <div className="space-y-4 pb-20 lg:pb-6 animate-in fade-in duration-300">
      
      {/* Current Stock Header Card */}
      <div className="bg-slate-900 text-white rounded-2xl p-4 shadow-sm border border-slate-800">
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-2">
            <Boxes className="w-5 h-5 text-amber-400" />
            <h2 className="text-sm font-bold">
              Current Store Inventory
            </h2>
          </div>
          <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-slate-800 text-amber-400 border border-slate-700">
            {products.length} Products ({totalStockQty.toLocaleString()} units)
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-800">
          <div className="bg-slate-800/80 p-2.5 rounded-xl border border-slate-700/60">
            <span className="text-[10px] text-slate-400 block mb-0.5">
              Wholesale Cost Value
            </span>
            <span className="font-mono text-sm font-bold text-slate-100">{formatRs(totalCostValue)}</span>
          </div>

          <div className="bg-slate-800/80 p-2.5 rounded-xl border border-slate-700/60">
            <span className="text-[10px] text-slate-400 block mb-0.5">
              Store Retail Value
            </span>
            <span className="font-mono text-sm font-bold text-amber-400">{formatRs(totalRetailValue)}</span>
          </div>
        </div>
      </div>

      {/* Search Input & Low-Stock Toggle */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search stock by name, SKU, brand, location..."
              className="w-full bg-white pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-amber-500 shadow-xs"
            />
          </div>

          <button
            onClick={() => setOnlyLowStock(!onlyLowStock)}
            className={`px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all border ${
              onlyLowStock 
                ? 'bg-rose-600 text-white border-rose-700 shadow-xs' 
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Low Stock</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                const chosen = selectedForOrder.length
                  ? filteredProducts.filter((p) => selectedForOrder.includes(p.id))
                  : filteredProducts.filter((p) => p.quantity <= p.minStockAlert);
                if (!chosen.length) {
                  window.alert('Select products or enable Low Stock to create a reorder PDF.');
                  return;
                }
                downloadProductReorderPdf(chosen.map((p) => ({
                  name: p.name,
                  sku: p.sku,
                  brand: p.brand,
                  unit: p.unit,
                  availableQty: p.quantity,
                  reorderLevel: p.minStockAlert,
                  orderQty: p.quantity <= p.minStockAlert ? Math.max(1, (p.minStockAlert * 2) - p.quantity) : 0,
                  costPrice: p.costPrice
                })), config);
              }}
              className="px-3 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700 whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Order PDF {selectedForOrder.length ? `(${selectedForOrder.length})` : ''}</span>
            </button>
          )}
        </div>

        {/* Category Horizontal Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 text-xs">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-lg whitespace-nowrap text-xs font-medium transition-all ${
                selectedCategory === cat
                  ? 'bg-amber-500 text-slate-950 font-bold shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Desktop Inventory Data Table (lg+) & Mobile Cards (< lg) */}
      {filteredProducts.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 text-slate-400 space-y-2">
          <Boxes className="w-8 h-8 mx-auto text-slate-300" />
          <p className="text-xs font-medium">
            No products found matching your search
          </p>
        </div>
      ) : (
        <>
          <div className="hidden lg:block bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white text-[11px]">
                    <th className="py-3 px-2 font-semibold">Select</th>
                    <th className="py-3 px-4 font-semibold">Product</th>
                    <th className="py-3 px-3 font-semibold">Brand / SKU</th>
                    <th className="py-3 px-3 font-semibold">Location</th>
                    <th className="py-3 px-3 font-semibold text-right">Available Qty</th>
                    <th className="py-3 px-3 font-semibold text-right">Cost Rate</th>
                    <th className="py-3 px-3 font-semibold text-right">Sale Price</th>
                    <th className="py-3 px-4 font-semibold text-right">Total Retail Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredProducts.map((prod) => {
                    const isLowStock = prod.quantity <= prod.minStockAlert;
                    const isOutOfStock = prod.quantity === 0;
                    const lineRetailValue = prod.quantity * prod.salePrice;
                    const marginPct = prod.costPrice > 0
                      ? Math.round(((prod.salePrice - prod.costPrice) / prod.costPrice) * 100)
                      : 0;

                    return (
                      <tr key={prod.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-2">{isAdmin && <input aria-label={`Select ${prod.name} for order`} type="checkbox" checked={selectedForOrder.includes(prod.id)} onChange={(e) => setSelectedForOrder((prev) => e.target.checked ? [...prev, prod.id] : prev.filter((id) => id !== prod.id))} />}</td>
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          <div>{prod.name}</div>
                          <div className="text-[11px] text-slate-500 font-normal">{prod.category}</div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="font-semibold text-slate-800">{prod.brand}</div>
                          <div className="font-mono text-[11px] text-slate-500">{prod.sku}</div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-slate-600">
                          {prod.location || '—'}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-right font-mono tabular-nums">
                          <span
                            className={`font-bold ${
                              isOutOfStock
                                ? 'text-rose-600'
                                : isLowStock
                                ? 'text-amber-600'
                                : 'text-slate-900'
                            }`}
                          >
                            {prod.quantity} {prod.unit}
                          </span>
                          {isLowStock && (
                            <div className="text-[10px] font-bold text-rose-600">
                              {isOutOfStock ? 'Out of Stock' : `Low (< ${prod.minStockAlert})`}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-right font-mono tabular-nums text-slate-700">
                          {formatRs(prod.costPrice)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-right font-mono tabular-nums">
                          <div className="font-bold text-amber-700">{formatRs(prod.salePrice)}</div>
                          <div className="text-[10px] text-emerald-600 font-semibold">+{marginPct}%</div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-right font-mono tabular-nums font-bold text-slate-900">
                          {formatRs(lineRetailValue)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:hidden space-y-2.5">
          {filteredProducts.map((prod) => {
            const isLowStock = prod.quantity <= prod.minStockAlert;
            const isOutOfStock = prod.quantity === 0;
            const lineRetailValue = prod.quantity * prod.salePrice;

            return (
              <div 
                key={prod.id} 
                className="bg-white rounded-2xl border border-slate-200 shadow-xs p-3.5 hover:border-amber-300 transition-all"
              >
                <div className="flex items-start justify-between gap-2">
                  {isAdmin && <input className="mt-1" aria-label={`Select ${prod.name} for order`} type="checkbox" checked={selectedForOrder.includes(prod.id)} onChange={(e) => setSelectedForOrder((prev) => e.target.checked ? [...prev, prod.id] : prev.filter((id) => id !== prod.id))} />}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 mb-1">
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-sm bg-slate-100 text-slate-700 uppercase font-mono">
                        {prod.brand}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {prod.sku}
                      </span>
                      <span className="text-[10px] text-slate-400 flex items-center gap-0.5 ml-auto">
                        <MapPin className="w-3 h-3 text-slate-400" />
                        <span>{prod.location}</span>
                      </span>
                    </div>

                    <h3 className="text-xs font-bold text-slate-900 leading-snug">
                      {prod.name}
                    </h3>
                  </div>
                </div>

                {/* Stock Quantity & Rates Grid */}
                <div className="mt-3 pt-2.5 border-t border-slate-100 grid grid-cols-3 gap-2 text-xs">
                  
                  {/* Current Available Quantity */}
                  <div className="bg-slate-50 p-2 rounded-xl">
                    <span className="text-[10px] text-slate-400 block">Available Qty</span>
                    <div className="flex items-baseline gap-1 mt-0.5">
                      <span className={`font-mono text-sm font-bold ${
                        isOutOfStock ? 'text-rose-600' : isLowStock ? 'text-amber-600' : 'text-slate-900'
                      }`}>
                        {prod.quantity}
                      </span>
                      <span className="text-[10px] text-slate-500">{prod.unit}</span>
                    </div>
                    {isLowStock && (
                      <span className="text-[9px] font-bold text-rose-600 block mt-0.5">
                        {isOutOfStock ? 'Out of Stock' : `Low (< ${prod.minStockAlert})`}
                      </span>
                    )}
                  </div>

                  {/* Wholesale Cost Price */}
                  <div className="bg-slate-50 p-2 rounded-xl">
                    <span className="text-[10px] text-slate-400 block">Cost Rate</span>
                    <span className="font-mono text-xs font-bold text-slate-700 block mt-0.5">
                      {formatRs(prod.costPrice)}
                    </span>
                    <span className="text-[9px] text-slate-400 block mt-0.5">
                      / {prod.unit}
                    </span>
                  </div>

                  {/* Retail Sale Price */}
                  <div className="bg-amber-50/60 p-2 rounded-xl border border-amber-100">
                    <span className="text-[10px] text-amber-900 block font-medium">Sale Price</span>
                    <span className="font-mono text-xs font-bold text-amber-700 block mt-0.5">
                      {formatRs(prod.salePrice)}
                    </span>
                    <span className="text-[9px] text-emerald-600 font-bold block mt-0.5">
                      +{prod.costPrice > 0 ? Math.round(((prod.salePrice - prod.costPrice) / prod.costPrice) * 100) : 0}% Margin
                    </span>
                  </div>

                </div>

                {/* Total Value in Shop */}
                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 px-1">
                  <span>Total item inventory value:</span>
                  <span className="font-mono font-bold text-slate-800">
                    {formatRs(lineRetailValue)}
                  </span>
                </div>

              </div>
            );
          })}
          </div>
        </>
      )}

    </div>
  );
};
