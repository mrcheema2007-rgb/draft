import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../models/models.dart';

class LowStockScreen extends StatelessWidget {
  final List<Product> lowStockItems;
  final StoreConfig config;
  final ValueChanged<String> onNavigateTab;

  const LowStockScreen({
    super.key,
    required this.lowStockItems,
    required this.config,
    required this.onNavigateTab,
  });

  String _formatRs(double num) {
    final formatter = NumberFormat('#,##0', 'en_US');
    return '${config.currencySymbol} ${formatter.format(num)}';
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF1F5F9),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Header Alert Banner
            Card(
              color: const Color(0xFF991B1B),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Row(
                  children: [
                    const Icon(Icons.warning_amber_rounded, color: Colors.white, size: 32),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${lowStockItems.length} Low Stock Inventory Alerts',
                            style: const TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.bold),
                          ),
                          const Text(
                            'Items below threshold required for store reorder',
                            style: TextStyle(color: Color(0xFFFECDD3), fontSize: 11),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),

            if (lowStockItems.isEmpty)
              const Card(
                child: Padding(
                  padding: EdgeInsets.all(32),
                  child: Column(
                    children: [
                      Icon(Icons.check_circle_outline, color: Color(0xFF059669), size: 40),
                      SizedBox(height: 8),
                      Text('All stock levels are optimal!', style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Color(0xFF0F172A))),
                      Text('No items currently below reorder threshold.', style: TextStyle(fontSize: 11, color: Color(0xFF64748B))),
                    ],
                  ),
                ),
              )
            else
              ListView.builder(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                itemCount: lowStockItems.length,
                itemBuilder: (context, index) {
                  final p = lowStockItems[index];
                  final isOut = p.quantity == 0;

                  return Card(
                    margin: const EdgeInsets.only(bottom: 10),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                    child: Padding(
                      padding: const EdgeInsets.all(12),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                decoration: BoxDecoration(
                                  color: isOut ? const Color(0xFFFFF1F2) : const Color(0xFFFEF3C7),
                                  borderRadius: BorderRadius.circular(4),
                                ),
                                child: Text(
                                  isOut ? 'OUT OF STOCK' : 'LOW STOCK (< ${p.minStockAlert})',
                                  style: TextStyle(
                                    fontSize: 9,
                                    fontWeight: FontWeight.bold,
                                    color: isOut ? const Color(0xFFBE123C) : const Color(0xFFB45309),
                                  ),
                                ),
                              ),
                              Text('SKU: ${p.sku}', style: const TextStyle(fontSize: 10, color: Color(0xFF64748B))),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Text(p.name, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: Color(0xFF0F172A))),
                          const SizedBox(height: 8),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Text('Available: ${p.quantity} ${p.unit}', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: isOut ? const Color(0xFFBE123C) : const Color(0xFFB45309))),
                              Text('Cost: ${_formatRs(p.costPrice)}', style: const TextStyle(fontSize: 11, fontFamily: 'monospace')),
                              Text('Sale: ${_formatRs(p.salePrice)}', style: const TextStyle(fontSize: 11, fontFamily: 'monospace', fontWeight: FontWeight.bold, color: Color(0xFFB45309))),
                            ],
                          ),
                          const SizedBox(height: 8),
                          ElevatedButton.icon(
                            onPressed: () => onNavigateTab('create_order'),
                            style: ElevatedButton.styleFrom(
                              backgroundColor: const Color(0xFFF59E0B),
                              foregroundColor: const Color(0xFF0F172A),
                              minimumSize: const Size.fromHeight(36),
                            ),
                            icon: const Icon(Icons.add_shopping_cart, size: 16),
                            label: const Text('Add to Purchase Order', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold)),
                          ),
                        ],
                      ),
                    ),
                  );
                },
              ),
          ],
        ),
      ),
    );
  }
}
