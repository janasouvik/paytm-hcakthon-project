import { Request, Response } from 'express';
import { Merchant } from '../models/Merchant';
import { User } from '../models/User';
import { Transaction } from '../models/Transaction';
import { ensureDemoSeeded, populateMerchantSampleData } from '../seed/seedService';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';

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
        clerkUserId: user.clerkUserId,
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

export const syncUser = asyncHandler(async (req: Request, res: Response) => {
  // requireAuth already verifies the Clerk JWT and idempotently finds or provisions the MongoDB User & Merchant.
  const user = await User.findById(req.user!.userId).select('-passwordHash -resetTokenHash').lean();
  const merchant = await Merchant.findById(req.user!.merchantId).lean();
  if (!user || !merchant) {
    throw new AppError('Unable to synchronize user profile', 404, 'NOT_FOUND');
  }

  res.json({
    success: true,
    data: {
      synced: true,
      user: {
        id: user._id,
        clerkUserId: user.clerkUserId,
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

export const loadDemoData = asyncHandler(async (req: Request, res: Response) => {
  await ensureDemoSeeded();

  const user = await User.findById(req.user!.userId).select('-passwordHash -resetTokenHash');
  const merchant = await Merchant.findById(req.user!.merchantId);
  if (!user || !merchant) {
    throw new AppError('Session invalid or merchant missing', 404, 'NOT_FOUND');
  }

  const existingTxCount = await Transaction.countDocuments({ merchantId: merchant._id });
  const seededCount =
    existingTxCount > 0 ? existingTxCount : await populateMerchantSampleData(merchant._id);

  res.json({
    success: true,
    data: {
      message:
        existingTxCount > 0
          ? 'Workspace already contains transaction data.'
          : 'Sample Aarav Electronics dataset loaded into your workspace.',
      transactionsCount: seededCount,
      user: {
        id: user._id,
        clerkUserId: user.clerkUserId,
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
