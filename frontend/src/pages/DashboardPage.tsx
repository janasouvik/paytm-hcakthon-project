import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpRight,
  CheckCircle2,
  IndianRupee,
  Percent,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { analyticsApi, authApi } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import {
  channelLabel,
  formatCompactInr,
  formatDateTime,
  formatInr,
  formatPercent,
  formatShortDate,
} from '../utils/format';
import {
  DemoDisclosureBanner,
  EmptyState,
  ErrorState,
  KpiCard,
  PageSkeleton,
} from '../components/shared/StateFeedback';
import { Badge, Button, Card, CardHeader } from '../components/ui/primitives';

export const DashboardPage: React.FC = () => {
  const { dateFilter, merchant, setProfile } = useAppStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [seedingSample, setSeedingSample] = useState(false);
  const [sampleError, setSampleError] = useState('');

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['dashboard', merchant?._id, dateFilter],
    queryFn: () => analyticsApi.dashboard(dateFilter),
  });

  const handleLoadSample = async () => {
    setSampleError('');
    setSeedingSample(true);
    try {
      const res = await authApi.loadDemoData();
      setProfile(res.user, res.merchant);
      await queryClient.invalidateQueries();
    } catch (err) {
      setSampleError(err instanceof Error ? err.message : 'Failed to load sample dataset');
    } finally {
      setSeedingSample(false);
    }
  };

  if (isLoading) return <PageSkeleton />;
  if (isError) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Failed to load dashboard metrics'}
        onRetry={() => refetch()}
      />
    );
  }
  if (!data || data.kpis.totalTransactions === 0) {
    return (
      <div className="space-y-4">
        {sampleError && <ErrorState message={sampleError} onRetry={() => void handleLoadSample()} />}
        <EmptyState
          title="No transactions in selected date range"
          description="Switch to Last 30D / 90D, upload a merchant CSV file, or load the synthetic Aarav Electronics demo dataset."
          actionLabel={seedingSample ? 'Loading Sample Data...' : 'Load Sample Demo Data'}
          onAction={() => void handleLoadSample()}
        />
        <div className="flex justify-center">
          <Button variant="secondary" size="sm" onClick={() => navigate('/upload')}>
            Or Upload CSV Transactions
          </Button>
        </div>
      </div>
    );
  }

  const { kpis, trends, channelDistribution, healthIndicators, recentTransactions } = data;
  const gtvDelta = kpis.previousPeriod.gtvChangePct;
  const srDelta = kpis.previousPeriod.successRateDeltaPct;

  return (
    <div className="space-y-5">
      <DemoDisclosureBanner text={data.mdrDisclaimer} />

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Total Transaction Value (GTV)"
          value={formatCompactInr(kpis.totalTransactionValue)}
          subtext={`Avg ticket ${formatInr(kpis.averageTransactionValue)} · Net ${formatCompactInr(kpis.netProceeds)}`}
          deltaText={`${gtvDelta >= 0 ? '+' : ''}${gtvDelta}% vs prior`}
          deltaTone={gtvDelta >= 0 ? 'positive' : 'negative'}
          icon={<IndianRupee className="h-4 w-4" />}
        />
        <KpiCard
          label="Payment Success Rate"
          value={formatPercent(kpis.paymentSuccessRate)}
          subtext={`${kpis.successfulTransactions} succeeded / ${kpis.totalTransactions} attempts`}
          deltaText={`${srDelta >= 0 ? '+' : ''}${srDelta} pts`}
          deltaTone={srDelta >= 0 ? 'positive' : 'negative'}
          icon={<Percent className="h-4 w-4" />}
        />
        <KpiCard
          label="Failed Transactions"
          value={String(kpis.failedTransactions)}
          subtext={`${formatCompactInr(kpis.attemptedFailedValue)} attempted failed value`}
          deltaText={`${((kpis.failedTransactions / Math.max(1, kpis.totalTransactions)) * 100).toFixed(1)}% fail rate`}
          deltaTone={kpis.failedTransactions > 0 ? 'negative' : 'positive'}
          icon={<XCircle className="h-4 w-4" />}
        />
        <KpiCard
          label="Estimated Payment Costs (MDR)"
          value={formatCompactInr(kpis.estimatedPaymentCosts)}
          subtext={`Configurable assumption · Refunds ${formatCompactInr(kpis.refundTotal)}`}
          deltaText={`${kpis.totalTransactionValue > 0 ? ((kpis.estimatedPaymentCosts / kpis.totalTransactionValue) * 100).toFixed(2) : '0.00'}% blended`}
          deltaTone="neutral"
          icon={<ShieldAlert className="h-4 w-4" />}
        />
      </div>

      {/* Business Health Indicators */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {healthIndicators.map((h) => (
          <Card key={h.id} className="p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-ink-secondary">{h.label}</span>
              <Badge
                variant={
                  h.status === 'HEALTHY'
                    ? 'success'
                    : h.status === 'WATCH'
                      ? 'warning'
                      : 'error'
                }
              >
                {h.status}
              </Badge>
            </div>
            <p className="mt-1.5 tabular-nums text-sm font-semibold text-ink-primary">{h.value}</p>
            <p className="mt-0.5 text-[11px] text-ink-secondary">{h.detail}</p>
          </Card>
        ))}
      </div>

      {/* Main Charts Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader
            title="Revenue & Payment Acceptance Trend"
            subtitle="Daily settled GTV (INR) vs daily payment success rate (%)"
            action={
              <Link to="/advisor">
                <Button variant="secondary" size="sm">
                  Ask AI Why
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            }
          />
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={trends} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF0" vertical={false} />
                <XAxis
                  dataKey="date"
                  tickFormatter={(v) => formatShortDate(v)}
                  tick={{ fontSize: 11, fill: '#62748A' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="left"
                  tickFormatter={(v) => formatCompactInr(v)}
                  tick={{ fontSize: 11, fill: '#62748A' }}
                  axisLine={false}
                  tickLine={false}
                  width={68}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={[60, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: '#62748A' }}
                  axisLine={false}
                  tickLine={false}
                  width={44}
                />
                <Tooltip
                  formatter={(value: number, name: string) =>
                    name === 'Success Rate %' ? `${value}%` : formatInr(value)
                  }
                  labelFormatter={(label) => formatShortDate(String(label))}
                  contentStyle={{
                    borderRadius: 8,
                    border: '1px solid #E5EAF0',
                    fontSize: 12,
                  }}
                />
                <Area
                  yAxisId="left"
                  type="monotone"
                  dataKey="grossValue"
                  name="Gross Value"
                  fill="#E6F8FE"
                  stroke="#00BAF2"
                  strokeWidth={2}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="successRate"
                  name="Success Rate %"
                  stroke="#102A43"
                  strokeWidth={2}
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader
            title="Payment Channel Mix"
            subtitle="Settled GTV share across 6 payment rails"
            action={
              <Link to="/payments" className="text-xs font-medium text-brand-blueDark hover:underline">
                Details
              </Link>
            }
          />
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={channelDistribution}
                layout="vertical"
                margin={{ top: 0, right: 12, left: 6, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF0" horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: '#62748A' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="channel"
                  tickFormatter={(v) => channelLabel(v)}
                  tick={{ fontSize: 11, fill: '#172B4D' }}
                  axisLine={false}
                  tickLine={false}
                  width={84}
                />
                <Tooltip
                  formatter={(val: number) => [`${val}% of GTV`, 'Share']}
                  contentStyle={{ borderRadius: 8, border: '1px solid #E5EAF0', fontSize: 12 }}
                />
                <Bar dataKey="channelDependencyPct" radius={[0, 4, 4, 0]}>
                  {channelDistribution.map((entry) => (
                    <Cell key={entry.channel} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 space-y-1.5 border-t border-surface-border pt-3">
            {channelDistribution.slice(0, 3).map((ch) => (
              <div key={ch.channel} className="flex items-center justify-between text-xs">
                <span className="text-ink-secondary">{ch.displayName}</span>
                <span className="tabular-nums font-medium text-ink-primary">
                  {ch.successRate}% success
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Recent Transactions Table */}
      <Card>
        <CardHeader
          title="Recent Transactions"
          subtitle="Latest recorded transactions in selected date window"
          action={
            <Link to="/transactions">
              <Button variant="secondary" size="sm">
                View Full Ledger
              </Button>
            </Link>
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-surface-border bg-surface-subtle text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                <th className="px-3 py-2.5">Transaction ID</th>
                <th className="px-3 py-2.5">Timestamp</th>
                <th className="px-3 py-2.5">Channel</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Amount</th>
                <th className="px-3 py-2.5 text-right">Est. MDR</th>
                <th className="px-3 py-2.5 text-right">Net Proceeds</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border">
              {recentTransactions.map((tx) => (
                <tr key={tx._id} className="hover:bg-surface-subtle/60">
                  <td className="px-3 py-3 font-mono text-xs text-ink-primary">
                    {tx.transactionId}
                  </td>
                  <td className="px-3 py-3 text-xs text-ink-secondary">
                    {formatDateTime(tx.timestamp)}
                  </td>
                  <td className="px-3 py-3 text-xs font-medium text-ink-primary">
                    {channelLabel(tx.channel)}
                  </td>
                  <td className="px-3 py-3">
                    {tx.status === 'SUCCESS' ? (
                      <Badge variant="success">
                        <CheckCircle2 className="h-3 w-3" /> Success
                      </Badge>
                    ) : tx.status === 'FAILED' ? (
                      <Badge variant="error">
                        Failed {tx.failureReason ? `· ${tx.failureReason}` : ''}
                      </Badge>
                    ) : (
                      <Badge variant="warning">Refunded</Badge>
                    )}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums font-medium text-ink-primary">
                    {formatInr(tx.amount)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-xs text-ink-secondary">
                    {formatInr(tx.estimatedMdrAmount, 2)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums font-medium text-ink-primary">
                    {formatInr(tx.netAmount, 2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
