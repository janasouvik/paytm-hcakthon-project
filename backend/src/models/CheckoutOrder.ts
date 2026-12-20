import mongoose, { Document, Schema, Types } from 'mongoose';
import { PAYMENT_CHANNELS, PaymentChannel } from '../config/constants';

export type CheckoutOrderStatus =
  | 'CREATED'
  | 'PROCESSING'
  | 'SUCCESS'
  | 'FAILED'
  | 'CANCELLED';

export interface ICheckoutAttempt {
  attemptId: string;
  channel: PaymentChannel;
  status: 'PROCESSING' | 'SUCCESS' | 'FAILED';
  failureReason?: string;
  startedAt: Date;
  completedAt?: Date;
}

export interface ICheckoutOrder extends Document {
  merchantId: Types.ObjectId;
  orderId: string;
  merchantBusinessName: string;
  productName: string;
  amount: number;
  costPrice?: number;
  customerRef: string;
  channel: PaymentChannel;
  mdrRateApplied: number;
  estimatedMdrAmount: number;
  netAmount: number;
  settlementDays: number;
  status: CheckoutOrderStatus;
  simulatedOutcome: 'SUCCESS' | 'FAILED';
  activeAttemptId?: string;
  attemptCount: number;
  processingStartedAt?: Date;
  processingCompleteAt?: Date;
  failureReason?: string;
  transactionId?: string;
  transactionRecordId?: Types.ObjectId;
  completedAt?: Date;
  attempts: ICheckoutAttempt[];
  createdAt: Date;
  updatedAt: Date;
}

const CheckoutAttemptSchema = new Schema<ICheckoutAttempt>(
  {
    attemptId: { type: String, required: true },
    channel: { type: String, enum: PAYMENT_CHANNELS, required: true },
    status: { type: String, enum: ['PROCESSING', 'SUCCESS', 'FAILED'], required: true },
    failureReason: { type: String },
    startedAt: { type: Date, required: true },
    completedAt: { type: Date },
  },
  { _id: false }
);

const CheckoutOrderSchema = new Schema<ICheckoutOrder>(
  {
    merchantId: { type: Schema.Types.ObjectId, ref: 'Merchant', required: true },
    orderId: { type: String, required: true, trim: true },
    merchantBusinessName: { type: String, required: true, trim: true },
    productName: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0.01 },
    costPrice: { type: Number, min: 0 },
    customerRef: { type: String, required: true, trim: true },
    channel: { type: String, enum: PAYMENT_CHANNELS, required: true },
    mdrRateApplied: { type: Number, required: true, min: 0 },
    estimatedMdrAmount: { type: Number, required: true, min: 0 },
    netAmount: { type: Number, required: true, min: 0 },
    settlementDays: { type: Number, default: 1 },
    status: {
      type: String,
      enum: ['CREATED', 'PROCESSING', 'SUCCESS', 'FAILED', 'CANCELLED'],
      default: 'CREATED',
    },
    simulatedOutcome: {
      type: String,
      enum: ['SUCCESS', 'FAILED'],
      default: 'SUCCESS',
    },
    activeAttemptId: { type: String },
    attemptCount: { type: Number, default: 0, min: 0 },
    processingStartedAt: { type: Date },
    processingCompleteAt: { type: Date },
    failureReason: { type: String },
    transactionId: { type: String },
    transactionRecordId: { type: Schema.Types.ObjectId, ref: 'Transaction' },
    completedAt: { type: Date },
    attempts: { type: [CheckoutAttemptSchema], default: [] },
  },
  { timestamps: true }
);

CheckoutOrderSchema.index({ orderId: 1 }, { unique: true });
CheckoutOrderSchema.index({ merchantId: 1, createdAt: -1 });
CheckoutOrderSchema.index({ merchantId: 1, orderId: 1 });

export const CheckoutOrder = mongoose.model<ICheckoutOrder>('CheckoutOrder', CheckoutOrderSchema);
