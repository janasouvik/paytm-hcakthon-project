import { z } from 'zod';
import { PAYMENT_CHANNELS, TRANSACTION_STATUSES } from '../config/constants';

export const registerSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(6).max(100),
  businessName: z.string().min(2).max(120),
  category: z.string().min(2).max(80),
  city: z.string().min(2).max(80),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email(),
});

export const simulatorRunSchema = z.object({
  preset: z.enum(['today', '7d', '30d', '90d', 'custom']).optional().default('30d'),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  totalVolume: z.number().min(1).max(1_000_000).optional(),
  averageTransactionValue: z.number().min(1).max(5_000_000).optional(),
  channelMix: z
    .array(
      z.object({
        channel: z.enum(PAYMENT_CHANNELS),
        sharePercent: z.number().min(0).max(100),
        assumedMdrPercent: z.number().min(0).max(10),
        successRatePercent: z.number().min(0).max(100),
      })
    )
    .min(1),
});

export const aiAskSchema = z.object({
  question: z.string().min(3).max(800),
  conversationId: z.string().optional(),
  preset: z.enum(['today', '7d', '30d', '90d', 'custom']).optional().default('30d'),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

export const createActionSchema = z.object({
  recommendationId: z.string().optional(),
  title: z.string().min(3).max(160),
  actionType: z
    .enum([
      'IMPROVE_ACCEPTANCE',
      'REVIEW_CHANNEL',
      'LAUNCH_PROMOTION',
      'REENGAGE_CUSTOMERS',
      'INVESTIGATE_FAILURES',
      'OPTIMIZE_MIX',
    ])
    .default('IMPROVE_ACCEPTANCE'),
  description: z.string().min(5).max(1000),
  targetChannel: z.enum([...PAYMENT_CHANNELS, 'ALL']).default('ALL'),
  expectedImpactSummary: z.string().max(400).optional(),
  estimatedMonthlyGainInr: z.number().min(0).optional().default(0),
  estimatedSuccessLiftPct: z.number().min(0).max(100).optional().default(0),
});

export const updateActionStatusSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED', 'SCHEDULED', 'EXECUTED_SIMULATED']),
  scheduledFor: z.string().optional(),
  notes: z.string().max(600).optional(),
});

export const updateRecommendationStatusSchema = z.object({
  status: z.enum(['OPEN', 'REVIEWED', 'ACCEPTED', 'REJECTED', 'COMPLETED', 'DISMISSED']),
  notes: z.string().max(600).optional(),
});

export const updateSettingsSchema = z.object({
  businessName: z.string().min(2).max(120).optional(),
  ownerName: z.string().min(2).max(80).optional(),
  category: z.string().min(2).max(80).optional(),
  city: z.string().min(2).max(80).optional(),
  state: z.string().min(2).max(80).optional(),
  mdrRates: z
    .record(z.enum(PAYMENT_CHANNELS), z.number().min(0).max(10))
    .optional(),
  aiSettings: z
    .object({
      preferredProvider: z.enum(['deterministic', 'gemini', 'sarvam']).optional(),
      autoSuggestActions: z.boolean().optional(),
      explainUncertainty: z.boolean().optional(),
    })
    .optional(),
  notificationPrefs: z
    .object({
      leakageAlerts: z.boolean().optional(),
      weeklyDigest: z.boolean().optional(),
      actionReminders: z.boolean().optional(),
    })
    .optional(),
});

export const csvRowSchema = z.object({
  transactionId: z.string().min(2).max(80),
  timestamp: z.coerce.date(),
  channel: z.enum(PAYMENT_CHANNELS),
  amount: z.coerce.number().positive().max(10_000_000),
  status: z.enum(TRANSACTION_STATUSES),
  failureReason: z.string().max(200).optional().default(''),
  customerRef: z.string().min(1).max(80).optional().default('CUST_ANON'),
  deviceOrGateway: z.string().max(80).optional().default('Imported CSV'),
  refundAmount: z.coerce.number().min(0).optional().default(0),
});

export const checkoutAnalyzeSchema = z.object({
  productName: z.string().trim().min(2, 'Product name is required').max(140),
  price: z.coerce.number().positive('Price must be greater than 0').max(10_000_000),
  costPrice: z.coerce.number().min(0).max(10_000_000).optional(),
  customerRef: z.string().trim().max(80).optional(),
  timestamp: z.string().datetime().optional(),
});

export const checkoutRecordSchema = z.object({
  productName: z.string().trim().min(2).max(140),
  price: z.coerce.number().positive().max(10_000_000),
  costPrice: z.coerce.number().min(0).max(10_000_000).optional(),
  channel: z.enum(PAYMENT_CHANNELS),
  status: z.enum(['SUCCESS', 'FAILED']).optional().default('SUCCESS'),
  customerRef: z.string().trim().max(80).optional(),
  timestamp: z.string().datetime().optional(),
});

export const createCheckoutOrderSchema = z.object({
  productName: z.string().trim().min(2).max(140),
  price: z.coerce.number().positive().max(10_000_000),
  costPrice: z.coerce.number().min(0).max(10_000_000).optional(),
  channel: z.enum(PAYMENT_CHANNELS),
  customerRef: z.string().trim().max(80).optional(),
  simulatedOutcome: z.enum(['SUCCESS', 'FAILED']).optional().default('SUCCESS'),
});

export const startCheckoutPaymentSchema = z.object({
  channel: z.enum(PAYMENT_CHANNELS).optional(),
  simulatedOutcome: z.enum(['SUCCESS', 'FAILED']).optional(),
});

export const voiceQuerySchema = z.object({
  question: z.string().trim().min(2).max(800),
  conversationId: z.string().optional(),
  preset: z.enum(['today', '7d', '30d', '90d', 'custom']).optional().default('30d'),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  languageCode: z.string().trim().max(20).optional().default('en-IN'),
});

export const voiceTtsSchema = z.object({
  text: z.string().trim().min(1).max(2000),
  languageCode: z.string().trim().max(20).optional().default('en-IN'),
});
