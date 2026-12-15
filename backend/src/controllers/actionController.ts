import { Request, Response } from 'express';
import {
  createGrowthAction,
  getImpactOverview,
  listGrowthActions,
  updateGrowthActionStatus,
} from '../services/recommendations/recommendationService';
import { asyncHandler } from '../utils/asyncHandler';
import { createActionSchema, updateActionStatusSchema } from '../validators/schemas';

export const getActions = asyncHandler(async (req: Request, res: Response) => {
  const status = req.query.status as string | undefined;
  const actions = await listGrowthActions(req.user!.merchantId, status);
  res.json({ success: true, data: actions });
});

export const postAction = asyncHandler(async (req: Request, res: Response) => {
  const input = createActionSchema.parse(req.body);
  const action = await createGrowthAction(req.user!.merchantId, input);
  res.status(201).json({ success: true, data: action });
});

export const patchActionStatus = asyncHandler(async (req: Request, res: Response) => {
  const input = updateActionStatusSchema.parse(req.body);
  const result = await updateGrowthActionStatus(req.user!.merchantId, String(req.params.id), input);
  res.json({ success: true, data: result });
});

export const getImpact = asyncHandler(async (req: Request, res: Response) => {
  const data = await getImpactOverview(req.user!.merchantId);
  res.json({ success: true, data });
});
