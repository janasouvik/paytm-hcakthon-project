import crypto from 'crypto';
import { Types } from 'mongoose';
import { CHANNEL_META, PaymentChannel } from '../../config/constants';
import { CheckoutOrder } from '../../models/CheckoutOrder';
import { Merchant } from '../../models/Merchant';
import { Transaction } from '../../models/Transaction';
import { AppError } from '../../utils/AppError';
import { applyPercentInr, roundInr } from '../../utils/money';
import { normalizeFutureSimulatedTransactions } from './transactionService';

export const GATEWAY_PROCESSING_MS = 6000;

const CHANNEL_FAILURE_REASONS: Record<PaymentChannel, string> = {
  UPI: 'NPCI_TIMEOUT — UPI switch timed out waiting for PSP confirmation.',
  QR: 'QR_AUTH_TIMEOUT — Dynamic QR payment confirmation timed out before settlement.',
  DEBIT_CARD: 'ISSUER_DECLINE — Issuing bank declined debit card 3DS verification.',
  CREDIT_CARD: '3DS_TIMEOUT — Card authentication timed out before issuer confirmation.',
  WALLET: 'WALLET_SESSION_EXPIRED — Wallet authorization session expired before debit.',
  POS: 'TERMINAL_SYNC_TIMEOUT — Card terminal switch failed to confirm within timeout.',
};

function generateId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36).toUpperCase()}_${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export async function createCheckoutOrder(
  merchantId: string,
  input: {
    productName: string;
    price: number;
    costPrice?: number;
    channel: PaymentChannel;
    customerRef?: string;
    simulatedOutcome?: 'SUCCESS' | 'FAILED';
  }
) {
  const mId = new Types.ObjectId(merchantId);
  const merchant = await Merchant.findById(mId).lean();
  if (!merchant) {
    throw new AppError('Merchant workspace not found', 404, 'NOT_FOUND');
  }

  const mdrRate =
    merchant.mdrRates?.[input.channel] ?? CHANNEL_META[input.channel].defaultAssumedMdrPercent;
  const amount = roundInr(input.price);
  const estimatedMdrAmount = applyPercentInr(amount, mdrRate);
  const netAmount = roundInr(Math.max(0, amount - estimatedMdrAmount));
  const orderId = generateId('ORD');

  const order = await CheckoutOrder.create({
    merchantId: mId,
    orderId,
    merchantBusinessName: merchant.businessName || 'pocket Merchant',
    productName: input.productName.trim(),
    amount,
    costPrice: typeof input.costPrice === 'number' ? roundInr(input.costPrice) : undefined,
    customerRef:
      input.customerRef?.trim() ||
      `CUST_${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
    channel: input.channel,
    mdrRateApplied: mdrRate,
    estimatedMdrAmount,
    netAmount,
    settlementDays: CHANNEL_META[input.channel].settlementDays,
    status: 'CREATED',
    simulatedOutcome: input.simulatedOutcome || 'SUCCESS',
    attemptCount: 0,
    attempts: [],
  });

  return order.toObject();
}

export async function getCheckoutOrder(merchantId: string, orderId: string) {
  const mId = new Types.ObjectId(merchantId);
  const order = await CheckoutOrder.findOne({ orderId, merchantId: mId }).lean();
  if (!order) {
    throw new AppError('Checkout order not found', 404, 'ORDER_NOT_FOUND');
  }

  const transaction = order.transactionRecordId
    ? await Transaction.findOne({ _id: order.transactionRecordId, merchantId: mId }).lean()
    : null;

  return {
    order,
    transaction,
  };
}

export async function startCheckoutPayment(
  merchantId: string,
  orderId: string,
  input: {
    channel?: PaymentChannel;
    simulatedOutcome?: 'SUCCESS' | 'FAILED';
    processingDurationMs?: number;
  } = {}
) {
  const mId = new Types.ObjectId(merchantId);
  const existing = await CheckoutOrder.findOne({ orderId, merchantId: mId }).lean();
  if (!existing) {
    throw new AppError('Checkout order not found', 404, 'ORDER_NOT_FOUND');
  }

  if (existing.status === 'SUCCESS') {
    return { order: existing, alreadyCompleted: true, alreadyProcessing: false };
  }
  if (existing.status === 'PROCESSING') {
    return { order: existing, alreadyCompleted: false, alreadyProcessing: true };
  }
  if (existing.status === 'CANCELLED') {
    throw new AppError('This checkout order has been cancelled.', 409, 'ORDER_CANCELLED');
  }

  const merchant = await Merchant.findById(mId).lean();
  const nextChannel = input.channel || existing.channel;
  const mdrRate =
    merchant?.mdrRates?.[nextChannel] ?? CHANNEL_META[nextChannel].defaultAssumedMdrPercent;
  const estimatedMdrAmount = applyPercentInr(existing.amount, mdrRate);
  const netAmount = roundInr(Math.max(0, existing.amount - estimatedMdrAmount));
  const nextOutcome =
    input.simulatedOutcome ||
    (existing.status === 'FAILED' ? 'SUCCESS' : existing.simulatedOutcome || 'SUCCESS');

  const now = new Date();
  const durationMs =
    typeof input.processingDurationMs === 'number' && input.processingDurationMs >= 0
      ? input.processingDurationMs
      : GATEWAY_PROCESSING_MS;
  const completeAt = new Date(now.getTime() + durationMs);
  const attemptId = generateId('ATT');

  const updated = await CheckoutOrder.findOneAndUpdate(
    { orderId, merchantId: mId, status: { $in: ['CREATED', 'FAILED'] } },
    {
      $set: {
        status: 'PROCESSING',
        channel: nextChannel,
        mdrRateApplied: mdrRate,
        estimatedMdrAmount,
        netAmount,
        settlementDays: CHANNEL_META[nextChannel].settlementDays,
        simulatedOutcome: nextOutcome,
        activeAttemptId: attemptId,
        processingStartedAt: now,
        processingCompleteAt: completeAt,
        failureReason: undefined,
      },
      $inc: { attemptCount: 1 },
      $push: {
        attempts: {
          attemptId,
          channel: nextChannel,
          status: 'PROCESSING',
          startedAt: now,
        },
      },
    },
    { new: true }
  ).lean();

  if (!updated) {
    // Lost race to an overlapping double-click or concurrent request; return authoritative row
    const reloaded = await CheckoutOrder.findOne({ orderId, merchantId: mId }).lean();
    if (!reloaded) {
      throw new AppError('Checkout order not found', 404, 'ORDER_NOT_FOUND');
    }
    return {
      order: reloaded,
      alreadyCompleted: reloaded.status === 'SUCCESS',
      alreadyProcessing: reloaded.status === 'PROCESSING',
    };
  }

  return { order: updated, alreadyCompleted: false, alreadyProcessing: false };
}

export async function completeCheckoutPayment(merchantId: string, orderId: string) {
  const mId = new Types.ObjectId(merchantId);
  const current = await CheckoutOrder.findOne({ orderId, merchantId: mId }).lean();
  if (!current) {
    throw new AppError('Checkout order not found', 404, 'ORDER_NOT_FOUND');
  }

  if (current.status === 'SUCCESS' || current.status === 'FAILED') {
    const transaction = current.transactionRecordId
      ? await Transaction.findOne({ _id: current.transactionRecordId, merchantId: mId }).lean()
      : null;
    return { order: current, transaction };
  }

  if (current.status !== 'PROCESSING') {
    throw new AppError(
      'Payment attempt has not started processing yet.',
      409,
      'INVALID_ORDER_STATE'
    );
  }

  const now = new Date();

  if (current.simulatedOutcome === 'FAILED') {
    const reason =
      CHANNEL_FAILURE_REASONS[current.channel] ||
      'GATEWAY_DECLINE — Payment provider could not authorize this attempt.';

    const failedOrder = await CheckoutOrder.findOneAndUpdate(
      { orderId, merchantId: mId, status: 'PROCESSING' },
      {
        $set: {
          status: 'FAILED',
          failureReason: reason,
          completedAt: now,
          'attempts.$[att].status': 'FAILED',
          'attempts.$[att].failureReason': reason,
          'attempts.$[att].completedAt': now,
        },
      },
      {
        arrayFilters: [{ 'att.attemptId': current.activeAttemptId }],
        new: true,
      }
    ).lean();

    const finalFailed =
      failedOrder || (await CheckoutOrder.findOne({ orderId, merchantId: mId }).lean())!;

    return { order: finalFailed, transaction: null };
  }

  // Atomic lock from PROCESSING -> SUCCESS so simultaneous /complete calls never duplicate transactions
  const generatedTxnId = generateId('TXN');
  const lockedSuccess = await CheckoutOrder.findOneAndUpdate(
    { orderId, merchantId: mId, status: 'PROCESSING' },
    {
      $set: {
        status: 'SUCCESS',
        transactionId: generatedTxnId,
        completedAt: now,
        'attempts.$[att].status': 'SUCCESS',
        'attempts.$[att].completedAt': now,
      },
    },
    {
      arrayFilters: [{ 'att.attemptId': current.activeAttemptId }],
      new: true,
    }
  ).lean();

  if (!lockedSuccess) {
    // Another request completed it first; return stored record without inserting a duplicate
    const settled = await CheckoutOrder.findOne({ orderId, merchantId: mId }).lean();
    if (!settled) throw new AppError('Checkout order not found', 404, 'ORDER_NOT_FOUND');
    const existingTx = settled.transactionRecordId
      ? await Transaction.findOne({ _id: settled.transactionRecordId, merchantId: mId }).lean()
      : null;
    return { order: settled, transaction: existingTx };
  }

  await normalizeFutureSimulatedTransactions(merchantId);

  const txDoc = await Transaction.create({
    merchantId: mId,
    transactionId: generatedTxnId,
    timestamp: now,
    channel: lockedSuccess.channel,
    amount: lockedSuccess.amount,
    status: 'SUCCESS',
    customerRef: lockedSuccess.customerRef,
    deviceOrGateway: 'pocket Payment Gateway',
    latencyMs: lockedSuccess.channel === 'UPI' || lockedSuccess.channel === 'QR' ? 240 : 520,
    refundAmount: 0,
    mdrRateApplied: lockedSuccess.mdrRateApplied,
    estimatedMdrAmount: lockedSuccess.estimatedMdrAmount,
    netAmount: lockedSuccess.netAmount,
    productName: lockedSuccess.productName,
    costPrice: lockedSuccess.costPrice,
    isSimulated: false,
    batchId: lockedSuccess.orderId,
  });

  const finalOrder = await CheckoutOrder.findOneAndUpdate(
    { _id: lockedSuccess._id },
    { $set: { transactionRecordId: txDoc._id } },
    { new: true }
  ).lean();

  return {
    order: finalOrder || lockedSuccess,
    transaction: txDoc.toObject(),
  };
}

export async function cancelCheckoutOrder(merchantId: string, orderId: string) {
  const mId = new Types.ObjectId(merchantId);
  const existing = await CheckoutOrder.findOne({ orderId, merchantId: mId }).lean();
  if (!existing) {
    throw new AppError('Checkout order not found', 404, 'ORDER_NOT_FOUND');
  }
  if (existing.status === 'SUCCESS') {
    throw new AppError('Completed orders cannot be cancelled.', 409, 'ORDER_ALREADY_COMPLETED');
  }
  if (existing.status === 'PROCESSING') {
    throw new AppError('Cannot cancel while payment is actively processing.', 409, 'ORDER_PROCESSING');
  }
  if (existing.status === 'CANCELLED') {
    return existing;
  }

  const cancelled = await CheckoutOrder.findOneAndUpdate(
    { orderId, merchantId: mId, status: { $in: ['CREATED', 'FAILED'] } },
    { $set: { status: 'CANCELLED', completedAt: new Date() } },
    { new: true }
  ).lean();

  return cancelled || existing;
}
