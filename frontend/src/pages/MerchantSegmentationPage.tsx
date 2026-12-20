import React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { merchantsApi } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import { channelLabel, formatCompactInr, formatInr } from '../utils/format';
import {
  DemoDisclosureBanner,
  ErrorState,
  PageSkeleton,
} from '../components/shared/StateFeedback';
import { Badge, Card, CardHeader } from '../components/ui/primitives';

export const MerchantSegmentationPage: React.FC = () => {
  const { merchant } = useAppStore();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['merchant-segments', merchant?._id],
    queryFn: () => merchantsApi.segments(),
  });

  if (isLoading) return <PageSkeleton />;
  if (isError) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Unable to load merchant segmentation cohort'}
        onRetry={() => refetch()}
      />
    );
  }
  if (!data) return null;

  return (
    <div className="space-y-5">
      <DemoDisclosureBanner text={data.disclaimer} />

      {/* Segment Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {data.segments.map((seg) => (
          <Card key={seg.name} className="p-4">
            <p className="text-xs font-semibold text-ink-primary">{seg.name}</p>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="tabular-nums text-xl font-bold text-navy-900">
                {seg.merchantCount}
              </span>
              <span className="tabular-nums text-xs text-ink-secondary">
                {seg.avgSuccessRate}% avg SR
              </span>
            </div>
            <p className="mt-1 text-xs font-medium text-ink-secondary">
              GTV: {formatCompactInr(seg.totalGtv)}
            </p>
            <p className="mt-2 text-[11px] text-brand-blueDark">{seg.focusPriority}</p>
          </Card>
        ))}
      </div>

      {/* Cohort Visual */}
      <Card>
        <CardHeader
          title="Cohort Gross Transaction Value & Acceptance Comparison"
          subtitle="Paytm ecosystem view across synthetic Indian merchant personas"
        />
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.merchants}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF0" vertical={false} />
              <XAxis
                dataKey="businessName"
                tick={{ fontSize: 11, fill: '#62748A' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(v) => formatCompactInr(v)}
                tick={{ fontSize: 11, fill: '#62748A' }}
                width={68}
              />
              <Tooltip formatter={(v: number) => formatInr(v)} />
              <Bar dataKey="grossTransactionValue" name="Gross GTV" fill="#102A43" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Priority Matrix Table */}
      <Card>
        <CardHeader
          title="Paytm Merchant Acquisition & Retention Priority Matrix"
          subtitle="Segment classification and tailored payment-mix playbooks"
        />
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-surface-border bg-surface-subtle text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                <th className="px-3 py-2.5">Merchant</th>
                <th className="px-3 py-2.5">Segment</th>
                <th className="px-3 py-2.5 text-right">Volume</th>
                <th className="px-3 py-2.5 text-right">GTV</th>
                <th className="px-3 py-2.5 text-right">ATV</th>
                <th className="px-3 py-2.5 text-right">Success %</th>
                <th className="px-3 py-2.5 text-right">UPI/QR %</th>
                <th className="px-3 py-2.5">Recommended Ecosystem Playbook</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border">
              {data.merchants.map((m) => (
                <tr
                  key={m.merchantId}
                  className={m.isCurrentMerchant ? 'bg-brand-blueSoft/40' : 'hover:bg-surface-subtle/60'}
                >
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-1.5 font-semibold text-ink-primary">
                      {m.businessName}
                      {m.isCurrentMerchant && <Badge variant="info">You</Badge>}
                    </div>
                    <div className="text-[11px] text-ink-secondary">
                      {m.category} · {m.city}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <Badge
                      variant={
                        m.segment.includes('Underperforming')
                          ? 'error'
                          : m.segment.includes('Low-Success')
                            ? 'warning'
                            : 'info'
                      }
                    >
                      {m.segment}
                    </Badge>
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">{m.totalTransactions}</td>
                  <td className="px-3 py-3 text-right tabular-nums font-medium">
                    {formatCompactInr(m.grossTransactionValue)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {formatInr(m.averageTransactionValue)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums font-semibold">
                    {m.successRate}%
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {m.upiQrSharePct}% ({channelLabel(m.preferredChannel)})
                  </td>
                  <td className="max-w-xs px-3 py-3 text-xs text-ink-secondary">
                    {m.paytmStrategy}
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
