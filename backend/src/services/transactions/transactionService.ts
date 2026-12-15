import { parse } from 'csv-parse/sync';
import { Types } from 'mongoose';
import { CHANNEL_META, PAYMENT_CHANNELS, PaymentChannel } from '../../config/constants';
import { Merchant } from '../../models/Merchant';
import { Transaction } from '../../models/Transaction';
import { csvRowSchema } from '../../validators/schemas';
import { AppError } from '../../utils/AppError';
import { resolveDateRange } from '../../utils/dateRange';

export interface TransactionQueryParams {
  merchantId: string;
  page?: number;
  limit?: number;
  channel?: string;
  status?: string;
  search?: string;
  preset?: string;
  startDate?: string;
  endDate?: string;
}

export async function listTransactions(params: TransactionQueryParams) {
  const page = Math.max(1, Number(params.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(params.limit) || 20));
  const range = resolveDateRange(params.preset || '90d', params.startDate, params.endDate);

  const filter: Record<string, unknown> = {
    merchantId: new Types.ObjectId(params.merchantId),
    timestamp: { $gte: range.startDate, $lte: range.endDate },
  };

  if (params.channel && PAYMENT_CHANNELS.includes(params.channel as PaymentChannel)) {
    filter.channel = params.channel;
  }
  if (params.status && ['SUCCESS', 'FAILED', 'REFUNDED'].includes(params.status)) {
    filter.status = params.status;
  }
  if (params.search && params.search.trim()) {
    const rx = new RegExp(params.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ transactionId: rx }, { customerRef: rx }, { failureReason: rx }];
  }

  const [items, total] = await Promise.all([
    Transaction.find(filter)
      .sort({ timestamp: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Transaction.countDocuments(filter),
  ]);

  return {
    items,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getTransactionById(merchantId: string, id: string) {
  const tx = await Transaction.findOne({
    _id: id,
    merchantId: new Types.ObjectId(merchantId),
  }).lean();
  if (!tx) {
    throw new AppError('Transaction not found', 404, 'NOT_FOUND');
  }
  return tx;
}

const HEADER_ALIASES: Record<string, string[]> = {
  transactionId: ['transactionid', 'txn_id', 'txnid', 'id', 'order_id', 'reference'],
  timestamp: ['timestamp', 'date', 'created_at', 'txn_date', 'time'],
  channel: ['channel', 'payment_channel', 'method', 'payment_method', 'mode'],
  amount: ['amount', 'amt', 'value', 'gross_amount', 'total'],
  status: ['status', 'txn_status', 'state', 'result'],
  failureReason: ['failurereason', 'failure_reason', 'reason', 'error', 'error_message'],
  customerRef: ['customerref', 'customer_ref', 'customer_id', 'customer', 'phone'],
  deviceOrGateway: ['deviceorgateway', 'gateway', 'device', 'terminal'],
  refundAmount: ['refundamount', 'refund_amount', 'refund'],
};

export function previewCsvBuffer(buffer: Buffer) {
  const rawText = buffer.toString('utf8');
  if (!rawText.trim()) {
    throw new AppError('Uploaded CSV file is empty', 400, 'EMPTY_CSV');
  }

  const records = parse(rawText, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  }) as Record<string, string>[];

  if (records.length === 0) {
    throw new AppError('CSV contains headers but no transaction rows', 400, 'NO_ROWS');
  }

  const headers = Object.keys(records[0]);
  const suggestedMapping: Record<string, string> = {};

  for (const [targetField, aliases] of Object.entries(HEADER_ALIASES)) {
    const matched = headers.find((h) => aliases.includes(h.toLowerCase().replace(/\s+/g, '_')));
    if (matched) {
      suggestedMapping[targetField] = matched;
    }
  }

  return {
    headers,
    totalRows: records.length,
    sampleRows: records.slice(0, 8),
    suggestedMapping,
  };
}

function normalizeChannel(raw: string): string {
  const upper = raw.trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (upper === 'UPI_INTENT' || upper === 'PAYTM_UPI') return 'UPI';
  if (upper === 'DYNAMIC_QR' || upper === 'STATIC_QR' || upper === 'QR_CODE') return 'QR';
  if (upper === 'DEBIT' || upper === 'DC') return 'DEBIT_CARD';
  if (upper === 'CREDIT' || upper === 'CC') return 'CREDIT_CARD';
  if (upper === 'PAYTM_WALLET' || upper === 'WALLETS') return 'WALLET';
  if (upper === 'POS_TERMINAL' || upper === 'EDC') return 'POS';
  return upper;
}

function normalizeStatus(raw: string): string {
  const upper = raw.trim().toUpperCase();
  if (upper === 'SUCCEEDED' || upper === 'COMPLETED' || upper === 'CAPTURED') return 'SUCCESS';
  if (upper === 'FAIL' || upper === 'DECLINED' || upper === 'ERROR' || upper === 'TIMEOUT') return 'FAILED';
  if (upper === 'REFUND') return 'REFUNDED';
  return upper;
}

export async function commitCsvBuffer(
  merchantId: string,
  buffer: Buffer,
  mapping: Record<string, string>
) {
  const merchant = await Merchant.findById(merchantId).lean();
  if (!merchant) {
    throw new AppError('Merchant not found', 404, 'NOT_FOUND');
  }

  const rawText = buffer.toString('utf8');
  const records = parse(rawText, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  }) as Record<string, string>[];

  if (records.length > 5000) {
    throw new AppError('Maximum 5,000 rows per CSV import in prototype mode', 400, 'CSV_TOO_LARGE');
  }

  const validDocs: Array<Record<string, unknown>> = [];
  const errors: Array<{ row: number; message: string }> = [];
  const seenIds = new Set<string>();
  const batchId = `CSV_${Date.now()}`;

  records.forEach((rec, index) => {
    const rowNumber = index + 2; // 1-based + header row
    const mapped = {
      transactionId: mapping.transactionId ? rec[mapping.transactionId] : rec.transactionId,
      timestamp: mapping.timestamp ? rec[mapping.timestamp] : rec.timestamp,
      channel: normalizeChannel(
        String(mapping.channel ? rec[mapping.channel] || '' : rec.channel || '')
      ),
      amount: mapping.amount ? rec[mapping.amount] : rec.amount,
      status: normalizeStatus(
        String(mapping.status ? rec[mapping.status] || '' : rec.status || '')
      ),
      failureReason: mapping.failureReason ? rec[mapping.failureReason] : rec.failureReason,
      customerRef: mapping.customerRef ? rec[mapping.customerRef] || 'CUST_CSV' : 'CUST_CSV',
      deviceOrGateway: mapping.deviceOrGateway
        ? rec[mapping.deviceOrGateway] || 'CSV Upload'
        : 'CSV Upload',
      refundAmount: mapping.refundAmount ? rec[mapping.refundAmount] || 0 : 0,
    };

    const parsed = csvRowSchema.safeParse(mapped);
    if (!parsed.success) {
      errors.push({
        row: rowNumber,
        message: parsed.error.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join('; '),
      });
      return;
    }

    if (seenIds.has(parsed.data.transactionId)) {
      errors.push({
        row: rowNumber,
        message: `Duplicate transactionId "${parsed.data.transactionId}" inside CSV file`,
      });
      return;
    }
    seenIds.add(parsed.data.transactionId);

    const channel = parsed.data.channel;
    const mdrRate =
      merchant.mdrRates?.[channel] ?? CHANNEL_META[channel].defaultAssumedMdrPercent;
    const isSuccess = parsed.data.status === 'SUCCESS';
    const isRefunded = parsed.data.status === 'REFUNDED';
    const mdrAmount = isSuccess ? Number(((parsed.data.amount * mdrRate) / 100).toFixed(2)) : 0;
    const refundAmt = isRefunded ? parsed.data.refundAmount || parsed.data.amount : 0;
    const netAmount = isSuccess
      ? Number((parsed.data.amount - mdrAmount).toFixed(2))
      : isRefunded
        ? Number((parsed.data.amount - refundAmt).toFixed(2))
        : 0;

    validDocs.push({
      merchantId: new Types.ObjectId(merchantId),
      transactionId: parsed.data.transactionId,
      timestamp: parsed.data.timestamp,
      channel,
      amount: parsed.data.amount,
      status: parsed.data.status,
      failureReason: parsed.data.failureReason || undefined,
      customerRef: parsed.data.customerRef,
      deviceOrGateway: parsed.data.deviceOrGateway,
      latencyMs: 380,
      refundAmount: refundAmt,
      mdrRateApplied: mdrRate,
      estimatedMdrAmount: mdrAmount,
      netAmount,
      isSimulated: false,
      batchId,
    });
  });

  if (validDocs.length === 0) {
    return {
      insertedCount: 0,
      duplicateCount: 0,
      invalidCount: errors.length,
      errors: errors.slice(0, 50),
    };
  }

  const candidateIds = validDocs.map((d) => d.transactionId as string);
  const existing = await Transaction.find({
    merchantId: new Types.ObjectId(merchantId),
    transactionId: { $in: candidateIds },
  })
    .select('transactionId')
    .lean();

  const existingSet = new Set(existing.map((e) => e.transactionId));
  const toInsert = validDocs.filter((d) => !existingSet.has(d.transactionId as string));
  const duplicateCount = validDocs.length - toInsert.length;

  if (toInsert.length > 0) {
    await Transaction.insertMany(toInsert, { ordered: false });
  }

  return {
    insertedCount: toInsert.length,
    duplicateCount,
    invalidCount: errors.length,
    errors: errors.slice(0, 50),
    batchId,
  };
}

export async function exportTransactionsCsv(merchantId: string, preset?: string) {
  const range = resolveDateRange(preset || '90d');
  const rows = await Transaction.find({
    merchantId: new Types.ObjectId(merchantId),
    timestamp: { $gte: range.startDate, $lte: range.endDate },
  })
    .sort({ timestamp: -1 })
    .limit(5000)
    .lean();

  const header =
    'transactionId,timestamp,channel,amount,status,failureReason,customerRef,mdrRateApplied,estimatedMdrAmount,netAmount\n';
  const lines = rows.map((r) =>
    [
      r.transactionId,
      new Date(r.timestamp).toISOString(),
      r.channel,
      r.amount,
      r.status,
      `"${(r.failureReason || '').replace(/"/g, '""')}"`,
      r.customerRef,
      r.mdrRateApplied,
      r.estimatedMdrAmount,
      r.netAmount,
    ].join(',')
  );

  return header + lines.join('\n');
}
