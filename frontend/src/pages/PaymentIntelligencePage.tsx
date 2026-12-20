import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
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
import { Settings, Sliders } from 'lucide-react';
import { analyticsApi } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import { ChannelMetric } from '../types';
import { channelLabel, formatCompactInr, formatInr } from '../utils/format';
import {
  DateRangeBar,
  DemoDisclosureBanner,
  ErrorState,
  KpiMetric,
  PageHeading,
  PageSkeleton,
} from '../components/shared/StateFeedback';
import { DataTable, DataTableColumn } from '../components/ui/DataTable';
import {
  Button,
  Card,
  CardHeader,
  ChartContainer,
  Select,
  StatusIndicator,
} from '../components/ui/primitives';

export const PaymentIntelligencePage: React.FC = () => {
  const { dateFilter, merchant } = useAppStore();
  const [channelA, setChannelA] = useState('CREDIT_CARD');
  const [channelB, setChannelB] = useState('UPI');

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['channels', merchant?._id, dateFilter],
    queryFn: () => analyticsApi.channels(dateFilter),
  });

  const columns: DataTableColumn<ChannelMetric>[] = [
    {
      key: 'channel',
      header: 'Channel',
      sortValue: (c) => c.displayName,
      render: (c) => (
        <div>
          <div className="font-semibold text-[#002970]">{c.displayName}</div>
          {c.topFailureReason && (
            <div className="text-[11px] text-[#718096]">Top issue: {c.topFailureReason}</div>
          )}
        </div>
      ),
    },
    {
      key: 'volume',
      header: 'Volume',
      align: 'right',
      sortValue: (c) => c.totalTransactions,
      render: (c) => (
        <span className="tabular-nums text-xs text-[#172B4D]">
          {c.successfulTransactions}/{c.totalTransactions}
        </span>
      ),
    },
    {
      key: 'successRate',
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
      key: 'failureRate',
      header: 'Failure %',
      align: 'right',
      sortValue: (c) => c.failureRate,
      render: (c) => (
        <span className="tabular-nums text-xs font-medium text-[#DC4545]">{c.failureRate}%</span>
      ),
    },
    {
      key: 'atv',
      header: 'Avg Ticket',
      align: 'right',
      sortValue: (c) => c.averageTransactionValue,
      render: (c) => (
        <span className="tabular-nums text-xs text-[#718096]">
          {formatInr(c.averageTransactionValue)}
        </span>
      ),
    },
    {
      key: 'gross',
      header: 'Gross Value',
      align: 'right',
      sortValue: (c) => c.grossTransactionValue,
      render: (c) => (
        <span className="tabular-nums text-xs font-medium text-[#172B4D]">
          {formatInr(c.grossTransactionValue)}
        </span>
      ),
    },
    {
      key: 'mdrPct',
      header: 'Est. MDR',
      align: 'right',
      sortValue: (c) => c.assumedMdrPercent,
      render: (c) => (
        <span className="tabular-nums text-xs text-[#718096]">
          {c.assumedMdrPercent.toFixed(2)}%
        </span>
      ),
    },
    {
      key: 'mdrCost',
      header: 'Est. MDR Cost',
      align: 'right',
      sortValue: (c) => c.estimatedMdrCost,
      render: (c) => (
        <span className="tabular-nums text-xs text-[#718096]">
          {formatInr(c.estimatedMdrCost)}
        </span>
      ),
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
      render: (c) => (
        <span className="tabular-nums text-xs font-medium text-[#172B4D]">
          {c.channelDependencyPct}%
        </span>
      ),
    },
  ];

  if (isLoading) return <PageSkeleton />;
  if (isError) {
    return (
      <div className="space-y-5">
        <PageHeading
          title="Payment Intelligence"
          subtitle="Payment volume, channel distribution, acceptance rates, and estimated MDR."
        />
        <ErrorState
          message={error instanceof Error ? error.message : 'Failed to load payment intelligence'}
          onRetry={() => refetch()}
        />
      </div>
    );
  }
  if (!data) return null;

  const { channels, totals } = data;
  const compA = channels.find((c) => c.channel === channelA) || channels[0];
  const compB = channels.find((c) => c.channel === channelB) || channels[1];

  return (
    <div className="space-y-6">
      <PageHeading
        title="Payment Intelligence"
        subtitle="Payment volume analysis, channel distribution, failure rates, and estimated MDR."
        breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Payment Intelligence' }]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <DateRangeBar tone="dark" />
            <Link to="/settings">
              <Button variant="pillWhite" size="sm">
                <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                Edit MDR
              </Button>
            </Link>
            <Link to="/simulator">
              <Button variant="pillWhite" size="sm">
                <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
                Simulate Mix
              </Button>
            </Link>
          </div>
        }
      />

      <DemoDisclosureBanner text={data.mdrDisclaimer} tone="warning" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiMetric
          label="Payment Volume Analysis"
          value={formatCompactInr(totals.grossTransactionValue)}
          subtext={`${totals.successfulTransactions} successful transactions`}
        />
        <KpiMetric
          label="Estimated MDR Costs"
          value={formatCompactInr(totals.estimatedMdrCost)}
          subtext="Configurable prototype assumptions"
        />
        <KpiMetric
          label="Total Refunds"
          value={formatCompactInr(totals.refundAmount)}
          subtext="Deducted from net proceeds"
        />
        <KpiMetric
          label="Net Merchant Proceeds"
          value={formatCompactInr(totals.netProceeds)}
          deltaTone="positive"
          deltaText="After Est. MDR"
          subtext="Gross settled − Refunds − Est. MDR"
        />
      </div>

      <Card className="rounded-[24px]">
        <CardHeader
          title="Payment Channel Distribution & Performance"
          subtitle="Click any column header to sort by volume, success rate, failure rate, ATV, or net proceeds"
        />
        <DataTable
          caption="Payment channel performance comparison"
          columns={columns}
          rows={channels}
          getRowKey={(c) => c.channel}
        />
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <ChartContainer
          className="rounded-[24px] lg:col-span-7"
          title="Channel Proceeds vs Processing Cost"
          subtitle="Minimal comparison across all 6 payment channels"
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={channels}>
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
                <Bar
                  dataKey="grossTransactionValue"
                  name="Gross Volume"
                  fill="#D9ECF7"
                  radius={[6, 6, 0, 0]}
                />
                <Bar dataKey="netProceeds" name="Net Proceeds" fill="#00BAF2" radius={[6, 6, 0, 0]} />
                <Bar dataKey="estimatedMdrCost" name="Est. MDR" fill="#002970" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartContainer>

        <Card className="rounded-[24px] lg:col-span-5">
          <CardHeader
            title="Channel Performance Comparison"
            subtitle="Side-by-side comparison of acceptance, MDR, and ticket size"
          />
          <div className="mb-4 grid grid-cols-2 gap-2.5">
            <Select
              value={channelA}
              onChange={(e) => setChannelA(e.target.value)}
              aria-label="Primary channel"
            >
              {channels.map((c) => (
                <option key={c.channel} value={c.channel}>
                  {c.displayName}
                </option>
              ))}
            </Select>
            <Select
              value={channelB}
              onChange={(e) => setChannelB(e.target.value)}
              aria-label="Comparison channel"
            >
              {channels.map((c) => (
                <option key={c.channel} value={c.channel}>
                  {c.displayName}
                </option>
              ))}
            </Select>
          </div>

          {compA && compB && (
            <div className="divide-y divide-[#E5EDF3] text-xs">
              {[
                ['Success Rate', `${compA.successRate}%`, `${compB.successRate}%`],
                ['Failure Rate', `${compA.failureRate}%`, `${compB.failureRate}%`],
                ['Assumed MDR %', `${compA.assumedMdrPercent}%`, `${compB.assumedMdrPercent}%`],
                [
                  'Average Ticket',
                  formatInr(compA.averageTransactionValue),
                  formatInr(compB.averageTransactionValue),
                ],
                [
                  'Estimated MDR Cost',
                  formatInr(compA.estimatedMdrCost),
                  formatInr(compB.estimatedMdrCost),
                ],
                ['Net Proceeds', formatInr(compA.netProceeds), formatInr(compB.netProceeds)],
                ['Avg Latency', `${compA.avgLatencyMs} ms`, `${compB.avgLatencyMs} ms`],
              ].map(([label, valA, valB]) => (
                <div key={label} className="grid grid-cols-3 items-center py-2.5">
                  <span className="text-[#718096]">{label}</span>
                  <span className="text-right tabular-nums font-semibold text-[#172B4D]">
                    {valA}
                  </span>
                  <span className="text-right tabular-nums font-semibold text-[#007FC4]">
                    {valB}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
