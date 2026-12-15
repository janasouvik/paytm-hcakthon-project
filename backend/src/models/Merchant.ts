import mongoose, { Schema, Document } from 'mongoose';
import { PaymentChannel } from '../config/constants';

export interface IMerchant extends Document {
  businessName: string;
  ownerName: string;
  category: string;
  city: string;
  state: string;
  currency: string;
  tier: 'SMB' | 'MID_MARKET' | 'ENTERPRISE';
  isDemo: boolean;
  mdrRates: Record<PaymentChannel, number>;
  aiSettings: {
    preferredProvider: 'deterministic' | 'gemini' | 'sarvam';
    autoSuggestActions: boolean;
    explainUncertainty: boolean;
  };
  createdAt: Date;
  updatedAt: Date;
}

const MerchantSchema = new Schema<IMerchant>(
  {
    businessName: { type: String, required: true, trim: true },
    ownerName: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, default: 'Karnataka', trim: true },
    currency: { type: String, default: 'INR', immutable: true },
    tier: { type: String, enum: ['SMB', 'MID_MARKET', 'ENTERPRISE'], default: 'SMB' },
    isDemo: { type: Boolean, default: false, index: true },
    mdrRates: {
      UPI: { type: Number, default: 0.15, min: 0, max: 10 },
      QR: { type: Number, default: 0.10, min: 0, max: 10 },
      DEBIT_CARD: { type: Number, default: 0.85, min: 0, max: 10 },
      CREDIT_CARD: { type: Number, default: 1.95, min: 0, max: 10 },
      WALLET: { type: Number, default: 1.20, min: 0, max: 10 },
      POS: { type: Number, default: 1.45, min: 0, max: 10 },
    },
    aiSettings: {
      preferredProvider: {
        type: String,
        enum: ['deterministic', 'gemini', 'sarvam'],
        default: 'gemini',
      },
      autoSuggestActions: { type: Boolean, default: true },
      explainUncertainty: { type: Boolean, default: true },
    },
  },
  { timestamps: true }
);

export const Merchant = mongoose.model<IMerchant>('Merchant', MerchantSchema);
