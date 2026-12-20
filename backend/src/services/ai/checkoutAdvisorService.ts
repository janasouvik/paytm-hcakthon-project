import { Types } from 'mongoose';
import { z } from 'zod';
import {
  CHANNEL_META,
  MDR_ASSUMPTION_DISCLAIMER,
  PAYMENT_CHANNELS,
  PaymentChannel,
} from '../../config/constants';
import { Merchant } from '../../models/Merchant';
import { Transaction } from '../../models/Transaction';
import { invokeConfiguredLlmJson } from './llmProvider';

export interface HistoricalChannelStat {
  total: number;
  success: number;
  successRate: number;
}

export interface CheckoutChannelOption {
  channel: PaymentChannel;
  displayName: string;
  color: string;
  assumedMdrPercent: number;
  estimatedMdrCost: number;
  netProceeds: number;
  paymentMarginPct: number;
  netProfitInr: number | null;
  netProfitMarginPct: number | null;
  historicalSuccessRate: number;
  sampleTransactions: number;
  expectedRealizedInr: number;
  savingsVsWorstInr: number;
  settlementDays: number;
  rank: number;
  badge: string;
  aiNote: string;
}

export interface CheckoutAnalysisResult {
  productName: string;
  price: number;
  costPrice: number | null;
  capturedAt: string;
  merchantName: string;
  category: string;
  recommendedChannel: PaymentChannel;
  bestOptionSavingsInr: number;
  aiHeadline: string;
  aiSummary: string;
  marginContextNote: string;
  uncertaintyNote: string;
  providerUsed: string;
  options: CheckoutChannelOption[];
  mdrDisclaimer: string;
}

const DEFAULT_CHANNEL_SUCCESS: Record<PaymentChannel, number> = {
  QR: 97.2,
  UPI: 96.5,
  WALLET: 94.0,
  POS: 91.0,
  DEBIT_CARD: 91.5,
  CREDIT_CARD: 88.5,
};

const checkoutAiSchema = z.object({
  aiHeadline: z.string().min(8).max(160),
  aiSummary: z.string().min(15).max(500),
  marginContextNote: z.string().min(8).max(300),
  uncertaintyNote: z.string().min(8).max(300),
  channelNotes: z.record(z.string(), z.string()).optional().default({}),
});

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function fmtInr(n: number): string {
  return `INR ${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/**
 * Deterministically computes MDR cost, net proceeds, payment margin, and optional
 * product net profit margin for each of the 6 payment rails.
 */
export function computeCheckoutChannelMargins(params: {
  price: number;
  costPrice?: number | null;
  mdrRates?: Partial<Record<PaymentChannel, number>>;
  historicalStats?: Partial<Record<PaymentChannel, HistoricalChannelStat>>;
}): CheckoutChannelOption[] {
  const { price, costPrice = null, mdrRates = {}, historicalStats = {} } = params;

  const raw = PAYMENT_CHANNELS.map((channel) => {
    const meta = CHANNEL_META[channel];
    const assumedMdrPercent = round2(
      typeof mdrRates[channel] === 'number' ? mdrRates[channel]! : meta.defaultAssumedMdrPercent
    );
    const estimatedMdrCost = round2((price * assumedMdrPercent) / 100);
    const netProceeds = round2(price - estimatedMdrCost);
    const paymentMarginPct = price > 0 ? round2((netProceeds / price) * 100) : 0;

    const hasCost = typeof costPrice === 'number' && !Number.isNaN(costPrice);
    const netProfitInr = hasCost ? round2(price - costPrice! - estimatedMdrCost) : null;
    const netProfitMarginPct =
      hasCost && price > 0 ? round2((netProfitInr! / price) * 100) : null;

    const stat = historicalStats[channel];
    const sampleTransactions = stat?.total ?? 0;
    const historicalSuccessRate =
      stat && stat.total > 0 ? round2(stat.successRate) : DEFAULT_CHANNEL_SUCCESS[channel];

    const expectedRealizedInr = round2(netProceeds * (historicalSuccessRate / 100));

    return {
      channel,
      displayName: meta.displayName,
      color: meta.color,
      assumedMdrPercent,
      estimatedMdrCost,
      netProceeds,
      paymentMarginPct,
      netProfitInr,
      netProfitMarginPct,
      historicalSuccessRate,
      sampleTransactions,
      expectedRealizedInr,
      savingsVsWorstInr: 0,
      settlementDays: meta.settlementDays,
      rank: 0,
      badge: '',
      aiNote: '',
    };
  });

  const minNetProceeds = Math.min(...raw.map((o) => o.netProceeds));

  // Rank primarily by net proceeds (highest profit retained), then expected realization, then settlement speed
  raw.sort((a, b) => {
    if (b.netProceeds !== a.netProceeds) return b.netProceeds - a.netProceeds;
    if (b.expectedRealizedInr !== a.expectedRealizedInr) {
      return b.expectedRealizedInr - a.expectedRealizedInr;
    }
    return a.settlementDays - b.settlementDays;
  });

  return raw.map((opt, idx) => {
    const savingsVsWorstInr = round2(opt.netProceeds - minNetProceeds);
    let badge = 'Standard Rail';
    if (idx === 0) badge = 'Highest Profit Margin';
    else if (idx === 1) badge = 'Low MDR Alternative';
    else if (opt.assumedMdrPercent >= 1.8) badge = 'Highest MDR Drag';
    else if (opt.historicalSuccessRate < 88) badge = 'Lower Acceptance';

    const profitPart =
      opt.netProfitMarginPct !== null
        ? `Net profit margin ${opt.netProfitMarginPct}% (${fmtInr(opt.netProfitInr!)})`
        : `Retains ${opt.paymentMarginPct}% after MDR (${fmtInr(opt.netProceeds)})`;

    const aiNote = `${profitPart} · ${opt.historicalSuccessRate}% acceptance · T+${opt.settlementDays} settlement.`;

    return {
      ...opt,
      savingsVsWorstInr,
      rank: idx + 1,
      badge,
      aiNote,
    };
  });
}

function buildDeterministicCheckoutNarrative(params: {
  productName: string;
  price: number;
  costPrice: number | null;
  capturedAt: Date;
  category: string;
  options: CheckoutChannelOption[];
}) {
  const { productName, price, costPrice, capturedAt, category, options } = params;
  const best = options[0];
  const worst = options[options.length - 1];
  const timeLabel = capturedAt.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

  const aiHeadline = `Offer ${best.displayName} for "${productName}" to keep ${fmtInr(
    best.savingsVsWorstInr
  )} more than ${worst.displayName}.`;

  const marginSummary =
    best.netProfitMarginPct !== null && worst.netProfitMarginPct !== null
      ? `Net profit margin spans from ${best.netProfitMarginPct}% (${fmtInr(
          best.netProfitInr!
        )}) on ${best.displayName} down to ${worst.netProfitMarginPct}% (${fmtInr(
          worst.netProfitInr!
        )}) on ${worst.displayName}.`
      : `Post-MDR payment margin spans from ${best.paymentMarginPct}% (${fmtInr(
          best.netProceeds
        )}) on ${best.displayName} down to ${worst.paymentMarginPct}% (${fmtInr(
          worst.netProceeds
        )}) on ${worst.displayName}.`;

  const aiSummary = `At ${timeLabel} IST for a ${fmtInr(
    price
  )} sale, ${best.displayName} (${best.assumedMdrPercent}% assumed MDR, ${best.historicalSuccessRate}% historical success) maximizes retained margin. ${marginSummary}`;

  const marginContextNote =
    costPrice !== null
      ? `Profit margins reflect your entered product cost of ${fmtInr(
          costPrice
        )} minus channel MDR.`
      : `No product cost was entered, so percentages show payment margin retained after MDR for ${category}. Enter optional product cost to compute net COGS profit.`;

  const uncertaintyNote =
    'Historical acceptance rates come from your recent workspace ledger (or prototype benchmarks if no history exists); MDR rates are configurable assumptions.';

  return { aiHeadline, aiSummary, marginContextNote, uncertaintyNote };
}

export async function analyzeCheckoutPaymentOptions(
  merchantId: string,
  input: {
    productName: string;
    price: number;
    costPrice?: number;
    timestamp?: string;
  }
): Promise<CheckoutAnalysisResult> {
  const mId = new Types.ObjectId(merchantId);
  const capturedAt = input.timestamp ? new Date(input.timestamp) : new Date();
  const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);

  const [merchant, channelStatsAgg] = await Promise.all([
    Merchant.findById(mId).lean(),
    Transaction.aggregate<{ _id: PaymentChannel; total: number; success: number }>([
      { $match: { merchantId: mId, timestamp: { $gte: ninetyDaysAgo } } },
      {
        $group: {
          _id: '$channel',
          total: { $sum: 1 },
          success: { $sum: { $cond: [{ $eq: ['$status', 'SUCCESS'] }, 1, 0] } },
        },
      },
    ]),
  ]);

  const historicalStats: Partial<Record<PaymentChannel, HistoricalChannelStat>> = {};
  for (const row of channelStatsAgg) {
    historicalStats[row._id] = {
      total: row.total,
      success: row.success,
      successRate: row.total > 0 ? round2((row.success / row.total) * 100) : 0,
    };
  }

  const costPrice =
    typeof input.costPrice === 'number' && !Number.isNaN(input.costPrice)
      ? round2(input.costPrice)
      : null;

  const options = computeCheckoutChannelMargins({
    price: round2(input.price),
    costPrice,
    mdrRates: merchant?.mdrRates,
    historicalStats,
  });

  const best = options[0];
  const category = merchant?.category || 'Retail';
  const merchantName = merchant?.businessName || 'Merchant';

  const deterministic = buildDeterministicCheckoutNarrative({
    productName: input.productName,
    price: round2(input.price),
    costPrice,
    capturedAt,
    category,
    options,
  });

  let aiHeadline = deterministic.aiHeadline;
  let aiSummary = deterministic.aiSummary;
  let marginContextNote = deterministic.marginContextNote;
  let uncertaintyNote = deterministic.uncertaintyNote;
  let providerUsed = 'deterministic';

  try {
    const prompt = `You are VyaparIQ, an AI payment margin advisor for Indian merchants.
STRICT RULES:
1. NEVER alter or invent any INR figures, MDR percentages, or success rates. Cite only numbers from VERIFIED_OPTIONS.
2. Explain concisely which payment method gives the merchant the best profit margin for this sale and why.
3. Return ONLY valid JSON matching:
{
  "aiHeadline": "1-sentence headline under 140 chars",
  "aiSummary": "2-3 sentence analysis citing exact INR and % values",
  "marginContextNote": "note on COGS/payment margin context",
  "uncertaintyNote": "brief disclosure on assumed MDR & historical rates",
  "channelNotes": { "QR": "...", "UPI": "...", "DEBIT_CARD": "...", "WALLET": "...", "POS": "...", "CREDIT_CARD": "..." }
}

SALE_CONTEXT:
${JSON.stringify({
  merchantName,
  category,
  productName: input.productName,
  sellingPriceInr: round2(input.price),
  productCostInr: costPrice,
  capturedAtIst: capturedAt.toISOString(),
})}

VERIFIED_OPTIONS:
${JSON.stringify(
  options.map((o) => ({
    channel: o.channel,
    displayName: o.displayName,
    assumedMdrPercent: o.assumedMdrPercent,
    estimatedMdrCostInr: o.estimatedMdrCost,
    netProceedsInr: o.netProceeds,
    paymentMarginPct: o.paymentMarginPct,
    netProfitInr: o.netProfitInr,
    netProfitMarginPct: o.netProfitMarginPct,
    historicalSuccessRatePct: o.historicalSuccessRate,
    settlementDays: o.settlementDays,
    savingsVsWorstInr: o.savingsVsWorstInr,
  }))
)}`;

    const llmRes = await invokeConfiguredLlmJson(merchant?.aiSettings?.preferredProvider, prompt);
    if (llmRes) {
      const parsed = checkoutAiSchema.safeParse(llmRes.rawJson);
      if (parsed.success) {
        aiHeadline = parsed.data.aiHeadline;
        aiSummary = parsed.data.aiSummary;
        marginContextNote = parsed.data.marginContextNote;
        uncertaintyNote = parsed.data.uncertaintyNote;
        providerUsed = llmRes.providerUsed;
        for (const opt of options) {
          const note = parsed.data.channelNotes?.[opt.channel];
          if (note && note.trim().length > 5) {
            opt.aiNote = note.trim();
          }
        }
      }
    }
  } catch (err) {
    console.warn(
      '[checkout-ai] Falling back to deterministic margin analysis:',
      err instanceof Error ? err.message : 'Unknown error'
    );
  }

  return {
    productName: input.productName,
    price: round2(input.price),
    costPrice,
    capturedAt: capturedAt.toISOString(),
    merchantName,
    category,
    recommendedChannel: best.channel,
    bestOptionSavingsInr: best.savingsVsWorstInr,
    aiHeadline,
    aiSummary,
    marginContextNote,
    uncertaintyNote,
    providerUsed,
    options,
    mdrDisclaimer: MDR_ASSUMPTION_DISCLAIMER,
  };
}
