import 'dart:typed_data';
import 'package:intl/intl.dart';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:printing/printing.dart';
import '../models/models.dart';

class OrderPdfService {
  static String _formatDate(String iso) {
    try {
      final d = DateTime.parse(iso).toLocal();
      return DateFormat('dd MMM yyyy, hh:mm a').format(d);
    } catch (_) {
      return iso;
    }
  }

  static Future<Uint8List> buildA4PdfBytes(
    PurchaseOrder order, {
    String shopName = 'Al Haseeb Electric Store',
    String tagline = 'Wholesale & Retail Distributors of Electrical Goods',
    String phone = '+92 300 8451920',
  }) async {
    final pdf = pw.Document();
    final totalQty = order.items.fold<double>(0, (sum, i) => sum + i.quantity);

    pdf.addPage(
      pw.MultiPage(
        pageFormat: PdfPageFormat.a4,
        margin: const pw.EdgeInsets.all(24),
        footer: (context) => pw.Container(
          padding: const pw.EdgeInsets.only(top: 8),
          decoration: const pw.BoxDecoration(
            border: pw.Border(top: pw.BorderSide(color: PdfColors.grey300)),
          ),
          child: pw.Row(
            mainAxisAlignment: pw.MainAxisAlignment.end,
            children: [
              pw.Text(
                'Page ${context.pageNumber} of ${context.pagesCount}',
                style: const pw.TextStyle(fontSize: 9, color: PdfColors.grey600),
              ),
            ],
          ),
        ),
        build: (context) => [
          // Header Brand Band
          pw.Container(
            padding: const pw.EdgeInsets.all(16),
            decoration: const pw.BoxDecoration(
              color: PdfColor.fromInt(0xFF0F172A),
              border: pw.Border(
                bottom: pw.BorderSide(color: PdfColor.fromInt(0xFFF59E0B), width: 3),
              ),
            ),
            child: pw.Row(
              mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
              crossAxisAlignment: pw.CrossAxisAlignment.start,
              children: [
                pw.Expanded(
                  child: pw.Column(
                    crossAxisAlignment: pw.CrossAxisAlignment.start,
                    children: [
                      pw.Text(
                        shopName,
                        style: pw.TextStyle(
                          color: PdfColors.white,
                          fontSize: 18,
                          fontWeight: pw.FontWeight.bold,
                        ),
                      ),
                      pw.SizedBox(height: 3),
                      pw.Text(
                        tagline,
                        style: const pw.TextStyle(color: PdfColors.grey300, fontSize: 9),
                      ),
                      if (phone.isNotEmpty) ...[
                        pw.SizedBox(height: 2),
                        pw.Text(phone, style: const pw.TextStyle(color: PdfColors.grey300, fontSize: 9)),
                      ],
                    ],
                  ),
                ),
                pw.Column(
                  crossAxisAlignment: pw.CrossAxisAlignment.end,
                  children: [
                    pw.Text(
                      'PURCHASE ORDER',
                      style: pw.TextStyle(
                        color: const PdfColor.fromInt(0xFFF59E0B),
                        fontSize: 13,
                        fontWeight: pw.FontWeight.bold,
                      ),
                    ),
                    pw.SizedBox(height: 4),
                    pw.Text(
                      'Status: ${order.status}',
                      style: const pw.TextStyle(color: PdfColors.grey200, fontSize: 10),
                    ),
                  ],
                ),
              ],
            ),
          ),
          pw.SizedBox(height: 14),

          // Metadata Card (No Store Address, No Item Breakdown)
          pw.Container(
            padding: const pw.EdgeInsets.all(12),
            decoration: pw.BoxDecoration(
              color: PdfColors.grey100,
              borderRadius: pw.BorderRadius.circular(6),
              border: pw.Border.all(color: PdfColors.grey300),
            ),
            child: pw.Column(
              children: [
                pw.Row(
                  children: [
                    pw.Expanded(
                      child: pw.Column(
                        crossAxisAlignment: pw.CrossAxisAlignment.start,
                        children: [
                          pw.Text('ORDER NUMBER', style: pw.TextStyle(fontSize: 8, fontWeight: pw.FontWeight.bold, color: PdfColors.grey600)),
                          pw.SizedBox(height: 2),
                          pw.Text(order.orderNumber, style: pw.TextStyle(fontSize: 11, fontWeight: pw.FontWeight.bold)),
                        ],
                      ),
                    ),
                    pw.Expanded(
                      child: pw.Column(
                        crossAxisAlignment: pw.CrossAxisAlignment.start,
                        children: [
                          pw.Text('ORDER DATE & TIME', style: pw.TextStyle(fontSize: 8, fontWeight: pw.FontWeight.bold, color: PdfColors.grey600)),
                          pw.SizedBox(height: 2),
                          pw.Text(_formatDate(order.orderDate), style: const pw.TextStyle(fontSize: 10)),
                        ],
                      ),
                    ),
                  ],
                ),
                pw.SizedBox(height: 10),
                pw.Row(
                  children: [
                    pw.Expanded(
                      child: pw.Column(
                        crossAxisAlignment: pw.CrossAxisAlignment.start,
                        children: [
                          pw.Text('REQUESTED BY', style: pw.TextStyle(fontSize: 8, fontWeight: pw.FontWeight.bold, color: PdfColors.grey600)),
                          pw.SizedBox(height: 2),
                          pw.Text(
                            order.requestedByUsername.isNotEmpty
                                ? '${order.requestedByName} (@${order.requestedByUsername})'
                                : order.requestedByName,
                            style: const pw.TextStyle(fontSize: 10),
                          ),
                        ],
                      ),
                    ),
                    pw.Expanded(
                      child: pw.Column(
                        crossAxisAlignment: pw.CrossAxisAlignment.start,
                        children: [
                          pw.Text('ORDER TOTALS', style: pw.TextStyle(fontSize: 8, fontWeight: pw.FontWeight.bold, color: PdfColors.grey600)),
                          pw.SizedBox(height: 2),
                          pw.Text(
                            '${order.items.length} Item(s) · Total Qty: ${totalQty % 1 == 0 ? totalQty.toInt() : totalQty}',
                            style: const pw.TextStyle(fontSize: 10),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          pw.SizedBox(height: 14),

          // Items Table
          pw.TableHelper.fromTextArray(
            headers: ['#', 'Item Name', 'Source', 'Unit', 'Qty', 'Remarks'],
            headerStyle: pw.TextStyle(
              color: PdfColors.white,
              fontWeight: pw.FontWeight.bold,
              fontSize: 9,
            ),
            headerDecoration: const pw.BoxDecoration(color: PdfColor.fromInt(0xFF0F172A)),
            cellStyle: const pw.TextStyle(fontSize: 9),
            cellPadding: const pw.EdgeInsets.symmetric(horizontal: 6, vertical: 6),
            border: pw.TableBorder.all(color: PdfColors.grey300, width: 0.6),
            columnWidths: {
              0: const pw.FixedColumnWidth(26),
              1: const pw.FlexColumnWidth(3),
              2: const pw.FixedColumnWidth(58),
              3: const pw.FixedColumnWidth(54),
              4: const pw.FixedColumnWidth(46),
              5: const pw.FlexColumnWidth(2),
            },
            data: List.generate(order.items.length, (i) {
              final item = order.items[i];
              final qtyStr = item.quantity % 1 == 0
                  ? item.quantity.toInt().toString()
                  : item.quantity.toString();
              return [
                '${i + 1}',
                item.sku.isNotEmpty ? '${item.itemName}\nSKU: ${item.sku}' : item.itemName,
                item.itemSource == 'manual' ? 'Manual' : 'Database',
                item.unit.isNotEmpty ? item.unit : '-',
                qtyStr,
                item.remarks.isNotEmpty ? item.remarks : '-',
              ];
            }),
          ),
          pw.SizedBox(height: 14),

          // Summary Box (Without Item Breakdown sentence)
          pw.Container(
            padding: const pw.EdgeInsets.all(10),
            decoration: pw.BoxDecoration(
              color: PdfColors.grey100,
              borderRadius: pw.BorderRadius.circular(6),
              border: pw.Border.all(color: PdfColors.grey300),
            ),
            child: pw.Column(
              crossAxisAlignment: pw.CrossAxisAlignment.start,
              children: [
                pw.Row(
                  children: [
                    pw.Text(
                      'Total Items: ${order.items.length}',
                      style: pw.TextStyle(fontWeight: pw.FontWeight.bold, fontSize: 10),
                    ),
                    pw.SizedBox(width: 28),
                    pw.Text(
                      'Total Requested Quantity: ${totalQty % 1 == 0 ? totalQty.toInt() : totalQty}',
                      style: pw.TextStyle(fontWeight: pw.FontWeight.bold, fontSize: 10),
                    ),
                  ],
                ),
                if (order.generalRemarks.trim().isNotEmpty) ...[
                  pw.SizedBox(height: 6),
                  pw.Text(
                    'General Remarks: ${order.generalRemarks.trim()}',
                    style: const pw.TextStyle(fontSize: 9),
                  ),
                ],
                if (order.approvalRemarks.trim().isNotEmpty) ...[
                  pw.SizedBox(height: 4),
                  pw.Text(
                    'Approval Remarks: ${order.approvalRemarks.trim()}',
                    style: const pw.TextStyle(fontSize: 9),
                  ),
                ],
              ],
            ),
          ),
          pw.SizedBox(height: 28),

          // Signature Lines
          pw.Row(
            children: [
              pw.Expanded(
                child: pw.Column(
                  crossAxisAlignment: pw.CrossAxisAlignment.start,
                  children: [
                    pw.Divider(color: PdfColors.grey500),
                    pw.Text('Requested By', style: pw.TextStyle(fontWeight: pw.FontWeight.bold, fontSize: 9)),
                    pw.Text(order.requestedByName, style: const pw.TextStyle(fontSize: 8.5, color: PdfColors.grey700)),
                    pw.Text('Date: ${_formatDate(order.orderDate)}', style: const pw.TextStyle(fontSize: 8.5, color: PdfColors.grey700)),
                  ],
                ),
              ),
              pw.SizedBox(width: 36),
              pw.Expanded(
                child: pw.Column(
                  crossAxisAlignment: pw.CrossAxisAlignment.start,
                  children: [
                    pw.Divider(color: PdfColors.grey500),
                    pw.Text('Approved By', style: pw.TextStyle(fontWeight: pw.FontWeight.bold, fontSize: 9)),
                    pw.Text(
                      order.approvedByName.isNotEmpty ? order.approvedByName : 'Store Administrator',
                      style: const pw.TextStyle(fontSize: 8.5, color: PdfColors.grey700),
                    ),
                    pw.Text(
                      order.reviewedAt != null ? 'Reviewed: ${_formatDate(order.reviewedAt!)}' : 'Signature & Stamp',
                      style: const pw.TextStyle(fontSize: 8.5, color: PdfColors.grey700),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ],
      ),
    );

    return pdf.save();
  }

  /// Works on Flutter Web (browser print dialog), Android, and iOS.
  static Future<void> printOrder(PurchaseOrder order) async {
    final bytes = await buildA4PdfBytes(order);
    await Printing.layoutPdf(onLayout: (_) async => bytes);
  }

  /// Works on Flutter Web (triggers file download) and Android/iOS (native share/save).
  static Future<void> downloadOrder(PurchaseOrder order) async {
    final bytes = await buildA4PdfBytes(order);
    final safeName = order.orderNumber.replaceAll(RegExp(r'[^a-zA-Z0-9_-]'), '_');
    await Printing.sharePdf(bytes: bytes, filename: '$safeName.pdf');
  }
}
