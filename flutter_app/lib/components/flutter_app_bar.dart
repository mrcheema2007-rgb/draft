import 'package:flutter/material.dart';
import '../models/models.dart';

class FlutterAppBar extends StatelessWidget implements PreferredSizeWidget {
  final StoreConfig config;
  final bool isRefreshing;
  final VoidCallback onRefresh;
  final VoidCallback onOpenDrawer;
  final VoidCallback? onOpenDatabase;
  final bool isAdmin;
  final VoidCallback? onLogout;
  final String? activeSectionTitle;

  const FlutterAppBar({
    super.key,
    required this.config,
    required this.isRefreshing,
    required this.onRefresh,
    required this.onOpenDrawer,
    this.onOpenDatabase,
    this.isAdmin = false,
    this.onLogout,
    this.activeSectionTitle,
  });

  @override
  Size get preferredSize => const Size.fromHeight(kToolbarHeight);

  @override
  Widget build(BuildContext context) {
    return AppBar(
      backgroundColor: const Color(0xFF0F172A),
      foregroundColor: Colors.white,
      elevation: 1,
      leading: IconButton(
        icon: const Icon(Icons.menu),
        onPressed: onOpenDrawer,
        tooltip: 'Open Navigation Menu',
      ),
      titleSpacing: 0,
      title: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(6),
            decoration: BoxDecoration(
              color: const Color(0xFFF59E0B),
              borderRadius: BorderRadius.circular(8),
            ),
            child: const Icon(Icons.bolt, color: Color(0xFF0F172A), size: 18),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              activeSectionTitle ?? config.shopName,
              style: const TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.bold,
                color: Colors.white,
              ),
              overflow: TextOverflow.ellipsis,
            ),
          ),
        ],
      ),
      actions: [
        if (isAdmin && onOpenDatabase != null)
          IconButton(
            icon: Icon(
              Icons.storage,
              color: config.supabase?.status == 'connected'
                  ? const Color(0xFF34D399)
                  : const Color(0xFFCBD5E1),
            ),
            onPressed: onOpenDatabase,
            tooltip: 'Supabase Database',
          ),
        IconButton(
          icon: isRefreshing
              ? const SizedBox(
                  width: 18,
                  height: 18,
                  child: CircularProgressIndicator(
                    strokeWidth: 2,
                    valueColor: AlwaysStoppedAnimation<Color>(Color(0xFFF59E0B)),
                  ),
                )
              : const Icon(Icons.refresh),
          onPressed: isRefreshing ? null : onRefresh,
          tooltip: 'Refresh Live Data',
        ),
        Container(
          margin: const EdgeInsets.symmetric(horizontal: 4),
          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 3),
          decoration: BoxDecoration(
            color: const Color(0xFF1E293B),
            borderRadius: BorderRadius.circular(6),
          ),
          child: const Text(
            'EN',
            style: TextStyle(
              color: Color(0xFFF59E0B),
              fontWeight: FontWeight.bold,
              fontSize: 11,
              fontFamily: 'monospace',
            ),
          ),
        ),
        if (onLogout != null)
          IconButton(
            icon: const Icon(Icons.logout, color: Color(0xFFFCA5A5)),
            onPressed: onLogout,
            tooltip: 'Logout',
          ),
        const SizedBox(width: 4),
      ],
    );
  }
}
