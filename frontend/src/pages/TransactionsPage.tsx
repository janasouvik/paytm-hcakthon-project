import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Search } from 'lucide-react';
import { transactionsApi } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import { TransactionItem } from '../types';
import { channelLabel, formatDateTime, formatInr } from '../utils/format';
import {
  EmptyState,
  ErrorState,
  PageSkeleton,
} from '../components/shared/StateFeedback';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Drawer,
  Input,
  Select,
} from '../components/ui/primitives';

export const TransactionsPage: React.FC = () => {
  const { dateFilter, merchant } = useAppStore();
  const [page, setPage] = useState(1);
  const [channel, setChannel] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<TransactionItem | null>(null);

  const [exportError, setExportError] = useState('');

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['transactions', merchant?._id, dateFilter, page, channel, status, search],
    queryFn: () =>
      transactionsApi.list({
        page,
        limit: 20,
        channel,
        status,
        search,
        preset: dateFilter.preset,
        startDate: dateFilter.startDate,
        endDate: dateFilter.endDate,
      }),
  });

  const handleExport = async () => {
    setExportError('');
    try {
      const blob = await transactionsApi.exportCsv(dateFilter.preset);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'vyapariq-transactions.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Failed to export CSV');
    }
  };

  if (isLoading) return <PageSkeleton />;
  if (isError) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Failed to load transaction history'}
        onRetry={() => refetch()}
      />
    );
  }

  const items = data?.data || [];
  const meta = data?.meta || { page: 1, totalPages: 1, total: 0 };

  return (
    <div className="space-y-4">
      {exportError && <ErrorState message={exportError} onRetry={() => void handleExport()} />}
      <Card>
        <CardHeader
          title="Transaction Ledger"
          subtitle={`${meta.total || 0} transactions found in selected date window`}
          action={
            <Button variant="secondary" size="sm" onClick={handleExport}>
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </Button>
          }
        />

        <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-ink-muted" />
            <Input
              className="pl-9"
              placeholder="Search Transaction ID, Customer Ref, or Failure Reason..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <Select
            value={channel}
            aria-label="Filter by channel"
            onChange={(e) => {
              setChannel(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Channels</option>
            <option value="UPI">UPI</option>
            <option value="QR">Dynamic QR</option>
            <option value="CREDIT_CARD">Credit Card</option>
            <option value="DEBIT_CARD">Debit Card</option>
            <option value="WALLET">Wallet</option>
            <option value="POS">POS Terminal</option>
          </Select>
          <Select
            value={status}
            aria-label="Filter by status"
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Statuses</option>
            <option value="SUCCESS">Success</option>
            <option value="FAILED">Failed</option>
            <option value="REFUNDED">Refunded</option>
          </Select>
        </div>

        {items.length === 0 ? (
          <EmptyState
            title="No matching transactions"
            description="Adjust your search term, channel filter, or date range preset."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-surface-border bg-surface-subtle text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                    <th className="px-3 py-2.5">Transaction ID</th>
                    <th className="px-3 py-2.5">Timestamp</th>
                    <th className="px-3 py-2.5">Channel</th>
                    <th className="px-3 py-2.5">Customer</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Amount</th>
                    <th className="px-3 py-2.5 text-right">Est. MDR</th>
                    <th className="px-3 py-2.5 text-right">Net</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border">
                  {items.map((tx) => (
                    <tr
                      key={tx._id}
                      onClick={() => setSelected(tx)}
                      className="cursor-pointer hover:bg-surface-subtle"
                    >
                      <td className="px-3 py-2.5 font-mono text-xs text-brand-blueDark">
                        {tx.transactionId}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-ink-secondary">
                        {formatDateTime(tx.timestamp)}
                      </td>
                      <td className="px-3 py-2.5 text-xs font-medium">
                        {channelLabel(tx.channel)}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-xs text-ink-secondary">
                        {tx.customerRef}
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge
                          variant={
                            tx.status === 'SUCCESS'
                              ? 'success'
                              : tx.status === 'FAILED'
                                ? 'error'
                                : 'warning'
                          }
                        >
                          {tx.status}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums font-medium">
                        {formatInr(tx.amount)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-xs text-ink-secondary">
                        {formatInr(tx.estimatedMdrAmount, 2)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums font-semibold">
                        {formatInr(tx.netAmount, 2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-surface-border pt-3 text-xs text-ink-secondary">
              <span>
                Page {meta.page} of {meta.totalPages} ({meta.total} total)
              </span>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= (meta.totalPages || 1)}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Transaction Inspection"
      >
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="rounded-lg border border-surface-border bg-surface-subtle p-3.5">
              <p className="text-ink-secondary">Transaction Reference</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-ink-primary">
                {selected.transactionId}
              </p>
            </div>
            <div className="divide-y divide-surface-border">
              {[
                ['Timestamp', formatDateTime(selected.timestamp)],
                ['Channel', channelLabel(selected.channel)],
                ['Status', selected.status],
                ['Failure Reason', selected.failureReason || 'None'],
                ['Customer Reference', selected.customerRef],
                ['Device / Gateway', selected.deviceOrGateway],
                ['Latency', `${selected.latencyMs} ms`],
                ['Gross Amount', formatInr(selected.amount, 2)],
                ['Assumed MDR Rate', `${selected.mdrRateApplied}%`],
                ['Estimated MDR Cost', formatInr(selected.estimatedMdrAmount, 2)],
                ['Net Proceeds', formatInr(selected.netAmount, 2)],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between py-2.5">
                  <span className="text-ink-secondary">{k}</span>
                  <span className="tabular-nums font-medium text-ink-primary">{v}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
};
