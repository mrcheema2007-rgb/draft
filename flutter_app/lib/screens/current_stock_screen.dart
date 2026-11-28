import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../models/models.dart';

class CurrentStockScreen extends StatefulWidget {
  final List<Product> products;
  final StoreConfig config;

  const CurrentStockScreen({
    super.key,
    required this.products,
    required this.config,
  });

  @override
  State<CurrentStockScreen> createState() => _CurrentStockScreenState();
}

class _CurrentStockScreenState extends State<CurrentStockScreen> {
  String _search = '';
  String _selectedCategory = 'All';
  bool _onlyLowStock = false;

  String _formatRs(double num) {
    final formatter = NumberFormat('#,##0', 'en_US');
    return '${widget.config.currencySymbol} ${formatter.format(num)}';
  }

  List<String> get _categories {
    final cats = widget.products.map((p) => p.category).toSet().toList();
    cats.sort();
    return ['All', ...cats];
  }

  List<Product> get _filteredProducts {
    return widget.products.where((p) {
      if (_selectedCategory != 'All' && p.category != _selectedCategory) {
        return false;
      }
      if (_onlyLowStock && p.quantity > p.minStockAlert) {
        return false;
      }
      final q = _search.trim().toLowerCase();
      if (q.isEmpty) return true;

      return p.name.toLowerCase().contains(q) ||
          p.sku.toLowerCase().contains(q) ||
          p.barcode.toLowerCase().contains(q) ||
          p.brand.toLowerCase().contains(q) ||
          p.location.toLowerCase().contains(q);
    }).toList();
  }

  @override
  Widget build(BuildContext context) {
    final filtered = _filteredProducts;
    final totalQty = widget.products.fold(0, (acc, p) => acc + p.quantity);
    final totalCost = widget.products.fold(0.0, (acc, p) => acc + (p.quantity * p.costPrice));
    final totalRetail = widget.products.fold(0.0, (acc, p) => acc + (p.quantity * p.salePrice));

    return Scaffold(
      backgroundColor: const Color(0xFFF1F5F9),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Stock Summary Header
            Card(
              color: const Color(0xFF0F172A),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Row(
                          children: [
                            Icon(Icons.inventory_2, color: Color(0xFFF59E0B), size: 20),
                            SizedBox(width: 8),
                            Text(
                              'Current Store Inventory',
                              style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 14),
                            ),
                          ],
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                          decoration: BoxDecoration(
                            color: const Color(0xFF1E293B),
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(color: const Color(0xFF334155)),
                          ),
                          child: Text(
                            '${widget.products.length} Products ($totalQty units)',
                            style: const TextStyle(color: Color(0xFFFDE68A), fontSize: 11, fontWeight: FontWeight.bold, fontFamily: 'monospace'),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    const Divider(color: Color(0xFF1E293B), height: 1),
                    const SizedBox(height: 12),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceAround,
                      children: [
                        Column(
                          children: [
                            const Text('Wholesale Cost', style: TextStyle(color: Color(0xFF94A3B8), fontSize: 10)),
                            const SizedBox(height: 2),
                            Text(_formatRs(totalCost), style: const TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.bold, fontFamily: 'monospace')),
                          ],
                        ),
                        Column(
                          children: [
                            const Text('Retail Value', style: TextStyle(color: Color(0xFF94A3B8), fontSize: 10)),
                            const SizedBox(height: 2),
                            Text(_formatRs(totalRetail), style: const TextStyle(color: Color(0xFFF59E0B), fontSize: 13, fontWeight: FontWeight.bold, fontFamily: 'monospace')),
                          ],
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),

            // Search Bar + Low Stock Filter Button
            Row(
              children: [
                Expanded(
                  child: TextField(
                    decoration: InputDecoration(
                      hintText: 'Search stock by name, SKU, location...',
                      prefixIcon: const Icon(Icons.search, size: 20),
                      filled: true,
                      fillColor: Colors.white,
                      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: Color(0xFFE2E8F0))),
                      enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: Color(0xFFE2E8F0))),
                    ),
                    onChanged: (val) => setState(() => _search = val),
                  ),
                ),
                const SizedBox(width: 8),
                FilterChip(
                  label: const Text('Low Stock'),
                  avatar: const Icon(Icons.warning_amber, size: 16),
                  selected: _onlyLowStock,
                  selectedColor: const Color(0xFFE11D48),
                  labelStyle: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.bold,
                    color: _onlyLowStock ? Colors.white : const Color(0xFF475569),
                  ),
                  onSelected: (val) => setState(() => _onlyLowStock = val),
                ),
              ],
            ),
            const SizedBox(height: 10),

            // Category Filter Chips
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: _categories.map((cat) {
                  final isSelected = _selectedCategory == cat;
                  return Padding(
                    padding: const EdgeInsets.only(right: 6),
                    child: ChoiceChip(
                      label: Text(cat),
                      selected: isSelected,
                      selectedColor: const Color(0xFFF59E0B),
                      backgroundColor: Colors.white,
                      labelStyle: TextStyle(
                        fontSize: 11,
                        fontWeight: isSelected ? FontWeight.bold : FontWeight.w500,
                        color: isSelected ? const Color(0xFF0F172A) : const Color(0xFF475569),
                      ),
                      onSelected: (_) => setState(() => _selectedCategory = cat),
                    ),
                  );
                }).toList(),
              ),
            ),
            const SizedBox(height: 12),

            // Products Cards List
            if (filtered.isEmpty)
              const Card(
                child: Padding(
                  padding: EdgeInsets.all(24),
                  child: Center(
                    child: Text('No products found', style: TextStyle(fontWeight: FontWeight.bold, color: Color(0xFF64748B))),
                  ),
                ),
              )
            else
              ListView.builder(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                itemCount: filtered.length,
                itemBuilder: (context, index) {
                  final p = filtered[index];
                  final isLow = p.quantity <= p.minStockAlert;
                  final isOut = p.quantity == 0;
                  final margin = p.costPrice > 0 ? (((p.salePrice - p.costPrice) / p.costPrice) * 100).round() : 0;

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
                                decoration: BoxDecoration(color: const Color(0xFFF1F5F9), borderRadius: BorderRadius.circular(4)),
                                child: Text(p.brand, style: const TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: Color(0xFF334155))),
                              ),
                              Text('Rack: ${p.location}', style: const TextStyle(fontSize: 10, color: Color(0xFF64748B))),
                            ],
                          ),
                          const SizedBox(height: 4),
                          Text(p.name, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: Color(0xFF0F172A))),
                          const SizedBox(height: 8),
                          Container(
                            padding: const EdgeInsets.all(8),
                            decoration: BoxDecoration(color: const Color(0xFFF8FAFC), borderRadius: BorderRadius.circular(10)),
                            child: Row(
                              mainAxisAlignment: MainAxisAlignment.spaceAround,
                              children: [
                                Column(
                                  children: [
                                    const Text('Available', style: TextStyle(fontSize: 10, color: Color(0xFF64748B))),
                                    Text(
                                      '${p.quantity} ${p.unit}',
                                      style: TextStyle(
                                        fontSize: 13,
                                        fontWeight: FontWeight.bold,
                                        color: isOut ? const Color(0xFFE11D48) : isLow ? const Color(0xFFD97706) : const Color(0xFF0F172A),
                                        fontFamily: 'monospace',
                                      ),
                                    ),
                                  ],
                                ),
                                Column(
                                  children: [
                                    const Text('Cost Rate', style: TextStyle(fontSize: 10, color: Color(0xFF64748B))),
                                    Text(_formatRs(p.costPrice), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, fontFamily: 'monospace')),
                                  ],
                                ),
                                Column(
                                  children: [
                                    const Text('Sale Price', style: TextStyle(fontSize: 10, color: Color(0xFF64748B))),
                                    Text(_formatRs(p.salePrice), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Color(0xFFB45309), fontFamily: 'monospace')),
                                    Text('+$margin%', style: const TextStyle(fontSize: 9, fontWeight: FontWeight.bold, color: Color(0xFF059669))),
                                  ],
                                ),
                              ],
                            ),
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
