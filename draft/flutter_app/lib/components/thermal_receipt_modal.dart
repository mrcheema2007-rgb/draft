import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../models/models.dart';

class ThermalReceiptModal extends StatelessWidget {
  final Sale sale;
  final StoreConfig config;
  final VoidCallback onClose;

  const ThermalReceiptModal({
    super.key,
    required this.sale,
    required this.config,
    required this.onClose,
  });

  String _formatRs(double num) {
    final formatter = NumberFormat('#,##0', 'en_US');
    return '${config.currencySymbol} ${formatter.format(num)}';
  }

  @override
  Widget build(BuildContext context) {
    return Dialog(
      backgroundColor: Colors.white,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      clipBehavior: Clip.antiAlias,
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 420),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            // Modal Top Header
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              color: const Color(0xFF171717),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Row(
                    children: [
                      Icon(Icons.print, color: Color(0xFFF59E0B), size: 18),
                      SizedBox(width: 8),
                      Text(
                        'Thermal Receipt Preview',
                        style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 13),
                      ),
                    ],
                  ),
                  IconButton(
                    icon: const Icon(Icons.close, color: Color(0xFFA3A3A3), size: 20),
                    onPressed: onClose,
                  ),
                ],
              ),
            ),

            // Receipt Paper Content
            Flexible(
              child: SingleChildScrollView(
                padding: const EdgeInsets.all(20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    // Shop Header
                    Text(
                      config.shopNameUrdu,
                      textAlign: TextAlign.center,
                      style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: Color(0xFF0A0A0A)),
                    ),
                    Text(
                      config.shopName,
                      textAlign: TextAlign.center,
                      style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: Color(0xFF262626)),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      config.tagline,
                      textAlign: TextAlign.center,
                      style: const TextStyle(fontSize: 11, color: Color(0xFF737373)),
                    ),
                    Text(
                      'Tel: ${config.phone}',
                      textAlign: TextAlign.center,
                      style: const TextStyle(fontSize: 11, color: Color(0xFF525252), fontFamily: 'monospace'),
                    ),
                    const SizedBox(height: 12),
                    const Divider(height: 1, color: Color(0xFFD4D4D4)),
                    const SizedBox(height: 12),

                    // Bill Meta
                    _buildMetaRow('Invoice:', sale.invoiceNumber, isBold: true),
                    _buildMetaRow('Date:', sale.date),
                    _buildMetaRow('Customer:', sale.customerName),
                    if (sale.customerPhone != null && sale.customerPhone!.isNotEmpty)
                      _buildMetaRow('Contact:', sale.customerPhone!),
                    _buildMetaRow(
                      'Payment:',
                      sale.paymentType == 'cash'
                          ? 'CASH'
                          : sale.paymentType == 'credit_khata'
                              ? 'CREDIT (KHATA)'
                              : 'ONLINE / DIGITAL',
                      isBold: true,
                    ),

                    const SizedBox(height: 12),
                    const Divider(height: 1, color: Color(0xFFD4D4D4)),
                    const SizedBox(height: 8),

                    // Table Header
                    const Row(
                      children: [
                        Expanded(flex: 5, child: Text('Item', style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: Color(0xFF737373)))),
                        Expanded(flex: 2, child: Text('Qty', textAlign: TextAlign.center, style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: Color(0xFF737373)))),
                        Expanded(flex: 2, child: Text('Rate', textAlign: TextAlign.right, style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: Color(0xFF737373)))),
                        Expanded(flex: 3, child: Text('Total', textAlign: TextAlign.right, style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: Color(0xFF737373)))),
                      ],
                    ),
                    const SizedBox(height: 4),

                    // Items List
                    ...sale.items.map((item) => Padding(
                          padding: const EdgeInsets.symmetric(vertical: 4),
                          child: Row(
                            children: [
                              Expanded(
                                flex: 5,
                                child: Text(
                                  item.name,
                                  style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Color(0xFF171717)),
                                ),
                              ),
                              Expanded(
                                flex: 2,
                                child: Text(
                                  '${item.quantity}',
                                  textAlign: TextAlign.center,
                                  style: const TextStyle(fontSize: 11, fontFamily: 'monospace', color: Color(0xFF262626)),
                                ),
                              ),
                              Expanded(
                                flex: 2,
                                child: Text(
                                  item.unitPrice.toStringAsFixed(0),
                                  textAlign: TextAlign.right,
                                  style: const TextStyle(fontSize: 11, fontFamily: 'monospace', color: Color(0xFF525252)),
                                ),
                              ),
                              Expanded(
                                flex: 3,
                                child: Text(
                                  item.total.toStringAsFixed(0),
                                  textAlign: TextAlign.right,
                                  style: const TextStyle(fontSize: 11, fontFamily: 'monospace', fontWeight: FontWeight.bold, color: Color(0xFF0A0A0A)),
                                ),
                              ),
                            ],
                          ),
                        )),

                    const SizedBox(height: 12),
                    const Divider(height: 1, color: Color(0xFFD4D4D4)),
                    const SizedBox(height: 8),

                    // Financials
                    _buildMetaRow('Subtotal:', _formatRs(sale.subtotal)),
                    if (sale.discount > 0) _buildMetaRow('Discount:', '- ${_formatRs(sale.discount)}', isGreen: true),
                    if (sale.tax > 0) _buildMetaRow('Tax:', _formatRs(sale.tax)),
                    const SizedBox(height: 4),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Text('Total Amount:', style: TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: Color(0xFF0A0A0A))),
                        Text(_formatRs(sale.totalAmount), style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Color(0xFFD97706), fontFamily: 'monospace')),
                      ],
                    ),
                    const SizedBox(height: 4),
                    _buildMetaRow('Amount Paid:', _formatRs(sale.amountPaid)),
                    if (sale.balanceDue > 0)
                      Container(
                        padding: const EdgeInsets.all(6),
                        margin: const EdgeInsets.only(top: 4),
                        decoration: BoxDecoration(
                          color: const Color(0xFFFFF1F2),
                          borderRadius: BorderRadius.circular(6),
                        ),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            const Text('Remaining Balance Due:', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Color(0xFFE11D48))),
                            Text(_formatRs(sale.balanceDue), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Color(0xFFE11D48), fontFamily: 'monospace')),
                          ],
                        ),
                      ),

                    const SizedBox(height: 16),
                    Text(
                      '${config.proprietor} - Proprietor',
                      textAlign: TextAlign.center,
                      style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Color(0xFF404040)),
                    ),
                    const SizedBox(height: 2),
                    const Text(
                      'Thank you for your business!',
                      textAlign: TextAlign.center,
                      style: TextStyle(fontSize: 11, color: Color(0xFF525252)),
                    ),
                  ],
                ),
              ),
            ),

            // Bottom Modal Actions
            Container(
              padding: const EdgeInsets.all(12),
              color: const Color(0xFFF5F5F5),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.end,
                children: [
                  OutlinedButton(
                    onPressed: onClose,
                    child: const Text('Close'),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildMetaRow(String label, String value, {bool isBold = false, bool isGreen = false}) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 2),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label, style: const TextStyle(fontSize: 11, color: Color(0xFF737373))),
          Text(
            value,
            style: TextStyle(
              fontSize: 11,
              fontWeight: isBold ? FontWeight.bold : FontWeight.w500,
              color: isGreen ? const Color(0xFF059669) : const Color(0xFF171717),
              fontFamily: 'monospace',
            ),
          ),
        ],
      ),
    );
  }
}
