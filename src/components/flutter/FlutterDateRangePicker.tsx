/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Calendar, ChevronDown, ChevronUp, Clock, Filter, RotateCcw } from 'lucide-react';
import { DatePreset, DateRange, getPresetDateRange, formatDateShort, getLocalDateString } from '../../utils/dateFilter';

interface Props {
  range: DateRange;
  onChangeRange: (newRange: DateRange) => void;
  showAllTimeOption?: boolean;
  itemCount?: number;
  itemName?: string;
  className?: string;
}

export const FlutterDateRangePicker: React.FC<Props> = ({
  range,
  onChangeRange,
  showAllTimeOption = true,
  itemCount,
  itemName = 'bills',
  className = ''
}) => {
  const [isCustomExpanded, setIsCustomExpanded] = useState(range.preset === 'custom');
  const [customStart, setCustomStart] = useState(range.startDate);
  const [customEnd, setCustomEnd] = useState(range.endDate);

  const presets: { id: DatePreset; label: string }[] = [
    { id: 'today', label: 'Today' },
    { id: 'yesterday', label: 'Yesterday' },
    { id: 'last_7_days', label: 'Last 7 Days' },
    { id: 'this_month', label: 'This Month' },
    ...(showAllTimeOption ? [{ id: 'all_time' as DatePreset, label: 'All Time' }] : []),
    { id: 'custom', label: 'Custom' }
  ];

  const handleSelectPreset = (p: DatePreset) => {
    if (p === 'custom') {
      setIsCustomExpanded(true);
      const newRange = getPresetDateRange('custom', customStart, customEnd);
      onChangeRange(newRange);
    } else {
      setIsCustomExpanded(false);
      const newRange = getPresetDateRange(p);
      setCustomStart(newRange.startDate);
      setCustomEnd(newRange.endDate);
      onChangeRange(newRange);
    }
  };

  const handleApplyCustom = () => {
    if (!customStart || !customEnd) return;
    const sortedStart = customStart <= customEnd ? customStart : customEnd;
    const sortedEnd = customStart <= customEnd ? customEnd : customStart;
    const newRange = getPresetDateRange('custom', sortedStart, sortedEnd);
    onChangeRange(newRange);
  };

  const handleQuickReset = () => {
    handleSelectPreset('today');
  };

  const todayStr = getLocalDateString(new Date());

  return (
    <div className={`bg-white rounded-2xl border border-slate-200/90 shadow-xs p-3 space-y-2.5 ${className}`}>
      
      {/* Header bar: Active period indicator & collapse toggle */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
            <Calendar className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500 block leading-tight">
              Filter Time Period
            </span>
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 truncate">
              <span>{range.label}</span>
              {range.preset !== 'all_time' && (
                <span className="text-[11px] font-mono text-slate-500 font-normal">
                  ({formatDateShort(range.startDate)}
                  {range.startDate !== range.endDate ? ` - ${formatDateShort(range.endDate)}` : ''})
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {itemCount !== undefined && (
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold border border-slate-200">
              {itemCount} {itemName}
            </span>
          )}
          {range.preset !== 'today' && (
            <button
              onClick={handleQuickReset}
              className="p-1 text-slate-400 hover:text-amber-600 rounded-md transition-colors"
              title="Reset to Today"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Preset Buttons Grid / Scroll */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
        {presets.map((p) => {
          const isSelected = range.preset === p.id;
          return (
            <button
              key={p.id}
              onClick={() => handleSelectPreset(p.id)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all select-none min-h-[34px] ${
                isSelected
                  ? 'bg-slate-900 text-amber-400 shadow-xs font-bold ring-2 ring-slate-900'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 active:scale-95'
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {/* Custom Date Pickers Drawer */}
      {isCustomExpanded && (
        <div className="pt-2 border-t border-slate-100 animate-in fade-in slide-in-from-top-1 duration-200">
          <div className="text-[11px] font-semibold text-slate-600 mb-1.5 flex items-center justify-between">
            <span>Select Custom Date Range:</span>
            <span className="text-[10px] text-slate-400 font-mono">Format: YYYY-MM-DD</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] text-slate-500 font-medium block mb-1">
                Start Date (From)
              </label>
              <input
                type="date"
                value={customStart}
                max={todayStr}
                onChange={(e) => {
                  setCustomStart(e.target.value);
                  if (e.target.value && customEnd) {
                    const sortedStart = e.target.value <= customEnd ? e.target.value : customEnd;
                    const sortedEnd = e.target.value <= customEnd ? customEnd : e.target.value;
                    onChangeRange(getPresetDateRange('custom', sortedStart, sortedEnd));
                  }
                }}
                className="w-full text-xs font-mono font-medium px-2.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-slate-50 text-slate-900"
              />
            </div>

            <div>
              <label className="text-[10px] text-slate-500 font-medium block mb-1">
                End Date (To)
              </label>
              <input
                type="date"
                value={customEnd}
                max={todayStr}
                onChange={(e) => {
                  setCustomEnd(e.target.value);
                  if (customStart && e.target.value) {
                    const sortedStart = customStart <= e.target.value ? customStart : e.target.value;
                    const sortedEnd = customStart <= e.target.value ? e.target.value : customStart;
                    onChangeRange(getPresetDateRange('custom', sortedStart, sortedEnd));
                  }
                }}
                className="w-full text-xs font-mono font-medium px-2.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-slate-50 text-slate-900"
              />
            </div>
          </div>

          <div className="flex items-center justify-between mt-2 pt-1 text-[11px] text-slate-500">
            <span>
              Active: <strong className="text-slate-800 font-mono">{customStart}</strong> to <strong className="text-slate-800 font-mono">{customEnd}</strong>
            </span>
            <button
              type="button"
              onClick={handleApplyCustom}
              className="px-3 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg transition-colors active:scale-95"
            >
              Apply Filter
            </button>
          </div>
        </div>
      )}

    </div>
  );
};
