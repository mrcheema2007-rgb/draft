import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../models/models.dart';
import '../utils/date_filter.dart';
import '../components/date_range_picker.dart';

class DashboardScreen extends StatefulWidget {
  final ExecutiveMetrics metrics;
  final List<Sale> sales;
  final StoreConfig config;
  final ValueChanged<String> onNavigateTab;
  final ValueChanged<Sale>? onOpenReceiptModal;

  const DashboardScreen({
    super.key,
    required this.metrics,
    required this.sales,
    required this.config,
    required this.onNavigateTab,
    this.onOpenReceiptModal,
  });

  @override
  State<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends State<DashboardScreen> {
  late DateRange _dateRange;

  @override
  void initState() {
    super.initState();
    _dateRange = getPresetDateRange(DatePreset.today);
  }

  String _formatRs(double num) {
    final formatter = NumberFormat('#,##0', 'en_US');
    return '${widget.config.currencySymbol} ${formatter.format(num)}';
  }

  List<Sale> get _periodSales {
    final list = widget.sales.isNotEmpty ? widget.sales : widget.metrics.todayBills;
    return list.where((s) => isDateWithinRange(s.date, _dateRange.startDate, _dateRange.endDate)).toList();
  }

  double get _periodRevenue {
    if (_dateRange.preset == DatePreset.today && _periodSales.isEmpty && widget.metrics.todayRevenue > 0) {
      return widget.metrics.todayRevenue;
    }
    return _periodSales.fold(0.0, (acc, s) => acc + s.totalAmount);
  }

  double get _periodProfit {
    if (_dateRange.preset == DatePreset.today && _periodSales.isEmpty && widget.metrics.todayProfit > 0) {
      return widget.metrics.todayProfit;
    }
    return _periodSales.fold(0.0, (acc, s) => acc + s.profit);
  }

  int get _periodBillsCount => _periodSales.isNotEmpty
      ? _periodSales.length
      : (_dateRange.preset == DatePreset.today ? widget.metrics.todayBillsCount : 0);

  double get _periodPaid => _periodSales.fold(0.0, (acc, s) => acc + s.amountPaid);
  double get _periodUnpaid => _periodSales.fold(0.0, (acc, s) => acc + s.balanceDue);

  int get _paidPercent {
    final billed = _periodRevenue;
    if (billed > 0) {
      return ((_periodPaid / billed) * 100).round().clamp(0, 100);
    }
    return 100;
  }

  String get _bannerTitle {
    switch (_dateRange.preset) {
      case DatePreset.today:
        return "Today's Total Sale";
      case DatePreset.yesterday:
        return "Yesterday's Total Sale";
      case DatePreset.last7Days:
        return "Last 7 Days Sales";
      case DatePreset.thisMonth:
        return "This Month's Sales";
      case DatePreset.allTime:
        return "All-Time Total Sales";
      case DatePreset.custom:
        return "Sales: ${formatDateShort(_dateRange.startDate)} - ${formatDateShort(_dateRange.endDate)}";
    }
  }

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Date Range Picker
          FlutterDateRangePicker(
            range: _dateRange,
            onChangeRange: (newRange) => setState(() => _dateRange = newRange),
            showAllTimeOption: true,
            itemCount: _periodBillsCount,
            itemName: 'bills',
          ),
          const SizedBox(height: 14),

          // Top Banner Card
          Card(
            elevation: 4,
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
            color: const Color(0xFF0F172A),
            child: Padding(
              padding: const EdgeInsets.all(18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Row(
                        children: [
                          Container(
                            width: 8,
                            height: 8,
                            decoration: const BoxDecoration(
                              color: Color(0xFF34D399),
                              shape: BoxShape.circle,
                            ),
                          ),
                          const SizedBox(width: 6),
                          Text(
                            _bannerTitle.toUpperCase(),
                            style: const TextStyle(
                              color: Color(0xFFF59E0B),
                              fontSize: 11,
                              fontWeight: FontWeight.bold,
                              letterSpacing: 0.8,
                            ),
                          ),
                        ],
                      ),
                      ElevatedButton(
                        onPressed: () => widget.onNavigateTab('today_bills'),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: const Color(0xFFF59E0B),
                          foregroundColor: const Color(0xFF0F172A),
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                          minimumSize: Size.zero,
                          tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                        ),
                        child: const Text('View Bills', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold)),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(
                    _formatRs(_periodRevenue),
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 28,
                      fontWeight: FontWeight.w800,
                      fontFamily: 'monospace',
                    ),
                  ),
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 8,
                    runSpacing: 4,
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                        decoration: BoxDecoration(
                          color: const Color(0xFF1E293B),
                          borderRadius: BorderRadius.circular(6),
                          border: Border.all(color: const Color(0xFF334155)),
                        ),
                        child: Text(
                          '$_periodBillsCount ${_periodBillsCount == 1 ? 'bill' : 'bills'} issued',
                          style: const TextStyle(color: Color(0xFFFDE68A), fontSize: 11, fontFamily: 'monospace'),
                        ),
                      ),
                      Text(
                        'Est. Profit: ${_formatRs(_periodProfit)}',
                        style: const TextStyle(color: Color(0xFF34D399), fontSize: 11, fontWeight: FontWeight.bold),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 14),

          // 2x2 Grid Executive KPIs
          GridView.count(
            crossAxisCount: 2,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            crossAxisSpacing: 12,
            mainAxisSpacing: 12,
            childAspectRatio: 1.35,
            children: [
              _buildKpiCard(
                title: 'Total Store Sale',
                value: _formatRs(widget.metrics.totalSalesRevenue),
                subtext: '${widget.metrics.invoicesStats.count} total invoices',
                icon: Icons.trending_up,
                iconBg: const Color(0xFFECFDF5),
                iconColor: const Color(0xFF059669),
                onTap: () => widget.onNavigateTab('today_bills'),
              ),
              _buildKpiCard(
                title: 'Total Purchases',
                value: _formatRs(widget.metrics.totalPurchasesValue),
                subtext: '${widget.metrics.purchases.length} vendor bills',
                icon: Icons.shopping_bag_outlined,
                iconBg: const Color(0xFFEFF6FF),
                iconColor: const Color(0xFF2563EB),
                onTap: () => widget.onNavigateTab('khata_parties'),
              ),
              _buildKpiCard(
                title: 'Party Payable',
                value: _formatRs(widget.metrics.totalPartyPayable),
                subtext: '${widget.metrics.suppliers.length} suppliers owed',
                icon: Icons.local_shipping_outlined,
                iconBg: const Color(0xFFFFF1F2),
                iconColor: const Color(0xFFE11D48),
                valueColor: const Color(0xFFBE123C),
                onTap: () => widget.onNavigateTab('khata_parties'),
              ),
              _buildKpiCard(
                title: 'Customer Due',
                value: _formatRs(widget.metrics.totalCustomerDue),
                subtext: 'Khata receivables pending',
                icon: Icons.people_outline,
                iconBg: const Color(0xFFFEF3C7),
                iconColor: const Color(0xFFD97706),
                valueColor: const Color(0xFFB45309),
                onTap: () => widget.onNavigateTab('khata_parties'),
              ),
            ],
          ),
          const SizedBox(height: 14),

          // Stock Value Card
          Card(
            elevation: 1,
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            child: InkWell(
              onTap: () => widget.onNavigateTab('current_stock'),
              borderRadius: BorderRadius.circular(16),
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Row(
                          children: [
                            Icon(Icons.inventory_2, color: Color(0xFF4F46E5), size: 20),
                            SizedBox(width: 8),
                            Text('Total Stock Value', style: TextStyle(fontSize: 13, fontWeight: FontWeight.bold)),
                          ],
                        ),
                        Row(
                          children: [
                            Text(
                              '${widget.metrics.totalStockItems} units',
                              style: const TextStyle(fontSize: 11, color: Color(0xFF64748B), fontFamily: 'monospace'),
                            ),
                            const Icon(Icons.chevron_right, size: 18, color: Color(0xFF4F46E5)),
                          ],
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: const Color(0xFFF8FAFC),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: const Color(0xFFF1F5F9)),
                      ),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.spaceAround,
                        children: [
                          Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text('Cost Value', style: TextStyle(fontSize: 10, color: Color(0xFF64748B))),
                              Text(_formatRs(widget.metrics.totalStockCostValue), style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, fontFamily: 'monospace')),
                            ],
                          ),
                          Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text('Retail Value', style: TextStyle(fontSize: 10, color: Color(0xFF64748B))),
                              Text(_formatRs(widget.metrics.totalStockRetailValue), style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: Color(0xFF047857), fontFamily: 'monospace')),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
          const SizedBox(height: 14),

          // Invoices Billed vs Paid Breakdown Card
          Card(
            elevation: 1,
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Row(
                        children: [
                          const Icon(Icons.receipt_long, color: Color(0xFF059669), size: 20),
                          const SizedBox(width: 8),
                          Text('Invoices Billed vs Paid (${_dateRange.label})', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold)),
                        ],
                      ),
                      Text('$_paidPercent% collected', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Color(0xFF059669))),
                    ],
                  ),
                  const SizedBox(height: 10),
                  ClipRRect(
                    borderRadius: BorderRadius.circular(6),
                    child: LinearProgressIndicator(
                      value: _paidPercent / 100,
                      minHeight: 8,
                      backgroundColor: const Color(0xFFFB7185),
                      valueColor: const AlwaysStoppedAnimation<Color>(Color(0xFF10B981)),
                    ),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceAround,
                    children: [
                      Column(
                        children: [
                          const Text('Total Billed', style: TextStyle(fontSize: 10, color: Color(0xFF64748B))),
                          const SizedBox(height: 2),
                          Text(_formatRs(_periodRevenue), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, fontFamily: 'monospace')),
                        ],
                      ),
                      Column(
                        children: [
                          const Text('Total Paid', style: TextStyle(fontSize: 10, color: Color(0xFF059669))),
                          const SizedBox(height: 2),
                          Text(_formatRs(_periodPaid), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Color(0xFF059669), fontFamily: 'monospace')),
                        ],
                      ),
                      Column(
                        children: [
                          const Text('Balance Due', style: TextStyle(fontSize: 10, color: Color(0xFFE11D48))),
                          const SizedBox(height: 2),
                          Text(_formatRs(_periodUnpaid), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Color(0xFFE11D48), fontFamily: 'monospace')),
                        ],
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 14),

          // Low Stock Alert
          if (widget.metrics.lowStockCount > 0)
            Card(
              color: const Color(0xFFFEF3C7),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
              child: ListTile(
                leading: const Icon(Icons.warning_amber_rounded, color: Color(0xFFD97706), size: 28),
                title: Text(
                  '${widget.metrics.lowStockCount} Items Low in Stock!',
                  style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: Color(0xFF78350F)),
                ),
                subtitle: const Text('Tap to view items below threshold', style: TextStyle(fontSize: 11, color: Color(0xFF92400E))),
                trailing: const Icon(Icons.chevron_right, color: Color(0xFFB45309)),
                onTap: () => widget.onNavigateTab('low_stock'),
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildKpiCard({
    required String title,
    required String value,
    required String subtext,
    required IconData icon,
    required Color iconBg,
    required Color iconColor,
    Color? valueColor,
    required VoidCallback onTap,
  }) {
    return Card(
      elevation: 1,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Expanded(
                    child: Text(
                      title,
                      style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Color(0xFF475569)),
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.all(6),
                    decoration: BoxDecoration(color: iconBg, borderRadius: BorderRadius.circular(8)),
                    child: Icon(icon, size: 16, color: iconColor),
                  ),
                ],
              ),
              Text(
                value,
                style: TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w800,
                  color: valueColor ?? const Color(0xFF0F172A),
                  fontFamily: 'monospace',
                ),
              ),
              Text(
                subtext,
                style: const TextStyle(fontSize: 10, color: Color(0xFF64748B)),
                overflow: TextOverflow.ellipsis,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
