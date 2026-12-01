export interface Product {
  id: string;
  accessId: string;
  sku: string;
  barcode: string;
  name: string;
  nameUrdu: string;
  category: string;
  categoryUrdu?: string;
  brand: string;
  unit: string;
  quantity: number;
  minStockAlert: number;
  costPrice: number;
  salePrice: number;
  location: string;
  lastSyncedAt: string;
  syncStatus: 'synced' | 'local_modified' | 'pending' | 'conflict';
  notes?: string;
}

export interface SaleItem {
  productId: string;
  name: string;
  nameUrdu: string;
  sku: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  costPrice: number;
  total: number;
}

export interface Sale {
  id: string;
  invoiceNumber: string;
  customerName: string;
  customerPhone?: string;
  paymentType: 'cash' | 'credit_khata' | 'online_easypaisa';
  items: SaleItem[];
  subtotal: number;
  discount: number;
  tax: number;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  profit: number;
  date: string;
  cashier: string;
  notes?: string;
  syncedToAccess: boolean;
}

export interface Customer {
  id: string;
  name: string;
  nameUrdu?: string;
  phone: string;
  type: 'electrician' | 'contractor' | 'retail_customer' | 'wholesaler';
  totalPurchases: number;
  balanceDue: number;
  lastPaymentDate: string;
}

export interface Supplier {
  id: string;
  name: string;
  nameUrdu?: string;
  phone: string;
  contactPerson: string;
  category: string;
  totalPurchases: number;
  amountPaid: number;
  balancePayable: number; // Party Payable!
  lastPaymentDate: string;
  status: string;
}

export interface Purchase {
  id: string;
  billNumber: string;
  supplierName: string;
  date: string;
  totalAmount: number;
  amountPaid: number;
  balancePayable: number;
  itemsCount: number;
  notes?: string;
}

export interface SyncLog {
  id: string;
  timestamp: string;
  source: 'ms_access_file' | 'realtime_agent' | 'web_pos' | 'manual_push';
  recordsProcessed: number;
  recordsAdded: number;
  recordsUpdated: number;
  status: 'success' | 'warning' | 'error';
  details: string;
}

export interface SupabaseConfig {
  projectUrl: string;
  publishableKey: string;
  status: 'connected' | 'disconnected' | 'connection_failed';
  lastTestedAt?: string;
  errorMessage?: string;
}

export interface StoreConfig {
  shopName: string;
  shopNameUrdu: string;
  tagline: string;
  address: string;
  phone: string;
  proprietor: string;
  currency: string;
  currencySymbol: string;
  accessDbFileName: string;
  autoSyncIntervalSeconds: number;
  autoSyncEnabled: boolean;
  supabase?: SupabaseConfig;
}

export interface ExecutiveMetrics {
  todayBills: Sale[];
  todayRevenue: number;
  todayProfit: number;
  todayBillsCount: number;
  totalSalesRevenue: number;
  totalProfitEarned: number;
  totalPurchasesValue: number;
  totalStockItems: number;
  totalStockCostValue: number;
  totalStockRetailValue: number;
  potentialProfit: number;
  totalPartyPayable: number;
  totalCustomerDue: number;
  lowStockCount: number;
  lowStockItems: Product[];
  invoicesStats: {
    totalBilled: number;
    totalPaid: number;
    totalUnpaid: number;
    count: number;
  };
  suppliers: Supplier[];
  purchases: Purchase[];
  categoryStats?: Record<string, { count: number; totalStock: number; value: number }>;
}

export type UserRole = 'admin' | 'staff';

export interface UserPermissions {
  viewDashboard: boolean;
  viewBills: boolean;
  viewStock: boolean;
  viewKhata: boolean;
  viewLowStock: boolean;
  canSyncData: boolean;
}

export interface AppUser {
  id: string;
  fullName: string;
  username: string;
  email?: string;
  role: UserRole;
  isActive: boolean;
  permissions: UserPermissions;
  createdAt: string;
  lastLoginAt?: string | null;
}

export type PurchaseOrderStatus = 'Pending' | 'Approved' | 'Rejected' | 'Processing' | 'Completed';

export interface PurchaseOrderItem {
  id: string;
  itemSource: 'database' | 'manual';
  productId?: string | null;
  sku?: string;
  itemName: string;
  unit: string;
  quantity: number;
  remarks?: string;
}

export interface PurchaseOrder {
  id: string;
  companyName?: string;
  orderNumber: string;
  orderDate: string;
  requestedByUserId: string;
  requestedByName: string;
  requestedByUsername: string;
  items: PurchaseOrderItem[];
  totalItems: number;
  totalQuantity: number;
  generalRemarks?: string;
  status: PurchaseOrderStatus;
  approvalRemarks?: string;
  approvedByName?: string;
  reviewedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type Language = 'en' | 'ur';

export type FlutterTab =
  | 'dashboard'
  | 'today_bills'
  | 'current_stock'
  | 'khata_parties'
  | 'low_stock'
  | 'create_order'
  | 'my_orders'
  | 'admin_orders'
  | 'users'
  | 'access_data'
  | 'flutter_code'
  | 'settings';
