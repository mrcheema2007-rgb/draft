import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:url_launcher/url_launcher.dart';
import '../models/models.dart';

class KhataPartiesScreen extends StatefulWidget {
  final List<Supplier> suppliers;
  final List<Customer> customers;
  final StoreConfig config;

  const KhataPartiesScreen({
    super.key,
    required this.suppliers,
    required this.customers,
    required this.config,
  });

  @override
  State<KhataPartiesScreen> createState() => _KhataPartiesScreenState();
}

class _KhataPartiesScreenState extends State<KhataPartiesScreen> {
  String _activeSegment = 'parties'; // 'parties' | 'customers'
  String _search = '';

  String _formatRs(double num) {
    final formatter = NumberFormat('#,##0', 'en_US');
    return '${widget.config.currencySymbol} ${formatter.format(num)}';
  }

  Future<void> _makeCall(String phone) async {
    final uri = Uri.parse('tel:$phone');
    if (await canLaunchUrl(uri)) {
      await launchUrl(uri);
    }
  }

  @override
  Widget build(BuildContext context) {
    final totalPartyPayable = widget.suppliers.fold(0.0, (acc, s) => acc + s.balancePayable);
    final totalCustomerDue = widget.customers.fold(0.0, (acc, c) => acc + c.balanceDue);

    final q = _search.trim().toLowerCase();

    final filteredSuppliers = widget.suppliers.where((s) {
      if (q.isEmpty) return true;
      return s.name.toLowerCase().contains(q) ||
          s.contactPerson.toLowerCase().contains(q) ||
          s.phone.contains(q) ||
          s.category.toLowerCase().contains(q);
    }).toList();

    final filteredCustomers = widget.customers.where((c) {
      if (q.isEmpty) return true;
      return c.name.toLowerCase().contains(q) ||
          c.phone.contains(q) ||
          c.type.toLowerCase().contains(q);
    }).toList();

    return Scaffold(
      backgroundColor: const Color(0xFFF1F5F9),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Segmented Controller
            Container(
              padding: const EdgeInsets.all(4),
              decoration: BoxDecoration(color: const Color(0xFFE2E8F0), borderRadius: BorderRadius.circular(14)),
              child: Row(
                children: [
                  Expanded(
                    child: GestureDetector(
                      onTap: () => setState(() => _activeSegment = 'parties'),
                      child: Container(
                        padding: const EdgeInsets.symmetric(vertical: 10),
                        decoration: BoxDecoration(
                          color: _activeSegment == 'parties' ? Colors.white : Colors.transparent,
                          borderRadius: BorderRadius.circular(10),
                          boxShadow: _activeSegment == 'parties' ? [const BoxShadow(color: Colors.black12, blurRadius: 4)] : null,
                        ),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Icon(Icons.local_shipping, size: 16, color: _activeSegment == 'parties' ? const Color(0xFFBE123C) : const Color(0xFF64748B)),
                            const SizedBox(width: 6),
                            Text('Party Payable', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: _activeSegment == 'parties' ? const Color(0xFFBE123C) : const Color(0xFF475569))),
                          ],
                        ),
                      ),
                    ),
                  ),
                  Expanded(
                    child: GestureDetector(
                      onTap: () => setState(() => _activeSegment = 'customers'),
                      child: Container(
                        padding: const EdgeInsets.symmetric(vertical: 10),
                        decoration: BoxDecoration(
                          color: _activeSegment == 'customers' ? Colors.white : Colors.transparent,
                          borderRadius: BorderRadius.circular(10),
                          boxShadow: _activeSegment == 'customers' ? [const BoxShadow(color: Colors.black12, blurRadius: 4)] : null,
                        ),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Icon(Icons.people, size: 16, color: _activeSegment == 'customers' ? const Color(0xFFB45309) : const Color(0xFF64748B)),
                            const SizedBox(width: 6),
                            Text('Customer Due', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: _activeSegment == 'customers' ? const Color(0xFFB45309) : const Color(0xFF475569))),
                          ],
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),

            // Stat Box
            Card(
              color: _activeSegment == 'parties' ? const Color(0xFF881337) : const Color(0xFF78350F),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      _activeSegment == 'parties' ? 'Total Party Payable (Vendors)' : 'Total Customer Due (Khata Receivables)',
                      style: const TextStyle(color: Color(0xFFFECDD3), fontSize: 11, fontWeight: FontWeight.bold),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      _formatRs(_activeSegment == 'parties' ? totalPartyPayable : totalCustomerDue),
                      style: const TextStyle(color: Colors.white, fontSize: 24, fontWeight: FontWeight.w800, fontFamily: 'monospace'),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),

            // Search Bar
            TextField(
              decoration: InputDecoration(
                hintText: _activeSegment == 'parties' ? 'Search supplier company or contact...' : 'Search customer name or phone...',
                prefixIcon: const Icon(Icons.search, size: 20),
                filled: true,
                fillColor: Colors.white,
                contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: Color(0xFFE2E8F0))),
                enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: Color(0xFFE2E8F0))),
              ),
              onChanged: (val) => setState(() => _search = val),
            ),
            const SizedBox(height: 12),

            // Suppliers List
            if (_activeSegment == 'parties') ...[
              if (filteredSuppliers.isEmpty)
                const Card(child: Padding(padding: EdgeInsets.all(24), child: Center(child: Text('No suppliers found', style: TextStyle(color: Color(0xFF64748B))))))
              else
                ListView.builder(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  itemCount: filteredSuppliers.length,
                  itemBuilder: (context, index) {
                    final sup = filteredSuppliers[index];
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
                                Text(sup.name, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Color(0xFF0F172A))),
                                IconButton(
                                  icon: const Icon(Icons.phone, color: Color(0xFF059669)),
                                  onPressed: () => _makeCall(sup.phone),
                                ),
                              ],
                            ),
                            Text('Contact: ${sup.contactPerson} · ${sup.category}', style: const TextStyle(fontSize: 11, color: Color(0xFF64748B))),
                            const SizedBox(height: 8),
                            Container(
                              padding: const EdgeInsets.all(8),
                              decoration: BoxDecoration(color: const Color(0xFFF8FAFC), borderRadius: BorderRadius.circular(10)),
                              child: Row(
                                mainAxisAlignment: MainAxisAlignment.spaceAround,
                                children: [
                                  Column(
                                    children: [
                                      const Text('Total Bought', style: TextStyle(fontSize: 10, color: Color(0xFF64748B))),
                                      Text(_formatRs(sup.totalPurchases), style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, fontFamily: 'monospace')),
                                    ],
                                  ),
                                  Column(
                                    children: [
                                      const Text('Paid', style: TextStyle(fontSize: 10, color: Color(0xFF059669))),
                                      Text(_formatRs(sup.amountPaid), style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Color(0xFF059669), fontFamily: 'monospace')),
                                    ],
                                  ),
                                  Column(
                                    children: [
                                      const Text('Party Payable', style: TextStyle(fontSize: 10, color: Color(0xFFBE123C))),
                                      Text(_formatRs(sup.balancePayable), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Color(0xFFBE123C), fontFamily: 'monospace')),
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
            ] else ...[
              // Customers List
              if (filteredCustomers.isEmpty)
                const Card(child: Padding(padding: EdgeInsets.all(24), child: Center(child: Text('No customers found', style: TextStyle(color: Color(0xFF64748B))))))
              else
                ListView.builder(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  itemCount: filteredCustomers.length,
                  itemBuilder: (context, index) {
                    final cust = filteredCustomers[index];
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
                                Text(cust.name, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Color(0xFF0F172A))),
                                IconButton(
                                  icon: const Icon(Icons.phone, color: Color(0xFF059669)),
                                  onPressed: () => _makeCall(cust.phone),
                                ),
                              ],
                            ),
                            Text('Type: ${cust.type}', style: const TextStyle(fontSize: 11, color: Color(0xFF64748B))),
                            const SizedBox(height: 8),
                            Container(
                              padding: const EdgeInsets.all(8),
                              decoration: BoxDecoration(color: const Color(0xFFF8FAFC), borderRadius: BorderRadius.circular(10)),
                              child: Row(
                                mainAxisAlignment: MainAxisAlignment.spaceAround,
                                children: [
                                  Column(
                                    children: [
                                      const Text('Total Purchases', style: TextStyle(fontSize: 10, color: Color(0xFF64748B))),
                                      Text(_formatRs(cust.totalPurchases), style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, fontFamily: 'monospace')),
                                    ],
                                  ),
                                  Column(
                                    children: [
                                      const Text('Balance Due', style: TextStyle(fontSize: 10, color: Color(0xFFBE123C))),
                                      Text(_formatRs(cust.balanceDue), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Color(0xFFBE123C), fontFamily: 'monospace')),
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
          ],
        ),
      ),
    );
  }
}
