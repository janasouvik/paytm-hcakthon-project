import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Bot,
  CalendarClock,
  CheckCircle2,
  IndianRupee,
  Package,
  Receipt,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { transactionsApi } from '../services/api';
import { CheckoutAnalysisResult, CheckoutChannelOption, TransactionItem } from '../types';
import { channelLabel, cn, formatDateTime, formatInr, formatPercent } from '../utils/format';
import { ErrorState, PageHeading } from '../components/shared/StateFeedback';
import { useToast } from '../components/shared/Toast';
import { Badge, Button, Card, CardHeader, Input, StatusIndicator } from '../components/ui/primitives';

const QUICK_SAMPLES = [
  { productName: 'Sony 43-inch 4K Smart TV', price: '42990', costPrice: '36500' },
  { productName: 'Apple AirPods Pro (2nd Gen)', price: '24900', costPrice: '21200' },
  { productName: 'Mixer Grinder 750W', price: '4499', costPrice: '' },
];

export const SmartCheckoutPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const [productName, setProductName] = useState('');
  const [price, setPrice] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [customerRef, setCustomerRef] = useState('');
  const [liveNow, setLiveNow] = useState(() => new Date());
  const [capturedIso, setCapturedIso] = useState<string | null>(null);
  const [recordStatus, setRecordStatus] = useState<'SUCCESS' | 'FAILED'>('SUCCESS');

  const [analysis, setAnalysis] = useState<CheckoutAnalysisResult | null>(null);
  const [recordedTx, setRecordedTx] = useState<TransactionItem | null>(null);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (analysis || recordedTx) return;
    const timer = window.setInterval(() => setLiveNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, [analysis, recordedTx]);

  const analyzeMutation = useMutation({
    mutationFn: (payload: {
      productName: string;
      price: number;
      costPrice?: number;
      customerRef?: string;
      timestamp: string;
    }) => transactionsApi.analyzeCheckout(payload),
    onSuccess: (data) => {
      setAnalysis(data);
      setRecordedTx(null);
    },
  });

  const recordMutation = useMutation({
    mutationFn: (opt: CheckoutChannelOption) =>
      transactionsApi.recordCheckout({
        productName: analysis!.productName,
        price: analysis!.price,
        costPrice: analysis!.costPrice ?? undefined,
        channel: opt.channel,
        status: recordStatus,
        customerRef: customerRef.trim() || undefined,
        timestamp: analysis!.capturedAt,
      }),
    onSuccess: async (tx) => {
      setRecordedTx(tx);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['transactions'], refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'], refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: ['payments'], refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: ['rewards'], refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-leakage-count'], refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: ['header-leakage-alerts'], refetchType: 'all' }),
      ]);
      notify(
        `Saved ${channelLabel(tx.channel)} transaction (${tx.transactionId}) to history.`,
        'success'
      );
    },
  });

  const handleContinue = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const trimmedName = productName.trim();
    const numericPrice = Number(price);
    const hasCost = costPrice.trim() !== '';
    const numericCost = hasCost ? Number(costPrice) : undefined;

    if (trimmedName.length < 2) {
      setFormError('Please enter the product name the customer wants to buy.');
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setFormError('Please enter a valid selling price greater than ₹0.');
      return;
    }
    if (hasCost && (!Number.isFinite(numericCost) || numericCost! < 0)) {
      setFormError('Product cost must be ₹0 or higher.');
      return;
    }

    const nowIso = new Date().toISOString();
    setCapturedIso(nowIso);
    analyzeMutation.mutate({
      productName: trimmedName,
      price: numericPrice,
      costPrice: numericCost,
      customerRef: customerRef.trim() || undefined,
      timestamp: nowIso,
    });
  };

  const handleReset = () => {
    setProductName('');
    setPrice('');
    setCostPrice('');
    setCustomerRef('');
    setCapturedIso(null);
    setAnalysis(null);
    setRecordedTx(null);
    setRecordStatus('SUCCESS');
    setFormError('');
    setLiveNow(new Date());
  };

  const displayTimestamp = capturedIso || liveNow.toISOString();

  return (
    <div className="space-y-6">
      <PageHeading
        title="Smart Checkout & AI Margin Advisor"
        subtitle="Enter the product and selling price—system date & time are captured automatically, AI evaluates profit margins across every payment rail, and your chosen method saves straight to Transaction History."
        breadcrumbs={[
          { label: 'Dashboard', to: '/dashboard' },
          { label: 'Transactions', to: '/transactions' },
          { label: 'Smart Checkout' },
        ]}
        action={
          <Button variant="pillWhite" size="sm" onClick={() => navigate('/transactions')}>
            <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
            Transaction History
          </Button>
        }
      />

      {/* Step 1: Product & Price Form */}
      {!analysis && !recordedTx && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card className="rounded-[24px] lg:col-span-7">
            <CardHeader
              title="Step 1 · Customer Purchase Details"
              subtitle="Tell us what the customer is buying and the price. Date and time are fetched automatically."
              action={
                <Badge variant="info" dot>
                  Auto Clock Active
                </Badge>
              }
            />

            <form onSubmit={handleContinue} className="space-y-4">
              {/* Auto-fetched Date & Time */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[#B8E6FA] bg-[#F2FAFD] px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E6F8FE] text-[#002970]">
                    <CalendarClock className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-[#718096]">
                      System Date &amp; Time (Auto-Fetched)
                    </p>
                    <p className="tabular-nums text-xs font-semibold text-[#002970]">
                      {liveNow.toLocaleString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}{' '}
                      IST
                    </p>
                  </div>
                </div>
                <Badge variant="success">Live Synced</Badge>
              </div>

              <div>
                <label
                  htmlFor="checkout-product"
                  className="mb-1.5 block text-xs font-semibold text-[#002970]"
                >
                  Product Name *
                </label>
                <Input
                  id="checkout-product"
                  placeholder="e.g., Samsung 43-inch 4K TV, Apple AirPods Pro..."
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="checkout-price"
                    className="mb-1.5 block text-xs font-semibold text-[#002970]"
                  >
                    Selling Price (INR) *
                  </label>
                  <Input
                    id="checkout-price"
                    type="number"
                    min={1}
                    step="0.01"
                    placeholder="e.g., 24900"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="tabular-nums"
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor="checkout-cost"
                    className="mb-1.5 block text-xs font-semibold text-[#002970]"
                  >
                    Product Cost / COGS (INR){' '}
                    <span className="font-normal text-[#718096]">(Optional)</span>
                  </label>
                  <Input
                    id="checkout-cost"
                    type="number"
                    min={0}
                    step="0.01"
                    placeholder="e.g., 21200 for exact net profit"
                    value={costPrice}
                    onChange={(e) => setCostPrice(e.target.value)}
                    className="tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="checkout-customer"
                  className="mb-1.5 block text-xs font-semibold text-[#002970]"
                >
                  Customer Reference / Phone{' '}
                  <span className="font-normal text-[#718096]">(Optional)</span>
                </label>
                <Input
                  id="checkout-customer"
                  placeholder="Leave blank to auto-generate walk-in customer ID"
                  value={customerRef}
                  onChange={(e) => setCustomerRef(e.target.value)}
                />
              </div>

              {(formError || analyzeMutation.isError) && (
                <ErrorState
                  message={
                    formError ||
                    (analyzeMutation.error instanceof Error
                      ? analyzeMutation.error.message
                      : 'Failed to analyze payment margins.')
                  }
                />
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <span className="text-[11px] text-[#718096]">
                  Uses your configured MDR rates &amp; 90-day acceptance telemetry.
                </span>
                <Button
                  type="submit"
                  size="lg"
                  disabled={analyzeMutation.isPending}
                >
                  {analyzeMutation.isPending ? 'Analyzing Profit Margins...' : 'Continue'}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </form>
          </Card>

          {/* Right Helper Card */}
          <Card className="rounded-[24px] lg:col-span-5">
            <CardHeader
              title="Quick Demo Presets"
              subtitle="Click any item below to prefill product, price, and cost."
            />
            <div className="space-y-2.5">
              {QUICK_SAMPLES.map((sample) => (
                <button
                  key={sample.productName}
                  type="button"
                  onClick={() => {
                    setProductName(sample.productName);
                    setPrice(sample.price);
                    setCostPrice(sample.costPrice);
                    setFormError('');
                  }}
                  className="flex w-full items-center justify-between rounded-[16px] border border-[#E5EDF3] bg-[#F2FAFD] px-4 py-3 text-left transition-colors hover:border-[#00BAF2] hover:bg-[#E6F8FE]"
                >
                  <div className="min-w-0 pr-3">
                    <p className="truncate text-xs font-semibold text-[#002970]">
                      {sample.productName}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#718096]">
                      {sample.costPrice
                        ? `Cost: ${formatInr(Number(sample.costPrice))}`
                        : 'Payment margin mode (no COGS)'}
                    </p>
                  </div>
                  <span className="shrink-0 tabular-nums text-xs font-bold text-[#002970]">
                    {formatInr(Number(sample.price))}
                  </span>
                </button>
              ))}
            </div>

            <div className="mt-5 rounded-[16px] border border-[#E5EDF3] bg-white p-4">
              <p className="text-xs font-semibold text-[#002970]">How AI Margin Analysis Works</p>
              <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-[#718096]">
                <li>1. System automatically locks current date &amp; time.</li>
                <li>2. Backend calculates exact MDR cost, net proceeds &amp; profit margin across UPI, QR, Cards, Wallets, and POS.</li>
                <li>3. AI highlights the highest-margin rail and acceptance risk.</li>
                <li>4. Selecting a payment method records the transaction into History.</li>
              </ul>
            </div>
          </Card>
        </div>
      )}

      {/* Step 2: AI Margin Analysis & Channel Selection */}
      {analysis && !recordedTx && (
        <div className="space-y-5">
          {/* Summary Bar */}
          <Card className="rounded-[22px] p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-5">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E6F8FE] text-[#002970]">
                    <Package className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-[11px] text-[#718096]">Product</p>
                    <p className="text-sm font-semibold text-[#002970]">{analysis.productName}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E8F5EF] text-[#16845B]">
                    <IndianRupee className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-[11px] text-[#718096]">Selling Price</p>
                    <p className="tabular-nums text-sm font-semibold text-[#002970]">
                      {formatInr(analysis.price, 2)}
                      {analysis.costPrice !== null && (
                        <span className="ml-2 text-xs font-normal text-[#718096]">
                          (Cost: {formatInr(analysis.costPrice, 2)})
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F2FAFD] text-[#002970]">
                    <CalendarClock className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-[11px] text-[#718096]">Captured Date &amp; Time</p>
                    <p className="tabular-nums text-xs font-semibold text-[#172B4D]">
                      {formatDateTime(displayTimestamp)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setAnalysis(null)}
                  disabled={recordMutation.isPending}
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit Sale
                </Button>
              </div>
            </div>
          </Card>

          {/* AI Advisor Recommendation Card */}
          <Card className="rounded-[24px] border-[#B8E6FA] bg-[#F2FAFD]">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#002970] text-[#00BAF2]">
                  <Bot className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-[#007FC4]">
                      AI Payment Profit Margin Analysis
                    </span>
                    <Badge variant="info">
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      {analysis.providerUsed}
                    </Badge>
                  </div>
                  <h2 className="text-base font-semibold text-[#002970]">{analysis.aiHeadline}</h2>
                  <p className="text-xs leading-relaxed text-[#172B4D]">{analysis.aiSummary}</p>
                  <p className="text-[11px] text-[#718096]">{analysis.marginContextNote}</p>
                </div>
              </div>

              <div className="shrink-0 rounded-[18px] border border-[#BFE3D5] bg-[#E8F5EF] px-4 py-3 text-right">
                <p className="text-[11px] font-medium text-[#16845B]">Max Savings vs. Highest MDR</p>
                <p className="mt-0.5 tabular-nums text-lg font-bold text-[#16845B]">
                  +{formatInr(analysis.bestOptionSavingsInr, 2)}
                </p>
                <p className="text-[11px] text-[#16845B]">
                  Recommended: {channelLabel(analysis.recommendedChannel)}
                </p>
              </div>
            </div>
          </Card>

          {recordMutation.isError && (
            <ErrorState
              message={
                recordMutation.error instanceof Error
                  ? recordMutation.error.message
                  : 'Unable to save transaction to history.'
              }
            />
          )}

          {/* Payment Method Selection Header */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Step 2 · Choose Customer Payment Method to Store Transaction
              </h3>
              <p className="text-xs text-white/80">
                Ranked by profit margin retained after MDR. Click a payment method to record it in Transaction History.
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-full border border-white/25 bg-white/15 px-3 py-1.5 text-xs text-white">
              <span>Outcome:</span>
              <button
                type="button"
                onClick={() => setRecordStatus('SUCCESS')}
                className={cn(
                  'rounded-full px-2.5 py-0.5 font-semibold transition-colors',
                  recordStatus === 'SUCCESS' ? 'bg-[#16845B] text-white' : 'text-white/80'
                )}
              >
                Success
              </button>
              <button
                type="button"
                onClick={() => setRecordStatus('FAILED')}
                className={cn(
                  'rounded-full px-2.5 py-0.5 font-semibold transition-colors',
                  recordStatus === 'FAILED' ? 'bg-[#DC4545] text-white' : 'text-white/80'
                )}
              >
                Failed
              </button>
            </div>
          </div>

          {/* 6 Payment Method Profit Margin Cards */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {analysis.options.map((opt) => {
              const isBest = opt.channel === analysis.recommendedChannel;
              const marginPct =
                opt.netProfitMarginPct !== null ? opt.netProfitMarginPct : opt.paymentMarginPct;
              const profitValue =
                opt.netProfitInr !== null ? opt.netProfitInr : opt.netProceeds;
              const profitLabel =
                opt.netProfitInr !== null ? 'Net Profit (After COGS & MDR)' : 'Net Proceeds (After MDR)';

              return (
                <Card
                  key={opt.channel}
                  className={cn(
                    'flex flex-col justify-between rounded-[22px] p-5 transition-all',
                    isBest && 'border-2 border-[#00BAF2] ring-2 ring-[#00BAF2]/20'
                  )}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold text-[#718096]">
                          Rank #{opt.rank} · T+{opt.settlementDays} Settlement
                        </span>
                        <h4 className="mt-0.5 text-base font-semibold text-[#002970]">
                          {opt.displayName}
                        </h4>
                      </div>
                      <Badge
                        variant={
                          isBest
                            ? 'success'
                            : opt.assumedMdrPercent >= 1.8
                              ? 'error'
                              : opt.rank <= 2
                                ? 'info'
                                : 'neutral'
                        }
                      >
                        {opt.badge}
                      </Badge>
                    </div>

                    {/* Profit Margin Hero */}
                    <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-[16px] border border-[#E5EDF3] bg-[#F2FAFD] p-3.5">
                      <div>
                        <p className="text-[11px] text-[#718096]">
                          {opt.netProfitMarginPct !== null ? 'Net Profit Margin' : 'Payment Margin'}
                        </p>
                        <p className="mt-0.5 tabular-nums text-xl font-bold text-[#002970]">
                          {formatPercent(marginPct, 2)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[11px] text-[#718096]">{profitLabel}</p>
                        <p
                          className={cn(
                            'mt-0.5 tabular-nums text-base font-bold',
                            profitValue >= 0 ? 'text-[#16845B]' : 'text-[#DC4545]'
                          )}
                        >
                          {formatInr(profitValue, 2)}
                        </p>
                      </div>
                    </div>

                    {/* Detailed Breakdown */}
                    <div className="mt-3 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-[#718096]">
                          Assumed MDR ({formatPercent(opt.assumedMdrPercent, 2)})
                        </span>
                        <span className="tabular-nums font-medium text-[#DC4545]">
                          -{formatInr(opt.estimatedMdrCost, 2)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[#718096]">Historical Acceptance</span>
                        <span className="tabular-nums font-medium text-[#172B4D]">
                          {formatPercent(opt.historicalSuccessRate, 1)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[#718096]">Extra Profit vs. Worst Rail</span>
                        <span className="tabular-nums font-medium text-[#16845B]">
                          +{formatInr(opt.savingsVsWorstInr, 2)}
                        </span>
                      </div>
                    </div>

                    <p className="mt-3 border-t border-[#E5EDF3] pt-2.5 text-[11px] leading-relaxed text-[#718096]">
                      {opt.aiNote}
                    </p>
                  </div>

                  <Button
                    variant={isBest ? 'primary' : 'accent'}
                    size="md"
                    className="mt-4 w-full"
                    disabled={recordMutation.isPending}
                    onClick={() => recordMutation.mutate(opt)}
                  >
                    <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                    {recordMutation.isPending
                      ? 'Saving...'
                      : `Choose ${channelLabel(opt.channel)} & Save`}
                  </Button>
                </Card>
              );
            })}
          </div>

          <p className="text-center text-[11px] text-white/75">
            {analysis.uncertaintyNote} · {analysis.mdrDisclaimer}
          </p>
        </div>
      )}

      {/* Step 3: Stored Transaction Confirmation */}
      {recordedTx && (
        <Card className="mx-auto max-w-2xl rounded-[24px] p-6">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#E8F5EF] text-[#16845B]">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#16845B]">
                Transaction Stored in History
              </p>
              <h2 className="mt-0.5 text-xl font-semibold text-[#002970]">
                {recordedTx.productName || analysis?.productName}
              </h2>
              <p className="mt-1 text-xs text-[#718096]">
                Saved to your merchant ledger and immediately reflected in Transactions, Dashboard KPIs, and Payment Intelligence.
              </p>
            </div>
          </div>

          <div className="mt-5 divide-y divide-[#E5EDF3] rounded-[18px] border border-[#E5EDF3] bg-[#F2FAFD] px-4 text-xs">
            {[
              ['Transaction ID', recordedTx.transactionId],
              ['Date & Time', formatDateTime(recordedTx.timestamp)],
              ['Payment Method', channelLabel(recordedTx.channel)],
              ['Selling Price', formatInr(recordedTx.amount, 2)],
              [
                'MDR Applied',
                `${recordedTx.mdrRateApplied}% (${formatInr(recordedTx.estimatedMdrAmount, 2)})`,
              ],
              ['Net Proceeds', formatInr(recordedTx.netAmount, 2)],
              ['Customer Ref', recordedTx.customerRef],
            ].map(([label, val]) => (
              <div key={label} className="flex items-center justify-between py-2.5">
                <span className="text-[#718096]">{label}</span>
                <span className="font-semibold text-[#002970] tabular-nums">{val}</span>
              </div>
            ))}
            <div className="flex items-center justify-between py-2.5">
              <span className="text-[#718096]">Status</span>
              {recordedTx.status === 'SUCCESS' ? (
                <StatusIndicator status="Success" tone="success" />
              ) : (
                <StatusIndicator status="Failed" tone="error" />
              )}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
            <Button variant="secondary" onClick={handleReset}>
              Record Another Sale
            </Button>
            <Button variant="secondary" onClick={() => navigate('/rewards')}>
              <Award className="h-4 w-4" aria-hidden="true" />
              Check Loyalty Rewards
            </Button>
            <Button variant="primary" onClick={() => navigate('/transactions')}>
              <Receipt className="h-4 w-4" aria-hidden="true" />
              View in Transaction History
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
};
