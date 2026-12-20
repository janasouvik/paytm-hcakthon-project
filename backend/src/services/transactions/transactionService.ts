import { parse } from 'csv-parse/sync';
import { Types } from 'mongoose';
import { CHANNEL_META, PAYMENT_CHANNELS, PaymentChannel } from '../../config/constants';
import { Merchant } from '../../models/Merchant';
import { Transaction } from '../../models/Transaction';
import { csvRowSchema } from '../../validators/schemas';
import { AppError } from '../../utils/AppError';
import { resolveDateRange } from '../../utils/dateRange';
import { applyPercentInr, csvEscapeCell, roundInr } from '../../utils/money';

export interface TransactionQueryParams {
  merchantId: string;
  page?: number;
  limit?: number;
  channel?: string;
  status?: string;
  search?: string;
  minAmount?: number;
  maxAmount?: number;
  sortBy?: string;
  sortOrder?: string;
  preset?: string;
  startDate?: string;
  endDate?: string;
}

/**
 * Shifts any future-dated synthetic transactions into the past so newly recorded
 * real-time transactions always sort to the top of Recent Transactions.
 */
export async function normalizeFutureSimulatedTransactions(merchantId: string): Promise<void> {
  const now = new Date();
  const mId = new Types.ObjectId(merchantId);
  const futureDocs = await Transaction.find({
    merchantId: mId,
    isSimulated: true,
    timestamp: { $gt: now },
  })
    .select('_id timestamp')
    .lean();

  if (futureDocs.length === 0) return;

  const twelveHoursMs = 12 * 60 * 60 * 1000;
  await Transaction.bulkWrite(
    futureDocs.map((doc) => {
      let shifted = new Date(doc.timestamp).getTime() - twelveHoursMs;
      if (shifted > now.getTime()) {
        shifted = now.getTime() - 5 * 60 * 1000;
      }
      return {
        updateOne: {
          filter: { _id: doc._id },
          update: { $set: { timestamp: new Date(shifted) } },
        },
      };
    })
  );
}

const ALLOWED_SORT_FIELDS = new Set([
  'transactionId',
  'customerRef',
  'channel',
  'amount',
  'status',
  'timestamp',
]);

function buildTransactionFilter(params: TransactionQueryParams) {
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

  const minAmt =
    params.minAmount !== undefined && Number.isFinite(params.minAmount) ? params.minAmount : undefined;
  const maxAmt =
    params.maxAmount !== undefined && Number.isFinite(params.maxAmount) ? params.maxAmount : undefined;
  if (minAmt !== undefined || maxAmt !== undefined) {
    const amountRange: Record<string, number> = {};
    if (minAmt !== undefined) amountRange.$gte = minAmt;
    if (maxAmt !== undefined) amountRange.$lte = maxAmt;
    filter.amount = amountRange;
  }

  if (params.search && params.search.trim()) {
    const trimmed = params.search.trim();
    const rx = new RegExp(trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const matchedChannels = PAYMENT_CHANNELS.filter(
      (ch) => rx.test(ch) || rx.test(CHANNEL_META[ch].displayName)
    );
    const orClauses: Array<Record<string, unknown>> = [
      { transactionId: rx },
      { customerRef: rx },
      { failureReason: rx },
      { deviceOrGateway: rx },
      { productName: rx },
    ];
    if (matchedChannels.length > 0) {
      orClauses.push({ channel: { $in: matchedChannels } });
    }
    filter.$or = orClauses;
  }

  return { filter, range };
}

function resolveSort(sortBy?: string, sortOrder?: string): Record<string, 1 | -1> {
  const field = sortBy && ALLOWED_SORT_FIELDS.has(sortBy) ? sortBy : 'timestamp';
  const dir: 1 | -1 = sortOrder === 'asc' ? 1 : -1;
  return field === 'timestamp' ? { timestamp: dir, createdAt: dir } : { [field]: dir, timestamp: -1 };
}

export async function listTransactions(params: TransactionQueryParams) {
  await normalizeFutureSimulatedTransactions(params.merchantId);

  const page = Math.max(1, Number(params.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(params.limit) || 20));
  const { filter, range } = buildTransactionFilter(params);
  const sort = resolveSort(params.sortBy, params.sortOrder);

  const [items, total] = await Promise.all([
    Transaction.find(filter)
      .sort(sort)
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
      preset: range.preset,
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
    const mdrAmount = isSuccess ? applyPercentInr(parsed.data.amount, mdrRate) : 0;
    const refundAmt = isRefunded ? roundInr(parsed.data.refundAmount || parsed.data.amount) : 0;
    const netAmount = isSuccess
      ? roundInr(parsed.data.amount - mdrAmount)
      : isRefunded
        ? roundInr(Math.max(0, parsed.data.amount - refundAmt))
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

export async function exportTransactionsCsv(
  merchantIdOrParams: string | TransactionQueryParams,
  preset?: string
) {
  const params: TransactionQueryParams =
    typeof merchantIdOrParams === 'string'
      ? { merchantId: merchantIdOrParams, preset: preset || '90d' }
      : merchantIdOrParams;

  const { filter } = buildTransactionFilter(params);
  const sort = resolveSort(params.sortBy, params.sortOrder);

  const rows = await Transaction.find(filter)
    .sort(sort)
    .limit(50_000)
    .lean();

  const header = [
    'transactionId',
    'timestamp',
    'channel',
    'amount',
    'status',
    'failureReason',
    'customerRef',
    'deviceOrGateway',
    'latencyMs',
    'refundAmount',
    'mdrRateApplied',
    'estimatedMdrAmount',
    'netAmount',
    'isSimulated',
  ].join(',');

  const lines = rows.map((r) =>
    [
      csvEscapeCell(r.transactionId),
      csvEscapeCell(new Date(r.timestamp).toISOString()),
      csvEscapeCell(r.channel),
      csvEscapeCell(r.amount),
      csvEscapeCell(r.status),
      csvEscapeCell(r.failureReason || ''),
      csvEscapeCell(r.customerRef),
      csvEscapeCell(r.deviceOrGateway || ''),
      csvEscapeCell(r.latencyMs ?? 0),
      csvEscapeCell(r.refundAmount ?? 0),
      csvEscapeCell(r.mdrRateApplied ?? 0),
      csvEscapeCell(r.estimatedMdrAmount ?? 0),
      csvEscapeCell(r.netAmount ?? 0),
      csvEscapeCell(Boolean(r.isSimulated)),
    ].join(',')
  );

  return [header, ...lines].join('\n');
}

/**
 * Records a merchant-confirmed sale from Smart Checkout into the Transaction ledger.
 */
export async function recordCheckoutTransaction(
  merchantId: string,
  input: {
    productName: string;
    price: number;
    costPrice?: number;
    channel: PaymentChannel;
    status?: 'SUCCESS' | 'FAILED';
    customerRef?: string;
    timestamp?: string;
  }
) {
  const mId = new Types.ObjectId(merchantId);
  const merchant = await Merchant.findById(mId).lean();
  const mdrRate =
    merchant?.mdrRates?.[input.channel] ?? CHANNEL_META[input.channel].defaultAssumedMdrPercent;

  const status = input.status || 'SUCCESS';
  const amount = Math.round((input.price + Number.EPSILON) * 100) / 100;
  const estimatedMdrAmount =
    status === 'SUCCESS'
      ? Math.round(((amount * mdrRate) / 100 + Number.EPSILON) * 100) / 100
      : 0;
  const netAmount =
    status === 'SUCCESS'
      ? Math.round((amount - estimatedMdrAmount + Number.EPSILON) * 100) / 100
      : 0;

  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  const transactionId = `TXN_CHK_${Date.now().toString(36).toUpperCase()}_${suffix}`;
  const timestamp = input.timestamp ? new Date(input.timestamp) : new Date();

  await normalizeFutureSimulatedTransactions(merchantId);

  const doc = await Transaction.create({
    merchantId: mId,
    transactionId,
    timestamp,
    channel: input.channel,
    amount,
    status,
    failureReason: status === 'FAILED' ? 'MERCHANT_RECORDED_DECLINE' : undefined,
    customerRef: input.customerRef?.trim() || `WALKIN_${suffix}`,
    deviceOrGateway: 'Smart Checkout AI',
    latencyMs: input.channel === 'UPI' || input.channel === 'QR' ? 240 : 520,
    refundAmount: 0,
    mdrRateApplied: mdrRate,
    estimatedMdrAmount,
    netAmount,
    productName: input.productName.trim(),
    costPrice: typeof input.costPrice === 'number' ? input.costPrice : undefined,
    isSimulated: false,
  });

  return doc.toObject();
}
