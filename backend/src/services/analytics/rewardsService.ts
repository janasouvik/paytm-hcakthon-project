import { Types } from 'mongoose';
import { PaymentChannel } from '../../config/constants';
import { Merchant } from '../../models/Merchant';
import { RewardClaim } from '../../models/RewardClaim';
import { Transaction } from '../../models/Transaction';
import { AppError } from '../../utils/AppError';

export const PAYTM_SYSTEM_CHANNELS: PaymentChannel[] = ['QR', 'UPI', 'POS', 'WALLET'];

export type LoyaltyTierId = 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM';

export interface LoyaltyTierDef {
  id: LoyaltyTierId;
  name: string;
  minSalesInr: number;
  tagline: string;
  perks: string[];
}

export const GOLD_COIN_REWARD_PERCENT = 0.5;
export const SHAGUN_BONUS_INR = 1;

export function calculateGoldCoinRewardInr(salesThresholdInr: number): number {
  return Math.round((salesThresholdInr * GOLD_COIN_REWARD_PERCENT) / 100) + SHAGUN_BONUS_INR;
}

export const LOYALTY_TIERS: LoyaltyTierDef[] = [
  {
    id: 'BRONZE',
    name: 'Bronze Partner',
    minSalesInr: 0,
    tagline: 'Day-1 Paytm Business acceptance & weekly analytics',
    perks: [
      'Unified 6-rail dashboard & weekly leakage alerts',
      '1 Loyalty Pt per ₹1,000 Paytm sales',
      '₹501 Paytm Loyalty Gold Coins at ₹1L sales (0.5% + ₹1 Shagun)',
    ],
  },
  {
    id: 'SILVER',
    name: 'Silver Merchant',
    minSalesInr: 500_000,
    tagline: 'Growing multi-channel merchant on Paytm QR & UPI',
    perks: [
      '1-Month Soundbox rental waiver (simulated)',
      'Priority T+1 QR settlement badge',
      '₹5,001 Paytm Loyalty Gold Coins at ₹10L sales (0.5% + ₹1 Shagun)',
    ],
  },
  {
    id: 'GOLD',
    name: 'Gold Partner',
    minSalesInr: 2_000_000,
    tagline: 'High-velocity Paytm payment mix champion',
    perks: [
      '₹12,501 Paytm Loyalty Gold Coins at ₹25L sales (0.5% + ₹1 Shagun)',
      '0% MDR promo on incremental QR',
      'Featured checkout offer banner',
    ],
  },
  {
    id: 'PLATINUM',
    name: 'Platinum Growth Partner',
    minSalesInr: 5_000_000,
    tagline: 'Top-tier loyal merchant driving Paytm ecosystem velocity',
    perks: [
      'Priority Paytm Working Capital pre-qualification',
      'Dedicated gateway routing support',
      '25% bonus loyalty points multiplier',
    ],
  },
];

export interface MilestoneDef {
  rewardId: string;
  title: string;
  description: string;
  rewardType: 'GOLD_COINS' | 'PERK';
  metricType: 'PAYTM_SALES' | 'QR_UPI_SALES';
  thresholdInr: number;
  rewardCode: string;
  benefitValueInr: number;
  goldCoinRatePct: number | null;
  shagunBonusInr: number | null;
  benefitLabel: string;
  tierLabel: string;
}

export const REWARD_MILESTONES: MilestoneDef[] = [
  {
    rewardId: 'FIRST_1L',
    title: '₹1L Paytm Gold Coin Milestone',
    description: 'Complete ₹1,00,000 in successful Paytm-rail sales (QR, UPI, POS, or Wallet).',
    rewardType: 'GOLD_COINS',
    metricType: 'PAYTM_SALES',
    thresholdInr: 100_000,
    rewardCode: 'GOLD-COIN-501',
    benefitValueInr: calculateGoldCoinRewardInr(100_000),
    goldCoinRatePct: GOLD_COIN_REWARD_PERCENT,
    shagunBonusInr: SHAGUN_BONUS_INR,
    benefitLabel: '₹501 Paytm Loyalty Gold Coins (0.5% + ₹1 Shagun)',
    tierLabel: 'Bronze -> Silver',
  },
  {
    rewardId: 'SILVER_5L',
    title: '₹5L Soundbox Fee Waiver',
    description: 'Reach ₹5,00,000 in successful Paytm sales to unlock a monthly Soundbox waiver.',
    rewardType: 'PERK',
    metricType: 'PAYTM_SALES',
    thresholdInr: 500_000,
    rewardCode: 'SOUNDBOX-FREE-1M',
    benefitValueInr: 0,
    goldCoinRatePct: null,
    shagunBonusInr: null,
    benefitLabel: '1-Month Paytm Soundbox Rental Waiver',
    tierLabel: 'Silver Perk',
  },
  {
    rewardId: 'GOLD_10L',
    title: '₹10L Paytm Gold Coin Milestone',
    description: 'Cross ₹10,00,000 in successful Paytm-rail sales at the constant 0.5% Gold Coin rate.',
    rewardType: 'GOLD_COINS',
    metricType: 'PAYTM_SALES',
    thresholdInr: 1_000_000,
    rewardCode: 'GOLD-COIN-5001',
    benefitValueInr: calculateGoldCoinRewardInr(1_000_000),
    goldCoinRatePct: GOLD_COIN_REWARD_PERCENT,
    shagunBonusInr: SHAGUN_BONUS_INR,
    benefitLabel: '₹5,001 Paytm Loyalty Gold Coins (0.5% + ₹1 Shagun)',
    tierLabel: 'Silver -> Gold',
  },
  {
    rewardId: 'QR_UPI_15L',
    title: '₹15L QR & UPI Mix Accelerator',
    description: 'Process ₹15,00,000 specifically on zero/low-MDR Dynamic QR & UPI Intent.',
    rewardType: 'PERK',
    metricType: 'QR_UPI_SALES',
    thresholdInr: 1_500_000,
    rewardCode: 'QR-ZERO-2L',
    benefitValueInr: 0,
    goldCoinRatePct: null,
    shagunBonusInr: null,
    benefitLabel: '0% Fee Booster on Next ₹2L QR Volume',
    tierLabel: 'Mix Perk',
  },
  {
    rewardId: 'GOLD_25L',
    title: '₹25L Paytm Gold Coin Milestone',
    description: 'Hit ₹25,00,000 in Paytm system sales to earn Paytm Loyalty Gold Coins.',
    rewardType: 'GOLD_COINS',
    metricType: 'PAYTM_SALES',
    thresholdInr: 2_500_000,
    rewardCode: 'GOLD-COIN-12501',
    benefitValueInr: calculateGoldCoinRewardInr(2_500_000),
    goldCoinRatePct: GOLD_COIN_REWARD_PERCENT,
    shagunBonusInr: SHAGUN_BONUS_INR,
    benefitLabel: '₹12,501 Paytm Loyalty Gold Coins (0.5% + ₹1 Shagun)',
    tierLabel: 'Gold Milestone',
  },
  {
    rewardId: 'PLATINUM_50L',
    title: '₹50L Platinum Capital Unlock',
    description: 'Cross ₹50,00,000 in Paytm sales to unlock fast-track working capital offers.',
    rewardType: 'PERK',
    metricType: 'PAYTM_SALES',
    thresholdInr: 5_000_000,
    rewardCode: 'CAPITAL-VIP-50L',
    benefitValueInr: 0,
    goldCoinRatePct: null,
    shagunBonusInr: null,
    benefitLabel: 'Priority Paytm Merchant Loan Pre-Qualification',
    tierLabel: 'Platinum Perk',
  },
];

export interface RewardMilestoneItem extends MilestoneDef {
  currentValueInr: number;
  remainingInr: number;
  progressPct: number;
  status: 'LOCKED' | 'UNLOCKED' | 'CLAIMED';
  claimedAt: string | null;
}

export interface LoyaltyRewardsSummary {
  merchantId: string;
  businessName: string;
  city: string;
  currentTier: LoyaltyTierDef;
  nextTier: LoyaltyTierDef | null;
  tiers: LoyaltyTierDef[];
  metrics: {
    paytmSalesInr: number;
    qrUpiSalesInr: number;
    totalSuccessfulSalesInr: number;
    paytmTxCount: number;
    totalTxCount: number;
    paytmMixSharePct: number;
    loyaltyPoints: number;
    bonusMultiplierActive: boolean;
    tierProgressPct: number;
    amountToNextTierInr: number;
    claimedRewardsCount: number;
    unlockedRewardsCount: number;
    totalClaimedBenefitInr: number;
  };
  milestones: RewardMilestoneItem[];
  leaderboard: Array<{
    merchantId: string;
    businessName: string;
    city: string;
    isCurrentMerchant: boolean;
    tierName: string;
    paytmSalesInr: number;
    paytmMixSharePct: number;
    loyaltyPoints: number;
  }>;
  motivationTip: string;
  prototypeDisclaimer: string;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function resolveTierForSales(paytmSalesInr: number): {
  currentTier: LoyaltyTierDef;
  nextTier: LoyaltyTierDef | null;
  tierProgressPct: number;
  amountToNextTierInr: number;
} {
  let currentIdx = 0;
  for (let i = 0; i < LOYALTY_TIERS.length; i++) {
    if (paytmSalesInr >= LOYALTY_TIERS[i].minSalesInr) {
      currentIdx = i;
    }
  }
  const currentTier = LOYALTY_TIERS[currentIdx];
  const nextTier = currentIdx < LOYALTY_TIERS.length - 1 ? LOYALTY_TIERS[currentIdx + 1] : null;

  if (!nextTier) {
    return {
      currentTier,
      nextTier: null,
      tierProgressPct: 100,
      amountToNextTierInr: 0,
    };
  }

  const span = Math.max(1, nextTier.minSalesInr - currentTier.minSalesInr);
  const progress = Math.max(0, Math.min(100, ((paytmSalesInr - currentTier.minSalesInr) / span) * 100));
  return {
    currentTier,
    nextTier,
    tierProgressPct: round2(progress),
    amountToNextTierInr: round2(Math.max(0, nextTier.minSalesInr - paytmSalesInr)),
  };
}

/**
 * Pure deterministic computation of merchant loyalty tier, points, and milestone statuses.
 */
export function computeMerchantRewardsState(params: {
  paytmSalesInr: number;
  qrUpiSalesInr: number;
  totalSuccessfulSalesInr: number;
  paytmTxCount: number;
  totalTxCount: number;
  claimedMap: Map<string, { claimedAt: Date }>;
}) {
  const {
    paytmSalesInr,
    qrUpiSalesInr,
    totalSuccessfulSalesInr,
    paytmTxCount,
    totalTxCount,
    claimedMap,
  } = params;

  const paytmMixSharePct =
    totalSuccessfulSalesInr > 0 ? round2((paytmSalesInr / totalSuccessfulSalesInr) * 100) : 0;
  const bonusMultiplierActive = paytmMixSharePct >= 60;
  const basePoints = Math.floor(paytmSalesInr / 1000);
  const loyaltyPoints = bonusMultiplierActive ? Math.round(basePoints * 1.25) : basePoints;

  const tierInfo = resolveTierForSales(paytmSalesInr);

  const milestones: RewardMilestoneItem[] = REWARD_MILESTONES.map((m) => {
    const currentValueInr = m.metricType === 'QR_UPI_SALES' ? qrUpiSalesInr : paytmSalesInr;
    const remainingInr = round2(Math.max(0, m.thresholdInr - currentValueInr));
    const progressPct = round2(Math.min(100, (currentValueInr / m.thresholdInr) * 100));
    const claim = claimedMap.get(m.rewardId);

    let status: 'LOCKED' | 'UNLOCKED' | 'CLAIMED' = 'LOCKED';
    if (claim) status = 'CLAIMED';
    else if (currentValueInr >= m.thresholdInr) status = 'UNLOCKED';

    return {
      ...m,
      currentValueInr: round2(currentValueInr),
      remainingInr,
      progressPct,
      status,
      claimedAt: claim ? claim.claimedAt.toISOString() : null,
    };
  });

  const claimedMilestones = milestones.filter((m) => m.status === 'CLAIMED');
  const unlockedMilestones = milestones.filter((m) => m.status === 'UNLOCKED');

  return {
    ...tierInfo,
    metrics: {
      paytmSalesInr: round2(paytmSalesInr),
      qrUpiSalesInr: round2(qrUpiSalesInr),
      totalSuccessfulSalesInr: round2(totalSuccessfulSalesInr),
      paytmTxCount,
      totalTxCount,
      paytmMixSharePct,
      loyaltyPoints,
      bonusMultiplierActive,
      tierProgressPct: tierInfo.tierProgressPct,
      amountToNextTierInr: tierInfo.amountToNextTierInr,
      claimedRewardsCount: claimedMilestones.length,
      unlockedRewardsCount: unlockedMilestones.length,
      totalClaimedBenefitInr: claimedMilestones
        .filter((m) => m.rewardType === 'GOLD_COINS')
        .reduce((s, m) => s + m.benefitValueInr, 0),
    },
    milestones,
  };
}

export async function getMerchantRewards(merchantId: string): Promise<LoyaltyRewardsSummary> {
  const mId = new Types.ObjectId(merchantId);

  const [merchant, allMerchants, txAgg, claims] = await Promise.all([
    Merchant.findById(mId).lean(),
    Merchant.find({}).select('_id businessName city').lean(),
    Transaction.aggregate<{
      _id: Types.ObjectId;
      totalSalesInr: number;
      paytmSalesInr: number;
      qrUpiSalesInr: number;
      totalTxCount: number;
      paytmTxCount: number;
    }>([
      { $match: { status: 'SUCCESS' } },
      {
        $group: {
          _id: '$merchantId',
          totalSalesInr: { $sum: '$amount' },
          totalTxCount: { $sum: 1 },
          paytmSalesInr: {
            $sum: {
              $cond: [{ $in: ['$channel', PAYTM_SYSTEM_CHANNELS] }, '$amount', 0],
            },
          },
          paytmTxCount: {
            $sum: {
              $cond: [{ $in: ['$channel', PAYTM_SYSTEM_CHANNELS] }, 1, 0],
            },
          },
          qrUpiSalesInr: {
            $sum: {
              $cond: [{ $in: ['$channel', ['QR', 'UPI']] }, '$amount', 0],
            },
          },
        },
      },
    ]),
    RewardClaim.find({ merchantId: mId }).lean(),
  ]);

  if (!merchant) {
    throw new AppError('Merchant workspace not found', 404, 'NOT_FOUND');
  }

  const aggByMerchant = new Map(txAgg.map((row) => [row._id.toString(), row]));
  const currentStats = aggByMerchant.get(merchantId) || {
    totalSalesInr: 0,
    paytmSalesInr: 0,
    qrUpiSalesInr: 0,
    totalTxCount: 0,
    paytmTxCount: 0,
  };

  const claimedMap = new Map(
    claims.map((c) => [c.rewardId, { claimedAt: new Date(c.claimedAt) }])
  );

  const computed = computeMerchantRewardsState({
    paytmSalesInr: currentStats.paytmSalesInr,
    qrUpiSalesInr: currentStats.qrUpiSalesInr,
    totalSuccessfulSalesInr: currentStats.totalSalesInr,
    paytmTxCount: currentStats.paytmTxCount,
    totalTxCount: currentStats.totalTxCount,
    claimedMap,
  });

  const leaderboard = allMerchants
    .map((m) => {
      const s = aggByMerchant.get(m._id.toString());
      const pSales = s?.paytmSalesInr || 0;
      const tSales = s?.totalSalesInr || 0;
      const mixPct = tSales > 0 ? round2((pSales / tSales) * 100) : 0;
      const basePts = Math.floor(pSales / 1000);
      const pts = mixPct >= 60 ? Math.round(basePts * 1.25) : basePts;
      const { currentTier } = resolveTierForSales(pSales);
      return {
        merchantId: m._id.toString(),
        businessName: m.businessName,
        city: m.city,
        isCurrentMerchant: m._id.toString() === merchantId,
        tierName: currentTier.name,
        paytmSalesInr: round2(pSales),
        paytmMixSharePct: mixPct,
        loyaltyPoints: pts,
      };
    })
    .sort((a, b) => b.paytmSalesInr - a.paytmSalesInr)
    .slice(0, 8);

  const motivationTip = computed.nextTier
    ? `You are INR ${Math.round(computed.metrics.amountToNextTierInr).toLocaleString('en-IN')} in Paytm sales away from ${computed.nextTier.name}. Route high-ticket checkouts via Paytm Dynamic QR or UPI Intent in Smart Checkout to unlock the next tier faster.`
    : 'You have reached Platinum Growth Partner status! Keep Paytm share above 60% to retain your 25% bonus loyalty points multiplier.';

  return {
    merchantId,
    businessName: merchant.businessName,
    city: merchant.city,
    currentTier: computed.currentTier,
    nextTier: computed.nextTier,
    tiers: LOYALTY_TIERS,
    metrics: computed.metrics,
    milestones: computed.milestones,
    leaderboard,
    motivationTip,
    prototypeDisclaimer:
      'Paytm Loyalty Gold Coins (0.5% on monetary milestones + ₹1 Shagun), Soundbox waivers, and capital unlocks are simulated prototype incentives calculated from your ledger sales.',
  };
}

export async function claimMerchantReward(merchantId: string, rewardId: string) {
  const milestoneDef = REWARD_MILESTONES.find((m) => m.rewardId === rewardId);
  if (!milestoneDef) {
    throw new AppError('Unknown reward milestone ID', 404, 'REWARD_NOT_FOUND');
  }

  const summary = await getMerchantRewards(merchantId);
  const milestone = summary.milestones.find((m) => m.rewardId === rewardId);
  if (!milestone) {
    throw new AppError('Reward milestone not found', 404, 'REWARD_NOT_FOUND');
  }
  if (milestone.status === 'LOCKED') {
    throw new AppError(
      `Need INR ${Math.round(milestone.remainingInr).toLocaleString('en-IN')} more in qualifying Paytm sales to unlock this reward.`,
      400,
      'MILESTONE_LOCKED'
    );
  }
  if (milestone.status === 'CLAIMED') {
    return {
      alreadyClaimed: true,
      summary,
    };
  }

  await RewardClaim.create({
    merchantId: new Types.ObjectId(merchantId),
    rewardId: milestoneDef.rewardId,
    rewardTitle: milestoneDef.title,
    rewardCode: milestoneDef.rewardCode,
    thresholdInr: milestoneDef.thresholdInr,
    achievedSalesInr: milestone.currentValueInr,
    benefitSummary: milestoneDef.benefitLabel,
    status: 'CLAIMED',
    claimedAt: new Date(),
    isSimulated: true,
  });

  const updatedSummary = await getMerchantRewards(merchantId);
  return {
    alreadyClaimed: false,
    summary: updatedSummary,
  };
}
