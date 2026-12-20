import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IRewardClaim extends Document {
  merchantId: Types.ObjectId;
  rewardId: string;
  rewardTitle: string;
  rewardCode: string;
  thresholdInr: number;
  achievedSalesInr: number;
  benefitSummary: string;
  status: 'CLAIMED' | 'APPLIED_SIMULATED';
  claimedAt: Date;
  isSimulated: boolean;
}

const RewardClaimSchema = new Schema<IRewardClaim>(
  {
    merchantId: { type: Schema.Types.ObjectId, ref: 'Merchant', required: true },
    rewardId: { type: String, required: true, trim: true },
    rewardTitle: { type: String, required: true, trim: true },
    rewardCode: { type: String, required: true, trim: true },
    thresholdInr: { type: Number, required: true, min: 0 },
    achievedSalesInr: { type: Number, required: true, min: 0 },
    benefitSummary: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['CLAIMED', 'APPLIED_SIMULATED'],
      default: 'CLAIMED',
    },
    claimedAt: { type: Date, default: () => new Date() },
    isSimulated: { type: Boolean, default: true },
  },
  { timestamps: true }
);

RewardClaimSchema.index({ merchantId: 1, rewardId: 1 }, { unique: true });

export const RewardClaim = mongoose.model<IRewardClaim>('RewardClaim', RewardClaimSchema);
