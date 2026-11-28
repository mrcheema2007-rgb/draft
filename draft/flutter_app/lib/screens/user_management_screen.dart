import 'package:flutter/material.dart';
import '../models/models.dart';
import '../services/api_service.dart';

class UserManagementScreen extends StatefulWidget {
  final ApiService api;
  final AppUser currentUser;

  const UserManagementScreen({
    super.key,
    required this.api,
    required this.currentUser,
  });

  @override
  State<UserManagementScreen> createState() => _UserManagementScreenState();
}

class _UserManagementScreenState extends State<UserManagementScreen> {
  List<AppUser> _users = [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadUsers();
  }

  Future<void> _loadUsers() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final list = await widget.api.fetchUsers();
      if (mounted) setState(() => _users = list);
    } catch (e) {
      if (mounted) setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _snack(String msg) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg)));
  }

  Future<void> _openAddUserDialog() async {
    final fullNameCtrl = TextEditingController();
    final usernameCtrl = TextEditingController();
    final passwordCtrl = TextEditingController();
    String? dialogErr;

    await showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          title: const Text('+ Add User'),
          content: SizedBox(
            width: 380,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (dialogErr != null)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: Text(dialogErr!, style: const TextStyle(color: Colors.red, fontSize: 12)),
                  ),
                TextField(
                  controller: fullNameCtrl,
                  decoration: const InputDecoration(labelText: 'Full Name', border: OutlineInputBorder()),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: usernameCtrl,
                  decoration: const InputDecoration(labelText: 'Username', border: OutlineInputBorder()),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: passwordCtrl,
                  obscureText: true,
                  decoration: const InputDecoration(labelText: 'Password', border: OutlineInputBorder()),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
            FilledButton(
              onPressed: () async {
                try {
                  await widget.api.createUser(
                    fullNameCtrl.text,
                    usernameCtrl.text,
                    passwordCtrl.text,
                  );
                  if (ctx.mounted) Navigator.pop(ctx);
                  _snack('Staff user created successfully.');
                  _loadUsers();
                } catch (e) {
                  setDialogState(() => dialogErr = e.toString().replaceFirst('Exception: ', ''));
                }
              },
              child: const Text('Create User'),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _openEditUserDialog(AppUser user) async {
    final nameCtrl = TextEditingController(text: user.fullName);
    final perms = UserPermissions.fromJson(user.permissions.toJson());

    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          title: Text('Edit ${user.username}'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: nameCtrl,
                  decoration: const InputDecoration(labelText: 'Full Name', border: OutlineInputBorder()),
                ),
                if (!user.isAdmin) ...[
                  const SizedBox(height: 12),
                  CheckboxListTile(
                    title: const Text('Dashboard'),
                    value: perms.viewDashboard,
                    onChanged: (v) => setDialogState(() => perms.viewDashboard = v ?? false),
                  ),
                  CheckboxListTile(
                    title: const Text('Bills & Sales'),
                    value: perms.viewBills,
                    onChanged: (v) => setDialogState(() => perms.viewBills = v ?? false),
                  ),
                  CheckboxListTile(
                    title: const Text('Current Stock'),
                    value: perms.viewStock,
                    onChanged: (v) => setDialogState(() => perms.viewStock = v ?? false),
                  ),
                  CheckboxListTile(
                    title: const Text('Khata & Parties'),
                    value: perms.viewKhata,
                    onChanged: (v) => setDialogState(() => perms.viewKhata = v ?? false),
                  ),
                  CheckboxListTile(
                    title: const Text('Low Stock Alerts'),
                    value: perms.viewLowStock,
                    onChanged: (v) => setDialogState(() => perms.viewLowStock = v ?? false),
                  ),
                ],
              ],
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Save')),
          ],
        ),
      ),
    );

    if (ok == true) {
      try {
        await widget.api.updateUser(user.id, nameCtrl.text, user.isAdmin ? null : perms);
        _snack('User updated.');
        _loadUsers();
      } catch (e) {
        _snack(e.toString().replaceFirst('Exception: ', ''));
      }
    }
    nameCtrl.dispose();
  }

  Future<void> _resetPasswordDialog(AppUser user) async {
    final passCtrl = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('Reset Password (${user.username})'),
        content: TextField(
          controller: passCtrl,
          obscureText: true,
          decoration: const InputDecoration(labelText: 'New Password (min 6 chars)', border: OutlineInputBorder()),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Reset')),
        ],
      ),
    );
    if (ok == true) {
      try {
        await widget.api.resetUserPassword(user.id, passCtrl.text);
        _snack('Password reset successfully.');
      } catch (e) {
        _snack(e.toString().replaceFirst('Exception: ', ''));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Center(child: CircularProgressIndicator());
    if (_error != null) return Center(child: Text(_error!));

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text('User Management (${_users.length})',
                style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
            FilledButton.icon(
              onPressed: _openAddUserDialog,
              style: FilledButton.styleFrom(
                backgroundColor: const Color(0xFFF59E0B),
                foregroundColor: const Color(0xFF0F172A),
              ),
              icon: const Icon(Icons.person_add),
              label: const Text('+ Add User'),
            ),
          ],
        ),
        const SizedBox(height: 12),
        ..._users.map((u) => Card(
              margin: const EdgeInsets.only(bottom: 10),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${u.fullName} (@${u.username})',
                            style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 14),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            '${u.isAdmin ? 'Admin' : 'Staff'} · ${u.isActive ? 'Active' : 'Inactive'}',
                            style: const TextStyle(fontSize: 12, color: Colors.black54),
                          ),
                        ],
                      ),
                    ),
                    Wrap(
                      spacing: 2,
                      children: [
                        IconButton(
                          icon: const Icon(Icons.edit_outlined),
                          tooltip: 'Edit',
                          onPressed: () => _openEditUserDialog(u),
                        ),
                        IconButton(
                          icon: const Icon(Icons.key_outlined),
                          tooltip: 'Reset Password',
                          onPressed: () => _resetPasswordDialog(u),
                        ),
                        if (u.id != widget.currentUser.id)
                          IconButton(
                            icon: Icon(u.isActive ? Icons.block : Icons.check_circle_outline),
                            tooltip: u.isActive ? 'Deactivate' : 'Activate',
                            onPressed: () async {
                              try {
                                await widget.api.updateUserStatus(u.id, !u.isActive);
                                _loadUsers();
                              } catch (e) {
                                _snack(e.toString().replaceFirst('Exception: ', ''));
                              }
                            },
                          ),
                      ],
                    ),
                  ],
                ),
              ),
            )),
      ],
    );
  }
}
