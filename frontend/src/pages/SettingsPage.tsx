import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useClerk } from '@clerk/react';
import { RotateCcw, Save, UserCheck } from 'lucide-react';
import { settingsApi } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import { PaymentChannel } from '../types';
import { channelLabel } from '../utils/format';
import {
  DemoDisclosureBanner,
  ErrorState,
  PageHeading,
  PageSkeleton,
} from '../components/shared/StateFeedback';
import { useToast } from '../components/shared/Toast';
import {
  Button,
  Card,
  CardHeader,
  ConfirmModal,
  Input,
  Select,
} from '../components/ui/primitives';

const CHANNELS: PaymentChannel[] = ['UPI', 'QR', 'DEBIT_CARD', 'CREDIT_CARD', 'WALLET', 'POS'];

export const SettingsPage: React.FC = () => {
  const { setMerchant, merchant, user } = useAppStore();
  const { openUserProfile } = useClerk();
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [category, setCategory] = useState('');
  const [city, setCity] = useState('');
  const [mdrRates, setMdrRates] = useState<Record<string, number>>({});
  const [provider, setProvider] = useState<'deterministic' | 'gemini' | 'sarvam'>('gemini');
  const [leakageAlerts, setLeakageAlerts] = useState(true);
  const [weeklyDigest, setWeeklyDigest] = useState(true);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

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
      queryClient.invalidateQueries();
      notify('Settings saved and MDR calculations updated.', 'success');
    },
    onError: (err) => {
      notify(err instanceof Error ? err.message : 'Unable to save settings', 'error');
    },
  });

  const resetMutation = useMutation({
    mutationFn: () => settingsApi.demoReset(),
    onSuccess: (res) => {
      setResetConfirmOpen(false);
      queryClient.invalidateQueries();
      notify(`${res.message} (${res.transactionsSeeded} transactions seeded)`, 'success');
    },
    onError: (err) => {
      setResetConfirmOpen(false);
      notify(err instanceof Error ? err.message : 'Demo reset failed', 'error');
    },
  });

  if (isLoading) return <PageSkeleton />;
  if (isError) {
    return (
      <div className="space-y-5">
        <PageHeading
          title="Settings"
          subtitle="Manage merchant profile, assumed MDR rates, AI preferences, and account."
        />
        <ErrorState
          message={error instanceof Error ? error.message : 'Unable to load settings'}
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Settings"
        subtitle="Manage merchant profile, configurable MDR assumptions, AI preferences, and account."
        breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Settings' }]}
        action={
          <Button
            variant="pillWhite"
            size="sm"
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending}
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            {saveMutation.isPending ? 'Saving...' : 'Save Changes'}
          </Button>
        }
      />

      <DemoDisclosureBanner text={data?.mdrDisclaimer} tone="warning" />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="rounded-[24px]">
          <CardHeader title="Merchant Profile" subtitle="Core business details & location" />
          <div className="space-y-3.5">
            <div>
              <label htmlFor="set-biz" className="mb-1 block text-xs font-medium text-[#172B4D]">
                Business Name
              </label>
              <Input
                id="set-biz"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="set-owner" className="mb-1 block text-xs font-medium text-[#172B4D]">
                Owner Name
              </label>
              <Input
                id="set-owner"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="set-cat" className="mb-1 block text-xs font-medium text-[#172B4D]">
                  Category
                </label>
                <Input
                  id="set-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="set-city" className="mb-1 block text-xs font-medium text-[#172B4D]">
                  City
                </label>
                <Input id="set-city" value={city} onChange={(e) => setCity(e.target.value)} />
              </div>
            </div>
          </div>
        </Card>

        <Card className="rounded-[24px]">
          <CardHeader
            title="Payment Preferences & Assumed MDR (%)"
            subtitle="Updating rates recalculates estimated MDR & net proceeds across transactions"
          />
          <div className="grid grid-cols-2 gap-3">
            {CHANNELS.map((ch) => (
              <div key={ch}>
                <label
                  htmlFor={`mdr-${ch}`}
                  className="mb-1 block text-xs font-medium text-[#172B4D]"
                >
                  {channelLabel(ch)} (%)
                </label>
                <Input
                  id={`mdr-${ch}`}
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

        <Card className="rounded-[24px]">
          <CardHeader
            title="AI Configuration & Notifications"
            subtitle="Select reasoning provider (with automatic deterministic fallback)"
          />
          <div className="space-y-4">
            <div>
              <label
                htmlFor="set-provider"
                className="mb-1 block text-xs font-medium text-[#172B4D]"
              >
                Preferred AI Reasoning Provider
              </label>
              <Select
                id="set-provider"
                className="w-full"
                value={provider}
                onChange={(e) =>
                  setProvider(e.target.value as 'deterministic' | 'gemini' | 'sarvam')
                }
              >
                <option value="sarvam">Sarvam AI (with Deterministic Fallback)</option>
                <option value="gemini">Gemini API (with Deterministic Fallback)</option>
                <option value="deterministic">Deterministic Engine Only (Offline Safe)</option>
              </Select>
            </div>

            <div className="space-y-2.5 text-xs">
              <label className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={leakageAlerts}
                  onChange={(e) => setLeakageAlerts(e.target.checked)}
                />
                <span>Enable leakage &amp; repeated-failure operational signals</span>
              </label>
              <label className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={weeklyDigest}
                  onChange={(e) => setWeeklyDigest(e.target.checked)}
                />
                <span>Weekly merchant payment-mix summary digest</span>
              </label>
            </div>
          </div>
        </Card>

        <Card className="rounded-[24px]">
          <CardHeader
            title="Account & Demo Sandbox"
            subtitle="Manage Clerk security settings or restore the Aarav Electronics demo dataset"
          />
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[#E5EDF3] bg-[#F2FAFD] p-4 text-xs">
              <div>
                <p className="font-semibold text-[#002970]">{user?.email || 'Clerk Account'}</p>
                <p className="text-[#718096]">Managed via Clerk Authentication</p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => openUserProfile()}>
                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Manage Account
              </Button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[#E5EDF3] p-4 text-xs">
              <div className="max-w-sm">
                <p className="font-semibold text-[#002970]">Reset Synthetic Demo Dataset</p>
                <p className="mt-0.5 text-[#718096]">
                  Restores initial recommendations, growth actions, and 90-day synthetic benchmark
                  data.
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setResetConfirmOpen(true)}
                disabled={resetMutation.isPending}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset Demo
              </Button>
            </div>
          </div>
        </Card>
      </div>

      <ConfirmModal
        open={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        onConfirm={() => resetMutation.mutate()}
        title="Reset Synthetic Demo Dataset?"
        description="This restores the Aarav Electronics synthetic dataset, benchmark merchants, and initial recommendations to their clean baseline state."
        confirmLabel="Reset Demo Data"
        confirmVariant="danger"
        loading={resetMutation.isPending}
      />
    </div>
  );
};
