class UserPermissions {
  bool viewDashboard;
  bool viewBills;
  bool viewStock;
  bool viewKhata;
  bool viewLowStock;
  bool canSyncData;

  UserPermissions({
    this.viewDashboard = true,
    this.viewBills = true,
    this.viewStock = true,
    this.viewKhata = false,
    this.viewLowStock = true,
    this.canSyncData = false,
  });

  factory UserPermissions.fromJson(Map<String, dynamic>? json) {
    final j = json ?? {};
    return UserPermissions(
      viewDashboard: j['viewDashboard'] == true,
      viewBills: j['viewBills'] == true,
      viewStock: j['viewStock'] == true,
      viewKhata: j['viewKhata'] == true,
      viewLowStock: j['viewLowStock'] == true,
      canSyncData: j['canSyncData'] == true,
    );
  }

  Map<String, dynamic> toJson() => {
        'viewDashboard': viewDashboard,
        'viewBills': viewBills,
        'viewStock': viewStock,
        'viewKhata': viewKhata,
        'viewLowStock': viewLowStock,
        'canSyncData': canSyncData,
      };
}

class AppUser {
  final String id;
  final String fullName;
  final String username;
  final String role;
  final bool isActive;
  final UserPermissions permissions;

  AppUser({
    required this.id,
    required this.fullName,
    required this.username,
    required this.role,
    required this.isActive,
    required this.permissions,
  });

  bool get isAdmin => role == 'admin';

  factory AppUser.fromJson(Map<String, dynamic> json) {
    return AppUser(
      id: json['id']?.toString() ?? '',
      fullName: json['fullName']?.toString() ?? '',
      username: json['username']?.toString() ?? '',
      role: json['role'] == 'admin' ? 'admin' : 'staff',
      isActive: json['isActive'] != false,
      permissions: UserPermissions.fromJson(
        json['permissions'] is Map<String, dynamic>
            ? json['permissions'] as Map<String, dynamic>
            : null,
      ),
    );
  }
}

class Product {
  final String id;
  final String accessId;
  final String sku;
  final String barcode;
  final String name;
  final String nameUrdu;
  final String category;
  final String brand;
  final String unit;
  final int quantity;
  final int minStockAlert;
  final double costPrice;
  final double salePrice;
  final String location;
  final String lastSyncedAt;
  final String syncStatus;
  final String? notes;

  Product({
    required this.id,
    required this.accessId,
    required this.sku,
    required this.barcode,
    required this.name,
    required this.nameUrdu,
    required this.category,
    required this.brand,
    required this.unit,
    required this.quantity,
    required this.minStockAlert,
    required this.costPrice,
    required this.salePrice,
    required this.location,
    required this.lastSyncedAt,
    required this.syncStatus,
    this.notes,
  });

  factory Product.fromJson(Map<String, dynamic> json) {
    return Product(
      id: json['id']?.toString() ?? '',
      accessId: json['accessId']?.toString() ?? '',
      sku: json['sku']?.toString() ?? '',
      barcode: json['barcode']?.toString() ?? '',
      name: json['name']?.toString() ?? '',
      nameUrdu: json['nameUrdu']?.toString() ?? '',
      category: json['category']?.toString() ?? 'General',
      brand: json['brand']?.toString() ?? '',
      unit: json['unit']?.toString() ?? 'Pcs',
      quantity: (json['quantity'] ?? 0) as int,
      minStockAlert: (json['minStockAlert'] ?? 5) as int,
      costPrice: (json['costPrice'] ?? 0).toDouble(),
      salePrice: (json['salePrice'] ?? 0).toDouble(),
      location: json['location']?.toString() ?? '',
      lastSyncedAt: json['lastSyncedAt']?.toString() ?? '',
      syncStatus: json['syncStatus']?.toString() ?? 'synced',
      notes: json['notes']?.toString(),
    );
  }
}

class SaleItem {
  final String productId;
  final String name;
  final String nameUrdu;
  final String sku;
  final String unit;
  final double quantity;
  final double unitPrice;
  final double costPrice;
  final double total;

  SaleItem({
    required this.productId,
    required this.name,
    required this.nameUrdu,
    required this.sku,
    required this.unit,
    required this.quantity,
    required this.unitPrice,
    required this.costPrice,
    required this.total,
  });

  factory SaleItem.fromJson(Map<String, dynamic> json) {
    return SaleItem(
      productId: json['productId']?.toString() ?? '',
      name: json['name']?.toString() ?? '',
      nameUrdu: json['nameUrdu']?.toString() ?? '',
      sku: json['sku']?.toString() ?? '',
      unit: json['unit']?.toString() ?? 'Pcs',
      quantity: (json['quantity'] ?? 0).toDouble(),
      unitPrice: (json['unitPrice'] ?? 0).toDouble(),
      costPrice: (json['costPrice'] ?? 0).toDouble(),
      total: (json['total'] ?? 0).toDouble(),
    );
  }
}

class Sale {
  final String id;
  final String invoiceNumber;
  final String customerName;
  final String? customerPhone;
  final String paymentType; // 'cash' | 'credit_khata' | 'online_easypaisa'
  final List<SaleItem> items;
  final double subtotal;
  final double discount;
  final double tax;
  final double totalAmount;
  final double amountPaid;
  final double balanceDue;
  final double profit;
  final String date;
  final String cashier;
  final String? notes;
  final bool syncedToAccess;

  Sale({
    required this.id,
    required this.invoiceNumber,
    required this.customerName,
    this.customerPhone,
    required this.paymentType,
    required this.items,
    required this.subtotal,
    required this.discount,
    required this.tax,
    required this.totalAmount,
    required this.amountPaid,
    required this.balanceDue,
    required this.profit,
    required this.date,
    required this.cashier,
    this.notes,
    required this.syncedToAccess,
  });

  factory Sale.fromJson(Map<String, dynamic> json) {
    final rawItems = (json['items'] as List?) ?? [];
    return Sale(
      id: json['id']?.toString() ?? '',
      invoiceNumber: json['invoiceNumber']?.toString() ?? '',
      customerName: json['customerName']?.toString() ?? 'Walk-in Customer',
      customerPhone: json['customerPhone']?.toString(),
      paymentType: json['paymentType']?.toString() ?? 'cash',
      items: rawItems.map((e) => SaleItem.fromJson(Map<String, dynamic>.from(e))).toList(),
      subtotal: (json['subtotal'] ?? 0).toDouble(),
      discount: (json['discount'] ?? 0).toDouble(),
      tax: (json['tax'] ?? 0).toDouble(),
      totalAmount: (json['totalAmount'] ?? 0).toDouble(),
      amountPaid: (json['amountPaid'] ?? 0).toDouble(),
      balanceDue: (json['balanceDue'] ?? 0).toDouble(),
      profit: (json['profit'] ?? 0).toDouble(),
      date: json['date']?.toString() ?? '',
      cashier: json['cashier']?.toString() ?? 'Store Cashier',
      notes: json['notes']?.toString(),
      syncedToAccess: json['syncedToAccess'] == true,
    );
  }
}

class Customer {
  final String id;
  final String name;
  final String? nameUrdu;
  final String phone;
  final String type; // 'electrician' | 'contractor' | 'retail_customer' | 'wholesaler'
  final double totalPurchases;
  final double balanceDue;
  final String lastPaymentDate;

  Customer({
    required this.id,
    required this.name,
    this.nameUrdu,
    required this.phone,
    required this.type,
    required this.totalPurchases,
    required this.balanceDue,
    required this.lastPaymentDate,
  });

  factory Customer.fromJson(Map<String, dynamic> json) {
    return Customer(
      id: json['id']?.toString() ?? '',
      name: json['name']?.toString() ?? '',
      nameUrdu: json['nameUrdu']?.toString(),
      phone: json['phone']?.toString() ?? '',
      type: json['type']?.toString() ?? 'retail_customer',
      totalPurchases: (json['totalPurchases'] ?? 0).toDouble(),
      balanceDue: (json['balanceDue'] ?? 0).toDouble(),
      lastPaymentDate: json['lastPaymentDate']?.toString() ?? '',
    );
  }
}

class Supplier {
  final String id;
  final String name;
  final String? nameUrdu;
  final String phone;
  final String contactPerson;
  final String category;
  final double totalPurchases;
  final double amountPaid;
  final double balancePayable;
  final String lastPaymentDate;
  final String status;

  Supplier({
    required this.id,
    required this.name,
    this.nameUrdu,
    required this.phone,
    required this.contactPerson,
    required this.category,
    required this.totalPurchases,
    required this.amountPaid,
    required this.balancePayable,
    required this.lastPaymentDate,
    required this.status,
  });

  factory Supplier.fromJson(Map<String, dynamic> json) {
    return Supplier(
      id: json['id']?.toString() ?? '',
      name: json['name']?.toString() ?? '',
      nameUrdu: json['nameUrdu']?.toString(),
      phone: json['phone']?.toString() ?? '',
      contactPerson: json['contactPerson']?.toString() ?? '',
      category: json['category']?.toString() ?? 'General',
      totalPurchases: (json['totalPurchases'] ?? 0).toDouble(),
      amountPaid: (json['amountPaid'] ?? 0).toDouble(),
      balancePayable: (json['balancePayable'] ?? 0).toDouble(),
      lastPaymentDate: json['lastPaymentDate']?.toString() ?? '',
      status: json['status']?.toString() ?? 'active',
    );
  }
}

class Purchase {
  final String id;
  final String billNumber;
  final String supplierName;
  final String date;
  final double totalAmount;
  final double amountPaid;
  final double balancePayable;
  final int itemsCount;
  final String? notes;

  Purchase({
    required this.id,
    required this.billNumber,
    required this.supplierName,
    required this.date,
    required this.totalAmount,
    required this.amountPaid,
    required this.balancePayable,
    required this.itemsCount,
    this.notes,
  });

  factory Purchase.fromJson(Map<String, dynamic> json) {
    return Purchase(
      id: json['id']?.toString() ?? '',
      billNumber: json['billNumber']?.toString() ?? '',
      supplierName: json['supplierName']?.toString() ?? '',
      date: json['date']?.toString() ?? '',
      totalAmount: (json['totalAmount'] ?? 0).toDouble(),
      amountPaid: (json['amountPaid'] ?? 0).toDouble(),
      balancePayable: (json['balancePayable'] ?? 0).toDouble(),
      itemsCount: (json['itemsCount'] ?? 0) as int,
      notes: json['notes']?.toString(),
    );
  }
}

class SupabaseConfig {
  final String projectUrl;
  final String publishableKey;
  final String status;
  final String? lastTestedAt;
  final String? errorMessage;

  SupabaseConfig({
    required this.projectUrl,
    required this.publishableKey,
    required this.status,
    this.lastTestedAt,
    this.errorMessage,
  });

  factory SupabaseConfig.fromJson(Map<String, dynamic>? json) {
    final j = json ?? {};
    return SupabaseConfig(
      projectUrl: j['projectUrl']?.toString() ?? '',
      publishableKey: j['publishableKey']?.toString() ?? '',
      status: j['status']?.toString() ?? 'disconnected',
      lastTestedAt: j['lastTestedAt']?.toString(),
      errorMessage: j['errorMessage']?.toString(),
    );
  }
}

class StoreConfig {
  final String shopName;
  final String shopNameUrdu;
  final String tagline;
  final String address;
  final String phone;
  final String proprietor;
  final String currency;
  final String currencySymbol;
  final String accessDbFileName;
  final int autoSyncIntervalSeconds;
  final bool autoSyncEnabled;
  final SupabaseConfig? supabase;

  StoreConfig({
    this.shopName = 'Al Haseeb Electric Store',
    this.shopNameUrdu = 'Al Haseeb Electric Store',
    this.tagline = 'Wholesale & Retail Distributors of Cables, Switchgear & Appliances',
    this.address = 'Main Electric Market, Circular Road, Lahore',
    this.phone = '+92 300 8451920 / +92 42 37654321',
    this.proprietor = 'Muhammad Rizwan Cheema',
    this.currency = 'PKR',
    this.currencySymbol = 'Rs.',
    this.accessDbFileName = 'ElectricStore_Inventory.accdb',
    this.autoSyncIntervalSeconds = 30,
    this.autoSyncEnabled = true,
    this.supabase,
  });

  factory StoreConfig.fromJson(Map<String, dynamic>? json) {
    final j = json ?? {};
    return StoreConfig(
      shopName: j['shopName']?.toString() ?? 'Al Haseeb Electric Store',
      shopNameUrdu: j['shopNameUrdu']?.toString() ?? 'Al Haseeb Electric Store',
      tagline: j['tagline']?.toString() ?? 'Wholesale & Retail Distributors of Cables, Switchgear & Appliances',
      address: j['address']?.toString() ?? 'Main Electric Market, Circular Road, Lahore',
      phone: j['phone']?.toString() ?? '+92 300 8451920 / +92 42 37654321',
      proprietor: j['proprietor']?.toString() ?? 'Muhammad Rizwan Cheema',
      currency: j['currency']?.toString() ?? 'PKR',
      currencySymbol: j['currencySymbol']?.toString() ?? 'Rs.',
      accessDbFileName: j['accessDbFileName']?.toString() ?? 'ElectricStore_Inventory.accdb',
      autoSyncIntervalSeconds: (j['autoSyncIntervalSeconds'] ?? 30) as int,
      autoSyncEnabled: j['autoSyncEnabled'] != false,
      supabase: j['supabase'] is Map<String, dynamic>
          ? SupabaseConfig.fromJson(j['supabase'] as Map<String, dynamic>)
          : null,
    );
  }
}

class InvoicesStats {
  final double totalBilled;
  final double totalPaid;
  final double totalUnpaid;
  final int count;

  InvoicesStats({
    required this.totalBilled,
    required this.totalPaid,
    required this.totalUnpaid,
    required this.count,
  });

  factory InvoicesStats.fromJson(Map<String, dynamic>? json) {
    final j = json ?? {};
    return InvoicesStats(
      totalBilled: (j['totalBilled'] ?? 0).toDouble(),
      totalPaid: (j['totalPaid'] ?? 0).toDouble(),
      totalUnpaid: (j['totalUnpaid'] ?? 0).toDouble(),
      count: (j['count'] ?? 0) as int,
    );
  }
}

class ExecutiveMetrics {
  final List<Sale> todayBills;
  final double todayRevenue;
  final double todayProfit;
  final int todayBillsCount;
  final double totalSalesRevenue;
  final double totalProfitEarned;
  final double totalPurchasesValue;
  final int totalStockItems;
  final double totalStockCostValue;
  final double totalStockRetailValue;
  final double potentialProfit;
  final double totalPartyPayable;
  final double totalCustomerDue;
  final int lowStockCount;
  final List<Product> lowStockItems;
  final InvoicesStats invoicesStats;
  final List<Supplier> suppliers;
  final List<Purchase> purchases;

  ExecutiveMetrics({
    required this.todayBills,
    required this.todayRevenue,
    required this.todayProfit,
    required this.todayBillsCount,
    required this.totalSalesRevenue,
    required this.totalProfitEarned,
    required this.totalPurchasesValue,
    required this.totalStockItems,
    required this.totalStockCostValue,
    required this.totalStockRetailValue,
    required this.potentialProfit,
    required this.totalPartyPayable,
    required this.totalCustomerDue,
    required this.lowStockCount,
    required this.lowStockItems,
    required this.invoicesStats,
    required this.suppliers,
    required this.purchases,
  });

  factory ExecutiveMetrics.fromJson(Map<String, dynamic> json) {
    final rawTodayBills = (json['todayBills'] as List?) ?? [];
    final rawLowStock = (json['lowStockItems'] as List?) ?? [];
    final rawSuppliers = (json['suppliers'] as List?) ?? [];
    final rawPurchases = (json['purchases'] as List?) ?? [];

    return ExecutiveMetrics(
      todayBills: rawTodayBills.map((e) => Sale.fromJson(Map<String, dynamic>.from(e))).toList(),
      todayRevenue: (json['todayRevenue'] ?? 0).toDouble(),
      todayProfit: (json['todayProfit'] ?? 0).toDouble(),
      todayBillsCount: (json['todayBillsCount'] ?? 0) as int,
      totalSalesRevenue: (json['totalSalesRevenue'] ?? 0).toDouble(),
      totalProfitEarned: (json['totalProfitEarned'] ?? 0).toDouble(),
      totalPurchasesValue: (json['totalPurchasesValue'] ?? 0).toDouble(),
      totalStockItems: (json['totalStockItems'] ?? 0) as int,
      totalStockCostValue: (json['totalStockCostValue'] ?? 0).toDouble(),
      totalStockRetailValue: (json['totalStockRetailValue'] ?? 0).toDouble(),
      potentialProfit: (json['potentialProfit'] ?? 0).toDouble(),
      totalPartyPayable: (json['totalPartyPayable'] ?? 0).toDouble(),
      totalCustomerDue: (json['totalCustomerDue'] ?? 0).toDouble(),
      lowStockCount: (json['lowStockCount'] ?? 0) as int,
      lowStockItems: rawLowStock.map((e) => Product.fromJson(Map<String, dynamic>.from(e))).toList(),
      invoicesStats: InvoicesStats.fromJson(json['invoicesStats'] is Map<String, dynamic> ? json['invoicesStats'] as Map<String, dynamic> : null),
      suppliers: rawSuppliers.map((e) => Supplier.fromJson(Map<String, dynamic>.from(e))).toList(),
      purchases: rawPurchases.map((e) => Purchase.fromJson(Map<String, dynamic>.from(e))).toList(),
    );
  }
}

class PurchaseOrderItem {
  String id;
  String itemSource; // 'database' | 'manual'
  String? productId;
  String sku;
  String itemName;
  String unit;
  double quantity;
  String remarks;

  PurchaseOrderItem({
    required this.id,
    required this.itemSource,
    this.productId,
    this.sku = '',
    required this.itemName,
    this.unit = '',
    required this.quantity,
    this.remarks = '',
  });

  factory PurchaseOrderItem.fromJson(Map<String, dynamic> json) {
    return PurchaseOrderItem(
      id: json['id']?.toString() ?? '',
      itemSource: json['itemSource'] == 'manual' ? 'manual' : 'database',
      productId: json['productId']?.toString(),
      sku: json['sku']?.toString() ?? '',
      itemName: json['itemName']?.toString() ?? '',
      unit: json['unit']?.toString() ?? '',
      quantity: (json['quantity'] ?? 0).toDouble(),
      remarks: json['remarks']?.toString() ?? '',
    );
  }

  Map<String, dynamic> toSubmitJson() => {
        'itemSource': itemSource,
        'productId': productId,
        'itemName': itemName.trim(),
        'unit': unit.trim(),
        'quantity': quantity,
        'remarks': remarks.trim(),
      };
}

class PurchaseOrder {
  final String id;
  final String orderNumber;
  final String orderDate;
  final String requestedByName;
  final String requestedByUsername;
  final List<PurchaseOrderItem> items;
  final int totalItems;
  final double totalQuantity;
  final String generalRemarks;
  final String status;
  final String approvalRemarks;
  final String approvedByName;
  final String? reviewedAt;

  PurchaseOrder({
    required this.id,
    required this.orderNumber,
    required this.orderDate,
    required this.requestedByName,
    required this.requestedByUsername,
    required this.items,
    required this.totalItems,
    required this.totalQuantity,
    required this.generalRemarks,
    required this.status,
    required this.approvalRemarks,
    required this.approvedByName,
    this.reviewedAt,
  });

  factory PurchaseOrder.fromJson(Map<String, dynamic> json) {
    final rawItems = (json['items'] as List?) ?? [];
    return PurchaseOrder(
      id: json['id']?.toString() ?? '',
      orderNumber: json['orderNumber']?.toString() ?? '',
      orderDate: json['orderDate']?.toString() ?? '',
      requestedByName: json['requestedByName']?.toString() ?? '',
      requestedByUsername: json['requestedByUsername']?.toString() ?? '',
      items: rawItems
          .map((e) => PurchaseOrderItem.fromJson(Map<String, dynamic>.from(e)))
          .toList(),
      totalItems: (json['totalItems'] ?? rawItems.length) as int,
      totalQuantity: (json['totalQuantity'] ?? 0).toDouble(),
      generalRemarks: json['generalRemarks']?.toString() ?? '',
      status: json['status']?.toString() ?? 'Pending',
      approvalRemarks: json['approvalRemarks']?.toString() ?? '',
      approvedByName: json['approvedByName']?.toString() ?? '',
      reviewedAt: json['reviewedAt']?.toString(),
    );
  }
}
