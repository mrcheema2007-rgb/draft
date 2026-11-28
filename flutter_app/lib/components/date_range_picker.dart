import 'package:flutter/material.dart';
import '../utils/date_filter.dart';

class FlutterDateRangePicker extends StatelessWidget {
  final DateRange range;
  final ValueChanged<DateRange> onChangeRange;
  final bool showAllTimeOption;
  final int? itemCount;
  final String itemName;

  const FlutterDateRangePicker({
    super.key,
    required this.range,
    required this.onChangeRange,
    this.showAllTimeOption = true,
    this.itemCount,
    this.itemName = 'items',
  });

  @override
  Widget build(BuildContext context) {
    final presets = [
      {'preset': DatePreset.today, 'label': 'Today'},
      {'preset': DatePreset.yesterday, 'label': 'Yesterday'},
      {'preset': DatePreset.last7Days, 'label': '7 Days'},
      {'preset': DatePreset.thisMonth, 'label': 'This Month'},
      if (showAllTimeOption) {'preset': DatePreset.allTime, 'label': 'All Time'},
    ];

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: const Color(0xFFE2E8F0)),
      ),
      child: Column(
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Row(
                children: [
                  const Icon(Icons.calendar_today, size: 14, color: Color(0xFFD97706)),
                  const SizedBox(width: 6),
                  Text(
                    'Period: ${range.label}',
                    style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Color(0xFF1E293B)),
                  ),
                ],
              ),
              if (itemCount != null)
                Text(
                  '$itemCount $itemName',
                  style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Color(0xFF059669), fontFamily: 'monospace'),
                ),
            ],
          ),
          const SizedBox(height: 6),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: presets.map((item) {
                final preset = item['preset'] as DatePreset;
                final label = item['label'] as String;
                final isSelected = range.preset == preset;

                return Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: ChoiceChip(
                    label: Text(label),
                    selected: isSelected,
                    selectedColor: const Color(0xFFF59E0B),
                    backgroundColor: const Color(0xFFF1F5F9),
                    labelStyle: TextStyle(
                      fontSize: 11,
                      fontWeight: isSelected ? FontWeight.bold : FontWeight.w500,
                      color: isSelected ? const Color(0xFF0F172A) : const Color(0xFF475569),
                    ),
                    onSelected: (_) {
                      onChangeRange(getPresetDateRange(preset));
                    },
                  ),
                );
              }).toList(),
            ),
          ),
        ],
      ),
    );
  }
}
