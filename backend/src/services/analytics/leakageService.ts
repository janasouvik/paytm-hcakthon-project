import { Types } from 'mongoose';
import { Transaction } from '../../models/Transaction';
import { resolveDateRange } from '../../utils/dateRange';
import { getChannelAnalytics } from './analyticsService';

export interface LeakageAlert {
  id: string;
  ruleType:
    | 'HIGH_FAILURE_RATE'
    | 'CHANNEL_DETERIORATION'
    | 'REPEATED_FAILURES'
    | 'CHANNEL_DEPENDENCY'
    | 'ATV_SHIFT';
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  channel: string;
  title: string;
  observedFacts: string[];
  suspectedCauses: string[];
  attemptedAtRiskValueInr: number;
  estimatedRecoverableNote: string;
  affectedTransactionCount: number;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export async function detectRevenueLeakage(
  merchantId: string,
  preset?: string,
  startDateInput?: string,
  endDateInput?: string
) {
  const range = resolveDateRange(preset || '30d', startDateInput, endDateInput);
  const mId = new Types.ObjectId(merchantId);
  const channelData = await getChannelAnalytics(merchantId, preset, startDateInput, endDateInput);

  const midpoint = new Date(
    range.startDate.getTime() + (range.endDate.getTime() - range.startDate.getTime()) / 2
  );

  const [firstHalfAgg, secondHalfAgg, repeatedFailuresAgg, hourlyFailAgg] = await Promise.all([
    Transaction.aggregate([
      { $match: { merchantId: mId, timestamp: { $gte: range.startDate, $lt: midpoint } } },
      {
        $group: {
          _id: '$channel',
          total: { $sum: 1 },
          failed: { $sum: { $cond: [{ $eq: ['$status', 'FAILED'] }, 1, 0] } },
          settledAmount: {
            $sum: { $cond: [{ $in: ['$status', ['SUCCESS', 'REFUNDED']] }, '$amount', 0] },
          },
          settledCount: {
            $sum: { $cond: [{ $in: ['$status', ['SUCCESS', 'REFUNDED']] }, 1, 0] },
          },
        },
      },
    ]),
    Transaction.aggregate([
      { $match: { merchantId: mId, timestamp: { $gte: midpoint, $lte: range.endDate } } },
      {
        $group: {
          _id: '$channel',
          total: { $sum: 1 },
          failed: { $sum: { $cond: [{ $eq: ['$status', 'FAILED'] }, 1, 0] } },
          failedValue: { $sum: { $cond: [{ $eq: ['$status', 'FAILED'] }, '$amount', 0] } },
          settledAmount: {
            $sum: { $cond: [{ $in: ['$status', ['SUCCESS', 'REFUNDED']] }, '$amount', 0] },
          },
          settledCount: {
            $sum: { $cond: [{ $in: ['$status', ['SUCCESS', 'REFUNDED']] }, 1, 0] },
          },
        },
      },
    ]),
    Transaction.aggregate([
      {
        $match: {
          merchantId: mId,
          status: 'FAILED',
          timestamp: { $gte: range.startDate, $lte: range.endDate },
        },
      },
      { $sort: { timestamp: 1 } },
      {
        $group: {
          _id: '$customerRef',
          failCount: { $sum: 1 },
          totalAttempted: { $sum: '$amount' },
          channels: { $addToSet: '$channel' },
          reasons: { $addToSet: '$failureReason' },
          timestamps: { $push: '$timestamp' },
        },
      },
      { $match: { failCount: { $gte: 2 } } },
      { $sort: { totalAttempted: -1 } },
    ]),
    Transaction.aggregate([
      {
        $match: {
          merchantId: mId,
          status: 'FAILED',
          timestamp: { $gte: range.startDate, $lte: range.endDate },
        },
      },
      {
        $group: {
          _id: { $hour: '$timestamp' },
          count: { $sum: 1 },
          failedValue: { $sum: '$amount' },
        },
      },
      { $sort: { count: -1 } },
      { $limit: 3 },
    ]),
  ]);

  const alerts: LeakageAlert[] = [];

  // 1. High Channel Failure Rate (> 8% with >= 10 txns)
  for (const ch of channelData.channels) {
    if (ch.totalTransactions >= 10 && ch.failureRate > 8) {
      alerts.push({
        id: `high-fail-${ch.channel}`,
        ruleType: 'HIGH_FAILURE_RATE',
        severity: ch.failureRate >= 15 ? 'CRITICAL' : 'HIGH',
        channel: ch.channel,
        title: `Elevated failure rate on ${ch.displayName} (${ch.failureRate}%)`,
        observedFacts: [
          `${ch.failedTransactions} of ${ch.totalTransactions} attempts failed (${ch.failureRate}% failure rate).`,
          `Total attempted value of failed transactions: INR ${ch.attemptedFailedValue.toLocaleString('en-IN')}.`,
          ch.topFailureReason
            ? `Most frequent error code: ${ch.topFailureReason}.`
            : 'Multiple failure codes observed.',
        ],
        suspectedCauses: [
          ch.channel === 'CREDIT_CARD'
            ? 'Possible 3DS ACS timeout or issuer decline spikes on high-ticket electronics purchases.'
            : ch.channel === 'POS'
              ? 'Possible terminal network sync drops or contactless tap read retries.'
              : 'Gateway routing latency or intermittent bank switch throttling.',
        ],
        attemptedAtRiskValueInr: ch.attemptedFailedValue,
        estimatedRecoverableNote:
          'Failed attempts do not equal 100% lost revenue because some customers retry via UPI or alternate cards.',
        affectedTransactionCount: ch.failedTransactions,
      });
    }
  }

  // 2. Channel-specific Deterioration (second half vs first half)
  const firstMap = new Map(firstHalfAgg.map((f) => [f._id as string, f]));
  for (const sec of secondHalfAgg) {
    const ch = sec._id as string;
    const fir = firstMap.get(ch);
    if (!fir || fir.total < 5 || sec.total < 5) continue;

    const firstFailRate = (fir.failed / fir.total) * 100;
    const secondFailRate = (sec.failed / sec.total) * 100;
    const delta = round2(secondFailRate - firstFailRate);

    if (delta >= 3.5) {
      alerts.push({
        id: `deterioration-${ch}`,
        ruleType: 'CHANNEL_DETERIORATION',
        severity: delta >= 8 ? 'CRITICAL' : 'HIGH',
        channel: ch,
        title: `${ch} failure rate worsened by +${delta} percentage points`,
        observedFacts: [
          `Earlier window failure rate: ${round2(firstFailRate)}% (${fir.failed}/${fir.total} failed).`,
          `Recent window failure rate: ${round2(secondFailRate)}% (${sec.failed}/${sec.total} failed).`,
          `Recent attempted failed value: INR ${round2(sec.failedValue).toLocaleString('en-IN')}.`,
        ],
        suspectedCauses: [
          'Recent shift in issuer risk rules, gateway latency degradation, or peak-hour congestion.',
          hourlyFailAgg[0]
            ? `Peak failure concentration observed around ${hourlyFailAgg[0]._id}:00 UTC hour bucket (${hourlyFailAgg[0].count} failures).`
            : 'Evening checkout surge overlapping with bank maintenance windows.',
        ],
        attemptedAtRiskValueInr: round2(sec.failedValue),
        estimatedRecoverableNote:
          'Compare against UPI/QR fallback conversions before attributing net revenue loss.',
        affectedTransactionCount: sec.failed,
      });
    }
  }

  // 3. Repeated Failed Transactions by same customerRef
  const burstCustomers = repeatedFailuresAgg.filter((c) => {
    const ts = (c.timestamps as Date[]).map((d) => new Date(d).getTime()).sort((a, b) => a - b);
    for (let i = 1; i < ts.length; i++) {
      if (ts[i] - ts[i - 1] <= 45 * 60 * 1000) return true;
    }
    return c.failCount >= 3;
  });

  if (burstCustomers.length > 0) {
    const totalRepeats = burstCustomers.reduce((s, c) => s + c.failCount, 0);
    const totalAtRisk = round2(burstCustomers.reduce((s, c) => s + c.totalAttempted, 0));
    const sampleRefs = burstCustomers.slice(0, 3).map((c) => `${c._id} (${c.failCount}x)`).join(', ');
    alerts.push({
      id: 'repeated-failures-cluster',
      ruleType: 'REPEATED_FAILURES',
      severity: 'HIGH',
      channel: 'ALL',
      title: `${burstCustomers.length} customers experienced repeated checkout failures`,
      observedFacts: [
        `${totalRepeats} repeated failed attempts detected across ${burstCustomers.length} customer references (e.g., ${sampleRefs}).`,
        `Cumulative attempted value across repeated retries: INR ${totalAtRisk.toLocaleString('en-IN')} (includes duplicate retries for the same order).`,
      ],
      suspectedCauses: [
        'Lack of instant in-checkout fallback prompt (e.g., auto-suggesting UPI Intent when a Credit Card fails).',
        'High-ticket card limit or OTP verification friction forcing repeated retries.',
      ],
      attemptedAtRiskValueInr: totalAtRisk,
      estimatedRecoverableNote:
        'Important: Repeated retries inflate gross failed attempt totals; deduplicated order value is typically 40–60% of raw retry sum.',
      affectedTransactionCount: totalRepeats,
    });
  }

  // 4. Excessive Single-Channel Dependency (> 65% GTV share)
  for (const ch of channelData.channels) {
    if (ch.channelDependencyPct > 65) {
      alerts.push({
        id: `dependency-${ch.channel}`,
        ruleType: 'CHANNEL_DEPENDENCY',
        severity: 'MEDIUM',
        channel: ch.channel,
        title: `High payment dependency on ${ch.displayName} (${ch.channelDependencyPct}% of GTV)`,
        observedFacts: [
          `${ch.displayName} accounts for ${ch.channelDependencyPct}% of settled GTV (INR ${ch.grossTransactionValue.toLocaleString('en-IN')}).`,
        ],
        suspectedCauses: [
          'Checkout UI defaults strongly to a single rail or lack of incentives on secondary low-MDR channels.',
        ],
        attemptedAtRiskValueInr: 0,
        estimatedRecoverableNote:
          'Channel concentration increases operational exposure during single-rail outages or MDR policy shifts.',
        affectedTransactionCount: ch.totalTransactions,
      });
    }
  }

  // 5. Unexpected ATV shift (>= 20% between halves)
  const firstSettledVal = firstHalfAgg.reduce((s, x) => s + x.settledAmount, 0);
  const firstSettledCnt = firstHalfAgg.reduce((s, x) => s + x.settledCount, 0);
  const secondSettledVal = secondHalfAgg.reduce((s, x) => s + x.settledAmount, 0);
  const secondSettledCnt = secondHalfAgg.reduce((s, x) => s + x.settledCount, 0);

  if (firstSettledCnt >= 10 && secondSettledCnt >= 10) {
    const firstAtv = firstSettledVal / firstSettledCnt;
    const secondAtv = secondSettledVal / secondSettledCnt;
    const atvShiftPct = firstAtv > 0 ? round2(((secondAtv - firstAtv) / firstAtv) * 100) : 0;
    if (Math.abs(atvShiftPct) >= 20) {
      alerts.push({
        id: 'atv-shift-anomaly',
        ruleType: 'ATV_SHIFT',
        severity: 'MEDIUM',
        channel: 'ALL',
        title: `Average Transaction Value shifted by ${atvShiftPct > 0 ? '+' : ''}${atvShiftPct}%`,
        observedFacts: [
          `Baseline half-window ATV: INR ${Math.round(firstAtv).toLocaleString('en-IN')}.`,
          `Recent half-window ATV: INR ${Math.round(secondAtv).toLocaleString('en-IN')}.`,
        ],
        suspectedCauses: [
          atvShiftPct < 0
            ? 'High-ticket card failures may be suppressing larger appliance/electronics checkouts.'
            : 'Seasonal high-ticket basket concentration increasing Credit Card & POS MDR exposure.',
        ],
        attemptedAtRiskValueInr: 0,
        estimatedRecoverableNote: 'Monitor alongside ticket-size distribution by channel.',
        affectedTransactionCount: secondSettledCnt,
      });
    }
  }

  const totalAtRiskAttempted = channelData.totals.attemptedFailedValue;

  return {
    period: channelData.period,
    summary: {
      totalAlerts: alerts.length,
      criticalCount: alerts.filter((a) => a.severity === 'CRITICAL').length,
      highCount: alerts.filter((a) => a.severity === 'HIGH').length,
      mediumCount: alerts.filter((a) => a.severity === 'MEDIUM').length,
      attemptedFailedValueInr: totalAtRiskAttempted,
      peakFailureHoursUtc: hourlyFailAgg.map((h) => ({
        hourUtc: h._id,
        failedCount: h.count,
        failedValueInr: round2(h.failedValue),
      })),
    },
    alerts,
    factVsCauseNote:
      'VyaparIQ separates verified transaction facts (counts, INR amounts, failure codes) from suspected root causes. Failed transaction totals represent attempted value, not guaranteed lost revenue, because customers may successfully retry via another rail.',
  };
}
