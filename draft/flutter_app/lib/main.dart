import 'package:flutter/material.dart';
import 'models/models.dart';
import 'services/api_service.dart';
import 'components/flutter_app_bar.dart';
import 'components/flutter_bottom_nav.dart';
import 'components/side_nav_drawer.dart';
import 'components/thermal_receipt_modal.dart';
import 'screens/login_screen.dart';
import 'screens/dashboard_screen.dart';
import 'screens/today_bills_screen.dart';
import 'screens/current_stock_screen.dart';
import 'screens/khata_parties_screen.dart';
import 'screens/low_stock_screen.dart';
import 'screens/create_order_screen.dart';
import 'screens/orders_screen.dart';
import 'screens/user_management_screen.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const AlHaseebElectricApp());
}

class AlHaseebElectricApp extends StatelessWidget {
  const AlHaseebElectricApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Al Haseeb Electric Store',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFFF59E0B),
          primary: const Color(0xFF0F172A),
          secondary: const Color(0xFFF59E0B),
        ),
        scaffoldBackgroundColor: const Color(0xFFF1F5F9),
      ),
      home: const AppSessionGate(),
    );
  }
}

class AppSessionGate extends StatefulWidget {
  const AppSessionGate({super.key});

  @override
  State<AppSessionGate> createState() => _AppSessionGateState();
}

class _AppSessionGateState extends State<AppSessionGate> {
  final ApiService _api = ApiService();
  bool _initializing = true;
  bool _needsSetup = false;
  String _shopName = 'Al Haseeb Electric Store';
  AppUser? _currentUser;

  @override
  void initState() {
    super.initState();
    _bootstrap();
  }

  Future<void> _bootstrap() async {
    await _api.init();
    try {
      final status = await _api.getAuthStatus();
      _needsSetup = status['needsSetup'] == true;
      _shopName = status['shopName']?.toString() ?? _shopName;
      if (!_needsSetup) {
        _currentUser = await _api.fetchCurrentUser();
      }
    } catch (_) {
      // Allow retry via login screen
    } finally {
      if (mounted) setState(() => _initializing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_initializing) {
      return const Scaffold(
        body: Center(child: CircularProgressIndicator()),
      );
    }

    if (_currentUser == null) {
      return LoginScreen(
        api: _api,
        shopName: _shopName,
        needsSetup: _needsSetup,
        onLoginSuccess: (user) => setState(() {
          _needsSetup = false;
          _currentUser = user;
        }),
      );
    }

    return MainWorkspaceShell(
      api: _api,
      user: _currentUser!,
      shopName: _shopName,
      onLogout: () async {
        await _api.logout();
        if (mounted) setState(() => _currentUser = null);
      },
    );
  }
}

class MainWorkspaceShell extends StatefulWidget {
  final ApiService api;
  final AppUser user;
  final String shopName;
  final Future<void> Function() onLogout;

  const MainWorkspaceShell({
    super.key,
    required this.api,
    required this.user,
    required this.shopName,
    required this.onLogout,
  });

  @override
  State<MainWorkspaceShell> createState() => _MainWorkspaceShellState();
}

class _MainWorkspaceShellState extends State<MainWorkspaceShell> {
  final GlobalKey<ScaffoldState> _scaffoldKey = GlobalKey<ScaffoldState>();
  String _activeTab = 'dashboard';
  bool _loadingData = true;
  bool _isRefreshing = false;

  ExecutiveMetrics? _metrics;
  List<Sale> _sales = [];
  List<Product> _products = [];
  List<Customer> _customers = [];
  List<Supplier> _suppliers = [];
  StoreConfig _config = StoreConfig();

  Sale? _selectedReceiptSale;

  @override
  void initState() {
    super.initState();
    _refreshStoreData();
  }

  Future<void> _refreshStoreData() async {
    if (_isRefreshing) return;
    setState(() {
      _isRefreshing = true;
      if (_metrics == null) _loadingData = true;
    });

    try {
      final futures = await Future.wait([
        widget.api.fetchExecutiveMetrics().catchError((_) => ExecutiveMetrics(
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
          invoicesStats: InvoicesStats(totalBilled: 0, totalPaid: 0, totalUnpaid: 0, count: 0),
          suppliers: [],
          purchases: [],
        )),
        widget.api.fetchSales().catchError((_) => <Sale>[]),
        widget.api.fetchProducts().catchError((_) => <Product>[]),
        widget.api.fetchCustomers().catchError((_) => <Customer>[]),
        widget.api.fetchSuppliers().catchError((_) => <Supplier>[]),
        widget.api.fetchStoreConfig().catchError((_) => StoreConfig()),
      ]);

      if (mounted) {
        setState(() {
          _metrics = futures[0] as ExecutiveMetrics;
          _sales = futures[1] as List<Sale>;
          _products = futures[2] as List<Product>;
          _customers = futures[3] as List<Customer>;
          _suppliers = futures[4] as List<Supplier>;
          _config = futures[5] as StoreConfig;
        });
      }
    } catch (e) {
      if (e.toString().contains('Session expired')) {
        await widget.onLogout();
      }
    } finally {
      if (mounted) {
        setState(() {
          _loadingData = false;
          _isRefreshing = false;
        });
      }
    }
  }

  void _showSnack(String msg) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg)));
  }

  String _getSectionTitle() {
    switch (_activeTab) {
      case 'dashboard':
        return 'Executive Dashboard';
      case 'today_bills':
        return 'Bills & Sales History';
      case 'current_stock':
        return 'Store Inventory & Stock';
      case 'khata_parties':
        return 'Parties & Khata Ledger';
      case 'low_stock':
        return 'Low Stock Alerts';
      case 'create_order':
        return 'Create Purchase Order';
      case 'my_orders':
        return 'My Purchase Orders';
      case 'admin_orders':
        return 'Order Management';
      case 'users':
        return 'User Management';
      default:
        return _config.shopName;
    }
  }

  Widget _buildActiveScreen() {
    if (_loadingData) {
      return const Center(
        child: CircularProgressIndicator(
          valueColor: AlwaysStoppedAnimation<Color>(Color(0xFFF59E0B)),
        ),
      );
    }

    final lowStockItems = _products.where((p) => p.quantity <= p.minStockAlert).toList();

    switch (_activeTab) {
      case 'dashboard':
        return DashboardScreen(
          metrics: _metrics ??
              ExecutiveMetrics(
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
                invoicesStats: InvoicesStats(totalBilled: 0, totalPaid: 0, totalUnpaid: 0, count: 0),
                suppliers: [],
                purchases: [],
              ),
          sales: _sales,
          config: _config,
          onNavigateTab: (tab) => setState(() => _activeTab = tab),
          onOpenReceiptModal: (sale) => setState(() => _selectedReceiptSale = sale),
        );

      case 'today_bills':
        return TodayBillsScreen(
          bills: _sales,
          config: _config,
          onOpenReceiptModal: (sale) => setState(() => _selectedReceiptSale = sale),
        );

      case 'current_stock':
        return CurrentStockScreen(
          products: _products,
          config: _config,
        );

      case 'khata_parties':
        return KhataPartiesScreen(
          suppliers: _suppliers,
          customers: _customers,
          config: _config,
        );

      case 'low_stock':
        return LowStockScreen(
          lowStockItems: lowStockItems,
          config: _config,
          onNavigateTab: (tab) => setState(() => _activeTab = tab),
        );

      case 'create_order':
        return CreateOrderScreen(
          api: widget.api,
          currentUser: widget.user,
          config: _config,
          showSnack: _showSnack,
        );

      case 'my_orders':
        return OrdersListTab(
          key: const ValueKey('my_orders'),
          api: widget.api,
          adminView: false,
        );

      case 'admin_orders':
        return OrdersListTab(
          key: const ValueKey('admin_orders'),
          api: widget.api,
          adminView: true,
        );

      case 'users':
        return UserManagementScreen(
          api: widget.api,
          currentUser: widget.user,
        );

      default:
        return const Center(child: Text('Screen not found'));
    }
  }

  @override
  Widget build(BuildContext context) {
    final lowStockCount = _products.where((p) => p.quantity <= p.minStockAlert).length;

    return Stack(
      children: [
        Scaffold(
          key: _scaffoldKey,
          appBar: FlutterAppBar(
            config: _config,
            isRefreshing: _isRefreshing,
            onRefresh: _refreshStoreData,
            onOpenDrawer: () => _scaffoldKey.currentState?.openDrawer(),
            isAdmin: widget.user.isAdmin,
            onLogout: widget.onLogout,
            activeSectionTitle: _getSectionTitle(),
          ),
          drawer: SideNavDrawer(
            config: _config,
            currentUser: widget.user,
            activeTab: _activeTab,
            onSelectTab: (tab) => setState(() => _activeTab = tab),
            lowStockCount: lowStockCount,
            todayBillsCount: _sales.length,
            onOpenDatabaseConnection: () {},
            onQuickSync: _refreshStoreData,
            isSyncing: _isRefreshing,
            onLogout: widget.onLogout,
          ),
          body: RefreshIndicator(
            onRefresh: _refreshStoreData,
            child: _buildActiveScreen(),
          ),
          bottomNavigationBar: FlutterBottomNav(
            activeTab: _activeTab,
            onSelectTab: (tab) => setState(() => _activeTab = tab),
            todayBillsCount: _sales.length,
            lowStockCount: lowStockCount,
            currentUser: widget.user,
          ),
        ),

        if (_selectedReceiptSale != null)
          ThermalReceiptModal(
            sale: _selectedReceiptSale!,
            config: _config,
            onClose: () => setState(() => _selectedReceiptSale = null),
          ),
      ],
    );
  }
}
