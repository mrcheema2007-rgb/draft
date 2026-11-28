import 'package:flutter/material.dart';
import '../models/models.dart';
import '../services/api_service.dart';
import '../utils/order_pdf.dart';

class CreateOrderTab extends StatefulWidget {
  final ApiService api;
  final AppUser currentUser;
  final VoidCallback onOrderSubmitted;

  const CreateOrderTab({
    super.key,
    required this.api,
    required this.currentUser,
    required this.onOrderSubmitted,
  });

  @override
  State<CreateOrderTab> createState() => _CreateOrderTabState();
}

class _CreateOrderTabState extends State<CreateOrderTab> {
  final _orderNumberCtrl = TextEditingController();
  final _searchCtrl = TextEditingController();
  final _remarksCtrl = TextEditingController();

  List<dynamic> _products = [];
  bool _loadingProducts = true;
  bool _submitting = false;
  final List<PurchaseOrderItem> _items = [];
  PurchaseOrder? _submittedOrder;

  @override
  void initState() {
    super.initState();
    _loadProducts();
  }

  @override
  void dispose() {
    _orderNumberCtrl.dispose();
    _searchCtrl.dispose();
    _remarksCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadProducts() async {
    setState(() => _loadingProducts = true);
    try {
      final list = await widget.api.fetchOrderProducts();
      if (mounted) setState(() => _products = list);
    } catch (_) {
    } finally {
      if (mounted) setState(() => _loadingProducts = false);
    }
  }

  void _showSnack(String msg) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg)));
  }

  Future<void> _showAddDatabaseProductDialog() async {
    String q = '';
    await showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) {
          final filtered = _products.where((p) {
            final name = (p['name'] ?? '').toString().toLowerCase();
            final sku = (p['sku'] ?? '').toString().toLowerCase();
            return q.isEmpty || name.contains(q.toLowerCase()) || sku.contains(q.toLowerCase());
          }).toList();

          return AlertDialog(
            title: const Text('Select Database Product'),
            content: SizedBox(
              width: 520,
              height: 400,
              child: Column(
                children: [
                  TextField(
                    decoration: const InputDecoration(
                      prefixIcon: Icon(Icons.search),
                      hintText: 'Search product name or SKU...',
                      border: OutlineInputBorder(),
                    ),
                    onChanged: (v) => setDialogState(() => q = v),
                  ),
                  const SizedBox(height: 10),
                  Expanded(
                    child: _loadingProducts
                        ? const Center(child: CircularProgressIndicator())
                        : ListView.separated(
                            itemCount: filtered.length,
                            separatorBuilder: (_, __) => const Divider(height: 1),
                            itemBuilder: (_, idx) {
                              final p = filtered[idx];
                              return ListTile(
                                title: Text(p['name']?.toString() ?? ''),
                                subtitle: Text(
                                  'Unit: ${p['unit'] ?? 'Pcs'} · Available: ${p['quantity'] ?? 0}',
                                ),
                                trailing: FilledButton(
                                  onPressed: () {
                                    Navigator.pop(ctx);
                                    _promptQuantityForProduct(p);
                                  },
                                  child: const Text('Select'),
                                ),
                              );
                            },
                          ),
                  ),
                ],
              ),
            ),
            actions: [
              TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Close')),
            ],
          );
        },
      ),
    );
  }

  Future<void> _promptQuantityForProduct(dynamic prod) async {
    final qtyCtrl = TextEditingController(text: '1');
    final remCtrl = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(prod['name']?.toString() ?? 'Product'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: qtyCtrl,
              keyboardType: const TextInputType.numberWithOptions(decimal: true),
              decoration: const InputDecoration(
                labelText: 'Required Quantity *',
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: remCtrl,
              decoration: const InputDecoration(
                labelText: 'Remarks (Optional)',
                border: OutlineInputBorder(),
              ),
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Add')),
        ],
      ),
    );
    if (ok == true) {
      final qty = double.tryParse(qtyCtrl.text.trim()) ?? 0;
      if (qty <= 0) {
        _showSnack('Quantity must be greater than 0.');
        return;
      }
      setState(() {
        _items.add(PurchaseOrderItem(
          id: 'db-${DateTime.now().millisecondsSinceEpoch}',
          itemSource: 'database',
          productId: prod['id']?.toString(),
          sku: prod['sku']?.toString() ?? '',
          itemName: prod['name']?.toString() ?? '',
          unit: prod['unit']?.toString() ?? 'Pcs',
          quantity: qty,
          remarks: remCtrl.text.trim(),
        ));
      });
    }
  }

  Future<void> _showAddManualItemDialog() async {
    final nameCtrl = TextEditingController();
    final unitCtrl = TextEditingController();
    final qtyCtrl = TextEditingController(text: '1');
    final remCtrl = TextEditingController();

    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('+ Add Manual Item'),
        content: SizedBox(
          width: 420,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: nameCtrl,
                decoration: const InputDecoration(
                  labelText: 'Item Name *',
                  border: OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: unitCtrl,
                decoration: const InputDecoration(
                  labelText: 'Unit (Optional)',
                  border: OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: qtyCtrl,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                decoration: const InputDecoration(
                  labelText: 'Required Quantity *',
                  border: OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: remCtrl,
                decoration: const InputDecoration(
                  labelText: 'Remarks (Optional)',
                  border: OutlineInputBorder(),
                ),
              ),
            ],
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Add Manual Item')),
        ],
      ),
    );

    if (ok == true) {
      final name = nameCtrl.text.trim();
      final qty = double.tryParse(qtyCtrl.text.trim()) ?? 0;
      if (name.isEmpty || qty <= 0) {
        _showSnack('Item Name and valid positive Quantity are required.');
        return;
      }
      setState(() {
        _items.add(PurchaseOrderItem(
          id: 'man-${DateTime.now().millisecondsSinceEpoch}',
          itemSource: 'manual',
          itemName: name,
          unit: unitCtrl.text.trim(),
          quantity: qty,
          remarks: remCtrl.text.trim(),
        ));
      });
    }
  }

  Future<void> _submitOrder() async {
    final orderNo = _orderNumberCtrl.text.trim();
    if (orderNo.isEmpty) {
      _showSnack('Please enter an Order Number.');
      return;
    }
    if (_items.isEmpty) {
      _showSnack('Please add at least one item.');
      return;
    }

    setState(() => _submitting = true);
    try {
      final order = await widget.api.createOrder(
        _items,
        _remarksCtrl.text,
      );
      setState(() => _submittedOrder = order);
      widget.onOrderSubmitted();
      _showSnack('Order ${order.orderNumber} submitted!');
    } catch (e) {
      _showSnack(e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  PurchaseOrder _buildDraftOrder() {
    final totalQty = _items.fold<double>(0, (s, i) => s + i.quantity);
    return PurchaseOrder(
      id: 'draft',
      orderNumber: _orderNumberCtrl.text.trim(),
      orderDate: DateTime.now().toIso8601String(),
      requestedByName: widget.currentUser.fullName,
      requestedByUsername: widget.currentUser.username,
      items: _items,
      totalItems: _items.length,
      totalQuantity: totalQty,
      generalRemarks: _remarksCtrl.text.trim(),
      status: 'Draft',
      approvalRemarks: '',
      approvedByName: '',
    );
  }

  @override
  Widget build(BuildContext context) {
    if (_submittedOrder != null) {
      final order = _submittedOrder!;
      return Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 640),
          child: Card(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(Icons.check_circle, color: Colors.green, size: 48),
                  const SizedBox(height: 12),
                  Text('Order ${order.orderNumber} Submitted',
                      style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
                  const SizedBox(height: 6),
                  Text('${order.totalItems} items · Status: ${order.status}'),
                  const SizedBox(height: 20),
                  Wrap(
                    spacing: 12,
                    runSpacing: 12,
                    children: [
                      FilledButton.icon(
                        onPressed: () => OrderPdfService.downloadOrder(order),
                        icon: const Icon(Icons.download),
                        label: const Text('Download PDF'),
                      ),
                      OutlinedButton.icon(
                        onPressed: () => OrderPdfService.printOrder(order),
                        icon: const Icon(Icons.print),
                        label: const Text('Print PDF'),
                      ),
                      TextButton(
                        onPressed: () {
                          setState(() {
                            _submittedOrder = null;
                            _orderNumberCtrl.clear();
                            _items.clear();
                            _remarksCtrl.clear();
                          });
                        },
                        child: const Text('Create Another Order'),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      );
    }

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          color: const Color(0xFF0F172A),
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Create Purchase Order',
                    style: TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.bold)),
                const SizedBox(height: 12),
                TextField(
                  controller: _orderNumberCtrl,
                  onChanged: (_) => setState(() {}),
                  style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold),
                  decoration: const InputDecoration(
                    labelText: 'Order Number *',
                    labelStyle: TextStyle(color: Color(0xFFF59E0B)),
                    hintText: 'Enter Order No. (e.g. PO-1001)',
                    hintStyle: TextStyle(color: Colors.white54),
                    enabledBorder: OutlineInputBorder(borderSide: BorderSide(color: Colors.white24)),
                    focusedBorder: OutlineInputBorder(borderSide: BorderSide(color: Color(0xFFF59E0B))),
                  ),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        Wrap(
          spacing: 12,
          runSpacing: 12,
          children: [
            FilledButton.icon(
              onPressed: _showAddDatabaseProductDialog,
              icon: const Icon(Icons.storage),
              label: const Text('Add Product from Database'),
            ),
            FilledButton.tonalIcon(
              onPressed: _showAddManualItemDialog,
              icon: const Icon(Icons.add),
              label: const Text('+ Add Manual Item'),
            ),
          ],
        ),
        const SizedBox(height: 16),
        Card(
          child: Column(
            children: [
              ListTile(
                title: Text('Order Items (${_items.length})',
                    style: const TextStyle(fontWeight: FontWeight.bold)),
              ),
              const Divider(height: 1),
              if (_items.isEmpty)
                const Padding(
                  padding: EdgeInsets.all(24),
                  child: Text('No items added yet.'),
                )
              else
                ...List.generate(_items.length, (i) {
                  final item = _items[i];
                  return ListTile(
                    title: Text(item.itemName),
                    subtitle: Text(
                      '${item.itemSource == 'manual' ? 'Manual' : 'Database'} · Qty: ${item.quantity} ${item.unit}',
                    ),
                    trailing: IconButton(
                      icon: const Icon(Icons.delete_outline, color: Colors.red),
                      onPressed: () => setState(() => _items.removeAt(i)),
                    ),
                  );
                }),
            ],
          ),
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _remarksCtrl,
          maxLines: 2,
          decoration: const InputDecoration(
            labelText: 'General Remarks (Optional)',
            border: OutlineInputBorder(),
          ),
        ),
        const SizedBox(height: 16),
        Wrap(
          spacing: 12,
          runSpacing: 12,
          children: [
            OutlinedButton.icon(
              onPressed: _items.isEmpty || _orderNumberCtrl.text.trim().isEmpty
                  ? null
                  : () => OrderPdfService.downloadOrder(_buildDraftOrder()),
              icon: const Icon(Icons.picture_as_pdf),
              label: const Text('Generate PDF'),
            ),
            OutlinedButton.icon(
              onPressed: _items.isEmpty || _orderNumberCtrl.text.trim().isEmpty
                  ? null
                  : () => OrderPdfService.printOrder(_buildDraftOrder()),
              icon: const Icon(Icons.print),
              label: const Text('Print PDF'),
            ),
            FilledButton.icon(
              onPressed: _submitting ? null : _submitOrder,
              style: FilledButton.styleFrom(
                backgroundColor: const Color(0xFFF59E0B),
                foregroundColor: const Color(0xFF0F172A),
              ),
              icon: const Icon(Icons.send),
              label: Text(_submitting ? 'Submitting...' : 'Submit Order'),
            ),
          ],
        ),
      ],
    );
  }
}

class OrdersListTab extends StatefulWidget {
  final ApiService api;
  final bool adminView;

  const OrdersListTab({super.key, required this.api, required this.adminView});

  @override
  State<OrdersListTab> createState() => _OrdersListTabState();
}

class _OrdersListTabState extends State<OrdersListTab> {
  List<PurchaseOrder> _orders = [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(covariant OrdersListTab oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.adminView != widget.adminView) {
      _load();
    }
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final list = await widget.api.fetchOrders();
      if (mounted) setState(() => _orders = list);
    } catch (e) {
      if (mounted) setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _changeStatus(PurchaseOrder order, String status) async {
    final remCtrl = TextEditingController(text: order.approvalRemarks);
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('$status Order ${order.orderNumber}'),
        content: TextField(
          controller: remCtrl,
          decoration: const InputDecoration(
            labelText: 'Admin Approval Remarks (Optional)',
            border: OutlineInputBorder(),
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: Text(status)),
        ],
      ),
    );
    if (ok == true) {
      try {
        await widget.api.reviewOrder(order.id, status, remCtrl.text);
        await _load();
      } catch (e) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
          );
        }
      }
    }
    remCtrl.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Center(child: CircularProgressIndicator());
    if (_error != null) {
      return Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(_error!, style: const TextStyle(color: Colors.red)),
            const SizedBox(height: 8),
            FilledButton(onPressed: _load, child: const Text('Retry')),
          ],
        ),
      );
    }
    if (_orders.isEmpty) {
      return const Center(child: Text('No purchase orders found.'));
    }

    return RefreshIndicator(
      onRefresh: _load,
      child: ListView.builder(
        padding: const EdgeInsets.all(16),
        itemCount: _orders.length,
        itemBuilder: (_, idx) {
          final order = _orders[idx];
          return Card(
            margin: const EdgeInsets.only(bottom: 12),
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(order.orderNumber,
                          style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15)),
                      Chip(label: Text(order.status)),
                    ],
                  ),
                  Text('By ${order.requestedByName} · ${order.totalItems} items · Total Qty: ${order.totalQuantity}'),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      OutlinedButton.icon(
                        onPressed: () => OrderPdfService.downloadOrder(order),
                        icon: const Icon(Icons.download, size: 16),
                        label: const Text('Download PDF'),
                      ),
                      OutlinedButton.icon(
                        onPressed: () => OrderPdfService.printOrder(order),
                        icon: const Icon(Icons.print, size: 16),
                        label: const Text('Print'),
                      ),
                      if (widget.adminView && order.status == 'Pending') ...[
                        FilledButton(
                          onPressed: () => _changeStatus(order, 'Approved'),
                          child: const Text('Approve'),
                        ),
                        FilledButton.tonal(
                          onPressed: () => _changeStatus(order, 'Rejected'),
                          child: const Text('Reject'),
                        ),
                      ],
                    ],
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}
