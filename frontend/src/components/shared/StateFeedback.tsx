import React, { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  ChevronRight,
  Inbox,
  Info,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAppStore } from '../../store/useAppStore';
import { DatePreset } from '../../types';
import { cn } from '../../utils/format';
import { Button, Card, Input, Skeleton } from '../ui/primitives';

export const PageHeading: React.FC<{
  title: string;
  subtitle?: string;
  breadcrumbs?: Array<{ label: string; to?: string }>;
  action?: React.ReactNode;
}> = ({ title, subtitle, breadcrumbs, action }) => (
  <div className="flex flex-wrap items-end justify-between gap-4 pb-2">
    <div className="min-w-0">
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav
          aria-label="Breadcrumb"
          className="mb-1.5 flex items-center gap-1 text-[11px] text-white/75"
        >
          {breadcrumbs.map((b, idx) => (
            <React.Fragment key={b.label}>
              {idx > 0 && <ChevronRight className="h-3 w-3 text-white/50" aria-hidden="true" />}
              {b.to ? (
                <Link to={b.to} className="hover:text-white">
                  {b.label}
                </Link>
              ) : (
                <span className="font-medium text-white">{b.label}</span>
              )}
            </React.Fragment>
          ))}
        </nav>
      )}
      <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-[30px]">{title}</h1>
      {subtitle && <p className="mt-1 text-xs text-white/80 sm:text-sm">{subtitle}</p>}
    </div>
    {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
  </div>
);

export const KpiMetric: React.FC<{
  label: string;
  value: string;
  subtext?: string;
  deltaText?: string;
  deltaTone?: 'positive' | 'negative' | 'neutral';
  icon?: React.ReactNode;
  className?: string;
}> = ({ label, value, subtext, deltaText, deltaTone = 'neutral', icon, className }) => (
  <Card className={cn('rounded-[20px] p-5', className)}>
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-medium text-[#718096]">{label}</span>
      {icon && <span className="text-[#718096]">{icon}</span>}
    </div>
    <div className="mt-2.5 flex flex-wrap items-baseline justify-between gap-2">
      <span className="tabular-nums text-[26px] font-semibold tracking-tight text-[#002970]">
        {value}
      </span>
      {deltaText && (
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums',
            deltaTone === 'positive' && 'bg-[#E8F5EF] text-[#16845B]',
            deltaTone === 'negative' && 'bg-[#FDECEC] text-[#DC4545]',
            deltaTone === 'neutral' && 'bg-[#F2FAFD] text-[#718096]'
          )}
        >
          {deltaTone === 'positive' && <TrendingUp className="h-3 w-3" aria-hidden="true" />}
          {deltaTone === 'negative' && <TrendingDown className="h-3 w-3" aria-hidden="true" />}
          {deltaText}
        </span>
      )}
    </div>
    {subtext && <p className="mt-2 text-xs text-[#718096]">{subtext}</p>}
  </Card>
);

export const KpiCard = KpiMetric;

export const DemoDisclosureBanner: React.FC<{
  text?: string;
  tone?: 'info' | 'warning';
}> = ({
  text = 'Synthetic Demo Data: Displaying simulated Indian merchant transactions. MDR figures are configurable prototype assumptions.',
  tone = 'info',
}) => (
  <div
    className={cn(
      'flex items-center gap-2.5 rounded-[16px] border px-4 py-2.5 text-xs',
      tone === 'info'
        ? 'border-[#E5EDF3] bg-white/95 text-[#172B4D]'
        : 'border-[#B8E6FA] bg-[#E6F8FE] text-[#002970]'
    )}
  >
    <Info className="h-4 w-4 shrink-0 text-[#00BAF2]" aria-hidden="true" />
    <span>{text}</span>
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ title, description, actionLabel, onAction }) => (
  <Card className="flex flex-col items-center justify-center py-12 text-center">
    <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#F2FAFD] text-[#007FC4]">
      <Inbox className="h-5 w-5" aria-hidden="true" />
    </div>
    <h3 className="text-sm font-semibold text-[#002970]">{title}</h3>
    <p className="mt-1 max-w-md text-xs text-[#718096]">{description}</p>
    {actionLabel && onAction && (
      <Button variant="secondary" size="sm" className="mt-4" onClick={onAction}>
        {actionLabel}
      </Button>
    )}
  </Card>
);

export const ErrorState: React.FC<{
  message: string;
  onRetry?: () => void;
}> = ({ message, onRetry }) => (
  <div
    role="alert"
    className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-[#F5C4C4] bg-white px-4 py-3.5 text-xs font-medium text-[#DC4545] shadow-card"
  >
    <div className="flex items-center gap-2.5">
      <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </div>
    {onRetry && (
      <Button variant="secondary" size="sm" onClick={onRetry}>
        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
        Retry
      </Button>
    )}
  </div>
);

export const PageSkeleton: React.FC = () => (
  <div className="space-y-5">
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {[1, 2, 3, 4].map((i) => (
        <Skeleton key={i} className="h-32" />
      ))}
    </div>
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <Skeleton className="h-80 lg:col-span-7" />
      <Skeleton className="h-80 lg:col-span-5" />
    </div>
  </div>
);

const PRESETS: Array<{ value: DatePreset; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: '7D' },
  { value: '30d', label: '30D' },
  { value: '90d', label: '90D' },
  { value: 'custom', label: 'Custom' },
];

export const DateRangeBar: React.FC<{ tone?: 'light' | 'dark' }> = ({ tone = 'light' }) => {
  const { dateFilter, setDateFilter } = useAppStore();
  const [customStart, setCustomStart] = useState(
    dateFilter.startDate || new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10)
  );
  const [customEnd, setCustomEnd] = useState(
    dateFilter.endDate || new Date().toISOString().slice(0, 10)
  );

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div
        role="group"
        aria-label="Date range filter"
        className={cn(
          'inline-flex items-center rounded-full p-0.5',
          tone === 'light'
            ? 'border border-[#E5EDF3] bg-[#F2FAFD]'
            : 'border border-white/25 bg-white/15 backdrop-blur-sm'
        )}
      >
        {PRESETS.map((p) => {
          const active = dateFilter.preset === p.value;
          return (
            <button
              key={p.value}
              type="button"
              aria-pressed={active}
              onClick={() => {
                if (p.value === 'custom') {
                  setDateFilter({ preset: 'custom', startDate: customStart, endDate: customEnd });
                } else {
                  setDateFilter({ preset: p.value });
                }
              }}
              className={cn(
                'rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors',
                tone === 'light'
                  ? active
                    ? 'bg-[#00BAF2] font-semibold text-[#002970] shadow-card'
                    : 'text-[#718096] hover:text-[#172B4D]'
                  : active
                    ? 'bg-white font-semibold text-[#002970]'
                    : 'text-white/85 hover:text-white'
              )}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {dateFilter.preset === 'custom' && (
        <div className="flex items-center gap-1.5">
          <Calendar
            className={cn('h-3.5 w-3.5', tone === 'light' ? 'text-[#718096]' : 'text-white/80')}
            aria-hidden="true"
          />
          <Input
            type="date"
            aria-label="Custom start date"
            value={customStart}
            onChange={(e) => {
              setCustomStart(e.target.value);
              setDateFilter({ preset: 'custom', startDate: e.target.value, endDate: customEnd });
            }}
            className="h-8 w-32 rounded-full text-xs"
          />
          <span className={cn('text-xs', tone === 'light' ? 'text-[#718096]' : 'text-white/80')}>
            to
          </span>
          <Input
            type="date"
            aria-label="Custom end date"
            value={customEnd}
            onChange={(e) => {
              setCustomEnd(e.target.value);
              setDateFilter({ preset: 'custom', startDate: customStart, endDate: e.target.value });
            }}
            className="h-8 w-32 rounded-full text-xs"
          />
        </div>
      )}
    </div>
  );
};
