import { PaymentChannel, PAYMENT_CHANNELS } from '../../config/constants';
import { getChannelAnalytics } from '../analytics/analyticsService';
import {
  applyPercentInr,
  calcNetProceedsInr,
  roundInr,
  roundPercent,
  sumInr,
} from '../../utils/money';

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
  refundAmount: number;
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
  return roundInr(n);
}

export function computeScenario(
  totalVolume: number,
  atv: number,
  mix: ChannelMixInput[],
  refundRatePct = 0
): ScenarioResult {
  const sumShare = mix.reduce((s, m) => s + m.sharePercent, 0) || 100;

  const breakdown = mix.map((m) => {
    const normalizedShare = (m.sharePercent / sumShare) * 100;
    const attemptedCount = totalVolume * (normalizedShare / 100);
    const successfulCount = attemptedCount * (m.successRatePercent / 100);
    const grossValue = round2(successfulCount * atv);
    const mdrCost = applyPercentInr(grossValue, m.assumedMdrPercent);
    const channelRefund = applyPercentInr(grossValue, refundRatePct);
    const netProceeds = calcNetProceedsInr(grossValue, channelRefund, mdrCost);

    return {
      channel: m.channel,
      sharePercent: round2(normalizedShare),
      attemptedCount: Math.round(attemptedCount),
      successfulCount: Math.round(successfulCount),
      grossValue,
      mdrCost,
      netProceeds,
      assumedMdrPercent: m.assumedMdrPercent,
      successRatePercent: m.successRatePercent,
    };
  });

  const projectedSuccessfulTransactions = breakdown.reduce((s, b) => s + b.successfulCount, 0);
  const grossTransactionValue = sumInr(breakdown.map((b) => b.grossValue));
  const estimatedProcessingCosts = sumInr(breakdown.map((b) => b.mdrCost));
  const refundAmount = applyPercentInr(grossTransactionValue, refundRatePct);
  const potentialNetProceeds = calcNetProceedsInr(
    grossTransactionValue,
    refundAmount,
    estimatedProcessingCosts
  );
  const overallSuccessRate = roundPercent(projectedSuccessfulTransactions, totalVolume);
  const effectiveBlendedMdrPct = roundPercent(estimatedProcessingCosts, grossTransactionValue);

  return {
    totalAttemptedVolume: Math.round(totalVolume),
    averageTransactionValue: round2(atv),
    projectedSuccessfulTransactions,
    projectedFailedTransactions: Math.max(0, Math.round(totalVolume) - projectedSuccessfulTransactions),
    overallSuccessRate,
    grossTransactionValue,
    estimatedProcessingCosts,
    refundAmount,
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
  const refundRatePct =
    analytics.totals.grossTransactionValue > 0
      ? roundPercent(analytics.totals.refundAmount, analytics.totals.grossTransactionValue)
      : 0;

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

  const currentScenario = computeScenario(totalVol, atv, mix, refundRatePct);
  return {
    period: analytics.period,
    refundRatePct,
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

  const proposedScenario = computeScenario(
    proposedVolume,
    proposedAtv,
    input.channelMix,
    baseline.refundRatePct
  );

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
