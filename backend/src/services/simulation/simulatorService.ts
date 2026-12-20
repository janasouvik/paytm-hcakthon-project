import { PaymentChannel, PAYMENT_CHANNELS } from '../../config/constants';
import { getChannelAnalytics } from '../analytics/analyticsService';

export interface ChannelMixInput {
  channel: PaymentChannel;
  sharePercent: number;
  assumedMdrPercent: number;
  successRatePercent: number;
}

export interface ScenarioResult {
  totalAttemptedVolume: number;
  averageTransactionValue: number;
  projectedSuccessfulTransactions: number;
  projectedFailedTransactions: number;
  overallSuccessRate: number;
  grossTransactionValue: number;
  estimatedProcessingCosts: number;
  potentialNetProceeds: number;
  effectiveBlendedMdrPct: number;
  channelBreakdown: Array<{
    channel: PaymentChannel;
    sharePercent: number;
    attemptedCount: number;
    successfulCount: number;
    grossValue: number;
    mdrCost: number;
    netProceeds: number;
    assumedMdrPercent: number;
    successRatePercent: number;
  }>;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function computeScenario(
  totalVolume: number,
  atv: number,
  mix: ChannelMixInput[]
): ScenarioResult {
  const sumShare = mix.reduce((s, m) => s + m.sharePercent, 0) || 100;

  const breakdown = mix.map((m) => {
    const normalizedShare = (m.sharePercent / sumShare) * 100;
    const attemptedCount = totalVolume * (normalizedShare / 100);
    const successfulCount = attemptedCount * (m.successRatePercent / 100);
    const grossValue = successfulCount * atv;
    const mdrCost = grossValue * (m.assumedMdrPercent / 100);
    const netProceeds = grossValue - mdrCost;

    return {
      channel: m.channel,
      sharePercent: round2(normalizedShare),
      attemptedCount: Math.round(attemptedCount),
      successfulCount: Math.round(successfulCount),
      grossValue: round2(grossValue),
      mdrCost: round2(mdrCost),
      netProceeds: round2(netProceeds),
      assumedMdrPercent: m.assumedMdrPercent,
      successRatePercent: m.successRatePercent,
    };
  });

  const projectedSuccessfulTransactions = breakdown.reduce((s, b) => s + b.successfulCount, 0);
  const grossTransactionValue = round2(breakdown.reduce((s, b) => s + b.grossValue, 0));
  const estimatedProcessingCosts = round2(breakdown.reduce((s, b) => s + b.mdrCost, 0));
  const potentialNetProceeds = round2(breakdown.reduce((s, b) => s + b.netProceeds, 0));
  const overallSuccessRate =
    totalVolume > 0 ? round2((projectedSuccessfulTransactions / totalVolume) * 100) : 0;
  const effectiveBlendedMdrPct =
    grossTransactionValue > 0
      ? round2((estimatedProcessingCosts / grossTransactionValue) * 100)
      : 0;

  return {
    totalAttemptedVolume: Math.round(totalVolume),
    averageTransactionValue: round2(atv),
    projectedSuccessfulTransactions,
    projectedFailedTransactions: Math.max(0, Math.round(totalVolume) - projectedSuccessfulTransactions),
    overallSuccessRate,
    grossTransactionValue,
    estimatedProcessingCosts,
    potentialNetProceeds,
    effectiveBlendedMdrPct,
    channelBreakdown: breakdown,
  };
}

export async function getSimulatorBaseline(
  merchantId: string,
  preset?: string,
  startDate?: string,
  endDate?: string
) {
  const analytics = await getChannelAnalytics(merchantId, preset || '30d', startDate, endDate);
  const totalVol = Math.max(1, analytics.totals.totalTransactions);
  const settledCount =
    analytics.totals.successfulTransactions +
    analytics.channels.reduce((s, c) => s + c.refundedTransactions, 0);
  const atv =
    settledCount > 0
      ? analytics.totals.grossTransactionValue / settledCount
      : 2500;

  const mix: ChannelMixInput[] = PAYMENT_CHANNELS.map((ch) => {
    const c = analytics.channels.find((item) => item.channel === ch)!;
    const volShare = totalVol > 0 ? round2((c.totalTransactions / totalVol) * 100) : 16.67;
    return {
      channel: ch,
      sharePercent: volShare,
      assumedMdrPercent: c.assumedMdrPercent,
      successRatePercent: c.totalTransactions > 0 ? c.successRate : 92,
    };
  });

  const currentScenario = computeScenario(totalVol, atv, mix);
  return {
    period: analytics.period,
    currentScenario,
    initialMix: mix,
  };
}

export async function runWhatIfSimulation(
  merchantId: string,
  input: {
    preset?: string;
    startDate?: string;
    endDate?: string;
    totalVolume?: number;
    averageTransactionValue?: number;
    channelMix: ChannelMixInput[];
  }
) {
  const baseline = await getSimulatorBaseline(
    merchantId,
    input.preset,
    input.startDate,
    input.endDate
  );

  const proposedVolume = input.totalVolume ?? baseline.currentScenario.totalAttemptedVolume;
  const proposedAtv =
    input.averageTransactionValue ?? baseline.currentScenario.averageTransactionValue;

  const proposedScenario = computeScenario(proposedVolume, proposedAtv, input.channelMix);

  const delta = {
    successfulTransactionsDelta:
      proposedScenario.projectedSuccessfulTransactions -
      baseline.currentScenario.projectedSuccessfulTransactions,
    successRateDeltaPct: round2(
      proposedScenario.overallSuccessRate - baseline.currentScenario.overallSuccessRate
    ),
    grossTransactionValueDeltaInr: round2(
      proposedScenario.grossTransactionValue - baseline.currentScenario.grossTransactionValue
    ),
    processingCostsDeltaInr: round2(
      proposedScenario.estimatedProcessingCosts -
        baseline.currentScenario.estimatedProcessingCosts
    ),
    netProceedsDeltaInr: round2(
      proposedScenario.potentialNetProceeds - baseline.currentScenario.potentialNetProceeds
    ),
  };

  return {
    currentScenario: baseline.currentScenario,
    proposedScenario,
    delta,
    simulationDisclaimer:
      'Simulation only: projected outcomes use deterministic formulas applied to your selected assumptions and are not guaranteed earnings.',
  };
}
