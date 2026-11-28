import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../models/models.dart';
import '../utils/date_filter.dart';
import '../components/date_range_picker.dart';

class TodayBillsScreen extends StatefulWidget {
  final List<Sale> bills;
  final StoreConfig config;
  final ValueChanged<Sale>? onOpenReceiptModal;

  const TodayBillsScreen({
    super.key,
    required this.bills,
    required this.config,
    this.onOpenReceiptModal,
  });

  @override
  State<TodayBillsScreen> createState() => _TodayBillsScreenState();
}

class _TodayBillsScreenState extends State<TodayBillsScreen> {
  late DateRange _dateRange;
  String _search = '';
  String _filterType = 'all'; // 'all' | 'cash' | 'credit_khata' | 'online_easypaisa'
  String? _expandedId;

  @override
  void initState() {
    super.initState();
    _dateRange = getPresetDateRange(DatePreset.today);
  }

  String _formatRs(double num) {
    final formatter = NumberFormat('#,##0', 'en_US');
    return '${widget.config.currencySymbol} ${formatter.format(num)}';
  }

  List<Sale> get _filteredBills {
    return widget.bills.where((b) {
      if (!isDateWithinRange(b.date, _dateRange.startDate, _dateRange.endDate)) {
        return false;
      }
      if (_filterType != 'all' && b.paymentType != _filterType) {
        return false;
      }
      final q = _search.trim().toLowerCase();
      if (q.isEmpty) return true;

      return b.invoiceNumber.toLowerCase().contains(q) ||
          b.customerName.toLowerCase().contains(q) ||
          (b.customerPhone != null && b.customerPhone!.contains(q)) ||
          b.items.any((i) => i.name.toLowerCase().contains(q));
    }).toList();
  }

  @override
  Widget build(BuildContext context) {
    final filtered = _filteredBills;
    final totalAmount = filtered.fold(0.0, (acc, b) => acc + b.totalAmount);
    final totalPaid = filtered.fold(0.0, (acc, b) => acc + b.amountPaid);
    final totalDue = filtered.fold(0.0, (acc, b) => acc + b.balanceDue);

    return Scaffold(
      backgroundColor: const Color(0xFFF1F5F9),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Date Filter
            FlutterDateRangePicker(
              range: _dateRange,
              onChangeRange: (newRange) => setState(() {
                _dateRange = newRange;
                _expandedId = null;
              }),
              showAllTimeOption: true,
              itemCount: filtered.length,
              itemName: 'bills',
            ),
            const SizedBox(height: 12),

            // Summary Header Bar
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
                            Icon(Icons.receipt_long, color: Color(0xFFF59E0B), size: 20),
                            SizedBox(width: 8),
                            Text(
                              'Bills & Sales History',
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
                            '${filtered.length} Bills',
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
                        _buildSummaryColumn('Total Billed', _formatRs(totalAmount), Colors.white),
                        _buildSummaryColumn('Cash Collected', _formatRs(totalPaid), const Color(0xFF34D399)),
                        _buildSummaryColumn('Khata / Due', _formatRs(totalDue), const Color(0xFFF87171)),
                      ],
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),

            // Search Bar
            TextField(
              decoration: InputDecoration(
                hintText: 'Search bill #, customer name, or item...',
                prefixIcon: const Icon(Icons.search, size: 20),
                filled: true,
                fillColor: Colors.white,
                contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: Color(0xFFE2E8F0))),
                enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: Color(0xFFE2E8F0))),
              ),
              onChanged: (val) => setState(() => _search = val),
            ),
            const SizedBox(height: 10),

            // Payment Filter Chips
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: [
                  _buildFilterChip('all', 'All Bills'),
                  _buildFilterChip('cash', 'Cash'),
                  _buildFilterChip('credit_khata', 'Khata / Credit'),
                  _buildFilterChip('online_easypaisa', 'Online / Bank'),
                ],
              ),
            ),
            const SizedBox(height: 12),

            // List of Bills
            if (filtered.isEmpty)
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: Column(
                    children: [
                      const Icon(Icons.receipt_outlined, size: 36, color: Color(0xFF94A3B8)),
                      const SizedBox(height: 8),
                      Text('No bills found for ${_dateRange.label}', style: const TextStyle(fontWeight: FontWeight.bold, color: Color(0xFF475569))),
                    ],
                  ),
                ),
              )
            else
              ListView.builder(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                itemCount: filtered.length,
                itemBuilder: (context, index) {
                  final bill = filtered[index];
                  final isExpanded = _expandedId == bill.id;
                  final isFullyPaid = bill.balanceDue == 0;

                  return Card(
                    margin: const EdgeInsets.only(bottom: 10),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                    child: Column(
                      children: [
                        ListTile(
                          onTap: () => setState(() => _expandedId = isExpanded ? null : bill.id),
                          leading: CircleAvatar(
                            backgroundColor: isFullyPaid ? const Color(0xFFECFDF5) : const Color(0xFFFFF1F2),
                            child: Icon(
                              bill.paymentType == 'cash'
                                  ? Icons.attach_money
                                  : bill.paymentType == 'credit_khata'
                                      ? Icons.person
                                      : Icons.account_balance,
                              color: isFullyPaid ? const Color(0xFF047857) : const Color(0xFFBE123C),
                            ),
                          ),
                          title: Row(
                            children: [
                              Text(bill.invoiceNumber, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13, fontFamily: 'monospace')),
                              const SizedBox(width: 8),
                              Text(formatDateShort(bill.date), style: const TextStyle(fontSize: 10, color: Color(0xFF64748B))),
                            ],
                          ),
                          subtitle: Text(
                            '${bill.customerName} · ${bill.items.length} items',
                            style: const TextStyle(fontSize: 11),
                            overflow: TextOverflow.ellipsis,
                          ),
                          trailing: Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            crossAxisAlignment: CrossAxisAlignment.end,
                            children: [
                              Text(_formatRs(bill.totalAmount), style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13, fontFamily: 'monospace')),
                              Text(
                                isFullyPaid ? 'Paid' : 'Due ${_formatRs(bill.balanceDue)}',
                                style: TextStyle(
                                  fontSize: 10,
                                  fontWeight: FontWeight.bold,
                                  color: isFullyPaid ? const Color(0xFF047857) : const Color(0xFFBE123C),
                                ),
                              ),
                            ],
                          ),
                        ),

                        if (isExpanded)
                          Container(
                            padding: const EdgeInsets.all(12),
                            color: const Color(0xFFF8FAFC),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                const Text('Sold Items:', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Color(0xFF475569))),
                                const SizedBox(height: 6),
                                ...bill.items.map((item) => Padding(
                                      padding: const EdgeInsets.symmetric(vertical: 2),
                                      child: Row(
                                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                        children: [
                                          Expanded(child: Text(item.name, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w500))),
                                          Text('${item.quantity} ${item.unit} × ${_formatRs(item.unitPrice)} = ${_formatRs(item.total)}', style: const TextStyle(fontSize: 10, fontFamily: 'monospace')),
                                        ],
                                      ),
                                    )),
                                if (widget.onOpenReceiptModal != null) ...[
                                  const SizedBox(height: 8),
                                  Align(
                                    alignment: Alignment.centerRight,
                                    child: TextButton.icon(
                                      onPressed: () => widget.onOpenReceiptModal!(bill),
                                      icon: const Icon(Icons.print, size: 16),
                                      label: const Text('View Thermal Receipt', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                                    ),
                                  ),
                                ],
                              ],
                            ),
                          ),
                      ],
                    ),
                  );
                },
              ),
          ],
        ),
      ),
    );
  }

  Widget _buildSummaryColumn(String label, String value, Color valueColor) {
    return Column(
      children: [
        Text(label, style: const TextStyle(color: Color(0xFF94A3B8), fontSize: 10)),
        const SizedBox(height: 2),
        Text(value, style: TextStyle(color: valueColor, fontSize: 13, fontWeight: FontWeight.bold, fontFamily: 'monospace')),
      ],
    );
  }

  Widget _buildFilterChip(String id, String label) {
    final isSelected = _filterType == id;
    return Padding(
      padding: const EdgeInsets.only(right: 6),
      child: ChoiceChip(
        label: Text(label),
        selected: isSelected,
        selectedColor: const Color(0xFFF59E0B),
        backgroundColor: Colors.white,
        labelStyle: TextStyle(
          fontSize: 11,
          fontWeight: isSelected ? FontWeight.bold : FontWeight.w500,
          color: isSelected ? const Color(0xFF0F172A) : const Color(0xFF475569),
        ),
        onSelected: (_) => setState(() => _filterType = id),
      ),
    );
  }
}
