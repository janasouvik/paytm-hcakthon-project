import { Request, Response } from 'express';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { analyzeCheckoutPaymentOptions } from '../services/ai/checkoutAdvisorService';
import {
  commitCsvBuffer,
  exportTransactionsCsv,
  getTransactionById,
  listTransactions,
  previewCsvBuffer,
  recordCheckoutTransaction,
} from '../services/transactions/transactionService';
import { checkoutAnalyzeSchema, checkoutRecordSchema } from '../validators/schemas';

export const getTransactions = asyncHandler(async (req: Request, res: Response) => {
  const q = req.query as Record<string, string | undefined>;
  const result = await listTransactions({
    merchantId: req.user!.merchantId,
    page: q.page ? Number(q.page) : 1,
    limit: q.limit ? Number(q.limit) : 20,
    channel: q.channel,
    status: q.status,
    search: q.search,
    preset: q.preset,
    startDate: q.startDate,
    endDate: q.endDate,
  });

  res.json({ success: true, data: result.items, meta: result.meta });
});

export const getTransactionDetail = asyncHandler(async (req: Request, res: Response) => {
  const tx = await getTransactionById(req.user!.merchantId, String(req.params.id));
  res.json({ success: true, data: tx });
});

export const previewCsvImport = asyncHandler(async (req: Request, res: Response) => {
  if (!req.file) {
    throw new AppError('CSV file is required', 400, 'FILE_REQUIRED');
  }
  const preview = previewCsvBuffer(req.file.buffer);
  res.json({ success: true, data: preview });
});

export const commitCsvImport = asyncHandler(async (req: Request, res: Response) => {
  if (!req.file) {
    throw new AppError('CSV file is required', 400, 'FILE_REQUIRED');
  }
  let mapping: Record<string, string> = {};
  if (req.body.mapping) {
    try {
      mapping =
        typeof req.body.mapping === 'string'
          ? JSON.parse(req.body.mapping)
          : req.body.mapping;
    } catch {
      throw new AppError('Invalid column mapping JSON', 400, 'INVALID_MAPPING');
    }
  }

  const result = await commitCsvBuffer(req.user!.merchantId, req.file.buffer, mapping);
  res.status(201).json({ success: true, data: result });
});

export const exportTransactions = asyncHandler(async (req: Request, res: Response) => {
  const { preset } = req.query as Record<string, string | undefined>;
  const csv = await exportTransactionsCsv(req.user!.merchantId, preset);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="vyapariq-transactions.csv"');
  res.send(csv);
});

export const postAnalyzeCheckout = asyncHandler(async (req: Request, res: Response) => {
  const input = checkoutAnalyzeSchema.parse(req.body);
  const analysis = await analyzeCheckoutPaymentOptions(req.user!.merchantId, input);
  res.json({ success: true, data: analysis });
});

export const postRecordCheckout = asyncHandler(async (req: Request, res: Response) => {
  const input = checkoutRecordSchema.parse(req.body);
  const transaction = await recordCheckoutTransaction(req.user!.merchantId, input);
  res.status(201).json({ success: true, data: transaction });
});
