import mongoose, { Schema, Document, Types } from 'mongoose';
import {
  PAYMENT_CHANNELS,
  PaymentChannel,
  TRANSACTION_STATUSES,
  TransactionStatus,
} from '../config/constants';

export interface ITransaction extends Document {
  merchantId: Types.ObjectId;
  transactionId: string;
  timestamp: Date;
  channel: PaymentChannel;
  amount: number;
  status: TransactionStatus;
  failureReason?: string;
  customerRef: string;
  deviceOrGateway: string;
  latencyMs: number;
  refundAmount: number;
  mdrRateApplied: number;
  estimatedMdrAmount: number;
  netAmount: number;
  productName?: string;
  costPrice?: number;
  isSimulated: boolean;
  batchId?: string;
}

const TransactionSchema = new Schema<ITransaction>(
  {
    merchantId: { type: Schema.Types.ObjectId, ref: 'Merchant', required: true },
    transactionId: { type: String, required: true, trim: true },
    timestamp: { type: Date, required: true },
    channel: { type: String, enum: PAYMENT_CHANNELS, required: true },
    amount: { type: Number, required: true, min: 0 },
    status: { type: String, enum: TRANSACTION_STATUSES, required: true },
    failureReason: { type: String, trim: true },
    customerRef: { type: String, required: true, trim: true },
    deviceOrGateway: { type: String, default: 'Paytm PG v2', trim: true },
    latencyMs: { type: Number, default: 420, min: 0 },
    refundAmount: { type: Number, default: 0, min: 0 },
    mdrRateApplied: { type: Number, default: 0, min: 0 },
    estimatedMdrAmount: { type: Number, default: 0, min: 0 },
    netAmount: { type: Number, default: 0 },
    productName: { type: String, trim: true },
    costPrice: { type: Number, min: 0 },
    isSimulated: { type: Boolean, default: true },
    batchId: { type: String },
  },
  { timestamps: true }
);

TransactionSchema.index({ merchantId: 1, timestamp: -1 });
TransactionSchema.index({ merchantId: 1, channel: 1, status: 1 });
TransactionSchema.index({ merchantId: 1, transactionId: 1 }, { unique: true });
TransactionSchema.index({ merchantId: 1, customerRef: 1, timestamp: -1 });

export const Transaction = mongoose.model<ITransaction>('Transaction', TransactionSchema);
