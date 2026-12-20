import { useAppStore } from '../store/useAppStore';
import {
  ChannelMetric,
  CheckoutAnalysisResult,
  CheckoutOrder,
  DashboardData,
  GrowthActionItem,
  ImpactRecordItem,
  LeakageAlert,
  LoyaltyRewardsSummary,
  MerchantProfile,
  ReportType,
  ReportsBundle,
  StructuredRecommendation,
  TransactionItem,
  UserProfile,
} from '../types';

function resolveApiBaseUrl(): string {
  const raw = (
    import.meta.env.VITE_API_URL ||
    import.meta.env.VITE_API_BASE_URL ||
    '/api/v1'
  ).trim();
  const normalized = raw.replace(/\/+$/, '');
  if (!normalized) {
    return '/api/v1';
  }
  if (normalized.endsWith('/api/v1')) {
    return normalized;
  }
  if (normalized.endsWith('/api')) {
    return `${normalized}/v1`;
  }
  if (/^https?:\/\/[^/]+$/i.test(normalized)) {
    return `${normalized}/api/v1`;
  }
  return normalized;
}

const API_BASE = resolveApiBaseUrl();
const DEFAULT_TIMEOUT_MS = 15_000;

let tokenGetter: (() => Promise<string | null>) | null = null;

export function setAuthTokenGetter(getter: (() => Promise<string | null>) | null) {
  tokenGetter = getter;
}

export async function getAuthToken(): Promise<string | null> {
  if (!tokenGetter) return null;
  return tokenGetter();
}

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function mapHttpErrorMessage(status: number, code?: string, serverMessage?: string): string {
  if (status === 401) {
    return serverMessage || 'Authentication is required. Please sign in to continue.';
  }
  if (status === 403) {
    return serverMessage || 'Permission denied for this workspace action.';
  }
  if (status === 404) {
    return serverMessage || 'The requested resource was not found.';
  }
  if (status === 429) {
    return serverMessage || 'Rate limit exceeded. Please wait a moment and retry.';
  }
  if (status === 503 || code === 'DATABASE_UNAVAILABLE') {
    return (
      serverMessage ||
      'Database is currently unavailable. Check MongoDB Atlas connectivity and Network Access allowlist, then retry.'
    );
  }
  if (status >= 500) {
    return serverMessage || 'Unexpected server error occurred. Please retry in a moment.';
  }
  return serverMessage || 'Invalid request. Please check your input and try again.';
}

async function performFetch(
  path: string,
  options: RequestInit & { timeoutMs?: number } = {}
): Promise<Response> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, ...fetchOptions } = options;
  const token = await getAuthToken();
  const headers = new Headers(fetchOptions.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(fetchOptions.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(`${API_BASE}${path}`, {
      ...fetchOptions,
      headers,
      credentials: 'include',
      signal: fetchOptions.signal || controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError(
        'Request timed out while waiting for the pocket backend. Please retry.',
        408,
        'REQUEST_TIMEOUT'
      );
    }
    throw new ApiError(
      'Unable to reach the pocket backend server. Verify the backend is running and retry.',
      0,
      'BACKEND_UNAVAILABLE'
    );
  } finally {
    window.clearTimeout(timer);
  }
}

async function request<T>(
  path: string,
  options: RequestInit & { timeoutMs?: number } = {}
): Promise<T> {
  const res = await performFetch(path, options);

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    if (!res.ok) {
      throw new ApiError(mapHttpErrorMessage(res.status), res.status);
    }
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
      useAppStore.getState().clearProfile();
    }
    const code = json.error?.code || 'API_ERROR';
    throw new ApiError(
      mapHttpErrorMessage(res.status, code, json.error?.message),
      res.status,
      code
    );
  }

  return json.data;
}

async function requestWithMeta<T>(path: string): Promise<{ data: T; meta: Record<string, number> }> {
  const res = await performFetch(path);
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new ApiError(mapHttpErrorMessage(res.status), res.status);
  }
  const json = await res.json();
  if (!res.ok || !json.success) {
    if (res.status === 401) useAppStore.getState().clearProfile();
    const code = json.error?.code || 'API_ERROR';
    throw new ApiError(
      mapHttpErrorMessage(res.status, code, json.error?.message),
      res.status,
      code
    );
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
  sync: () =>
    request<{ synced: boolean; user: UserProfile; merchant: MerchantProfile }>('/users/sync', {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  loadDemoData: () =>
    request<{
      message: string;
      transactionsCount: number;
      user: UserProfile;
      merchant: MerchantProfile;
    }>('/auth/demo', {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  me: () => request<{ user: UserProfile; merchant: MerchantProfile }>('/users/me'),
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
  reports: (filter: { preset: string; startDate?: string; endDate?: string }) =>
    request<ReportsBundle>(`/analytics/reports?${dateQuery(filter)}`),
  exportReportCsv: async (
    type: ReportType,
    filter: { preset: string; startDate?: string; endDate?: string }
  ): Promise<Blob> => {
    const res = await performFetch(
      `/analytics/reports/export?type=${encodeURIComponent(type)}&${dateQuery(filter)}`
    );
    if (!res.ok) {
      throw new ApiError(mapHttpErrorMessage(res.status), res.status);
    }
    return res.blob();
  },
};

export const transactionsApi = {
  list: (params: {
    page?: number;
    limit?: number;
    channel?: string;
    status?: string;
    search?: string;
    minAmount?: number | string;
    maxAmount?: number | string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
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
  getById: (id: string) => request<TransactionItem>(`/transactions/${id}`),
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
  exportCsv: async (
    params:
      | string
      | {
          preset?: string;
          startDate?: string;
          endDate?: string;
          channel?: string;
          status?: string;
          search?: string;
          minAmount?: number | string;
          maxAmount?: number | string;
          sortBy?: string;
          sortOrder?: 'asc' | 'desc';
        } = '90d'
  ): Promise<Blob> => {
    const sp = new URLSearchParams();
    if (typeof params === 'string') {
      sp.set('preset', params);
    } else {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== '') sp.set(k, String(v));
      });
    }
    const res = await performFetch(`/transactions/export?${sp.toString()}`);
    if (!res.ok) {
      throw new ApiError(mapHttpErrorMessage(res.status), res.status);
    }
    return res.blob();
  },
  analyzeCheckout: (payload: {
    productName: string;
    price: number;
    costPrice?: number;
    customerRef?: string;
    timestamp?: string;
  }) =>
    request<CheckoutAnalysisResult>('/transactions/checkout/analyze', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  recordCheckout: (payload: {
    productName: string;
    price: number;
    costPrice?: number;
    channel: string;
    status?: 'SUCCESS' | 'FAILED';
    customerRef?: string;
    timestamp?: string;
  }) =>
    request<TransactionItem>('/transactions/checkout/record', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createCheckoutOrder: (payload: {
    productName: string;
    price: number;
    costPrice?: number;
    channel: string;
    customerRef?: string;
    simulatedOutcome?: 'SUCCESS' | 'FAILED';
  }) =>
    request<CheckoutOrder>('/transactions/checkout/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getCheckoutOrder: (orderId: string) =>
    request<{ order: CheckoutOrder; transaction: TransactionItem | null }>(
      `/transactions/checkout/orders/${encodeURIComponent(orderId)}`
    ),
  startCheckoutPayment: (
    orderId: string,
    payload: { channel?: string; simulatedOutcome?: 'SUCCESS' | 'FAILED' } = {}
  ) =>
    request<{
      order: CheckoutOrder;
      alreadyCompleted: boolean;
      alreadyProcessing: boolean;
    }>(`/transactions/checkout/orders/${encodeURIComponent(orderId)}/pay`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  completeCheckoutPayment: (orderId: string) =>
    request<{ order: CheckoutOrder; transaction: TransactionItem | null }>(
      `/transactions/checkout/orders/${encodeURIComponent(orderId)}/complete`,
      {
        method: 'POST',
        body: JSON.stringify({}),
      }
    ),
  cancelCheckoutOrder: (orderId: string) =>
    request<CheckoutOrder>(
      `/transactions/checkout/orders/${encodeURIComponent(orderId)}/cancel`,
      {
        method: 'POST',
        body: JSON.stringify({}),
      }
    ),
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
  updateRecommendationStatus: (
    id: string,
    payload: {
      status: 'OPEN' | 'REVIEWED' | 'ACCEPTED' | 'REJECTED' | 'COMPLETED' | 'DISMISSED';
      notes?: string;
    }
  ) =>
    request<StructuredRecommendation>(`/ai/recommendations/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  voiceCapabilities: () =>
    request<{
      sttConfigured: boolean;
      ttsConfigured: boolean;
      supportedLanguages: Array<{ code: string; label: string }>;
    }>('/ai/voice/capabilities'),
  voiceStt: (audioBlob: Blob, languageCode = 'unknown') => {
    const fd = new FormData();
    const ext = audioBlob.type.includes('mp4') ? 'm4a' : audioBlob.type.includes('ogg') ? 'ogg' : 'webm';
    fd.append('file', audioBlob, `voice-query.${ext}`);
    fd.append('languageCode', languageCode);
    return request<{
      transcript: string;
      languageCode: string;
      provider: string;
    }>('/ai/voice/stt', {
      method: 'POST',
      body: fd,
      timeoutMs: 20_000,
    });
  },
  voiceQuery: (payload: {
    question: string;
    conversationId?: string;
    preset?: string;
    startDate?: string;
    endDate?: string;
    languageCode?: string;
  }) =>
    request<{
      conversationId: string;
      reply: string;
      spokenText: string;
      keyFindings: string[];
      recommendations: StructuredRecommendation[];
      uncertaintyAndLimitations: string;
      providerUsed: string;
      languageCode: string;
      analyticsContext: {
        periodLabel: string;
        overallSuccessRate: number;
        grossTransactionValueInr: number;
        netProceedsInr: number;
        estimatedMdrCostInr: number;
      };
    }>('/ai/voice/query', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 20_000,
    }),
  voiceTts: (payload: { text: string; languageCode?: string }) =>
    request<{
      audioBase64: string;
      mimeType: string;
      languageCode: string;
      provider: string;
    }>('/ai/voice/tts', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 20_000,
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
  rewards: () => request<LoyaltyRewardsSummary>('/merchants/rewards'),
  claimReward: (rewardId: string) =>
    request<{ alreadyClaimed: boolean; summary: LoyaltyRewardsSummary }>(
      `/merchants/rewards/${encodeURIComponent(rewardId)}/claim`,
      { method: 'POST', body: JSON.stringify({}) }
    ),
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
