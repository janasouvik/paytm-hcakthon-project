import React, { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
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
import { RotateCcw, Sparkles } from 'lucide-react';
import { simulatorApi } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import { channelLabel, formatCompactInr, formatInr } from '../utils/format';
import {
  DemoDisclosureBanner,
  ErrorState,
  PageSkeleton,
} from '../components/shared/StateFeedback';
import { Badge, Button, Card, CardHeader, Input } from '../components/ui/primitives';

interface MixRow {
  channel: string;
  sharePercent: number;
  assumedMdrPercent: number;
  successRatePercent: number;
}

export const SimulatorPage: React.FC = () => {
  const { dateFilter, merchant } = useAppStore();
  const [mix, setMix] = useState<MixRow[]>([]);
  const [totalVolume, setTotalVolume] = useState(500);
  const [atv, setAtv] = useState(5000);

  const baselineQuery = useQuery({
    queryKey: ['simulator-baseline', merchant?._id, dateFilter],
    queryFn: () => simulatorApi.baseline(dateFilter),
  });

  const simMutation = useMutation({
    mutationFn: simulatorApi.run,
  });

  useEffect(() => {
    if (baselineQuery.data) {
      setMix(baselineQuery.data.initialMix);
      setTotalVolume(baselineQuery.data.currentScenario.totalAttemptedVolume);
      setAtv(Math.round(baselineQuery.data.currentScenario.averageTransactionValue));
      simMutation.mutate({
        preset: dateFilter.preset,
        startDate: dateFilter.startDate,
        endDate: dateFilter.endDate,
        totalVolume: baselineQuery.data.currentScenario.totalAttemptedVolume,
        averageTransactionValue: baselineQuery.data.currentScenario.averageTransactionValue,
        channelMix: baselineQuery.data.initialMix,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baselineQuery.data]);

  if (baselineQuery.isLoading) return <PageSkeleton />;
  if (baselineQuery.isError) {
    return (
      <ErrorState
        message={
          baselineQuery.error instanceof Error
            ? baselineQuery.error.message
            : 'Unable to load simulator baseline'
        }
        onRetry={() => baselineQuery.refetch()}
      />
    );
  }

  const runNow = (nextMix: MixRow[], nextVol = totalVolume, nextAtv = atv) => {
    simMutation.mutate({
      preset: dateFilter.preset,
      startDate: dateFilter.startDate,
      endDate: dateFilter.endDate,
      totalVolume: nextVol,
      averageTransactionValue: nextAtv,
      channelMix: nextMix,
    });
  };

  const applyPresetMixShift = () => {
    const updated = mix.map((row) => {
      if (row.channel === 'CREDIT_CARD') {
        return {
          ...row,
          sharePercent: Math.max(2, Number((row.sharePercent - 10).toFixed(1))),
          successRatePercent: Math.min(96, Number((row.successRatePercent + 8).toFixed(1))),
        };
      }
      if (row.channel === 'QR') {
        return { ...row, sharePercent: Number((row.sharePercent + 10).toFixed(1)) };
      }
      if (row.channel === 'POS') {
        return {
          ...row,
          successRatePercent: Math.min(96, Number((row.successRatePercent + 5).toFixed(1))),
        };
      }
      return row;
    });
    setMix(updated);
    runNow(updated);
  };

  const resetToBaseline = () => {
    if (!baselineQuery.data) return;
    setMix(baselineQuery.data.initialMix);
    setTotalVolume(baselineQuery.data.currentScenario.totalAttemptedVolume);
    setAtv(Math.round(baselineQuery.data.currentScenario.averageTransactionValue));
    runNow(
      baselineQuery.data.initialMix,
      baselineQuery.data.currentScenario.totalAttemptedVolume,
      baselineQuery.data.currentScenario.averageTransactionValue
    );
  };

  const totalShare = mix.reduce((s, m) => s + Number(m.sharePercent || 0), 0);
  const sim = simMutation.data;

  const chartData = sim
    ? [
        {
          metric: 'Gross GTV',
          Current: sim.currentScenario.grossTransactionValue,
          Proposed: sim.proposedScenario.grossTransactionValue,
        },
        {
          metric: 'Net Proceeds',
          Current: sim.currentScenario.potentialNetProceeds,
          Proposed: sim.proposedScenario.potentialNetProceeds,
        },
        {
          metric: 'MDR Cost',
          Current: sim.currentScenario.estimatedProcessingCosts,
          Proposed: sim.proposedScenario.estimatedProcessingCosts,
        },
      ]
    : [];

  return (
    <div className="space-y-5">
      <DemoDisclosureBanner
        text="Simulation Engine: Outputs below are deterministic mathematical projections based on your sliders and configurable MDR assumptions, not guaranteed earnings."
        tone="warning"
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Controls Panel */}
        <Card className="lg:col-span-6">
          <CardHeader
            title="Configure Proposed Payment Mix"
            subtitle="Adjust channel mix %, assumed MDR %, acceptance %, volume, and ticket size"
            action={
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={applyPresetMixShift}>
                  <Sparkles className="h-3.5 w-3.5" />
                  Shift 10% Card → QR
                </Button>
                <Button variant="ghost" size="sm" onClick={resetToBaseline}>
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </Button>
              </div>
            }
          />

          <div className="mb-4 grid grid-cols-2 gap-3 rounded-lg border border-surface-border bg-surface-subtle p-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-secondary">
                Attempted Volume
              </label>
              <Input
                type="number"
                min={10}
                value={totalVolume}
                onChange={(e) => setTotalVolume(Number(e.target.value) || 1)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-secondary">
                Avg Transaction Value (INR)
              </label>
              <Input
                type="number"
                min={50}
                value={atv}
                onChange={(e) => setAtv(Number(e.target.value) || 100)}
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-12 gap-2 text-[11px] font-semibold uppercase text-ink-secondary">
              <span className="col-span-4">Channel</span>
              <span className="col-span-3">Mix %</span>
              <span className="col-span-2">MDR %</span>
              <span className="col-span-3">Success %</span>
            </div>

            {mix.map((row, idx) => (
              <div
                key={row.channel}
                className="grid grid-cols-12 items-center gap-2 rounded-lg border border-surface-border px-2.5 py-2"
              >
                <span className="col-span-4 text-xs font-medium text-ink-primary">
                  {channelLabel(row.channel)}
                </span>
                <div className="col-span-3">
                  <Input
                    type="number"
                    step="0.5"
                    min={0}
                    max={100}
                    value={row.sharePercent}
                    onChange={(e) => {
                      const next = [...mix];
                      next[idx] = { ...row, sharePercent: Number(e.target.value) };
                      setMix(next);
                    }}
                    className="h-8 text-xs tabular-nums"
                  />
                </div>
                <div className="col-span-2">
                  <Input
                    type="number"
                    step="0.05"
                    min={0}
                    max={10}
                    value={row.assumedMdrPercent}
                    onChange={(e) => {
                      const next = [...mix];
                      next[idx] = { ...row, assumedMdrPercent: Number(e.target.value) };
                      setMix(next);
                    }}
                    className="h-8 text-xs tabular-nums"
                  />
                </div>
                <div className="col-span-3">
                  <Input
                    type="number"
                    step="0.5"
                    min={0}
                    max={100}
                    value={row.successRatePercent}
                    onChange={(e) => {
                      const next = [...mix];
                      next[idx] = { ...row, successRatePercent: Number(e.target.value) };
                      setMix(next);
                    }}
                    className="h-8 text-xs tabular-nums"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-surface-border pt-3">
            <span className="text-xs text-ink-secondary">
              Mix Sum:{' '}
              <strong className="tabular-nums text-ink-primary">{totalShare.toFixed(1)}%</strong>{' '}
              (auto-normalized to 100% by engine)
            </span>
            <Button onClick={() => runNow(mix)} disabled={simMutation.isPending}>
              {simMutation.isPending ? 'Calculating...' : 'Run Simulation'}
            </Button>
          </div>
        </Card>

        {/* Results Panel */}
        <div className="space-y-4 lg:col-span-6">
          {sim && (
            <>
              <Card>
                <CardHeader
                  title="Current vs Proposed Scenario"
                  subtitle="Side-by-side deterministic outcome"
                  action={<Badge variant="warning">Simulation Output</Badge>}
                />
                <div className="divide-y divide-surface-border text-xs sm:text-sm">
                  <div className="grid grid-cols-4 py-2 text-[11px] font-semibold uppercase text-ink-secondary">
                    <span>Metric</span>
                    <span className="text-right">Current</span>
                    <span className="text-right">Proposed</span>
                    <span className="text-right">Delta</span>
                  </div>
                  {[
                    [
                      'Successful Txns',
                      String(sim.currentScenario.projectedSuccessfulTransactions),
                      String(sim.proposedScenario.projectedSuccessfulTransactions),
                      `${sim.delta.successfulTransactionsDelta >= 0 ? '+' : ''}${sim.delta.successfulTransactionsDelta}`,
                      sim.delta.successfulTransactionsDelta >= 0,
                    ],
                    [
                      'Overall Success Rate',
                      `${sim.currentScenario.overallSuccessRate}%`,
                      `${sim.proposedScenario.overallSuccessRate}%`,
                      `${sim.delta.successRateDeltaPct >= 0 ? '+' : ''}${sim.delta.successRateDeltaPct}%`,
                      sim.delta.successRateDeltaPct >= 0,
                    ],
                    [
                      'Est. Processing Cost (MDR)',
                      formatInr(sim.currentScenario.estimatedProcessingCosts),
                      formatInr(sim.proposedScenario.estimatedProcessingCosts),
                      `${sim.delta.processingCostsDeltaInr > 0 ? '+' : ''}${formatInr(sim.delta.processingCostsDeltaInr)}`,
                      sim.delta.processingCostsDeltaInr <= 0,
                    ],
                    [
                      'Potential Net Proceeds',
                      formatInr(sim.currentScenario.potentialNetProceeds),
                      formatInr(sim.proposedScenario.potentialNetProceeds),
                      `${sim.delta.netProceedsDeltaInr >= 0 ? '+' : ''}${formatInr(sim.delta.netProceedsDeltaInr)}`,
                      sim.delta.netProceedsDeltaInr >= 0,
                    ],
                  ].map(([label, cur, prop, delta, good]) => (
                    <div key={String(label)} className="grid grid-cols-4 items-center py-2.5">
                      <span className="font-medium text-ink-primary">{label}</span>
                      <span className="text-right tabular-nums text-ink-secondary">{cur}</span>
                      <span className="text-right tabular-nums font-semibold text-ink-primary">
                        {prop}
                      </span>
                      <span
                        className={`text-right tabular-nums font-semibold ${
                          good ? 'text-status-success' : 'text-status-error'
                        }`}
                      >
                        {delta}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>

              <Card>
                <CardHeader title="Scenario Financial Comparison (INR)" />
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF0" vertical={false} />
                      <XAxis dataKey="metric" tick={{ fontSize: 11, fill: '#62748A' }} />
                      <YAxis
                        tickFormatter={(v) => formatCompactInr(v)}
                        tick={{ fontSize: 11, fill: '#62748A' }}
                        width={68}
                      />
                      <Tooltip formatter={(v: number) => formatInr(v)} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="Current" fill="#62748A" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Proposed" fill="#00BAF2" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
