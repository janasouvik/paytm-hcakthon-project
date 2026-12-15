import mongoose, { Schema, Document, Types } from 'mongoose';
import { PAYMENT_CHANNELS, PaymentChannel } from '../config/constants';

export interface ICampaign extends Document {
  merchantId: Types.ObjectId;
  growthActionId?: Types.ObjectId;
  name: string;
  channel: PaymentChannel | 'ALL';
  targetSegment: string;
  incentiveType: string;
  budgetInr: number;
  impressions: number;
  conversions: number;
  incrementalGtvInr: number;
  status: 'DRAFT' | 'ACTIVE_SIMULATED' | 'COMPLETED_SIMULATED';
  isSimulated: boolean;
}

const CampaignSchema = new Schema<ICampaign>(
  {
    merchantId: { type: Schema.Types.ObjectId, ref: 'Merchant', required: true, index: true },
    growthActionId: { type: Schema.Types.ObjectId, ref: 'GrowthAction' },
    name: { type: String, required: true },
    channel: { type: String, enum: [...PAYMENT_CHANNELS, 'ALL'], default: 'UPI' },
    targetSegment: { type: String, required: true },
    incentiveType: { type: String, required: true },
    budgetInr: { type: Number, default: 0 },
    impressions: { type: Number, default: 0 },
    conversions: { type: Number, default: 0 },
    incrementalGtvInr: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['DRAFT', 'ACTIVE_SIMULATED', 'COMPLETED_SIMULATED'],
      default: 'ACTIVE_SIMULATED',
    },
    isSimulated: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Campaign = mongoose.model<ICampaign>('Campaign', CampaignSchema);
