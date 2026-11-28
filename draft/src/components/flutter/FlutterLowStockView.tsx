import React from 'react';
import { 
  AlertTriangle, 
  Boxes, 
  MapPin, 
  PackageCheck, 
  Truck, 
  ShoppingCart, 
  CheckCircle2,
  DollarSign
} from 'lucide-react';
import { Product, StoreConfig, Language } from '../../types';

interface Props {
  lowStockItems: Product[];
  config: StoreConfig;
  lang?: Language;
}

export const FlutterLowStockView: React.FC<Props> = ({
  lowStockItems,
  config
}) => {
  const formatRs = (num: number) => `${config.currencySymbol} ${(num || 0).toLocaleString('en-PK')}`;

  const estimatedReorderCost = lowStockItems.reduce((acc, p) => {
    const needed = Math.max(p.minStockAlert * 2 - p.quantity, p.minStockAlert);
    return acc + (needed * p.costPrice);
  }, 0);

  return (
    <div className="space-y-4 pb-20 lg:pb-6 animate-in fade-in duration-300">
      
      {/* Low Stock Alert Header */}
      <div className="bg-rose-950 text-white rounded-2xl p-4 shadow-sm border border-rose-900">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-rose-400" />
            <h2 className="text-sm font-bold">
              Low Stock Reorder Alerts
            </h2>
          </div>
          <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-rose-900 text-rose-200 border border-rose-800">
            {lowStockItems.length} Items Below Safe Threshold
          </span>
        </div>

        <p className="text-xs text-rose-200">
          These electrical products are below their minimum threshold. Prepare supplier reorders:
        </p>

        <div className="mt-3 pt-2.5 border-t border-rose-900/80 flex items-center justify-between text-xs">
          <span className="text-rose-300">Estimated Reorder Cost:</span>
          <span className="font-mono font-bold text-white text-sm">{formatRs(estimatedReorderCost)}</span>
        </div>
      </div>

      {/* Items List */}
      <div>
        {lowStockItems.length === 0 ? (
          <div className="bg-white rounded-2xl p-10 text-center border border-slate-200 text-slate-500 space-y-2">
            <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-800">
              All Stock Levels Normal
            </h3>
            <p className="text-xs text-slate-400">
              No products are currently below their minimum alert threshold
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {lowStockItems.map((prod) => {
            const isCritical = prod.quantity === 0;
            const reorderQty = Math.max(prod.minStockAlert * 2 - prod.quantity, prod.minStockAlert);
            const reorderCost = reorderQty * prod.costPrice;

            return (
              <div 
                key={prod.id}
                className={`bg-white rounded-2xl border p-4 shadow-xs space-y-3 transition-all ${
                  isCritical ? 'border-rose-300 bg-rose-50/20' : 'border-amber-200 bg-amber-50/10'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 mb-1">
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-sm uppercase font-mono ${
                        isCritical ? 'bg-rose-600 text-white' : 'bg-amber-500 text-slate-950'
                      }`}>
                        {isCritical ? 'OUT OF STOCK' : 'LOW STOCK'}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {prod.sku}
                      </span>
                    </div>

                    <h3 className="text-xs font-bold text-slate-900 leading-snug">
                      {prod.name}
                    </h3>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-[10px] text-slate-400 block">Current</span>
                    <span className={`font-mono text-base font-extrabold ${
                      isCritical ? 'text-rose-600' : 'text-amber-600'
                    }`}>
                      {prod.quantity}
                    </span>
                    <span className="text-[10px] text-slate-500 ml-1">{prod.unit}</span>
                  </div>
                </div>

                {/* Reorder Recommendation Box */}
                <div className="p-3 bg-white rounded-xl border border-slate-200 grid grid-cols-3 gap-2 text-center text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 block">Min Threshold</span>
                    <span className="font-mono text-xs font-bold text-slate-700 block mt-0.5">
                      {prod.minStockAlert} {prod.unit}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-blue-600 block">Suggested Reorder</span>
                    <span className="font-mono text-xs font-bold text-blue-700 block mt-0.5">
                      +{reorderQty} {prod.unit}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 block">Estimated Cost</span>
                    <span className="font-mono text-xs font-bold text-slate-900 block mt-0.5">
                      {formatRs(reorderCost)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span>Shop Location: {prod.location}</span>
                  </span>
                  <span className="font-medium text-slate-700">{prod.brand}</span>
                </div>
              </div>
            );
          })}
          </div>
        )}
      </div>

    </div>
  );
};
