import mongoose, { Schema, Document, Types } from 'mongoose';
import { PAYMENT_CHANNELS, PaymentChannel } from '../config/constants';

export type GrowthActionStatus =
  | 'PENDING_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'SCHEDULED'
  | 'EXECUTED_SIMULATED';

export interface IGrowthAction extends Document {
  merchantId: Types.ObjectId;
  recommendationId?: Types.ObjectId;
  title: string;
  actionType:
    | 'IMPROVE_ACCEPTANCE'
    | 'REVIEW_CHANNEL'
    | 'LAUNCH_PROMOTION'
    | 'REENGAGE_CUSTOMERS'
    | 'INVESTIGATE_FAILURES'
    | 'OPTIMIZE_MIX';
  description: string;
  targetChannel: PaymentChannel | 'ALL';
  expectedImpactSummary: string;
  estimatedMonthlyGainInr: number;
  estimatedSuccessLiftPct: number;
  status: GrowthActionStatus;
  scheduledFor?: Date;
  approvedAt?: Date;
  executedAt?: Date;
  executionNotes?: string;
  isSimulated: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const GrowthActionSchema = new Schema<IGrowthAction>(
  {
    merchantId: { type: Schema.Types.ObjectId, ref: 'Merchant', required: true },
    recommendationId: { type: Schema.Types.ObjectId, ref: 'Recommendation' },
    title: { type: String, required: true, trim: true },
    actionType: {
      type: String,
      enum: [
        'IMPROVE_ACCEPTANCE',
        'REVIEW_CHANNEL',
        'LAUNCH_PROMOTION',
        'REENGAGE_CUSTOMERS',
        'INVESTIGATE_FAILURES',
        'OPTIMIZE_MIX',
      ],
      default: 'IMPROVE_ACCEPTANCE',
    },
    description: { type: String, required: true },
    targetChannel: { type: String, enum: [...PAYMENT_CHANNELS, 'ALL'], default: 'ALL' },
    expectedImpactSummary: { type: String, default: 'Simulated payment acceptance & margin improvement' },
    estimatedMonthlyGainInr: { type: Number, default: 0 },
    estimatedSuccessLiftPct: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['PENDING_REVIEW', 'APPROVED', 'REJECTED', 'SCHEDULED', 'EXECUTED_SIMULATED'],
      default: 'PENDING_REVIEW',
    },
    scheduledFor: { type: Date },
    approvedAt: { type: Date },
    executedAt: { type: Date },
    executionNotes: { type: String },
    isSimulated: { type: Boolean, default: true },
  },
  { timestamps: true }
);

GrowthActionSchema.index({ merchantId: 1, status: 1, createdAt: -1 });

export const GrowthAction = mongoose.model<IGrowthAction>('GrowthAction', GrowthActionSchema);
