import mongoose, { Schema, Document, Types } from 'mongoose';
import { PAYMENT_CHANNELS, PaymentChannel } from '../config/constants';

export interface IRecommendation extends Document {
  merchantId: Types.ObjectId;
  title: string;
  problemIdentified: string;
  supportingEvidence: string[];
  rootCauseHypothesis: string;
  recommendedAction: string;
  targetChannel: PaymentChannel | 'ALL';
  estimatedImpact: {
    successRateLiftPct: number;
    monthlyNetGainInr: number;
    mdrSavingsInr: number;
    summary: string;
  };
  confidenceLevel: 'HIGH' | 'MEDIUM' | 'LOW';
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  approvalRequired: boolean;
  uncertaintyNotes: string;
  status: 'OPEN' | 'CONVERTED' | 'DISMISSED';
  source: 'AI_LLM' | 'DETERMINISTIC_ENGINE';
  createdAt: Date;
}

const RecommendationSchema = new Schema<IRecommendation>(
  {
    merchantId: { type: Schema.Types.ObjectId, ref: 'Merchant', required: true },
    title: { type: String, required: true },
    problemIdentified: { type: String, required: true },
    supportingEvidence: [{ type: String, required: true }],
    rootCauseHypothesis: { type: String, required: true },
    recommendedAction: { type: String, required: true },
    targetChannel: { type: String, enum: [...PAYMENT_CHANNELS, 'ALL'], default: 'ALL' },
    estimatedImpact: {
      successRateLiftPct: { type: Number, default: 0 },
      monthlyNetGainInr: { type: Number, default: 0 },
      mdrSavingsInr: { type: Number, default: 0 },
      summary: { type: String, required: true },
    },
    confidenceLevel: { type: String, enum: ['HIGH', 'MEDIUM', 'LOW'], default: 'MEDIUM' },
    priority: { type: String, enum: ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'], default: 'HIGH' },
    approvalRequired: { type: Boolean, default: true },
    uncertaintyNotes: { type: String, required: true },
    status: { type: String, enum: ['OPEN', 'CONVERTED', 'DISMISSED'], default: 'OPEN' },
    source: {
      type: String,
      enum: ['AI_LLM', 'DETERMINISTIC_ENGINE'],
      default: 'DETERMINISTIC_ENGINE',
    },
  },
  { timestamps: true }
);

RecommendationSchema.index({ merchantId: 1, status: 1, createdAt: -1 });

export const Recommendation = mongoose.model<IRecommendation>('Recommendation', RecommendationSchema);
