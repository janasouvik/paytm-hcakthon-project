import { Request, Response } from 'express';
import { Types } from 'mongoose';
import { AIConversation } from '../models/AIConversation';
import { Recommendation } from '../models/Recommendation';
import { runGroundedAiAdvisor } from '../services/ai/llmProvider';
import {
  listRecommendations,
  refreshRecommendations,
} from '../services/recommendations/recommendationService';
import { asyncHandler } from '../utils/asyncHandler';
import { aiAskSchema } from '../validators/schemas';

export const getConversations = asyncHandler(async (req: Request, res: Response) => {
  const conversations = await AIConversation.find({
    merchantId: new Types.ObjectId(req.user!.merchantId),
  })
    .sort({ updatedAt: -1 })
    .limit(15)
    .lean();

  res.json({ success: true, data: conversations });
});

export const askAdvisor = asyncHandler(async (req: Request, res: Response) => {
  const input = aiAskSchema.parse(req.body);
  const merchantId = req.user!.merchantId;

  const result = await runGroundedAiAdvisor(
    merchantId,
    input.question,
    input.preset,
    input.startDate,
    input.endDate
  );

  let conversation = input.conversationId
    ? await AIConversation.findOne({
        _id: input.conversationId,
        merchantId: new Types.ObjectId(merchantId),
      })
    : null;

  if (!conversation) {
    conversation = await AIConversation.create({
      merchantId: new Types.ObjectId(merchantId),
      userId: new Types.ObjectId(req.user!.userId),
      title: input.question.slice(0, 64),
      messages: [],
    });
  }

  conversation.messages.push(
    {
      role: 'user',
      content: input.question,
      createdAt: new Date(),
    },
    {
      role: 'assistant',
      content: result.answerSummary,
      keyFindings: result.keyFindings,
      structuredRecommendations: result.recommendations,
      uncertaintyAndLimitations: result.uncertaintyAndLimitations,
      providerUsed: result.providerUsed,
      createdAt: new Date(),
    }
  );
  await conversation.save();

  // Persist top AI recommendations if none identical exist recently
  if (result.recommendations.length > 0) {
    await Recommendation.insertMany(
      result.recommendations.slice(0, 2).map((r) => ({
        merchantId: new Types.ObjectId(merchantId),
        ...r,
        status: 'OPEN',
        source: result.providerUsed === 'deterministic' ? 'DETERMINISTIC_ENGINE' : 'AI_LLM',
      }))
    );
  }

  res.json({
    success: true,
    data: {
      conversationId: conversation._id,
      reply: result.answerSummary,
      keyFindings: result.keyFindings,
      recommendations: result.recommendations,
      uncertaintyAndLimitations: result.uncertaintyAndLimitations,
      providerUsed: result.providerUsed,
      analyticsContext: {
        periodLabel: result.factPacket.periodLabel,
        overallSuccessRate: result.factPacket.overallSuccessRate,
        grossTransactionValueInr: result.factPacket.grossTransactionValueInr,
        netProceedsInr: result.factPacket.netProceedsInr,
        estimatedMdrCostInr: result.factPacket.estimatedMdrCostInr,
      },
    },
  });
});

export const getRecommendations = asyncHandler(async (req: Request, res: Response) => {
  const recs = await listRecommendations(req.user!.merchantId);
  res.json({ success: true, data: recs });
});

export const postRefreshRecommendations = asyncHandler(async (req: Request, res: Response) => {
  const preset = (req.body?.preset as string) || '30d';
  const recs = await refreshRecommendations(req.user!.merchantId, preset);
  res.json({ success: true, data: recs });
});
