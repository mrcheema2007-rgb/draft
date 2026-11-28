import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import '../config/api_config.dart';
import '../models/models.dart';

class ApiService {
  static const _tokenKey = 'al_haseeb_auth_token';
  String? _token;

  Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    _token = prefs.getString(_tokenKey);
  }

  String? get token => _token;

  Future<void> _saveToken(String? token) async {
    _token = token;
    final prefs = await SharedPreferences.getInstance();
    if (token == null || token.isEmpty) {
      await prefs.remove(_tokenKey);
    } else {
      await prefs.setString(_tokenKey, token);
    }
  }

  Map<String, String> _headers({bool jsonBody = true}) {
    return {
      if (jsonBody) 'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      if (_token != null && _token!.isNotEmpty) 'Authorization': 'Bearer $_token',
    };
  }

  Map<String, dynamic> _decodeMap(http.Response res) {
    try {
      final decoded = jsonDecode(res.body);
      if (decoded is Map<String, dynamic>) return decoded;
    } catch (_) {}
    if (res.statusCode == 404) {
      throw Exception('Backend server not found (404). Please ensure the backend server (npm run dev) is running on port 3000.');
    }
    throw Exception('Server returned error (${res.statusCode}).');
  }

  Future<Map<String, dynamic>> getAuthStatus() async {
    final res = await http.get(ApiConfig.uri('/api/auth/status')).timeout(const Duration(seconds: 15));
    return _decodeMap(res);
  }

  Future<AppUser?> fetchCurrentUser() async {
    if (_token == null || _token!.isEmpty) return null;
    final res = await http
        .get(ApiConfig.uri('/api/auth/me'), headers: _headers(jsonBody: false))
        .timeout(const Duration(seconds: 15));
    if (res.statusCode != 200) {
      await _saveToken(null);
      return null;
    }
    final data = _decodeMap(res);
    if (data['success'] == true && data['user'] != null) {
      return AppUser.fromJson(Map<String, dynamic>.from(data['user']));
    }
    return null;
  }

  Future<AppUser> login(String username, String password) async {
    final res = await http
        .post(
          ApiConfig.uri('/api/auth/login'),
          headers: _headers(),
          body: jsonEncode({'username': username.trim(), 'password': password}),
        )
        .timeout(const Duration(seconds: 15));
    final data = _decodeMap(res);
    if (res.statusCode != 200 || data['success'] != true) {
      throw Exception(data['message'] ?? 'Login failed.');
    }
    await _saveToken(data['token']?.toString());
    return AppUser.fromJson(Map<String, dynamic>.from(data['user']));
  }

  Future<AppUser> setupAdmin(String fullName, String username, String password) async {
    final res = await http.post(
      ApiConfig.uri('/api/auth/setup-admin'),
      headers: _headers(),
      body: jsonEncode({
        'fullName': fullName.trim(),
        'username': username.trim(),
        'password': password,
      }),
    );
    final data = _decodeMap(res);
    if (res.statusCode != 201 || data['success'] != true) {
      throw Exception(data['message'] ?? 'Admin setup failed.');
    }
    await _saveToken(data['token']?.toString());
    return AppUser.fromJson(Map<String, dynamic>.from(data['user']));
  }

  Future<void> logout() async {
    try {
      await http.post(ApiConfig.uri('/api/auth/logout'), headers: _headers(jsonBody: false));
    } catch (_) {}
    await _saveToken(null);
  }

  Future<ExecutiveMetrics> fetchExecutiveMetrics() async {
    final res = await http.get(ApiConfig.uri('/api/metrics'), headers: _headers(jsonBody: false));
    final data = _decodeMap(res);
    if (data['success'] == true && data['metrics'] != null) {
      return ExecutiveMetrics.fromJson(Map<String, dynamic>.from(data['metrics']));
    }
    throw Exception(data['message'] ?? 'Failed to load executive metrics.');
  }

  Future<List<Sale>> fetchSales() async {
    final res = await http.get(ApiConfig.uri('/api/sales'), headers: _headers(jsonBody: false));
    final data = _decodeMap(res);
    if (data['success'] == true && data['sales'] is List) {
      return (data['sales'] as List).map((e) => Sale.fromJson(Map<String, dynamic>.from(e))).toList();
    }
    return [];
  }

  Future<List<Product>> fetchProducts() async {
    final res = await http.get(ApiConfig.uri('/api/products'), headers: _headers(jsonBody: false));
    final data = _decodeMap(res);
    if (data['success'] == true && data['products'] is List) {
      return (data['products'] as List).map((e) => Product.fromJson(Map<String, dynamic>.from(e))).toList();
    }
    return [];
  }

  Future<List<Customer>> fetchCustomers() async {
    final res = await http.get(ApiConfig.uri('/api/customers'), headers: _headers(jsonBody: false));
    final data = _decodeMap(res);
    if (data['success'] == true && data['customers'] is List) {
      return (data['customers'] as List).map((e) => Customer.fromJson(Map<String, dynamic>.from(e))).toList();
    }
    return [];
  }

  Future<List<Supplier>> fetchSuppliers() async {
    final res = await http.get(ApiConfig.uri('/api/suppliers'), headers: _headers(jsonBody: false));
    final data = _decodeMap(res);
    if (data['success'] == true && data['suppliers'] is List) {
      return (data['suppliers'] as List).map((e) => Supplier.fromJson(Map<String, dynamic>.from(e))).toList();
    }
    return [];
  }

  Future<List<Purchase>> fetchPurchases() async {
    final res = await http.get(ApiConfig.uri('/api/purchases'), headers: _headers(jsonBody: false));
    final data = _decodeMap(res);
    if (data['success'] == true && data['purchases'] is List) {
      return (data['purchases'] as List).map((e) => Purchase.fromJson(Map<String, dynamic>.from(e))).toList();
    }
    return [];
  }

  Future<StoreConfig> fetchStoreConfig() async {
    final res = await http.get(ApiConfig.uri('/api/config'), headers: _headers(jsonBody: false));
    final data = _decodeMap(res);
    if (data['success'] == true && data['config'] != null) {
      return StoreConfig.fromJson(Map<String, dynamic>.from(data['config']));
    }
    return StoreConfig();
  }

  Future<List<AppUser>> fetchUsers() async {
    final res = await http.get(ApiConfig.uri('/api/users'), headers: _headers(jsonBody: false));
    final data = _decodeMap(res);
    if (data['success'] == true && data['users'] is List) {
      return (data['users'] as List).map((e) => AppUser.fromJson(Map<String, dynamic>.from(e))).toList();
    }
    return [];
  }

  Future<Map<String, dynamic>> checkUsername(String username) async {
    final uri = ApiConfig.uri('/api/users/check-username?username=${Uri.encodeComponent(username)}');
    final res = await http.get(uri, headers: _headers(jsonBody: false));
    return _decodeMap(res);
  }

  Future<void> createUser(String fullName, String username, String password) async {
    final res = await http.post(
      ApiConfig.uri('/api/users'),
      headers: _headers(),
      body: jsonEncode({
        'fullName': fullName.trim(),
        'username': username.trim(),
        'password': password,
      }),
    );
    final data = _decodeMap(res);
    if (res.statusCode != 201 || data['success'] != true) {
      throw Exception(data['message'] ?? 'Failed to create user.');
    }
  }

  Future<void> updateUser(String userId, String fullName, UserPermissions? permissions) async {
    final res = await http.put(
      ApiConfig.uri('/api/users/$userId'),
      headers: _headers(),
      body: jsonEncode({
        'fullName': fullName.trim(),
        if (permissions != null) 'permissions': permissions.toJson(),
      }),
    );
    final data = _decodeMap(res);
    if (res.statusCode != 200 || data['success'] != true) {
      throw Exception(data['message'] ?? 'Failed to update user.');
    }
  }

  Future<void> resetUserPassword(String userId, String newPassword) async {
    final res = await http.patch(
      ApiConfig.uri('/api/users/$userId/password'),
      headers: _headers(),
      body: jsonEncode({'password': newPassword}),
    );
    final data = _decodeMap(res);
    if (res.statusCode != 200 || data['success'] != true) {
      throw Exception(data['message'] ?? 'Failed to reset password.');
    }
  }

  Future<void> updateUserStatus(String userId, bool isActive) async {
    final res = await http.patch(
      ApiConfig.uri('/api/users/$userId/status'),
      headers: _headers(),
      body: jsonEncode({'isActive': isActive}),
    );
    final data = _decodeMap(res);
    if (res.statusCode != 200 || data['success'] != true) {
      throw Exception(data['message'] ?? 'Failed to update status.');
    }
  }

  Future<void> deleteUser(String userId) async {
    final res = await http.delete(
      ApiConfig.uri('/api/users/$userId'),
      headers: _headers(jsonBody: false),
    );
    final data = _decodeMap(res);
    if (res.statusCode != 200 || data['success'] != true) {
      throw Exception(data['message'] ?? 'Failed to delete user.');
    }
  }

  Future<List<PurchaseOrder>> fetchOrders() async {
    final res = await http.get(ApiConfig.uri('/api/orders'), headers: _headers(jsonBody: false));
    final data = _decodeMap(res);
    if (data['success'] == true && data['orders'] is List) {
      return (data['orders'] as List)
          .map((e) => PurchaseOrder.fromJson(Map<String, dynamic>.from(e)))
          .toList();
    }
    return [];
  }

  Future<List<Map<String, dynamic>>> fetchOrderProducts() async {
    final res = await http.get(ApiConfig.uri('/api/orders/products'), headers: _headers(jsonBody: false));
    final data = _decodeMap(res);
    if (data['success'] == true && data['products'] is List) {
      return (data['products'] as List).map((e) => Map<String, dynamic>.from(e)).toList();
    }
    return [];
  }

  Future<PurchaseOrder> createOrder(List<PurchaseOrderItem> items, String generalRemarks) async {
    final res = await http.post(
      ApiConfig.uri('/api/orders'),
      headers: _headers(),
      body: jsonEncode({
        'items': items.map((i) => i.toSubmitJson()).toList(),
        'generalRemarks': generalRemarks.trim(),
      }),
    );
    final data = _decodeMap(res);
    if (res.statusCode != 201 || data['success'] != true || data['order'] == null) {
      throw Exception(data['message'] ?? 'Failed to create order.');
    }
    return PurchaseOrder.fromJson(Map<String, dynamic>.from(data['order']));
  }

  Future<PurchaseOrder> reviewOrder(String orderId, String status, String approvalRemarks) async {
    final res = await http.patch(
      ApiConfig.uri('/api/orders/$orderId/review'),
      headers: _headers(),
      body: jsonEncode({
        'status': status,
        'approvalRemarks': approvalRemarks.trim(),
      }),
    );
    final data = _decodeMap(res);
    if (res.statusCode != 200 || data['success'] != true || data['order'] == null) {
      throw Exception(data['message'] ?? 'Failed to review order.');
    }
    return PurchaseOrder.fromJson(Map<String, dynamic>.from(data['order']));
  }
}
