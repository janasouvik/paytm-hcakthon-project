import { Request, Response } from 'express';
import {
  getSimulatorBaseline,
  runWhatIfSimulation,
} from '../services/simulation/simulatorService';
import { asyncHandler } from '../utils/asyncHandler';
import { simulatorRunSchema } from '../validators/schemas';

export const getBaseline = asyncHandler(async (req: Request, res: Response) => {
  const { preset, startDate, endDate } = req.query as Record<string, string | undefined>;
  const data = await getSimulatorBaseline(req.user!.merchantId, preset, startDate, endDate);
  res.json({ success: true, data });
});

export const runSimulation = asyncHandler(async (req: Request, res: Response) => {
  const input = simulatorRunSchema.parse(req.body);
  const data = await runWhatIfSimulation(req.user!.merchantId, input);
  res.json({ success: true, data });
});
