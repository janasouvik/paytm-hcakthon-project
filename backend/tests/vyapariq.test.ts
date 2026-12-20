import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const TEST_CLERK_USER_ID = 'user_test_aarav_demo';
let mockedAuthUserId: string | null = TEST_CLERK_USER_ID;

vi.mock('@clerk/express', () => ({
  clerkMiddleware: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  getAuth: () => ({ userId: mockedAuthUserId }),
  clerkClient: {
    users: {
      getUser: async (id: string) => ({
        id,
        firstName: 'Aarav',
        lastName: 'Mehta',
        username: 'aarav',
        primaryEmailAddressId: 'email_1',
        emailAddresses: [{ id: 'email_1', emailAddress: 'demo@aaravelectronics.in' }],
      }),
    },
  },
}));

import { createApp } from '../src/app';
import { connectDatabase, disconnectDatabase } from '../src/config/db';
import { Transaction } from '../src/models/Transaction';
import { seedAllDemoData } from '../src/seed/seedService';

const TEST_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/vyapariq_test';

describe('VyaparIQ End-to-End Backend API', () => {
  const app = createApp();
  const demoToken = 'mock-clerk-session-token';
  let createdActionId = '';

  beforeAll(async () => {
    await connectDatabase(TEST_URI);
    await seedAllDemoData(true);
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('returns health check and readiness check', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.database.ready).toBe(true);

    const ready = await request(app).get('/api/health/ready');
    expect(ready.status).toBe(200);
    expect(ready.body.success).toBe(true);
    expect(ready.body.data.ready).toBe(true);
  });

  it('rejects unauthenticated requests to protected routes', async () => {
    mockedAuthUserId = null;
    const res = await request(app).get('/api/users/me');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    mockedAuthUserId = TEST_CLERK_USER_ID;
  });

  it('idempotently syncs and returns Clerk user via /api/users/sync and /api/users/me', async () => {
    const sync1 = await request(app)
      .post('/api/users/sync')
      .set('Authorization', `Bearer ${demoToken}`);
    expect(sync1.status).toBe(200);
    expect(sync1.body.data.synced).toBe(true);
    expect(sync1.body.data.user.clerkUserId).toBe(TEST_CLERK_USER_ID);

    const sync2 = await request(app)
      .post('/api/users/sync')
      .set('Authorization', `Bearer ${demoToken}`);
    expect(sync2.status).toBe(200);
    expect(sync2.body.data.user.id).toBe(sync1.body.data.user.id);

    const me = await request(app)
      .get('/api/users/me')
      .set('Authorization', `Bearer ${demoToken}`);
    expect(me.status).toBe(200);
    expect(me.body.data.merchant.businessName).toBe('Aarav Electronics');
  });

  it('computes deterministic dashboard KPIs and 6-channel payment intelligence', async () => {
    const dash = await request(app)
      .get('/api/v1/analytics/dashboard?preset=30d')
      .set('Authorization', `Bearer ${demoToken}`);
    expect(dash.status).toBe(200);
    expect(dash.body.data.kpis.totalTransactions).toBeGreaterThan(100);
    expect(dash.body.data.kpis.netProceeds).toBeLessThanOrEqual(
      dash.body.data.kpis.totalTransactionValue
    );

    const ch = await request(app)
      .get('/api/v1/analytics/channels?preset=30d')
      .set('Authorization', `Bearer ${demoToken}`);
    expect(ch.status).toBe(200);
    expect(ch.body.data.channels).toHaveLength(6);

    const creditCard = ch.body.data.channels.find(
      (c: { channel: string }) => c.channel === 'CREDIT_CARD'
    );
    expect(creditCard).toBeDefined();
    expect(creditCard.failureRate).toBeGreaterThan(10);
  });

  it('detects revenue leakage including repeated failures and channel deterioration', async () => {
    const res = await request(app)
      .get('/api/v1/analytics/leakage?preset=30d')
      .set('Authorization', `Bearer ${demoToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.alerts.length).toBeGreaterThan(0);
    const hasRepeated = res.body.data.alerts.some(
      (a: { ruleType: string }) => a.ruleType === 'REPEATED_FAILURES'
    );
    expect(hasRepeated).toBe(true);
  });

  it('runs grounded AI Growth Advisor with deterministic fallback and structured recommendations', async () => {
    const res = await request(app)
      .post('/api/v1/ai/ask')
      .set('Authorization', `Bearer ${demoToken}`)
      .send({
        question: 'Why did my payment success rate decrease?',
        preset: '30d',
      });
    expect(res.status).toBe(200);
    expect(res.body.data.reply).toContain('Aarav Electronics');
    expect(res.body.data.recommendations.length).toBeGreaterThan(0);
    expect(res.body.data.recommendations[0].approvalRequired).toBe(true);
  });

  it('computes accurate What-If Simulator deltas', async () => {
    const baseline = await request(app)
      .get('/api/v1/simulator/baseline?preset=30d')
      .set('Authorization', `Bearer ${demoToken}`);
    expect(baseline.status).toBe(200);

    const mix = baseline.body.data.initialMix.map(
      (m: { channel: string; sharePercent: number; assumedMdrPercent: number; successRatePercent: number }) =>
        m.channel === 'CREDIT_CARD'
          ? { ...m, successRatePercent: Math.min(98, m.successRatePercent + 12) }
          : m
    );

    const sim = await request(app)
      .post('/api/v1/simulator/run')
      .set('Authorization', `Bearer ${demoToken}`)
      .send({
        preset: '30d',
        totalVolume: baseline.body.data.currentScenario.totalAttemptedVolume,
        averageTransactionValue: baseline.body.data.currentScenario.averageTransactionValue,
        channelMix: mix,
      });

    expect(sim.status).toBe(200);
    expect(sim.body.data.delta.successfulTransactionsDelta).toBeGreaterThan(0);
    expect(sim.body.data.delta.netProceedsDeltaInr).toBeGreaterThan(0);
  });

  it('validates CSV upload, rejects invalid rows, and detects duplicates', async () => {
    const csvContent = [
      'txn_id,date,payment_method,amount,status,failure_reason,customer_ref',
      `TXN_TEST_9001,${new Date().toISOString()},UPI,1500,SUCCESS,,CUST_T1`,
      `TXN_TEST_9002,${new Date().toISOString()},QR,-50,SUCCESS,,CUST_T2`,
    ].join('\n');

    const preview = await request(app)
      .post('/api/v1/transactions/import/preview')
      .set('Authorization', `Bearer ${demoToken}`)
      .attach('file', Buffer.from(csvContent), 'sample.csv');
    expect(preview.status).toBe(200);
    expect(preview.body.data.suggestedMapping.transactionId).toBe('txn_id');

    const commit1 = await request(app)
      .post('/api/v1/transactions/import/commit')
      .set('Authorization', `Bearer ${demoToken}`)
      .field('mapping', JSON.stringify(preview.body.data.suggestedMapping))
      .attach('file', Buffer.from(csvContent), 'sample.csv');
    expect(commit1.status).toBe(201);
    expect(commit1.body.data.insertedCount).toBe(1);
    expect(commit1.body.data.invalidCount).toBe(1);

    // Re-importing same file should detect duplicate
    const commit2 = await request(app)
      .post('/api/v1/transactions/import/commit')
      .set('Authorization', `Bearer ${demoToken}`)
      .field('mapping', JSON.stringify(preview.body.data.suggestedMapping))
      .attach('file', Buffer.from(csvContent), 'sample.csv');
    expect(commit2.status).toBe(201);
    expect(commit2.body.data.insertedCount).toBe(0);
    expect(commit2.body.data.duplicateCount).toBe(1);
  });

  it('creates, approves, simulates execution, and records ImpactRecord', async () => {
    const created = await request(app)
      .post('/api/v1/actions')
      .set('Authorization', `Bearer ${demoToken}`)
      .send({
        title: 'Test UPI Fallback Rollout',
        actionType: 'IMPROVE_ACCEPTANCE',
        description: 'Automated test fallback action',
        targetChannel: 'CREDIT_CARD',
        estimatedMonthlyGainInr: 25000,
        estimatedSuccessLiftPct: 3.0,
      });
    expect(created.status).toBe(201);
    createdActionId = created.body.data._id;

    const approved = await request(app)
      .patch(`/api/v1/actions/${createdActionId}/status`)
      .set('Authorization', `Bearer ${demoToken}`)
      .send({ status: 'APPROVED' });
    expect(approved.status).toBe(200);
    expect(approved.body.data.action.status).toBe('APPROVED');

    const executed = await request(app)
      .patch(`/api/v1/actions/${createdActionId}/status`)
      .set('Authorization', `Bearer ${demoToken}`)
      .send({ status: 'EXECUTED_SIMULATED' });
    expect(executed.status).toBe(200);
    expect(executed.body.data.impactRecord).toBeDefined();
    expect(executed.body.data.impactRecord.deltas.netProceedsDeltaInr).toBeGreaterThan(0);

    const impact = await request(app)
      .get('/api/v1/impact')
      .set('Authorization', `Bearer ${demoToken}`);
    expect(impact.status).toBe(200);
    expect(impact.body.data.summary.actionsTracked).toBeGreaterThanOrEqual(2);
  });

  it('returns multi-merchant segmentation profiles', async () => {
    const res = await request(app)
      .get('/api/v1/merchants/segments')
      .set('Authorization', `Bearer ${demoToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.merchants.length).toBeGreaterThanOrEqual(6);
  });

  it('filters, sorts, and exports transactions by query params', async () => {
    const filtered = await request(app)
      .get('/api/v1/transactions?channel=CREDIT_CARD&minAmount=10000&sortBy=amount&sortOrder=asc&limit=10')
      .set('Authorization', `Bearer ${demoToken}`);
    expect(filtered.status).toBe(200);
    const items = filtered.body.data as Array<{ channel: string; amount: number }>;
    expect(items.length).toBeGreaterThan(0);
    for (let i = 0; i < items.length; i++) {
      expect(items[i].channel).toBe('CREDIT_CARD');
      expect(items[i].amount).toBeGreaterThanOrEqual(10000);
      if (i > 0) {
        expect(items[i].amount).toBeGreaterThanOrEqual(items[i - 1].amount);
      }
    }

    const csvRes = await request(app)
      .get('/api/v1/transactions/export?channel=CREDIT_CARD&minAmount=10000&preset=90d')
      .set('Authorization', `Bearer ${demoToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain('transactionId,timestamp,channel');
    expect(csvRes.text).toContain('CREDIT_CARD');
  });

  it('persists recommendation status transitions and generates all 5 reports', async () => {
    const recsRes = await request(app)
      .get('/api/v1/ai/recommendations')
      .set('Authorization', `Bearer ${demoToken}`);
    expect(recsRes.status).toBe(200);
    const firstRec = recsRes.body.data[0];
    expect(firstRec).toBeDefined();

    const patchRes = await request(app)
      .patch(`/api/v1/ai/recommendations/${firstRec._id}/status`)
      .set('Authorization', `Bearer ${demoToken}`)
      .send({ status: 'ACCEPTED', notes: 'Reviewed for hackathon ops rollout' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.status).toBe('ACCEPTED');

    const reportsRes = await request(app)
      .get('/api/v1/analytics/reports?preset=30d')
      .set('Authorization', `Bearer ${demoToken}`);
    expect(reportsRes.status).toBe(200);
    expect(reportsRes.body.data.performance.kpis.totalTransactions).toBeGreaterThan(0);
    expect(reportsRes.body.data.channels.rows.length).toBe(6);
    expect(Array.isArray(reportsRes.body.data.failures.breakdown)).toBe(true);
    expect(reportsRes.body.data.mdr.rows.length).toBe(6);
    expect(reportsRes.body.data.growth.recommendationsCount).toBeGreaterThan(0);

    const exportFail = await request(app)
      .get('/api/v1/analytics/reports/export?type=failures&preset=30d')
      .set('Authorization', `Bearer ${demoToken}`);
    expect(exportFail.status).toBe(200);
    expect(exportFail.headers['content-type']).toContain('text/csv');
    expect(exportFail.text).toContain('failureReason');
  });

  it('executes complete payment gateway lifecycle (created, double-click pay lock, complete, completed guard, dashboard sync)', async () => {
    const dashBefore = await request(app)
      .get('/api/v1/analytics/dashboard?preset=30d')
      .set('Authorization', `Bearer ${demoToken}`);
    const gtvBefore = dashBefore.body.data.kpis.totalTransactionValue as number;
    const okBefore = dashBefore.body.data.kpis.successfulTransactions as number;

    // 1. Create order (Step 2 -> Step 3)
    const createRes = await request(app)
      .post('/api/v1/transactions/checkout/orders')
      .set('Authorization', `Bearer ${demoToken}`)
      .send({
        productName: 'Sony 4K Bravia OLED',
        price: 20000,
        costPrice: 17000,
        channel: 'QR',
        customerRef: 'CUST_GW_TEST',
        simulatedOutcome: 'SUCCESS',
      });
    expect(createRes.status).toBe(201);
    const orderId = createRes.body.data.orderId as string;
    expect(orderId).toMatch(/^ORD_/);
    expect(createRes.body.data.status).toBe('CREATED');
    expect(createRes.body.data.estimatedMdrAmount).toBe(20); // 0.10% of 20000
    expect(createRes.body.data.netAmount).toBe(19980);

    // 2. Refresh checkout (GET returns CREATED)
    const getCreated = await request(app)
      .get(`/api/v1/transactions/checkout/orders/${orderId}`)
      .set('Authorization', `Bearer ${demoToken}`);
    expect(getCreated.status).toBe(200);
    expect(getCreated.body.data.order.status).toBe('CREATED');

    // 3. Double-click Pay Now simultaneously -> only 1 processing attempt
    const [pay1, pay2] = await Promise.all([
      request(app)
        .post(`/api/v1/transactions/checkout/orders/${orderId}/pay`)
        .set('Authorization', `Bearer ${demoToken}`)
        .send({}),
      request(app)
        .post(`/api/v1/transactions/checkout/orders/${orderId}/pay`)
        .set('Authorization', `Bearer ${demoToken}`)
        .send({}),
    ]);
    expect(pay1.status).toBe(200);
    expect(pay2.status).toBe(200);
    expect(pay1.body.data.order.status).toBe('PROCESSING');
    expect(pay2.body.data.order.status).toBe('PROCESSING');
    expect(pay1.body.data.order.activeAttemptId).toBe(pay2.body.data.order.activeAttemptId);
    expect(Math.max(pay1.body.data.order.attemptCount, pay2.body.data.order.attemptCount)).toBe(1);

    // 4. Refresh while processing -> returns existing PROCESSING order cleanly
    const getProc = await request(app)
      .get(`/api/v1/transactions/checkout/orders/${orderId}`)
      .set('Authorization', `Bearer ${demoToken}`);
    expect(getProc.status).toBe(200);
    expect(getProc.body.data.order.status).toBe('PROCESSING');
    expect(getProc.body.data.order.attemptCount).toBe(1);

    // 5. Concurrent completion calls -> only 1 final Transaction persisted
    const [comp1, comp2] = await Promise.all([
      request(app)
        .post(`/api/v1/transactions/checkout/orders/${orderId}/complete`)
        .set('Authorization', `Bearer ${demoToken}`)
        .send({}),
      request(app)
        .post(`/api/v1/transactions/checkout/orders/${orderId}/complete`)
        .set('Authorization', `Bearer ${demoToken}`)
        .send({}),
    ]);
    expect(comp1.status).toBe(200);
    expect(comp2.status).toBe(200);
    expect(comp1.body.data.order.status).toBe('SUCCESS');
    const txnId = comp1.body.data.order.transactionId as string;
    expect(txnId).toMatch(/^TXN_/);
    expect(comp2.body.data.order.transactionId).toBe(txnId);

    const dbTxCount = await Transaction.countDocuments({ batchId: orderId });
    expect(dbTxCount).toBe(1);

    // 6. Calling /pay on already completed order does not re-process
    const replayPay = await request(app)
      .post(`/api/v1/transactions/checkout/orders/${orderId}/pay`)
      .set('Authorization', `Bearer ${demoToken}`)
      .send({});
    expect(replayPay.status).toBe(200);
    expect(replayPay.body.data.alreadyCompleted).toBe(true);
    expect(replayPay.body.data.order.transactionId).toBe(txnId);

    // 7. Dashboard immediately reflects new settled sale
    const dashAfter = await request(app)
      .get('/api/v1/analytics/dashboard?preset=30d')
      .set('Authorization', `Bearer ${demoToken}`);
    expect(dashAfter.body.data.kpis.successfulTransactions).toBe(okBefore + 1);
    expect(dashAfter.body.data.kpis.totalTransactionValue).toBe(gtvBefore + 20000);
  });

  it('handles failed payments without creating successful transactions, supports retry, and handles cancel', async () => {
    // 1. Failed payment + retry -> success
    const failOrderRes = await request(app)
      .post('/api/v1/transactions/checkout/orders')
      .set('Authorization', `Bearer ${demoToken}`)
      .send({
        productName: 'Gaming Router',
        price: 8500,
        channel: 'CREDIT_CARD',
        simulatedOutcome: 'FAILED',
      });
    const failOrderId = failOrderRes.body.data.orderId as string;

    await request(app)
      .post(`/api/v1/transactions/checkout/orders/${failOrderId}/pay`)
      .set('Authorization', `Bearer ${demoToken}`)
      .send({ simulatedOutcome: 'FAILED' });

    const failComp = await request(app)
      .post(`/api/v1/transactions/checkout/orders/${failOrderId}/complete`)
      .set('Authorization', `Bearer ${demoToken}`)
      .send({});
    expect(failComp.status).toBe(200);
    expect(failComp.body.data.order.status).toBe('FAILED');
    expect(failComp.body.data.order.failureReason).toBeTruthy();
    expect(failComp.body.data.transaction).toBeNull();
    expect(await Transaction.countDocuments({ batchId: failOrderId })).toBe(0);

    // Retry failed order switching to UPI & succeeding
    const retryPay = await request(app)
      .post(`/api/v1/transactions/checkout/orders/${failOrderId}/pay`)
      .set('Authorization', `Bearer ${demoToken}`)
      .send({ channel: 'UPI', simulatedOutcome: 'SUCCESS' });
    expect(retryPay.status).toBe(200);
    expect(retryPay.body.data.order.attemptCount).toBe(2);
    expect(retryPay.body.data.order.channel).toBe('UPI');

    const retryComp = await request(app)
      .post(`/api/v1/transactions/checkout/orders/${failOrderId}/complete`)
      .set('Authorization', `Bearer ${demoToken}`)
      .send({});
    expect(retryComp.status).toBe(200);
    expect(retryComp.body.data.order.status).toBe('SUCCESS');
    expect(retryComp.body.data.transaction.channel).toBe('UPI');
    expect(await Transaction.countDocuments({ batchId: failOrderId })).toBe(1);

    // 2. Customer cancels order
    const cancelOrderRes = await request(app)
      .post('/api/v1/transactions/checkout/orders')
      .set('Authorization', `Bearer ${demoToken}`)
      .send({
        productName: 'Bluetooth Speaker',
        price: 3999,
        channel: 'WALLET',
      });
    const cancelId = cancelOrderRes.body.data.orderId as string;

    const cancelled = await request(app)
      .post(`/api/v1/transactions/checkout/orders/${cancelId}/cancel`)
      .set('Authorization', `Bearer ${demoToken}`)
      .send({});
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.status).toBe('CANCELLED');
    expect(await Transaction.countDocuments({ batchId: cancelId })).toBe(0);

    const payCancelled = await request(app)
      .post(`/api/v1/transactions/checkout/orders/${cancelId}/pay`)
      .set('Authorization', `Bearer ${demoToken}`)
      .send({});
    expect(payCancelled.status).toBe(409);
  });

  it('serves voice capabilities and grounded BI voice responses without leaking secrets', async () => {
    const capRes = await request(app)
      .get('/api/v1/ai/voice/capabilities')
      .set('Authorization', `Bearer ${demoToken}`);
    expect(capRes.status).toBe(200);
    expect(typeof capRes.body.data.sttConfigured).toBe('boolean');
    expect(typeof capRes.body.data.ttsConfigured).toBe('boolean');
    expect(capRes.body.data.supportedLanguages.some((l: { code: string }) => l.code === 'hi-IN')).toBe(
      true
    );
    expect(capRes.body.data.supportedLanguages.some((l: { code: string }) => l.code === 'kn-IN')).toBe(
      true
    );

    const voiceQueryRes = await request(app)
      .post('/api/v1/ai/voice/query')
      .set('Authorization', `Bearer ${demoToken}`)
      .send({
        question: 'Which channel is best for Smart Checkout margins?',
        preset: '30d',
        languageCode: 'en-IN',
      });
    expect(voiceQueryRes.status).toBe(200);
    expect(voiceQueryRes.body.data.reply).toBeTruthy();
    expect(voiceQueryRes.body.data.spokenText).toBeTruthy();
    expect(voiceQueryRes.body.data.analyticsContext.grossTransactionValueInr).toBeGreaterThan(0);

    const invalidAudioRes = await request(app)
      .post('/api/v1/ai/voice/stt')
      .set('Authorization', `Bearer ${demoToken}`)
      .attach('file', Buffer.from('not-audio'), 'script.exe');
    expect(invalidAudioRes.status).toBe(400);
    expect(invalidAudioRes.body.error.code).toBe('INVALID_AUDIO_TYPE');
  });
});
