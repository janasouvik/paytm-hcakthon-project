import { Merchant } from '../../models/Merchant';
import { ChannelMetric, getDashboardSummary } from '../analytics/analyticsService';
import { detectRevenueLeakage, LeakageAlert } from '../analytics/leakageService';

export interface StructuredRecommendationDraft {
  title: string;
  problemIdentified: string;
  supportingEvidence: string[];
  rootCauseHypothesis: string;
  recommendedAction: string;
  targetChannel: string;
  estimatedImpact: {
    successRateLiftPct: number;
    monthlyNetGainInr: number;
    mdrSavingsInr: number;
    summary: string;
  };
  confidenceLevel: 'HIGH' | 'MEDIUM' | 'LOW';
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  approvalRequired: boolean;
  uncertaintyNotes: string;
}

export interface AdvisorFactPacket {
  merchantName: string;
  category: string;
  city: string;
  periodLabel: string;
  totalTransactions: number;
  successfulTransactions: number;
  failedTransactions: number;
  overallSuccessRate: number;
  prevSuccessRate: number;
  successRateDeltaPct: number;
  grossTransactionValueInr: number;
  estimatedMdrCostInr: number;
  netProceedsInr: number;
  attemptedFailedValueInr: number;
  averageTransactionValueInr: number;
  channels: ChannelMetric[];
  leakageAlerts: LeakageAlert[];
  recentTransactionsSummary?: Array<{
    transactionId: string;
    channel: string;
    amount: number;
    status: string;
    productName?: string;
    timestamp: string;
  }>;
  smartCheckoutSummary?: {
    bestMarginChannel: string;
    bestMarginMdrPct: number;
    highestCostChannel: string;
    highestCostMdrPct: number;
  };
  whatIfSummary?: {
    estimatedMonthlySavingsInr: number;
    description: string;
  };
}

export interface AdvisorResponsePayload {
  answerSummary: string;
  keyFindings: string[];
  recommendations: StructuredRecommendationDraft[];
  uncertaintyAndLimitations: string;
  providerUsed: string;
  factPacket: AdvisorFactPacket;
}

function fmtInr(n: number): string {
  return `INR ${Math.round(n).toLocaleString('en-IN')}`;
}

export async function buildFactPacket(
  merchantId: string,
  preset?: string,
  startDate?: string,
  endDate?: string
): Promise<AdvisorFactPacket> {
  const [merchant, dash, leakage] = await Promise.all([
    Merchant.findById(merchantId).lean(),
    getDashboardSummary(merchantId, preset || '30d', startDate, endDate),
    detectRevenueLeakage(merchantId, preset || '30d', startDate, endDate),
  ]);

  const active = dash.channelDistribution.filter((c) => c.totalTransactions > 0);
  const lowestMdrCh = [...dash.channelDistribution].sort(
    (a, b) => a.assumedMdrPercent - b.assumedMdrPercent
  )[0];
  const highestMdrCh = [...dash.channelDistribution].sort(
    (a, b) => b.assumedMdrPercent - a.assumedMdrPercent
  )[0];
  const shiftCard = active.find((c) => c.channel === 'CREDIT_CARD');
  const shiftTarget = dash.channelDistribution.find((c) => c.channel === 'QR');
  const shiftEstSavings =
    shiftCard && shiftTarget
      ? Math.round(
          (shiftCard.grossTransactionValue * 0.1 * Math.max(0, shiftCard.assumedMdrPercent - shiftTarget.assumedMdrPercent)) /
            100
        )
      : 0;

  return {
    merchantName: merchant?.businessName || 'Merchant',
    category: merchant?.category || 'Retail',
    city: merchant?.city || 'India',
    periodLabel: `${dash.period.preset.toUpperCase()} (${dash.period.days} days)`,
    totalTransactions: dash.kpis.totalTransactions,
    successfulTransactions: dash.kpis.successfulTransactions,
    failedTransactions: dash.kpis.failedTransactions,
    overallSuccessRate: dash.kpis.paymentSuccessRate,
    prevSuccessRate: dash.kpis.previousPeriod.paymentSuccessRate,
    successRateDeltaPct: dash.kpis.previousPeriod.successRateDeltaPct,
    grossTransactionValueInr: dash.kpis.totalTransactionValue,
    estimatedMdrCostInr: dash.kpis.estimatedPaymentCosts,
    netProceedsInr: dash.kpis.netProceeds,
    attemptedFailedValueInr: dash.kpis.attemptedFailedValue,
    averageTransactionValueInr: dash.kpis.averageTransactionValue,
    channels: dash.channelDistribution,
    leakageAlerts: leakage.alerts,
    recentTransactionsSummary: dash.recentTransactions.slice(0, 5).map((t) => ({
      transactionId: String(t.transactionId || ''),
      channel: String(t.channel || ''),
      amount: Number(t.amount || 0),
      status: String(t.status || ''),
      productName: t.productName ? String(t.productName) : undefined,
      timestamp: t.timestamp ? new Date(String(t.timestamp)).toISOString() : '',
    })),
    smartCheckoutSummary:
      lowestMdrCh && highestMdrCh
        ? {
            bestMarginChannel: lowestMdrCh.displayName,
            bestMarginMdrPct: lowestMdrCh.assumedMdrPercent,
            highestCostChannel: highestMdrCh.displayName,
            highestCostMdrPct: highestMdrCh.assumedMdrPercent,
          }
        : undefined,
    whatIfSummary: {
      estimatedMonthlySavingsInr: shiftEstSavings,
      description:
        shiftEstSavings > 0
          ? `Shifting 10% Credit Card volume to Dynamic QR saves roughly ${fmtInr(shiftEstSavings)} in prototype MDR costs.`
          : 'Balance high-MDR cards toward UPI and Dynamic QR in What-If Simulator.',
    },
  };
}

export function generateDeterministicRecommendations(
  facts: AdvisorFactPacket
): StructuredRecommendationDraft[] {
  const recs: StructuredRecommendationDraft[] = [];
  const activeChannels = facts.channels.filter((c) => c.totalTransactions > 0);
  const worstChannel = [...activeChannels].sort((a, b) => a.successRate - b.successRate)[0];
  const bestChannel = [...activeChannels].sort((a, b) => b.successRate - a.successRate)[0];
  const costliestMdrChannel = [...activeChannels].sort(
    (a, b) => b.estimatedMdrCost - a.estimatedMdrCost
  )[0];
  const dominantChannel = [...activeChannels].sort(
    (a, b) => b.channelDependencyPct - a.channelDependencyPct
  )[0];

  if (worstChannel && worstChannel.failureRate > 7) {
    const targetRecoverableTx = Math.round(worstChannel.failedTransactions * 0.45);
    const estGain = Math.round(targetRecoverableTx * worstChannel.averageTransactionValue * 0.85);
    recs.push({
      title: `Deploy Smart UPI Fallback for ${worstChannel.displayName} Failures`,
      problemIdentified: `${worstChannel.displayName} has a ${worstChannel.failureRate}% failure rate (${worstChannel.failedTransactions} failed of ${worstChannel.totalTransactions} attempts), putting ${fmtInr(worstChannel.attemptedFailedValue)} of attempted volume at risk.`,
      supportingEvidence: [
        `${worstChannel.channel} success rate is ${worstChannel.successRate}% vs ${bestChannel ? `${bestChannel.channel} at ${bestChannel.successRate}%` : 'benchmark 95%'}.`,
        worstChannel.topFailureReason
          ? `Leading failure reason: ${worstChannel.topFailureReason}.`
          : 'Timeout and issuer declines concentrated in recent transactions.',
      ],
      rootCauseHypothesis:
        worstChannel.channel === 'CREDIT_CARD'
          ? 'High-ticket 3DS OTP friction and evening issuer switch timeouts are causing card checkouts to abandon.'
          : 'Terminal/gateway latency spikes are interrupting authorization before completion.',
      recommendedAction: `Enable automatic one-tap UPI/QR fallback prompt whenever ${worstChannel.channel} authorization fails or exceeds 6 seconds.`,
      targetChannel: worstChannel.channel,
      estimatedImpact: {
        successRateLiftPct: Number(Math.min(6.5, worstChannel.failureRate * 0.45).toFixed(1)),
        monthlyNetGainInr: estGain,
        mdrSavingsInr: Math.round(estGain * 0.012),
        summary: `Simulated recovery of ~${targetRecoverableTx} failed checkouts (+${fmtInr(estGain)} gross retention potential)`,
      },
      confidenceLevel: worstChannel.totalTransactions >= 30 ? 'HIGH' : 'MEDIUM',
      priority: worstChannel.failureRate >= 14 ? 'CRITICAL' : 'HIGH',
      approvalRequired: true,
      uncertaintyNotes:
        'Assumes 45% of failed attempts have customer intent to complete via UPI fallback; retry overlap cannot be fully isolated without session telemetry.',
    });
  }

  if (
    costliestMdrChannel &&
    costliestMdrChannel.assumedMdrPercent >= 1.2 &&
    costliestMdrChannel.estimatedMdrCost > 5000
  ) {
    const shiftableGtv = costliestMdrChannel.grossTransactionValue * 0.15;
    const mdrDiffPct = Math.max(0.5, costliestMdrChannel.assumedMdrPercent - 0.15);
    const estSavings = Math.round((shiftableGtv * mdrDiffPct) / 100);

    recs.push({
      title: `Shift 15% of ${costliestMdrChannel.displayName} Volume to Dynamic QR / UPI`,
      problemIdentified: `${costliestMdrChannel.displayName} accounts for ${fmtInr(costliestMdrChannel.estimatedMdrCost)} in estimated MDR (${costliestMdrChannel.assumedMdrPercent}% assumed rate) across ${fmtInr(costliestMdrChannel.grossTransactionValue)} GTV.`,
      supportingEvidence: [
        `${costliestMdrChannel.channel} carries an assumed MDR of ${costliestMdrChannel.assumedMdrPercent}%, compared to QR (${facts.channels.find((c) => c.channel === 'QR')?.assumedMdrPercent ?? 0.1}%).`,
        `Shifting 15% (${fmtInr(shiftableGtv)}) reduces blended processing cost without lowering acceptance.`,
      ],
      rootCauseHypothesis:
        'Cashier and checkout flows present high-MDR card rails by default even for mid-ticket orders where customers already carry UPI apps.',
      recommendedAction:
        'Launch a simulated "Pay via Paytm Dynamic QR & Save" checkout nudge / 0.5% instant loyalty perk on orders above INR 5,000.',
      targetChannel: costliestMdrChannel.channel,
      estimatedImpact: {
        successRateLiftPct: 1.2,
        monthlyNetGainInr: estSavings,
        mdrSavingsInr: estSavings,
        summary: `Estimated ${fmtInr(estSavings)} in assumed MDR cost reduction per period`,
      },
      confidenceLevel: 'MEDIUM',
      priority: 'HIGH',
      approvalRequired: true,
      uncertaintyNotes:
        'MDR figures use configurable prototype assumptions; actual savings depend on commercial tariff slabs and customer card rewards preference.',
    });
  }

  const repeatAlert = facts.leakageAlerts.find((a) => a.ruleType === 'REPEATED_FAILURES');
  if (repeatAlert) {
    const estReengageGain = Math.round(repeatAlert.attemptedAtRiskValueInr * 0.25);
    recs.push({
      title: 'Re-engage Customers Affected by Repeated Checkout Failures',
      problemIdentified: repeatAlert.title,
      supportingEvidence: repeatAlert.observedFacts,
      rootCauseHypothesis:
        'Customers attempted multiple retries without receiving an instant alternate payment link.',
      recommendedAction:
        'Schedule a simulated payment-link recovery campaign (UPI/QR deep-link) targeting recent multi-fail customer references.',
      targetChannel: 'UPI',
      estimatedImpact: {
        successRateLiftPct: 1.8,
        monthlyNetGainInr: estReengageGain,
        mdrSavingsInr: 0,
        summary: `Potential recovery of ${fmtInr(estReengageGain)} from high-intent abandoned carts`,
      },
      confidenceLevel: 'MEDIUM',
      priority: 'MEDIUM',
      approvalRequired: true,
      uncertaintyNotes:
        'Some affected customers may have completed purchase offline via cash or another terminal.',
    });
  } else if (dominantChannel && dominantChannel.channelDependencyPct > 60) {
    recs.push({
      title: `Diversify Payment Mix Beyond ${dominantChannel.displayName}`,
      problemIdentified: `${dominantChannel.channelDependencyPct}% of settled GTV relies on ${dominantChannel.displayName}.`,
      supportingEvidence: [
        `${dominantChannel.channel} processes ${fmtInr(dominantChannel.grossTransactionValue)} of ${fmtInr(facts.grossTransactionValueInr)} total GTV.`,
      ],
      rootCauseHypothesis:
        'Single-rail concentration exposes merchant cashflow to bank/NPCI downtime windows.',
      recommendedAction:
        'Enable backup Dynamic QR + Wallet acceptance prompts during peak traffic hours.',
      targetChannel: dominantChannel.channel,
      estimatedImpact: {
        successRateLiftPct: 0.8,
        monthlyNetGainInr: Math.round(facts.grossTransactionValueInr * 0.005),
        mdrSavingsInr: 0,
        summary: 'Improves checkout resilience and reduces single-channel outage exposure',
      },
      confidenceLevel: 'HIGH',
      priority: 'MEDIUM',
      approvalRequired: true,
      uncertaintyNotes: 'Diversification impact is protective rather than immediate direct margin.',
    });
  }

  if (recs.length === 0) {
    recs.push({
      title: 'Maintain Balanced Payment Mix & Monitor Peak Acceptance',
      problemIdentified: `Overall acceptance is steady at ${facts.overallSuccessRate}% across ${facts.totalTransactions} transactions.`,
      supportingEvidence: [
        `Settled GTV: ${fmtInr(facts.grossTransactionValueInr)}; Net Proceeds: ${fmtInr(facts.netProceedsInr)}.`,
      ],
      rootCauseHypothesis: 'Current payment channels are operating within healthy thresholds.',
      recommendedAction: 'Run periodic What-If mix tests before seasonal sale events.',
      targetChannel: 'ALL',
      estimatedImpact: {
        successRateLiftPct: 0.5,
        monthlyNetGainInr: Math.round(facts.netProceedsInr * 0.01),
        mdrSavingsInr: 0,
        summary: 'Preventive monitoring to protect acceptance margins',
      },
      confidenceLevel: 'HIGH',
      priority: 'LOW',
      approvalRequired: false,
      uncertaintyNotes: 'No acute anomaly detected in the selected window.',
    });
  }

  return recs;
}

export function buildDeterministicAdvice(
  question: string,
  facts: AdvisorFactPacket
): AdvisorResponsePayload {
  const q = question.toLowerCase();
  const activeChannels = facts.channels.filter((c) => c.totalTransactions > 0);
  const worst = [...activeChannels].sort((a, b) => a.successRate - b.successRate)[0];
  const best = [...activeChannels].sort((a, b) => b.successRate - a.successRate)[0];
  const costliest = [...activeChannels].sort(
    (a, b) => b.estimatedMdrCost - a.estimatedMdrCost
  )[0];
  const recommendations = generateDeterministicRecommendations(facts);

  let answerSummary = '';
  const keyFindings: string[] = [];

  if (q.includes('decrease') || q.includes('drop') || q.includes('success') || q.includes('fail') || q.includes('why')) {
    const direction =
      facts.successRateDeltaPct < 0
        ? `declined by ${Math.abs(facts.successRateDeltaPct)} percentage points (from ${facts.prevSuccessRate}% to ${facts.overallSuccessRate}%)`
        : `stands at ${facts.overallSuccessRate}% (${facts.successRateDeltaPct >= 0 ? '+' : ''}${facts.successRateDeltaPct} pts vs prior period)`;

    answerSummary =
      `For ${facts.merchantName} over the selected ${facts.periodLabel} window, overall payment success rate ${direction}. ` +
      (worst
        ? `The primary drag is ${worst.displayName} (${worst.channel}), which recorded a ${worst.failureRate}% failure rate (${worst.failedTransactions} failed of ${worst.totalTransactions} attempts, ${fmtInr(worst.attemptedFailedValue)} attempted value). `
        : '') +
      (best
        ? `By contrast, ${best.displayName} maintained ${best.successRate}% acceptance.`
        : '');

    keyFindings.push(
      `Processed ${facts.totalTransactions} transactions: ${facts.successfulTransactions} succeeded, ${facts.failedTransactions} failed (${facts.overallSuccessRate}% success).`,
      worst
        ? `${worst.displayName} is the lowest-performing rail at ${worst.successRate}% success${worst.topFailureReason ? ` (top error: ${worst.topFailureReason})` : ''}.`
        : 'All active channels maintained balanced acceptance.',
      `Total failed attempt volume is ${fmtInr(facts.attemptedFailedValueInr)}, though retry conversions mean only a subset represents permanent revenue loss.`
    );
  } else if (q.includes('best') || q.includes('channel') || q.includes('mdr') || q.includes('cost') || q.includes('perform')) {
    answerSummary =
      `Across ${facts.merchantName}'s payment mix, ${best ? `${best.displayName} (${best.channel}) leads in acceptance at ${best.successRate}%` : 'UPI/QR leads'} ` +
      `with an assumed MDR of ${best?.assumedMdrPercent ?? 0.15}%, generating ${fmtInr(best?.netProceeds ?? 0)} in net proceeds. ` +
      (costliest
        ? `Meanwhile, ${costliest.displayName} accounts for the highest processing cost drag at ${fmtInr(costliest.estimatedMdrCost)} (${costliest.assumedMdrPercent}% assumed MDR).`
        : '');

    keyFindings.push(
      `Gross settled value: ${fmtInr(facts.grossTransactionValueInr)}; Estimated MDR cost: ${fmtInr(facts.estimatedMdrCostInr)}; Net proceeds: ${fmtInr(facts.netProceedsInr)}.`,
      best
        ? `Best reliability: ${best.displayName} (${best.successRate}% success, ${best.channelDependencyPct}% GTV share).`
        : 'Reliable UPI/QR baseline.',
      costliest
        ? `Highest cost rail: ${costliest.displayName} (${fmtInr(costliest.estimatedMdrCost)} assumed MDR).`
        : 'Moderate MDR footprint.'
    );
  } else if (q.includes('checkout') || q.includes('smart checkout') || q.includes('product')) {
    const sc = facts.smartCheckoutSummary;
    answerSummary =
      `For Smart Checkout sales at ${facts.merchantName}, ` +
      (sc
        ? `${sc.bestMarginChannel} preserves the highest payment margin at ${sc.bestMarginMdrPct}% assumed MDR, compared with ${sc.highestCostChannel} at ${sc.highestCostMdrPct}%. `
        : 'Paytm Dynamic QR and UPI preserve the highest merchant net proceeds. ') +
      `Overall merchant acceptance is ${facts.overallSuccessRate}% across ${facts.totalTransactions} transactions.`;
    keyFindings.push(
      sc
        ? `Lowest assumed MDR rail: ${sc.bestMarginChannel} (${sc.bestMarginMdrPct}%).`
        : 'QR & UPI minimize MDR drag.',
      `Current period net merchant proceeds: ${fmtInr(facts.netProceedsInr)}.`
    );
  } else if (q.includes('simulat') || q.includes('what if') || q.includes('what-if') || q.includes('shift') || q.includes('mix')) {
    const wh = facts.whatIfSummary;
    answerSummary =
      (wh
        ? `${wh.description} `
        : 'Adjusting channel share in the What-If Simulator projects net proceeds and MDR cost changes. ') +
      `Your current baseline over ${facts.periodLabel} is ${fmtInr(facts.grossTransactionValueInr)} GTV with ${fmtInr(facts.estimatedMdrCostInr)} estimated MDR.`;
    keyFindings.push(
      `Current GTV: ${fmtInr(facts.grossTransactionValueInr)}; Net proceeds: ${fmtInr(facts.netProceedsInr)}.`,
      wh ? wh.description : 'Run a mix shift scenario in the What-If Simulator.'
    );
  } else if (q.includes('transaction') || q.includes('history') || q.includes('recent') || q.includes('ledger')) {
    const latest = facts.recentTransactionsSummary?.[0];
    answerSummary =
      `${facts.merchantName} recorded ${facts.totalTransactions} total transactions (${facts.successfulTransactions} successful, ${facts.failedTransactions} failed) in ${facts.periodLabel}, with an average ticket of ${fmtInr(facts.averageTransactionValueInr)}.` +
      (latest
        ? ` Latest entry: ${latest.transactionId} via ${latest.channel} for ${fmtInr(latest.amount)} (${latest.status}).`
        : '');
    keyFindings.push(
      `Total volume: ${fmtInr(facts.grossTransactionValueInr)} across ${facts.totalTransactions} transactions.`,
      ...(facts.recentTransactionsSummary || [])
        .slice(0, 2)
        .map((t) => `${t.transactionId}: ${t.channel} ${fmtInr(t.amount)} (${t.status})`)
    );
  } else if (q.includes('losing') || q.includes('leak') || q.includes('revenue') || q.includes('abandon')) {
    answerSummary =
      `${facts.merchantName} recorded ${fmtInr(facts.attemptedFailedValueInr)} in failed payment attempts and ${fmtInr(facts.estimatedMdrCostInr)} in estimated MDR costs during ${facts.periodLabel}. ` +
      (facts.leakageAlerts.length > 0
        ? `${facts.leakageAlerts.length} leakage rule(s) triggered, led by: "${facts.leakageAlerts[0].title}".`
        : 'No critical leakage anomalies exceeded alert thresholds.');

    keyFindings.push(
      `${facts.failedTransactions} failed attempts across ${facts.totalTransactions} transactions (ATV ${fmtInr(facts.averageTransactionValueInr)}).`,
      ...facts.leakageAlerts.slice(0, 2).map((a) => `${a.severity}: ${a.title}`)
    );
  } else {
    answerSummary =
      `Summary for ${facts.merchantName} (${facts.periodLabel}): ${facts.totalTransactions} transactions totaling ${fmtInr(facts.grossTransactionValueInr)} GTV, ` +
      `${facts.overallSuccessRate}% payment success rate, ${fmtInr(facts.estimatedMdrCostInr)} estimated MDR, and ${fmtInr(facts.netProceedsInr)} net merchant proceeds. ` +
      (worst && worst.failureRate > 7
        ? `Priority focus should be improving ${worst.displayName} (${worst.successRate}% success) and shifting cost-heavy card mix toward UPI/QR.`
        : 'Focus on maintaining high acceptance and testing mix optimizations in the What-If Simulator.');

    keyFindings.push(
      `Net merchant proceeds: ${fmtInr(facts.netProceedsInr)} on ${fmtInr(facts.grossTransactionValueInr)} GTV.`,
      worst ? `Weakest channel: ${worst.displayName} (${worst.successRate}% success).` : 'Healthy channel spread.',
      best ? `Strongest channel: ${best.displayName} (${best.successRate}% success).` : 'Balanced performance.'
    );
  }

  return {
    answerSummary,
    keyFindings,
    recommendations,
    uncertaintyAndLimitations:
      'Analysis is derived deterministically from recorded synthetic transactions in MongoDB. Failed attempt totals do not assume 100% lost orders due to customer retries, and MDR costs reflect configurable prototype assumptions.',
    providerUsed: 'deterministic',
    factPacket: facts,
  };
}
