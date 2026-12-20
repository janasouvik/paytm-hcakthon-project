import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Lock,
  ShieldCheck,
  Smartphone,
  Wallet,
  XCircle,
} from 'lucide-react';
import { transactionsApi } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import { PaymentChannel } from '../types';
import { channelLabel, cn, formatDateTime, formatInr } from '../utils/format';
import { BrandMark } from '../components/shared/BrandMark';
import { DemoDisclosureBanner, ErrorState, PageHeading, PageSkeleton } from '../components/shared/StateFeedback';
import { Badge, Button, Card } from '../components/ui/primitives';

const ALL_CHANNELS: PaymentChannel[] = [
  'QR',
  'UPI',
  'WALLET',
  'DEBIT_CARD',
  'POS',
  'CREDIT_CARD',
];

const DEFAULT_MDR_MAP: Record<PaymentChannel, number> = {
  UPI: 0.15,
  QR: 0.1,
  DEBIT_CARD: 0.85,
  CREDIT_CARD: 1.95,
  WALLET: 1.2,
  POS: 1.45,
};

const PROCESSING_STEPS = [
  { threshold: 0, label: 'Initiating payment.' },
  { threshold: 25, label: 'Connecting to payment service.' },
  { threshold: 55, label: 'Verifying payment response.' },
  { threshold: 82, label: 'Confirming transaction.' },
];

function channelIcon(channel: PaymentChannel) {
  if (channel === 'UPI' || channel === 'QR') {
    return <Smartphone className="h-4 w-4" aria-hidden="true" />;
  }
  if (channel === 'WALLET') {
    return <Wallet className="h-4 w-4" aria-hidden="true" />;
  }
  return <CreditCard className="h-4 w-4" aria-hidden="true" />;
}

export const CheckoutPaymentPage: React.FC = () => {
  const { orderId = '' } = useParams<{ orderId: string }>();
  const [searchParams] = useSearchParams();
  const isRetryMode = searchParams.get('retry') === '1';
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { merchant } = useAppStore();

  const [selectedChannel, setSelectedChannel] = useState<PaymentChannel | null>(null);
  const [showChannelPicker, setShowChannelPicker] = useState(false);
  const [outcomeMode, setOutcomeMode] = useState<'SUCCESS' | 'FAILED'>('SUCCESS');
  const [progressPct, setProgressPct] = useState(8);
  const [completeError, setCompleteError] = useState('');

  const payClickLockRef = useRef(false);
  const completionLockRef = useRef(false);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['checkout-order', orderId],
    queryFn: () => transactionsApi.getCheckoutOrder(orderId),
    enabled: Boolean(orderId),
    retry: false,
  });

  const order = data?.order;

  useEffect(() => {
    if (!order) return;
    setSelectedChannel((prev) => prev || order.channel);
    if (order.status === 'FAILED' && isRetryMode) {
      setOutcomeMode('SUCCESS');
    } else if (order.status === 'CREATED') {
      setOutcomeMode(order.simulatedOutcome || 'SUCCESS');
    }
  }, [order, isRetryMode]);

  const startPayMutation = useMutation({
    mutationFn: () =>
      transactionsApi.startCheckoutPayment(orderId, {
        channel: selectedChannel || order?.channel,
        simulatedOutcome: outcomeMode,
      }),
    onSuccess: (res) => {
      queryClient.setQueryData(['checkout-order', orderId], {
        order: res.order,
        transaction: null,
      });
      payClickLockRef.current = false;
    },
    onError: () => {
      payClickLockRef.current = false;
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => transactionsApi.cancelCheckoutOrder(orderId),
    onSuccess: (cancelledOrder) => {
      queryClient.setQueryData(['checkout-order', orderId], {
        order: cancelledOrder,
        transaction: null,
      });
    },
  });

  // Reset completion guard if a retry transitions back to PROCESSING
  useEffect(() => {
    if (order?.status === 'PROCESSING') {
      completionLockRef.current = false;
      setCompleteError('');
    }
  }, [order?.status, order?.activeAttemptId]);

  // Synchronized 5–10s server-anchored processing progression (safe across browser refreshes)
  useEffect(() => {
    if (!order || order.status !== 'PROCESSING') return;

    const startedMs = order.processingStartedAt
      ? new Date(order.processingStartedAt).getTime()
      : Date.now();
    const targetEndMs = order.processingCompleteAt
      ? new Date(order.processingCompleteAt).getTime()
      : startedMs + 6000;
    const totalSpanMs = Math.max(1000, targetEndMs - startedMs);

    const finalizeOnce = async () => {
      if (completionLockRef.current) return;
      completionLockRef.current = true;
      setProgressPct(100);
      try {
        const res = await transactionsApi.completeCheckoutPayment(order.orderId);
        queryClient.setQueryData(['checkout-order', order.orderId], res);
        if (res.order.status === 'SUCCESS') {
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ['transactions'], refetchType: 'all' }),
            queryClient.invalidateQueries({ queryKey: ['dashboard'], refetchType: 'all' }),
            queryClient.invalidateQueries({ queryKey: ['channels'], refetchType: 'all' }),
            queryClient.invalidateQueries({ queryKey: ['reports'], refetchType: 'all' }),
            queryClient.invalidateQueries({ queryKey: ['payments'], refetchType: 'all' }),
            queryClient.invalidateQueries({ queryKey: ['rewards'], refetchType: 'all' }),
            queryClient.invalidateQueries({ queryKey: ['dashboard-leakage-count'], refetchType: 'all' }),
            queryClient.invalidateQueries({ queryKey: ['header-leakage-alerts'], refetchType: 'all' }),
          ]);
        }
        navigate(`/checkout/result/${order.orderId}`, { replace: true });
      } catch (err) {
        completionLockRef.current = false;
        setCompleteError(
          err instanceof Error ? err.message : 'Unable to confirm payment status. Please retry.'
        );
      }
    };

    const updateProgress = () => {
      const now = Date.now();
      const elapsed = Math.max(0, now - startedMs);
      const ratio = Math.min(0.98, elapsed / totalSpanMs);
      setProgressPct(Math.max(8, Math.round(ratio * 100)));
      if (now >= targetEndMs) {
        void finalizeOnce();
      }
    };

    updateProgress();
    const intervalId = window.setInterval(updateProgress, 180);
    return () => window.clearInterval(intervalId);
  }, [order, navigate, queryClient]);

  const effectiveChannel = selectedChannel || order?.channel || 'QR';
  const previewRates = useMemo(() => {
    if (!order) return null;
    const rate = merchant?.mdrRates?.[effectiveChannel] ?? DEFAULT_MDR_MAP[effectiveChannel];
    const mdrAmt = Number(((order.amount * rate) / 100).toFixed(2));
    const netAmt = Number(Math.max(0, order.amount - mdrAmt).toFixed(2));
    return { rate, mdrAmt, netAmt };
  }, [order, effectiveChannel, merchant?.mdrRates]);

  if (isLoading) return <PageSkeleton />;
  if (isError || !order) {
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <PageHeading
          title="Customer Checkout"
          subtitle="Unable to retrieve checkout order details."
          breadcrumbs={[{ label: 'Smart Checkout', to: '/checkout' }, { label: 'Checkout' }]}
        />
        <ErrorState
          message={error instanceof Error ? error.message : 'Checkout order was not found.'}
          onRetry={() => refetch()}
        />
        <Button variant="pillWhite" size="sm" onClick={() => navigate('/checkout')}>
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Return to Smart Checkout
        </Button>
      </div>
    );
  }

  // Completed orders do not re-process unless explicitly retrying a failed payment
  if (order.status === 'SUCCESS' || (order.status === 'FAILED' && !isRetryMode)) {
    return <Navigate to={`/checkout/result/${order.orderId}`} replace />;
  }

  if (order.status === 'CANCELLED') {
    return (
      <div className="mx-auto max-w-xl space-y-6">
        <PageHeading
          title="Payment Cancelled"
          subtitle="This payment attempt was cancelled before settlement."
          breadcrumbs={[{ label: 'Smart Checkout', to: '/checkout' }, { label: order.orderId }]}
        />
        <Card className="rounded-[24px] p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FDECEC] text-[#DC4545]">
            <XCircle className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-3 text-lg font-semibold text-[#002970]">Payment Cancelled</h2>
          <p className="mt-1 text-xs text-[#718096]">
            Order <span className="font-mono font-medium text-[#172B4D]">{order.orderId}</span> for{' '}
            <strong>{order.productName}</strong> ({formatInr(order.amount, 2)}) was cancelled. No
            transaction was recorded.
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <Button variant="primary" onClick={() => navigate('/checkout')}>
              Return to Smart Checkout
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (order.status === 'PROCESSING') {
    const currentStepIndex = PROCESSING_STEPS.reduce(
      (acc, step, idx) => (progressPct >= step.threshold ? idx : acc),
      0
    );
    const radius = 38;
    const circumference = 2 * Math.PI * radius;
    const strokeOffset = circumference - (progressPct / 100) * circumference;

    return (
      <div className="mx-auto max-w-xl space-y-6">
        <PageHeading
          title="Authorizing Payment"
          subtitle="Simulated payment gateway processing in progress."
          breadcrumbs={[{ label: 'Smart Checkout', to: '/checkout' }, { label: order.orderId }]}
        />

        <Card className="rounded-[24px] p-8 text-center">
          <div className="mx-auto flex flex-col items-center">
            <div className="relative flex h-24 w-24 items-center justify-center">
              <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96" aria-hidden="true">
                <circle
                  cx="48"
                  cy="48"
                  r={radius}
                  stroke="#E5EDF3"
                  strokeWidth="6"
                  fill="none"
                />
                <circle
                  cx="48"
                  cy="48"
                  r={radius}
                  stroke="#00BAF2"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeOffset}
                  fill="none"
                  className="transition-all duration-200"
                />
              </svg>
              <span className="absolute tabular-nums text-sm font-bold text-[#002970]">
                {progressPct}%
              </span>
            </div>

            <h2 className="mt-5 text-xl font-semibold text-[#002970]">Processing your payment</h2>
            <p className="mt-1 tabular-nums text-2xl font-bold text-[#002970]">
              {formatInr(order.amount, 2)}
            </p>
            <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-[#B8E6FA] bg-[#E6F8FE] px-3 py-1 text-xs font-semibold text-[#002970]">
              {channelIcon(order.channel)}
              <span>{channelLabel(order.channel)}</span>
            </div>

            <div className="mt-6 w-full space-y-2 rounded-[18px] border border-[#E5EDF3] bg-[#F2FAFD] p-4 text-left text-xs">
              {PROCESSING_STEPS.map((step, idx) => {
                const done = idx < currentStepIndex;
                const active = idx === currentStepIndex;
                return (
                  <div key={step.label} className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          'inline-block h-2 w-2 rounded-full',
                          done
                            ? 'bg-[#16845B]'
                            : active
                              ? 'animate-pulse bg-[#00BAF2]'
                              : 'bg-[#CBD5E1]'
                        )}
                      />
                      <span
                        className={cn(
                          done || active ? 'font-semibold text-[#002970]' : 'text-[#718096]'
                        )}
                      >
                        {idx + 1}. {step.label}
                      </span>
                    </div>
                    {done && (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#16845B]" aria-hidden="true" />
                    )}
                  </div>
                );
              })}
            </div>

            {completeError && (
              <div className="mt-4 w-full">
                <ErrorState
                  message={completeError}
                  onRetry={() => {
                    completionLockRef.current = false;
                    setCompleteError('');
                    void refetch();
                  }}
                />
              </div>
            )}

            <p className="mt-5 text-[11px] text-[#718096]">
              Order <span className="font-mono">{order.orderId}</span> · Attempt{' '}
              <span className="font-mono">{order.activeAttemptId}</span> · Please do not close
              this window.
            </p>
          </div>
        </Card>
      </div>
    );
  }

  const handlePayNow = () => {
    if (payClickLockRef.current || startPayMutation.isPending) return;
    payClickLockRef.current = true;
    startPayMutation.mutate();
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeading
        title="Customer Checkout"
        subtitle="Review payment summary and authorize transaction through pocket Gateway."
        breadcrumbs={[
          { label: 'Smart Checkout', to: '/checkout' },
          { label: order.orderId },
        ]}
      />

      <DemoDisclosureBanner
        text="Payment Gateway Simulation: Authorizing completes a prototype payment lifecycle in this workspace without moving real funds."
        tone="warning"
      />

      <Card className="rounded-[24px] p-6">
        {/* Merchant & Order Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EDF3] pb-4">
          <BrandMark
            size="md"
            tone="dark"
            subtitle={`${order.merchantBusinessName} · Verified Merchant`}
          />
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-[#E5EDF3] bg-[#F2FAFD] px-3 py-1 font-mono text-[11px] font-semibold text-[#002970]">
              {order.orderId}
            </span>
            <Badge variant="info">
              <Lock className="h-3 w-3" aria-hidden="true" />
              Simulated Gateway
            </Badge>
          </div>
        </div>

        {/* Review Summary Grid */}
        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div className="rounded-[18px] border border-[#E5EDF3] bg-[#F2FAFD] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#718096]">
                Selected Payment Method
              </p>
              <div className="mt-2 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#002970] text-[#00BAF2]">
                    {channelIcon(effectiveChannel)}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#002970]">
                      {channelLabel(effectiveChannel)}
                    </p>
                    <p className="text-[11px] text-[#718096]">
                      T+{order.settlementDays} Settlement · Est. MDR {previewRates?.rate.toFixed(2)}%
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowChannelPicker((v) => !v)}
                >
                  {showChannelPicker ? 'Keep Selected' : 'Change'}
                </Button>
              </div>

              {showChannelPicker && (
                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[#E5EDF3] pt-3">
                  {ALL_CHANNELS.map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => {
                        setSelectedChannel(ch);
                        setShowChannelPicker(false);
                      }}
                      className={cn(
                        'flex items-center gap-2 rounded-[12px] border px-3 py-2 text-left text-xs font-medium transition-colors',
                        effectiveChannel === ch
                          ? 'border-[#00BAF2] bg-[#E6F8FE] font-semibold text-[#002970]'
                          : 'border-[#E5EDF3] bg-white text-[#172B4D] hover:bg-[#F2FAFD]'
                      )}
                    >
                      {channelIcon(ch)}
                      <span className="truncate">{channelLabel(ch)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="divide-y divide-[#E5EDF3] rounded-[18px] border border-[#E5EDF3] bg-white px-4 text-xs">
              {[
                ['Product / Service', order.productName],
                ['Order ID', order.orderId],
                ['Customer Reference', order.customerRef],
                ['Created At', formatDateTime(order.createdAt)],
                [
                  'Est. Prototype MDR',
                  `${previewRates?.rate.toFixed(2)}% (${formatInr(previewRates?.mdrAmt || 0, 2)})`,
                ],
                ['Est. Net Merchant Proceeds', formatInr(previewRates?.netAmt || 0, 2)],
              ].map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="text-[#718096]">{k}</span>
                  <span className="text-right font-medium text-[#172B4D] tabular-nums">{v}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Right Pay Box */}
          <div className="flex flex-col justify-between rounded-[20px] border border-[#B8E6FA] bg-[#F2FAFD] p-5 lg:col-span-5">
            <div>
              <p className="text-xs font-medium text-[#718096]">Total Amount Payable</p>
              <p className="mt-1 tabular-nums text-3xl font-bold tracking-tight text-[#002970]">
                {formatInr(order.amount, 2)}
              </p>
              <p className="mt-1 text-[11px] text-[#718096]">
                Paying to <strong>{order.merchantBusinessName}</strong>
              </p>

              {/* Prototype Outcome Selector for Testing Failure/Retry */}
              <div className="mt-4 rounded-[14px] border border-[#E5EDF3] bg-white p-3 text-xs">
                <p className="mb-1.5 text-[11px] font-medium text-[#718096]">
                  Prototype Test Outcome
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setOutcomeMode('SUCCESS')}
                    className={cn(
                      'rounded-[10px] py-1.5 text-xs font-semibold transition-colors',
                      outcomeMode === 'SUCCESS'
                        ? 'bg-[#16845B] text-white'
                        : 'bg-[#F2FAFD] text-[#718096]'
                    )}
                  >
                    Simulate Success
                  </button>
                  <button
                    type="button"
                    onClick={() => setOutcomeMode('FAILED')}
                    className={cn(
                      'rounded-[10px] py-1.5 text-xs font-semibold transition-colors',
                      outcomeMode === 'FAILED'
                        ? 'bg-[#DC4545] text-white'
                        : 'bg-[#F2FAFD] text-[#718096]'
                    )}
                  >
                    Simulate Failure
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-6 space-y-2.5">
              {(startPayMutation.isError || cancelMutation.isError) && (
                <ErrorState
                  message={
                    (startPayMutation.error instanceof Error && startPayMutation.error.message) ||
                    (cancelMutation.error instanceof Error && cancelMutation.error.message) ||
                    'Unable to process gateway action.'
                  }
                />
              )}

              <Button
                type="button"
                variant="primary"
                size="lg"
                className="w-full"
                disabled={startPayMutation.isPending || cancelMutation.isPending}
                onClick={handlePayNow}
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                {startPayMutation.isPending
                  ? 'Initiating Payment...'
                  : `Pay Now · ${formatInr(order.amount, 2)}`}
              </Button>

              <Button
                type="button"
                variant="secondary"
                size="md"
                className="w-full"
                disabled={startPayMutation.isPending || cancelMutation.isPending}
                onClick={() => cancelMutation.mutate()}
              >
                Cancel Payment
              </Button>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
};
