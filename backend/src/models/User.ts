import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IUser extends Document {
  clerkUserId?: string;
  name: string;
  email: string;
  passwordHash?: string;
  role: 'merchant_owner' | 'analyst';
  merchantId: Types.ObjectId;
  isDemoUser: boolean;
  notificationPrefs: {
    leakageAlerts: boolean;
    weeklyDigest: boolean;
    actionReminders: boolean;
  };
  resetTokenHash?: string;
  resetTokenExpiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    clerkUserId: { type: String, unique: true, sparse: true, index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: false },
    role: { type: String, enum: ['merchant_owner', 'analyst'], default: 'merchant_owner' },
    merchantId: { type: Schema.Types.ObjectId, ref: 'Merchant', required: true, index: true },
    isDemoUser: { type: Boolean, default: false },
    notificationPrefs: {
      leakageAlerts: { type: Boolean, default: true },
      weeklyDigest: { type: Boolean, default: true },
      actionReminders: { type: Boolean, default: true },
    },
    resetTokenHash: { type: String },
    resetTokenExpiresAt: { type: Date },
  },
  { timestamps: true }
);

export const User = mongoose.model<IUser>('User', UserSchema);
