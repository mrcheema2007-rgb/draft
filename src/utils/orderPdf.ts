/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { PurchaseOrder, StoreConfig } from '../types';

export interface OrderPdfInput {
  orderNumber: string;
  orderDate: string;
  requestedByName: string;
  requestedByUsername?: string;
  status: string;
  items: PurchaseOrder['items'];
  generalRemarks?: string;
  approvalRemarks?: string;
  approvedByName?: string;
  reviewedAt?: string | null;
}

function formatDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('en-PK', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return iso;
  }
}

export function buildOrderPdf(order: OrderPdfInput, config: StoreConfig): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297mm
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;

  // 1. Header Brand Band (Slate 900 + Amber 500 accent)
  doc.setFillColor(15, 23, 42); // #0f172a
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setFillColor(245, 158, 11); // #f59e0b
  doc.rect(0, 34, pageWidth, 1.5, 'F');

  // Vector Logo Badge (Amber rounded box with crisp lightning bolt)
  doc.setFillColor(245, 158, 11);
  doc.roundedRect(marginX, 7, 14, 14, 2.5, 2.5, 'F');
  doc.setFillColor(15, 23, 42);
  // Draw lightning bolt polygon inside 14x14 badge
  doc.triangle(marginX + 8.5, 9, marginX + 3.8, 14.8, marginX + 7.2, 14.8, 'F');
  doc.triangle(marginX + 5.5, 19, marginX + 10.2, 13.2, marginX + 6.8, 13.2, 'F');

  // Store Name & Contact
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(config.shopName || 'Al Haseeb Electric Store', marginX + 18, 13.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(config.tagline || 'Wholesale & Retail Distributors of Electrical Goods', marginX + 18, 19);
  if (config.phone) {
    doc.text(config.phone, marginX + 18, 24);
  }

  // Right Document Type Label
  doc.setTextColor(245, 158, 11);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('PURCHASE ORDER', pageWidth - marginX, 14, { align: 'right' });

  doc.setTextColor(226, 232, 240);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Status: ${order.status || 'Pending'}`, pageWidth - marginX, 20.5, { align: 'right' });

  // 2. Order Metadata Card
  let cursorY = 42;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(marginX, cursorY, contentWidth, 24, 2, 2, 'FD');

  const colLeftX = marginX + 4;
  const colRightX = marginX + contentWidth / 2 + 4;

  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.text('ORDER NUMBER', colLeftX, cursorY + 6.5);
  doc.text('ORDER DATE & TIME', colRightX, cursorY + 6.5);

  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(order.orderNumber || '-', colLeftX, cursorY + 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(formatDateTime(order.orderDate), colRightX, cursorY + 12);

  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.text('REQUESTED BY', colLeftX, cursorY + 18);
  doc.text('ORDER TOTALS', colRightX, cursorY + 18);

  const totalQty = order.items.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  const reqLabel = order.requestedByUsername
    ? `${order.requestedByName} (@${order.requestedByUsername})`
    : order.requestedByName;
  doc.text(reqLabel || '-', colLeftX, cursorY + 22.5);
  doc.text(
    `${order.items.length} Item(s) · Total Qty: ${totalQty}`,
    colRightX,
    cursorY + 22.5
  );

  cursorY += 30;

  // 3. Order Items Table (Multi-page safe)
  const tableBody = order.items.map((item, idx) => [
    String(idx + 1),
    item.sku ? `${item.itemName}\nSKU: ${item.sku}` : item.itemName,
    item.itemSource === 'manual' ? 'Manual' : 'Database',
    item.unit && item.unit.trim() ? item.unit.trim() : '-',
    String(item.quantity),
    item.remarks && item.remarks.trim() ? item.remarks.trim() : '-'
  ]);

  autoTable(doc, {
    startY: cursorY,
    head: [['#', 'Item Name', 'Source', 'Unit', 'Qty', 'Remarks']],
    body: tableBody,
    theme: 'grid',
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    margin: { left: marginX, right: marginX, bottom: 22 },
    styles: {
      font: 'helvetica',
      fontSize: 8.8,
      cellPadding: 2.8,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.25,
      overflow: 'linebreak',
      valign: 'middle'
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.8
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 64 },
      2: { cellWidth: 23, halign: 'center', fontStyle: 'bold' },
      3: { cellWidth: 22, halign: 'center' },
      4: { cellWidth: 18, halign: 'right', fontStyle: 'bold' },
      5: { cellWidth: 45 }
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 2) {
        const val = String(data.cell.raw || '');
        if (val === 'Manual') {
          data.cell.styles.fillColor = [254, 243, 199]; // amber-100
          data.cell.styles.textColor = [146, 64, 14]; // amber-800
        } else {
          data.cell.styles.fillColor = [224, 242, 254]; // sky-100
          data.cell.styles.textColor = [7, 89, 133]; // sky-800
        }
      }
    }
  });

  // 4. Summary & Remarks Box
  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? cursorY + 20;
  let afterTableY = finalY + 6;

  // Calculate height needed for summary + signatures
  const hasGeneralRemarks = Boolean(order.generalRemarks && order.generalRemarks.trim());
  const hasApprovalRemarks = Boolean(order.approvalRemarks && order.approvalRemarks.trim());
  const summaryBlockHeight = 11 + (hasGeneralRemarks ? 14 : 0) + (hasApprovalRemarks ? 14 : 0);
  const signatureBlockHeight = 36;

  if (afterTableY + summaryBlockHeight + signatureBlockHeight > pageHeight - 16) {
    doc.addPage();
    afterTableY = 18;
  }

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(marginX, afterTableY, contentWidth, summaryBlockHeight, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Total Items: ${order.items.length}`, marginX + 5, afterTableY + 7);
  doc.text(`Total Requested Quantity: ${totalQty}`, marginX + 65, afterTableY + 7);

  let noteY = afterTableY + 13;
  if (hasGeneralRemarks) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text('General Remarks:', marginX + 5, noteY);
    doc.setFont('helvetica', 'normal');
    const splitGen = doc.splitTextToSize(order.generalRemarks!.trim(), contentWidth - 40);
    doc.text(splitGen.slice(0, 2), marginX + 36, noteY);
    noteY += 12;
  }

  if (hasApprovalRemarks) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text('Approval Remarks:', marginX + 5, noteY);
    doc.setFont('helvetica', 'normal');
    const splitApp = doc.splitTextToSize(order.approvalRemarks!.trim(), contentWidth - 40);
    doc.text(splitApp.slice(0, 2), marginX + 38, noteY);
  }

  // 5. Signature Section (Requested By & Approved By)
  const sigY = afterTableY + summaryBlockHeight + 12;
  const sigBoxWidth = (contentWidth - 16) / 2;

  // Requested By Signature
  doc.setDrawColor(148, 163, 184);
  doc.line(marginX, sigY + 14, marginX + sigBoxWidth, sigY + 14);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('Requested By', marginX, sigY + 19);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(order.requestedByName || 'Staff / User', marginX, sigY + 24);
  doc.text(`Date: ${formatDateTime(order.orderDate)}`, marginX, sigY + 28.5);

  // Approved By Signature
  const rightSigX = marginX + sigBoxWidth + 16;
  doc.line(rightSigX, sigY + 14, rightSigX + sigBoxWidth, sigY + 14);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('Approved By', rightSigX, sigY + 19);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(order.approvedByName ? order.approvedByName : 'Store Administrator', rightSigX, sigY + 24);
  doc.text(
    order.reviewedAt ? `Reviewed: ${formatDateTime(order.reviewedAt)}` : 'Signature & Stamp',
    rightSigX,
    sigY + 28.5
  );

  // 6. Add Page Numbers Footer to Every Page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 8.5, { align: 'right' });
  }

  return doc;
}

export function downloadOrderPdf(order: OrderPdfInput, config: StoreConfig): void {
  const doc = buildOrderPdf(order, config);
  const safeName = (order.orderNumber || 'Purchase-Order').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`${safeName}.pdf`);
}

export function printOrderPdf(order: OrderPdfInput, config: StoreConfig): boolean {
  try {
    const doc = buildOrderPdf(order, config);
    const blob = doc.output('blob');
    const url = URL.createObjectURL(blob);

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.src = url;

    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        // Ignore cross-frame print block if restricted
      }
      setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
        URL.revokeObjectURL(url);
      }, 60000);
    };

    document.body.appendChild(iframe);
    return true;
  } catch {
    return false;
  }
}


export interface ProductReorderLine {
  name: string;
  sku?: string;
  brand?: string;
  unit?: string;
  availableQty: number;
  reorderLevel: number;
  orderQty: number;
  costPrice?: number;
}

export function downloadProductReorderPdf(
  products: ProductReorderLine[],
  config: StoreConfig
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const width = doc.internal.pageSize.getWidth();
  const margin = 14;
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, width, 31, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(config.shopName || 'Al Haseeb Electric Store', margin, 13);
  doc.setFontSize(10);
  doc.setTextColor(245, 158, 11);
  doc.text('PRODUCT REORDER LIST', margin, 22);
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Generated: ${new Date().toLocaleString('en-PK')}`, margin, 38);
  doc.text(`Products: ${products.length}`, width - margin, 38, { align: 'right' });

  autoTable(doc, {
    startY: 44,
    head: [['#', 'Product / SKU', 'Brand', 'Available', 'Reorder at', 'Order Qty', 'Est. Cost']],
    body: products.map((p, index) => [
      String(index + 1),
      `${p.name}${p.sku ? `\n${p.sku}` : ''}`,
      p.brand || '-',
      `${p.availableQty} ${p.unit || ''}`.trim(),
      String(p.reorderLevel),
      p.orderQty > 0 ? String(p.orderQty) : '________',
      p.orderQty > 0 ? `${config.currencySymbol || 'Rs.'} ${(p.orderQty * (p.costPrice || 0)).toLocaleString('en-PK')}` : '—'
    ]),
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 2.5, valign: 'middle' },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 52 },
      2: { cellWidth: 26 },
      3: { cellWidth: 23, halign: 'right' },
      4: { cellWidth: 20, halign: 'right' },
      5: { cellWidth: 19, halign: 'right', fontStyle: 'bold' },
      6: { cellWidth: 32, halign: 'right' }
    },
    margin: { left: margin, right: margin, bottom: 18 },
    didDrawPage: () => {
      const page = doc.getNumberOfPages();
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(`Page ${page}`, width - margin, doc.internal.pageSize.getHeight() - 8, { align: 'right' });
    }
  });
  doc.save(`product-reorder-list-${new Date().toISOString().slice(0, 10)}.pdf`);
}
