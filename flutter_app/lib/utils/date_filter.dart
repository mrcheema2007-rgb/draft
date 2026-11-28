import 'package:intl/intl.dart';

enum DatePreset { today, yesterday, last7Days, thisMonth, allTime, custom }

class DateRange {
  final String startDate; // YYYY-MM-DD
  final String endDate; // YYYY-MM-DD
  final DatePreset preset;
  final String label;

  DateRange({
    required this.startDate,
    required this.endDate,
    required this.preset,
    required this.label,
  });
}

String getLocalDateString(DateTime d) {
  final year = d.year;
  final month = d.month.toString().padLeft(2, '0');
  final day = d.day.toString().padLeft(2, '0');
  return '$year-$month-$day';
}

DateRange getPresetDateRange(
  DatePreset preset, {
  String? customStart,
  String? customEnd,
}) {
  final now = DateTime.now();
  final todayStr = getLocalDateString(now);

  switch (preset) {
    case DatePreset.today:
      return DateRange(
        startDate: todayStr,
        endDate: todayStr,
        preset: DatePreset.today,
        label: 'Today',
      );

    case DatePreset.yesterday:
      final y = now.subtract(const Duration(days: 1));
      final yStr = getLocalDateString(y);
      return DateRange(
        startDate: yStr,
        endDate: yStr,
        preset: DatePreset.yesterday,
        label: 'Yesterday',
      );

    case DatePreset.last7Days:
      final d7 = now.subtract(const Duration(days: 6));
      return DateRange(
        startDate: getLocalDateString(d7),
        endDate: todayStr,
        preset: DatePreset.last7Days,
        label: 'Last 7 Days',
      );

    case DatePreset.thisMonth:
      final dMonth = DateTime(now.year, now.month, 1);
      return DateRange(
        startDate: getLocalDateString(dMonth),
        endDate: todayStr,
        preset: DatePreset.thisMonth,
        label: 'This Month',
      );

    case DatePreset.allTime:
      return DateRange(
        startDate: '2020-01-01',
        endDate: '2099-12-31',
        preset: DatePreset.allTime,
        label: 'All Time',
      );

    case DatePreset.custom:
      final start = customStart ?? todayStr;
      final end = customEnd ?? todayStr;
      return DateRange(
        startDate: start,
        endDate: end,
        preset: DatePreset.custom,
        label: '${formatDateShort(start)} - ${formatDateShort(end)}',
      );
  }
}

bool isDateWithinRange(String? dateStr, String startDate, String endDate) {
  if (dateStr == null || dateStr.isEmpty) return false;
  final itemDate = dateStr.length >= 10 ? dateStr.substring(0, 10) : dateStr;
  return itemDate.compareTo(startDate) >= 0 && itemDate.compareTo(endDate) <= 0;
}

String formatDateShort(String dateStr) {
  if (dateStr.isEmpty) return '';
  try {
    final parts = (dateStr.length >= 10 ? dateStr.substring(0, 10) : dateStr).split('-');
    if (parts.length == 3) {
      final d = DateTime(int.parse(parts[0]), int.parse(parts[1]), int.parse(parts[2]));
      return DateFormat('dd MMM').format(d);
    }
    return dateStr;
  } catch (_) {
    return dateStr;
  }
}

String formatFullDateTime(String? dateStr) {
  if (dateStr == null || dateStr.isEmpty) return 'N/A';
  try {
    final d = DateTime.parse(dateStr).toLocal();
    return DateFormat('dd MMM yyyy, hh:mm a').format(d);
  } catch (_) {
    return dateStr;
  }
}
