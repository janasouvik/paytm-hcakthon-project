import { Types } from 'mongoose';
import {
  CHANNEL_META,
  MDR_ASSUMPTION_DISCLAIMER,
  PAYMENT_CHANNELS,
  PaymentChannel,
} from '../../config/constants';
import { Merchant } from '../../models/Merchant';
import { Transaction } from '../../models/Transaction';
import { resolveDateRange } from '../../utils/dateRange';
import { normalizeFutureSimulatedTransactions } from '../transactions/transactionService';
import {
  applyPercentInr,
  calcNetProceedsInr,
  roundInr,
  roundPercent,
  sumInr,
} from '../../utils/money';

export interface ChannelFailureReason {
  reason: string;
  count: number;
  failedValueInr: number;
}

export interface ChannelMetric {
  channel: PaymentChannel;
  displayName: string;
  color: string;
  totalTransactions: number;
  successfulTransactions: number;
  failedTransactions: number;
  refundedTransactions: number;
  successRate: number;
  failureRate: number;
  grossTransactionValue: number;
  attemptedFailedValue: number;
  refundAmount: number;
  assumedMdrPercent: number;
  estimatedMdrCost: number;
  netProceeds: number;
  channelDependencyPct: number;
  averageTransactionValue: number;
  avgLatencyMs: number;
  topFailureReason: string | null;
  topFailureReasons: ChannelFailureReason[];
}

export interface DashboardSummary {
  period: {
    preset: string;
    startDate: string;
    endDate: string;
    days: number;
  };
  kpis: {
    totalTransactionValue: number;
    totalTransactions: number;
    successfulTransactions: number;
    failedTransactions: number;
    refundedTransactions: number;
    paymentSuccessRate: number;
    estimatedPaymentCosts: number;
    refundTotal: number;
    netProceeds: number;
    averageTransactionValue: number;
    attemptedFailedValue: number;
    previousPeriod: {
      totalTransactionValue: number;
      paymentSuccessRate: number;
      totalTransactions: number;
      estimatedPaymentCosts: number;
      gtvChangePct: number;
      successRateDeltaPct: number;
    };
  };
  trends: Array<{
    date: string;
    grossValue: number;
    netProceeds: number;
    totalCount: number;
    successCount: number;
    failedCount: number;
    successRate: number;
    mdrCost: number;
  }>;
  channelDistribution: ChannelMetric[];
  healthIndicators: Array<{
    id: string;
    label: string;
    status: 'HEALTHY' | 'WATCH' | 'CRITICAL';
    value: string;
    detail: string;
  }>;
  recentTransactions: Array<Record<string, unknown>>;
  mdrDisclaimer: string;
}

function round2(n: number): number {
  return roundInr(n);
}

export async function getChannelAnalytics(
  merchantId: string,
  preset?: string,
  startDateInput?: string,
  endDateInput?: string
) {
  const merchant = await Merchant.findById(merchantId).lean();
  const mdrRates = merchant?.mdrRates || ({} as Record<PaymentChannel, number>);
  const range = resolveDateRange(preset || '30d', startDateInput, endDateInput);
  const mId = new Types.ObjectId(merchantId);

  const [channelAgg, reasonAgg, dailyChannelAgg] = await Promise.all([
    Transaction.aggregate([
      { $match: { merchantId: mId, timestamp: { $gte: range.startDate, $lte: range.endDate } } },
      {
        $group: {
          _id: '$channel',
          totalTransactions: { $sum: 1 },
          successfulTransactions: {
            $sum: { $cond: [{ $eq: ['$status', 'SUCCESS'] }, 1, 0] },
          },
          failedTransactions: {
            $sum: { $cond: [{ $eq: ['$status', 'FAILED'] }, 1, 0] },
          },
          refundedTransactions: {
            $sum: { $cond: [{ $eq: ['$status', 'REFUNDED'] }, 1, 0] },
          },
          grossTransactionValue: {
            $sum: { $cond: [{ $in: ['$status', ['SUCCESS', 'REFUNDED']] }, '$amount', 0] },
          },
          successfulGtv: {
            $sum: { $cond: [{ $eq: ['$status', 'SUCCESS'] }, '$amount', 0] },
          },
          attemptedFailedValue: {
            $sum: { $cond: [{ $eq: ['$status', 'FAILED'] }, '$amount', 0] },
          },
          refundAmount: {
            $sum: { $cond: [{ $eq: ['$status', 'REFUNDED'] }, '$refundAmount', 0] },
          },
          avgLatencyMs: { $avg: '$latencyMs' },
        },
      },
    ]),
    Transaction.aggregate([
      {
        $match: {
          merchantId: mId,
          status: 'FAILED',
          timestamp: { $gte: range.startDate, $lte: range.endDate },
          failureReason: { $exists: true, $ne: '' },
        },
      },
      {
        $group: {
          _id: { channel: '$channel', reason: '$failureReason' },
          count: { $sum: 1 },
          failedValueInr: { $sum: '$amount' },
        },
      },
      { $sort: { count: -1 } },
    ]),
    Transaction.aggregate([
      { $match: { merchantId: mId, timestamp: { $gte: range.startDate, $lte: range.endDate } } },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: '%Y-%m-%d', date: '$timestamp' } },
            channel: '$channel',
          },
          total: { $sum: 1 },
          success: { $sum: { $cond: [{ $eq: ['$status', 'SUCCESS'] }, 1, 0] } },
          gtv: { $sum: { $cond: [{ $in: ['$status', ['SUCCESS', 'REFUNDED']] }, '$amount', 0] } },
        },
      },
      { $sort: { '_id.date': 1 } },
    ]),
  ]);

  const topReasonByChannel = new Map<string, string>();
  const reasonsListByChannel = new Map<string, ChannelFailureReason[]>();
  for (const r of reasonAgg) {
    const ch = String(r._id.channel);
    if (!topReasonByChannel.has(ch)) {
      topReasonByChannel.set(ch, `${r._id.reason} (${r.count})`);
    }
    const existing = reasonsListByChannel.get(ch) || [];
    if (existing.length < 5) {
      existing.push({
        reason: String(r._id.reason),
        count: Number(r.count || 0),
        failedValueInr: round2(Number(r.failedValueInr || 0)),
      });
      reasonsListByChannel.set(ch, existing);
    }
  }

  const aggMap = new Map(channelAgg.map((c) => [c._id as PaymentChannel, c]));
  const totalRealizedGtv = sumInr(channelAgg.map((c) => Number(c.grossTransactionValue || 0)));

  const channels: ChannelMetric[] = PAYMENT_CHANNELS.map((ch) => {
    const raw = aggMap.get(ch);
    const meta = CHANNEL_META[ch];
    const assumedMdr = mdrRates[ch] ?? meta.defaultAssumedMdrPercent;
    const totalTx = raw?.totalTransactions || 0;
    const successTx = raw?.successfulTransactions || 0;
    const failedTx = raw?.failedTransactions || 0;
    const refundedTx = raw?.refundedTransactions || 0;
    const grossGtv = round2(raw?.grossTransactionValue || 0);
    const successGtv = round2(raw?.successfulGtv || 0);
    const refundAmt = round2(raw?.refundAmount || 0);
    const estMdr = applyPercentInr(successGtv, assumedMdr);
    const netProceeds = calcNetProceedsInr(grossGtv, refundAmt, estMdr);

    return {
      channel: ch,
      displayName: meta.displayName,
      color: meta.color,
      totalTransactions: totalTx,
      successfulTransactions: successTx,
      failedTransactions: failedTx,
      refundedTransactions: refundedTx,
      successRate: roundPercent(successTx, totalTx),
      failureRate: roundPercent(failedTx, totalTx),
      grossTransactionValue: grossGtv,
      attemptedFailedValue: round2(raw?.attemptedFailedValue || 0),
      refundAmount: refundAmt,
      assumedMdrPercent: assumedMdr,
      estimatedMdrCost: estMdr,
      netProceeds,
      channelDependencyPct: roundPercent(grossGtv, totalRealizedGtv),
      averageTransactionValue:
        successTx + refundedTx > 0 ? round2(grossGtv / (successTx + refundedTx)) : 0,
      avgLatencyMs: Math.round(raw?.avgLatencyMs || 0),
      topFailureReason: topReasonByChannel.get(ch) || null,
      topFailureReasons: reasonsListByChannel.get(ch) || [],
    };
  });

  // Format daily trends by date
  const dateMap = new Map<string, Record<string, number | string>>();
  for (const row of dailyChannelAgg) {
    const d = row._id.date as string;
    if (!dateMap.has(d)) {
      dateMap.set(d, { date: d });
    }
    const entry = dateMap.get(d)!;
    const ch = row._id.channel as string;
    entry[`${ch}_gtv`] = round2(row.gtv);
    entry[`${ch}_successRate`] = row.total > 0 ? round2((row.success / row.total) * 100) : 0;
  }

  const totals = {
    totalTransactions: channels.reduce((s, c) => s + c.totalTransactions, 0),
    successfulTransactions: channels.reduce((s, c) => s + c.successfulTransactions, 0),
    failedTransactions: channels.reduce((s, c) => s + c.failedTransactions, 0),
    grossTransactionValue: sumInr(channels.map((c) => c.grossTransactionValue)),
    estimatedMdrCost: sumInr(channels.map((c) => c.estimatedMdrCost)),
    refundAmount: sumInr(channels.map((c) => c.refundAmount)),
    netProceeds: sumInr(channels.map((c) => c.netProceeds)),
    attemptedFailedValue: sumInr(channels.map((c) => c.attemptedFailedValue)),
  };

  return {
    period: {
      preset: range.preset,
      startDate: range.startDate.toISOString(),
      endDate: range.endDate.toISOString(),
      days: range.days,
    },
    channels,
    totals,
    dailyChannelTrends: Array.from(dateMap.values()),
    mdrDisclaimer: MDR_ASSUMPTION_DISCLAIMER,
  };
}

export async function getDashboardSummary(
  merchantId: string,
  preset?: string,
  startDateInput?: string,
  endDateInput?: string
): Promise<DashboardSummary> {
  await normalizeFutureSimulatedTransactions(merchantId);
  const range = resolveDateRange(preset || '30d', startDateInput, endDateInput);
  const mId = new Types.ObjectId(merchantId);

  const [channelData, dailyAgg, prevAgg, recentTransactions] = await Promise.all([
    getChannelAnalytics(merchantId, preset, startDateInput, endDateInput),
    Transaction.aggregate([
      { $match: { merchantId: mId, timestamp: { $gte: range.startDate, $lte: range.endDate } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$timestamp' } },
          totalCount: { $sum: 1 },
          successCount: { $sum: { $cond: [{ $eq: ['$status', 'SUCCESS'] }, 1, 0] } },
          failedCount: { $sum: { $cond: [{ $eq: ['$status', 'FAILED'] }, 1, 0] } },
          grossValue: {
            $sum: { $cond: [{ $in: ['$status', ['SUCCESS', 'REFUNDED']] }, '$amount', 0] },
          },
          mdrCost: { $sum: '$estimatedMdrAmount' },
          refundAmount: { $sum: '$refundAmount' },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Transaction.aggregate([
      {
        $match: {
          merchantId: mId,
          timestamp: { $gte: range.previousStartDate, $lte: range.previousEndDate },
        },
      },
      {
        $group: {
          _id: null,
          totalCount: { $sum: 1 },
          successCount: { $sum: { $cond: [{ $eq: ['$status', 'SUCCESS'] }, 1, 0] } },
          grossValue: {
            $sum: { $cond: [{ $in: ['$status', ['SUCCESS', 'REFUNDED']] }, '$amount', 0] },
          },
          mdrCost: { $sum: '$estimatedMdrAmount' },
        },
      },
    ]),
    Transaction.find({
      merchantId: mId,
      timestamp: { $gte: range.startDate, $lte: range.endDate },
    })
      .sort({ timestamp: -1, createdAt: -1 })
      .limit(8)
      .lean(),
  ]);

  const t = channelData.totals;
  const successRate =
    t.totalTransactions > 0 ? round2((t.successfulTransactions / t.totalTransactions) * 100) : 0;
  const refundedCount = channelData.channels.reduce((s, c) => s + c.refundedTransactions, 0);
  const settledCount = t.successfulTransactions + refundedCount;
  const atv = settledCount > 0 ? round2(t.grossTransactionValue / settledCount) : 0;

  const prev = prevAgg[0] || { totalCount: 0, successCount: 0, grossValue: 0, mdrCost: 0 };
  const prevSuccessRate =
    prev.totalCount > 0 ? round2((prev.successCount / prev.totalCount) * 100) : successRate;
  const gtvChangePct =
    prev.grossValue > 0
      ? round2(((t.grossTransactionValue - prev.grossValue) / prev.grossValue) * 100)
      : 0;
  const successRateDeltaPct = round2(successRate - prevSuccessRate);

  const trends = dailyAgg.map((d) => ({
    date: d._id as string,
    grossValue: round2(d.grossValue),
    netProceeds: round2(Math.max(0, d.grossValue - d.refundAmount - d.mdrCost)),
    totalCount: d.totalCount as number,
    successCount: d.successCount as number,
    failedCount: d.failedCount as number,
    successRate: d.totalCount > 0 ? round2((d.successCount / d.totalCount) * 100) : 0,
    mdrCost: round2(d.mdrCost),
  }));

  // Business health indicators
  const highestDep = [...channelData.channels].sort(
    (a, b) => b.channelDependencyPct - a.channelDependencyPct
  )[0];
  const worstChannel = [...channelData.channels]
    .filter((c) => c.totalTransactions >= 5)
    .sort((a, b) => a.successRate - b.successRate)[0];
  const blendedMdrPct =
    t.grossTransactionValue > 0
      ? round2((t.estimatedMdrCost / t.grossTransactionValue) * 100)
      : 0;

  const healthIndicators: DashboardSummary['healthIndicators'] = [
    {
      id: 'acceptance-health',
      label: 'Overall Acceptance Rate',
      status: successRate >= 92 ? 'HEALTHY' : successRate >= 87 ? 'WATCH' : 'CRITICAL',
      value: `${successRate}%`,
      detail:
        successRateDeltaPct >= 0
          ? `+${successRateDeltaPct}% vs previous period`
          : `${successRateDeltaPct}% decline vs previous period`,
    },
    {
      id: 'blended-mdr',
      label: 'Blended Assumed MDR',
      status: blendedMdrPct <= 0.75 ? 'HEALTHY' : blendedMdrPct <= 1.25 ? 'WATCH' : 'CRITICAL',
      value: `${blendedMdrPct}%`,
      detail: `Estimated cost across settled GTV`,
    },
    {
      id: 'channel-concentration',
      label: 'Top Channel Concentration',
      status:
        (highestDep?.channelDependencyPct || 0) > 65
          ? 'WATCH'
          : 'HEALTHY',
      value: highestDep ? `${highestDep.channel} (${highestDep.channelDependencyPct}%)` : 'N/A',
      detail:
        (highestDep?.channelDependencyPct || 0) > 65
          ? 'High single-channel GTV reliance'
          : 'Balanced multi-channel payment mix',
    },
    {
      id: 'weakest-channel',
      label: 'Lowest Performing Channel',
      status:
        !worstChannel || worstChannel.successRate >= 90
          ? 'HEALTHY'
          : worstChannel.successRate >= 82
            ? 'WATCH'
            : 'CRITICAL',
      value: worstChannel ? `${worstChannel.channel} (${worstChannel.successRate}%)` : 'N/A',
      detail: worstChannel?.topFailureReason || 'No concentrated failure code detected',
    },
  ];

  return {
    period: channelData.period,
    kpis: {
      totalTransactionValue: t.grossTransactionValue,
      totalTransactions: t.totalTransactions,
      successfulTransactions: t.successfulTransactions,
      failedTransactions: t.failedTransactions,
      refundedTransactions: refundedCount,
      paymentSuccessRate: successRate,
      estimatedPaymentCosts: t.estimatedMdrCost,
      refundTotal: t.refundAmount,
      netProceeds: t.netProceeds,
      averageTransactionValue: atv,
      attemptedFailedValue: t.attemptedFailedValue,
      previousPeriod: {
        totalTransactionValue: round2(prev.grossValue),
        paymentSuccessRate: prevSuccessRate,
        totalTransactions: prev.totalCount,
        estimatedPaymentCosts: round2(prev.mdrCost),
        gtvChangePct,
        successRateDeltaPct,
      },
    },
    trends,
    channelDistribution: channelData.channels,
    healthIndicators,
    recentTransactions,
    mdrDisclaimer: MDR_ASSUMPTION_DISCLAIMER,
  };
}
