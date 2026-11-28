import 'package:flutter/material.dart';
import '../models/models.dart';

class SideNavDrawer extends StatelessWidget {
  final StoreConfig config;
  final AppUser currentUser;
  final String activeTab;
  final ValueChanged<String> onSelectTab;
  final int lowStockCount;
  final int todayBillsCount;
  final VoidCallback onOpenDatabaseConnection;
  final VoidCallback onQuickSync;
  final bool isSyncing;
  final VoidCallback onLogout;

  const SideNavDrawer({
    super.key,
    required this.config,
    required this.currentUser,
    required this.activeTab,
    required this.onSelectTab,
    required this.lowStockCount,
    required this.todayBillsCount,
    required this.onOpenDatabaseConnection,
    required this.onQuickSync,
    required this.isSyncing,
    required this.onLogout,
  });

  @override
  Widget build(BuildContext context) {
    final isAdmin = currentUser.isAdmin;
    final perms = currentUser.permissions;

    Widget buildTile({
      required String id,
      required String title,
      required IconData icon,
      int? badge,
      Color? badgeColor,
    }) {
      final isSelected = activeTab == id;
      return ListTile(
        selected: isSelected,
        selectedTileColor: const Color(0x20F59E0B),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        leading: Icon(
          icon,
          color: isSelected ? const Color(0xFFF59E0B) : const Color(0xFF94A3B8),
        ),
        title: Text(
          title,
          style: TextStyle(
            fontSize: 13,
            fontWeight: isSelected ? FontWeight.bold : FontWeight.w500,
            color: isSelected ? const Color(0xFFF59E0B) : const Color(0xFFE2E8F0),
          ),
        ),
        trailing: badge != null && badge > 0
            ? Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                decoration: BoxDecoration(
                  color: badgeColor ?? const Color(0xFFF59E0B),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Text(
                  '$badge',
                  style: TextStyle(
                    fontSize: 10,
                    fontWeight: FontWeight.bold,
                    color: badgeColor == const Color(0xFFE11D48) ? Colors.white : const Color(0xFF0F172A),
                  ),
                ),
              )
            : const Icon(Icons.chevron_right, size: 16, color: Color(0xFF64748B)),
        onTap: () {
          Navigator.pop(context);
          onSelectTab(id);
        },
      );
    }

    return Drawer(
      backgroundColor: const Color(0xFF0F172A),
      child: SafeArea(
        child: Column(
          children: [
            // Header
            Container(
              padding: const EdgeInsets.all(16),
              color: const Color(0xFF020617),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.all(8),
                        decoration: BoxDecoration(
                          color: const Color(0xFFF59E0B),
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: const Icon(Icons.bolt, color: Color(0xFF0F172A), size: 24),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              config.shopName,
                              style: const TextStyle(
                                color: Colors.white,
                                fontWeight: FontWeight.bold,
                                fontSize: 15,
                              ),
                              overflow: TextOverflow.ellipsis,
                            ),
                            const Text(
                              'Store Inventory & Orders',
                              style: TextStyle(color: Color(0xFFF59E0B), fontSize: 11),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  const Divider(color: Color(0xFF1E293B)),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Expanded(
                        child: Text(
                          '${currentUser.fullName} (@${currentUser.username})',
                          overflow: TextOverflow.ellipsis,
                          maxLines: 1,
                          style: const TextStyle(color: Color(0xFFCBD5E1), fontSize: 12, fontWeight: FontWeight.w600),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                        decoration: BoxDecoration(
                          color: isAdmin ? const Color(0x30F59E0B) : const Color(0xFF1E293B),
                          borderRadius: BorderRadius.circular(6),
                          border: Border.all(color: isAdmin ? const Color(0x50F59E0B) : const Color(0xFF334155)),
                        ),
                        child: Text(
                          isAdmin ? 'Admin' : 'Staff',
                          style: TextStyle(
                            color: isAdmin ? const Color(0xFFFDE68A) : const Color(0xFFCBD5E1),
                            fontSize: 10,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),

            // Navigation List
            Expanded(
              child: ListView(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                children: [
                  const Padding(
                    padding: EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                    child: Text(
                      'MOBILE MONITOR SCREENS',
                      style: TextStyle(color: Color(0xFFF59E0B), fontSize: 10, fontWeight: FontWeight.bold, letterSpacing: 1),
                    ),
                  ),
                  if (isAdmin || perms.viewDashboard)
                    buildTile(id: 'dashboard', title: 'Dashboard & Sales Summary', icon: Icons.dashboard_outlined),
                  if (isAdmin || perms.viewBills)
                    buildTile(
                      id: 'today_bills',
                      title: 'Bills & Sales History',
                      icon: Icons.receipt_long_outlined,
                      badge: todayBillsCount,
                    ),
                  if (isAdmin || perms.viewStock)
                    buildTile(id: 'current_stock', title: 'Current Inventory & Stock', icon: Icons.inventory_2_outlined),
                  if (isAdmin || perms.viewKhata)
                    buildTile(id: 'khata_parties', title: 'Parties & Khata Ledger', icon: Icons.account_balance_wallet_outlined),
                  if (isAdmin || perms.viewLowStock)
                    buildTile(
                      id: 'low_stock',
                      title: 'Low Stock Alerts',
                      icon: Icons.warning_amber_outlined,
                      badge: lowStockCount,
                      badgeColor: const Color(0xFFE11D48),
                    ),

                  const Padding(
                    padding: EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                    child: Divider(color: Color(0xFF1E293B)),
                  ),
                  const Padding(
                    padding: EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                    child: Text(
                      'PURCHASE ORDERS',
                      style: TextStyle(color: Color(0xFFF59E0B), fontSize: 10, fontWeight: FontWeight.bold, letterSpacing: 1),
                    ),
                  ),
                  buildTile(id: 'create_order', title: 'Create Order', icon: Icons.assignment_outlined),
                  buildTile(id: 'my_orders', title: 'My Orders', icon: Icons.article_outlined),
                  if (isAdmin)
                    buildTile(id: 'admin_orders', title: 'Order Management', icon: Icons.fact_check_outlined),

                  if (isAdmin) ...[
                    const Padding(
                      padding: EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                      child: Divider(color: Color(0xFF1E293B)),
                    ),
                    const Padding(
                      padding: EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                      child: Text(
                        'ADMINISTRATION',
                        style: TextStyle(color: Color(0xFFF59E0B), fontSize: 10, fontWeight: FontWeight.bold, letterSpacing: 1),
                      ),
                    ),
                    buildTile(id: 'users', title: 'User Management', icon: Icons.people_outline),
                  ],

                  const Padding(
                    padding: EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                    child: Divider(color: Color(0xFF1E293B)),
                  ),
                  const Padding(
                    padding: EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                    child: Text(
                      'TOOLS & DATABASE',
                      style: TextStyle(color: Color(0xFF94A3B8), fontSize: 10, fontWeight: FontWeight.bold, letterSpacing: 1),
                    ),
                  ),
                  if (isAdmin)
                    ListTile(
                      leading: const Icon(Icons.storage, color: Color(0xFF34D399)),
                      title: const Text('Database Connection (Supabase)', style: TextStyle(color: Colors.white, fontSize: 13)),
                      trailing: Text(
                        config.supabase?.status == 'connected' ? 'Connected' : 'Configure',
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.bold,
                          color: config.supabase?.status == 'connected' ? const Color(0xFF34D399) : const Color(0xFF94A3B8),
                        ),
                      ),
                      onTap: () {
                        Navigator.pop(context);
                        onOpenDatabaseConnection();
                      },
                    ),
                  if (isAdmin || perms.canSyncData)
                    ListTile(
                      leading: Icon(
                        Icons.sync,
                        color: const Color(0xFF34D399),
                      ),
                      title: Text(
                        isSyncing ? 'Synchronizing...' : 'Sync Live Database Now',
                        style: const TextStyle(color: Colors.white, fontSize: 13),
                      ),
                      onTap: isSyncing
                          ? null
                          : () {
                              Navigator.pop(context);
                              onQuickSync();
                            },
                    ),
                  ListTile(
                    leading: const Icon(Icons.logout, color: Color(0xFFFCA5A5)),
                    title: const Text('Logout', style: TextStyle(color: Color(0xFFFCA5A5), fontSize: 13, fontWeight: FontWeight.bold)),
                    onTap: () {
                      Navigator.pop(context);
                      onLogout();
                    },
                  ),
                ],
              ),
            ),

            // Footer
            Container(
              padding: const EdgeInsets.all(12),
              color: const Color(0xFF020617),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(config.phone, style: const TextStyle(color: Color(0xFF94A3B8), fontSize: 11, fontFamily: 'monospace')),
                  const Text('v2.4 Online', style: TextStyle(color: Color(0xFF64748B), fontSize: 10)),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
