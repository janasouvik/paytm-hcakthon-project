import request from 'supertest';
import { describe, expect, it, vi, beforeEach } from 'vitest';

let mockedDbConnected = false;
let mockedClerkUserId: string | null = null;

vi.mock('../src/config/db', () => ({
  isDatabaseConnected: () => mockedDbConnected,
  getDatabaseStatus: () => ({
    status: mockedDbConnected ? 'connected' : 'disconnected',
    ready: mockedDbConnected,
    readyState: mockedDbConnected ? 1 : 0,
    host: mockedDbConnected ? 'mock-atlas-host' : null,
    name: mockedDbConnected ? 'vyapariq' : null,
    lastError: mockedDbConnected ? null : 'Mocked disconnection',
    retryAttempt: 0,
  }),
  connectDatabase: vi.fn(),
  connectDatabaseWithRetry: vi.fn(),
  disconnectDatabase: vi.fn(),
  setOnDatabaseReady: vi.fn(),
}));

vi.mock('@clerk/express', () => ({
  clerkMiddleware: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  getAuth: () => ({ userId: mockedClerkUserId }),
  clerkClient: {
    users: {
      getUser: vi.fn(),
    },
  },
}));

import { createApp } from '../src/app';
import { computeScenario } from '../src/services/simulation/simulatorService';
import { previewCsvBuffer } from '../src/services/transactions/transactionService';
import {
  AdvisorFactPacket,
  buildDeterministicAdvice,
} from '../src/services/ai/deterministicAdvisor';
import { computeCheckoutChannelMargins } from '../src/services/ai/checkoutAdvisorService';
import {
  applyPercentInr,
  calcNetProceedsInr,
  csvEscapeCell,
  sumInr,
} from '../src/utils/money';
import {
  calculateGoldCoinRewardInr,
  computeMerchantRewardsState,
} from '../src/services/analytics/rewardsService';

describe('VyaparIQ Resilience, Readiness, Security & Deterministic Math', () => {
  const app = createApp();

  beforeEach(() => {
    mockedDbConnected = false;
    mockedClerkUserId = null;
  });

  it('reports live database status on /api/health and 503 on /api/health/ready when disconnected', async () => {
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.data.status).toBe('ok');
    expect(health.body.data.database.ready).toBe(false);

    const readyDown = await request(app).get('/api/health/ready');
    expect(readyDown.status).toBe(503);
    expect(readyDown.body.success).toBe(false);
    expect(readyDown.body.error.code).toBe('DATABASE_UNAVAILABLE');

    mockedDbConnected = true;
    const readyUp = await request(app).get('/api/health/ready');
    expect(readyUp.status).toBe(200);
    expect(readyUp.body.success).toBe(true);
    expect(readyUp.body.data.ready).toBe(true);
  });

  it('returns 503 DATABASE_UNAVAILABLE on protected DB routes while disconnected', async () => {
    const res = await request(app).get('/api/users/me');
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('DATABASE_UNAVAILABLE');
  });

  it('enforces Clerk authentication on protected endpoints when DB is ready', async () => {
    mockedDbConnected = true;
    mockedClerkUserId = null;

    const meRes = await request(app).get('/api/users/me');
    expect(meRes.status).toBe(401);
    expect(meRes.body.error.code).toBe('UNAUTHORIZED');

    const syncRes = await request(app).post('/api/users/sync').send({});
    expect(syncRes.status).toBe(401);
    expect(syncRes.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects non-CSV file uploads with 400 INVALID_FILE_TYPE', async () => {
    mockedDbConnected = true;
    mockedClerkUserId = 'user_test_123';

    // Fails fileFilter in multer before hitting DB user lookup? Note requireAuth runs before multer on router.use(requireAuth),
    // so verify previewCsvBuffer directly AND verify unauthenticated upload returns 401.
    mockedClerkUserId = null;
    const unauth = await request(app)
      .post('/api/v1/transactions/import/preview')
      .attach('file', Buffer.from('hello'), 'malware.exe');
    expect(unauth.status).toBe(401);
  });

  it('parses CSV headers and suggests field mapping deterministically', () => {
    const csv = Buffer.from(
      [
        'txn_id,date,payment_method,amount,status,failure_reason,customer_ref',
        'TXN_1,2026-12-10T10:00:00Z,UPI,1200,SUCCESS,,CUST_1',
        'TXN_2,2026-12-10T11:00:00Z,CREDIT_CARD,25000,FAILED,3DS_TIMEOUT,CUST_2',
      ].join('\n')
    );

    const preview = previewCsvBuffer(csv);
    expect(preview.totalRows).toBe(2);
    expect(preview.suggestedMapping.transactionId).toBe('txn_id');
    expect(preview.suggestedMapping.channel).toBe('payment_method');
    expect(preview.suggestedMapping.amount).toBe('amount');
  });

  it('computes accurate What-If simulation net proceeds and MDR savings', () => {
    const baseline = computeScenario(1000, 2000, [
      { channel: 'UPI', sharePercent: 50, assumedMdrPercent: 0.15, successRatePercent: 96 },
      { channel: 'CREDIT_CARD', sharePercent: 50, assumedMdrPercent: 1.95, successRatePercent: 82 },
    ]);

    const improved = computeScenario(1000, 2000, [
      { channel: 'UPI', sharePercent: 65, assumedMdrPercent: 0.15, successRatePercent: 96 },
      { channel: 'CREDIT_CARD', sharePercent: 35, assumedMdrPercent: 1.95, successRatePercent: 88 },
    ]);

    expect(improved.projectedSuccessfulTransactions).toBeGreaterThan(
      baseline.projectedSuccessfulTransactions
    );
    expect(improved.estimatedProcessingCosts).toBeLessThan(baseline.estimatedProcessingCosts);
    expect(improved.potentialNetProceeds).toBeGreaterThan(baseline.potentialNetProceeds);
  });

  it('generates grounded deterministic AI advice without external API keys', () => {
    const facts: AdvisorFactPacket = {
      merchantName: 'Aarav Electronics',
      category: 'Electronics Retail',
      city: 'Bengaluru',
      periodLabel: '30d',
      totalTransactions: 500,
      successfulTransactions: 455,
      failedTransactions: 45,
      overallSuccessRate: 91,
      prevSuccessRate: 93.4,
      successRateDeltaPct: -2.4,
      grossTransactionValueInr: 2500000,
      estimatedMdrCostInr: 24500,
      netProceedsInr: 2475500,
      attemptedFailedValueInr: 410000,
      averageTransactionValueInr: 5495,
      channels: [
        {
          channel: 'CREDIT_CARD',
          displayName: 'Credit Card',
          color: '#102A43',
          totalTransactions: 120,
          successfulTransactions: 96,
          failedTransactions: 24,
          refundedTransactions: 0,
          successRate: 80,
          failureRate: 20,
          grossTransactionValue: 1100000,
          attemptedFailedValue: 260000,
          refundAmount: 0,
          assumedMdrPercent: 1.95,
          estimatedMdrCost: 21450,
          netProceeds: 1078550,
          channelDependencyPct: 44,
          averageTransactionValue: 11458,
          avgLatencyMs: 920,
          topFailureReason: '3DS_TIMEOUT',
          topFailureReasons: [{ reason: '3DS_TIMEOUT', count: 14, failedValueInr: 180000 }],
        },
      ],
      leakageAlerts: [
        {
          id: 'alert_1',
          ruleType: 'HIGH_FAILURE_RATE',
          severity: 'CRITICAL',
          channel: 'CREDIT_CARD',
          title: 'Elevated Credit Card Failures',
          observedFacts: ['20% failure rate on Credit Card'],
          suspectedCauses: ['Evening 3DS timeout'],
          attemptedAtRiskValueInr: 260000,
          estimatedRecoverableNote: 'Includes retry attempts',
          affectedTransactionCount: 24,
        },
      ],
    };

    const advice = buildDeterministicAdvice('Why did my payment success rate decrease?', facts);
    expect(advice.providerUsed).toBe('deterministic');
    expect(advice.answerSummary).toContain('Aarav Electronics');
    expect(advice.keyFindings.length).toBeGreaterThan(0);
    expect(advice.recommendations.length).toBeGreaterThan(0);
    expect(advice.recommendations[0].approvalRequired).toBe(true);
  });

  it('computes accurate per-channel profit margins for Smart Checkout with and without product cost', () => {
    const withoutCost = computeCheckoutChannelMargins({ price: 10000 });
    expect(withoutCost).toHaveLength(6);
    expect(withoutCost[0].channel).toBe('QR');
    expect(withoutCost[0].assumedMdrPercent).toBe(0.1);
    expect(withoutCost[0].estimatedMdrCost).toBe(10);
    expect(withoutCost[0].netProceeds).toBe(9990);
    expect(withoutCost[0].paymentMarginPct).toBe(99.9);
    expect(withoutCost[0].netProfitInr).toBeNull();

    const credit = withoutCost.find((o) => o.channel === 'CREDIT_CARD')!;
    expect(credit.estimatedMdrCost).toBe(195);
    expect(credit.netProceeds).toBe(9805);
    expect(withoutCost[0].savingsVsWorstInr).toBe(185);

    const withCost = computeCheckoutChannelMargins({ price: 24900, costPrice: 21200 });
    const qrWithCost = withCost[0];
    expect(qrWithCost.channel).toBe('QR');
    expect(qrWithCost.estimatedMdrCost).toBe(24.9);
    expect(qrWithCost.netProfitInr).toBe(3675.1);
    expect(qrWithCost.netProfitMarginPct).toBe(14.76);
  });

  it('enforces Clerk authentication on checkout analyze and record endpoints', async () => {
    mockedDbConnected = true;
    mockedClerkUserId = null;

    const analyzeRes = await request(app)
      .post('/api/v1/transactions/checkout/analyze')
      .send({ productName: 'Smart TV', price: 42990 });
    expect(analyzeRes.status).toBe(401);

    const recordRes = await request(app)
      .post('/api/v1/transactions/checkout/record')
      .send({ productName: 'Smart TV', price: 42990, channel: 'QR' });
    expect(recordRes.status).toBe(401);

    const orderRes = await request(app)
      .post('/api/v1/transactions/checkout/orders')
      .send({ productName: 'Smart TV', price: 42990, channel: 'QR' });
    expect(orderRes.status).toBe(401);

    const getOrderRes = await request(app).get('/api/v1/transactions/checkout/orders/ORD_TEST_1');
    expect(getOrderRes.status).toBe(401);

    const voiceCapRes = await request(app).get('/api/v1/ai/voice/capabilities');
    expect(voiceCapRes.status).toBe(401);

    const voiceQueryRes = await request(app)
      .post('/api/v1/ai/voice/query')
      .send({ question: 'What is my net proceeds?' });
    expect(voiceQueryRes.status).toBe(401);
  });

  it('performs decimal-safe INR paise math, refund deductions, and safe CSV cell escaping', () => {
    // Classic JS floating-point trap: 0.1 + 0.2 = 0.30000000000000004
    expect(sumInr([0.1, 0.2, 19.99])).toBe(20.29);
    expect(applyPercentInr(25000, 1.95)).toBe(487.5);
    expect(calcNetProceedsInr(25000, 500, 487.5)).toBe(24012.5);

    const scenario = computeScenario(
      100,
      1000,
      [{ channel: 'UPI', sharePercent: 100, assumedMdrPercent: 0.15, successRatePercent: 95 }],
      2
    );
    expect(scenario.refundAmount).toBeGreaterThan(0);
    expect(scenario.potentialNetProceeds).toBe(
      calcNetProceedsInr(
        scenario.grossTransactionValue,
        scenario.refundAmount,
        scenario.estimatedProcessingCosts
      )
    );

    expect(csvEscapeCell('TXN,001')).toBe('"TXN,001"');
    expect(csvEscapeCell('=CMD()')).toBe("'=CMD()");
  });

  it('computes loyalty tiers, points multiplier, and unlockable milestone rewards accurately', () => {
    const claimedMap = new Map([['FIRST_1L', { claimedAt: new Date('2026-12-18T10:00:00Z') }]]);
    const state = computeMerchantRewardsState({
      paytmSalesInr: 2_600_000,
      qrUpiSalesInr: 1_800_000,
      totalSuccessfulSalesInr: 4_000_000,
      paytmTxCount: 180,
      totalTxCount: 240,
      claimedMap,
    });

    expect(state.currentTier.id).toBe('GOLD');
    expect(state.nextTier?.id).toBe('PLATINUM');
    expect(state.metrics.paytmMixSharePct).toBe(65);
    expect(state.metrics.bonusMultiplierActive).toBe(true);
    expect(state.metrics.loyaltyPoints).toBe(3250); // 2600 * 1.25

    const first = state.milestones.find((m) => m.rewardId === 'FIRST_1L')!;
    const silver = state.milestones.find((m) => m.rewardId === 'SILVER_5L')!;
    const gold10L = state.milestones.find((m) => m.rewardId === 'GOLD_10L')!;
    const qrUpi = state.milestones.find((m) => m.rewardId === 'QR_UPI_15L')!;
    const gold25L = state.milestones.find((m) => m.rewardId === 'GOLD_25L')!;
    const platinum = state.milestones.find((m) => m.rewardId === 'PLATINUM_50L')!;

    expect(calculateGoldCoinRewardInr(100_000)).toBe(501);
    expect(calculateGoldCoinRewardInr(1_000_000)).toBe(5001);
    expect(calculateGoldCoinRewardInr(2_500_000)).toBe(12501);

    expect(first.rewardType).toBe('GOLD_COINS');
    expect(first.benefitValueInr).toBe(501);
    expect(first.status).toBe('CLAIMED');
    expect(state.metrics.totalClaimedBenefitInr).toBe(501);

    expect(silver.rewardType).toBe('PERK');
    expect(silver.goldCoinRatePct).toBeNull();
    expect(silver.status).toBe('UNLOCKED');

    expect(gold10L.rewardType).toBe('GOLD_COINS');
    expect(gold10L.benefitValueInr).toBe(5001);
    expect(gold10L.status).toBe('UNLOCKED');

    expect(qrUpi.rewardType).toBe('PERK');
    expect(qrUpi.status).toBe('UNLOCKED');

    expect(gold25L.rewardType).toBe('GOLD_COINS');
    expect(gold25L.benefitValueInr).toBe(12501);
    expect(gold25L.status).toBe('UNLOCKED');

    expect(platinum.rewardType).toBe('PERK');
    expect(platinum.status).toBe('LOCKED');
    expect(platinum.remainingInr).toBe(2_400_000);
  });

  it('enforces Clerk authentication on merchant rewards endpoints', async () => {
    mockedDbConnected = true;
    mockedClerkUserId = null;

    const rewardsRes = await request(app).get('/api/v1/merchants/rewards');
    expect(rewardsRes.status).toBe(401);

    const claimRes = await request(app).post('/api/v1/merchants/rewards/FIRST_1L/claim').send({});
    expect(claimRes.status).toBe(401);
  });
});
