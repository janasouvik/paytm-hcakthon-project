import mongoose, { Schema, Document, Types } from 'mongoose';
import { PAYMENT_CHANNELS, PaymentChannel } from '../config/constants';

export interface IPaymentChannelConfig extends Document {
  merchantId: Types.ObjectId;
  channel: PaymentChannel;
  displayName: string;
  assumedMdrPercent: number;
  settlementDays: number;
  isEnabled: boolean;
  notes?: string;
}

const PaymentChannelConfigSchema = new Schema<IPaymentChannelConfig>(
  {
    merchantId: { type: Schema.Types.ObjectId, ref: 'Merchant', required: true, index: true },
    channel: { type: String, enum: PAYMENT_CHANNELS, required: true },
    displayName: { type: String, required: true },
    assumedMdrPercent: { type: Number, required: true, min: 0, max: 10 },
    settlementDays: { type: Number, default: 1, min: 0, max: 14 },
    isEnabled: { type: Boolean, default: true },
    notes: { type: String },
  },
  { timestamps: true }
);

PaymentChannelConfigSchema.index({ merchantId: 1, channel: 1 }, { unique: true });

export const PaymentChannelConfig = mongoose.model<IPaymentChannelConfig>(
  'PaymentChannelConfig',
  PaymentChannelConfigSchema
);
