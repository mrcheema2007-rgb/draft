/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import { 
  Product, 
  Sale, 
  Customer, 
  Supplier,
  StoreConfig, 
  Language, 
  FlutterTab, 
  ExecutiveMetrics,
  SupabaseConfig,
  AppUser
} from './types';
import { FlutterAppBar } from './components/flutter/FlutterAppBar';
import { FlutterBottomNav } from './components/flutter/FlutterBottomNav';
import { FlutterDashboardView } from './components/flutter/FlutterDashboardView';
import { FlutterTodayBillsView } from './components/flutter/FlutterTodayBillsView';
import { FlutterCurrentStockView } from './components/flutter/FlutterCurrentStockView';
import { FlutterKhataPartiesView } from './components/flutter/FlutterKhataPartiesView';
import { FlutterLowStockView } from './components/flutter/FlutterLowStockView';
import { FlutterCodeExportModal } from './components/flutter/FlutterCodeExportModal';
import { SideNavDrawer } from './components/navigation/SideNavDrawer';
import { DatabaseConnectionModal } from './components/DatabaseConnectionModal';
import { ThermalReceiptModal } from './components/ThermalReceiptModal';
import { LoginScreen } from './components/auth/LoginScreen';
import { UserManagementView } from './components/users/UserManagementView';
import { CreateOrderView } from './components/orders/CreateOrderView';
import { MyOrdersView } from './components/orders/MyOrdersView';
import { AdminOrderManagementView } from './components/orders/AdminOrderManagementView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { apiUrl } from './utils/api';

import { 
  Smartphone, 
  RefreshCw, 
  CheckCircle2, 
  Code2,
  ShieldAlert
} from 'lucide-react';

function getFirstAllowedTab(user: AppUser): FlutterTab {
  if (user.role === 'admin') return 'dashboard';
  const p = user.permissions;
  if (p.viewDashboard) return 'dashboard';
  if (p.viewBills) return 'today_bills';
  if (p.viewStock) return 'current_stock';
  if (p.viewKhata) return 'khata_parties';
  if (p.viewLowStock) return 'low_stock';
  return 'create_order';
}

function isTabAllowed(user: AppUser, tab: FlutterTab): boolean {
  if (user.role === 'admin') return true;
  if (tab === 'create_order' || tab === 'my_orders') return true;
  const p = user.permissions;
  switch (tab) {
    case 'dashboard':
      return Boolean(p.viewDashboard);
    case 'today_bills':
      return Boolean(p.viewBills);
    case 'current_stock':
      return Boolean(p.viewStock);
    case 'khata_parties':
      return Boolean(p.viewKhata);
    case 'low_stock':
      return Boolean(p.viewLowStock);
    default:
      return false;
  }
}

export default function App() {
  const [lang, setLang] = useState<Language>('en');
  
  // Authentication State (tokens kept in memory + HttpOnly cookie only)
  const [authChecking, setAuthChecking] = useState(true);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [loginShopName, setLoginShopName] = useState('Al Haseeb Electric Store');
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);

  // Primary Mobile App Navigation Tab
  const [flutterTab, setFlutterTab] = useState<FlutterTab>('dashboard');
  
  // Device Frame Shell Toggle (on desktop, renders inside smartphone frame)
  const [isPhoneShell, setIsPhoneShell] = useState(false);
  
  // Modals
  const [isFlutterCodeOpen, setIsFlutterCodeOpen] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isDatabaseModalOpen, setIsDatabaseModalOpen] = useState(false);
  const [activeReceiptSale, setActiveReceiptSale] = useState<Sale | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Core Data States
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  
  const [metrics, setMetrics] = useState<ExecutiveMetrics>({
    todayBills: [],
    todayRevenue: 0,
    todayProfit: 0,
    todayBillsCount: 0,
    totalSalesRevenue: 0,
    totalProfitEarned: 0,
    totalPurchasesValue: 0,
    totalStockItems: 0,
    totalStockCostValue: 0,
    totalStockRetailValue: 0,
    potentialProfit: 0,
    totalPartyPayable: 0,
    totalCustomerDue: 0,
    lowStockCount: 0,
    lowStockItems: [],
    invoicesStats: {
      totalBilled: 0,
      totalPaid: 0,
      totalUnpaid: 0,
      count: 0
    },
    suppliers: [],
    purchases: []
  });

  const [config, setConfig] = useState<StoreConfig>({
    shopName: "Al Haseeb Electric Store",
    shopNameUrdu: "Al Haseeb Electric Store",
    tagline: "Wholesale & Retail Distributors of Cables, Switchgear & Appliances",
    address: "Main Electric Market, Circular Road, Lahore",
    phone: "+92 300 8451920 / +92 42 37654321",
    proprietor: "Muhammad Rizwan Cheema",
    currency: "PKR",
    currencySymbol: "Rs.",
    accessDbFileName: "ElectricStore_Inventory.accdb",
    autoSyncIntervalSeconds: 30,
    autoSyncEnabled: true
  });

  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  }, []);

  const clearSessionState = useCallback(() => {
    setCurrentUser(null);
    setAuthToken(null);
    setIsDrawerOpen(false);
    setIsDatabaseModalOpen(false);
    setIsFlutterCodeOpen(false);
    setActiveReceiptSale(null);
    setFlutterTab('dashboard');
  }, []);

  const authFetch = useCallback(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const headers = new Headers(init.headers || {});
    headers.set('X-Requested-With', 'XMLHttpRequest');
    if (authToken) {
      headers.set('Authorization', `Bearer ${authToken}`);
    }
    const target = typeof input === 'string' ? apiUrl(input) : input;
    const res = await fetch(target, {
      ...init,
      headers,
      credentials: 'include'
    });
    if (res.status === 401) {
      clearSessionState();
    }
    return res;
  }, [authToken, clearSessionState]);

  // Bootstrap authentication state on load
  useEffect(() => {
    let active = true;
    const bootstrapAuth = async () => {
      try {
        const statusRes = await fetch(apiUrl('/api/auth/status'), { credentials: 'include' });
        const statusData = await statusRes.json().catch(() => ({}));
        if (!active) return;
        if (statusData.shopName) {
          setLoginShopName(statusData.shopName);
        }
        setNeedsAdminSetup(Boolean(statusData.needsSetup));

        if (!statusData.needsSetup) {
          const meRes = await fetch(apiUrl('/api/auth/me'), {
            credentials: 'include',
            headers: { 'X-Requested-With': 'XMLHttpRequest' }
          });
          if (meRes.ok) {
            const meData = await meRes.json().catch(() => ({}));
            if (active && meData.success && meData.user) {
              setCurrentUser(meData.user);
              setAuthToken(meData.token || null);
              setFlutterTab(getFirstAllowedTab(meData.user));
            }
          }
        }
      } catch (err) {
        console.error('Error checking auth status:', err);
      } finally {
        if (active) setAuthChecking(false);
      }
    };
    bootstrapAuth();
    return () => {
      active = false;
    };
  }, []);

  const handleLoginSuccess = useCallback((user: AppUser, token: string) => {
    setCurrentUser(user);
    setAuthToken(token);
    setFlutterTab(getFirstAllowedTab(user));
    showToast(`Welcome, ${user.fullName}`);
  }, [showToast]);

  const handleLogout = useCallback(async () => {
    try {
      await fetch(apiUrl('/api/auth/logout'), {
        method: 'POST',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {})
        }
      });
    } catch {
      // Clear local session regardless
    } finally {
      clearSessionState();
      showToast('Logged out successfully.');
    }
  }, [authToken, clearSessionState, showToast]);

  // Ensure current tab stays permitted for logged-in user
  useEffect(() => {
    if (currentUser && !isTabAllowed(currentUser, flutterTab)) {
      setFlutterTab(getFirstAllowedTab(currentUser));
    }
  }, [currentUser, flutterTab]);

  // Live Data Loader (runs only when authenticated)
  const loadStoreData = useCallback(async (quiet = false) => {
    if (!currentUser) return;
    try {
      if (!quiet) setLoading(true);
      else setIsRefreshing(true);

      const isAdmin = currentUser.role === 'admin';
      const perms = currentUser.permissions;

      const invPromise = (isAdmin || perms.viewDashboard || perms.viewStock || perms.viewLowStock)
        ? authFetch('/api/inventory').then(r => r.json()).catch(() => ({}))
        : Promise.resolve({});
      const salesPromise = (isAdmin || perms.viewDashboard || perms.viewBills)
        ? authFetch('/api/sales').then(r => r.json()).catch(() => ({}))
        : Promise.resolve({});
      const custPromise = (isAdmin || perms.viewDashboard || perms.viewKhata)
        ? authFetch('/api/customers').then(r => r.json()).catch(() => ({}))
        : Promise.resolve({});
      const supPromise = (isAdmin || perms.viewDashboard || perms.viewKhata)
        ? authFetch('/api/suppliers').then(r => r.json()).catch(() => ({}))
        : Promise.resolve({});
      const confPromise = authFetch('/api/store/config').then(r => r.json()).catch(() => ({}));
      const metricsPromise = authFetch('/api/analytics').then(r => r.json()).catch(() => ({}));

      const [invRes, salesRes, custRes, supRes, confRes, metricsRes] = await Promise.all([
        invPromise,
        salesPromise,
        custPromise,
        supPromise,
        confPromise,
        metricsPromise
      ]);

      if (invRes.success) setProducts(invRes.products);
      if (salesRes.success) setSales(salesRes.sales);
      if (custRes.success) setCustomers(custRes.customers);
      if (supRes.success) setSuppliers(supRes.suppliers);
      if (confRes.success) setConfig(confRes.config);
      if (metricsRes.success && metricsRes.metrics) {
        setMetrics(metricsRes.metrics);
      }
    } catch (err) {
      console.error('Error fetching live store metrics:', err);
    } finally {
      if (!quiet) setLoading(false);
      setIsRefreshing(false);
    }
  }, [currentUser, authFetch]);

  useEffect(() => {
    if (!currentUser) return;
    loadStoreData();

    // Auto-refresh every 12 seconds to keep live store metrics updated
    const timer = setInterval(() => {
      loadStoreData(true);
    }, 12000);

    return () => clearInterval(timer);
  }, [currentUser, loadStoreData]);

  const handleTriggerSync = async () => {
    setIsSyncing(true);
    try {
      const res = await authFetch('/api/sync/status');
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast(err.message || 'You do not have permission to sync data.');
        return;
      }
      await loadStoreData(true);
      showToast(`Synchronized with ${config.accessDbFileName}`);
    } finally {
      setTimeout(() => setIsSyncing(false), 800);
    }
  };

  const handleUpdateConfig = async (newConfig: Partial<StoreConfig>) => {
    const res = await authFetch('/api/store/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newConfig)
    });
    const result = await res.json();
    if (result.success) {
      setConfig(result.config);
      showToast('Store settings saved.');
    }
  };

  const handleSaveSupabaseConfig = async (supabaseConfig: SupabaseConfig) => {
    await handleUpdateConfig({ supabase: supabaseConfig });
  };

  // Auth loading state
  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-100 flex flex-col items-center justify-center p-4 text-slate-700">
        <RefreshCw className="w-7 h-7 animate-spin text-amber-500 mb-3" />
        <p className="text-xs font-medium text-slate-500">Checking store session...</p>
      </div>
    );
  }

  // Unauthenticated gate -> Login Screen
  if (!currentUser) {
    return (
      <>
        <LoginScreen
          shopName={loginShopName}
          needsSetup={needsAdminSetup}
          onLoginSuccess={handleLoginSuccess}
          onSetupComplete={() => setNeedsAdminSetup(false)}
        />
        {toastMessage && (
          <div className="fixed bottom-6 right-4 z-50 bg-slate-900 text-white px-3.5 py-2.5 rounded-2xl shadow-xl border border-slate-800 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="font-medium">{toastMessage}</span>
          </div>
        )}
      </>
    );
  }

  const isAdmin = currentUser.role === 'admin';
  const perms = currentUser.permissions;

  // Calculate today's bills for the mobile view
  const todayStr = new Date().toISOString().split('T')[0];
  const todayBills = metrics.todayBills?.length > 0 
    ? metrics.todayBills 
    : sales.filter(s => (s.date || '').startsWith(todayStr));

  const lowStockItems = metrics.lowStockItems?.length > 0
    ? metrics.lowStockItems
    : products.filter(p => p.quantity <= p.minStockAlert);

  const hasAnyScreenAccess = true;
  const isStandaloneTab =
    flutterTab === 'users' ||
    flutterTab === 'create_order' ||
    flutterTab === 'my_orders' ||
    flutterTab === 'admin_orders';

  const sectionTitles: Partial<Record<FlutterTab, string>> = {
    dashboard: 'Dashboard & Sales Summary',
    today_bills: 'Bills & Sales History',
    current_stock: 'Current Inventory & Stock',
    khata_parties: 'Parties & Khata Ledger',
    low_stock: 'Low Stock Alerts',
    create_order: 'Create Purchase Order',
    my_orders: 'My Orders',
    admin_orders: 'Order Management',
    users: 'User Management'
  };

  // Primary Cross-Platform Workspace Content (Responsive Desktop Sidebar + Mobile/Tablet App)
  const appWorkspaceContent = (
    <div className="min-h-screen bg-slate-100 flex-1 min-w-0 flex flex-col text-slate-900">
      
      {/* Top App Bar */}
      <FlutterAppBar
        config={config}
        lang={lang}
        onToggleLang={() => setLang(lang === 'ur' ? 'en' : 'ur')}
        isRefreshing={isRefreshing}
        onRefresh={() => loadStoreData(false)}
        onOpenFlutterCode={isAdmin ? () => setIsFlutterCodeOpen(true) : undefined}
        onOpenDrawer={() => setIsDrawerOpen(true)}
        onOpenDatabase={isAdmin ? () => setIsDatabaseModalOpen(true) : undefined}
        isShellMode={isPhoneShell}
        onToggleShellMode={() => setIsPhoneShell(!isPhoneShell)}
        isAdmin={isAdmin}
        onLogout={handleLogout}
        activeSectionTitle={sectionTitles[flutterTab] || config.shopName}
      />

      {/* Main Responsive Viewport */}
      <main
        className={`flex-1 w-full mx-auto ${
          isPhoneShell
            ? 'max-w-md p-3 sm:p-4'
            : 'max-w-7xl px-3 sm:px-6 lg:px-8 py-4 sm:py-6'
        }`}
      >
        {!hasAnyScreenAccess ? (
          <div className="py-16 px-5 text-center bg-white rounded-3xl border border-slate-200 shadow-xs space-y-3 mt-4">
            <ShieldAlert className="w-10 h-10 text-amber-500 mx-auto" />
            <h2 className="text-sm font-bold text-slate-900">No Sections Enabled</h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              Your account currently has no dashboard tabs assigned. Please ask the Store Administrator to enable permissions for your Staff profile.
            </p>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-2 px-4 py-2.5 bg-slate-900 text-white rounded-xl text-xs font-bold"
            >
              Sign Out
            </button>
          </div>
        ) : loading && !isStandaloneTab ? (
          <div className="py-24 text-center space-y-3">
            <RefreshCw className="w-7 h-7 animate-spin mx-auto text-amber-500" />
            <p className="text-xs text-slate-500 font-medium font-mono">
              Fetching Live Store Records...
            </p>
          </div>
        ) : (
          <>
            {flutterTab === 'dashboard' && (isAdmin || perms.viewDashboard) && (
              <FlutterDashboardView
                metrics={metrics}
                sales={sales}
                config={config}
                lang={lang}
                onNavigateTab={(tab) => {
                  if (isTabAllowed(currentUser, tab)) {
                    setFlutterTab(tab);
                  } else {
                    showToast('Access restricted for your account.');
                  }
                }}
                onOpenReceiptModal={(sale) => setActiveReceiptSale(sale)}
              />
            )}

            {flutterTab === 'today_bills' && (isAdmin || perms.viewBills) && (
              <FlutterTodayBillsView
                bills={todayBills}
                allSales={sales}
                config={config}
                lang={lang}
                onOpenReceiptModal={(sale) => setActiveReceiptSale(sale)}
              />
            )}

            {flutterTab === 'current_stock' && (isAdmin || perms.viewStock) && (
              <FlutterCurrentStockView
                products={products}
                config={config}
                lang={lang}
                isAdmin={isAdmin}
              />
            )}

            {flutterTab === 'khata_parties' && (isAdmin || perms.viewKhata) && (
              <FlutterKhataPartiesView
                suppliers={suppliers}
                customers={customers}
                config={config}
                lang={lang}
              />
            )}

            {flutterTab === 'low_stock' && (isAdmin || perms.viewLowStock) && (
              <FlutterLowStockView
                lowStockItems={lowStockItems}
                config={config}
                lang={lang}
              />
            )}

            {flutterTab === 'create_order' && (
              <CreateOrderView
                currentUser={currentUser}
                config={config}
                authFetch={authFetch}
                showToast={showToast}
                onNavigateTab={(tab) => setFlutterTab(tab)}
              />
            )}

            {flutterTab === 'my_orders' && (
              <MyOrdersView
                currentUser={currentUser}
                config={config}
                authFetch={authFetch}
                showToast={showToast}
                onNavigateTab={(tab) => setFlutterTab(tab)}
              />
            )}

            {flutterTab === 'admin_orders' && isAdmin && (
              <AdminOrderManagementView
                config={config}
                authFetch={authFetch}
                showToast={showToast}
                onNavigateTab={(tab) => setFlutterTab(tab)}
              />
            )}

            {flutterTab === 'users' && isAdmin && (
              <UserManagementView
                currentUser={currentUser}
                authFetch={authFetch}
                showToast={showToast}
              />
            )}
          </>
        )}
      </main>

      {/* Bottom Navigation Bar (Mobile & Tablet only when not in Phone Shell) */}
      <FlutterBottomNav
        activeTab={flutterTab}
        setActiveTab={setFlutterTab}
        lang={lang}
        todayBillsCount={todayBills.length}
        lowStockCount={lowStockItems.length}
        currentUser={currentUser}
        isShellMode={isPhoneShell}
      />

    </div>
  );

  const sideNavigation = (
    <SideNavDrawer
      isOpen={isDrawerOpen}
      onClose={() => setIsDrawerOpen(false)}
      config={config}
      currentUser={currentUser}
      flutterTab={flutterTab}
      setFlutterTab={setFlutterTab}
      lowStockCount={lowStockItems.length}
      todayBillsCount={todayBills.length}
      onOpenFlutterCode={() => setIsFlutterCodeOpen(true)}
      onOpenDatabaseConnection={() => setIsDatabaseModalOpen(true)}
      onQuickSync={handleTriggerSync}
      isSyncing={isSyncing}
      isPhoneShell={isPhoneShell}
      onTogglePhoneShell={() => setIsPhoneShell(!isPhoneShell)}
      onLogout={handleLogout}
      desktopDocked={!isPhoneShell}
    />
  );

  return (
    <>
      {isPhoneShell ? (
        /* Smartphone Shell Frame Preview on Desktop */
        <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-3 sm:p-6 select-none">
          
          {/* Top Bar for frame */}
          <div className="mb-3 flex items-center justify-between w-full max-w-[420px] text-xs text-slate-300">
            <span className="font-semibold flex items-center gap-1.5 text-amber-400">
              <Smartphone className="w-4 h-4" />
              <span>Mobile Preview Frame</span>
            </span>

            <div className="flex items-center gap-2">
              {isAdmin && (
                <button
                  onClick={() => setIsFlutterCodeOpen(true)}
                  className="text-amber-400 hover:text-amber-300 font-mono text-[11px] underline flex items-center gap-1"
                >
                  <Code2 className="w-3.5 h-3.5" />
                  <span>Flutter Code</span>
                </button>
              )}

              <button
                onClick={() => setIsPhoneShell(false)}
                className="text-slate-400 hover:text-white"
              >
                Full Screen
              </button>
            </div>
          </div>

          {/* Smartphone Hardware Frame */}
          <div className="relative w-full max-w-[410px] h-[850px] bg-slate-900 rounded-[50px] p-3 shadow-2xl ring-1 ring-slate-800 overflow-hidden flex flex-col border-4 border-slate-800">
            {/* Dynamic Island / Speaker */}
            <div className="absolute top-4 left-1/2 -translate-x-1/2 w-28 h-5 bg-black rounded-full z-50 flex items-center justify-center">
              <div className="w-3 h-3 rounded-full bg-slate-900 mr-2" />
              <div className="w-10 h-1 rounded-full bg-slate-900" />
            </div>

            <div className="w-full h-full rounded-[40px] overflow-hidden bg-slate-100 relative flex flex-col">
              <div className="flex-1 overflow-y-auto overflow-x-hidden no-scrollbar">
                {appWorkspaceContent}
              </div>
            </div>
          </div>

          {sideNavigation}
        </div>
      ) : (
        <div className="min-h-screen bg-slate-100 flex">
          {sideNavigation}
          {appWorkspaceContent}
        </div>
      )}

      <OfflineIndicator />

      {/* Supabase Database Connection Modal (Admin only) */}
      {isAdmin && (
        <DatabaseConnectionModal
          isOpen={isDatabaseModalOpen}
          onClose={() => setIsDatabaseModalOpen(false)}
          config={config}
          onSaveSupabaseConfig={handleSaveSupabaseConfig}
          showToast={showToast}
          authFetch={authFetch}
        />
      )}

      {/* Flutter Source Code Modal (Admin only) */}
      {isAdmin && (
        <FlutterCodeExportModal
          isOpen={isFlutterCodeOpen}
          onClose={() => setIsFlutterCodeOpen(false)}
        />
      )}

      {/* Thermal Receipt Print Modal */}
      {activeReceiptSale && (
        <ThermalReceiptModal
          sale={activeReceiptSale}
          config={config}
          lang={lang}
          onClose={() => setActiveReceiptSale(null)}
        />
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-20 right-4 z-50 bg-slate-900 text-white px-3.5 py-2.5 rounded-2xl shadow-xl border border-slate-800 text-xs flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="font-medium">{toastMessage}</span>
        </div>
      )}
    </>
  );
}
