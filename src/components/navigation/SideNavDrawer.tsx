/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { 
  X, 
  LayoutDashboard, 
  Receipt, 
  Boxes, 
  Wallet, 
  AlertTriangle, 
  Smartphone, 
  Code2, 
  RefreshCw, 
  Database, 
  ChevronRight,
  Zap,
  Phone,
  Users,
  LogOut,
  Shield,
  ClipboardList,
  FileText,
  ClipboardCheck
} from 'lucide-react';
import { StoreConfig, FlutterTab, AppUser } from '../../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  config: StoreConfig;
  currentUser: AppUser;
  flutterTab: FlutterTab;
  setFlutterTab: (tab: FlutterTab) => void;
  lowStockCount: number;
  todayBillsCount: number;
  onOpenFlutterCode: () => void;
  onOpenDatabaseConnection: () => void;
  onQuickSync: () => void;
  isSyncing: boolean;
  isPhoneShell?: boolean;
  onTogglePhoneShell?: () => void;
  onLogout: () => void;
  desktopDocked?: boolean;
}

export const SideNavDrawer: React.FC<Props> = ({
  isOpen,
  onClose,
  config,
  currentUser,
  flutterTab,
  setFlutterTab,
  lowStockCount,
  todayBillsCount,
  onOpenFlutterCode,
  onOpenDatabaseConnection,
  onQuickSync,
  isSyncing,
  isPhoneShell,
  onTogglePhoneShell,
  onLogout,
  desktopDocked = false
}) => {
  const isAdmin = currentUser.role === 'admin';
  const perms = currentUser.permissions;

  // Handle ESC key to close drawer
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  const handleNavMobile = (tab: FlutterTab) => {
    setFlutterTab(tab);
    onClose();
  };

  return (
    <>
      {/* Backdrop overlay */}
      <div 
        className={`fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs transition-opacity duration-300 ease-in-out ${
          desktopDocked ? 'lg:hidden' : ''
        } ${
          isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Responsive Sidebar: Persistent on lg+ desktop, Slide-out Drawer on Mobile/Tablet */}
      <aside 
        className={`fixed top-0 bottom-0 left-0 z-50 w-72 max-w-[85vw] bg-slate-900 text-white shadow-2xl flex flex-col transition-transform duration-300 ease-in-out border-r border-slate-800 ${
          desktopDocked ? 'lg:sticky lg:top-0 lg:h-screen lg:z-30 lg:translate-x-0 lg:shadow-none lg:shrink-0' : ''
        } ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label="Side Navigation Drawer"
      >
        {/* Drawer Header with Store Name Branding */}
        <div className="p-4 bg-gradient-to-b from-slate-950 to-slate-900 border-b border-slate-800 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-600 to-amber-400 text-slate-950 flex items-center justify-center font-extrabold shadow-md shrink-0">
                <Zap className="w-6 h-6 fill-current" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-white tracking-tight truncate leading-snug">
                  {config.shopName}
                </h2>
                <div className="text-[11px] text-amber-400 font-medium truncate">
                  Store Inventory & Orders
                </div>
              </div>
            </div>

            <button
              onClick={onClose}
              className={`p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors active:scale-95 shrink-0 ${
                desktopDocked ? 'lg:hidden' : ''
              }`}
              aria-label="Close Navigation Drawer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Logged-in User Sub-Info */}
          <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-300 gap-2">
            <div className="min-w-0 truncate">
              <span className="font-semibold text-white">{currentUser.fullName}</span>
              <span className="text-slate-400 font-mono ml-1.5">@{currentUser.username}</span>
            </div>
            <span className={`font-mono text-[10px] px-2 py-0.5 rounded border shrink-0 flex items-center gap-1 ${
              isAdmin
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/30 font-bold'
                : 'bg-slate-800 text-slate-300 border-slate-700'
            }`}>
              <Shield className="w-2.5 h-2.5" />
              <span>{isAdmin ? 'Admin' : 'Staff'}</span>
            </span>
          </div>
        </div>

        {/* Active Application Mode */}
        <div className="px-4 py-2.5 bg-slate-950/60 border-b border-slate-800 shrink-0">
          <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400 mb-1.5">
            Active Application Mode
          </div>
          <div className="bg-slate-800/90 p-1 rounded-xl border border-slate-700/80">
            <button
              onClick={onClose}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-bold transition-all bg-amber-500 text-slate-950 shadow-xs"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Mobile View</span>
            </button>
          </div>
        </div>

        {/* Scrollable Navigation Menu */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-4 no-scrollbar">
          
          {/* Section 1: Mobile Viewer Screens (Executive Monitor) */}
          <div className="space-y-1">
            <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-400 flex items-center justify-between">
              <span>Mobile Monitor Screens</span>
              <span className="text-slate-500 font-mono text-[9px]">Flutter UI</span>
            </div>

            {(isAdmin || perms.viewDashboard) && (
              <button
                onClick={() => handleNavMobile('dashboard')}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all select-none ${
                  flutterTab === 'dashboard'
                    ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30 font-bold'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <LayoutDashboard className={`w-4 h-4 ${flutterTab === 'dashboard' ? 'text-amber-400' : 'text-slate-400'}`} />
                  <span>Dashboard & Sales Summary</span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 opacity-60" />
              </button>
            )}

            {(isAdmin || perms.viewBills) && (
              <button
                onClick={() => handleNavMobile('today_bills')}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all select-none ${
                  flutterTab === 'today_bills'
                    ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30 font-bold'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Receipt className={`w-4 h-4 ${flutterTab === 'today_bills' ? 'text-amber-400' : 'text-slate-400'}`} />
                  <span>Bills & Sales History</span>
                </div>
                {todayBillsCount > 0 ? (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 font-bold">
                    {todayBillsCount}
                  </span>
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                )}
              </button>
            )}

            {(isAdmin || perms.viewStock) && (
              <button
                onClick={() => handleNavMobile('current_stock')}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all select-none ${
                  flutterTab === 'current_stock'
                    ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30 font-bold'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Boxes className={`w-4 h-4 ${flutterTab === 'current_stock' ? 'text-amber-400' : 'text-slate-400'}`} />
                  <span>Current Inventory & Stock</span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 opacity-60" />
              </button>
            )}

            {(isAdmin || perms.viewKhata) && (
              <button
                onClick={() => handleNavMobile('khata_parties')}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all select-none ${
                  flutterTab === 'khata_parties'
                    ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30 font-bold'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Wallet className={`w-4 h-4 ${flutterTab === 'khata_parties' ? 'text-amber-400' : 'text-slate-400'}`} />
                  <span>Parties & Khata Ledger</span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 opacity-60" />
              </button>
            )}

            {(isAdmin || perms.viewLowStock) && (
              <button
                onClick={() => handleNavMobile('low_stock')}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all select-none ${
                  flutterTab === 'low_stock'
                    ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30 font-bold'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <AlertTriangle className={`w-4 h-4 ${flutterTab === 'low_stock' ? 'text-rose-400' : 'text-slate-400'}`} />
                  <span>Low Stock Alerts</span>
                </div>
                {lowStockCount > 0 ? (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-rose-600 text-white font-bold animate-pulse">
                    {lowStockCount}
                  </span>
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                )}
              </button>
            )}
          </div>

          {/* Section 2: Purchase Orders (Admin & Staff) */}
          <div className="space-y-1 pt-2 border-t border-slate-800/80">
            <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-400">
              Purchase Orders
            </div>

            <button
              onClick={() => handleNavMobile('create_order')}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all select-none ${
                flutterTab === 'create_order'
                  ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30 font-bold'
                  : 'text-slate-200 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <ClipboardList className={`w-4 h-4 ${flutterTab === 'create_order' ? 'text-amber-400' : 'text-amber-400'}`} />
                <span>Create Order</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 opacity-60" />
            </button>

            <button
              onClick={() => handleNavMobile('my_orders')}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all select-none ${
                flutterTab === 'my_orders'
                  ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30 font-bold'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <FileText className={`w-4 h-4 ${flutterTab === 'my_orders' ? 'text-amber-400' : 'text-slate-400'}`} />
                <span>My Orders</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 opacity-60" />
            </button>

            {isAdmin && (
              <button
                onClick={() => handleNavMobile('admin_orders')}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all select-none ${
                  flutterTab === 'admin_orders'
                    ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30 font-bold'
                    : 'text-slate-200 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <ClipboardCheck className={`w-4 h-4 ${flutterTab === 'admin_orders' ? 'text-amber-400' : 'text-emerald-400'}`} />
                  <span>Order Management</span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 opacity-60" />
              </button>
            )}
          </div>

          {/* Section 3: Admin Account Control (Admin Only) */}
          {isAdmin && (
            <div className="space-y-1 pt-2 border-t border-slate-800/80">
              <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-400">
                Administration
              </div>
              <button
                onClick={() => handleNavMobile('users')}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all select-none ${
                  flutterTab === 'users'
                    ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30 font-bold'
                    : 'text-slate-200 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Users className={`w-4 h-4 ${flutterTab === 'users' ? 'text-amber-400' : 'text-amber-400'}`} />
                  <span>User Management</span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 opacity-60" />
              </button>
            </div>
          )}

          {/* Section 3: Tools & Actions */}
          <div className="space-y-1 pt-2 border-t border-slate-800/80">
            <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Tools & Cloud Database
            </div>

            {isAdmin && (
              <button
                onClick={() => {
                  onOpenDatabaseConnection();
                  onClose();
                }}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-200 hover:bg-slate-800/80 hover:text-white transition-all select-none group"
              >
                <div className="flex items-center gap-2.5">
                  <Database className="w-4 h-4 text-emerald-400 group-hover:scale-110 transition-transform" />
                  <span>Database Connection (Supabase)</span>
                </div>
                <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold border ${
                  config.supabase?.status === 'connected'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                    : config.supabase?.status === 'connection_failed'
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}>
                  {config.supabase?.status === 'connected' ? 'Connected' : config.supabase?.status === 'connection_failed' ? 'Failed' : 'Configure'}
                </span>
              </button>
            )}

            {isAdmin && (
              <button
                onClick={() => {
                  onOpenFlutterCode();
                  onClose();
                }}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium text-slate-300 hover:bg-slate-800/80 hover:text-white transition-all select-none"
              >
                <div className="flex items-center gap-2.5">
                  <Code2 className="w-4 h-4 text-amber-400" />
                  <span>Flutter (.dart) App Code</span>
                </div>
                <span className="text-[10px] font-mono text-amber-400 bg-slate-800 px-1.5 py-0.5 rounded border border-slate-700">
                  Source
                </span>
              </button>
            )}

            {(isAdmin || perms.canSyncData) && (
              <button
                onClick={() => {
                  onQuickSync();
                  onClose();
                }}
                disabled={isSyncing}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium text-slate-300 hover:bg-slate-800/80 hover:text-white transition-all select-none disabled:opacity-50"
              >
                <div className="flex items-center gap-2.5">
                  <RefreshCw className={`w-4 h-4 text-emerald-400 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>{isSyncing ? 'Synchronizing...' : 'Sync Live Database Now'}</span>
                </div>
                <span className="text-[10px] text-slate-400">ODBC</span>
              </button>
            )}

            {onTogglePhoneShell && (
              <button
                onClick={() => {
                  onTogglePhoneShell();
                  onClose();
                }}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium text-slate-300 hover:bg-slate-800/80 hover:text-white transition-all select-none"
              >
                <div className="flex items-center gap-2.5">
                  <Smartphone className="w-4 h-4 text-indigo-400" />
                  <span>{isPhoneShell ? 'Exit Phone Shell Frame' : 'Preview Phone Frame'}</span>
                </div>
                <span className="text-[10px] text-slate-400">Desktop</span>
              </button>
            )}

            <button
              onClick={() => {
                onClose();
                onLogout();
              }}
              className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold text-rose-300 hover:bg-rose-500/15 hover:text-rose-200 transition-all select-none"
            >
              <div className="flex items-center gap-2.5">
                <LogOut className="w-4 h-4 text-rose-400" />
                <span>Logout</span>
              </div>
              <span className="text-[10px] text-rose-400/80">Sign out</span>
            </button>
          </div>

        </nav>

        {/* Drawer Footer with Store Contact & Info */}
        <div className="p-3.5 bg-slate-950 border-t border-slate-800 text-[11px] text-slate-400 space-y-1.5 shrink-0">
          <div className="flex items-center gap-1.5 truncate">
            <Phone className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="font-mono truncate">{config.phone}</span>
          </div>
          <div className="pt-1 border-t border-slate-900 flex items-center justify-between text-[10px] text-slate-400">
            <span>Al Haseeb Electric Store</span>
            <span className="font-mono">v2.4 Online</span>
          </div>
        </div>

      </aside>
    </>
  );
};
