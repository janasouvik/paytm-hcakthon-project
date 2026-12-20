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
import { ImpactRecordItem } from '../types';
import { formatCompactInr, formatInr } from '../utils/format';
import {
  DemoDisclosureBanner,
  EmptyState,
  ErrorState,
  KpiMetric,
  PageHeading,
  PageSkeleton,
} from '../components/shared/StateFeedback';
import { DataTable, DataTableColumn } from '../components/ui/DataTable';
import { Badge, Button, Card, CardHeader, ChartContainer } from '../components/ui/primitives';

export const ImpactTrackerPage: React.FC = () => {
  const { merchant } = useAppStore();
  const navigate = useNavigate();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['impact', merchant?._id],
    queryFn: () => impactApi.overview(),
  });

  const columns: DataTableColumn<ImpactRecordItem>[] = [
    {
      key: 'actionTitle',
      header: 'Executed Action',
      sortValue: (r) => r.actionTitle,
      render: (r) => (
        <div>
          <div className="flex items-center gap-1.5 font-semibold text-[#002970]">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#16845B]" aria-hidden="true" />
            <span>{r.actionTitle}</span>
          </div>
          <p className="mt-0.5 text-[11px] text-[#718096]">{r.attributionNotes}</p>
        </div>
      ),
    },
    {
      key: 'baselineSr',
      header: 'Previous (Measured)',
      align: 'right',
      sortValue: (r) => r.baselineMetrics.successRate,
      render: (r) => (
        <span className="tabular-nums text-xs text-[#718096]">
          {r.baselineMetrics.successRate}%
        </span>
      ),
    },
    {
      key: 'currentSr',
      header: 'Current (Simulated)',
      align: 'right',
      sortValue: (r) => r.currentMetrics.successRate,
      render: (r) => (
        <span className="tabular-nums text-xs font-semibold text-[#16845B]">
          {r.currentMetrics.successRate}% (+{r.deltas.successRateDeltaPct}%)
        </span>
      ),
    },
    {
      key: 'prevGtv',
      header: 'Baseline GTV',
      align: 'right',
      sortValue: (r) => r.baselineMetrics.gtv,
      render: (r) => (
        <span className="tabular-nums text-xs text-[#718096]">
          {formatCompactInr(r.baselineMetrics.gtv)}
        </span>
      ),
    },
    {
      key: 'curGtv',
      header: 'Projected GTV',
      align: 'right',
      sortValue: (r) => r.currentMetrics.gtv,
      render: (r) => (
        <span className="tabular-nums text-xs font-medium text-[#172B4D]">
          {formatCompactInr(r.currentMetrics.gtv)}
        </span>
      ),
    },
    {
      key: 'costSavings',
      header: 'Est. Cost Change',
      align: 'right',
      sortValue: (r) => r.deltas.estimatedCostSavingsInr,
      render: (r) => (
        <span className="tabular-nums text-xs text-[#16845B]">
          {formatInr(r.deltas.estimatedCostSavingsInr)}
        </span>
      ),
    },
    {
      key: 'netDelta',
      header: 'Est. Net Impact',
      align: 'right',
      sortValue: (r) => r.deltas.netProceedsDeltaInr,
      render: (r) => (
        <span className="tabular-nums text-xs font-semibold text-[#16845B]">
          +{formatInr(r.deltas.netProceedsDeltaInr)}
        </span>
      ),
    },
  ];

  if (isLoading) return <PageSkeleton />;
  if (isError) {
    return (
      <div className="space-y-5">
        <PageHeading
          title="Impact Tracker"
          subtitle="Compare measured baseline windows against simulated post-action outcomes."
        />
        <ErrorState
          message={error instanceof Error ? error.message : 'Unable to load impact tracker'}
          onRetry={() => refetch()}
        />
      </div>
    );
  }
  if (!data) return null;

  const { summary, records, campaigns, attributionDisclaimer } = data;

  const chartData = records.map((r) => ({
    name: r.actionTitle.slice(0, 26) + (r.actionTitle.length > 26 ? '…' : ''),
    'Baseline (Measured)': r.baselineMetrics.successRate,
    'Post-Action (Simulated)': r.currentMetrics.successRate,
  }));

  return (
    <div className="space-y-6">
      <PageHeading
        title="Impact Tracker"
        subtitle="Before-and-after evaluation separating measured baseline ledgers from estimated outcomes."
        breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Impact Tracker' }]}
        action={
          <Link to="/actions">
            <Button variant="pillWhite" size="sm">
              Manage Actions
            </Button>
          </Link>
        }
      />

      <DemoDisclosureBanner text={attributionDisclaimer} tone="warning" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiMetric
          label="Tracked Actions"
          value={String(summary.actionsTracked)}
          subtext={`${summary.totalApprovedOrExecuted} approved or simulated`}
        />
        <KpiMetric
          label="Avg Success Lift (Est.)"
          value={`+${summary.avgSuccessRateDeltaPct}%`}
          deltaTone="positive"
          deltaText="Simulated"
          subtext="Measured baseline vs simulated outcome"
        />
        <KpiMetric
          label="Simulated GTV Lift"
          value={formatCompactInr(summary.totalGtvDeltaInr)}
          deltaTone="positive"
          deltaText="Estimated"
          subtext="Incremental settled value projection"
        />
        <KpiMetric
          label="Est. MDR Cost Savings"
          value={formatCompactInr(summary.totalEstimatedCostSavingsInr)}
          deltaTone="positive"
          deltaText="Estimated"
          subtext={`Net proceeds delta: ${formatCompactInr(summary.totalNetProceedsDeltaInr)}`}
        />
      </div>

      {records.length === 0 ? (
        <EmptyState
          title="No executed actions tracked yet"
          description="Approve and run a simulated execution in Growth Actions to generate before-and-after impact records."
          actionLabel="Go to Growth Actions"
          onAction={() => navigate('/actions')}
        />
      ) : (
        <>
          <ChartContainer
            className="rounded-[24px]"
            title="Previous vs Current Acceptance (%)"
            subtitle="Measured baseline vs simulated post-action outcome"
          >
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5EDF3" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: '#718096' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[70, 100]}
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fontSize: 11, fill: '#718096' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(v: number) => `${v}%`}
                    contentStyle={{ borderRadius: 14, border: '1px solid #E5EDF3', fontSize: 12 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Baseline (Measured)" fill="#D9ECF7" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Post-Action (Simulated)" fill="#16845B" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ChartContainer>

          <Card className="rounded-[24px]">
            <CardHeader
              title="Before-and-After Attribution Log"
              subtitle="Measured baselines paired with simulated outcome estimates"
            />
            <DataTable
              caption="Before-and-after action impact attribution log"
              columns={columns}
              rows={records}
              getRowKey={(r) => r._id}
            />
          </Card>
        </>
      )}

      {campaigns.length > 0 && (
        <Card className="rounded-[24px]">
          <CardHeader
            title="Simulated Growth Campaigns"
            subtitle="Campaign outcomes linked to approved promotions & customer recovery"
          />
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {campaigns.map((c) => (
              <div
                key={c._id}
                className="rounded-[18px] border border-[#E5EDF3] bg-[#F2FAFD] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#002970]">{c.name}</span>
                  <Badge variant="info">{c.status.replace(/_/g, ' ')}</Badge>
                </div>
                <p className="mt-1 text-xs text-[#718096]">
                  {c.incentiveType} · Target: {c.targetSegment}
                </p>
                <div className="mt-2.5 flex flex-wrap gap-4 text-xs tabular-nums">
                  <span>Impressions: {c.impressions}</span>
                  <span>Conversions: {c.conversions}</span>
                  <span className="font-semibold text-[#16845B]">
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
