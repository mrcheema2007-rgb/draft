import React from 'react';
import { LayoutDashboard, Receipt, Boxes, Wallet, AlertOctagon } from 'lucide-react';
import { FlutterTab, Language, AppUser, UserPermissions } from '../../types';

interface Props {
  activeTab: FlutterTab;
  setActiveTab: (tab: FlutterTab) => void;
  lang?: Language;
  todayBillsCount: number;
  lowStockCount: number;
  currentUser?: AppUser | null;
  isShellMode?: boolean;
}

export const FlutterBottomNav: React.FC<Props> = ({
  activeTab,
  setActiveTab,
  todayBillsCount,
  lowStockCount,
  currentUser,
  isShellMode = false
}) => {
  const isAdmin = !currentUser || currentUser.role === 'admin';
  const perms = currentUser?.permissions;

  const allTabs: {
    id: FlutterTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    badgeColor?: string;
    permKey: keyof UserPermissions;
  }[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      permKey: 'viewDashboard'
    },
    {
      id: 'today_bills',
      label: 'Bills & Sales',
      icon: Receipt,
      badge: todayBillsCount > 0 ? todayBillsCount : undefined,
      badgeColor: 'bg-amber-500 text-slate-950 font-bold',
      permKey: 'viewBills'
    },
    {
      id: 'current_stock',
      label: 'Stock',
      icon: Boxes,
      permKey: 'viewStock'
    },
    {
      id: 'khata_parties',
      label: 'Parties & Khata',
      icon: Wallet,
      permKey: 'viewKhata'
    },
    {
      id: 'low_stock',
      label: 'Low Stock',
      icon: AlertOctagon,
      badge: lowStockCount > 0 ? lowStockCount : undefined,
      badgeColor: 'bg-rose-600 text-white font-bold',
      permKey: 'viewLowStock'
    }
  ];

  const tabs = isAdmin ? allTabs : allTabs.filter((t) => Boolean(perms?.[t.permKey]));
  if (tabs.length === 0) return null;

  return (
    <nav
      className={`fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-xl ${
        isShellMode ? '' : 'lg:hidden'
      }`}
    >
      <div className="max-w-lg mx-auto grid grid-flow-col auto-cols-fr items-center h-16 px-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className="relative flex flex-col items-center justify-center h-full min-h-[48px] w-full py-1 text-center select-none active:scale-95 transition-transform"
            >
              {/* Active Pill Indicator (Flutter Material 3 style) */}
              <div
                className={`relative px-3 py-1 rounded-full transition-all ${
                  isActive ? 'bg-amber-100 text-slate-950 font-bold' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className={`w-5 h-5 ${isActive ? 'text-amber-700 stroke-[2.3]' : 'stroke-[1.8]'}`} />
                
                {tab.badge !== undefined && (
                  <span
                    className={`absolute -top-1 -right-1 min-w-[17px] h-4 px-1 rounded-full text-[9px] font-mono flex items-center justify-center shadow-xs ${
                      tab.badgeColor || 'bg-amber-500 text-slate-950'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </div>

              <span
                className={`text-[10px] tracking-tight mt-0.5 transition-colors font-medium ${
                  isActive ? 'text-slate-950 font-bold' : 'text-slate-500'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
