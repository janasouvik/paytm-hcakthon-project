import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle, HelpCircle, Sliders } from 'lucide-react';
import { analyticsApi } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import { formatCompactInr, formatInr } from '../utils/format';
import {
  DemoDisclosureBanner,
  EmptyState,
  ErrorState,
  KpiCard,
  PageSkeleton,
} from '../components/shared/StateFeedback';
import { Badge, Button, Card } from '../components/ui/primitives';

export const RevenueLeakagePage: React.FC = () => {
  const { dateFilter, merchant } = useAppStore();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['leakage', merchant?._id, dateFilter],
    queryFn: () => analyticsApi.leakage(dateFilter),
  });

  if (isLoading) return <PageSkeleton />;
  if (isError) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Failed to run leakage diagnostics'}
        onRetry={() => refetch()}
      />
    );
  }
  if (!data) return null;

  const { summary, alerts, factVsCauseNote } = data;

  return (
    <div className="space-y-5">
      <DemoDisclosureBanner text={factVsCauseNote} tone="info" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Active Leakage Signals"
          value={String(summary.totalAlerts)}
          subtext={`${summary.criticalCount} critical · ${summary.highCount} high · ${summary.mediumCount} medium`}
        />
        <KpiCard
          label="Attempted Failed Value"
          value={formatCompactInr(summary.attemptedFailedValueInr)}
          subtext="Gross failed attempts (includes customer retries)"
          deltaTone={summary.attemptedFailedValueInr > 0 ? 'negative' : 'positive'}
        />
        <KpiCard
          label="Peak Failure Hour (UTC)"
          value={
            summary.peakFailureHoursUtc[0]
              ? `${String(summary.peakFailureHoursUtc[0].hourUtc).padStart(2, '0')}:00 UTC`
              : 'None'
          }
          subtext={
            summary.peakFailureHoursUtc[0]
              ? `${summary.peakFailureHoursUtc[0].failedCount} failures (${formatInr(summary.peakFailureHoursUtc[0].failedValueInr)})`
              : 'No concentrated failure window'
          }
        />
        <Card className="flex flex-col justify-between p-4">
          <span className="text-xs font-medium text-ink-secondary">Recommended Next Step</span>
          <p className="mt-1 text-xs text-ink-primary">
            Model recovery & channel shift savings before approving an action.
          </p>
          <Link to="/simulator" className="mt-3">
            <Button size="sm" className="w-full">
              <Sliders className="h-3.5 w-3.5" />
              Open What-If Simulator
            </Button>
          </Link>
        </Card>
      </div>

      {alerts.length === 0 ? (
        <EmptyState
          title="No significant leakage anomalies detected"
          description="Your payment channels are operating within healthy failure, dependency, and ATV thresholds for this date window."
        />
      ) : (
        <div className="space-y-4">
          {alerts.map((alert) => (
            <Card key={alert.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <AlertTriangle
                    className={`h-5 w-5 shrink-0 ${
                      alert.severity === 'CRITICAL'
                        ? 'text-status-error'
                        : alert.severity === 'HIGH'
                          ? 'text-status-warning'
                          : 'text-brand-blueDark'
                    }`}
                  />
                  <div>
                    <h3 className="text-sm font-semibold text-ink-primary">{alert.title}</h3>
                    <p className="text-xs text-ink-secondary">
                      Rule: {alert.ruleType} · Channel: {alert.channel} · Affected attempts:{' '}
                      {alert.affectedTransactionCount}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {alert.attemptedAtRiskValueInr > 0 && (
                    <span className="tabular-nums text-xs font-semibold text-status-error">
                      Attempted: {formatInr(alert.attemptedAtRiskValueInr)}
                    </span>
                  )}
                  <Badge
                    variant={
                      alert.severity === 'CRITICAL'
                        ? 'error'
                        : alert.severity === 'HIGH'
                          ? 'warning'
                          : 'info'
                    }
                  >
                    {alert.severity}
                  </Badge>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-lg border border-surface-border bg-surface-subtle p-3.5">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
                    <CheckCircle className="h-3.5 w-3.5 text-status-success" />
                    Observed Facts (Verified Ledger Data)
                  </div>
                  <ul className="list-disc space-y-1 pl-4 text-xs text-ink-primary">
                    {alert.observedFacts.map((fact, idx) => (
                      <li key={idx}>{fact}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-lg border border-surface-border bg-white p-3.5">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
                    <HelpCircle className="h-3.5 w-3.5 text-status-warning" />
                    Suspected Causes (Diagnostic Hypothesis)
                  </div>
                  <ul className="list-disc space-y-1 pl-4 text-xs text-ink-secondary">
                    {alert.suspectedCauses.map((cause, idx) => (
                      <li key={idx}>{cause}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <p className="mt-3 text-[11px] text-ink-secondary">
                <strong>Recovery Caveat:</strong> {alert.estimatedRecoverableNote}
              </p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
