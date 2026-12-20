import { Types } from 'mongoose';
import { MDR_ASSUMPTION_DISCLAIMER } from '../../config/constants';
import { Transaction } from '../../models/Transaction';
import { csvEscapeCell, roundInr, roundPercent } from '../../utils/money';
import { listGrowthActions, listRecommendations } from '../recommendations/recommendationService';
import { getDashboardSummary } from './analyticsService';
import { detectRevenueLeakage } from './leakageService';

export type ReportType = 'performance' | 'channels' | 'failures' | 'mdr' | 'growth';

export async function generateReportsBundle(
  merchantId: string,
  preset?: string,
  startDateInput?: string,
  endDateInput?: string
) {
  const [dashboard, leakage, recommendations, actions] = await Promise.all([
    getDashboardSummary(merchantId, preset, startDateInput, endDateInput),
    detectRevenueLeakage(merchantId, preset, startDateInput, endDateInput),
    listRecommendations(merchantId),
    listGrowthActions(merchantId),
  ]);

  const startDate = new Date(dashboard.period.startDate);
  const endDate = new Date(dashboard.period.endDate);
  const mId = new Types.ObjectId(merchantId);

  const failureBreakdown = await Transaction.aggregate([
    {
      $match: {
        merchantId: mId,
        status: 'FAILED',
        timestamp: { $gte: startDate, $lte: endDate },
      },
    },
    {
      $group: {
        _id: {
          channel: '$channel',
          reason: { $ifNull: ['$failureReason', 'UNSPECIFIED_ERROR'] },
        },
        count: { $sum: 1 },
        failedValueInr: { $sum: '$amount' },
        avgLatencyMs: { $avg: '$latencyMs' },
        lastOccurredAt: { $max: '$timestamp' },
      },
    },
    { $sort: { count: -1, failedValueInr: -1 } },
  ]);

  const totalFailed = dashboard.kpis.failedTransactions;
  const failures = failureBreakdown.map((f) => ({
    channel: String(f._id.channel),
    failureReason: String(f._id.reason),
    count: Number(f.count || 0),
    shareOfFailuresPct: roundPercent(Number(f.count || 0), totalFailed),
    failedValueInr: roundInr(Number(f.failedValueInr || 0)),
    avgLatencyMs: Math.round(Number(f.avgLatencyMs || 0)),
    lastOccurredAt: f.lastOccurredAt ? new Date(f.lastOccurredAt).toISOString() : null,
  }));

  const blendedMdrPct = roundPercent(
    dashboard.kpis.estimatedPaymentCosts,
    dashboard.kpis.totalTransactionValue
  );

  return {
    period: dashboard.period,
    mdrDisclaimer: MDR_ASSUMPTION_DISCLAIMER,
    performance: {
      kpis: dashboard.kpis,
      dailyTrends: dashboard.trends,
    },
    channels: {
      rows: dashboard.channelDistribution,
    },
    failures: {
      summary: leakage.summary,
      breakdown: failures,
      alerts: leakage.alerts,
      factVsCauseNote: leakage.factVsCauseNote,
    },
    mdr: {
      blendedMdrPct,
      totalEstimatedMdrInr: dashboard.kpis.estimatedPaymentCosts,
      totalGrossInr: dashboard.kpis.totalTransactionValue,
      totalRefundsInr: dashboard.kpis.refundTotal,
      totalNetProceedsInr: dashboard.kpis.netProceeds,
      rows: dashboard.channelDistribution.map((c) => ({
        channel: c.channel,
        displayName: c.displayName,
        successfulTransactions: c.successfulTransactions,
        grossTransactionValue: c.grossTransactionValue,
        assumedMdrPercent: c.assumedMdrPercent,
        estimatedMdrCost: c.estimatedMdrCost,
        refundAmount: c.refundAmount,
        netProceeds: c.netProceeds,
        costSharePct: roundPercent(c.estimatedMdrCost, dashboard.kpis.estimatedPaymentCosts),
      })),
    },
    growth: {
      recommendationsCount: recommendations.length,
      openCount: recommendations.filter((r) => r.status === 'OPEN').length,
      acceptedOrCompletedCount: recommendations.filter((r) =>
        ['ACCEPTED', 'COMPLETED', 'CONVERTED'].includes(String(r.status))
      ).length,
      actionsCount: actions.length,
      recommendations,
      actions,
    },
  };
}

export async function exportReportCsv(
  merchantId: string,
  reportType: ReportType,
  preset?: string,
  startDateInput?: string,
  endDateInput?: string
): Promise<string> {
  const bundle = await generateReportsBundle(merchantId, preset, startDateInput, endDateInput);
  const periodTag = `${bundle.period.preset} (${bundle.period.startDate.slice(0, 10)} to ${bundle.period.endDate.slice(0, 10)})`;

  if (reportType === 'performance') {
    const header = [
      'period',
      'date',
      'totalTransactions',
      'successCount',
      'failedCount',
      'successRatePct',
      'grossValueInr',
      'estimatedMdrCostInr',
      'netProceedsInr',
    ].join(',');
    const lines = bundle.performance.dailyTrends.map((d) =>
      [
        csvEscapeCell(periodTag),
        csvEscapeCell(d.date),
        csvEscapeCell(d.totalCount),
        csvEscapeCell(d.successCount),
        csvEscapeCell(d.failedCount),
        csvEscapeCell(d.successRate),
        csvEscapeCell(d.grossValue),
        csvEscapeCell(d.mdrCost),
        csvEscapeCell(d.netProceeds),
      ].join(',')
    );
    return [header, ...lines].join('\n');
  }

  if (reportType === 'channels') {
    const header = [
      'period',
      'channel',
      'displayName',
      'totalTransactions',
      'successfulTransactions',
      'failedTransactions',
      'refundedTransactions',
      'successRatePct',
      'failureRatePct',
      'averageTicketInr',
      'grossTransactionValueInr',
      'refundAmountInr',
      'assumedMdrPercent',
      'estimatedMdrCostInr',
      'netProceedsInr',
      'paymentSharePct',
      'topFailureReason',
    ].join(',');
    const lines = bundle.channels.rows.map((c) =>
      [
        csvEscapeCell(periodTag),
        csvEscapeCell(c.channel),
        csvEscapeCell(c.displayName),
        csvEscapeCell(c.totalTransactions),
        csvEscapeCell(c.successfulTransactions),
        csvEscapeCell(c.failedTransactions),
        csvEscapeCell(c.refundedTransactions),
        csvEscapeCell(c.successRate),
        csvEscapeCell(c.failureRate),
        csvEscapeCell(c.averageTransactionValue),
        csvEscapeCell(c.grossTransactionValue),
        csvEscapeCell(c.refundAmount),
        csvEscapeCell(c.assumedMdrPercent),
        csvEscapeCell(c.estimatedMdrCost),
        csvEscapeCell(c.netProceeds),
        csvEscapeCell(c.channelDependencyPct),
        csvEscapeCell(c.topFailureReason || ''),
      ].join(',')
    );
    return [header, ...lines].join('\n');
  }

  if (reportType === 'failures') {
    const header = [
      'period',
      'channel',
      'failureReason',
      'failedCount',
      'shareOfFailuresPct',
      'attemptedFailedValueInr',
      'avgLatencyMs',
      'lastOccurredAt',
    ].join(',');
    const lines = bundle.failures.breakdown.map((f) =>
      [
        csvEscapeCell(periodTag),
        csvEscapeCell(f.channel),
        csvEscapeCell(f.failureReason),
        csvEscapeCell(f.count),
        csvEscapeCell(f.shareOfFailuresPct),
        csvEscapeCell(f.failedValueInr),
        csvEscapeCell(f.avgLatencyMs),
        csvEscapeCell(f.lastOccurredAt || ''),
      ].join(',')
    );
    return [header, ...lines].join('\n');
  }

  if (reportType === 'mdr') {
    const header = [
      'period',
      'channel',
      'displayName',
      'successfulTransactions',
      'grossTransactionValueInr',
      'assumedMdrPercent_prototype',
      'estimatedMdrCostInr',
      'costSharePct',
      'refundAmountInr',
      'netProceedsInr',
    ].join(',');
    const lines = bundle.mdr.rows.map((r) =>
      [
        csvEscapeCell(periodTag),
        csvEscapeCell(r.channel),
        csvEscapeCell(r.displayName),
        csvEscapeCell(r.successfulTransactions),
        csvEscapeCell(r.grossTransactionValue),
        csvEscapeCell(r.assumedMdrPercent),
        csvEscapeCell(r.estimatedMdrCost),
        csvEscapeCell(r.costSharePct),
        csvEscapeCell(r.refundAmount),
        csvEscapeCell(r.netProceeds),
      ].join(',')
    );
    return [header, ...lines].join('\n');
  }

  // growth
  const header = [
    'period',
    'title',
    'targetChannel',
    'priority',
    'status',
    'confidenceLevel',
    'estimatedMonthlyNetGainInr',
    'estimatedMdrSavingsInr',
    'recommendedAction',
  ].join(',');
  const lines = bundle.growth.recommendations.map((rec) =>
    [
      csvEscapeCell(periodTag),
      csvEscapeCell(rec.title),
      csvEscapeCell(rec.targetChannel),
      csvEscapeCell(rec.priority),
      csvEscapeCell(rec.status),
      csvEscapeCell(rec.confidenceLevel),
      csvEscapeCell(rec.estimatedImpact?.monthlyNetGainInr ?? 0),
      csvEscapeCell(rec.estimatedImpact?.mdrSavingsInr ?? 0),
      csvEscapeCell(rec.recommendedAction),
    ].join(',')
  );
  return [header, ...lines].join('\n');
}
