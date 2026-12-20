export type PaymentChannel =
  | 'UPI'
  | 'QR'
  | 'DEBIT_CARD'
  | 'CREDIT_CARD'
  | 'WALLET'
  | 'POS';

export type DatePreset = 'today' | '7d' | '30d' | '90d' | 'custom';

export interface UserProfile {
  id: string;
  clerkUserId?: string;
  name: string;
  email: string;
  role: string;
  isDemoUser: boolean;
  notificationPrefs?: {
    leakageAlerts: boolean;
    weeklyDigest: boolean;
    actionReminders: boolean;
  };
}

export interface MerchantProfile {
  _id: string;
  businessName: string;
  ownerName: string;
  category: string;
  city: string;
  state: string;
  currency: string;
  tier: string;
  isDemo: boolean;
  mdrRates: Record<PaymentChannel, number>;
  aiSettings: {
    preferredProvider: 'deterministic' | 'gemini' | 'sarvam';
    autoSuggestActions: boolean;
    explainUncertainty: boolean;
  };
}

export interface ChannelMetric {
  channel: PaymentChannel;
  displayName: string;
  color: string;
  totalTransactions: number;
  successfulTransactions: number;
  failedTransactions: number;
  refundedTransactions: number;
  successRate: number;
  failureRate: number;
  grossTransactionValue: number;
  attemptedFailedValue: number;
  refundAmount: number;
  assumedMdrPercent: number;
  estimatedMdrCost: number;
  netProceeds: number;
  channelDependencyPct: number;
  averageTransactionValue: number;
  avgLatencyMs: number;
  topFailureReason: string | null;
  topFailureReasons?: Array<{
    reason: string;
    count: number;
    failedValueInr: number;
  }>;
}

export interface TransactionItem {
  _id: string;
  transactionId: string;
  timestamp: string;
  channel: PaymentChannel;
  amount: number;
  status: 'SUCCESS' | 'FAILED' | 'REFUNDED';
  failureReason?: string;
  customerRef: string;
  deviceOrGateway: string;
  latencyMs: number;
  refundAmount: number;
  mdrRateApplied: number;
  estimatedMdrAmount: number;
  netAmount: number;
  productName?: string;
  costPrice?: number;
  isSimulated: boolean;
}

export interface DashboardData {
  period: { preset: string; startDate: string; endDate: string; days: number };
  kpis: {
    totalTransactionValue: number;
    totalTransactions: number;
    successfulTransactions: number;
    failedTransactions: number;
    refundedTransactions: number;
    paymentSuccessRate: number;
    estimatedPaymentCosts: number;
    refundTotal: number;
    netProceeds: number;
    averageTransactionValue: number;
    attemptedFailedValue: number;
    previousPeriod: {
      totalTransactionValue: number;
      paymentSuccessRate: number;
      totalTransactions: number;
      estimatedPaymentCosts: number;
      gtvChangePct: number;
      successRateDeltaPct: number;
    };
  };
  trends: Array<{
    date: string;
    grossValue: number;
    netProceeds: number;
    totalCount: number;
    successCount: number;
    failedCount: number;
    successRate: number;
    mdrCost: number;
  }>;
  channelDistribution: ChannelMetric[];
  healthIndicators: Array<{
    id: string;
    label: string;
    status: 'HEALTHY' | 'WATCH' | 'CRITICAL';
    value: string;
    detail: string;
  }>;
  recentTransactions: TransactionItem[];
  mdrDisclaimer: string;
}

export interface LeakageAlert {
  id: string;
  ruleType: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  channel: string;
  title: string;
  observedFacts: string[];
  suspectedCauses: string[];
  attemptedAtRiskValueInr: number;
  estimatedRecoverableNote: string;
  affectedTransactionCount: number;
}

export interface StructuredRecommendation {
  _id?: string;
  title: string;
  problemIdentified: string;
  supportingEvidence: string[];
  rootCauseHypothesis: string;
  recommendedAction: string;
  targetChannel: string;
  estimatedImpact: {
    successRateLiftPct: number;
    monthlyNetGainInr: number;
    mdrSavingsInr: number;
    summary: string;
  };
  confidenceLevel: 'HIGH' | 'MEDIUM' | 'LOW';
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  approvalRequired: boolean;
  uncertaintyNotes: string;
  status?:
    | 'OPEN'
    | 'REVIEWED'
    | 'ACCEPTED'
    | 'REJECTED'
    | 'COMPLETED'
    | 'CONVERTED'
    | 'DISMISSED';
  reviewNotes?: string;
  reviewedAt?: string;
  source?: string;
}

export type ReportType = 'performance' | 'channels' | 'failures' | 'mdr' | 'growth';

export interface ReportsBundle {
  period: DashboardData['period'];
  mdrDisclaimer: string;
  performance: {
    kpis: DashboardData['kpis'];
    dailyTrends: DashboardData['trends'];
  };
  channels: {
    rows: ChannelMetric[];
  };
  failures: {
    summary: {
      totalAlerts: number;
      criticalCount: number;
      highCount: number;
      mediumCount: number;
      attemptedFailedValueInr: number;
      peakFailureHoursUtc: Array<{ hourUtc: number; failedCount: number; failedValueInr: number }>;
    };
    breakdown: Array<{
      channel: string;
      failureReason: string;
      count: number;
      shareOfFailuresPct: number;
      failedValueInr: number;
      avgLatencyMs: number;
      lastOccurredAt: string | null;
    }>;
    alerts: LeakageAlert[];
    factVsCauseNote: string;
  };
  mdr: {
    blendedMdrPct: number;
    totalEstimatedMdrInr: number;
    totalGrossInr: number;
    totalRefundsInr: number;
    totalNetProceedsInr: number;
    rows: Array<{
      channel: PaymentChannel;
      displayName: string;
      successfulTransactions: number;
      grossTransactionValue: number;
      assumedMdrPercent: number;
      estimatedMdrCost: number;
      refundAmount: number;
      netProceeds: number;
      costSharePct: number;
    }>;
  };
  growth: {
    recommendationsCount: number;
    openCount: number;
    acceptedOrCompletedCount: number;
    actionsCount: number;
    recommendations: StructuredRecommendation[];
    actions: GrowthActionItem[];
  };
}

export interface GrowthActionItem {
  _id: string;
  recommendationId?: string;
  title: string;
  actionType: string;
  description: string;
  targetChannel: string;
  expectedImpactSummary: string;
  estimatedMonthlyGainInr: number;
  estimatedSuccessLiftPct: number;
  status: 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'SCHEDULED' | 'EXECUTED_SIMULATED';
  scheduledFor?: string;
  approvedAt?: string;
  executedAt?: string;
  executionNotes?: string;
  isSimulated: boolean;
  createdAt: string;
}

export interface ImpactRecordItem {
  _id: string;
  growthActionId: string;
  actionTitle: string;
  targetChannel: string;
  baselinePeriod: string;
  postPeriod: string;
  baselineMetrics: {
    successRate: number;
    gtv: number;
    mdrCost: number;
    netProceeds: number;
    txCount: number;
  };
  currentMetrics: {
    successRate: number;
    gtv: number;
    mdrCost: number;
    netProceeds: number;
    txCount: number;
  };
  deltas: {
    successRateDeltaPct: number;
    gtvDeltaInr: number;
    estimatedCostSavingsInr: number;
    netProceedsDeltaInr: number;
  };
  attributionNotes: string;
  isSimulated: boolean;
  createdAt: string;
}

export interface CheckoutChannelOption {
  channel: PaymentChannel;
  displayName: string;
  color: string;
  assumedMdrPercent: number;
  estimatedMdrCost: number;
  netProceeds: number;
  paymentMarginPct: number;
  netProfitInr: number | null;
  netProfitMarginPct: number | null;
  historicalSuccessRate: number;
  sampleTransactions: number;
  expectedRealizedInr: number;
  savingsVsWorstInr: number;
  settlementDays: number;
  rank: number;
  badge: string;
  aiNote: string;
}

export interface CheckoutAnalysisResult {
  productName: string;
  price: number;
  costPrice: number | null;
  capturedAt: string;
  merchantName: string;
  category: string;
  recommendedChannel: PaymentChannel;
  bestOptionSavingsInr: number;
  aiHeadline: string;
  aiSummary: string;
  marginContextNote: string;
  uncertaintyNote: string;
  providerUsed: string;
  options: CheckoutChannelOption[];
  mdrDisclaimer: string;
}

export type CheckoutOrderStatus =
  | 'CREATED'
  | 'PROCESSING'
  | 'SUCCESS'
  | 'FAILED'
  | 'CANCELLED';

export interface CheckoutAttempt {
  attemptId: string;
  channel: PaymentChannel;
  status: 'PROCESSING' | 'SUCCESS' | 'FAILED';
  failureReason?: string;
  startedAt: string;
  completedAt?: string;
}

export interface CheckoutOrder {
  _id: string;
  orderId: string;
  merchantBusinessName: string;
  productName: string;
  amount: number;
  costPrice?: number;
  customerRef: string;
  channel: PaymentChannel;
  mdrRateApplied: number;
  estimatedMdrAmount: number;
  netAmount: number;
  settlementDays: number;
  status: CheckoutOrderStatus;
  simulatedOutcome: 'SUCCESS' | 'FAILED';
  activeAttemptId?: string;
  attemptCount: number;
  processingStartedAt?: string;
  processingCompleteAt?: string;
  failureReason?: string;
  transactionId?: string;
  transactionRecordId?: string;
  completedAt?: string;
  attempts: CheckoutAttempt[];
  createdAt: string;
  updatedAt: string;
}

export type LoyaltyTierId = 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM';

export interface LoyaltyTierDef {
  id: LoyaltyTierId;
  name: string;
  minSalesInr: number;
  tagline: string;
  perks: string[];
}

export interface RewardMilestoneItem {
  rewardId: string;
  title: string;
  description: string;
  rewardType: 'GOLD_COINS' | 'PERK';
  metricType: 'PAYTM_SALES' | 'QR_UPI_SALES';
  thresholdInr: number;
  rewardCode: string;
  benefitValueInr: number;
  goldCoinRatePct: number | null;
  shagunBonusInr: number | null;
  benefitLabel: string;
  tierLabel: string;
  currentValueInr: number;
  remainingInr: number;
  progressPct: number;
  status: 'LOCKED' | 'UNLOCKED' | 'CLAIMED';
  claimedAt: string | null;
}

export interface LoyaltyRewardsSummary {
  merchantId: string;
  businessName: string;
  city: string;
  currentTier: LoyaltyTierDef;
  nextTier: LoyaltyTierDef | null;
  tiers: LoyaltyTierDef[];
  metrics: {
    paytmSalesInr: number;
    qrUpiSalesInr: number;
    totalSuccessfulSalesInr: number;
    paytmTxCount: number;
    totalTxCount: number;
    paytmMixSharePct: number;
    loyaltyPoints: number;
    bonusMultiplierActive: boolean;
    tierProgressPct: number;
    amountToNextTierInr: number;
    claimedRewardsCount: number;
    unlockedRewardsCount: number;
    totalClaimedBenefitInr: number;
  };
  milestones: RewardMilestoneItem[];
  leaderboard: Array<{
    merchantId: string;
    businessName: string;
    city: string;
    isCurrentMerchant: boolean;
    tierName: string;
    paytmSalesInr: number;
    paytmMixSharePct: number;
    loyaltyPoints: number;
  }>;
  motivationTip: string;
  prototypeDisclaimer: string;
}
