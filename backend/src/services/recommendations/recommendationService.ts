import { Types } from 'mongoose';
import { Campaign } from '../../models/Campaign';
import { GrowthAction, GrowthActionStatus } from '../../models/GrowthAction';
import { ImpactRecord } from '../../models/ImpactRecord';
import { Recommendation, RecommendationStatus } from '../../models/Recommendation';
import { AppError } from '../../utils/AppError';
import { getDashboardSummary } from '../analytics/analyticsService';
import {
  buildFactPacket,
  generateDeterministicRecommendations,
} from '../ai/deterministicAdvisor';

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export async function listRecommendations(merchantId: string) {
  return Recommendation.find({ merchantId: new Types.ObjectId(merchantId) })
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();
}

export async function refreshRecommendations(merchantId: string, preset = '30d') {
  const facts = await buildFactPacket(merchantId, preset);
  const drafts = generateDeterministicRecommendations(facts);

  // Replace stale OPEN deterministic recommendations to prevent duplicates
  await Recommendation.deleteMany({
    merchantId: new Types.ObjectId(merchantId),
    status: 'OPEN',
    source: 'DETERMINISTIC_ENGINE',
  });

  const created = await Recommendation.insertMany(
    drafts.map((d) => ({
      merchantId: new Types.ObjectId(merchantId),
      title: d.title,
      problemIdentified: d.problemIdentified,
      supportingEvidence: d.supportingEvidence,
      rootCauseHypothesis: d.rootCauseHypothesis,
      recommendedAction: d.recommendedAction,
      targetChannel: d.targetChannel,
      estimatedImpact: d.estimatedImpact,
      confidenceLevel: d.confidenceLevel,
      priority: d.priority,
      approvalRequired: d.approvalRequired,
      uncertaintyNotes: d.uncertaintyNotes,
      status: 'OPEN',
      source: 'DETERMINISTIC_ENGINE',
    }))
  );

  return created;
}

export async function updateRecommendationStatus(
  merchantId: string,
  recommendationId: string,
  input: {
    status: Exclude<RecommendationStatus, 'CONVERTED'>;
    notes?: string;
  }
) {
  const rec = await Recommendation.findOne({
    _id: recommendationId,
    merchantId: new Types.ObjectId(merchantId),
  });

  if (!rec) {
    throw new AppError('Recommendation not found', 404, 'NOT_FOUND');
  }

  rec.status = input.status;
  if (input.notes !== undefined) {
    rec.reviewNotes = input.notes;
  }
  rec.reviewedAt = new Date();
  await rec.save();

  return rec;
}

export async function listGrowthActions(merchantId: string, status?: string) {
  const filter: Record<string, unknown> = { merchantId: new Types.ObjectId(merchantId) };
  if (status && status !== 'ALL') {
    filter.status = status;
  }
  return GrowthAction.find(filter).sort({ createdAt: -1 }).lean();
}

export async function createGrowthAction(
  merchantId: string,
  input: {
    recommendationId?: string;
    title: string;
    actionType:
      | 'IMPROVE_ACCEPTANCE'
      | 'REVIEW_CHANNEL'
      | 'LAUNCH_PROMOTION'
      | 'REENGAGE_CUSTOMERS'
      | 'INVESTIGATE_FAILURES'
      | 'OPTIMIZE_MIX';
    description: string;
    targetChannel: string;
    expectedImpactSummary?: string;
    estimatedMonthlyGainInr?: number;
    estimatedSuccessLiftPct?: number;
  }
) {
  const action = await GrowthAction.create({
    merchantId: new Types.ObjectId(merchantId),
    recommendationId: input.recommendationId
      ? new Types.ObjectId(input.recommendationId)
      : undefined,
    title: input.title,
    actionType: input.actionType,
    description: input.description,
    targetChannel: input.targetChannel,
    expectedImpactSummary:
      input.expectedImpactSummary || 'Simulated acceptance & payment-mix optimization',
    estimatedMonthlyGainInr: input.estimatedMonthlyGainInr || 0,
    estimatedSuccessLiftPct: input.estimatedSuccessLiftPct || 0,
    status: 'PENDING_REVIEW',
    isSimulated: true,
  });

  if (input.recommendationId) {
    await Recommendation.updateOne(
      { _id: input.recommendationId, merchantId: new Types.ObjectId(merchantId) },
      { $set: { status: 'CONVERTED' } }
    );
  }

  return action;
}

export async function updateGrowthActionStatus(
  merchantId: string,
  actionId: string,
  input: {
    status: Exclude<GrowthActionStatus, 'PENDING_REVIEW'>;
    scheduledFor?: string;
    notes?: string;
  }
) {
  const action = await GrowthAction.findOne({
    _id: actionId,
    merchantId: new Types.ObjectId(merchantId),
  });

  if (!action) {
    throw new AppError('Growth action not found', 404, 'NOT_FOUND');
  }

  action.status = input.status;
  if (input.notes) {
    action.executionNotes = input.notes;
  }

  if (input.status === 'APPROVED') {
    action.approvedAt = new Date();
  } else if (input.status === 'SCHEDULED') {
    action.scheduledFor = input.scheduledFor
      ? new Date(input.scheduledFor)
      : new Date(Date.now() + 24 * 60 * 60 * 1000);
  }

  let impactRecord = null;

  if (input.status === 'EXECUTED_SIMULATED') {
    if (!action.approvedAt) {
      action.approvedAt = new Date();
    }
    action.executedAt = new Date();
    action.executionNotes =
      input.notes ||
      'Executed via simulated VyaparIQ prototype workflow. No live payment gateway or settlement mutation occurred.';

    // Compute baseline snapshot strictly from MongoDB dashboard analytics
    const dash = await getDashboardSummary(merchantId, '30d');
    const baselineSuccess = dash.kpis.paymentSuccessRate;
    const baselineGtv = dash.kpis.totalTransactionValue;
    const baselineMdr = dash.kpis.estimatedPaymentCosts;
    const baselineNet = dash.kpis.netProceeds;
    const baselineTx = dash.kpis.totalTransactions;

    const liftPct = action.estimatedSuccessLiftPct > 0 ? action.estimatedSuccessLiftPct : 2.4;
    const postSuccess = round2(Math.min(99.2, baselineSuccess + liftPct));
    const gtvLift =
      action.estimatedMonthlyGainInr > 0
        ? action.estimatedMonthlyGainInr
        : round2(baselineGtv * (liftPct / 100));
    const mdrSavings =
      action.actionType === 'OPTIMIZE_MIX' || action.actionType === 'LAUNCH_PROMOTION'
        ? round2(baselineMdr * 0.14)
        : round2(baselineMdr * 0.04);

    const currentGtv = round2(baselineGtv + gtvLift);
    const currentMdr = round2(Math.max(0, baselineMdr - mdrSavings));
    const currentNet = round2(currentGtv - dash.kpis.refundTotal - currentMdr);

    const existingImpact = await ImpactRecord.findOne({
      merchantId: new Types.ObjectId(merchantId),
      growthActionId: action._id,
    });

    if (!existingImpact) {
      impactRecord = await ImpactRecord.create({
        merchantId: new Types.ObjectId(merchantId),
        growthActionId: action._id,
        actionTitle: action.title,
        targetChannel: action.targetChannel,
        baselinePeriod: 'Pre-Action 30D Baseline (Observed DB)',
        postPeriod: 'Post-Action Simulated Projection',
        baselineMetrics: {
          successRate: baselineSuccess,
          gtv: baselineGtv,
          mdrCost: baselineMdr,
          netProceeds: baselineNet,
          txCount: baselineTx,
        },
        currentMetrics: {
          successRate: postSuccess,
          gtv: currentGtv,
          mdrCost: currentMdr,
          netProceeds: currentNet,
          txCount: baselineTx + Math.round(baselineTx * (liftPct / 100)),
        },
        deltas: {
          successRateDeltaPct: round2(postSuccess - baselineSuccess),
          gtvDeltaInr: round2(currentGtv - baselineGtv),
          estimatedCostSavingsInr: mdrSavings,
          netProceedsDeltaInr: round2(currentNet - baselineNet),
        },
        attributionNotes:
          'Simulated impact evaluation anchored to actual 30-day MongoDB baseline. Requires live post-rollout transactions for causal confirmation.',
        isSimulated: true,
      });

      if (
        action.actionType === 'LAUNCH_PROMOTION' ||
        action.actionType === 'REENGAGE_CUSTOMERS' ||
        action.actionType === 'OPTIMIZE_MIX'
      ) {
        await Campaign.create({
          merchantId: new Types.ObjectId(merchantId),
          growthActionId: action._id,
          name: action.title,
          channel: action.targetChannel,
          targetSegment: 'High-Intent Card / Retry Customers',
          incentiveType: 'Simulated UPI / QR Conversion Nudge',
          budgetInr: 4500,
          impressions: 620,
          conversions: Math.max(12, Math.round(baselineTx * 0.06)),
          incrementalGtvInr: gtvLift,
          status: 'ACTIVE_SIMULATED',
          isSimulated: true,
        });
      }
    } else {
      impactRecord = existingImpact;
    }
  }

  await action.save();
  return { action, impactRecord };
}

export async function getImpactOverview(merchantId: string) {
  const mId = new Types.ObjectId(merchantId);
  const [records, campaigns, actions] = await Promise.all([
    ImpactRecord.find({ merchantId: mId }).sort({ createdAt: -1 }).lean(),
    Campaign.find({ merchantId: mId }).sort({ createdAt: -1 }).lean(),
    GrowthAction.find({ merchantId: mId }).sort({ createdAt: -1 }).lean(),
  ]);

  const summary = {
    actionsTracked: records.length,
    totalApprovedOrExecuted: actions.filter(
      (a) => a.status === 'APPROVED' || a.status === 'EXECUTED_SIMULATED'
    ).length,
    avgSuccessRateDeltaPct:
      records.length > 0
        ? round2(
            records.reduce((s, r) => s + r.deltas.successRateDeltaPct, 0) / records.length
          )
        : 0,
    totalGtvDeltaInr: round2(records.reduce((s, r) => s + r.deltas.gtvDeltaInr, 0)),
    totalEstimatedCostSavingsInr: round2(
      records.reduce((s, r) => s + r.deltas.estimatedCostSavingsInr, 0)
    ),
    totalNetProceedsDeltaInr: round2(
      records.reduce((s, r) => s + r.deltas.netProceedsDeltaInr, 0)
    ),
  };

  return {
    summary,
    records,
    campaigns,
    attributionDisclaimer:
      'Impact records compare verified MongoDB baseline periods against simulated post-action outcomes. VyaparIQ never attributes improvement without underlying baseline data.',
  };
}
