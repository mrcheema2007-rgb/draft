import 'package:flutter/foundation.dart';

class ApiConfig {
  /// Configure via `--dart-define=API_BASE_URL=https://your-backend-domain.com`
  static const String _envBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: '',
  );

  static String get baseUrl {
    final trimmed = _envBaseUrl.trim().replaceAll(RegExp(r'/+$'), '');
    if (trimmed.isNotEmpty) {
      return trimmed;
    }
    if (kIsWeb) {
      try {
        final uri = Uri.base;
        final port = uri.port;
        // If hosted directly on backend port 3000, relative paths work
        if (port == 3000) {
          return '';
        }
        // When running Flutter Web dev server (e.g. port 50000+ or 8080), connect to backend server at port 3000
        final host = uri.host.isEmpty ? 'localhost' : uri.host;
        final scheme = uri.scheme.isEmpty ? 'http' : uri.scheme;
        return '$scheme://$host:3000';
      } catch (_) {
        return 'http://localhost:3000';
      }
    }
    // Default local development fallback for mobile emulators/devices (override via --dart-define)
    return 'http://10.0.2.2:3000';
  }

  static Uri uri(String path) {
    final normalized = path.startsWith('/') ? path : '/$path';
    if (baseUrl.isEmpty) {
      return Uri.parse(normalized);
    }
    return Uri.parse('$baseUrl$normalized');
  }
}
