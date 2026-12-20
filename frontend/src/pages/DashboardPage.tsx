import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpRight,
  BarChart2,
  CheckCircle2,
  ListOrdered,
  Sparkles,
} from 'lucide-react';
import { aiApi, analyticsApi, authApi } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import { TransactionItem } from '../types';
import type { DashboardData } from '../types';
import {
  channelLabel,
  formatCompactInr,
  formatDateTime,
  formatInr,
  formatPercent,
  formatShortDate,
} from '../utils/format';
import {
  DateRangeBar,
  DemoDisclosureBanner,
  EmptyState,
  ErrorState,
  KpiMetric,
  PageSkeleton,
} from '../components/shared/StateFeedback';
import { useToast } from '../components/shared/Toast';
import { DataTable, DataTableColumn } from '../components/ui/DataTable';
import {
  Button,
  Card,
  CardHeader,
  ChartContainer,
  Drawer,
  StatusIndicator,
} from '../components/ui/primitives';

export const DashboardPage: React.FC = () => {
  const { dateFilter, merchant, setProfile } = useAppStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [seedingSample, setSeedingSample] = useState(false);
  const [sampleError, setSampleError] = useState('');
  const [selectedTx, setSelectedTx] = useState<TransactionItem | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['dashboard', merchant?._id, dateFilter],
    queryFn: () => analyticsApi.dashboard(dateFilter),
  });

  const leakageQuery = useQuery({
    queryKey: ['dashboard-leakage-count', merchant?._id, dateFilter],
    queryFn: () => analyticsApi.leakage(dateFilter),
    enabled: Boolean(data),
    retry: false,
  });

  const recsQuery = useQuery({
    queryKey: ['dashboard-recs-count', merchant?._id],
    queryFn: () => aiApi.recommendations(),
    enabled: Boolean(data),
    retry: false,
  });

  const handleLoadSample = async () => {
    setSampleError('');
    setSeedingSample(true);
    try {
      const res = await authApi.loadDemoData();
      setProfile(res.user, res.merchant);
      await queryClient.invalidateQueries();
      notify(`Loaded ${res.transactionsCount} synthetic sample transactions.`, 'success');
    } catch (err) {
      setSampleError(err instanceof Error ? err.message : 'Failed to load sample dataset');
    } finally {
      setSeedingSample(false);
    }
  };

  const perfSummary = useMemo(() => {
    if (!data) return [];
    const byKey = new Map(data.channelDistribution.map((c) => [c.channel, c]));
    const upi = byKey.get('UPI');
    const qr = byKey.get('QR');
    const debit = byKey.get('DEBIT_CARD');
    const credit = byKey.get('CREDIT_CARD');
    const wallet = byKey.get('WALLET');
    const pos = byKey.get('POS');

    const group = (label: string, items: Array<typeof upi>) => {
      const valid = items.filter(Boolean);
      const total = valid.reduce((s, c) => s + (c?.totalTransactions || 0), 0);
      const ok = valid.reduce((s, c) => s + (c?.successfulTransactions || 0), 0);
      const share = Number(
        valid.reduce((s, c) => s + (c?.channelDependencyPct || 0), 0).toFixed(1)
      );
      const gtv = valid.reduce((s, c) => s + (c?.grossTransactionValue || 0), 0);
      const sr = total > 0 ? Number(((ok / total) * 100).toFixed(1)) : 0;
      return { label, share, gtv, sr };
    };

    return [
      group('UPI & QR', [upi, qr]),
      group('Cards', [debit, credit]),
      group('Wallets', [wallet]),
      group('POS', [pos]),
    ];
  }, [data]);

  const txColumns: DataTableColumn<TransactionItem>[] = [
    {
      key: 'transactionId',
      header: 'Reference',
      sortValue: (tx) => tx.productName || tx.transactionId,
      render: (tx) => (
        <div>
          {tx.productName && (
            <p className="text-xs font-semibold text-[#002970]">{tx.productName}</p>
          )}
          <span className="font-mono text-xs font-medium text-[#002970]">{tx.transactionId}</span>
        </div>
      ),
    },
    {
      key: 'channel',
      header: 'Channel',
      sortValue: (tx) => channelLabel(tx.channel),
      render: (tx) => (
        <span className="text-xs font-medium text-[#172B4D]">{channelLabel(tx.channel)}</span>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      sortValue: (tx) => tx.amount,
      render: (tx) => (
        <span className="tabular-nums text-xs font-semibold text-[#002970]">
          {formatInr(tx.amount)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (tx) => tx.status,
      render: (tx) =>
        tx.status === 'SUCCESS' ? (
          <StatusIndicator status="Success" tone="success" />
        ) : tx.status === 'FAILED' ? (
          <StatusIndicator status="Failed" tone="error" />
        ) : (
          <StatusIndicator status="Refunded" tone="warning" />
        ),
    },
    {
      key: 'timestamp',
      header: 'Date',
      align: 'right',
      sortValue: (tx) => new Date(tx.timestamp).getTime(),
      render: (tx) => (
        <span className="text-xs text-[#718096]">{formatDateTime(tx.timestamp)}</span>
      ),
    },
  ];

  if (isLoading) return <PageSkeleton />;
  if (isError) {
    return (
      <div className="space-y-6">
        <div className="space-y-2 text-white">
          <p className="text-xs font-medium text-white/80">
            Merchant payment intelligence and business growth.
          </p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-[40px]">
            Welcome Back, Merchant!
          </h1>
        </div>
        <ErrorState
          message={error instanceof Error ? error.message : 'Failed to load dashboard metrics'}
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  if (!data || data.kpis.totalTransactions === 0) {
    return (
      <div className="space-y-6">
        <div className="space-y-2 text-white">
          <p className="text-xs font-medium text-white/80">
            Merchant payment intelligence and business growth.
          </p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-[40px]">
            Welcome Back, Merchant!
          </h1>
          <p className="max-w-xl text-sm text-white/85">
            Upload your transaction CSV or load the synthetic Aarav Electronics dataset to start
            analyzing payment acceptance and growth opportunities.
          </p>
        </div>
        {sampleError && <ErrorState message={sampleError} onRetry={() => void handleLoadSample()} />}
        <EmptyState
          title="No transactions in selected date range"
          description="Switch to Last 30D / 90D, upload a merchant CSV file, or load the synthetic Aarav Electronics demo dataset."
          actionLabel={seedingSample ? 'Loading Sample Data...' : 'Load Sample Demo Data'}
          onAction={() => void handleLoadSample()}
        />
        <div className="flex justify-center">
          <Button variant="pillWhite" size="sm" onClick={() => navigate('/upload')}>
            Upload CSV Transactions
          </Button>
        </div>
      </div>
    );
  }

  const { kpis, trends, recentTransactions } = data;
  const gtvDelta = kpis.previousPeriod.gtvChangePct;
  const srDelta = kpis.previousPeriod.successRateDeltaPct;
  const blendedMdr =
    kpis.totalTransactionValue > 0
      ? ((kpis.estimatedPaymentCosts / kpis.totalTransactionValue) * 100).toFixed(2)
      : '0.00';

  const openRecs = recsQuery.data || [];
  const opportunityCount =
    (leakageQuery.data?.summary.totalAlerts || 0) + openRecs.filter((r) => r.status === 'OPEN').length;
  const topOppGain = openRecs[0]?.estimatedImpact?.monthlyNetGainInr || 0;

  return (
    <div className="space-y-6">
      {/* Welcome Hero Section + Floating Translucent Volume Panel */}
      <section className="grid grid-cols-1 items-center gap-6 pt-2 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          <p className="text-xs font-medium text-white/80">
            Merchant payment intelligence and business growth.
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-[42px] sm:leading-[1.12]">
            Welcome Back, {merchant?.businessName || 'Merchant'}!
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-white/85">
            Track your payment performance, discover revenue opportunities and grow your business
            with intelligent insights.
          </p>

          {/* Compact Pill Quick Actions */}
          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <Link to="/transactions">
              <Button variant="pillWhite" size="md">
                <ListOrdered className="h-3.5 w-3.5 text-[#002970]" aria-hidden="true" />
                View Transactions
              </Button>
            </Link>
            <Link to="/payments">
              <Button variant="pillWhite" size="md">
                <BarChart2 className="h-3.5 w-3.5 text-[#002970]" aria-hidden="true" />
                Analyse Payments
              </Button>
            </Link>
          </div>
        </div>

        {/* Floating Translucent Warm-White Balance Panel */}
        <div className="lg:col-span-5">
          <div className="rounded-[24px] border border-white/30 bg-white/15 p-6 text-white backdrop-blur-md">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-white/85">Merchant Payment Volume</span>
              {merchant?.isDemo && (
                <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-medium text-white">
                  Synthetic Demo
                </span>
              )}
            </div>
            <p className="mt-3 tabular-nums text-3xl font-semibold tracking-tight sm:text-[38px]">
              {formatInr(kpis.totalTransactionValue)}
            </p>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-white/85">
              <span>
                <strong className="font-semibold text-white">
                  {gtvDelta >= 0 ? '+' : ''}
                  {gtvDelta}%
                </strong>{' '}
                this period ({dateFilter.preset})
              </span>
              <span className="tabular-nums text-white/80">
                Net {formatCompactInr(kpis.netProceeds)}
              </span>
            </div>
          </div>
        </div>
      </section>

      <DemoDisclosureBanner text={data.mdrDisclaimer} />

      {/* Main Dashboard Card Grid: Left Large Payment Overview + Right 2x2 Compact KPI Cards */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Large White Card: Payment Overview */}
        <ChartContainer
          className="rounded-[24px] lg:col-span-7"
          title="Payment Overview"
          subtitle={`${formatCompactInr(kpis.totalTransactionValue)} settled across ${kpis.totalTransactions.toLocaleString('en-IN')} attempts`}
          action={<DateRangeBar tone="light" />}
        >
          <div className="h-[260px] w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trends} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5EDF3" vertical={false} />
                <XAxis
                  dataKey="date"
                  tickFormatter={(v) => formatShortDate(v)}
                  tick={{ fontSize: 11, fill: '#718096' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => formatCompactInr(v)}
                  tick={{ fontSize: 11, fill: '#718096' }}
                  axisLine={false}
                  tickLine={false}
                  width={68}
                />
                <Tooltip
                  cursor={{ fill: '#F2FAFD' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const point = payload[0].payload as DashboardData['trends'][number];
                    return (
                      <div className="rounded-[14px] border border-[#E5EDF3] bg-white px-3 py-2 text-xs shadow-elevated">
                        <p className="font-semibold text-[#002970]">
                          {formatShortDate(point.date)}
                        </p>
                        <p className="mt-1 tabular-nums text-[#172B4D]">
                          Volume: <strong>{formatInr(point.grossValue)}</strong>
                        </p>
                        <p className="tabular-nums text-[#718096]">
                          Transactions: {point.successCount}/{point.totalCount} settled ({point.successRate}% SR)
                        </p>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="grossValue" radius={[6, 6, 0, 0]}>
                  {trends.map((entry, idx) => (
                    <Cell
                      key={entry.date}
                      fill={idx === trends.length - 1 ? '#00BAF2' : '#D9ECF7'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartContainer>

        {/* Right 2x2 Compact White Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-5">
          <KpiMetric
            label="Successful Transactions"
            value={kpis.successfulTransactions.toLocaleString('en-IN')}
            deltaText={`${kpis.totalTransactions} attempts`}
            deltaTone="neutral"
            subtext={`${kpis.failedTransactions} failed (${formatCompactInr(kpis.attemptedFailedValue)} attempted)`}
            icon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
          />

          <KpiMetric
            label="Payment Success Rate"
            value={formatPercent(kpis.paymentSuccessRate)}
            deltaText={`${srDelta >= 0 ? '+' : ''}${srDelta} pts`}
            deltaTone={srDelta >= 0 ? 'positive' : 'negative'}
            subtext={`Prior period ${formatPercent(kpis.previousPeriod.paymentSuccessRate)}`}
          />

          <KpiMetric
            label="Estimated Processing Costs"
            value={formatCompactInr(kpis.estimatedPaymentCosts)}
            deltaText={`${blendedMdr}% blended`}
            deltaTone="neutral"
            subtext={`Configurable assumption · Refunds ${formatCompactInr(kpis.refundTotal)}`}
          />

          <Card className="flex flex-col justify-between rounded-[20px] p-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#718096]">
                  Merchant Growth Opportunities
                </span>
                <Sparkles className="h-4 w-4 text-[#00BAF2]" aria-hidden="true" />
              </div>
              <p className="mt-2.5 tabular-nums text-[26px] font-semibold tracking-tight text-[#002970]">
                {opportunityCount || openRecs.length}
              </p>
              <p className="mt-2 text-xs text-[#718096]">
                {topOppGain > 0
                  ? `Top estimated recovery: ${formatCompactInr(topOppGain)}/mo`
                  : 'Review channel acceptance & leakage'}
              </p>
            </div>
            <Link
              to="/advisor"
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#007FC4] hover:text-[#002970] hover:underline"
            >
              Inspect in Advisor
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Card>
        </div>
      </section>

      {/* Lower Two-Column White Panel Arrangement */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="rounded-[24px] lg:col-span-7">
          <CardHeader
            title="Recent Transactions"
            subtitle="Click any transaction to inspect payment telemetry"
            action={
              <Link
                to="/transactions"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#007FC4] hover:text-[#002970] hover:underline"
              >
                View All
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            }
          />
          <DataTable
            caption="Recent transactions in selected date range"
            columns={txColumns}
            rows={recentTransactions}
            getRowKey={(tx) => tx._id}
            onRowClick={(tx) => setSelectedTx(tx)}
          />
        </Card>

        <ChartContainer
          className="rounded-[24px] lg:col-span-5"
          title="Payment Performance"
          subtitle="GTV share & acceptance rate across UPI, Cards, Wallets & POS"
          footer={
            <div className="flex items-center justify-between">
              <span>All 6 payment rails monitored</span>
              <Link to="/payments" className="font-semibold text-[#007FC4] hover:text-[#002970] hover:underline">
                Full comparison
              </Link>
            </div>
          }
        >
          <div className="space-y-4">
            {perfSummary.map((item, idx) => (
              <div key={item.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#172B4D]">{item.label}</span>
                  <div className="flex items-center gap-2 tabular-nums">
                    <span className="font-semibold text-[#002970]">{item.share}%</span>
                    <span className="text-[#718096]">· {item.sr}% SR</span>
                  </div>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F2FAFD]">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, Math.max(3, item.share))}%`,
                      backgroundColor: idx === 0 ? '#00BAF2' : idx === 1 ? '#002970' : '#94C9E8',
                    }}
                  />
                </div>
                <p className="text-[11px] text-[#718096] tabular-nums">
                  {formatCompactInr(item.gtv)} settled volume
                </p>
              </div>
            ))}
          </div>
        </ChartContainer>
      </section>

      <Drawer
        open={Boolean(selectedTx)}
        onClose={() => setSelectedTx(null)}
        title="Transaction Details"
      >
        {selectedTx && (
          <div className="space-y-4 text-xs">
            <div className="rounded-[18px] border border-[#E5EDF3] bg-[#F2FAFD] p-4">
              <span className="text-[#718096]">Transaction Amount</span>
              <p className="mt-1 tabular-nums text-2xl font-semibold text-[#002970]">
                {formatInr(selectedTx.amount, 2)}
              </p>
              <div className="mt-2">
                {selectedTx.status === 'SUCCESS' ? (
                  <StatusIndicator status="Success" tone="success" />
                ) : selectedTx.status === 'FAILED' ? (
                  <StatusIndicator status="Failed" tone="error" />
                ) : (
                  <StatusIndicator status="Refunded" tone="warning" />
                )}
              </div>
            </div>

            <div className="divide-y divide-[#E5EDF3] rounded-[18px] border border-[#E5EDF3] px-4">
              {[
                ...(selectedTx.productName ? [['Product', selectedTx.productName]] : []),
                ...(typeof selectedTx.costPrice === 'number'
                  ? [['Product Cost (COGS)', formatInr(selectedTx.costPrice, 2)]]
                  : []),
                ['Reference ID', selectedTx.transactionId],
                ['Customer Ref', selectedTx.customerRef],
                ['Payment Method', channelLabel(selectedTx.channel)],
                ['Date & Time', formatDateTime(selectedTx.timestamp)],
                ['Gateway / Terminal', selectedTx.deviceOrGateway],
                ['Latency', `${selectedTx.latencyMs} ms`],
                ['Est. MDR Rate', `${selectedTx.mdrRateApplied.toFixed(2)}% (assumption)`],
                ['Est. Processing Cost', formatInr(selectedTx.estimatedMdrAmount, 2)],
                ['Net Proceeds', formatInr(selectedTx.netAmount, 2)],
                ['Failure Reason', selectedTx.failureReason || 'None'],
              ].map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-4 py-2.5">
                  <span className="text-[#718096]">{k}</span>
                  <span className="text-right font-medium text-[#172B4D] tabular-nums">{v}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
};
