import { Merchant } from '../../models/Merchant';
import { Transaction } from '../../models/Transaction';

export type MerchantSegmentLabel =
  | 'High-Volume Merchants'
  | 'Growing Small Businesses'
  | 'Low-Success-Rate Merchants'
  | 'UPI-Dependent Merchants'
  | 'Underperforming Merchants';

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export async function getMerchantSegmentation(activeMerchantId: string) {
  const merchants = await Merchant.find({}).lean();

  const statsAgg = await Transaction.aggregate([
    {
      $group: {
        _id: { merchantId: '$merchantId', channel: '$channel' },
        totalCount: { $sum: 1 },
        successCount: { $sum: { $cond: [{ $eq: ['$status', 'SUCCESS'] }, 1, 0] } },
        failedCount: { $sum: { $cond: [{ $eq: ['$status', 'FAILED'] }, 1, 0] } },
        gtv: { $sum: { $cond: [{ $in: ['$status', ['SUCCESS', 'REFUNDED']] }, '$amount', 0] } },
        mdrCost: { $sum: '$estimatedMdrAmount' },
      },
    },
  ]);

  const byMerchant = new Map<
    string,
    {
      totalCount: number;
      successCount: number;
      failedCount: number;
      gtv: number;
      mdrCost: number;
      channelGtv: Record<string, number>;
      channelCount: Record<string, number>;
    }
  >();

  for (const row of statsAgg) {
    const mId = String(row._id.merchantId);
    if (!byMerchant.has(mId)) {
      byMerchant.set(mId, {
        totalCount: 0,
        successCount: 0,
        failedCount: 0,
        gtv: 0,
        mdrCost: 0,
        channelGtv: {},
        channelCount: {},
      });
    }
    const entry = byMerchant.get(mId)!;
    entry.totalCount += row.totalCount;
    entry.successCount += row.successCount;
    entry.failedCount += row.failedCount;
    entry.gtv += row.gtv;
    entry.mdrCost += row.mdrCost;
    entry.channelGtv[row._id.channel] = (entry.channelGtv[row._id.channel] || 0) + row.gtv;
    entry.channelCount[row._id.channel] = (entry.channelCount[row._id.channel] || 0) + row.totalCount;
  }

  const merchantProfiles = merchants.map((m) => {
    const mId = String(m._id);
    const s = byMerchant.get(mId) || {
      totalCount: 0,
      successCount: 0,
      failedCount: 0,
      gtv: 0,
      mdrCost: 0,
      channelGtv: {},
      channelCount: {},
    };

    const successRate = s.totalCount > 0 ? round2((s.successCount / s.totalCount) * 100) : 0;
    const atv = s.successCount > 0 ? round2(s.gtv / s.successCount) : 0;
    const upiQrCount = (s.channelCount['UPI'] || 0) + (s.channelCount['QR'] || 0);
    const upiSharePct = s.totalCount > 0 ? round2((upiQrCount / s.totalCount) * 100) : 0;

    const topChannel =
      Object.entries(s.channelGtv).sort((a, b) => b[1] - a[1])[0]?.[0] || 'UPI';

    let segment: MerchantSegmentLabel = 'Growing Small Businesses';
    let growthPotential: 'HIGH' | 'MEDIUM' | 'RETENTION_PRIORITY' = 'MEDIUM';
    let paytmStrategy = '';

    if (successRate < 85 && s.totalCount >= 30) {
      segment = 'Underperforming Merchants';
      growthPotential = 'RETENTION_PRIORITY';
      paytmStrategy =
        'Urgent acceptance intervention: deploy smart UPI fallback and audit gateway timeouts to stop churn.';
    } else if (successRate < 90 && s.gtv >= 500_000) {
      segment = 'Low-Success-Rate Merchants';
      growthPotential = 'HIGH';
      paytmStrategy =
        'High-margin win-back: shift high-ticket failures to Dynamic QR / EMI-on-UPI and optimize card routing.';
    } else if (upiSharePct >= 72) {
      segment = 'UPI-Dependent Merchants';
      growthPotential = 'MEDIUM';
      paytmStrategy =
        'Cross-sell Soundbox, POS/Cards for larger baskets, and working-capital credit engagement.';
    } else if (s.gtv >= 1_500_000 || s.totalCount >= 300) {
      segment = 'High-Volume Merchants';
      growthPotential = 'HIGH';
      paytmStrategy =
        'Protect payment-mix share with blended MDR optimization, priority routing, and loyalty campaigns.';
    } else {
      segment = 'Growing Small Businesses';
      growthPotential = 'HIGH';
      paytmStrategy =
        'Nurture weekly habit via automated leakage alerts and targeted Paytm Wallet/UPI cashback promos.';
    }

    return {
      merchantId: mId,
      isCurrentMerchant: mId === activeMerchantId,
      businessName: m.businessName,
      category: m.category,
      city: m.city,
      totalTransactions: s.totalCount,
      grossTransactionValue: round2(s.gtv),
      averageTransactionValue: atv,
      successRate,
      estimatedMdrCost: round2(s.mdrCost),
      upiQrSharePct: upiSharePct,
      preferredChannel: topChannel,
      segment,
      growthPotential,
      paytmStrategy,
    };
  });

  const segmentNames: MerchantSegmentLabel[] = [
    'High-Volume Merchants',
    'Low-Success-Rate Merchants',
    'UPI-Dependent Merchants',
    'Growing Small Businesses',
    'Underperforming Merchants',
  ];

  const segments = segmentNames.map((name) => {
    const members = merchantProfiles.filter((p) => p.segment === name);
    const totalGtv = round2(members.reduce((sum, m) => sum + m.grossTransactionValue, 0));
    const avgSuccess =
      members.length > 0
        ? round2(members.reduce((sum, m) => sum + m.successRate, 0) / members.length)
        : 0;
    return {
      name,
      merchantCount: members.length,
      totalGtv,
      avgSuccessRate: avgSuccess,
      focusPriority:
        name === 'Low-Success-Rate Merchants' || name === 'Underperforming Merchants'
          ? 'Immediate Retention & Acceptance Fix'
          : name === 'High-Volume Merchants'
            ? 'Payment Mix Defense & Margin Growth'
            : 'Activation & Cross-Sell',
    };
  });

  return {
    segments,
    merchants: merchantProfiles.sort((a, b) => b.grossTransactionValue - a.grossTransactionValue),
    disclaimer:
      'Segmentation cohort benchmarks use synthetic prototype merchant profiles to demonstrate Paytm ecosystem prioritization.',
  };
}
