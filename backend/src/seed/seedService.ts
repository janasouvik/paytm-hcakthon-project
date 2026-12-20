import { Types } from 'mongoose';
import { CHANNEL_META, PAYMENT_CHANNELS, PaymentChannel, TransactionStatus } from '../config/constants';
import { AIConversation } from '../models/AIConversation';
import { Campaign } from '../models/Campaign';
import { GrowthAction } from '../models/GrowthAction';
import { ImpactRecord } from '../models/ImpactRecord';
import { Merchant } from '../models/Merchant';
import { PaymentChannelConfig } from '../models/PaymentChannelConfig';
import { Recommendation } from '../models/Recommendation';
import { RewardClaim } from '../models/RewardClaim';
import { Transaction } from '../models/Transaction';
import { User } from '../models/User';
import {
  buildFactPacket,
  generateDeterministicRecommendations,
} from '../services/ai/deterministicAdvisor';

function createRng(seed = 42109) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface MerchantSeedSpec {
  businessName: string;
  ownerName: string;
  email: string;
  category: string;
  city: string;
  state: string;
  tier: 'SMB' | 'MID_MARKET' | 'ENTERPRISE';
  isDemo: boolean;
  txCount: number;
  channelWeights: Record<PaymentChannel, number>;
  amountRanges: Record<PaymentChannel, [number, number]>;
  baseSuccessRates: Record<PaymentChannel, number>;
  recentDegrade?: Partial<Record<PaymentChannel, number>>;
}

const MERCHANT_SPECS: MerchantSeedSpec[] = [
  {
    businessName: 'Aarav Electronics',
    ownerName: 'Aarav Mehta',
    email: 'demo@aaravelectronics.in',
    category: 'Electronics Retail',
    city: 'Bengaluru',
    state: 'Karnataka',
    tier: 'MID_MARKET',
    isDemo: true,
    txCount: 520,
    channelWeights: {
      UPI: 0.30,
      QR: 0.22,
      CREDIT_CARD: 0.20,
      POS: 0.13,
      DEBIT_CARD: 0.09,
      WALLET: 0.06,
    },
    amountRanges: {
      UPI: [1200, 14500],
      QR: [650, 9500],
      CREDIT_CARD: [16000, 54000],
      POS: [9500, 42000],
      DEBIT_CARD: [3500, 22000],
      WALLET: [450, 4500],
    },
    baseSuccessRates: {
      UPI: 0.965,
      QR: 0.972,
      CREDIT_CARD: 0.91,
      POS: 0.93,
      DEBIT_CARD: 0.915,
      WALLET: 0.94,
    },
    recentDegrade: {
      CREDIT_CARD: 0.75,
      POS: 0.84,
    },
  },
  {
    businessName: 'Kirana Fresh Mart',
    ownerName: 'Ramesh Verma',
    email: 'ramesh@kiranafresh.in',
    category: 'Grocery & Daily Needs',
    city: 'Jaipur',
    state: 'Rajasthan',
    tier: 'SMB',
    isDemo: false,
    txCount: 160,
    channelWeights: { UPI: 0.48, QR: 0.34, WALLET: 0.10, DEBIT_CARD: 0.05, CREDIT_CARD: 0.02, POS: 0.01 },
    amountRanges: { UPI: [90, 950], QR: [60, 750], WALLET: [80, 600], DEBIT_CARD: [400, 2400], CREDIT_CARD: [900, 3500], POS: [500, 2000] },
    baseSuccessRates: { UPI: 0.965, QR: 0.97, WALLET: 0.93, DEBIT_CARD: 0.90, CREDIT_CARD: 0.89, POS: 0.91 },
  },
  {
    businessName: 'Saffron Spice Bistro',
    ownerName: 'Priya Nair',
    email: 'priya@saffronspice.in',
    category: 'Food & Beverage',
    city: 'Mumbai',
    state: 'Maharashtra',
    tier: 'SMB',
    isDemo: false,
    txCount: 135,
    channelWeights: { UPI: 0.32, QR: 0.25, CREDIT_CARD: 0.18, POS: 0.12, WALLET: 0.08, DEBIT_CARD: 0.05 },
    amountRanges: { UPI: [350, 2200], QR: [300, 1800], CREDIT_CARD: [1400, 6500], POS: [900, 4800], WALLET: [250, 1400], DEBIT_CARD: [600, 3000] },
    baseSuccessRates: { UPI: 0.955, QR: 0.96, CREDIT_CARD: 0.91, POS: 0.92, WALLET: 0.93, DEBIT_CARD: 0.90 },
  },
  {
    businessName: 'Apex Apparel Studio',
    ownerName: 'Vikram Kapoor',
    email: 'vikram@apexapparel.in',
    category: 'Fashion Retail',
    city: 'New Delhi',
    state: 'Delhi',
    tier: 'MID_MARKET',
    isDemo: false,
    txCount: 120,
    channelWeights: { CREDIT_CARD: 0.35, POS: 0.22, UPI: 0.20, DEBIT_CARD: 0.12, QR: 0.06, WALLET: 0.05 },
    amountRanges: { CREDIT_CARD: [3500, 18500], POS: [2800, 14000], UPI: [1200, 6500], DEBIT_CARD: [1800, 9000], QR: [800, 4500], WALLET: [600, 3200] },
    baseSuccessRates: { CREDIT_CARD: 0.84, POS: 0.86, UPI: 0.95, DEBIT_CARD: 0.88, QR: 0.96, WALLET: 0.91 },
  },
  {
    businessName: 'Deccan Pharma Care',
    ownerName: 'Dr. Ananya Rao',
    email: 'ananya@deccanpharma.in',
    category: 'Healthcare & Pharmacy',
    city: 'Hyderabad',
    state: 'Telangana',
    tier: 'MID_MARKET',
    isDemo: false,
    txCount: 150,
    channelWeights: { UPI: 0.38, QR: 0.32, DEBIT_CARD: 0.12, WALLET: 0.08, CREDIT_CARD: 0.06, POS: 0.04 },
    amountRanges: { UPI: [220, 2600], QR: [180, 2100], DEBIT_CARD: [700, 5200], WALLET: [180, 1200], CREDIT_CARD: [1200, 8000], POS: [600, 3800] },
    baseSuccessRates: { UPI: 0.97, QR: 0.975, DEBIT_CARD: 0.93, WALLET: 0.94, CREDIT_CARD: 0.92, POS: 0.93 },
  },
  {
    businessName: 'Metro Mobility Hub',
    ownerName: 'Sandeep Kulkarni',
    email: 'sandeep@metromobility.in',
    category: 'Auto Accessories & EV',
    city: 'Pune',
    state: 'Maharashtra',
    tier: 'SMB',
    isDemo: false,
    txCount: 95,
    channelWeights: { POS: 0.30, CREDIT_CARD: 0.25, UPI: 0.22, DEBIT_CARD: 0.13, QR: 0.06, WALLET: 0.04 },
    amountRanges: { POS: [2500, 16000], CREDIT_CARD: [3200, 22000], UPI: [800, 5500], DEBIT_CARD: [1500, 8500], QR: [600, 4200], WALLET: [400, 2500] },
    baseSuccessRates: { POS: 0.78, CREDIT_CARD: 0.80, UPI: 0.92, DEBIT_CARD: 0.83, QR: 0.94, WALLET: 0.88 },
  },
];

const FAILURE_REASONS: Record<PaymentChannel, string[]> = {
  UPI: ['NPCI_TIMEOUT', 'USER_PIN_CANCELLED', 'PSP_BANK_UNAVAILABLE'],
  QR: ['QR_EXPIRED_BEFORE_AUTH', 'PSP_APP_TIMEOUT'],
  DEBIT_CARD: ['3DS_OTP_TIMEOUT', 'INSUFFICIENT_FUNDS', 'ISSUER_DECLINE'],
  CREDIT_CARD: ['3DS_TIMEOUT', 'ISSUER_SWITCH_DECLINE', 'CARD_LIMIT_EXCEEDED'],
  WALLET: ['WALLET_INSUFFICIENT_BALANCE', 'SESSION_EXPIRED'],
  POS: ['TERMINAL_SYNC_TIMEOUT', 'CHIP_READ_ERROR', 'NETWORK_DROP'],
};

function pickChannel(rng: () => number, weights: Record<PaymentChannel, number>): PaymentChannel {
  const r = rng();
  let cum = 0;
  for (const ch of PAYMENT_CHANNELS) {
    cum += weights[ch] || 0;
    if (r <= cum) return ch;
  }
  return 'UPI';
}

function generateMerchantTransactions(
  merchantId: unknown,
  spec: MerchantSeedSpec,
  prefix: string,
  rng: () => number
) {
  const now = new Date();
  const docs: Array<Record<string, unknown>> = [];

  for (let i = 0; i < spec.txCount; i++) {
    // Spread across 90 days with heavier weighting in recent 30 days
    const daysAgo = rng() < 0.55 ? Math.floor(rng() * 30) : Math.floor(rng() * 90);
    const ts = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
    // Bias peak retail hours 11:00-21:00 IST (~05:30-15:30 UTC)
    const hour = spec.isDemo && daysAgo <= 18 && rng() < 0.45 ? 13 + Math.floor(rng() * 4) : 5 + Math.floor(rng() * 12);
    ts.setUTCHours(hour, Math.floor(rng() * 60), Math.floor(rng() * 60), 0);
    if (ts.getTime() > now.getTime()) {
      ts.setTime(now.getTime() - (5 + Math.floor(rng() * 360)) * 60 * 1000);
    }

    const channel = pickChannel(rng, spec.channelWeights);
    const [minAmt, maxAmt] = spec.amountRanges[channel];
    const amount = Math.round(minAmt + rng() * (maxAmt - minAmt));

    let successThreshold = spec.baseSuccessRates[channel];
    if (spec.recentDegrade && daysAgo <= 20 && spec.recentDegrade[channel] !== undefined) {
      successThreshold = spec.recentDegrade[channel]!;
    }

    const roll = rng();
    let status: TransactionStatus = 'SUCCESS';
    let failureReason: string | undefined;
    let refundAmount = 0;

    if (roll > successThreshold) {
      status = 'FAILED';
      const reasons = FAILURE_REASONS[channel];
      failureReason = reasons[Math.floor(rng() * reasons.length)];
    } else if (rng() < 0.025) {
      status = 'REFUNDED';
      refundAmount = amount;
    }

    const mdrRate = CHANNEL_META[channel].defaultAssumedMdrPercent;
    const estMdr = status === 'SUCCESS' ? Number(((amount * mdrRate) / 100).toFixed(2)) : 0;
    const netAmount =
      status === 'SUCCESS'
        ? Number((amount - estMdr).toFixed(2))
        : 0;

    const custIdx = 100 + Math.floor(rng() * (spec.isDemo ? 180 : 60));

    docs.push({
      merchantId,
      transactionId: `TXN_${prefix}_${String(i + 1).padStart(5, '0')}`,
      timestamp: ts,
      channel,
      amount,
      status,
      failureReason,
      customerRef: `CUST_${prefix}_${custIdx}`,
      deviceOrGateway:
        channel === 'POS'
          ? 'Paytm All-in-One POS'
          : channel === 'QR'
            ? 'Paytm Soundbox Dynamic QR'
            : 'Paytm PG v2',
      latencyMs: status === 'FAILED' ? 1400 + Math.floor(rng() * 3200) : 240 + Math.floor(rng() * 480),
      refundAmount,
      mdrRateApplied: mdrRate,
      estimatedMdrAmount: estMdr,
      netAmount,
      isSimulated: true,
    });
  }

  // Inject deliberate repeated-failure clusters for Aarav Electronics in the last 10 days
  if (spec.isDemo) {
    const repeatSpecs = [
      { cust: 'CUST_ARV_104', channel: 'CREDIT_CARD' as PaymentChannel, amount: 42990, reason: '3DS_TIMEOUT', count: 3, daysAgo: 3 },
      { cust: 'CUST_ARV_219', channel: 'CREDIT_CARD' as PaymentChannel, amount: 31500, reason: 'ISSUER_SWITCH_DECLINE', count: 3, daysAgo: 5 },
      { cust: 'CUST_ARV_308', channel: 'POS' as PaymentChannel, amount: 26400, reason: 'TERMINAL_SYNC_TIMEOUT', count: 2, daysAgo: 2 },
    ];
    let idx = 1;
    for (const r of repeatSpecs) {
      for (let k = 0; k < r.count; k++) {
        const ts = new Date(now.getTime() - r.daysAgo * 24 * 60 * 60 * 1000);
        ts.setUTCHours(14, 10 + k * 7, 15, 0);
        docs.push({
          merchantId,
          transactionId: `TXN_ARV_RPT_${idx++}`,
          timestamp: ts,
          channel: r.channel,
          amount: r.amount,
          status: 'FAILED',
          failureReason: r.reason,
          customerRef: r.cust,
          deviceOrGateway: r.channel === 'POS' ? 'Paytm All-in-One POS' : 'Paytm PG v2',
          latencyMs: 4100,
          refundAmount: 0,
          mdrRateApplied: CHANNEL_META[r.channel].defaultAssumedMdrPercent,
          estimatedMdrAmount: 0,
          netAmount: 0,
          isSimulated: true,
        });
      }
    }
  }

  return docs;
}

export async function seedAllDemoData(forceReset = false) {
  const existingDemo = await Merchant.findOne({ isDemo: true });
  if (existingDemo && !forceReset) {
    const demoUser = await User.findOne({ merchantId: existingDemo._id });
    if (demoUser) {
      return { demoMerchant: existingDemo, demoUser };
    }
  }

  if (forceReset) {
    // Only reset seeded demo/benchmark merchants so real Clerk user data is never deleted
    const seededEmails = MERCHANT_SPECS.map((s) => s.email);
    const seededUsers = await User.find({
      email: { $in: seededEmails },
      $or: [{ clerkUserId: { $exists: false } }, { clerkUserId: null }, { clerkUserId: '' }],
    })
      .select('_id merchantId')
      .lean();
    const seededMerchantIds = seededUsers.map((u) => u.merchantId);
    const seededUserIds = seededUsers.map((u) => u._id);

    if (seededMerchantIds.length > 0) {
      await Promise.all([
        Transaction.deleteMany({ merchantId: { $in: seededMerchantIds }, isSimulated: true }),
        Recommendation.deleteMany({ merchantId: { $in: seededMerchantIds } }),
        GrowthAction.deleteMany({ merchantId: { $in: seededMerchantIds } }),
        ImpactRecord.deleteMany({ merchantId: { $in: seededMerchantIds } }),
        Campaign.deleteMany({ merchantId: { $in: seededMerchantIds } }),
        RewardClaim.deleteMany({ merchantId: { $in: seededMerchantIds } }),
        AIConversation.deleteMany({ merchantId: { $in: seededMerchantIds } }),
        PaymentChannelConfig.deleteMany({ merchantId: { $in: seededMerchantIds } }),
        User.deleteMany({ _id: { $in: seededUserIds } }),
        Merchant.deleteMany({ _id: { $in: seededMerchantIds } }),
      ]);
    }
  }

  const rng = createRng(20261215);

  let demoMerchant = null;
  let demoUser = null;

  for (let i = 0; i < MERCHANT_SPECS.length; i++) {
    const spec = MERCHANT_SPECS[i];
    const prefix = spec.isDemo ? 'ARV' : `M${i + 1}`;

    const merchant = await Merchant.create({
      businessName: spec.businessName,
      ownerName: spec.ownerName,
      category: spec.category,
      city: spec.city,
      state: spec.state,
      currency: 'INR',
      tier: spec.tier,
      isDemo: spec.isDemo,
      mdrRates: {
        UPI: CHANNEL_META.UPI.defaultAssumedMdrPercent,
        QR: CHANNEL_META.QR.defaultAssumedMdrPercent,
        DEBIT_CARD: CHANNEL_META.DEBIT_CARD.defaultAssumedMdrPercent,
        CREDIT_CARD: CHANNEL_META.CREDIT_CARD.defaultAssumedMdrPercent,
        WALLET: CHANNEL_META.WALLET.defaultAssumedMdrPercent,
        POS: CHANNEL_META.POS.defaultAssumedMdrPercent,
      },
    });

    await PaymentChannelConfig.insertMany(
      PAYMENT_CHANNELS.map((ch) => ({
        merchantId: merchant._id,
        channel: ch,
        displayName: CHANNEL_META[ch].displayName,
        assumedMdrPercent: CHANNEL_META[ch].defaultAssumedMdrPercent,
        settlementDays: CHANNEL_META[ch].settlementDays,
        isEnabled: true,
        notes: 'Configurable prototype assumption',
      }))
    );

    const user = await User.create({
      name: spec.ownerName,
      email: spec.email,
      role: 'merchant_owner',
      merchantId: merchant._id,
      isDemoUser: spec.isDemo,
    });

    const txDocs = generateMerchantTransactions(merchant._id, spec, prefix, rng);
    await Transaction.insertMany(txDocs);

    if (spec.isDemo) {
      demoMerchant = merchant;
      demoUser = user;
    }
  }

  if (demoMerchant && demoUser) {
    const mId = demoMerchant._id.toString();
    const facts = await buildFactPacket(mId, '30d');
    const recDrafts = generateDeterministicRecommendations(facts);

    const savedRecs = await Recommendation.insertMany(
      recDrafts.map((d) => ({
        merchantId: demoMerchant!._id,
        ...d,
        status: 'OPEN',
        source: 'DETERMINISTIC_ENGINE',
      }))
    );

    const pendingAction = await GrowthAction.create({
      merchantId: demoMerchant._id,
      recommendationId: savedRecs[0]?._id,
      title: 'Enable Smart UPI Fallback on Credit Card 3DS Timeouts',
      actionType: 'IMPROVE_ACCEPTANCE',
      description:
        'Automatically present a one-tap Paytm UPI Intent fallback whenever Credit Card 3DS authorization stalls or fails.',
      targetChannel: 'CREDIT_CARD',
      expectedImpactSummary: 'Projected +3.8% card-checkout recovery via UPI fallback',
      estimatedMonthlyGainInr: Math.round(facts.attemptedFailedValueInr * 0.28),
      estimatedSuccessLiftPct: 3.4,
      status: 'PENDING_REVIEW',
      isSimulated: true,
    });

    await GrowthAction.create({
      merchantId: demoMerchant._id,
      title: 'Launch Dynamic QR 0.5% Cashback Nudge on Mid-Ticket Orders',
      actionType: 'OPTIMIZE_MIX',
      description:
        'Encourage customers paying INR 5,000–25,000 to settle via Dynamic QR instead of high-MDR Credit Cards.',
      targetChannel: 'QR',
      expectedImpactSummary: 'Reduces blended assumed MDR by ~18 bps',
      estimatedMonthlyGainInr: 18500,
      estimatedSuccessLiftPct: 1.4,
      status: 'PENDING_REVIEW',
      isSimulated: true,
    });

    const executedAction = await GrowthAction.create({
      merchantId: demoMerchant._id,
      title: 'POS Terminal Firmware Sync & Retry Buffer (Simulated Pilot)',
      actionType: 'INVESTIGATE_FAILURES',
      description:
        'Simulated rollout of offline-tolerant terminal sync retry on peak weekend billing counters.',
      targetChannel: 'POS',
      expectedImpactSummary: 'Simulated +2.1% POS acceptance stability',
      estimatedMonthlyGainInr: 22400,
      estimatedSuccessLiftPct: 2.1,
      status: 'EXECUTED_SIMULATED',
      approvedAt: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000),
      executedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
      executionNotes: 'Simulated pilot workflow completed for hackathon baseline comparison.',
      isSimulated: true,
    });

    const baseGtv = facts.grossTransactionValueInr;
    const baseMdr = facts.estimatedMdrCostInr;
    const baseNet = facts.netProceedsInr;
    const baseSuccess = facts.overallSuccessRate;

    await ImpactRecord.create({
      merchantId: demoMerchant._id,
      growthActionId: executedAction._id,
      actionTitle: executedAction.title,
      targetChannel: 'POS',
      baselinePeriod: 'Prior 30D Observed Baseline',
      postPeriod: 'Simulated Post-Pilot Evaluation',
      baselineMetrics: {
        successRate: baseSuccess,
        gtv: baseGtv,
        mdrCost: baseMdr,
        netProceeds: baseNet,
        txCount: facts.totalTransactions,
      },
      currentMetrics: {
        successRate: Number(Math.min(99, baseSuccess + 2.1).toFixed(2)),
        gtv: Math.round(baseGtv + 22400),
        mdrCost: Math.round(baseMdr * 0.96),
        netProceeds: Math.round(baseNet + 22400 + baseMdr * 0.04),
        txCount: facts.totalTransactions + 7,
      },
      deltas: {
        successRateDeltaPct: 2.1,
        gtvDeltaInr: 22400,
        estimatedCostSavingsInr: Math.round(baseMdr * 0.04),
        netProceedsDeltaInr: Math.round(22400 + baseMdr * 0.04),
      },
      attributionNotes:
        'Initial simulated pilot record anchored to Aarav Electronics MongoDB ledger. Approve additional actions in Growth Actions to track cumulative impact.',
      isSimulated: true,
    });

    await Campaign.create({
      merchantId: demoMerchant._id,
      growthActionId: pendingAction._id,
      name: 'High-Intent Retry Recovery Link Campaign (Draft)',
      channel: 'UPI',
      targetSegment: 'Multi-fail high-ticket shoppers',
      incentiveType: 'Instant UPI Intent Checkout Link',
      budgetInr: 3500,
      impressions: 410,
      conversions: 28,
      incrementalGtvInr: 68400,
      status: 'DRAFT',
      isSimulated: true,
    });
  }

  return {
    demoMerchant: demoMerchant!,
    demoUser: demoUser!,
  };
}

export async function ensureDemoSeeded() {
  return seedAllDemoData(false);
}

export async function populateMerchantSampleData(merchantId: Types.ObjectId): Promise<number> {
  const rng = createRng(20261215 + Math.floor(Date.now() % 10000));
  const spec = MERCHANT_SPECS[0];
  const prefix = `SMP_${merchantId.toString().slice(-4).toUpperCase()}`;
  const txDocs = generateMerchantTransactions(merchantId, spec, prefix, rng);
  await Transaction.insertMany(txDocs);

  const facts = await buildFactPacket(merchantId.toString(), '30d');
  const recDrafts = generateDeterministicRecommendations(facts);
  const savedRecs = await Recommendation.insertMany(
    recDrafts.map((d) => ({
      merchantId,
      ...d,
      status: 'OPEN',
      source: 'DETERMINISTIC_ENGINE',
    }))
  );

  await GrowthAction.create({
    merchantId,
    recommendationId: savedRecs[0]?._id,
    title: 'Enable Smart UPI Fallback on Credit Card 3DS Timeouts',
    actionType: 'IMPROVE_ACCEPTANCE',
    description:
      'Automatically present a one-tap Paytm UPI Intent fallback whenever Credit Card 3DS authorization stalls or fails.',
    targetChannel: 'CREDIT_CARD',
    expectedImpactSummary: 'Projected +3.8% card-checkout recovery via UPI fallback',
    estimatedMonthlyGainInr: Math.round(facts.attemptedFailedValueInr * 0.28),
    estimatedSuccessLiftPct: 3.4,
    status: 'PENDING_REVIEW',
    isSimulated: true,
  });

  return txDocs.length;
}
