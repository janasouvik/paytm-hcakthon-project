import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RotateCcw, Save } from 'lucide-react';
import { settingsApi } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import { PaymentChannel } from '../types';
import { channelLabel } from '../utils/format';
import {
  DemoDisclosureBanner,
  ErrorState,
  PageSkeleton,
} from '../components/shared/StateFeedback';
import { Button, Card, CardHeader, Input, Select } from '../components/ui/primitives';

const CHANNELS: PaymentChannel[] = ['UPI', 'QR', 'DEBIT_CARD', 'CREDIT_CARD', 'WALLET', 'POS'];

export const SettingsPage: React.FC = () => {
  const { setMerchant, merchant } = useAppStore();
  const queryClient = useQueryClient();

  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [category, setCategory] = useState('');
  const [city, setCity] = useState('');
  const [mdrRates, setMdrRates] = useState<Record<string, number>>({});
  const [provider, setProvider] = useState<'deterministic' | 'gemini' | 'sarvam'>('gemini');
  const [leakageAlerts, setLeakageAlerts] = useState(true);
  const [weeklyDigest, setWeeklyDigest] = useState(true);
  const [saveMessage, setSaveMessage] = useState('');

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['settings', merchant?._id],
    queryFn: () => settingsApi.get(),
  });

  useEffect(() => {
    if (data) {
      setBusinessName(data.merchant.businessName);
      setOwnerName(data.merchant.ownerName);
      setCategory(data.merchant.category);
      setCity(data.merchant.city);
      setMdrRates(data.merchant.mdrRates);
      setProvider(data.aiSettings?.preferredProvider || 'deterministic');
      setLeakageAlerts(data.notificationPrefs?.leakageAlerts ?? true);
      setWeeklyDigest(data.notificationPrefs?.weeklyDigest ?? true);
    }
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      settingsApi.update({
        businessName,
        ownerName,
        category,
        city,
        mdrRates,
        aiSettings: { preferredProvider: provider },
        notificationPrefs: { leakageAlerts, weeklyDigest },
      }),
    onSuccess: (res) => {
      setMerchant(res.merchant);
      setSaveMessage('Settings saved and MDR calculations updated across your workspace.');
      queryClient.invalidateQueries();
    },
  });

  const resetMutation = useMutation({
    mutationFn: () => settingsApi.demoReset(),
    onSuccess: (res) => {
      setSaveMessage(`${res.message} (${res.transactionsSeeded} transactions seeded)`);
      queryClient.invalidateQueries();
    },
  });

  if (isLoading) return <PageSkeleton />;
  if (isError) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Unable to load settings'}
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <div className="space-y-5">
      <DemoDisclosureBanner text={data?.mdrDisclaimer} tone="warning" />

      {saveMessage && (
        <div className="rounded-lg border border-[#bfe3d5] bg-status-successSoft px-4 py-2.5 text-xs text-status-success">
          {saveMessage}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Merchant Business Profile" subtitle="Core store identity & location" />
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-primary">
                Business Name
              </label>
              <Input value={businessName} onChange={(e) => setBusinessName(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-primary">Owner Name</label>
              <Input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-primary">Category</label>
                <Input value={category} onChange={(e) => setCategory(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-primary">City</label>
                <Input value={city} onChange={(e) => setCity(e.target.value)} />
              </div>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Configurable Prototype MDR Assumptions (%)"
            subtitle="Changes recalculate estimated MDR & net proceeds across transactions"
          />
          <div className="grid grid-cols-2 gap-3">
            {CHANNELS.map((ch) => (
              <div key={ch}>
                <label className="mb-1 block text-xs font-medium text-ink-primary">
                  {channelLabel(ch)} (%)
                </label>
                <Input
                  type="number"
                  step="0.05"
                  min={0}
                  max={10}
                  value={mdrRates[ch] ?? 0}
                  onChange={(e) =>
                    setMdrRates({ ...mdrRates, [ch]: Number(e.target.value) || 0 })
                  }
                  className="tabular-nums"
                />
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="AI Engine & Notification Preferences"
            subtitle="Choose reasoning adapter (auto-falls back to deterministic engine when offline)"
          />
          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-primary">
                Preferred AI Reasoning Provider
              </label>
              <Select
                className="w-full"
                value={provider}
                onChange={(e) =>
                  setProvider(e.target.value as 'deterministic' | 'gemini' | 'sarvam')
                }
              >
                <option value="gemini">Gemini API (with Deterministic Fallback)</option>
                <option value="sarvam">Sarvam AI Adapter (with Deterministic Fallback)</option>
                <option value="deterministic">Deterministic Engine Only (Offline Safe)</option>
              </Select>
            </div>

            <div className="space-y-2 text-xs">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={leakageAlerts}
                  onChange={(e) => setLeakageAlerts(e.target.checked)}
                />
                <span>Enable real-time leakage & repeated-failure notifications</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={weeklyDigest}
                  onChange={(e) => setWeeklyDigest(e.target.checked)}
                />
                <span>Weekly merchant payment-mix summary digest</span>
              </label>
            </div>

            <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
              <Save className="h-4 w-4" />
              {saveMutation.isPending ? 'Saving...' : 'Save All Settings'}
            </Button>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Demo Sandbox Controls"
            subtitle="Restore the original Aarav Electronics 90-day synthetic dataset"
          />
          <p className="mb-4 text-xs text-ink-secondary">
            Useful during hackathon demonstrations to restore initial pending recommendations,
            growth actions, and synthetic transactions after running live simulations or CSV imports.
          </p>
          <Button
            variant="secondary"
            onClick={() => resetMutation.mutate()}
            disabled={resetMutation.isPending}
          >
            <RotateCcw className="h-4 w-4" />
            {resetMutation.isPending ? 'Resetting Demo...' : 'One-Click Demo Data Reset'}
          </Button>
        </Card>
      </div>
    </div>
  );
};
