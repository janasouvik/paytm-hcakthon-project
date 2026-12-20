import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Show, SignInButton, SignUpButton, UserButton, useUser } from '@clerk/react';
import {
  Activity,
  AlertOctagon,
  Bell,
  CheckSquare,
  ChevronDown,
  FileText,
  Menu,
  Settings,
  Sliders,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { actionsApi, analyticsApi, authApi } from '../services/api';
import { cn, formatCompactInr } from '../utils/format';
import { BrandMark } from '../components/shared/BrandMark';
import { ErrorState } from '../components/shared/StateFeedback';
import { PaytmMatrixBackground } from '../components/background/PaytmMatrixBackground';
import { VyaparIQAssistant } from '../components/assistant/VyaparIQAssistant';

const PRIMARY_NAV = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/checkout', label: 'Smart Checkout' },
  { to: '/rewards', label: 'Rewards' },
  { to: '/payments', label: 'Payment Intelligence' },
  { to: '/transactions', label: 'Transactions' },
  { to: '/advisor', label: 'AI Growth Advisor' },
];

const REPORTS_MENU = [
  { to: '/reports', label: 'Financial Reports', desc: 'Performance, channels, failures, MDR & growth', icon: FileText },
  { to: '/leakage', label: 'Revenue Leakage', desc: 'Failures & dependency signals', icon: AlertOctagon },
  { to: '/simulator', label: 'What-If Simulator', desc: 'Channel mix & MDR modeling', icon: Sliders },
  { to: '/actions', label: 'Growth Actions', desc: 'Approval & rollout queue', icon: CheckSquare },
  { to: '/merchants', label: 'Merchant Segments', desc: 'Cohort benchmarks', icon: Users },
  { to: '/impact', label: 'Impact Tracker', desc: 'Before & after attribution', icon: Activity },
  { to: '/upload', label: 'Data Upload', desc: 'CSV import & validation', icon: Upload },
  { to: '/settings', label: 'Settings', desc: 'Profile, MDR & AI preferences', icon: Settings },
];

export const DashboardShell: React.FC = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [reportsOpen, setReportsOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { merchant, user, dateFilter, authSyncError, setProfile, setAuthSyncError } = useAppStore();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const { user: clerkUser } = useUser();
  const queryClient = useQueryClient();
  const location = useLocation();

  const isReportsActive = REPORTS_MENU.some((item) => location.pathname.startsWith(item.to));

  const leakageQuery = useQuery({
    queryKey: ['header-leakage-alerts', merchant?._id, dateFilter.preset],
    queryFn: () => analyticsApi.leakage(dateFilter),
    enabled: Boolean(merchant?._id),
    staleTime: 60_000,
    retry: false,
  });

  const pendingActionsQuery = useQuery({
    queryKey: ['header-pending-actions', merchant?._id],
    queryFn: () => actionsApi.list('PENDING_REVIEW'),
    enabled: Boolean(merchant?._id),
    staleTime: 60_000,
    retry: false,
  });

  const alertCount = leakageQuery.data?.summary.totalAlerts || 0;
  const pendingCount = pendingActionsQuery.data?.length || 0;
  const totalNotifications = alertCount + pendingCount;

  const handleRetrySync = async () => {
    try {
      const res = await authApi.sync();
      setProfile(res.user, res.merchant);
      queryClient.invalidateQueries();
    } catch (err) {
      setAuthSyncError(
        err instanceof Error ? err.message : 'Unable to connect to pocket backend.'
      );
    }
  };

  const displayName = clerkUser?.firstName || user?.name?.split(' ')[0] || 'Merchant';

  return (
    <div className="pocket-gradient-canvas min-h-screen text-[#172B4D]">
      <PaytmMatrixBackground />
      <a
        href="#main-content"
        className="visually-hidden fixed left-4 top-4 z-50 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#002970] shadow-elevated"
      >
        Skip to main content
      </a>

      {/* Compact Horizontal Top Navigation */}
      <header
        className={cn(
          'sticky top-0 z-30 transition-colors duration-200',
          scrolled ? 'bg-[#002970]/90 backdrop-blur-md' : 'bg-transparent'
        )}
      >
        <div className="mx-auto flex h-16 max-w-[1380px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
          {/* Left: Brand */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white hover:bg-white/20 lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
            <NavLink to="/dashboard">
              <BrandMark size="sm" tone="light" subtitle="Merchant Intelligence" />
            </NavLink>
          </div>

          {/* Center: Minimal Horizontal Navigation */}
          <nav aria-label="Primary Navigation" className="hidden items-center gap-1 lg:flex">
            {PRIMARY_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors whitespace-nowrap',
                    isActive
                      ? 'bg-white/20 text-white font-semibold'
                      : 'text-white/80 hover:bg-white/10 hover:text-white'
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}

            {/* Reports & Operations Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setReportsOpen((v) => !v);
                  setNotifOpen(false);
                }}
                aria-expanded={reportsOpen}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors whitespace-nowrap',
                  isReportsActive || reportsOpen
                    ? 'bg-white/20 text-white font-semibold'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                )}
              >
                <span>Reports</span>
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              {reportsOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setReportsOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute left-0 z-40 mt-2.5 w-72 rounded-[20px] border border-[#E5EDF3] bg-white p-2 shadow-elevated">
                    {REPORTS_MENU.map((item) => {
                      const Icon = item.icon;
                      const active = location.pathname.startsWith(item.to);
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          onClick={() => setReportsOpen(false)}
                          className={cn(
                            'flex items-start gap-3 rounded-[14px] px-3 py-2.5 transition-colors',
                            active ? 'bg-[#E6F8FE]' : 'hover:bg-[#F2FAFD]'
                          )}
                        >
                          <Icon
                            className={cn(
                              'mt-0.5 h-4 w-4 shrink-0',
                              active ? 'text-[#002970]' : 'text-[#718096]'
                            )}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p
                              className={cn(
                                'text-xs font-semibold',
                                active ? 'text-[#002970]' : 'text-[#172B4D]'
                              )}
                            >
                              {item.label}
                            </p>
                            <p className="text-[11px] text-[#718096]">{item.desc}</p>
                          </div>
                        </NavLink>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </nav>

          {/* Right: Notifications & Merchant Profile */}
          <div className="flex items-center gap-2.5">
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setReportsOpen(false);
                }}
                aria-expanded={notifOpen}
                aria-label={`Notifications (${totalNotifications} active)`}
                className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-white/15 text-white transition-colors hover:bg-white/25"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {totalNotifications > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#00BAF2] px-1 text-[10px] font-bold text-[#002970]">
                    {totalNotifications}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setNotifOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 z-40 mt-2.5 w-80 rounded-[20px] border border-[#E5EDF3] bg-white p-4 shadow-elevated">
                    <div className="mb-3 flex items-center justify-between border-b border-[#E5EDF3] pb-2">
                      <span className="text-xs font-semibold text-[#002970]">
                        Operational Signals
                      </span>
                      <span className="text-[11px] text-[#718096]">{totalNotifications} active</span>
                    </div>

                    <div className="space-y-2 text-xs">
                      {alertCount > 0 ? (
                        <Link
                          to="/leakage"
                          onClick={() => setNotifOpen(false)}
                          className="block rounded-[14px] border border-[#F5C4C4] bg-[#FDECEC] p-3 hover:bg-[#FADADA]"
                        >
                          <p className="font-semibold text-[#DC4545]">
                            {alertCount} Revenue Leakage Signal{alertCount > 1 ? 's' : ''}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#718096]">
                            {formatCompactInr(
                              leakageQuery.data?.summary.attemptedFailedValueInr || 0
                            )}{' '}
                            in attempted failed transactions
                          </p>
                        </Link>
                      ) : (
                        <p className="rounded-[14px] bg-[#F2FAFD] p-3 text-[11px] text-[#718096]">
                          No active leakage anomalies in this window.
                        </p>
                      )}

                      {pendingCount > 0 && (
                        <Link
                          to="/actions"
                          onClick={() => setNotifOpen(false)}
                          className="block rounded-[14px] border border-[#B8E6FA] bg-[#E6F8FE] p-3 hover:bg-[#D4F2FD]"
                        >
                          <p className="font-semibold text-[#002970]">
                            {pendingCount} Action{pendingCount > 1 ? 's' : ''} Pending Review
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#718096]">
                            Review &amp; approve before simulated rollout
                          </p>
                        </Link>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="hidden items-center gap-2 rounded-full border border-white/25 bg-white/15 py-1 pl-3 pr-1.5 text-white sm:flex">
              <div className="max-w-[140px] truncate text-right leading-tight">
                <p className="truncate text-xs font-semibold">
                  {merchant?.businessName || displayName}
                </p>
                {merchant?.isDemo && (
                  <p className="text-[10px] text-white/75">Synthetic Demo</p>
                )}
              </div>
              <Show when="signed-in">
                <UserButton />
              </Show>
            </div>

            <div className="sm:hidden">
              <Show when="signed-in">
                <UserButton />
              </Show>
            </div>

            <Show when="signed-out">
              <div className="flex items-center gap-2">
                <SignInButton />
                <SignUpButton />
              </div>
            </Show>
          </div>
        </div>
      </header>

      {/* Mobile Drawer Navigation */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#002970]/45 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside
            aria-label="Mobile navigation"
            className="relative z-10 flex h-full w-72 flex-col bg-white p-5 shadow-elevated"
          >
            <div className="mb-5 flex items-center justify-between border-b border-[#E5EDF3] pb-4">
              <BrandMark size="sm" tone="dark" subtitle="Merchant Intelligence" />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-full p-1.5 text-[#718096] hover:bg-[#F2FAFD]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <nav className="flex-1 space-y-1 overflow-y-auto">
              {[...PRIMARY_NAV, ...REPORTS_MENU].map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'block rounded-[12px] px-3 py-2.5 text-xs font-medium transition-colors',
                      isActive
                        ? 'bg-[#E6F8FE] font-semibold text-[#002970]'
                        : 'text-[#172B4D] hover:bg-[#F2FAFD]'
                    )
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Container */}
      <main
        id="main-content"
        tabIndex={-1}
        className="relative z-10 mx-auto w-full max-w-[1380px] px-4 pb-12 pt-7 sm:px-6 lg:px-10"
      >
        {authSyncError && (
          <div className="mb-5">
            <ErrorState message={authSyncError} onRetry={() => void handleRetrySync()} />
          </div>
        )}
        <Outlet />
      </main>

      <VyaparIQAssistant />
    </div>
  );
};
