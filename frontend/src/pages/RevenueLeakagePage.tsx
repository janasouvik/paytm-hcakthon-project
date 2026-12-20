import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CheckCircle, HelpCircle, Sliders } from 'lucide-react';
import { analyticsApi } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import { formatCompactInr, formatInr, formatShortDate } from '../utils/format';
import {
  DateRangeBar,
  DemoDisclosureBanner,
  EmptyState,
  ErrorState,
  KpiMetric,
  PageHeading,
  PageSkeleton,
} from '../components/shared/StateFeedback';
import { Badge, Button, Card, StatusIndicator } from '../components/ui/primitives';

export const RevenueLeakagePage: React.FC = () => {
  const { dateFilter, merchant } = useAppStore();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['leakage', merchant?._id, dateFilter],
    queryFn: () => analyticsApi.leakage(dateFilter),
  });

  if (isLoading) return <PageSkeleton />;
  if (isError) {
    return (
      <div className="space-y-5">
        <PageHeading
          title="Revenue Leakage"
          subtitle="Failed transactions, repeated customer drops, and channel dependency signals."
        />
        <ErrorState
          message={error instanceof Error ? error.message : 'Failed to run leakage diagnostics'}
          onRetry={() => refetch()}
        />
      </div>
    );
  }
  if (!data) return null;

  const { summary, alerts, factVsCauseNote, period } = data;
  const windowLabel = `${formatShortDate(period.startDate)} – ${formatShortDate(period.endDate)}`;

  return (
    <div className="space-y-6">
      <PageHeading
        title="Revenue Leakage"
        subtitle="Distinguishes observed failed transactions from potential missed transaction value."
        breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Revenue Leakage' }]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <DateRangeBar tone="dark" />
            <Link to="/simulator">
              <Button variant="pillWhite" size="sm">
                <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
                Open Simulator
              </Button>
            </Link>
          </div>
        }
      />

      <DemoDisclosureBanner text={factVsCauseNote} tone="info" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiMetric
          label="Active Leakage Signals"
          value={String(summary.totalAlerts)}
          subtext={`${summary.criticalCount} critical · ${summary.highCount} high · ${summary.mediumCount} medium`}
        />
        <KpiMetric
          label="Attempted Failed Value"
          value={formatCompactInr(summary.attemptedFailedValueInr)}
          deltaTone={summary.attemptedFailedValueInr > 0 ? 'negative' : 'positive'}
          deltaText="Observed attempts"
          subtext="Includes retries; distinct from confirmed lost revenue"
        />
        <KpiMetric
          label="Peak Failure Window (UTC)"
          value={
            summary.peakFailureHoursUtc[0]
              ? `${String(summary.peakFailureHoursUtc[0].hourUtc).padStart(2, '0')}:00`
              : 'None'
          }
          subtext={
            summary.peakFailureHoursUtc[0]
              ? `${summary.peakFailureHoursUtc[0].failedCount} failures (${formatInr(summary.peakFailureHoursUtc[0].failedValueInr)})`
              : 'No concentrated failure window'
          }
        />
        <KpiMetric label="Evaluated Window" value={windowLabel} subtext={`Preset: ${period.preset}`} />
      </div>

      {alerts.length === 0 ? (
        <EmptyState
          title="No significant leakage anomalies detected"
          description="Payment channels are operating within healthy failure, dependency, and ticket-size thresholds for this window."
        />
      ) : (
        <div className="space-y-4">
          {alerts.map((alert) => (
            <Card key={alert.id} className="rounded-[22px] p-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5EDF3] pb-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusIndicator
                      status={alert.severity}
                      tone={
                        alert.severity === 'CRITICAL'
                          ? 'error'
                          : alert.severity === 'HIGH'
                            ? 'warning'
                            : 'info'
                      }
                    />
                    <Badge variant="neutral">{alert.channel}</Badge>
                    <span className="text-[11px] text-[#718096]">{windowLabel}</span>
                  </div>
                  <h2 className="text-sm font-semibold text-[#002970]">{alert.title}</h2>
                  <p className="text-xs text-[#718096]">
                    Rule: {alert.ruleType} · Affected attempts: {alert.affectedTransactionCount}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {alert.attemptedAtRiskValueInr > 0 && (
                    <span className="tabular-nums text-xs font-semibold text-[#DC4545]">
                      Attempted: {formatInr(alert.attemptedAtRiskValueInr)}
                    </span>
                  )}
                  <Link to="/actions">
                    <Button variant="secondary" size="sm">
                      Plan Action
                    </Button>
                  </Link>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-[16px] border border-[#E5EDF3] bg-[#F2FAFD] p-4">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#002970]">
                    <CheckCircle className="h-3.5 w-3.5 text-[#16845B]" aria-hidden="true" />
                    Observed Failures (Verified Ledger Data)
                  </div>
                  <ul className="list-disc space-y-1 pl-4 text-xs text-[#172B4D]">
                    {alert.observedFacts.map((fact, idx) => (
                      <li key={idx}>{fact}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-[16px] border border-[#E5EDF3] bg-white p-4">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#002970]">
                    <HelpCircle className="h-3.5 w-3.5 text-[#00BAF2]" aria-hidden="true" />
                    Suggested Investigation (Hypothesis)
                  </div>
                  <ul className="list-disc space-y-1 pl-4 text-xs text-[#718096]">
                    {alert.suspectedCauses.map((cause, idx) => (
                      <li key={idx}>{cause}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <p className="mt-3 text-[11px] text-[#718096]">
                <strong className="text-[#172B4D]">Recovery Caveat:</strong>{' '}
                {alert.estimatedRecoverableNote}
              </p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
