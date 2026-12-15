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
import { channelLabel, formatCompactInr, formatInr } from '../utils/format';
import {
  DemoDisclosureBanner,
  ErrorState,
  KpiCard,
  PageSkeleton,
} from '../components/shared/StateFeedback';
import { Badge, Button, Card, CardHeader, Select } from '../components/ui/primitives';

export const PaymentIntelligencePage: React.FC = () => {
  const { dateFilter, merchant } = useAppStore();
  const [channelA, setChannelA] = useState('CREDIT_CARD');
  const [channelB, setChannelB] = useState('UPI');

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['channels', merchant?._id, dateFilter],
    queryFn: () => analyticsApi.channels(dateFilter),
  });

  if (isLoading) return <PageSkeleton />;
  if (isError) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Failed to load payment intelligence'}
        onRetry={() => refetch()}
      />
    );
  }
  if (!data) return null;

  const { channels, totals } = data;
  const compA = channels.find((c) => c.channel === channelA) || channels[0];
  const compB = channels.find((c) => c.channel === channelB) || channels[1];

  return (
    <div className="space-y-5">
      <DemoDisclosureBanner text={data.mdrDisclaimer} tone="warning" />

      {/* Financial Flow Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Gross Settled Value"
          value={formatCompactInr(totals.grossTransactionValue)}
          subtext={`${totals.successfulTransactions} successful transactions`}
        />
        <KpiCard
          label="Estimated MDR Costs"
          value={formatCompactInr(totals.estimatedMdrCost)}
          subtext="Based on configurable prototype assumptions"
        />
        <KpiCard
          label="Total Refunds"
          value={formatCompactInr(totals.refundAmount)}
          subtext="Excluded from net merchant proceeds"
        />
        <KpiCard
          label="Net Merchant Proceeds"
          value={formatCompactInr(totals.netProceeds)}
          subtext="Gross settled − Refunds − Estimated MDR"
          deltaTone="positive"
        />
      </div>

      {/* 6-Channel Comparison Matrix Table */}
      <Card>
        <CardHeader
          title="6-Channel Performance & Net Proceeds Breakdown"
          subtitle="Gross transaction value, configurable MDR drag, failure rates, and channel dependency"
          action={
            <div className="flex items-center gap-2">
              <Link to="/settings">
                <Button variant="secondary" size="sm">
                  <Settings className="h-3.5 w-3.5" />
                  Edit Assumed MDR
                </Button>
              </Link>
              <Link to="/simulator">
                <Button size="sm">
                  <Sliders className="h-3.5 w-3.5" />
                  Simulate Mix Shift
                </Button>
              </Link>
            </div>
          }
        />

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-surface-border bg-surface-subtle text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                <th className="px-3 py-2.5">Channel</th>
                <th className="px-3 py-2.5 text-right">Volume</th>
                <th className="px-3 py-2.5 text-right">Success %</th>
                <th className="px-3 py-2.5 text-right">Fail %</th>
                <th className="px-3 py-2.5 text-right">Gross Value</th>
                <th className="px-3 py-2.5 text-right">Assumed MDR</th>
                <th className="px-3 py-2.5 text-right">Est. MDR Cost</th>
                <th className="px-3 py-2.5 text-right">Refunds</th>
                <th className="px-3 py-2.5 text-right">Net Proceeds</th>
                <th className="px-3 py-2.5 text-right">GTV Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border">
              {channels.map((ch) => (
                <tr key={ch.channel} className="hover:bg-surface-subtle/60">
                  <td className="px-3 py-3">
                    <div className="font-medium text-ink-primary">{ch.displayName}</div>
                    {ch.topFailureReason && (
                      <div className="text-[11px] text-ink-secondary">
                        Top error: {ch.topFailureReason}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {ch.successfulTransactions}/{ch.totalTransactions}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    <Badge
                      variant={
                        ch.successRate >= 93 ? 'success' : ch.successRate >= 86 ? 'warning' : 'error'
                      }
                    >
                      {ch.successRate}%
                    </Badge>
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-status-error">
                    {ch.failureRate}%
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums font-medium">
                    {formatInr(ch.grossTransactionValue)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-ink-secondary">
                    {ch.assumedMdrPercent.toFixed(2)}%
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-ink-secondary">
                    {formatInr(ch.estimatedMdrCost)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-ink-secondary">
                    {formatInr(ch.refundAmount)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums font-semibold text-ink-primary">
                    {formatInr(ch.netProceeds)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {ch.channelDependencyPct}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Channel Comparison & Chart */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader
            title="Gross Value vs Net Proceeds by Channel"
            subtitle="Visualizing processing cost gap across rails"
          />
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={channels}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF0" vertical={false} />
                <XAxis
                  dataKey="channel"
                  tickFormatter={(v) => channelLabel(v)}
                  tick={{ fontSize: 11, fill: '#62748A' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => formatCompactInr(v)}
                  tick={{ fontSize: 11, fill: '#62748A' }}
                  axisLine={false}
                  tickLine={false}
                  width={68}
                />
                <Tooltip
                  formatter={(v: number) => formatInr(v)}
                  contentStyle={{ borderRadius: 8, border: '1px solid #E5EAF0', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="grossTransactionValue" name="Gross GTV" fill="#00BAF2" radius={[4, 4, 0, 0]} />
                <Bar dataKey="netProceeds" name="Net Proceeds" fill="#102A43" radius={[4, 4, 0, 0]} />
                <Bar dataKey="estimatedMdrCost" name="Est. MDR Cost" fill="#D94B4B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader
            title="Head-to-Head Channel Comparator"
            subtitle="Compare any two payment rails side by side"
          />
          <div className="mb-4 grid grid-cols-2 gap-2.5">
            <Select value={channelA} onChange={(e) => setChannelA(e.target.value)} aria-label="Channel A">
              {channels.map((c) => (
                <option key={c.channel} value={c.channel}>
                  {c.displayName}
                </option>
              ))}
            </Select>
            <Select value={channelB} onChange={(e) => setChannelB(e.target.value)} aria-label="Channel B">
              {channels.map((c) => (
                <option key={c.channel} value={c.channel}>
                  {c.displayName}
                </option>
              ))}
            </Select>
          </div>

          {compA && compB && (
            <div className="divide-y divide-surface-border text-xs">
              {[
                ['Success Rate', `${compA.successRate}%`, `${compB.successRate}%`],
                ['Assumed MDR %', `${compA.assumedMdrPercent}%`, `${compB.assumedMdrPercent}%`],
                ['Average Ticket', formatInr(compA.averageTransactionValue), formatInr(compB.averageTransactionValue)],
                ['Estimated MDR Cost', formatInr(compA.estimatedMdrCost), formatInr(compB.estimatedMdrCost)],
                ['Net Proceeds', formatInr(compA.netProceeds), formatInr(compB.netProceeds)],
                ['Avg Latency', `${compA.avgLatencyMs} ms`, `${compB.avgLatencyMs} ms`],
              ].map(([label, valA, valB]) => (
                <div key={label} className="grid grid-cols-3 items-center py-2.5">
                  <span className="text-ink-secondary">{label}</span>
                  <span className="text-right tabular-nums font-semibold text-ink-primary">{valA}</span>
                  <span className="text-right tabular-nums font-semibold text-navy-900">{valB}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
