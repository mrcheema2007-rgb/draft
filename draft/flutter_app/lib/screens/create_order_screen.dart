import 'package:flutter/material.dart';
import '../models/models.dart';
import '../services/api_service.dart';

class CreateOrderScreen extends StatefulWidget {
  final ApiService api;
  final AppUser currentUser;
  final StoreConfig config;
  final ValueChanged<String> showSnack;

  const CreateOrderScreen({
    super.key,
    required this.api,
    required this.currentUser,
    required this.config,
    required this.showSnack,
  });

  @override
  State<CreateOrderScreen> createState() => _CreateOrderScreenState();
}

class _CreateOrderScreenState extends State<CreateOrderScreen> {
  List<Map<String, dynamic>> _dbProducts = [];
  bool _loadingProducts = true;
  String _searchProduct = '';
  Map<String, dynamic>? _selectedDbProduct;
  final _dbQtyCtrl = TextEditingController(text: '1');
  final _dbRemarksCtrl = TextEditingController();

  // Manual item
  bool _showManual = false;
  final _manualNameCtrl = TextEditingController();
  final _manualUnitCtrl = TextEditingController();
  final _manualQtyCtrl = TextEditingController(text: '1');
  final _manualRemarksCtrl = TextEditingController();

  // Order state
  final List<PurchaseOrderItem> _items = [];
  final _generalRemarksCtrl = TextEditingController();
  bool _submitting = false;

  @override
  void initState() {
    super.initState();
    _loadProducts();
  }

  Future<void> _loadProducts() async {
    try {
      final prods = await widget.api.fetchOrderProducts();
      if (mounted) setState(() => _dbProducts = prods);
    } catch (_) {
    } finally {
      if (mounted) setState(() => _loadingProducts = false);
    }
  }

  void _addDbItem() {
    if (_selectedDbProduct == null) return;
    final qty = double.tryParse(_dbQtyCtrl.text) ?? 1.0;
    if (qty <= 0) return;

    setState(() {
      _items.add(PurchaseOrderItem(
        id: 'item-${DateTime.now().millisecondsSinceEpoch}-${_items.length}',
        itemSource: 'database',
        productId: _selectedDbProduct!['id']?.toString(),
        sku: _selectedDbProduct!['sku']?.toString() ?? '',
        itemName: _selectedDbProduct!['name']?.toString() ?? '',
        unit: _selectedDbProduct!['unit']?.toString() ?? 'Pcs',
        quantity: qty,
        remarks: _dbRemarksCtrl.text.trim(),
      ));
      _selectedDbProduct = null;
      _searchProduct = '';
      _dbQtyCtrl.text = '1';
      _dbRemarksCtrl.clear();
    });
  }

  void _addManualItem() {
    final name = _manualNameCtrl.text.trim();
    if (name.length < 2) return;
    final qty = double.tryParse(_manualQtyCtrl.text) ?? 1.0;
    if (qty <= 0) return;

    setState(() {
      _items.add(PurchaseOrderItem(
        id: 'manual-${DateTime.now().millisecondsSinceEpoch}-${_items.length}',
        itemSource: 'manual',
        itemName: name,
        unit: _manualUnitCtrl.text.trim(),
        quantity: qty,
        remarks: _manualRemarksCtrl.text.trim(),
      ));
      _manualNameCtrl.clear();
      _manualUnitCtrl.clear();
      _manualQtyCtrl.text = '1';
      _manualRemarksCtrl.clear();
      _showManual = false;
    });
  }

  Future<void> _submitOrder() async {
    if (_items.isEmpty) {
      widget.showSnack('Please add at least 1 item to the order.');
      return;
    }
    setState(() => _submitting = true);
    try {
      final order = await widget.api.createOrder(_items, _generalRemarksCtrl.text);
      widget.showSnack('Purchase Order ${order.orderNumber} created successfully.');
      setState(() {
        _items.clear();
        _generalRemarksCtrl.clear();
      });
    } catch (e) {
      widget.showSnack(e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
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
            // Header Banner
            Card(
              color: const Color(0xFF0F172A),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Row(
                  children: [
                    const Icon(Icons.assignment, color: Color(0xFFF59E0B), size: 28),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text('Create Purchase Order', style: TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.bold)),
                          Text('Requested by: ${widget.currentUser.fullName}', style: const TextStyle(color: Color(0xFF94A3B8), fontSize: 11)),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),

            // DB Product Selection Card
            Card(
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Text('Select Product from Inventory', style: TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: Color(0xFF0F172A))),
                        if (_loadingProducts)
                          const SizedBox(
                            width: 14,
                            height: 14,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    TextField(
                      decoration: const InputDecoration(
                        hintText: 'Filter products by name or SKU...',
                        prefixIcon: Icon(Icons.search, size: 18),
                        isDense: true,
                        border: OutlineInputBorder(),
                      ),
                      onChanged: (val) => setState(() => _searchProduct = val),
                    ),
                    const SizedBox(height: 8),
                    DropdownButtonFormField<Map<String, dynamic>>(
                      decoration: const InputDecoration(
                        border: OutlineInputBorder(),
                        hintText: 'Choose Database Item...',
                      ),
                      initialValue: _selectedDbProduct,
                      items: _dbProducts
                          .where((p) {
                            final q = _searchProduct.trim().toLowerCase();
                            if (q.isEmpty) return true;
                            final name = (p['name'] ?? '').toString().toLowerCase();
                            final sku = (p['sku'] ?? '').toString().toLowerCase();
                            return name.contains(q) || sku.contains(q);
                          })
                          .map((p) {
                        return DropdownMenuItem<Map<String, dynamic>>(
                          value: p,
                          child: Text('${p['name']} (${p['sku']})', overflow: TextOverflow.ellipsis),
                        );
                      }).toList(),
                      onChanged: (val) => setState(() => _selectedDbProduct = val),
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        Expanded(
                          child: TextField(
                            controller: _dbQtyCtrl,
                            keyboardType: TextInputType.number,
                            decoration: const InputDecoration(labelText: 'Quantity', border: OutlineInputBorder()),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          flex: 2,
                          child: TextField(
                            controller: _dbRemarksCtrl,
                            decoration: const InputDecoration(labelText: 'Remarks (Optional)', border: OutlineInputBorder()),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    ElevatedButton.icon(
                      onPressed: _selectedDbProduct == null ? null : _addDbItem,
                      style: ElevatedButton.styleFrom(
                        backgroundColor: const Color(0xFFF59E0B),
                        foregroundColor: const Color(0xFF0F172A),
                        minimumSize: const Size.fromHeight(40),
                      ),
                      icon: const Icon(Icons.add, size: 18),
                      label: const Text('Add Database Item', style: TextStyle(fontWeight: FontWeight.bold)),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),

            // Manual Item Toggle Card
            Card(
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Column(
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Text('Can\'t find item in database?', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Color(0xFF475569))),
                        TextButton.icon(
                          onPressed: () => setState(() => _showManual = !_showManual),
                          icon: Icon(_showManual ? Icons.remove : Icons.add_circle_outline, size: 16),
                          label: Text(_showManual ? 'Close Form' : 'Add Custom Item', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold)),
                        ),
                      ],
                    ),
                    if (_showManual) ...[
                      const SizedBox(height: 8),
                      TextField(
                        controller: _manualNameCtrl,
                        decoration: const InputDecoration(labelText: 'Item Name *', border: OutlineInputBorder()),
                      ),
                      const SizedBox(height: 8),
                      Row(
                        children: [
                          Expanded(
                            child: TextField(
                              controller: _manualUnitCtrl,
                              decoration: const InputDecoration(labelText: 'Unit (Coil, Pcs)', border: OutlineInputBorder()),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: TextField(
                              controller: _manualQtyCtrl,
                              keyboardType: TextInputType.number,
                              decoration: const InputDecoration(labelText: 'Quantity *', border: OutlineInputBorder()),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      TextField(
                        controller: _manualRemarksCtrl,
                        decoration: const InputDecoration(labelText: 'Remarks', border: OutlineInputBorder()),
                      ),
                      const SizedBox(height: 8),
                      ElevatedButton.icon(
                        onPressed: _addManualItem,
                        style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF1E293B), foregroundColor: Colors.white),
                        icon: const Icon(Icons.add, size: 18),
                        label: const Text('Add Custom Item to Order'),
                      ),
                    ],
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),

            // Added Items List
            Card(
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text('Order Items (${_items.length})', style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Color(0xFF0F172A))),
                        Text('${_items.fold(0.0, (acc, i) => acc + i.quantity)} total qty', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Color(0xFFD97706), fontFamily: 'monospace')),
                      ],
                    ),
                    const SizedBox(height: 8),
                    if (_items.isEmpty)
                      const Padding(
                        padding: EdgeInsets.all(16),
                        child: Center(child: Text('No items added to this order yet', style: TextStyle(color: Color(0xFF94A3B8), fontSize: 12))),
                      )
                    else
                      ListView.builder(
                        shrinkWrap: true,
                        physics: const NeverScrollableScrollPhysics(),
                        itemCount: _items.length,
                        itemBuilder: (context, index) {
                          final item = _items[index];
                          return ListTile(
                            title: Text(item.itemName, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
                            subtitle: Text('Qty: ${item.quantity} ${item.unit} ${item.remarks.isNotEmpty ? '· ${item.remarks}' : ''}', style: const TextStyle(fontSize: 11)),
                            trailing: IconButton(
                              icon: const Icon(Icons.delete_outline, color: Color(0xFFE11D48)),
                              onPressed: () => setState(() => _items.removeAt(index)),
                            ),
                          );
                        },
                      ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _generalRemarksCtrl,
                      decoration: const InputDecoration(labelText: 'General Order Remarks (Optional)', border: OutlineInputBorder()),
                    ),
                    const SizedBox(height: 12),
                    ElevatedButton.icon(
                      onPressed: _submitting || _items.isEmpty ? null : _submitOrder,
                      style: ElevatedButton.styleFrom(
                        backgroundColor: const Color(0xFFF59E0B),
                        foregroundColor: const Color(0xFF0F172A),
                        minimumSize: const Size.fromHeight(48),
                      ),
                      icon: _submitting
                          ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                          : const Icon(Icons.send),
                      label: const Text('Submit Purchase Order', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14)),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
