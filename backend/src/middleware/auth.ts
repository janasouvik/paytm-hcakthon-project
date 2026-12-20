import { Request, Response, NextFunction } from 'express';
import { clerkClient, getAuth } from '@clerk/express';
import { CHANNEL_META, PAYMENT_CHANNELS } from '../config/constants';
import { Merchant } from '../models/Merchant';
import { PaymentChannelConfig } from '../models/PaymentChannelConfig';
import { User, IUser } from '../models/User';
import { AppError } from '../utils/AppError';

export interface AuthPayload {
  userId: string;
  clerkUserId: string;
  merchantId: string;
  email: string;
  role: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthPayload;
    }
  }
}

async function provisionMerchantForClerkUser(
  clerkUserId: string,
  name: string,
  email: string
): Promise<IUser> {
  const merchant = await Merchant.create({
    businessName: `${name}'s Business`,
    ownerName: name,
    category: 'Electronics Retail',
    city: 'Bengaluru',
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

  return User.create({
    clerkUserId,
    name,
    email: email.toLowerCase(),
    role: 'merchant_owner',
    merchantId: merchant._id,
    isDemoUser: false,
  });
}

async function resolveLocalUser(clerkUserId: string): Promise<IUser> {
  let user = await User.findOne({ clerkUserId });
  if (user) return user;

  const clerkUser = await clerkClient.users.getUser(clerkUserId);
  const primaryEmail =
    clerkUser.emailAddresses.find((e) => e.id === clerkUser.primaryEmailAddressId)?.emailAddress ||
    clerkUser.emailAddresses[0]?.emailAddress ||
    `${clerkUserId}@clerk.local`;
  const normalizedEmail = primaryEmail.toLowerCase();
  const displayName =
    [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(' ').trim() ||
    clerkUser.username ||
    normalizedEmail.split('@')[0] ||
    'Merchant Owner';

  // Link pre-existing MongoDB user matching this email if not yet linked to Clerk
  user = await User.findOne({ email: normalizedEmail });
  if (user) {
    if (!user.clerkUserId) {
      user.clerkUserId = clerkUserId;
      await user.save();
    }
    return user;
  }

  try {
    return await provisionMerchantForClerkUser(clerkUserId, displayName, normalizedEmail);
  } catch (err) {
    const anyErr = err as { code?: number };
    if (anyErr?.code === 11000) {
      const existing =
        (await User.findOne({ clerkUserId })) || (await User.findOne({ email: normalizedEmail }));
      if (existing) {
        if (!existing.clerkUserId) {
          existing.clerkUserId = clerkUserId;
          await existing.save();
        }
        return existing;
      }
    }
    throw err;
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const auth = getAuth(req);
    if (!auth?.userId) {
      next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
      return;
    }

    const user = await resolveLocalUser(auth.userId);
    req.user = {
      userId: user._id.toString(),
      clerkUserId: auth.userId,
      merchantId: user.merchantId.toString(),
      email: user.email,
      role: user.role,
    };
    next();
  } catch (err) {
    if (err instanceof AppError) {
      next(err);
      return;
    }
    next(err);
  }
}
