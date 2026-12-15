import React, { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertOctagon,
  BarChart3,
  Bot,
  CheckSquare,
  CreditCard,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Menu,
  Settings,
  Sliders,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { cn } from '../utils/format';
import { DateRangeBar } from '../components/shared/StateFeedback';
import { Badge } from '../components/ui/primitives';

const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/payments', label: 'Payment Intelligence', icon: CreditCard },
      { to: '/transactions', label: 'Transactions', icon: ListOrdered },
    ],
  },
  {
    label: 'AI & Diagnostics',
    items: [
      { to: '/advisor', label: 'AI Growth Advisor', icon: Bot },
      { to: '/leakage', label: 'Revenue Leakage', icon: AlertOctagon },
      { to: '/simulator', label: 'What-If Simulator', icon: Sliders },
    ],
  },
  {
    label: 'Execution & Cohort',
    items: [
      { to: '/actions', label: 'Growth Actions', icon: CheckSquare },
      { to: '/impact', label: 'Impact Tracker', icon: Activity },
      { to: '/merchants', label: 'Merchant Segments', icon: Users },
    ],
  },
  {
    label: 'Data & Account',
    items: [
      { to: '/upload', label: 'Data Upload (CSV)', icon: Upload },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

const ROUTE_TITLES: Record<string, string> = {
  '/dashboard': 'Merchant Overview',
  '/payments': 'Payment Intelligence',
  '/advisor': 'AI Growth Advisor',
  '/leakage': 'Revenue Leakage Radar',
  '/simulator': 'What-If Mix Simulator',
  '/actions': 'Growth Action Center',
  '/merchants': 'Merchant Segmentation',
  '/impact': 'Impact Tracker',
  '/transactions': 'Transaction History',
  '/upload': 'CSV Data Import',
  '/settings': 'Settings & Data Management',
};

export const DashboardShell: React.FC = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { merchant, user, logout } = useAppStore();
  const location = useLocation();
  const navigate = useNavigate();

  const pageTitle = ROUTE_TITLES[location.pathname] || 'VyaparIQ';
  const showDateFilter = ['/dashboard', '/payments', '/advisor', '/leakage', '/simulator', '/transactions'].includes(
    location.pathname
  );

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-[60px] items-center justify-between border-b border-surface-border px-4">
        <NavLink to="/dashboard" className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-900 text-white">
            <BarChart3 className="h-4 w-4 text-brand-blue" />
          </div>
          <div>
            <span className="text-sm font-bold tracking-tight text-navy-900">VyaparIQ</span>
            <span className="block text-[10px] font-medium text-ink-secondary">
              Payment Growth OS
            </span>
          </div>
        </NavLink>
        <button
          type="button"
          className="rounded-lg p-1 text-ink-secondary lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="border-b border-surface-border px-4 py-3">
        <p className="truncate text-xs font-semibold text-ink-primary">
          {merchant?.businessName || 'Merchant Workspace'}
        </p>
        <p className="truncate text-[11px] text-ink-secondary">
          {merchant?.category} · {merchant?.city}
        </p>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Primary Sidebar">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors',
                        isActive
                          ? 'bg-brand-blueSoft text-navy-900'
                          : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary'
                      )
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-surface-border p-3">
        <div className="mb-2 flex items-center justify-between px-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-ink-primary">{user?.name}</p>
            <p className="truncate text-[11px] text-ink-secondary">{user?.email}</p>
          </div>
          {user?.isDemoUser && <Badge variant="info">Demo</Badge>}
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-ink-secondary hover:bg-surface-subtle hover:text-status-error"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-surface-canvas text-ink-primary">
      {/* Desktop Sidebar */}
      <aside className="hidden w-[248px] shrink-0 border-r border-surface-border bg-white lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-navy-900/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-[260px] border-r border-surface-border bg-white">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex min-h-[60px] flex-wrap items-center justify-between gap-3 border-b border-surface-border bg-white px-4 py-2 lg:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="rounded-lg border border-surface-border p-1.5 text-ink-secondary lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="text-base font-semibold text-ink-primary sm:text-lg">{pageTitle}</h1>
            {merchant?.isDemo && (
              <Badge variant="warning" className="hidden sm:inline-flex">
                Synthetic Demo Data
              </Badge>
            )}
          </div>
          {showDateFilter && <DateRangeBar />}
        </header>

        <main className="mx-auto w-full max-w-[1400px] flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
