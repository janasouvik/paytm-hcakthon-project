import { Request, Response } from 'express';
import { Types } from 'mongoose';
import { MDR_ASSUMPTION_DISCLAIMER, PAYMENT_CHANNELS } from '../config/constants';
import { GrowthAction } from '../models/GrowthAction';
import { ImpactRecord } from '../models/ImpactRecord';
import { Merchant } from '../models/Merchant';
import { PaymentChannelConfig } from '../models/PaymentChannelConfig';
import { Recommendation } from '../models/Recommendation';
import { Transaction } from '../models/Transaction';
import { User } from '../models/User';
import { populateMerchantSampleData, seedAllDemoData } from '../seed/seedService';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { updateSettingsSchema } from '../validators/schemas';

export const getSettings = asyncHandler(async (req: Request, res: Response) => {
  const [merchant, channels, user] = await Promise.all([
    Merchant.findById(req.user!.merchantId).lean(),
    PaymentChannelConfig.find({ merchantId: new Types.ObjectId(req.user!.merchantId) }).lean(),
    User.findById(req.user!.userId).select('-passwordHash -resetTokenHash').lean(),
  ]);

  if (!merchant || !user) {
    throw new AppError('Merchant or user not found', 404, 'NOT_FOUND');
  }

  res.json({
    success: true,
    data: {
      merchant,
      channels,
      aiSettings: merchant.aiSettings,
      notificationPrefs: user.notificationPrefs,
      mdrDisclaimer: MDR_ASSUMPTION_DISCLAIMER,
    },
  });
});

export const updateSettings = asyncHandler(async (req: Request, res: Response) => {
  const input = updateSettingsSchema.parse(req.body);
  const merchant = await Merchant.findById(req.user!.merchantId);
  const user = await User.findById(req.user!.userId);

  if (!merchant || !user) {
    throw new AppError('Merchant or user not found', 404, 'NOT_FOUND');
  }

  if (input.businessName) merchant.businessName = input.businessName;
  if (input.ownerName) merchant.ownerName = input.ownerName;
  if (input.category) merchant.category = input.category;
  if (input.city) merchant.city = input.city;
  if (input.state) merchant.state = input.state;

  if (input.mdrRates) {
    for (const ch of PAYMENT_CHANNELS) {
      if (input.mdrRates[ch] !== undefined) {
        merchant.mdrRates[ch] = input.mdrRates[ch];
        await PaymentChannelConfig.updateOne(
          { merchantId: merchant._id, channel: ch },
          { $set: { assumedMdrPercent: input.mdrRates[ch] } }
        );
        // Update stored estimated MDR amounts on successful transactions to keep ledger consistent
        const txs = await Transaction.find({
          merchantId: merchant._id,
          channel: ch,
          status: 'SUCCESS',
        }).select('_id amount');
        if (txs.length > 0) {
          const ops = txs.map((t) => {
            const mdrAmt = Number(((t.amount * input.mdrRates![ch]!) / 100).toFixed(2));
            return {
              updateOne: {
                filter: { _id: t._id },
                update: {
                  $set: {
                    mdrRateApplied: input.mdrRates![ch],
                    estimatedMdrAmount: mdrAmt,
                    netAmount: Number((t.amount - mdrAmt).toFixed(2)),
                  },
                },
              },
            };
          });
          await Transaction.bulkWrite(ops);
        }
      }
    }
  }

  if (input.aiSettings) {
    merchant.aiSettings = {
      ...merchant.aiSettings,
      ...input.aiSettings,
    };
  }

  if (input.notificationPrefs) {
    user.notificationPrefs = {
      ...user.notificationPrefs,
      ...input.notificationPrefs,
    };
    await user.save();
  }

  await merchant.save();
  const channels = await PaymentChannelConfig.find({ merchantId: merchant._id }).lean();

  res.json({
    success: true,
    data: {
      merchant,
      channels,
      notificationPrefs: user.notificationPrefs,
    },
  });
});

export const resetDemoData = asyncHandler(async (req: Request, res: Response) => {
  await seedAllDemoData(false);
  const merchantId = new Types.ObjectId(req.user!.merchantId);

  // Preserve real uploaded CSV transactions (isSimulated: false) and reset only synthetic demo records
  await Promise.all([
    Transaction.deleteMany({ merchantId, isSimulated: true }),
    Recommendation.deleteMany({ merchantId }),
    GrowthAction.deleteMany({ merchantId, isSimulated: true }),
    ImpactRecord.deleteMany({ merchantId, isSimulated: true }),
  ]);

  const txCount = await populateMerchantSampleData(merchantId);

  res.json({
    success: true,
    data: {
      message:
        'Synthetic demo dataset reset cleanly (any real imported CSV transactions were preserved).',
      merchantId,
      transactionsSeeded: txCount,
    },
  });
});
