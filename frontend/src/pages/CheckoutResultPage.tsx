import React, { useEffect } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  Receipt,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { transactionsApi } from '../services/api';
import { channelLabel, formatDateTime, formatInr } from '../utils/format';
import {
  DemoDisclosureBanner,
  ErrorState,
  PageHeading,
  PageSkeleton,
} from '../components/shared/StateFeedback';
import { Button, Card, StatusIndicator } from '../components/ui/primitives';

export const CheckoutResultPage: React.FC = () => {
  const { orderId = '' } = useParams<{ orderId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['checkout-order', orderId],
    queryFn: () => transactionsApi.getCheckoutOrder(orderId),
    enabled: Boolean(orderId),
    retry: false,
  });

  const order = data?.order;
  const tx = data?.transaction;

  useEffect(() => {
    if (order?.status !== 'SUCCESS') return;
    void Promise.all([
      queryClient.invalidateQueries({ queryKey: ['transactions'], refetchType: 'all' }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'], refetchType: 'all' }),
      queryClient.invalidateQueries({ queryKey: ['channels'], refetchType: 'all' }),
      queryClient.invalidateQueries({ queryKey: ['reports'], refetchType: 'all' }),
      queryClient.invalidateQueries({ queryKey: ['payments'], refetchType: 'all' }),
      queryClient.invalidateQueries({ queryKey: ['rewards'], refetchType: 'all' }),
      queryClient.invalidateQueries({ queryKey: ['dashboard-leakage-count'], refetchType: 'all' }),
      queryClient.invalidateQueries({ queryKey: ['header-leakage-alerts'], refetchType: 'all' }),
    ]);
  }, [order?.status, order?.transactionId, queryClient]);

  if (isLoading) return <PageSkeleton />;
  if (isError || !order) {
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <PageHeading
          title="Payment Result"
          subtitle="Unable to retrieve payment outcome."
          breadcrumbs={[{ label: 'Smart Checkout', to: '/checkout' }, { label: 'Result' }]}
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

  if (order.status === 'CREATED' || order.status === 'PROCESSING' || order.status === 'CANCELLED') {
    return <Navigate to={`/checkout/payment/${order.orderId}`} replace />;
  }

  const isSuccess = order.status === 'SUCCESS';
  const latestAttempt =
    order.attempts && order.attempts.length > 0
      ? order.attempts[order.attempts.length - 1]
      : null;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeading
        title={isSuccess ? 'Payment Receipt' : 'Payment Status'}
        subtitle={
          isSuccess
            ? 'Transaction settled into your merchant ledger and analytics.'
            : 'Simulated gateway attempt did not complete.'
        }
        breadcrumbs={[
          { label: 'Smart Checkout', to: '/checkout' },
          { label: order.orderId },
        ]}
      />

      <DemoDisclosureBanner
        text={
          isSuccess
            ? 'Simulated Gateway Confirmation: Recorded transaction updates merchant analytics without transferring real funds.'
            : 'Simulated Failure Attempt: Recorded as a failed payment attempt; no successful settlement transaction was created.'
        }
        tone={isSuccess ? 'info' : 'warning'}
      />

      <Card className="rounded-[24px] p-6">
        {isSuccess ? (
          <>
            <div className="flex items-start gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#E8F5EF] text-[#16845B]">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#16845B]">
                  Verified &amp; Recorded
                </p>
                <h2 className="mt-0.5 text-2xl font-semibold text-[#002970]">
                  Payment Successful
                </h2>
                <p className="mt-1 text-xs text-[#718096]">
                  Dashboard KPIs, Payment Intelligence channel metrics, and Transaction History have
                  been updated.
                </p>
              </div>
            </div>

            <div className="mt-5 rounded-[18px] border border-[#BFE3D5] bg-[#E8F5EF] p-4">
              <p className="text-xs text-[#16845B]">Amount Paid</p>
              <p className="mt-1 tabular-nums text-3xl font-bold text-[#002970]">
                {formatInr(tx?.amount ?? order.amount, 2)}
              </p>
            </div>

            <div className="mt-4 divide-y divide-[#E5EDF3] rounded-[18px] border border-[#E5EDF3] bg-[#F2FAFD] px-4 text-xs">
              {[
                ['Transaction ID', tx?.transactionId || order.transactionId || 'Recorded'],
                ['Order ID', order.orderId],
                ['Product Name', tx?.productName || order.productName],
                ['Payment Method', channelLabel(tx?.channel || order.channel)],
                [
                  'Date & Time',
                  formatDateTime(tx?.timestamp || order.completedAt || order.updatedAt),
                ],
                ['MDR Applied', `${(tx?.mdrRateApplied ?? order.mdrRateApplied).toFixed(2)}% (prototype)`],
                ['MDR Amount', formatInr(tx?.estimatedMdrAmount ?? order.estimatedMdrAmount, 2)],
                ['Net Merchant Proceeds', formatInr(tx?.netAmount ?? order.netAmount, 2)],
                ['Customer Reference', tx?.customerRef || order.customerRef],
              ].map(([label, val]) => (
                <div key={label} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="text-[#718096]">{label}</span>
                  <span className="text-right font-semibold text-[#002970] tabular-nums">
                    {val}
                  </span>
                </div>
              ))}
              <div className="flex items-center justify-between py-2.5">
                <span className="text-[#718096]">Status</span>
                <StatusIndicator status="Success" tone="success" />
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
              <Button variant="secondary" onClick={() => navigate('/checkout')}>
                Make Another Payment
              </Button>
              <Button variant="primary" onClick={() => navigate('/transactions')}>
                <Receipt className="h-4 w-4" aria-hidden="true" />
                View Transaction History
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-start gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#FDECEC] text-[#DC4545]">
                <XCircle className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#DC4545]">
                  Attempt Did Not Succeed
                </p>
                <h2 className="mt-0.5 text-2xl font-semibold text-[#002970]">Payment Failed</h2>
                <p className="mt-1 text-xs text-[#718096]">
                  No successful transaction was recorded. You can retry with the same or a
                  different payment method.
                </p>
              </div>
            </div>

            <div className="mt-5 rounded-[18px] border border-[#F5C4C4] bg-[#FDECEC] p-4 text-xs">
              <p className="font-semibold text-[#DC4545]">Failure Reason</p>
              <p className="mt-1 leading-relaxed text-[#172B4D]">
                {order.failureReason ||
                  'Payment gateway did not receive authorization confirmation.'}
              </p>
            </div>

            <div className="mt-4 divide-y divide-[#E5EDF3] rounded-[18px] border border-[#E5EDF3] bg-[#F2FAFD] px-4 text-xs">
              {[
                [
                  'Transaction / Attempt Ref',
                  order.activeAttemptId || latestAttempt?.attemptId || order.orderId,
                ],
                ['Order ID', order.orderId],
                ['Product Name', order.productName],
                ['Attempted Method', channelLabel(order.channel)],
                ['Attempted Amount', formatInr(order.amount, 2)],
                ['Customer Reference', order.customerRef],
                [
                  'Attempt Timestamp',
                  formatDateTime(order.completedAt || latestAttempt?.completedAt || order.updatedAt),
                ],
              ].map(([label, val]) => (
                <div key={label} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="text-[#718096]">{label}</span>
                  <span className="text-right font-semibold text-[#002970] tabular-nums">
                    {val}
                  </span>
                </div>
              ))}
              <div className="flex items-center justify-between py-2.5">
                <span className="text-[#718096]">Status</span>
                <StatusIndicator status="Failed" tone="error" />
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
              <Button variant="secondary" onClick={() => navigate('/checkout')}>
                Return to Smart Checkout
              </Button>
              <Button
                variant="primary"
                onClick={() => navigate(`/checkout/payment/${order.orderId}?retry=1`)}
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Retry Payment
              </Button>
            </div>
          </>
        )}
      </Card>
    </div>
  );
};
