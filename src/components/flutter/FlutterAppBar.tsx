/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { RefreshCw, Menu, Zap, Database, LogOut } from 'lucide-react';
import { StoreConfig, Language } from '../../types';
import { PWAInstallButton } from '../PWAInstallButton';

interface Props {
  config: StoreConfig;
  lang: Language;
  onToggleLang: () => void;
  isRefreshing: boolean;
  onRefresh: () => void;
  onOpenFlutterCode?: () => void;
  onOpenDrawer: () => void;
  onOpenDatabase?: () => void;
  isShellMode?: boolean;
  onToggleShellMode?: () => void;
  isAdmin?: boolean;
  onLogout?: () => void;
  activeSectionTitle?: string;
}

export const FlutterAppBar: React.FC<Props> = ({
  config,
  isRefreshing,
  onRefresh,
  onOpenDrawer,
  onOpenDatabase,
  isShellMode = false,
  isAdmin = false,
  onLogout,
  activeSectionTitle
}) => {
  return (
    <header className="sticky top-0 z-40 bg-slate-900 text-white shadow-sm border-b border-slate-800">
      <div
        className={`${
          isShellMode ? 'max-w-md px-3' : 'max-w-7xl px-4 sm:px-6 lg:px-8'
        } mx-auto py-2.5 flex items-center justify-between gap-3`}
      >
        {/* Left: Hamburger Menu (mobile/tablet) + Brand/Section */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={onOpenDrawer}
            className={`p-2 -ml-1 text-slate-300 hover:text-amber-400 hover:bg-slate-800 rounded-lg transition-colors active:scale-95 flex items-center justify-center shrink-0 ${
              isShellMode ? '' : 'lg:hidden'
            }`}
            aria-label="Open Navigation Drawer"
            title="Open Navigation Menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div
            className={`w-7 h-7 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center font-bold shrink-0 shadow-xs ${
              isShellMode ? '' : 'lg:hidden'
            }`}
          >
            <Zap className="w-4 h-4 fill-current" />
          </div>

          {!isShellMode && activeSectionTitle && (
            <span className="hidden lg:inline-block text-sm font-bold text-white tracking-tight truncate whitespace-nowrap">
              {activeSectionTitle}
            </span>
          )}
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {!isShellMode && <PWAInstallButton />}

          {/* Cloud Database Connection trigger (Admin only) */}
          {isAdmin && onOpenDatabase && (
            <button
              onClick={onOpenDatabase}
              className={`p-2 rounded-lg transition-colors shrink-0 relative ${
                config.supabase?.status === 'connected'
                  ? 'text-emerald-400 hover:text-emerald-300 hover:bg-slate-800'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
              title="Supabase Database Connection"
            >
              <Database className="w-4 h-4" />
              {config.supabase?.status === 'connected' && (
                <span className="w-2 h-2 rounded-full bg-emerald-400 absolute top-1.5 right-1.5 ring-2 ring-slate-900" />
              )}
            </button>
          )}

          {/* Refresh Data */}
          <button
            onClick={onRefresh}
            disabled={isRefreshing}
            className="p-2 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors shrink-0"
            title="Refresh Live Data"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-amber-400' : ''}`} />
          </button>

          {/* Language Status */}
          <span className="px-2 py-1 text-xs font-semibold bg-slate-800 text-amber-400 rounded-md font-mono shrink-0">
            EN
          </span>

          {/* Logout */}
          {onLogout && (
            <button
              onClick={onLogout}
              className="p-2 text-slate-300 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition-colors shrink-0"
              aria-label="Logout"
              title="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
};

