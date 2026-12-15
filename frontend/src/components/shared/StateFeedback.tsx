import React, { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Inbox,
  Info,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { DatePreset } from '../../types';
import { cn } from '../../utils/format';
import { Button, Card, Input, Skeleton } from '../ui/primitives';

export const KpiCard: React.FC<{
  label: string;
  value: string;
  subtext?: string;
  deltaText?: string;
  deltaTone?: 'positive' | 'negative' | 'neutral';
  icon?: React.ReactNode;
}> = ({ label, value, subtext, deltaText, deltaTone = 'neutral', icon }) => (
  <Card className="p-4">
    <div className="flex items-start justify-between gap-2">
      <span className="text-xs font-medium text-ink-secondary">{label}</span>
      {icon && <span className="text-ink-secondary">{icon}</span>}
    </div>
    <div className="mt-2 flex items-baseline justify-between gap-2">
      <span className="tabular-nums text-2xl font-bold tracking-tight text-ink-primary">
        {value}
      </span>
      {deltaText && (
        <span
          className={cn(
            'inline-flex items-center gap-0.5 text-xs font-medium tabular-nums',
            deltaTone === 'positive' && 'text-status-success',
            deltaTone === 'negative' && 'text-status-error',
            deltaTone === 'neutral' && 'text-ink-secondary'
          )}
        >
          {deltaTone === 'positive' && <TrendingUp className="h-3.5 w-3.5" />}
          {deltaTone === 'negative' && <TrendingDown className="h-3.5 w-3.5" />}
          {deltaText}
        </span>
      )}
    </div>
    {subtext && <p className="mt-1 text-xs text-ink-secondary">{subtext}</p>}
  </Card>
);

export const DemoDisclosureBanner: React.FC<{
  text?: string;
  tone?: 'info' | 'warning';
}> = ({
  text = 'Prototype Demo Mode: Displaying synthetic transaction data for Indian merchant analysis. MDR values are configurable assumptions.',
  tone = 'info',
}) => (
  <div
    className={cn(
      'flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs',
      tone === 'info'
        ? 'border-[#b7e8f9] bg-brand-blueSoft text-[#065875]'
        : 'border-[#f4d8a8] bg-status-warningSoft text-[#8a570c]'
    )}
  >
    <Info className="mt-0.5 h-4 w-4 shrink-0" />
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
    <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-surface-subtle text-ink-secondary">
      <Inbox className="h-5 w-5" />
    </div>
    <h4 className="text-sm font-semibold text-ink-primary">{title}</h4>
    <p className="mt-1 max-w-md text-xs text-ink-secondary">{description}</p>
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
  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f3c4c4] bg-status-errorSoft p-4 text-sm text-status-error">
    <div className="flex items-center gap-2.5">
      <AlertTriangle className="h-5 w-5 shrink-0" />
      <span>{message}</span>
    </div>
    {onRetry && (
      <Button variant="secondary" size="sm" onClick={onRetry}>
        <RefreshCw className="h-3.5 w-3.5" />
        Retry
      </Button>
    )}
  </div>
);

export const PageSkeleton: React.FC = () => (
  <div className="space-y-4">
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {[1, 2, 3, 4].map((i) => (
        <Skeleton key={i} className="h-28" />
      ))}
    </div>
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Skeleton className="h-72 lg:col-span-2" />
      <Skeleton className="h-72" />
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

export const DateRangeBar: React.FC = () => {
  const { dateFilter, setDateFilter } = useAppStore();
  const [customStart, setCustomStart] = useState(
    dateFilter.startDate || new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10)
  );
  const [customEnd, setCustomEnd] = useState(
    dateFilter.endDate || new Date().toISOString().slice(0, 10)
  );

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex items-center rounded-lg border border-surface-border bg-surface-subtle p-0.5">
        {PRESETS.map((p) => (
          <button
            key={p.value}
            type="button"
            onClick={() => {
              if (p.value === 'custom') {
                setDateFilter({ preset: 'custom', startDate: customStart, endDate: customEnd });
              } else {
                setDateFilter({ preset: p.value });
              }
            }}
            className={cn(
              'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
              dateFilter.preset === p.value
                ? 'bg-white text-ink-primary shadow-sm'
                : 'text-ink-secondary hover:text-ink-primary'
            )}
          >
            {p.label}
          </button>
        ))}
      </div>

      {dateFilter.preset === 'custom' && (
        <div className="flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5 text-ink-secondary" />
          <Input
            type="date"
            aria-label="Custom start date"
            value={customStart}
            onChange={(e) => {
              setCustomStart(e.target.value);
              setDateFilter({ preset: 'custom', startDate: e.target.value, endDate: customEnd });
            }}
            className="h-8 w-32 text-xs"
          />
          <span className="text-xs text-ink-secondary">to</span>
          <Input
            type="date"
            aria-label="Custom end date"
            value={customEnd}
            onChange={(e) => {
              setCustomEnd(e.target.value);
              setDateFilter({ preset: 'custom', startDate: customStart, endDate: e.target.value });
            }}
            className="h-8 w-32 text-xs"
          />
        </div>
      )}
    </div>
  );
};
