import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2 } from 'lucide-react';
import { impactApi } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import { formatCompactInr, formatInr } from '../utils/format';
import {
  DemoDisclosureBanner,
  EmptyState,
  ErrorState,
  KpiCard,
  PageSkeleton,
} from '../components/shared/StateFeedback';
import { Badge, Button, Card, CardHeader } from '../components/ui/primitives';

export const ImpactTrackerPage: React.FC = () => {
  const { merchant } = useAppStore();
  const navigate = useNavigate();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['impact', merchant?._id],
    queryFn: () => impactApi.overview(),
  });

  if (isLoading) return <PageSkeleton />;
  if (isError) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Unable to load impact tracker'}
        onRetry={() => refetch()}
      />
    );
  }
  if (!data) return null;

  const { summary, records, campaigns, attributionDisclaimer } = data;

  const chartData = records.map((r) => ({
    name: r.actionTitle.slice(0, 26) + (r.actionTitle.length > 26 ? '…' : ''),
    Baseline: r.baselineMetrics.successRate,
    Current: r.currentMetrics.successRate,
  }));

  return (
    <div className="space-y-5">
      <DemoDisclosureBanner text={attributionDisclaimer} tone="warning" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Tracked Actions"
          value={String(summary.actionsTracked)}
          subtext={`${summary.totalApprovedOrExecuted} approved or simulated`}
        />
        <KpiCard
          label="Avg Success Rate Lift"
          value={`+${summary.avgSuccessRateDeltaPct}%`}
          subtext="Before vs simulated post-action"
          deltaTone="positive"
        />
        <KpiCard
          label="Simulated GTV Lift"
          value={formatCompactInr(summary.totalGtvDeltaInr)}
          subtext="Projected incremental settled value"
          deltaTone="positive"
        />
        <KpiCard
          label="Est. MDR Cost Savings"
          value={formatCompactInr(summary.totalEstimatedCostSavingsInr)}
          subtext={`Net proceeds delta: ${formatCompactInr(summary.totalNetProceedsDeltaInr)}`}
          deltaTone="positive"
        />
      </div>

      {records.length === 0 ? (
        <EmptyState
          title="No executed actions tracked yet"
          description="Approve and run a simulated execution in the Growth Action Center to generate before-and-after impact records."
          actionLabel="Go to Growth Actions"
          onAction={() => navigate('/actions')}
        />
      ) : (
        <>
          <Card>
            <CardHeader
              title="Before vs After Acceptance Rate (%)"
              subtitle="Anchored to MongoDB baseline snapshots"
              action={
                <Link to="/actions">
                  <Button variant="secondary" size="sm">
                    Manage Actions
                  </Button>
                </Link>
              }
            />
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#62748A' }} />
                  <YAxis domain={[70, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v: number) => `${v}%`} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Baseline" fill="#62748A" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Current" fill="#16845B" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Before-and-After Action Attribution Log"
              subtitle="Detailed metric deltas for every simulated action rollout"
            />
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-surface-border bg-surface-subtle text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                    <th className="px-3 py-2.5">Action Executed</th>
                    <th className="px-3 py-2.5 text-right">Prev Success</th>
                    <th className="px-3 py-2.5 text-right">Current Success</th>
                    <th className="px-3 py-2.5 text-right">Prev GTV</th>
                    <th className="px-3 py-2.5 text-right">Current GTV</th>
                    <th className="px-3 py-2.5 text-right">Est. Cost Savings</th>
                    <th className="px-3 py-2.5 text-right">Net Delta</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border">
                  {records.map((r) => (
                    <tr key={r._id} className="hover:bg-surface-subtle/60">
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-1.5 font-semibold text-ink-primary">
                          <CheckCircle2 className="h-3.5 w-3.5 text-status-success" />
                          {r.actionTitle}
                        </div>
                        <div className="mt-0.5 text-[11px] text-ink-secondary">
                          {r.attributionNotes}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-ink-secondary">
                        {r.baselineMetrics.successRate}%
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums font-semibold text-status-success">
                        {r.currentMetrics.successRate}% (+{r.deltas.successRateDeltaPct}%)
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-ink-secondary">
                        {formatCompactInr(r.baselineMetrics.gtv)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums font-medium">
                        {formatCompactInr(r.currentMetrics.gtv)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-status-success">
                        {formatInr(r.deltas.estimatedCostSavingsInr)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums font-semibold text-status-success">
                        +{formatInr(r.deltas.netProceedsDeltaInr)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {campaigns.length > 0 && (
        <Card>
          <CardHeader
            title="Simulated Growth Campaigns"
            subtitle="Campaign performance linked to approved promotions & customer re-engagement"
          />
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {campaigns.map((c) => (
              <div
                key={c._id}
                className="rounded-lg border border-surface-border bg-surface-subtle/50 p-3.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-ink-primary">{c.name}</span>
                  <Badge variant="info">{c.status.replace(/_/g, ' ')}</Badge>
                </div>
                <p className="mt-1 text-xs text-ink-secondary">
                  {c.incentiveType} · Target: {c.targetSegment}
                </p>
                <div className="mt-2 flex flex-wrap gap-4 text-xs tabular-nums">
                  <span>Impressions: {c.impressions}</span>
                  <span>Conversions: {c.conversions}</span>
                  <span className="font-semibold text-status-success">
                    Incremental GTV: {formatInr(c.incrementalGtvInr)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
};
