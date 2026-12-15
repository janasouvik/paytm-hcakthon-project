import { useAppStore } from '../store/useAppStore';
import {
  ChannelMetric,
  DashboardData,
  GrowthActionItem,
  ImpactRecordItem,
  LeakageAlert,
  MerchantProfile,
  StructuredRecommendation,
  TransactionItem,
  UserProfile,
} from '../types';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = useAppStore.getState().token;
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    if (!res.ok) throw new ApiError('Request failed', res.status);
    return (await res.text()) as unknown as T;
  }

  const json = (await res.json()) as {
    success: boolean;
    data: T;
    meta?: Record<string, unknown>;
    error?: { code?: string; message?: string };
  };

  if (!res.ok || !json.success) {
    if (res.status === 401) {
      useAppStore.getState().logout();
    }
    throw new ApiError(
      json.error?.message || 'An error occurred while communicating with the server',
      res.status,
      json.error?.code
    );
  }

  return json.data;
}

async function requestWithMeta<T>(path: string): Promise<{ data: T; meta: Record<string, number> }> {
  const token = useAppStore.getState().token;
  const res = await fetch(`${API_BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  const json = await res.json();
  if (!res.ok || !json.success) {
    if (res.status === 401) useAppStore.getState().logout();
    throw new ApiError(json.error?.message || 'Request failed', res.status);
  }
  return { data: json.data, meta: json.meta || {} };
}

function dateQuery(filter: { preset: string; startDate?: string; endDate?: string }) {
  const sp = new URLSearchParams({ preset: filter.preset });
  if (filter.preset === 'custom' && filter.startDate && filter.endDate) {
    sp.set('startDate', filter.startDate);
    sp.set('endDate', filter.endDate);
  }
  return sp.toString();
}

export const authApi = {
  login: (payload: { email: string; password: string }) =>
    request<{ token: string; user: UserProfile; merchant: MerchantProfile }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  register: (payload: {
    name: string;
    email: string;
    password: string;
    businessName: string;
    category: string;
    city: string;
  }) =>
    request<{ token: string; user: UserProfile; merchant: MerchantProfile }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  demoLogin: () =>
    request<{ token: string; user: UserProfile; merchant: MerchantProfile }>('/auth/demo', {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  forgotPassword: (email: string) =>
    request<{ message: string; simulated: boolean }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  me: () => request<{ user: UserProfile; merchant: MerchantProfile }>('/auth/me'),
};

export const analyticsApi = {
  dashboard: (filter: { preset: string; startDate?: string; endDate?: string }) =>
    request<DashboardData>(`/analytics/dashboard?${dateQuery(filter)}`),
  channels: (filter: { preset: string; startDate?: string; endDate?: string }) =>
    request<{
      period: DashboardData['period'];
      channels: ChannelMetric[];
      totals: Record<string, number>;
      dailyChannelTrends: Array<Record<string, number | string>>;
      mdrDisclaimer: string;
    }>(`/analytics/channels?${dateQuery(filter)}`),
  leakage: (filter: { preset: string; startDate?: string; endDate?: string }) =>
    request<{
      period: DashboardData['period'];
      summary: {
        totalAlerts: number;
        criticalCount: number;
        highCount: number;
        mediumCount: number;
        attemptedFailedValueInr: number;
        peakFailureHoursUtc: Array<{ hourUtc: number; failedCount: number; failedValueInr: number }>;
      };
      alerts: LeakageAlert[];
      factVsCauseNote: string;
    }>(`/analytics/leakage?${dateQuery(filter)}`),
};

export const transactionsApi = {
  list: (params: {
    page?: number;
    limit?: number;
    channel?: string;
    status?: string;
    search?: string;
    preset?: string;
    startDate?: string;
    endDate?: string;
  }) => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') sp.set(k, String(v));
    });
    return requestWithMeta<TransactionItem[]>(`/transactions?${sp.toString()}`);
  },
  previewCsv: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return request<{
      headers: string[];
      totalRows: number;
      sampleRows: Array<Record<string, string>>;
      suggestedMapping: Record<string, string>;
    }>('/transactions/import/preview', { method: 'POST', body: fd });
  },
  commitCsv: (file: File, mapping: Record<string, string>) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('mapping', JSON.stringify(mapping));
    return request<{
      insertedCount: number;
      duplicateCount: number;
      invalidCount: number;
      errors: Array<{ row: number; message: string }>;
      batchId?: string;
    }>('/transactions/import/commit', { method: 'POST', body: fd });
  },
  exportUrl: (preset = '90d') => `${API_BASE}/transactions/export?preset=${preset}`,
};

export const aiApi = {
  conversations: () =>
    request<
      Array<{
        _id: string;
        title: string;
        updatedAt: string;
        messages: Array<{
          role: 'user' | 'assistant';
          content: string;
          keyFindings?: string[];
          structuredRecommendations?: StructuredRecommendation[];
          uncertaintyAndLimitations?: string;
          providerUsed?: string;
          createdAt: string;
        }>;
      }>
    >('/ai/conversations'),
  ask: (payload: {
    question: string;
    conversationId?: string;
    preset?: string;
    startDate?: string;
    endDate?: string;
  }) =>
    request<{
      conversationId: string;
      reply: string;
      keyFindings: string[];
      recommendations: StructuredRecommendation[];
      uncertaintyAndLimitations: string;
      providerUsed: string;
      analyticsContext: {
        periodLabel: string;
        overallSuccessRate: number;
        grossTransactionValueInr: number;
        netProceedsInr: number;
        estimatedMdrCostInr: number;
      };
    }>('/ai/ask', { method: 'POST', body: JSON.stringify(payload) }),
  recommendations: () => request<StructuredRecommendation[]>('/ai/recommendations'),
  refreshRecommendations: (preset = '30d') =>
    request<StructuredRecommendation[]>('/ai/recommendations/refresh', {
      method: 'POST',
      body: JSON.stringify({ preset }),
    }),
};

export const simulatorApi = {
  baseline: (filter: { preset: string; startDate?: string; endDate?: string }) =>
    request<{
      period: DashboardData['period'];
      currentScenario: {
        totalAttemptedVolume: number;
        averageTransactionValue: number;
        projectedSuccessfulTransactions: number;
        projectedFailedTransactions: number;
        overallSuccessRate: number;
        grossTransactionValue: number;
        estimatedProcessingCosts: number;
        potentialNetProceeds: number;
        effectiveBlendedMdrPct: number;
      };
      initialMix: Array<{
        channel: string;
        sharePercent: number;
        assumedMdrPercent: number;
        successRatePercent: number;
      }>;
    }>(`/simulator/baseline?${dateQuery(filter)}`),
  run: (payload: {
    preset?: string;
    startDate?: string;
    endDate?: string;
    totalVolume?: number;
    averageTransactionValue?: number;
    channelMix: Array<{
      channel: string;
      sharePercent: number;
      assumedMdrPercent: number;
      successRatePercent: number;
    }>;
  }) =>
    request<{
      currentScenario: Record<string, number>;
      proposedScenario: Record<string, number>;
      delta: {
        successfulTransactionsDelta: number;
        successRateDeltaPct: number;
        grossTransactionValueDeltaInr: number;
        processingCostsDeltaInr: number;
        netProceedsDeltaInr: number;
      };
      simulationDisclaimer: string;
    }>('/simulator/run', { method: 'POST', body: JSON.stringify(payload) }),
};

export const actionsApi = {
  list: (status?: string) =>
    request<GrowthActionItem[]>(status ? `/actions?status=${status}` : '/actions'),
  create: (payload: {
    recommendationId?: string;
    title: string;
    actionType: string;
    description: string;
    targetChannel: string;
    expectedImpactSummary?: string;
    estimatedMonthlyGainInr?: number;
    estimatedSuccessLiftPct?: number;
  }) => request<GrowthActionItem>('/actions', { method: 'POST', body: JSON.stringify(payload) }),
  updateStatus: (
    id: string,
    payload: { status: string; scheduledFor?: string; notes?: string }
  ) =>
    request<{ action: GrowthActionItem; impactRecord?: ImpactRecordItem }>(`/actions/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};

export const impactApi = {
  overview: () =>
    request<{
      summary: {
        actionsTracked: number;
        totalApprovedOrExecuted: number;
        avgSuccessRateDeltaPct: number;
        totalGtvDeltaInr: number;
        totalEstimatedCostSavingsInr: number;
        totalNetProceedsDeltaInr: number;
      };
      records: ImpactRecordItem[];
      campaigns: Array<{
        _id: string;
        name: string;
        channel: string;
        targetSegment: string;
        incentiveType: string;
        budgetInr: number;
        impressions: number;
        conversions: number;
        incrementalGtvInr: number;
        status: string;
      }>;
      attributionDisclaimer: string;
    }>('/impact'),
};

export const merchantsApi = {
  segments: () =>
    request<{
      segments: Array<{
        name: string;
        merchantCount: number;
        totalGtv: number;
        avgSuccessRate: number;
        focusPriority: string;
      }>;
      merchants: Array<{
        merchantId: string;
        isCurrentMerchant: boolean;
        businessName: string;
        category: string;
        city: string;
        totalTransactions: number;
        grossTransactionValue: number;
        averageTransactionValue: number;
        successRate: number;
        estimatedMdrCost: number;
        upiQrSharePct: number;
        preferredChannel: string;
        segment: string;
        growthPotential: string;
        paytmStrategy: string;
      }>;
      disclaimer: string;
    }>('/merchants/segments'),
};

export const settingsApi = {
  get: () =>
    request<{
      merchant: MerchantProfile;
      channels: Array<{
        channel: string;
        displayName: string;
        assumedMdrPercent: number;
        settlementDays: number;
        isEnabled: boolean;
      }>;
      aiSettings: MerchantProfile['aiSettings'];
      notificationPrefs: {
        leakageAlerts: boolean;
        weeklyDigest: boolean;
        actionReminders: boolean;
      };
      mdrDisclaimer: string;
    }>('/settings'),
  update: (payload: Record<string, unknown>) =>
    request<{ merchant: MerchantProfile }>('/settings/merchant', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  demoReset: () =>
    request<{ message: string; transactionsSeeded: number }>('/settings/demo-reset', {
      method: 'POST',
      body: JSON.stringify({}),
    }),
};
