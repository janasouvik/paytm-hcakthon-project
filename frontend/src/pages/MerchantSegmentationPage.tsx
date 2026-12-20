import React, { useMemo, useState } from 'react';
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
  PageHeading,
  PageSkeleton,
} from '../components/shared/StateFeedback';
import { DataTable, DataTableColumn } from '../components/ui/DataTable';
import {
  Badge,
  Card,
  CardHeader,
  ChartContainer,
  Drawer,
  SearchInput,
  Select,
  StatusIndicator,
} from '../components/ui/primitives';

interface MerchantCohortRow {
  merchantId: string;
  isCurrentMerchant: boolean;
  businessName: string;
  category: string;
  city: string;
  totalTransactions: number;
  grossTransactionValue: number;
  averageTransactionValue: number;
  successRate: number;
  estimatedMdrCost: number;
  upiQrSharePct: number;
  preferredChannel: string;
  segment: string;
  growthPotential: string;
  paytmStrategy: string;
}

export const MerchantSegmentationPage: React.FC = () => {
  const { merchant } = useAppStore();
  const [search, setSearch] = useState('');
  const [segmentFilter, setSegmentFilter] = useState('ALL');
  const [selectedMerchant, setSelectedMerchant] = useState<MerchantCohortRow | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['merchant-segments', merchant?._id],
    queryFn: () => merchantsApi.segments(),
  });

  const filteredMerchants = useMemo(() => {
    const list = data?.merchants || [];
    return list.filter((m) => {
      const matchesSeg = segmentFilter === 'ALL' || m.segment === segmentFilter;
      const q = search.trim().toLowerCase();
      const matchesQuery =
        !q ||
        m.businessName.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        m.city.toLowerCase().includes(q);
      return matchesSeg && matchesQuery;
    });
  }, [data?.merchants, segmentFilter, search]);

  const columns: DataTableColumn<MerchantCohortRow>[] = [
    {
      key: 'businessName',
      header: 'Merchant',
      sortValue: (m) => m.businessName,
      render: (m) => (
        <div>
          <div className="flex items-center gap-1.5 font-semibold text-[#002970]">
            <span>{m.businessName}</span>
            {m.isCurrentMerchant && <Badge variant="info">You</Badge>}
          </div>
          <div className="text-[11px] text-[#718096]">
            {m.category} · {m.city}
          </div>
        </div>
      ),
    },
    {
      key: 'segment',
      header: 'Segment',
      sortValue: (m) => m.segment,
      render: (m) => (
        <StatusIndicator
          status={m.segment}
          tone={
            m.segment.includes('Underperforming')
              ? 'error'
              : m.segment.includes('Low-Success')
                ? 'warning'
                : 'info'
          }
        />
      ),
    },
    {
      key: 'totalTransactions',
      header: 'Volume',
      align: 'right',
      sortValue: (m) => m.totalTransactions,
      render: (m) => <span className="tabular-nums text-xs">{m.totalTransactions}</span>,
    },
    {
      key: 'grossTransactionValue',
      header: 'GTV',
      align: 'right',
      sortValue: (m) => m.grossTransactionValue,
      render: (m) => (
        <span className="tabular-nums text-xs font-medium text-[#172B4D]">
          {formatCompactInr(m.grossTransactionValue)}
        </span>
      ),
    },
    {
      key: 'averageTransactionValue',
      header: 'ATV',
      align: 'right',
      sortValue: (m) => m.averageTransactionValue,
      render: (m) => (
        <span className="tabular-nums text-xs text-[#718096]">
          {formatInr(m.averageTransactionValue)}
        </span>
      ),
    },
    {
      key: 'successRate',
      header: 'Success %',
      align: 'right',
      sortValue: (m) => m.successRate,
      render: (m) => (
        <span className="tabular-nums text-xs font-semibold text-[#002970]">{m.successRate}%</span>
      ),
    },
    {
      key: 'upiQrSharePct',
      header: 'Preferred Rail',
      align: 'right',
      sortValue: (m) => m.upiQrSharePct,
      render: (m) => (
        <span className="tabular-nums text-xs text-[#718096]">
          {m.upiQrSharePct}% ({channelLabel(m.preferredChannel)})
        </span>
      ),
    },
    {
      key: 'growthPotential',
      header: 'Growth Potential',
      sortValue: (m) => m.growthPotential,
      render: (m) => <span className="text-xs font-medium text-[#007FC4]">{m.growthPotential}</span>,
    },
  ];

  if (isLoading) return <PageSkeleton />;
  if (isError) {
    return (
      <div className="space-y-5">
        <PageHeading
          title="Merchant Segments"
          subtitle="Benchmark category acceptance, payment preferences, and acquisition focus."
        />
        <ErrorState
          message={
            error instanceof Error ? error.message : 'Unable to load merchant segmentation cohort'
          }
          onRetry={() => refetch()}
        />
      </div>
    );
  }
  if (!data) return null;

  return (
    <div className="space-y-6">
      <PageHeading
        title="Merchant Segments"
        subtitle="Cohort segmentation across synthetic Indian merchant categories and payment profiles."
        breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Merchant Segments' }]}
      />

      <DemoDisclosureBanner text={data.disclaimer} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {data.segments.map((seg) => (
          <Card key={seg.name} className="rounded-[20px] p-5">
            <p className="text-xs font-semibold text-[#002970]">{seg.name}</p>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="tabular-nums text-2xl font-semibold text-[#002970]">
                {seg.merchantCount}
              </span>
              <span className="tabular-nums text-xs text-[#718096]">
                {seg.avgSuccessRate}% avg SR
              </span>
            </div>
            <p className="mt-1 text-xs font-medium text-[#718096]">
              GTV: {formatCompactInr(seg.totalGtv)}
            </p>
            <p className="mt-2 text-[11px] font-medium text-[#007FC4]">{seg.focusPriority}</p>
          </Card>
        ))}
      </div>

      <ChartContainer
        className="rounded-[24px]"
        title="Cohort Gross Transaction Value Comparison"
        subtitle="Settled GTV across synthetic merchant categories"
      >
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.merchants}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5EDF3" vertical={false} />
              <XAxis
                dataKey="businessName"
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
              <Bar dataKey="grossTransactionValue" name="Gross GTV" fill="#00BAF2" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartContainer>

      <Card className="rounded-[24px]">
        <CardHeader
          title="Merchant Priority Matrix"
          subtitle="Click any merchant row to inspect recommended ecosystem strategy"
          action={
            <div className="flex flex-wrap items-center gap-2">
              <SearchInput
                aria-label="Search merchants"
                placeholder="Search merchant, category, city..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-52"
              />
              <Select
                aria-label="Filter by segment"
                value={segmentFilter}
                onChange={(e) => setSegmentFilter(e.target.value)}
                className="text-xs"
              >
                <option value="ALL">All Segments</option>
                {data.segments.map((seg) => (
                  <option key={seg.name} value={seg.name}>
                    {seg.name}
                  </option>
                ))}
              </Select>
            </div>
          }
        />

        <DataTable
          caption="Merchant segmentation priority matrix"
          columns={columns}
          rows={filteredMerchants}
          getRowKey={(m) => m.merchantId}
          onRowClick={(m) => setSelectedMerchant(m)}
          rowClassName={(m) => (m.isCurrentMerchant ? 'bg-[#E6F8FE]/70' : '')}
        />
      </Card>

      <Drawer
        open={Boolean(selectedMerchant)}
        onClose={() => setSelectedMerchant(null)}
        title="Merchant Segment Detail"
      >
        {selectedMerchant && (
          <div className="space-y-4 text-xs">
            <div className="rounded-[18px] border border-[#E5EDF3] bg-[#F2FAFD] p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#002970]">
                  {selectedMerchant.businessName}
                </h2>
                {selectedMerchant.isCurrentMerchant && <Badge variant="info">Current</Badge>}
              </div>
              <p className="mt-1 text-[#718096]">
                {selectedMerchant.category} · {selectedMerchant.city}
              </p>
            </div>

            <div className="divide-y divide-[#E5EDF3] rounded-[18px] border border-[#E5EDF3] px-4">
              {[
                ['Segment', selectedMerchant.segment],
                ['Growth Potential', selectedMerchant.growthPotential],
                ['Total Transactions', String(selectedMerchant.totalTransactions)],
                ['Gross Volume (GTV)', formatInr(selectedMerchant.grossTransactionValue)],
                ['Average Ticket (ATV)', formatInr(selectedMerchant.averageTransactionValue)],
                ['Success Rate', `${selectedMerchant.successRate}%`],
                ['Estimated MDR Cost', formatInr(selectedMerchant.estimatedMdrCost)],
                ['Preferred Rail', channelLabel(selectedMerchant.preferredChannel)],
                ['UPI / QR Share', `${selectedMerchant.upiQrSharePct}%`],
              ].map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="text-[#718096]">{k}</span>
                  <span className="text-right font-medium text-[#172B4D] tabular-nums">{v}</span>
                </div>
              ))}
            </div>

            <div className="rounded-[18px] border border-[#B8E6FA] bg-[#E6F8FE] p-4">
              <p className="font-semibold text-[#002970]">Recommended Growth Playbook</p>
              <p className="mt-1 leading-relaxed text-[#172B4D]">
                {selectedMerchant.paytmStrategy}
              </p>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
};
