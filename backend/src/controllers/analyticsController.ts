import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import {
  getChannelAnalytics,
  getDashboardSummary,
} from '../services/analytics/analyticsService';
import { detectRevenueLeakage } from '../services/analytics/leakageService';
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
