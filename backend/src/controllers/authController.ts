import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { CHANNEL_META, PAYMENT_CHANNELS } from '../config/constants';
import { Merchant } from '../models/Merchant';
import { User } from '../models/User';
import { PaymentChannelConfig } from '../models/PaymentChannelConfig';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { forgotPasswordSchema, loginSchema, registerSchema } from '../validators/schemas';
import { ensureDemoSeeded } from '../seed/seedService';

function signToken(payload: { userId: string; merchantId: string; email: string; role: string }) {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export const register = asyncHandler(async (req: Request, res: Response) => {
  const data = registerSchema.parse(req.body);
  const existing = await User.findOne({ email: data.email.toLowerCase() });
  if (existing) {
    throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
  }

  const merchant = await Merchant.create({
    businessName: data.businessName,
    ownerName: data.name,
    category: data.category,
    city: data.city,
    currency: 'INR',
    tier: 'SMB',
    isDemo: false,
  });

  await PaymentChannelConfig.insertMany(
    PAYMENT_CHANNELS.map((ch) => ({
      merchantId: merchant._id,
      channel: ch,
      displayName: CHANNEL_META[ch].displayName,
      assumedMdrPercent: CHANNEL_META[ch].defaultAssumedMdrPercent,
      settlementDays: CHANNEL_META[ch].settlementDays,
      isEnabled: true,
    }))
  );

  const passwordHash = await bcrypt.hash(data.password, 10);
  const user = await User.create({
    name: data.name,
    email: data.email.toLowerCase(),
    passwordHash,
    role: 'merchant_owner',
    merchantId: merchant._id,
    isDemoUser: false,
  });

  const token = signToken({
    userId: user._id.toString(),
    merchantId: merchant._id.toString(),
    email: user.email,
    role: user.role,
  });

  res.status(201).json({
    success: true,
    data: {
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isDemoUser: user.isDemoUser,
      },
      merchant,
    },
  });
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const data = loginSchema.parse(req.body);
  const user = await User.findOne({ email: data.email.toLowerCase() });
  if (!user) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const valid = await bcrypt.compare(data.password, user.passwordHash);
  if (!valid) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const merchant = await Merchant.findById(user.merchantId);
  if (!merchant) {
    throw new AppError('Associated merchant profile not found', 404, 'MERCHANT_NOT_FOUND');
  }

  const token = signToken({
    userId: user._id.toString(),
    merchantId: merchant._id.toString(),
    email: user.email,
    role: user.role,
  });

  res.json({
    success: true,
    data: {
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isDemoUser: user.isDemoUser,
      },
      merchant,
    },
  });
});

export const demoLogin = asyncHandler(async (_req: Request, res: Response) => {
  const { demoUser, demoMerchant } = await ensureDemoSeeded();

  const token = signToken({
    userId: demoUser._id.toString(),
    merchantId: demoMerchant._id.toString(),
    email: demoUser.email,
    role: demoUser.role,
  });

  res.json({
    success: true,
    data: {
      token,
      user: {
        id: demoUser._id,
        name: demoUser.name,
        email: demoUser.email,
        role: demoUser.role,
        isDemoUser: true,
      },
      merchant: demoMerchant,
    },
  });
});

export const forgotPassword = asyncHandler(async (req: Request, res: Response) => {
  const { email } = forgotPasswordSchema.parse(req.body);
  const user = await User.findOne({ email: email.toLowerCase() });
  if (user) {
    user.resetTokenHash = `sim_reset_${Date.now()}`;
    user.resetTokenExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();
  }

  res.json({
    success: true,
    data: {
      message:
        'If an account exists for that email, a simulated password reset link has been recorded (prototype mode does not dispatch live email).',
      simulated: true,
    },
  });
});

export const getMe = asyncHandler(async (req: Request, res: Response) => {
  const user = await User.findById(req.user!.userId).select('-passwordHash -resetTokenHash').lean();
  const merchant = await Merchant.findById(req.user!.merchantId).lean();
  if (!user || !merchant) {
    throw new AppError('Session invalid or merchant missing', 404, 'NOT_FOUND');
  }

  res.json({
    success: true,
    data: {
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isDemoUser: user.isDemoUser,
        notificationPrefs: user.notificationPrefs,
      },
      merchant,
    },
  });
});
