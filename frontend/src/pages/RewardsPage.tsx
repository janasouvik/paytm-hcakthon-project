import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  CheckCircle2,
  Crown,
  Gift,
  Lock,
  Plus,
  Sparkles,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { merchantsApi } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import { LoyaltyTierId } from '../types';
import { cn, formatCompactInr, formatDateTime, formatInr, formatPercent } from '../utils/format';
import {
  ErrorState,
  KpiMetric,
  PageHeading,
  PageSkeleton,
} from '../components/shared/StateFeedback';
import { useToast } from '../components/shared/Toast';
import { Badge, Button, Card, CardHeader } from '../components/ui/primitives';

const TIER_STYLES: Record<LoyaltyTierId, { badge: 'neutral' | 'info' | 'warning' | 'success'; accent: string }> = {
  BRONZE: { badge: 'neutral', accent: '#62748A' },
  SILVER: { badge: 'info', accent: '#007FC4' },
  GOLD: { badge: 'warning', accent: '#D99024' },
  PLATINUM: { badge: 'success', accent: '#16845B' },
};

export const RewardsPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { merchant } = useAppStore();
  const { notify } = useToast();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['rewards', merchant?._id],
    queryFn: () => merchantsApi.rewards(),
  });

  const claimMutation = useMutation({
    mutationFn: (rewardId: string) => merchantsApi.claimReward(rewardId),
    onSuccess: (res, rewardId) => {
      queryClient.setQueryData(['rewards', merchant?._id], res.summary);
      const claimedItem = res.summary.milestones.find((m) => m.rewardId === rewardId);
      notify(
        res.alreadyClaimed
          ? 'This milestone reward was already claimed.'
          : `Claimed "${claimedItem?.title || 'Reward'}" · Code: ${claimedItem?.rewardCode || ''}`,
        'success'
      );
    },
    onError: (err) => {
      notify(err instanceof Error ? err.message : 'Unable to claim reward right now.', 'error');
    },
  });

  if (isLoading) return <PageSkeleton />;
  if (isError || !data) {
    return (
      <div className="space-y-5">
        <PageHeading
          title="Paytm Merchant Loyalty & Rewards"
          subtitle="Earn tier upgrades, fee rebates, and Soundbox waivers as your Paytm sales grow."
        />
        <ErrorState
          message={error instanceof Error ? error.message : 'Failed to load loyalty rewards'}
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  const { currentTier, nextTier, tiers, metrics, milestones, leaderboard, motivationTip } = data;
  const tierStyle = TIER_STYLES[currentTier.id];

  return (
    <div className="space-y-6">
      <PageHeading
        title="Paytm Loyalty & Rewards"
        subtitle="Earn points, Soundbox waivers, MDR cashback vouchers, and fast-track capital unlocks by growing sales on Paytm rails."
        breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Loyalty & Rewards' }]}
        action={
          <Button variant="primary" size="sm" onClick={() => navigate('/checkout')}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Record Sale in Smart Checkout
          </Button>
        }
      />

      {/* Hero Tier Progress Banner */}
      <Card className="rounded-[24px] border-[#B8E6FA] bg-white p-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
          <div className="space-y-3 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#002970] text-[#00BAF2]">
                <Crown className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-[#007FC4]">
                    {data.businessName} · Active Loyalty Status
                  </span>
                  <Badge variant={tierStyle.badge}>{currentTier.name}</Badge>
                  {metrics.bonusMultiplierActive && (
                    <Badge variant="success">
                      <Zap className="h-3 w-3" aria-hidden="true" />
                      1.25x Points Multiplier
                    </Badge>
                  )}
                </div>
                <h2 className="mt-0.5 text-lg font-semibold text-[#002970]">{currentTier.tagline}</h2>
              </div>
            </div>

            <div className="space-y-1.5 rounded-[18px] border border-[#E5EDF3] bg-[#F2FAFD] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#002970]">
                  {nextTier
                    ? `Progress toward ${nextTier.name} (${formatCompactInr(nextTier.minSalesInr)})`
                    : 'Maximum Loyalty Tier Achieved'}
                </span>
                <span className="tabular-nums font-bold text-[#007FC4]">
                  {formatPercent(metrics.tierProgressPct, 1)}
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-white">
                <div
                  className="h-full rounded-full bg-[#00BAF2] transition-all"
                  style={{ width: `${Math.max(4, metrics.tierProgressPct)}%` }}
                />
              </div>
              <p className="text-[11px] leading-relaxed text-[#718096]">{motivationTip}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:col-span-5">
            <KpiMetric
              label="Paytm System Sales"
              value={formatCompactInr(metrics.paytmSalesInr)}
              subtext={`${metrics.paytmTxCount} settled Paytm tx (QR, UPI, POS, Wallet)`}
              className="bg-[#F2FAFD]"
            />
            <KpiMetric
              label="Paytm Loyalty Points"
              value={metrics.loyaltyPoints.toLocaleString('en-IN')}
              subtext={
                metrics.bonusMultiplierActive
                  ? '25% mix bonus active (>=60% share)'
                  : 'Reach 60% Paytm share for 1.25x pts'
              }
              className="bg-[#F2FAFD]"
            />
            <KpiMetric
              label="Paytm Mix Share"
              value={formatPercent(metrics.paytmMixSharePct, 1)}
              subtext={`QR+UPI: ${formatCompactInr(metrics.qrUpiSalesInr)}`}
              className="bg-[#F2FAFD]"
            />
            <KpiMetric
              label="Gold Coins Claimed"
              value={formatInr(metrics.totalClaimedBenefitInr)}
              subtext={
                metrics.unlockedRewardsCount > 0
                  ? `${metrics.claimedRewardsCount}/${milestones.length} claimed · ${metrics.unlockedRewardsCount} ready`
                  : `${metrics.claimedRewardsCount} of ${milestones.length} milestones claimed`
              }
              className="bg-[#F2FAFD]"
            />
          </div>
        </div>
      </Card>

      {/* Sales Milestone Rewards */}
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-white">
              Sales Milestone Rewards ({metrics.unlockedRewardsCount} Ready to Claim)
            </h3>
            <p className="text-xs text-white/80">
              Automatically unlocked as your settled Paytm sales cross each milestone threshold.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {milestones.map((m) => {
            const isClaimed = m.status === 'CLAIMED';
            const isUnlocked = m.status === 'UNLOCKED';

            return (
              <Card
                key={m.rewardId}
                className={cn(
                  'flex flex-col justify-between rounded-[22px] p-5',
                  isUnlocked && 'border-2 border-[#00BAF2] ring-2 ring-[#00BAF2]/20',
                  isClaimed && 'border-[#BFE3D5] bg-[#F8FCFA]'
                )}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div
                        className={cn(
                          'flex h-8 w-8 items-center justify-center rounded-xl',
                          isClaimed
                            ? 'bg-[#E8F5EF] text-[#16845B]'
                            : isUnlocked
                              ? 'bg-[#E6F8FE] text-[#002970]'
                              : 'bg-[#F1F5F9] text-[#718096]'
                        )}
                      >
                        {isClaimed ? (
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        ) : isUnlocked ? (
                          <Gift className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Lock className="h-4 w-4" aria-hidden="true" />
                        )}
                      </div>
                      <span className="text-[11px] font-semibold text-[#718096]">
                        {m.tierLabel}
                      </span>
                    </div>
                    <Badge
                      variant={isClaimed ? 'success' : isUnlocked ? 'info' : 'neutral'}
                    >
                      {isClaimed ? 'Claimed' : isUnlocked ? 'Unlocked' : 'Locked'}
                    </Badge>
                  </div>

                  <h4 className="mt-3 text-base font-semibold text-[#002970]">{m.title}</h4>
                  <p className="mt-1 text-xs leading-relaxed text-[#718096]">{m.description}</p>

                  <div className="mt-3 rounded-[14px] border border-[#E5EDF3] bg-[#F2FAFD] px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-medium text-[#718096]">
                        {m.rewardType === 'GOLD_COINS'
                          ? 'Paytm Loyalty Gold Coins'
                          : 'Paytm Ecosystem Perk'}
                      </p>
                      {m.rewardType === 'GOLD_COINS' && m.goldCoinRatePct !== null && (
                        <Badge variant="warning">
                          {m.goldCoinRatePct}% + ₹{m.shagunBonusInr ?? 1} Shagun
                        </Badge>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs font-semibold text-[#002970]">{m.benefitLabel}</p>
                    {m.rewardType === 'GOLD_COINS' && m.goldCoinRatePct !== null && (
                      <p className="mt-0.5 text-[10px] text-[#718096] tabular-nums">
                        {m.goldCoinRatePct}% of {formatCompactInr(m.thresholdInr)} (
                        {formatInr(m.benefitValueInr - (m.shagunBonusInr ?? 1))}) + ₹
                        {m.shagunBonusInr ?? 1} Shagun = {formatInr(m.benefitValueInr)}
                      </p>
                    )}
                  </div>

                  {/* Milestone Progress */}
                  <div className="mt-3 space-y-1">
                    <div className="flex items-center justify-between text-[11px] tabular-nums">
                      <span className="text-[#718096]">
                        {formatCompactInr(m.currentValueInr)} / {formatCompactInr(m.thresholdInr)}
                      </span>
                      <span className="font-semibold text-[#002970]">
                        {formatPercent(m.progressPct, 0)}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#E5EDF3]">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all',
                          isClaimed
                            ? 'bg-[#16845B]'
                            : isUnlocked
                              ? 'bg-[#00BAF2]'
                              : 'bg-[#002970]/60'
                        )}
                        style={{ width: `${Math.max(3, m.progressPct)}%` }}
                      />
                    </div>
                    {!isClaimed && m.remainingInr > 0 && (
                      <p className="text-[11px] text-[#718096] tabular-nums">
                        {formatInr(m.remainingInr)} more needed to unlock
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-4">
                  {isClaimed ? (
                    <div className="rounded-[14px] border border-[#BFE3D5] bg-[#E8F5EF] px-3 py-2 text-center">
                      <p className="font-mono text-xs font-bold text-[#16845B]">{m.rewardCode}</p>
                      {m.claimedAt && (
                        <p className="mt-0.5 text-[10px] text-[#16845B]">
                          Claimed {formatDateTime(m.claimedAt)}
                        </p>
                      )}
                    </div>
                  ) : isUnlocked ? (
                    <Button
                      variant="primary"
                      size="md"
                      className="w-full"
                      disabled={claimMutation.isPending}
                      onClick={() => claimMutation.mutate(m.rewardId)}
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      {claimMutation.isPending ? 'Claiming...' : 'Claim Reward'}
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      size="md"
                      className="w-full"
                      onClick={() => navigate('/checkout')}
                    >
                      <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                      Grow Paytm Sales
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Tiers Roadmap & Ecosystem Standings */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="rounded-[24px] lg:col-span-6">
          <CardHeader
            title="Paytm Partner Tier Roadmap"
            subtitle="Higher Paytm acceptance volume unlocks lower friction and capital access"
          />
          <div className="space-y-3">
            {tiers.map((tier) => {
              const isCurrent = tier.id === currentTier.id;
              return (
                <div
                  key={tier.id}
                  className={cn(
                    'rounded-[16px] border p-3.5',
                    isCurrent
                      ? 'border-[#00BAF2] bg-[#F2FAFD]'
                      : 'border-[#E5EDF3] bg-white'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Award
                        className={cn(
                          'h-4 w-4',
                          isCurrent ? 'text-[#007FC4]' : 'text-[#718096]'
                        )}
                        aria-hidden="true"
                      />
                      <span className="text-xs font-semibold text-[#002970]">{tier.name}</span>
                      {isCurrent && <Badge variant="info">Current Tier</Badge>}
                    </div>
                    <span className="tabular-nums text-xs font-semibold text-[#002970]">
                      {tier.minSalesInr === 0
                        ? 'Starter'
                        : `${formatCompactInr(tier.minSalesInr)}+ Paytm Sales`}
                    </span>
                  </div>
                  <ul className="mt-2 space-y-1 text-[11px] text-[#718096]">
                    {tier.perks.map((perk) => (
                      <li key={perk}>• {perk}</li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="rounded-[24px] lg:col-span-6">
          <CardHeader
            title="Loyal Merchant Standings"
            subtitle="Ranked by settled Paytm-rail sales across workspace cohorts"
          />
          <div className="divide-y divide-[#E5EDF3]">
            {leaderboard.map((row, idx) => (
              <div
                key={row.merchantId}
                className={cn(
                  'flex items-center justify-between gap-3 px-2 py-3 text-xs',
                  row.isCurrentMerchant && 'rounded-xl bg-[#E6F8FE] px-3'
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#002970] text-[11px] font-bold text-white">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#002970]">
                      {row.businessName}
                      {row.isCurrentMerchant && ' (You)'}
                    </p>
                    <p className="text-[11px] text-[#718096]">
                      {row.city} · {row.tierName} · {formatPercent(row.paytmMixSharePct, 0)} Paytm mix
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  <p className="font-semibold text-[#002970]">
                    {formatCompactInr(row.paytmSalesInr)}
                  </p>
                  <p className="text-[11px] text-[#007FC4]">
                    {row.loyaltyPoints.toLocaleString('en-IN')} pts
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <p className="text-center text-[11px] text-white/75">{data.prototypeDisclaimer}</p>
    </div>
  );
};
