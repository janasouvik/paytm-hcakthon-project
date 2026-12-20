import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import {
  getChannelAnalytics,
  getDashboardSummary,
} from '../services/analytics/analyticsService';
import { detectRevenueLeakage } from '../services/analytics/leakageService';
import { claimMerchantReward, getMerchantRewards } from '../services/analytics/rewardsService';
import { getMerchantSegmentation } from '../services/analytics/segmentationService';

export const getDashboard = asyncHandler(async (req: Request, res: Response) => {
  const { preset, startDate, endDate } = req.query as Record<string, string | undefined>;
  const data = await getDashboardSummary(req.user!.merchantId, preset, startDate, endDate);
  res.json({ success: true, data });
});

export const getChannels = asyncHandler(async (req: Request, res: Response) => {
  const { preset, startDate, endDate } = req.query as Record<string, string | undefined>;
  const data = await getChannelAnalytics(req.user!.merchantId, preset, startDate, endDate);
  res.json({ success: true, data });
});

export const getLeakage = asyncHandler(async (req: Request, res: Response) => {
  const { preset, startDate, endDate } = req.query as Record<string, string | undefined>;
  const data = await detectRevenueLeakage(req.user!.merchantId, preset, startDate, endDate);
  res.json({ success: true, data });
});

export const getSegments = asyncHandler(async (req: Request, res: Response) => {
  const data = await getMerchantSegmentation(req.user!.merchantId);
  res.json({ success: true, data });
});

export const getRewards = asyncHandler(async (req: Request, res: Response) => {
  const data = await getMerchantRewards(req.user!.merchantId);
  res.json({ success: true, data });
});

export const postClaimReward = asyncHandler(async (req: Request, res: Response) => {
  const data = await claimMerchantReward(req.user!.merchantId, String(req.params.rewardId));
  res.json({ success: true, data });
});
