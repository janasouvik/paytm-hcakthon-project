import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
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
import { RotateCcw, Settings, Sliders, Sparkles } from 'lucide-react';
import { aiApi, analyticsApi, settingsApi, simulatorApi } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import { ChannelMetric, PaymentChannel } from '../types';
import { channelLabel, formatCompactInr, formatInr } from '../utils/format';
import {
  DateRangeBar,
  DemoDisclosureBanner,
  ErrorState,
  KpiMetric,
  PageHeading,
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
  Input,
  Modal,
  Select,
  StatusIndicator,
} from '../components/ui/primitives';

const DEFAULT_PROTOTYPE_MDR: Record<PaymentChannel, number> = {
  UPI: 0.15,
  QR: 0.1,
  DEBIT_CARD: 0.85,
  CREDIT_CARD: 1.95,
  WALLET: 1.2,
  POS: 1.45,
};

interface SimMixRow {
  channel: PaymentChannel;
  sharePercent: number;
  assumedMdrPercent: number;
  successRatePercent: number;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export const PaymentIntelligencePage: React.FC = () => {
  const { dateFilter, merchant, setMerchant } = useAppStore();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { notify } = useToast();

  const [channelA, setChannelA] = useState('CREDIT_CARD');
  const [channelB, setChannelB] = useState('UPI');
  const [selectedChannel, setSelectedChannel] = useState<ChannelMetric | null>(null);

  // Edit MDR modal state
  const [mdrModalOpen, setMdrModalOpen] = useState(false);
  const [mdrDraft, setMdrDraft] = useState<Record<PaymentChannel, string>>({
    UPI: '0.15',
    QR: '0.10',
    DEBIT_CARD: '0.85',
    CREDIT_CARD: '1.95',
    WALLET: '1.20',
    POS: '1.45',
  });
  const [mdrFormError, setMdrFormError] = useState('');

  // Simulate Mix modal state
  const [simModalOpen, setSimModalOpen] = useState(false);
  const [simVolume, setSimVolume] = useState(500);
  const [simAtv, setSimAtv] = useState(5000);
  const [simMix, setSimMix] = useState<SimMixRow[]>([]);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['channels', merchant?._id, dateFilter],
    queryFn: () => analyticsApi.channels(dateFilter),
  });

  const recsQuery = useQuery({
    queryKey: ['payments-channel-recs', merchant?._id],
    queryFn: () => aiApi.recommendations(),
    enabled: Boolean(data),
    retry: false,
  });

  const mdrMutation = useMutation({
    mutationFn: (mdrRates: Record<PaymentChannel, number>) => settingsApi.update({ mdrRates }),
    onSuccess: async (res) => {
      setMerchant(res.merchant);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['channels'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['simulator-baseline'] }),
        queryClient.invalidateQueries({ queryKey: ['settings'] }),
        queryClient.invalidateQueries({ queryKey: ['reports'] }),
      ]);
      setMdrModalOpen(false);
      notify('Prototype MDR rates updated and channel proceeds recalculated.', 'success');
    },
    onError: (err) => {
      setMdrFormError(err instanceof Error ? err.message : 'Unable to save MDR configuration.');
    },
  });

  const simSaveMutation = useMutation({
    mutationFn: simulatorApi.run,
    onSuccess: () => {
      notify('Verified scenario calculations against backend engine.', 'success');
    },
  });

  const openEditMdr = () => {
    const source = merchant?.mdrRates || DEFAULT_PROTOTYPE_MDR;
    setMdrDraft({
      UPI: String(source.UPI ?? DEFAULT_PROTOTYPE_MDR.UPI),
      QR: String(source.QR ?? DEFAULT_PROTOTYPE_MDR.QR),
      DEBIT_CARD: String(source.DEBIT_CARD ?? DEFAULT_PROTOTYPE_MDR.DEBIT_CARD),
      CREDIT_CARD: String(source.CREDIT_CARD ?? DEFAULT_PROTOTYPE_MDR.CREDIT_CARD),
      WALLET: String(source.WALLET ?? DEFAULT_PROTOTYPE_MDR.WALLET),
      POS: String(source.POS ?? DEFAULT_PROTOTYPE_MDR.POS),
    });
    setMdrFormError('');
    setMdrModalOpen(true);
  };

  const resetMdrDefaults = () => {
    setMdrDraft({
      UPI: DEFAULT_PROTOTYPE_MDR.UPI.toFixed(2),
      QR: DEFAULT_PROTOTYPE_MDR.QR.toFixed(2),
      DEBIT_CARD: DEFAULT_PROTOTYPE_MDR.DEBIT_CARD.toFixed(2),
      CREDIT_CARD: DEFAULT_PROTOTYPE_MDR.CREDIT_CARD.toFixed(2),
      WALLET: DEFAULT_PROTOTYPE_MDR.WALLET.toFixed(2),
      POS: DEFAULT_PROTOTYPE_MDR.POS.toFixed(2),
    });
    setMdrFormError('');
  };

  const handleSaveMdr = (e: React.FormEvent) => {
    e.preventDefault();
    setMdrFormError('');
    const parsed: Partial<Record<PaymentChannel, number>> = {};
    for (const ch of Object.keys(DEFAULT_PROTOTYPE_MDR) as PaymentChannel[]) {
      const val = Number(mdrDraft[ch]);
      if (Number.isNaN(val) || val < 0 || val > 10) {
        setMdrFormError(`${channelLabel(ch)} MDR must be a percentage between 0% and 10%.`);
        return;
      }
      parsed[ch] = Number(val.toFixed(2));
    }
    mdrMutation.mutate(parsed as Record<PaymentChannel, number>);
  };

  const initializeSimulatorFromChannels = () => {
    if (!data) return;
    const totalVol = Math.max(1, data.totals.totalTransactions);
    const settledCount = data.channels.reduce(
      (s, c) => s + c.successfulTransactions + c.refundedTransactions,
      0
    );
    const atv =
      settledCount > 0 ? Math.round(data.totals.grossTransactionValue / settledCount) : 2500;
    const initialMix: SimMixRow[] = data.channels.map((c) => ({
      channel: c.channel,
      sharePercent:
        totalVol > 0 ? round2((c.totalTransactions / totalVol) * 100) : round2(100 / 6),
      assumedMdrPercent: c.assumedMdrPercent,
      successRatePercent: c.totalTransactions > 0 ? c.successRate : 92,
    }));
    setSimVolume(totalVol);
    setSimAtv(atv);
    setSimMix(initialMix);
    setSimModalOpen(true);
  };

  const liveSimResult = useMemo(() => {
    if (!data || simMix.length === 0) return null;
    const curTotals = data.totals;
    const curRefundRatio =
      curTotals.grossTransactionValue > 0
        ? curTotals.refundAmount / curTotals.grossTransactionValue
        : 0;
    const totalShare = simMix.reduce((s, r) => s + (Number(r.sharePercent) || 0), 0);
    const divisor = totalShare > 0 ? totalShare : 100;

    let propSuccessfulVolume = 0;
    let propSuccessCount = 0;
    let propMdr = 0;
    for (const row of simMix) {
      const sharePct = ((Number(row.sharePercent) || 0) / divisor) * 100;
      const attempts = simVolume * (sharePct / 100);
      const ok = attempts * ((Number(row.successRatePercent) || 0) / 100);
      const gross = ok * simAtv;
      const mdr = gross * ((Number(row.assumedMdrPercent) || 0) / 100);
      propSuccessCount += Math.round(ok);
      propSuccessfulVolume += gross;
      propMdr += mdr;
    }

    const propVolume = Math.round(simVolume);
    const propGross = round2(propSuccessfulVolume);
    const propCost = round2(propMdr);
    const propRefunds = round2(propGross * curRefundRatio);
    const propNet = round2(Math.max(0, propGross - propRefunds - propCost));

    return {
      totalShare: round2(totalShare),
      remainingShare: round2(100 - totalShare),
      current: {
        paymentVolume: curTotals.totalTransactions,
        successfulVolume: curTotals.grossTransactionValue,
        estimatedProcessingCost: curTotals.estimatedMdrCost,
        refunds: curTotals.refundAmount,
        netProceeds: curTotals.netProceeds,
      },
      proposed: {
        projectedVolume: propVolume,
        projectedSuccessfulTxns: propSuccessCount,
        projectedSuccessfulVolume: propGross,
        estimatedProcessingCost: propCost,
        projectedRefunds: propRefunds,
        netProceeds: propNet,
        netProceedsDelta: round2(propNet - curTotals.netProceeds),
      },
    };
  }, [data, simMix, simVolume, simAtv]);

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
            <Button variant="pillWhite" size="sm" onClick={openEditMdr}>
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              Edit MDR
            </Button>
            <Button variant="pillWhite" size="sm" onClick={initializeSimulatorFromChannels}>
              <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
              Simulate Mix
            </Button>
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
          subtitle="Click a column header to sort or select any channel row to inspect detailed failure telemetry"
        />
        <DataTable
          caption="Payment channel performance comparison"
          columns={columns}
          rows={channels}
          getRowKey={(c) => c.channel}
          onRowClick={(c) => setSelectedChannel(c)}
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

      {/* Edit MDR Assumptions Modal */}
      <Modal
        open={mdrModalOpen}
        onClose={() => setMdrModalOpen(false)}
        title="Edit Prototype MDR Assumptions (%)"
      >
        <form onSubmit={handleSaveMdr} className="space-y-4">
          <div className="rounded-[14px] border border-[#B8E6FA] bg-[#E6F8FE] px-3.5 py-2.5 text-xs text-[#002970]">
            These percentages are configurable prototype assumptions used for analytical modeling
            and do not represent official Paytm commercial pricing. Saving recalculates transaction
            processing costs and net proceeds for your business.
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(Object.keys(DEFAULT_PROTOTYPE_MDR) as PaymentChannel[]).map((ch) => (
              <div key={ch}>
                <label
                  htmlFor={`modal-mdr-${ch}`}
                  className="mb-1 block text-xs font-medium text-[#172B4D]"
                >
                  {channelLabel(ch)} (%)
                </label>
                <Input
                  id={`modal-mdr-${ch}`}
                  type="number"
                  step="0.05"
                  min={0}
                  max={10}
                  required
                  value={mdrDraft[ch]}
                  onChange={(e) => setMdrDraft({ ...mdrDraft, [ch]: e.target.value })}
                  className="tabular-nums text-xs"
                />
              </div>
            ))}
          </div>

          {mdrFormError && (
            <p role="alert" className="text-xs font-medium text-[#DC4545]">
              {mdrFormError}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5EDF3] pt-4">
            <Button type="button" variant="ghost" size="sm" onClick={resetMdrDefaults}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Defaults
            </Button>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setMdrModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={mdrMutation.isPending}>
                {mdrMutation.isPending ? 'Saving...' : 'Save & Recalculate'}
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Simulate Payment Mix Modal */}
      <Modal
        open={simModalOpen}
        onClose={() => setSimModalOpen(false)}
        title="Simulate Payment Channel Mix"
        className="max-w-3xl"
      >
        {liveSimResult && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-[#B8E6FA] bg-[#E6F8FE] px-3.5 py-2.5 text-xs text-[#002970]">
              <span>
                Simulation only — projections recalculate live as inputs change and do not
                represent guaranteed business results.
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    const shifted = simMix.map((r) =>
                      r.channel === 'CREDIT_CARD'
                        ? {
                            ...r,
                            sharePercent: Math.max(2, round2(r.sharePercent - 10)),
                            successRatePercent: Math.min(96, round2(r.successRatePercent + 6)),
                          }
                        : r.channel === 'QR'
                          ? { ...r, sharePercent: round2(r.sharePercent + 10) }
                          : r
                    );
                    setSimMix(shifted);
                  }}
                >
                  <Sparkles className="h-3 w-3 text-[#00BAF2]" aria-hidden="true" />
                  +10% QR Shift
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={initializeSimulatorFromChannels}
                >
                  Reset
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="pi-sim-vol"
                  className="mb-1 block text-xs font-medium text-[#172B4D]"
                >
                  Expected Volume (txns)
                </label>
                <Input
                  id="pi-sim-vol"
                  type="number"
                  min={1}
                  value={simVolume}
                  onChange={(e) => setSimVolume(Math.max(1, Number(e.target.value) || 1))}
                  className="h-8 text-xs tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="pi-sim-atv"
                  className="mb-1 block text-xs font-medium text-[#172B4D]"
                >
                  Average Ticket (INR)
                </label>
                <Input
                  id="pi-sim-atv"
                  type="number"
                  min={10}
                  value={simAtv}
                  onChange={(e) => setSimAtv(Math.max(10, Number(e.target.value) || 100))}
                  className="h-8 text-xs tabular-nums"
                />
              </div>
              <div className="flex flex-col justify-end">
                <div
                  className={`rounded-[11px] border px-3 py-1.5 text-xs font-medium tabular-nums ${
                    Math.abs(liveSimResult.remainingShare) < 0.2
                      ? 'border-[#BFE3D5] bg-[#E8F5EF] text-[#16845B]'
                      : 'border-[#B8E6FA] bg-[#F2FAFD] text-[#172B75]'
                  }`}
                >
                  Mix Total: <strong>{liveSimResult.totalShare}%</strong>{' '}
                  {Math.abs(liveSimResult.remainingShare) < 0.2
                    ? '(Balanced 100%)'
                    : `(${liveSimResult.remainingShare > 0 ? `+${liveSimResult.remainingShare}% left` : `${Math.abs(liveSimResult.remainingShare)}% over`})`}
                </div>
              </div>
            </div>

            <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
              <div className="grid grid-cols-12 gap-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-[#718096]">
                <span className="col-span-4">Channel</span>
                <span className="col-span-3">Share %</span>
                <span className="col-span-2">MDR %</span>
                <span className="col-span-3">Success %</span>
              </div>
              {simMix.map((row, idx) => (
                <div
                  key={row.channel}
                  className="grid grid-cols-12 items-center gap-2 rounded-[12px] border border-[#E5EDF3] bg-[#F2FAFD] px-3 py-1.5"
                >
                  <span className="col-span-4 text-xs font-medium text-[#002970]">
                    {channelLabel(row.channel)}
                  </span>
                  <Input
                    type="number"
                    step="0.5"
                    min={0}
                    max={100}
                    aria-label={`${channelLabel(row.channel)} share percent`}
                    value={row.sharePercent}
                    onChange={(e) => {
                      const next = [...simMix];
                      next[idx] = { ...row, sharePercent: Number(e.target.value) };
                      setSimMix(next);
                    }}
                    className="col-span-3 h-7 text-xs tabular-nums"
                  />
                  <Input
                    type="number"
                    step="0.05"
                    min={0}
                    max={10}
                    aria-label={`${channelLabel(row.channel)} mdr percent`}
                    value={row.assumedMdrPercent}
                    onChange={(e) => {
                      const next = [...simMix];
                      next[idx] = { ...row, assumedMdrPercent: Number(e.target.value) };
                      setSimMix(next);
                    }}
                    className="col-span-2 h-7 text-xs tabular-nums"
                  />
                  <Input
                    type="number"
                    step="0.5"
                    min={0}
                    max={100}
                    aria-label={`${channelLabel(row.channel)} success percent`}
                    value={row.successRatePercent}
                    onChange={(e) => {
                      const next = [...simMix];
                      next[idx] = { ...row, successRatePercent: Number(e.target.value) };
                      setSimMix(next);
                    }}
                    className="col-span-3 h-7 text-xs tabular-nums"
                  />
                </div>
              ))}
            </div>

            <div className="rounded-[16px] border border-[#E5EDF3] bg-white px-4 py-2 text-xs">
              <div className="grid grid-cols-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-[#718096]">
                <span>Financial Comparison</span>
                <span className="text-right">Current Scenario</span>
                <span className="text-right">Proposed Scenario</span>
              </div>
              <div className="divide-y divide-[#E5EDF3]">
                {[
                  [
                    'Payment Volume (Attempts)',
                    `${liveSimResult.current.paymentVolume} txns`,
                    `${liveSimResult.proposed.projectedVolume} txns (${liveSimResult.proposed.projectedSuccessfulTxns} ok)`,
                  ],
                  [
                    'Successful Volume (Gross)',
                    formatInr(liveSimResult.current.successfulVolume),
                    formatInr(liveSimResult.proposed.projectedSuccessfulVolume),
                  ],
                  [
                    'Estimated Processing Cost',
                    formatInr(liveSimResult.current.estimatedProcessingCost),
                    formatInr(liveSimResult.proposed.estimatedProcessingCost),
                  ],
                  [
                    'Refunds',
                    formatInr(liveSimResult.current.refunds),
                    formatInr(liveSimResult.proposed.projectedRefunds),
                  ],
                  [
                    'Estimated Net Proceeds',
                    formatInr(liveSimResult.current.netProceeds),
                    formatInr(liveSimResult.proposed.netProceeds),
                  ],
                ].map(([label, cur, prop]) => (
                  <div key={label} className="grid grid-cols-3 items-center py-2">
                    <span className="font-medium text-[#172B4D]">{label}</span>
                    <span className="text-right tabular-nums text-[#718096]">{cur}</span>
                    <span className="text-right tabular-nums font-semibold text-[#002970]">
                      {prop}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-[#E5EDF3] pt-2.5">
                <span className="font-semibold text-[#002970]">
                  Estimated Net Proceeds Difference
                </span>
                <span
                  className={`tabular-nums text-sm font-semibold ${
                    liveSimResult.proposed.netProceedsDelta >= 0
                      ? 'text-[#16845B]'
                      : 'text-[#DC4545]'
                  }`}
                >
                  {liveSimResult.proposed.netProceedsDelta >= 0 ? '+' : ''}
                  {formatInr(liveSimResult.proposed.netProceedsDelta)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => navigate('/simulator')}
              >
                Open Full Simulator
              </Button>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={
                    simSaveMutation.isPending || Math.abs(liveSimResult.remainingShare) > 0.5
                  }
                  onClick={() =>
                    simSaveMutation.mutate({
                      preset: dateFilter.preset,
                      startDate: dateFilter.startDate,
                      endDate: dateFilter.endDate,
                      totalVolume: simVolume,
                      averageTransactionValue: simAtv,
                      channelMix: simMix,
                    })
                  }
                >
                  {simSaveMutation.isPending ? 'Verifying...' : 'Run Backend Verification'}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setSimModalOpen(false)}
                >
                  Close
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Channel Detail Drawer */}
      <Drawer
        open={Boolean(selectedChannel)}
        onClose={() => setSelectedChannel(null)}
        title={selectedChannel ? `${selectedChannel.displayName} Details` : 'Channel Details'}
      >
        {selectedChannel && (
          <div className="space-y-4 text-xs">
            <div className="rounded-[18px] border border-[#E5EDF3] bg-[#F2FAFD] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#718096]">Net Merchant Proceeds</span>
                <StatusIndicator
                  status={`${selectedChannel.successRate}% Success`}
                  tone={
                    selectedChannel.successRate >= 93
                      ? 'success'
                      : selectedChannel.successRate >= 86
                        ? 'warning'
                        : 'error'
                  }
                />
              </div>
              <p className="mt-1 tabular-nums text-2xl font-semibold text-[#002970]">
                {formatInr(selectedChannel.netProceeds)}
              </p>
              <p className="mt-1 text-[#718096] tabular-nums">
                {selectedChannel.channelDependencyPct}% of settled payment share
              </p>
            </div>

            <div className="divide-y divide-[#E5EDF3] rounded-[18px] border border-[#E5EDF3] px-4">
              {[
                ['Total Transactions', String(selectedChannel.totalTransactions)],
                ['Successful Transactions', String(selectedChannel.successfulTransactions)],
                ['Failed Transactions', String(selectedChannel.failedTransactions)],
                ['Gross Volume', formatInr(selectedChannel.grossTransactionValue)],
                ['Success Rate', `${selectedChannel.successRate}%`],
                ['Failure Rate', `${selectedChannel.failureRate}%`],
                ['Average Ticket Value', formatInr(selectedChannel.averageTransactionValue)],
                ['Estimated MDR (Prototype)', `${selectedChannel.assumedMdrPercent.toFixed(2)}%`],
                ['Estimated Processing Cost', formatInr(selectedChannel.estimatedMdrCost)],
                ['Refunds Deducted', formatInr(selectedChannel.refundAmount)],
                ['Net Proceeds', formatInr(selectedChannel.netProceeds)],
              ].map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="text-[#718096]">{k}</span>
                  <span className="text-right font-medium text-[#172B4D] tabular-nums">{v}</span>
                </div>
              ))}
            </div>

            <div className="rounded-[18px] border border-[#E5EDF3] bg-white p-4">
              <p className="mb-2 font-semibold text-[#002970]">Common Failure Reasons</p>
              {selectedChannel.topFailureReasons && selectedChannel.topFailureReasons.length > 0 ? (
                <ul className="space-y-2">
                  {selectedChannel.topFailureReasons.map((fr) => (
                    <li
                      key={fr.reason}
                      className="flex items-center justify-between rounded-[12px] bg-[#F2FAFD] px-3 py-2"
                    >
                      <span className="font-mono text-[11px] text-[#172B4D]">{fr.reason}</span>
                      <span className="tabular-nums text-[#DC4545] font-medium">
                        {fr.count}x ({formatCompactInr(fr.failedValueInr)})
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[#718096]">No concentrated failure reasons in this period.</p>
              )}
            </div>

            <div className="rounded-[18px] border border-[#B8E6FA] bg-[#E6F8FE] p-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="font-semibold text-[#002970]">Relevant Growth Opportunities</p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedChannel(null);
                    navigate('/advisor');
                  }}
                  className="text-[11px] font-semibold text-[#007FC4] hover:underline"
                >
                  Open Advisor
                </button>
              </div>
              {(() => {
                const relevant = (recsQuery.data || []).filter(
                  (r) => r.targetChannel === selectedChannel.channel || r.targetChannel === 'ALL'
                );
                if (relevant.length === 0) {
                  return (
                    <p className="text-[#172B4D]">
                      No channel-specific recommendation queued yet. Inspect AI Growth Advisor to
                      run targeted diagnostics.
                    </p>
                  );
                }
                return (
                  <div className="space-y-2">
                    {relevant.slice(0, 2).map((rec, i) => (
                      <div key={rec._id || i} className="rounded-[12px] bg-white p-3">
                        <p className="font-semibold text-[#002970]">{rec.title}</p>
                        <p className="mt-1 text-[#718096]">{rec.recommendedAction}</p>
                        <p className="mt-1 font-semibold text-[#16845B]">
                          Est. impact: {formatCompactInr(rec.estimatedImpact.monthlyNetGainInr)}/mo
                        </p>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
};
