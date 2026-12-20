import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import {
  getChannelAnalytics,
  getDashboardSummary,
} from '../services/analytics/analyticsService';
import { detectRevenueLeakage } from '../services/analytics/leakageService';
import { claimMerchantReward, getMerchantRewards } from '../services/analytics/rewardsService';
import { getMerchantSegmentation } from '../services/analytics/segmentationService';
import {
  exportReportCsv,
  generateReportsBundle,
  ReportType,
} from '../services/analytics/reportService';
import { AppError } from '../utils/AppError';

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

const VALID_REPORT_TYPES = new Set<ReportType>([
  'performance',
  'channels',
  'failures',
  'mdr',
  'growth',
]);

export const getReports = asyncHandler(async (req: Request, res: Response) => {
  const { preset, startDate, endDate } = req.query as Record<string, string | undefined>;
  const data = await generateReportsBundle(req.user!.merchantId, preset, startDate, endDate);
  res.json({ success: true, data });
});

export const exportReport = asyncHandler(async (req: Request, res: Response) => {
  const { type = 'performance', preset, startDate, endDate } = req.query as Record<
    string,
    string | undefined
  >;
  if (!VALID_REPORT_TYPES.has(type as ReportType)) {
    throw new AppError('Invalid report type requested', 400, 'INVALID_REPORT_TYPE');
  }
  const csv = await exportReportCsv(
    req.user!.merchantId,
    type as ReportType,
    preset,
    startDate,
    endDate
  );
  const dateTag = new Date().toISOString().slice(0, 10);
  const presetTag = (preset || '30d').replace(/[^a-z0-9_-]/gi, '');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="pocket-${type}-report-${presetTag}-${dateTag}.csv"`
  );
  res.send(csv);
});

export const getRewards = asyncHandler(async (req: Request, res: Response) => {
  const data = await getMerchantRewards(req.user!.merchantId);
  res.json({ success: true, data });
});

export const postClaimReward = asyncHandler(async (req: Request, res: Response) => {
  const data = await claimMerchantReward(req.user!.merchantId, String(req.params.rewardId));
  res.json({ success: true, data });
});
