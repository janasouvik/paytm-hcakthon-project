import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { transactionsApi } from '../services/api';
import { Badge, Button, Card, CardHeader, Select } from '../components/ui/primitives';

const REQUIRED_FIELDS = [
  { key: 'transactionId', label: 'Transaction ID *' },
  { key: 'timestamp', label: 'Timestamp / Date *' },
  { key: 'channel', label: 'Payment Channel *' },
  { key: 'amount', label: 'Amount (INR) *' },
  { key: 'status', label: 'Status *' },
  { key: 'failureReason', label: 'Failure Reason (Optional)' },
  { key: 'customerRef', label: 'Customer Ref (Optional)' },
];

export const DataUploadPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [sampleRows, setSampleRows] = useState<Array<Record<string, string>>>([]);
  const [totalRows, setTotalRows] = useState(0);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [result, setResult] = useState<{
    insertedCount: number;
    duplicateCount: number;
    invalidCount: number;
    errors: Array<{ row: number; message: string }>;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const previewMutation = useMutation({
    mutationFn: (f: File) => transactionsApi.previewCsv(f),
    onSuccess: (res) => {
      setHeaders(res.headers);
      setSampleRows(res.sampleRows);
      setTotalRows(res.totalRows);
      setMapping(res.suggestedMapping);
      setResult(null);
      setErrorMsg('');
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to parse CSV');
    },
  });

  const commitMutation = useMutation({
    mutationFn: () => transactionsApi.commitCsv(file!, mapping),
    onSuccess: (res) => {
      setResult(res);
      setErrorMsg('');
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['channels'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Import failed');
    },
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setFile(f);
    previewMutation.mutate(f);
  };

  const downloadSampleCsv = () => {
    const csv = [
      'txn_id,date,payment_method,amount,status,failure_reason,customer_ref',
      `TXN_SAMPLE_1001,${new Date().toISOString()},UPI,2450,SUCCESS,,CUST_901`,
      `TXN_SAMPLE_1002,${new Date().toISOString()},CREDIT_CARD,28900,FAILED,3DS_TIMEOUT,CUST_902`,
      `TXN_SAMPLE_1003,${new Date().toISOString()},QR,1890,SUCCESS,,CUST_903`,
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vyapariq-sample-transactions.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader
          title="Import Merchant Transactions (CSV)"
          subtitle="Field mapping, schema validation, duplicate transactionId detection, and error reporting"
          action={
            <Button variant="secondary" size="sm" onClick={downloadSampleCsv}>
              <Download className="h-3.5 w-3.5" />
              Download Sample CSV
            </Button>
          }
        />

        <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-surface-border bg-surface-subtle p-8 text-center transition-colors hover:border-brand-blue">
          <Upload className="mb-2 h-7 w-7 text-brand-blueDark" />
          <p className="text-sm font-semibold text-ink-primary">
            {file ? file.name : 'Choose a CSV transaction file to upload'}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            Supports UPI, QR, DEBIT_CARD, CREDIT_CARD, WALLET, and POS records up to 5,000 rows
          </p>
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            className="hidden"
          />
        </label>

        {errorMsg && (
          <div className="mt-4 rounded-lg border border-[#f3c4c4] bg-status-errorSoft p-3 text-xs text-status-error">
            {errorMsg}
          </div>
        )}
      </Card>

      {headers.length > 0 && (
        <Card>
          <CardHeader
            title="Step 2: Map CSV Columns"
            subtitle={`Detected ${headers.length} columns across ${totalRows} rows`}
            action={<Badge variant="info">{totalRows} rows ready</Badge>}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {REQUIRED_FIELDS.map((field) => (
              <div key={field.key}>
                <label className="mb-1 block text-xs font-medium text-ink-primary">
                  {field.label}
                </label>
                <Select
                  className="w-full"
                  value={mapping[field.key] || ''}
                  onChange={(e) => setMapping({ ...mapping, [field.key]: e.target.value })}
                >
                  <option value="">-- Unmapped --</option>
                  {headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </Select>
              </div>
            ))}
          </div>

          {sampleRows.length > 0 && (
            <div className="mt-5 overflow-x-auto rounded-lg border border-surface-border">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-surface-subtle text-[11px] font-semibold uppercase text-ink-secondary">
                    {headers.map((h) => (
                      <th key={h} className="px-3 py-2">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border">
                  {sampleRows.slice(0, 4).map((row, idx) => (
                    <tr key={idx}>
                      {headers.map((h) => (
                        <td key={h} className="px-3 py-2 text-ink-primary">
                          {row[h]}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-4 flex justify-end">
            <Button
              onClick={() => commitMutation.mutate()}
              disabled={commitMutation.isPending || !file}
            >
              <FileSpreadsheet className="h-4 w-4" />
              {commitMutation.isPending ? 'Validating & Importing...' : 'Validate & Import Rows'}
            </Button>
          </div>
        </Card>
      )}

      {result && (
        <Card>
          <CardHeader
            title="Import Summary"
            action={
              <Badge variant="success">
                <CheckCircle2 className="h-3 w-3" /> Completed
              </Badge>
            }
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-surface-border bg-status-successSoft p-3.5">
              <p className="text-xs text-ink-secondary">Inserted Records</p>
              <p className="mt-1 tabular-nums text-xl font-bold text-status-success">
                {result.insertedCount}
              </p>
            </div>
            <div className="rounded-lg border border-surface-border bg-status-warningSoft p-3.5">
              <p className="text-xs text-ink-secondary">Duplicates Skipped</p>
              <p className="mt-1 tabular-nums text-xl font-bold text-[#9c6411]">
                {result.duplicateCount}
              </p>
            </div>
            <div className="rounded-lg border border-surface-border bg-status-errorSoft p-3.5">
              <p className="text-xs text-ink-secondary">Invalid Rows</p>
              <p className="mt-1 tabular-nums text-xl font-bold text-status-error">
                {result.invalidCount}
              </p>
            </div>
          </div>

          {result.errors.length > 0 && (
            <div className="mt-4 rounded-lg border border-[#f3c4c4] bg-white p-3">
              <p className="mb-2 text-xs font-semibold text-status-error">Validation Errors</p>
              <ul className="max-h-40 space-y-1 overflow-y-auto text-xs text-ink-secondary">
                {result.errors.map((e, i) => (
                  <li key={i}>
                    Row {e.row}: {e.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      )}
    </div>
  );
};
