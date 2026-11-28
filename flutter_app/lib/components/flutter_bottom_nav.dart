import 'package:flutter/material.dart';
import '../models/models.dart';

class FlutterBottomNav extends StatelessWidget {
  final String activeTab;
  final ValueChanged<String> onSelectTab;
  final int todayBillsCount;
  final int lowStockCount;
  final AppUser? currentUser;

  const FlutterBottomNav({
    super.key,
    required this.activeTab,
    required this.onSelectTab,
    required this.todayBillsCount,
    required this.lowStockCount,
    this.currentUser,
  });

  @override
  Widget build(BuildContext context) {
    final isAdmin = currentUser == null || currentUser!.isAdmin;
    final perms = currentUser?.permissions;

    final List<Map<String, dynamic>> items = [
      if (isAdmin || perms?.viewDashboard == true)
        {
          'id': 'dashboard',
          'label': 'Dashboard',
          'icon': Icons.dashboard_outlined,
          'activeIcon': Icons.dashboard,
        },
      if (isAdmin || perms?.viewBills == true)
        {
          'id': 'today_bills',
          'label': 'Bills & Sales',
          'icon': Icons.receipt_long_outlined,
          'activeIcon': Icons.receipt_long,
          'badge': todayBillsCount > 0 ? todayBillsCount : null,
          'badgeColor': const Color(0xFFF59E0B),
        },
      if (isAdmin || perms?.viewStock == true)
        {
          'id': 'current_stock',
          'label': 'Stock',
          'icon': Icons.inventory_2_outlined,
          'activeIcon': Icons.inventory_2,
        },
      if (isAdmin || perms?.viewKhata == true)
        {
          'id': 'khata_parties',
          'label': 'Parties & Khata',
          'icon': Icons.account_balance_wallet_outlined,
          'activeIcon': Icons.account_balance_wallet,
        },
      if (isAdmin || perms?.viewLowStock == true)
        {
          'id': 'low_stock',
          'label': 'Low Stock',
          'icon': Icons.warning_amber_outlined,
          'activeIcon': Icons.warning,
          'badge': lowStockCount > 0 ? lowStockCount : null,
          'badgeColor': const Color(0xFFE11D48),
        },
    ];

    if (items.isEmpty) return const SizedBox.shrink();

    int currentIndex = items.indexWhere((item) => item['id'] == activeTab);
    if (currentIndex == -1) currentIndex = 0;

    return NavigationBar(
      selectedIndex: currentIndex,
      onDestinationSelected: (index) {
        onSelectTab(items[index]['id'] as String);
      },
      backgroundColor: Colors.white,
      indicatorColor: const Color(0xFFFEF3C7),
      destinations: items.map((item) {
        final int? badgeCount = item['badge'] as int?;
        final Color badgeColor = (item['badgeColor'] as Color?) ?? const Color(0xFFF59E0B);

        Widget iconWidget = Icon(item['icon'] as IconData);
        if (badgeCount != null) {
          iconWidget = Badge(
            label: Text('$badgeCount', style: const TextStyle(fontSize: 10, fontWeight: FontWeight.bold)),
            backgroundColor: badgeColor,
            child: iconWidget,
          );
        }

        return NavigationDestination(
          icon: iconWidget,
          selectedIcon: Icon(item['activeIcon'] as IconData, color: const Color(0xFF92400E)),
          label: item['label'] as String,
        );
      }).toList(),
    );
  }
}
