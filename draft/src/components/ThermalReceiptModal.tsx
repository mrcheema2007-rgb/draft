import React from 'react';
import { Sale, StoreConfig, Language } from '../types';
import { translations } from '../utils/translations';
import { Printer, X, CheckCircle, Share2 } from 'lucide-react';

interface Props {
  sale: Sale | null;
  config: StoreConfig;
  lang: Language;
  onClose: () => void;
}

export const ThermalReceiptModal: React.FC<Props> = ({ sale, config, lang, onClose }) => {
  if (!sale) return null;
  const t = translations[lang];

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="relative w-full max-w-md bg-white rounded-xl shadow-2xl overflow-hidden border border-neutral-200">
        
        {/* Modal Top Actions */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-neutral-900 text-white border-b border-neutral-800">
          <div className="flex items-center gap-2">
            <Printer className="w-4 h-4 text-amber-400" />
            <span className="text-sm font-medium">{t.receiptTitle}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-neutral-950 rounded-md transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t.printBill}</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-neutral-400 hover:text-white rounded-md transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Receipt Paper View (styled like a real 80mm thermal receipt) */}
        <div className="p-6 bg-white overflow-y-auto max-h-[75vh]" id="printable-receipt">
          <div className="text-center pb-4 border-b border-dashed border-neutral-300">
            <h2 className="text-xl font-bold tracking-tight text-neutral-950 font-urdu">{config.shopNameUrdu}</h2>
            <h3 className="text-base font-semibold text-neutral-800">{config.shopName}</h3>
            <p className="text-xs text-neutral-500 mt-0.5">{config.tagline}</p>
            <p className="text-xs text-neutral-600 font-mono mt-1">Tel: {config.phone}</p>
          </div>

          {/* Bill Meta */}
          <div className="py-3 border-b border-dashed border-neutral-300 text-xs text-neutral-700 space-y-1">
            <div className="flex justify-between">
              <span className="text-neutral-500">Invoice:</span>
              <span className="font-mono font-semibold">{sale.invoiceNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Date:</span>
              <span className="font-mono">{new Date(sale.date).toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Customer:</span>
              <span className="font-medium text-neutral-900">{sale.customerName}</span>
            </div>
            {sale.customerPhone && (
              <div className="flex justify-between">
                <span className="text-neutral-500">Contact:</span>
                <span className="font-mono">{sale.customerPhone}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-neutral-500">Payment:</span>
              <span className="uppercase font-semibold text-neutral-800">
                {sale.paymentType === 'cash' ? 'Cash' : sale.paymentType === 'credit_khata' ? 'Credit (Khata)' : 'Online / Digital'}
              </span>
            </div>
          </div>

          {/* Itemized Table */}
          <div className="py-3 border-b border-dashed border-neutral-300">
            <div className="grid grid-cols-12 text-[11px] font-semibold text-neutral-500 uppercase pb-1.5 border-b border-neutral-200">
              <span className="col-span-6">Item</span>
              <span className="col-span-2 text-center">Qty</span>
              <span className="col-span-2 text-right">Rate</span>
              <span className="col-span-2 text-right">Total</span>
            </div>
            <div className="divide-y divide-neutral-100 pt-1">
              {sale.items.map((item, idx) => (
                <div key={idx} className="grid grid-cols-12 text-xs py-1.5 text-neutral-800 items-start">
                  <div className="col-span-6 pr-1">
                    <p className="font-medium leading-tight text-neutral-900">{item.name}</p>
                    <span className="text-[10px] text-neutral-400 font-mono">{item.sku}</span>
                  </div>
                  <div className="col-span-2 text-center font-mono tabular-nums">
                    {item.quantity} <span className="text-[9px] text-neutral-500">{item.unit.split(' ')[0]}</span>
                  </div>
                  <div className="col-span-2 text-right font-mono tabular-nums text-neutral-600">
                    {item.unitPrice.toLocaleString()}
                  </div>
                  <div className="col-span-2 text-right font-mono font-medium tabular-nums text-neutral-900">
                    {item.total.toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Financial Breakdown */}
          <div className="py-3 border-b border-dashed border-neutral-300 text-xs space-y-1.5">
            <div className="flex justify-between text-neutral-600">
              <span>Subtotal:</span>
              <span className="font-mono tabular-nums">Rs. {sale.subtotal.toLocaleString()}</span>
            </div>
            {sale.discount > 0 && (
              <div className="flex justify-between text-emerald-600 font-medium">
                <span>Discount:</span>
                <span className="font-mono tabular-nums">- Rs. {sale.discount.toLocaleString()}</span>
              </div>
            )}
            {sale.tax > 0 && (
              <div className="flex justify-between text-neutral-600">
                <span>Tax:</span>
                <span className="font-mono tabular-nums">Rs. {sale.tax.toLocaleString()}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-bold text-neutral-950 pt-1 border-t border-neutral-200">
              <span>Total Amount:</span>
              <span className="font-mono tabular-nums text-amber-600">Rs. {sale.totalAmount.toLocaleString()}</span>
            </div>
            <div className="flex justify-between text-neutral-700 pt-0.5">
              <span>Amount Paid:</span>
              <span className="font-mono tabular-nums">Rs. {sale.amountPaid.toLocaleString()}</span>
            </div>
            {sale.balanceDue > 0 && (
              <div className="flex justify-between text-rose-600 font-bold bg-rose-50 px-2 py-1 rounded">
                <span>Remaining Balance Due:</span>
                <span className="font-mono tabular-nums">Rs. {sale.balanceDue.toLocaleString()}</span>
              </div>
            )}
          </div>

          {/* Shop Notes & Thermal Footer */}
          <div className="pt-4 text-center text-[10px] text-neutral-500 space-y-1">
            <p className="font-medium text-neutral-700">{config.proprietor} - Proprietor</p>
            <p className="leading-relaxed text-neutral-600">Thank you for your business!</p>
            <p className="text-[9px] text-neutral-400 font-mono pt-1">
              *** Sync ID: {sale.id} · Al Haseeb Electric Store System ***
            </p>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between px-5 py-3 bg-neutral-50 border-t border-neutral-200 text-xs text-neutral-500">
          <span>80mm Thermal Receipt Preview</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-medium bg-neutral-200 hover:bg-neutral-300 text-neutral-800 rounded-md transition-colors"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
};
