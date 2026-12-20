import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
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
import { analyticsApi } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import { ChannelMetric, ReportType } from '../types';
import {
  channelLabel,
  formatCompactInr,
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
  PageHeading,
  PageSkeleton,
} from '../components/shared/StateFeedback';
import { useToast } from '../components/shared/Toast';
import { DataTable, DataTableColumn } from '../components/ui/DataTable';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  StatusIndicator,
} from '../components/ui/primitives';

const REPORT_TABS: Array<{ id: ReportType; label: string; subtitle: string }> = [
  {
    id: 'performance',
    label: 'Payment Performance',
    subtitle: 'Overall payment volume, acceptance trends, and period comparisons',
  },
  {
    id: 'channels',
    label: 'Payment Channels',
    subtitle: 'Volume, acceptance, ticket size, and net proceeds across all 6 rails',
  },
  {
    id: 'failures',
    label: 'Transaction Failures',
    subtitle: 'Failure breakdown by rail, reason code, latency, and hourly spikes',
  },
  {
    id: 'mdr',
    label: 'MDR & Processing Costs',
    subtitle: 'Estimated prototype MDR cost allocation and net merchant proceeds',
  },
  {
    id: 'growth',
    label: 'Merchant Growth',
    subtitle: 'Actionable growth opportunities, review statuses, and modelled impact',
  },
];

export const ReportsPage: React.FC = () => {
  const { dateFilter, merchant } = useAppStore();
  const { notify } = useToast();
  const [activeReport, setActiveReport] = useState<ReportType>('performance');
  const [exporting, setExporting] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['reports', merchant?._id, dateFilter],
    queryFn: () => analyticsApi.reports(dateFilter),
  });

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const blob = await analyticsApi.exportReportCsv(activeReport, dateFilter);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const dateTag = new Date().toISOString().slice(0, 10);
      a.download = `pocket-${activeReport}-report-${dateFilter.preset}-${dateTag}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      notify(`Exported ${activeReport} report CSV.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to export report CSV', 'error');
    } finally {
      setExporting(false);
    }
  };

  if (isLoading) return <PageSkeleton />;
  if (isError) {
    return (
      <div className="space-y-5">
        <PageHeading
          title="Financial & Operational Reports"
          subtitle="Unified reporting across performance, payment channels, failures, MDR, and growth."
        />
        <ErrorState
          message={error instanceof Error ? error.message : 'Unable to load reports'}
          onRetry={() => refetch()}
        />
      </div>
    );
  }
  if (!data) return null;

  const activeTabMeta = REPORT_TABS.find((t) => t.id === activeReport)!;
  const kpis = data.performance.kpis;

  const channelColumns: DataTableColumn<ChannelMetric>[] = [
    {
      key: 'channel',
      header: 'Channel',
      sortValue: (c) => c.displayName,
      render: (c) => <span className="font-semibold text-[#002970]">{c.displayName}</span>,
    },
    {
      key: 'volume',
      header: 'Settled / Total',
      align: 'right',
      sortValue: (c) => c.totalTransactions,
      render: (c) => (
        <span className="tabular-nums text-xs">
          {c.successfulTransactions}/{c.totalTransactions}
        </span>
      ),
    },
    {
      key: 'sr',
      header: 'Success %',
      align: 'right',
      sortValue: (c) => c.successRate,
      render: (c) => (
        <StatusIndicator
          status={`${c.successRate}%`}
          tone={c.successRate >= 93 ? 'success' : c.successRate >= 86 ? 'warning' : 'error'}
        />
      ),
    },
    {
      key: 'gtv',
      header: 'Gross Volume',
      align: 'right',
      sortValue: (c) => c.grossTransactionValue,
      render: (c) => <span className="tabular-nums text-xs">{formatInr(c.grossTransactionValue)}</span>,
    },
    {
      key: 'mdrCost',
      header: 'Est. MDR Cost',
      align: 'right',
      sortValue: (c) => c.estimatedMdrCost,
      render: (c) => <span className="tabular-nums text-xs">{formatInr(c.estimatedMdrCost)}</span>,
    },
    {
      key: 'net',
      header: 'Net Proceeds',
      align: 'right',
      sortValue: (c) => c.netProceeds,
      render: (c) => (
        <span className="tabular-nums text-xs font-semibold text-[#002970]">
          {formatInr(c.netProceeds)}
        </span>
      ),
    },
    {
      key: 'share',
      header: 'Share',
      align: 'right',
      sortValue: (c) => c.channelDependencyPct,
      render: (c) => <span className="tabular-nums text-xs">{c.channelDependencyPct}%</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeading
        title="Financial & Operational Reports"
        subtitle={`${merchant?.businessName || 'Merchant'} · ${data.period.preset.toUpperCase()} (${data.period.days} days)`}
        breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Reports' }]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <DateRangeBar tone="dark" />
            <Button
              variant="pillWhite"
              size="sm"
              onClick={() => void handleExportCsv()}
              disabled={exporting}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {exporting ? 'Exporting...' : 'Export Report CSV'}
            </Button>
          </div>
        }
      />

      <DemoDisclosureBanner text={data.mdrDisclaimer} tone="warning" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiMetric
          label="Gross Settled Volume"
          value={formatCompactInr(kpis.totalTransactionValue)}
          deltaText={`${kpis.previousPeriod.gtvChangePct >= 0 ? '+' : ''}${kpis.previousPeriod.gtvChangePct}%`}
          deltaTone={kpis.previousPeriod.gtvChangePct >= 0 ? 'positive' : 'negative'}
          subtext={`${kpis.successfulTransactions} settled of ${kpis.totalTransactions} attempts`}
        />
        <KpiMetric
          label="Payment Success Rate"
          value={formatPercent(kpis.paymentSuccessRate)}
          deltaText={`${kpis.previousPeriod.successRateDeltaPct >= 0 ? '+' : ''}${kpis.previousPeriod.successRateDeltaPct} pts`}
          deltaTone={kpis.previousPeriod.successRateDeltaPct >= 0 ? 'positive' : 'negative'}
          subtext={`Prior window ${formatPercent(kpis.previousPeriod.paymentSuccessRate)}`}
        />
        <KpiMetric
          label="Estimated MDR Cost"
          value={formatCompactInr(kpis.estimatedPaymentCosts)}
          deltaText={`${data.mdr.blendedMdrPct}% blended`}
          subtext={`Refunds deducted: ${formatCompactInr(kpis.refundTotal)}`}
        />
        <KpiMetric
          label="Net Merchant Proceeds"
          value={formatCompactInr(kpis.netProceeds)}
          deltaTone="positive"
          deltaText="Reconciled"
          subtext="Gross settled − Refunds − Est. MDR"
        />
      </div>

      <Card className="rounded-[24px]">
        <CardHeader title={activeTabMeta.label} subtitle={activeTabMeta.subtitle} />

        <div className="mb-5 flex flex-wrap gap-1.5 border-b border-[#E5EDF3] pb-3">
          {REPORT_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveReport(tab.id)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                activeReport === tab.id
                  ? 'border-[#00BAF2] bg-[#00BAF2] font-semibold text-[#002970]'
                  : 'border-[#E5EDF3] bg-white text-[#718096] hover:bg-[#F2FAFD] hover:text-[#172B4D]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeReport === 'performance' && (
          <div className="space-y-5">
            {data.performance.dailyTrends.length === 0 ? (
              <EmptyState
                title="No daily performance records in this window"
                description="Select Last 30D / 90D or import CSV transactions to view daily trends."
              />
            ) : (
              <>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.performance.dailyTrends}>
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
                        formatter={(v: number) => formatInr(v)}
                        labelFormatter={(label) => formatShortDate(String(label))}
                        contentStyle={{
                          borderRadius: 14,
                          border: '1px solid #E5EDF3',
                          fontSize: 12,
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="grossValue" name="Gross Volume" fill="#D9ECF7" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="netProceeds" name="Net Proceeds" fill="#00BAF2" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <DataTable
                  caption="Daily payment performance report"
                  getRowKey={(d) => d.date}
                  rows={[...data.performance.dailyTrends].reverse()}
                  columns={[
                    {
                      key: 'date',
                      header: 'Date',
                      sortValue: (d) => d.date,
                      render: (d) => (
                        <span className="font-medium text-[#002970]">
                          {formatShortDate(d.date)}
                        </span>
                      ),
                    },
                    {
                      key: 'totalCount',
                      header: 'Attempts',
                      align: 'right',
                      sortValue: (d) => d.totalCount,
                      render: (d) => <span className="tabular-nums text-xs">{d.totalCount}</span>,
                    },
                    {
                      key: 'successRate',
                      header: 'Success %',
                      align: 'right',
                      sortValue: (d) => d.successRate,
                      render: (d) => (
                        <StatusIndicator
                          status={`${d.successRate}%`}
                          tone={d.successRate >= 92 ? 'success' : d.successRate >= 85 ? 'warning' : 'error'}
                        />
                      ),
                    },
                    {
                      key: 'grossValue',
                      header: 'Gross Volume',
                      align: 'right',
                      sortValue: (d) => d.grossValue,
                      render: (d) => (
                        <span className="tabular-nums text-xs">{formatInr(d.grossValue)}</span>
                      ),
                    },
                    {
                      key: 'mdrCost',
                      header: 'Est. MDR',
                      align: 'right',
                      sortValue: (d) => d.mdrCost,
                      render: (d) => (
                        <span className="tabular-nums text-xs text-[#718096]">
                          {formatInr(d.mdrCost)}
                        </span>
                      ),
                    },
                    {
                      key: 'netProceeds',
                      header: 'Net Proceeds',
                      align: 'right',
                      sortValue: (d) => d.netProceeds,
                      render: (d) => (
                        <span className="tabular-nums text-xs font-semibold text-[#002970]">
                          {formatInr(d.netProceeds)}
                        </span>
                      ),
                    },
                  ]}
                />
              </>
            )}
          </div>
        )}

        {activeReport === 'channels' && (
          <DataTable
            caption="Payment channel performance report"
            columns={channelColumns}
            rows={data.channels.rows}
            getRowKey={(c) => c.channel}
          />
        )}

        {activeReport === 'failures' && (
          <div className="space-y-4">
            <DemoDisclosureBanner text={data.failures.factVsCauseNote} />
            {data.failures.breakdown.length === 0 ? (
              <EmptyState
                title="No failed transactions in selected period"
                description="All transactions in this reporting window succeeded or were settled."
              />
            ) : (
              <DataTable
                caption="Transaction failures by channel and reason"
                getRowKey={(f, idx) => `${f.channel}-${f.failureReason}-${idx}`}
                rows={data.failures.breakdown}
                columns={[
                  {
                    key: 'channel',
                    header: 'Channel',
                    sortValue: (f) => f.channel,
                    render: (f) => (
                      <span className="font-semibold text-[#002970]">
                        {channelLabel(f.channel)}
                      </span>
                    ),
                  },
                  {
                    key: 'reason',
                    header: 'Failure Code / Reason',
                    sortValue: (f) => f.failureReason,
                    render: (f) => (
                      <span className="font-mono text-xs text-[#172B4D]">{f.failureReason}</span>
                    ),
                  },
                  {
                    key: 'count',
                    header: 'Failures',
                    align: 'right',
                    sortValue: (f) => f.count,
                    render: (f) => (
                      <span className="tabular-nums text-xs font-semibold text-[#DC4545]">
                        {f.count} ({f.shareOfFailuresPct}%)
                      </span>
                    ),
                  },
                  {
                    key: 'value',
                    header: 'Attempted Value',
                    align: 'right',
                    sortValue: (f) => f.failedValueInr,
                    render: (f) => (
                      <span className="tabular-nums text-xs font-medium text-[#172B4D]">
                        {formatInr(f.failedValueInr)}
                      </span>
                    ),
                  },
                  {
                    key: 'latency',
                    header: 'Avg Latency',
                    align: 'right',
                    sortValue: (f) => f.avgLatencyMs,
                    render: (f) => (
                      <span className="tabular-nums text-xs text-[#718096]">{f.avgLatencyMs} ms</span>
                    ),
                  },
                ]}
              />
            )}
          </div>
        )}

        {activeReport === 'mdr' && (
          <div className="space-y-5">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.mdr.rows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5EDF3" vertical={false} />
                  <XAxis
                    dataKey="channel"
                    tickFormatter={(v) => channelLabel(v)}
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
                    formatter={(v: number) => formatInr(v)}
                    contentStyle={{ borderRadius: 14, border: '1px solid #E5EDF3', fontSize: 12 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="estimatedMdrCost" name="Est. MDR Cost" fill="#002970" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="netProceeds" name="Net Proceeds" fill="#00BAF2" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <DataTable
              caption="MDR and processing cost breakdown by channel"
              getRowKey={(r) => r.channel}
              rows={data.mdr.rows}
              columns={[
                {
                  key: 'displayName',
                  header: 'Channel',
                  sortValue: (r) => r.displayName,
                  render: (r) => <span className="font-semibold text-[#002970]">{r.displayName}</span>,
                },
                {
                  key: 'assumedMdrPercent',
                  header: 'Assumed MDR %',
                  align: 'right',
                  sortValue: (r) => r.assumedMdrPercent,
                  render: (r) => (
                    <span className="tabular-nums text-xs text-[#718096]">
                      {r.assumedMdrPercent.toFixed(2)}%
                    </span>
                  ),
                },
                {
                  key: 'grossTransactionValue',
                  header: 'Settled Gross',
                  align: 'right',
                  sortValue: (r) => r.grossTransactionValue,
                  render: (r) => (
                    <span className="tabular-nums text-xs">{formatInr(r.grossTransactionValue)}</span>
                  ),
                },
                {
                  key: 'estimatedMdrCost',
                  header: 'Est. MDR Cost',
                  align: 'right',
                  sortValue: (r) => r.estimatedMdrCost,
                  render: (r) => (
                    <span className="tabular-nums text-xs font-medium text-[#172B4D]">
                      {formatInr(r.estimatedMdrCost)} ({r.costSharePct}%)
                    </span>
                  ),
                },
                {
                  key: 'netProceeds',
                  header: 'Net Proceeds',
                  align: 'right',
                  sortValue: (r) => r.netProceeds,
                  render: (r) => (
                    <span className="tabular-nums text-xs font-semibold text-[#16845B]">
                      {formatInr(r.netProceeds)}
                    </span>
                  ),
                },
              ]}
            />
          </div>
        )}

        {activeReport === 'growth' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
              <div className="rounded-[16px] border border-[#E5EDF3] bg-[#F2FAFD] p-4">
                <span className="text-[#718096]">Total Recommendations</span>
                <p className="mt-1 tabular-nums text-2xl font-semibold text-[#002970]">
                  {data.growth.recommendationsCount}
                </p>
              </div>
              <div className="rounded-[16px] border border-[#E5EDF3] bg-[#F2FAFD] p-4">
                <span className="text-[#718096]">Accepted / Completed</span>
                <p className="mt-1 tabular-nums text-2xl font-semibold text-[#16845B]">
                  {data.growth.acceptedOrCompletedCount}
                </p>
              </div>
              <div className="rounded-[16px] border border-[#E5EDF3] bg-[#F2FAFD] p-4">
                <span className="text-[#718096]">Queued Growth Actions</span>
                <p className="mt-1 tabular-nums text-2xl font-semibold text-[#002970]">
                  {data.growth.actionsCount}
                </p>
              </div>
            </div>

            {data.growth.recommendations.length === 0 ? (
              <EmptyState
                title="No growth recommendations generated yet"
                description="Run diagnostics in the AI Growth Advisor to populate merchant recommendations."
              />
            ) : (
              <DataTable
                caption="Merchant growth recommendation summary"
                getRowKey={(r, i) => r._id || String(i)}
                rows={data.growth.recommendations}
                columns={[
                  {
                    key: 'title',
                    header: 'Opportunity',
                    sortValue: (r) => r.title,
                    render: (r) => (
                      <div>
                        <p className="font-semibold text-[#002970]">{r.title}</p>
                        <p className="text-[11px] text-[#718096]">{r.recommendedAction}</p>
                      </div>
                    ),
                  },
                  {
                    key: 'channel',
                    header: 'Channel',
                    sortValue: (r) => r.targetChannel,
                    render: (r) => <Badge variant="info">{r.targetChannel}</Badge>,
                  },
                  {
                    key: 'priority',
                    header: 'Priority',
                    sortValue: (r) => r.priority,
                    render: (r) => (
                      <StatusIndicator
                        status={r.priority}
                        tone={
                          r.priority === 'CRITICAL'
                            ? 'error'
                            : r.priority === 'HIGH'
                              ? 'warning'
                              : 'info'
                        }
                      />
                    ),
                  },
                  {
                    key: 'status',
                    header: 'Status',
                    sortValue: (r) => r.status || 'OPEN',
                    render: (r) => <Badge variant="neutral">{r.status || 'OPEN'}</Badge>,
                  },
                  {
                    key: 'impact',
                    header: 'Est. Monthly Impact',
                    align: 'right',
                    sortValue: (r) => r.estimatedImpact?.monthlyNetGainInr || 0,
                    render: (r) => (
                      <span className="tabular-nums text-xs font-semibold text-[#16845B]">
                        {formatInr(r.estimatedImpact?.monthlyNetGainInr || 0)}
                      </span>
                    ),
                  },
                ]}
              />
            )}
          </div>
        )}
      </Card>
    </div>
  );
};
