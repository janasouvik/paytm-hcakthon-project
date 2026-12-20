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
});
