import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { transactionsApi } from '../services/api';
import { cn } from '../utils/format';
import { ErrorState, PageHeading } from '../components/shared/StateFeedback';
import { useToast } from '../components/shared/Toast';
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
  const { notify } = useToast();

  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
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
      notify(`Imported ${res.insertedCount} transaction rows.`, 'success');
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Import failed');
    },
  });

  const selectFile = (f: File | undefined) => {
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
    a.download = 'pocket-sample-transactions.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeStep = result ? 4 : headers.length > 0 ? 2 : 1;
  const steps = [
    { num: 1, label: 'Select & Upload CSV' },
    { num: 2, label: 'Map Fields' },
    { num: 3, label: 'Validate & Preview' },
    { num: 4, label: 'Import Results' },
  ];

  return (
    <div className="space-y-6">
      <PageHeading
        title="Data Upload"
        subtitle="Import merchant CSV transaction logs with field mapping, schema checks, and duplicate detection."
        breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Data Upload' }]}
        action={
          <Button variant="pillWhite" size="sm" onClick={downloadSampleCsv}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download Sample CSV
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {steps.map((s) => {
          const done = activeStep > s.num || (s.num === 4 && Boolean(result));
          const current = activeStep === s.num && !result;
          return (
            <div
              key={s.num}
              className={cn(
                'flex items-center gap-2.5 rounded-[16px] border px-4 py-3 text-xs font-medium shadow-card',
                done
                  ? 'border-[#BFE3D5] bg-[#E8F5EF] text-[#16845B]'
                  : current
                    ? 'border-white bg-white text-[#002970]'
                    : 'border-white/25 bg-white/15 text-white'
              )}
            >
              <span className="font-mono text-[11px] font-bold">0{s.num}</span>
              <span>{s.label}</span>
            </div>
          );
        })}
      </div>

      <Card className="rounded-[24px]">
        <CardHeader
          title="Step 1: Select Transaction CSV File"
          subtitle="Supports .csv files up to 5 MB across UPI, QR, Debit Card, Credit Card, Wallet, and POS"
        />

        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            selectFile(e.dataTransfer.files?.[0]);
          }}
          className={cn(
            'flex cursor-pointer flex-col items-center justify-center rounded-[18px] border-2 border-dashed p-8 text-center transition-colors',
            dragging
              ? 'border-[#00BAF2] bg-[#E6F8FE]'
              : 'border-[#E5EDF3] bg-[#F2FAFD] hover:border-[#00BAF2]'
          )}
        >
          <Upload className="mb-2.5 h-6 w-6 text-[#007FC4]" aria-hidden="true" />
          <p className="text-sm font-semibold text-[#002970]">
            {file ? file.name : 'Drop your CSV file here, or click to browse'}
          </p>
          <p className="mt-1 text-xs text-[#718096]">
            {previewMutation.isPending
              ? 'Parsing CSV headers and sample rows...'
              : 'Required columns: transaction ID, timestamp, channel, amount, status'}
          </p>
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => selectFile(e.target.files?.[0])}
            className="hidden"
          />
        </label>

        {errorMsg && (
          <div className="mt-4">
            <ErrorState
              message={errorMsg}
              onRetry={() => {
                if (file) previewMutation.mutate(file);
              }}
            />
          </div>
        )}
      </Card>

      {headers.length > 0 && (
        <Card className="rounded-[24px]">
          <CardHeader
            title="Step 2 & 3: Map Columns & Preview Sample Rows"
            subtitle={`Detected ${headers.length} columns across ${totalRows} rows`}
            action={<Badge variant="info">{totalRows} rows ready</Badge>}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {REQUIRED_FIELDS.map((field) => (
              <div key={field.key}>
                <label
                  htmlFor={`map-${field.key}`}
                  className="mb-1 block text-xs font-medium text-[#172B4D]"
                >
                  {field.label}
                </label>
                <Select
                  id={`map-${field.key}`}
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
            <div className="mt-5 overflow-x-auto rounded-[16px] border border-[#E5EDF3]">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-[#F2FAFD] text-[11px] font-semibold uppercase tracking-wider text-[#718096]">
                    {headers.map((h) => (
                      <th key={h} scope="col" className="px-3 py-2.5">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5EDF3]">
                  {sampleRows.slice(0, 4).map((row, idx) => (
                    <tr key={idx}>
                      {headers.map((h) => (
                        <td key={h} className="px-3 py-2 text-[#172B4D]">
                          {row[h]}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-5 flex justify-end border-t border-[#E5EDF3] pt-4">
            <Button
              onClick={() => commitMutation.mutate()}
              disabled={commitMutation.isPending || !file}
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              {commitMutation.isPending ? 'Validating & Importing...' : 'Validate & Import Rows'}
            </Button>
          </div>
        </Card>
      )}

      {result && (
        <Card className="rounded-[24px]">
          <CardHeader
            title="Step 4: Import Results"
            action={
              <Badge variant="success" dot>
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> Completed
              </Badge>
            }
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-[18px] border border-[#BFE3D5] bg-[#E8F5EF] p-4">
              <p className="text-xs text-[#718096]">Inserted Records</p>
              <p className="mt-1 tabular-nums text-2xl font-semibold text-[#16845B]">
                {result.insertedCount}
              </p>
            </div>
            <div className="rounded-[18px] border border-[#B8E6FA] bg-[#E6F8FE] p-4">
              <p className="text-xs text-[#718096]">Duplicates Skipped</p>
              <p className="mt-1 tabular-nums text-2xl font-semibold text-[#172B75]">
                {result.duplicateCount}
              </p>
            </div>
            <div className="rounded-[18px] border border-[#F5C4C4] bg-[#FDECEC] p-4">
              <p className="text-xs text-[#718096]">Invalid Rows</p>
              <p className="mt-1 tabular-nums text-2xl font-semibold text-[#DC4545]">
                {result.invalidCount}
              </p>
            </div>
          </div>

          {result.errors.length > 0 && (
            <div className="mt-4 rounded-[16px] border border-[#F5C4C4] bg-white p-3.5">
              <p className="mb-2 text-xs font-semibold text-[#DC4545]">Validation Errors</p>
              <ul className="max-h-40 space-y-1 overflow-y-auto text-xs text-[#718096]">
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
