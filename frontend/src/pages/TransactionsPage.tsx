import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Download, Plus, RotateCcw } from 'lucide-react';
import { transactionsApi } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import { TransactionItem } from '../types';
import { channelLabel, formatDateTime, formatInr } from '../utils/format';
import {
  DateRangeBar,
  EmptyState,
  ErrorState,
  PageHeading,
  PageSkeleton,
} from '../components/shared/StateFeedback';
import { useToast } from '../components/shared/Toast';
import { DataTable, DataTableColumn } from '../components/ui/DataTable';
import {
  Button,
  Card,
  CardHeader,
  Drawer,
  Input,
  SearchInput,
  Select,
  StatusIndicator,
} from '../components/ui/primitives';

export const TransactionsPage: React.FC = () => {
  const navigate = useNavigate();
  const { dateFilter, merchant } = useAppStore();
  const { notify } = useToast();

  const [page, setPage] = useState(1);
  const [channel, setChannel] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [sortState, setSortState] = useState<{
    key: string;
    direction: 'ascending' | 'descending';
  } | null>(null);
  const [selected, setSelected] = useState<TransactionItem | null>(null);
  const [exportError, setExportError] = useState('');

  const sortOrder = sortState ? (sortState.direction === 'ascending' ? 'asc' : 'desc') : undefined;

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: [
      'transactions',
      merchant?._id,
      dateFilter,
      page,
      channel,
      status,
      search,
      minAmount,
      maxAmount,
      sortState?.key,
      sortOrder,
    ],
    queryFn: () =>
      transactionsApi.list({
        page,
        limit: 20,
        channel,
        status,
        search,
        minAmount,
        maxAmount,
        sortBy: sortState?.key,
        sortOrder,
        preset: dateFilter.preset,
        startDate: dateFilter.startDate,
        endDate: dateFilter.endDate,
      }),
  });

  const hasActiveFilters = Boolean(search || channel || status || minAmount || maxAmount);

  const clearFilters = () => {
    setSearch('');
    setChannel('');
    setStatus('');
    setMinAmount('');
    setMaxAmount('');
    setSortState(null);
    setPage(1);
  };

  const handleExport = async () => {
    setExportError('');
    try {
      const blob = await transactionsApi.exportCsv({
        preset: dateFilter.preset,
        startDate: dateFilter.startDate,
        endDate: dateFilter.endDate,
        channel,
        status,
        search,
        minAmount,
        maxAmount,
        sortBy: sortState?.key,
        sortOrder,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const dateTag = new Date().toISOString().slice(0, 10);
      a.download = `pocket-transactions-${dateFilter.preset}-${dateTag}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      notify('Exported filtered transaction ledger CSV.', 'success');
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Failed to export CSV');
    }
  };

  const filteredItems = data?.data || [];

  const columns: DataTableColumn<TransactionItem>[] = [
    {
      key: 'transactionId',
      header: 'Transaction Ref',
      sortValue: (tx) => tx.transactionId,
      render: (tx) => (
        <span className="font-mono text-xs font-medium text-[#007FC4]">{tx.transactionId}</span>
      ),
    },
    {
      key: 'customerRef',
      header: 'Customer / Product',
      sortValue: (tx) => tx.productName || tx.customerRef,
      render: (tx) => (
        <div>
          {tx.productName && (
            <p className="text-xs font-semibold text-[#002970]">{tx.productName}</p>
          )}
          <span className="font-mono text-xs text-[#718096]">{tx.customerRef}</span>
        </div>
      ),
    },
    {
      key: 'channel',
      header: 'Payment Channel',
      sortValue: (tx) => channelLabel(tx.channel),
      render: (tx) => (
        <span className="text-xs font-medium text-[#172B4D]">{channelLabel(tx.channel)}</span>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      sortValue: (tx) => tx.amount,
      render: (tx) => (
        <span className="tabular-nums text-xs font-semibold text-[#002970]">
          {formatInr(tx.amount)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (tx) => tx.status,
      render: (tx) =>
        tx.status === 'SUCCESS' ? (
          <StatusIndicator status="Success" tone="success" />
        ) : tx.status === 'FAILED' ? (
          <StatusIndicator status="Failed" tone="error" />
        ) : (
          <StatusIndicator status="Refunded" tone="warning" />
        ),
    },
    {
      key: 'timestamp',
      header: 'Date & Time',
      align: 'right',
      sortValue: (tx) => new Date(tx.timestamp).getTime(),
      render: (tx) => (
        <span className="text-xs text-[#718096]">{formatDateTime(tx.timestamp)}</span>
      ),
    },
  ];

  if (isLoading) return <PageSkeleton />;
  if (isError) {
    return (
      <div className="space-y-5">
        <PageHeading
          title="Transactions"
          subtitle="Search, filter, and inspect payment ledger entries."
        />
        <ErrorState
          message={error instanceof Error ? error.message : 'Failed to load transaction history'}
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  const meta = data?.meta || { page: 1, totalPages: 1, total: 0 };

  return (
    <div className="space-y-6">
      <PageHeading
        title="Transactions"
        subtitle="Filterable merchant payment ledger with per-transaction MDR & failure telemetry."
        breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Transactions' }]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <DateRangeBar tone="dark" />
            <Button variant="primary" size="sm" onClick={() => navigate('/checkout')}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New Sale
            </Button>
            <Button variant="pillWhite" size="sm" onClick={() => void handleExport()}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSV
            </Button>
          </div>
        }
      />

      {exportError && <ErrorState message={exportError} onRetry={() => void handleExport()} />}

      <Card className="rounded-[24px]">
        <CardHeader
          title="Payment Ledger"
          subtitle={`${meta.total || 0} transactions found in selected date window`}
          action={
            hasActiveFilters ? (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Clear Filters
              </Button>
            ) : undefined
          }
        />

        <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
          <SearchInput
            aria-label="Search transactions"
            placeholder="Search ID, Customer Ref, Failure..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="lg:col-span-2"
          />
          <Select
            value={channel}
            aria-label="Filter by payment channel"
            onChange={(e) => {
              setChannel(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Payment Channels</option>
            <option value="UPI">UPI</option>
            <option value="QR">Dynamic QR</option>
            <option value="CREDIT_CARD">Credit Card</option>
            <option value="DEBIT_CARD">Debit Card</option>
            <option value="WALLET">Wallet</option>
            <option value="POS">POS Terminal</option>
          </Select>
          <Select
            value={status}
            aria-label="Filter by transaction status"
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
          <Input
            type="number"
            min={0}
            aria-label="Minimum amount INR"
            placeholder="Min ₹"
            value={minAmount}
            onChange={(e) => {
              setMinAmount(e.target.value);
              setPage(1);
            }}
            className="text-xs tabular-nums"
          />
          <Input
            type="number"
            min={0}
            aria-label="Maximum amount INR"
            placeholder="Max ₹"
            value={maxAmount}
            onChange={(e) => {
              setMaxAmount(e.target.value);
              setPage(1);
            }}
            className="text-xs tabular-nums"
          />
        </div>

        {filteredItems.length === 0 ? (
          <EmptyState
            title="No matching transactions"
            description="Adjust your search term, payment channel, status, amount range, or date preset."
            actionLabel={hasActiveFilters ? 'Clear Filters' : undefined}
            onAction={hasActiveFilters ? clearFilters : undefined}
          />
        ) : (
          <>
            <DataTable
              caption="Merchant payment transaction ledger"
              columns={columns}
              rows={filteredItems}
              getRowKey={(tx) => tx._id}
              onRowClick={(tx) => setSelected(tx)}
              controlledSort={sortState}
              onSortChange={(key, direction) => {
                setSortState({ key, direction });
                setPage(1);
              }}
            />

            <div className="mt-4 flex items-center justify-between border-t border-[#E5EDF3] pt-3 text-xs text-[#718096]">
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
        title="Transaction Details"
      >
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="rounded-[18px] border border-[#E5EDF3] bg-[#F2FAFD] p-4">
              <p className="text-[#718096]">Transaction Reference</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-[#002970]">
                {selected.transactionId}
              </p>
              <p className="mt-2 tabular-nums text-2xl font-semibold text-[#002970]">
                {formatInr(selected.amount, 2)}
              </p>
              <div className="mt-2">
                {selected.status === 'SUCCESS' ? (
                  <StatusIndicator status="Success" tone="success" />
                ) : selected.status === 'FAILED' ? (
                  <StatusIndicator status="Failed" tone="error" />
                ) : (
                  <StatusIndicator status="Refunded" tone="warning" />
                )}
              </div>
            </div>

            <div className="divide-y divide-[#E5EDF3] rounded-[18px] border border-[#E5EDF3] px-4">
              {[
                ...(selected.productName ? [['Product', selected.productName]] : []),
                ...(typeof selected.costPrice === 'number'
                  ? [['Product Cost (COGS)', formatInr(selected.costPrice, 2)]]
                  : []),
                ['Date & Time', formatDateTime(selected.timestamp)],
                ['Payment Channel', channelLabel(selected.channel)],
                ['Customer Reference', selected.customerRef],
                ['Gateway / Terminal', selected.deviceOrGateway],
                ['Latency', `${selected.latencyMs} ms`],
                ['Failure Code / Reason', selected.failureReason || 'None'],
                ['Refund Amount', formatInr(selected.refundAmount || 0, 2)],
                ['Assumed MDR Rate', `${selected.mdrRateApplied}% (prototype assumption)`],
                ['Estimated MDR Cost', formatInr(selected.estimatedMdrAmount, 2)],
                [
                  'Net Proceeds',
                  selected.status === 'SUCCESS'
                    ? formatInr(selected.netAmount, 2)
                    : selected.status === 'REFUNDED'
                      ? `${formatInr(selected.netAmount, 2)} (after refund)`
                      : '₹0.00 (failed attempt)',
                ],
                ['Dataset Mode', selected.isSimulated ? 'Synthetic Demo' : 'Merchant Import'],
              ].map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-4 py-2.5">
                  <span className="text-[#718096]">{k}</span>
                  <span className="text-right font-medium text-[#172B4D] tabular-nums">{v}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
};
