import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, Check, Play, Plus, X } from 'lucide-react';
import { actionsApi } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import { GrowthActionItem } from '../types';
import { formatCompactInr, formatDateTime } from '../utils/format';
import {
  DemoDisclosureBanner,
  EmptyState,
  ErrorState,
  PageHeading,
  PageSkeleton,
} from '../components/shared/StateFeedback';
import { useToast } from '../components/shared/Toast';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  ConfirmModal,
  Input,
  Modal,
  Select,
  StatusIndicator,
} from '../components/ui/primitives';

const STATUS_TABS = [
  'ALL',
  'PENDING_REVIEW',
  'APPROVED',
  'SCHEDULED',
  'EXECUTED_SIMULATED',
  'REJECTED',
];

export const GrowthActionsPage: React.FC = () => {
  const { merchant } = useAppStore();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { notify } = useToast();

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [createOpen, setCreateOpen] = useState(false);
  const [confirmExecuteTarget, setConfirmExecuteTarget] = useState<GrowthActionItem | null>(null);
  const [title, setTitle] = useState('');
  const [actionType, setActionType] = useState('IMPROVE_ACCEPTANCE');
  const [targetChannel, setTargetChannel] = useState('CREDIT_CARD');
  const [description, setDescription] = useState('');
  const [bannerMsg, setBannerMsg] = useState('');

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['actions', merchant?._id, statusFilter],
    queryFn: () => actionsApi.list(statusFilter === 'ALL' ? undefined : statusFilter),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      actionsApi.updateStatus(id, { status }),
    onSuccess: (res, vars) => {
      queryClient.invalidateQueries({ queryKey: ['actions'] });
      queryClient.invalidateQueries({ queryKey: ['impact'] });
      queryClient.invalidateQueries({ queryKey: ['header-pending-actions'] });
      setConfirmExecuteTarget(null);
      if (vars.status === 'EXECUTED_SIMULATED') {
        const msg = `Simulated execution logged for "${res.action.title}". Impact record created.`;
        setBannerMsg(msg);
        notify(msg, 'success');
      } else {
        notify(`Action marked as ${vars.status.replace(/_/g, ' ').toLowerCase()}.`, 'info');
      }
    },
    onError: (err) => {
      notify(err instanceof Error ? err.message : 'Unable to update action status', 'error');
    },
  });

  const createMutation = useMutation({
    mutationFn: () =>
      actionsApi.create({
        title,
        actionType,
        targetChannel,
        description,
        estimatedMonthlyGainInr: 15000,
        estimatedSuccessLiftPct: 2.0,
      }),
    onSuccess: () => {
      setCreateOpen(false);
      setTitle('');
      setDescription('');
      queryClient.invalidateQueries({ queryKey: ['actions'] });
      queryClient.invalidateQueries({ queryKey: ['header-pending-actions'] });
      notify('New growth action added to review queue.', 'success');
    },
    onError: (err) => {
      notify(err instanceof Error ? err.message : 'Unable to create action', 'error');
    },
  });

  if (isLoading) return <PageSkeleton />;
  if (isError) {
    return (
      <div className="space-y-5">
        <PageHeading
          title="Growth Actions"
          subtitle="Review, approve, schedule, and run simulated payment optimizations."
        />
        <ErrorState
          message={error instanceof Error ? error.message : 'Unable to load growth actions'}
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  const actions = data || [];

  return (
    <div className="space-y-6">
      <PageHeading
        title="Growth Actions"
        subtitle="Human-approved execution queue for payment mix and acceptance optimizations."
        breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Growth Actions' }]}
        action={
          <Button variant="pillWhite" size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            New Action
          </Button>
        }
      />

      <DemoDisclosureBanner
        text="Human-in-the-Loop Execution: Approving or executing an action runs a simulated workflow and logs an Impact Record. No live gateway or settlement settings are changed."
        tone="warning"
      />

      {bannerMsg && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[18px] border border-[#BFE3D5] bg-[#E8F5EF] px-4 py-3 text-xs font-medium text-[#16845B]">
          <span>{bannerMsg}</span>
          <Button variant="secondary" size="sm" onClick={() => navigate('/impact')}>
            View Impact Tracker
          </Button>
        </div>
      )}

      <Card className="rounded-[24px]">
        <CardHeader
          title="Approval & Execution Queue"
          subtitle="Structured operations queue for AI-recommended and merchant-created actions"
        />

        <div className="mb-4 flex flex-wrap gap-1.5 border-b border-[#E5EDF3] pb-3">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === tab
                  ? 'border-[#00BAF2] bg-[#00BAF2] text-[#002970] font-semibold'
                  : 'border-[#E5EDF3] bg-white text-[#718096] hover:bg-[#F2FAFD] hover:text-[#172B4D]'
              }`}
            >
              {tab.replace(/_/g, ' ')}
            </button>
          ))}
        </div>

        {actions.length === 0 ? (
          <EmptyState
            title="No actions in this status"
            description="Generate recommendations in the AI Growth Advisor or create a custom action."
            actionLabel="Open AI Advisor"
            onAction={() => navigate('/advisor')}
          />
        ) : (
          <div className="divide-y divide-[#E5EDF3]">
            {actions.map((action) => (
              <div
                key={action._id}
                className="flex flex-col justify-between gap-4 py-4 first:pt-1 last:pb-1 lg:flex-row lg:items-center"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusIndicator
                      status={action.status.replace(/_/g, ' ')}
                      tone={
                        action.status === 'EXECUTED_SIMULATED'
                          ? 'success'
                          : action.status === 'APPROVED' || action.status === 'SCHEDULED'
                            ? 'info'
                            : action.status === 'REJECTED'
                              ? 'error'
                              : 'warning'
                      }
                    />
                    <Badge variant="neutral">{action.targetChannel}</Badge>
                    <span className="text-[11px] text-[#718096]">Simulated Workflow</span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#002970]">{action.title}</h3>
                  <p className="text-xs leading-relaxed text-[#718096]">{action.description}</p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                    <span className="font-semibold text-[#16845B]">
                      Expected: {action.expectedImpactSummary} (
                      {formatCompactInr(action.estimatedMonthlyGainInr)} est.)
                    </span>
                    {action.executedAt && (
                      <span className="text-[11px] text-[#718096]">
                        Simulated run: {formatDateTime(action.executedAt)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {action.status === 'PENDING_REVIEW' && (
                    <>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          statusMutation.mutate({ id: action._id, status: 'REJECTED' })
                        }
                        disabled={statusMutation.isPending}
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        Reject
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          statusMutation.mutate({ id: action._id, status: 'SCHEDULED' })
                        }
                        disabled={statusMutation.isPending}
                      >
                        <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                        Schedule
                      </Button>
                      <Button
                        size="sm"
                        onClick={() =>
                          statusMutation.mutate({ id: action._id, status: 'APPROVED' })
                        }
                        disabled={statusMutation.isPending}
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Approve
                      </Button>
                    </>
                  )}
                  {(action.status === 'APPROVED' ||
                    action.status === 'SCHEDULED' ||
                    action.status === 'PENDING_REVIEW') && (
                    <Button
                      variant="accent"
                      size="sm"
                      onClick={() => setConfirmExecuteTarget(action)}
                      disabled={statusMutation.isPending}
                    >
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      Run Simulated Execution
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <ConfirmModal
        open={Boolean(confirmExecuteTarget)}
        onClose={() => setConfirmExecuteTarget(null)}
        onConfirm={() => {
          if (confirmExecuteTarget) {
            statusMutation.mutate({
              id: confirmExecuteTarget._id,
              status: 'EXECUTED_SIMULATED',
            });
          }
        }}
        title="Confirm Simulated Rollout"
        description={
          confirmExecuteTarget
            ? `Run a simulated workflow for "${confirmExecuteTarget.title}"? This records a before-and-after benchmark in Impact Tracker without changing live payments.`
            : ''
        }
        confirmLabel="Run Simulation"
        confirmVariant="accent"
        loading={statusMutation.isPending}
      />

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Growth Action">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="action-title" className="mb-1 block text-xs font-medium text-[#172B4D]">
              Action Title
            </label>
            <Input
              id="action-title"
              autoFocus
              required
              placeholder="e.g., Enable UPI fallback on evening card timeouts"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="action-type" className="mb-1 block text-xs font-medium text-[#172B4D]">
                Action Type
              </label>
              <Select
                id="action-type"
                className="w-full"
                value={actionType}
                onChange={(e) => setActionType(e.target.value)}
              >
                <option value="IMPROVE_ACCEPTANCE">Improve Acceptance</option>
                <option value="OPTIMIZE_MIX">Optimize Payment Mix</option>
                <option value="LAUNCH_PROMOTION">Launch Promotion</option>
                <option value="REENGAGE_CUSTOMERS">Re-engage Customers</option>
                <option value="INVESTIGATE_FAILURES">Investigate Failures</option>
              </Select>
            </div>
            <div>
              <label
                htmlFor="action-channel"
                className="mb-1 block text-xs font-medium text-[#172B4D]"
              >
                Target Channel
              </label>
              <Select
                id="action-channel"
                className="w-full"
                value={targetChannel}
                onChange={(e) => setTargetChannel(e.target.value)}
              >
                <option value="CREDIT_CARD">Credit Card</option>
                <option value="POS">POS Terminal</option>
                <option value="UPI">UPI</option>
                <option value="QR">Dynamic QR</option>
                <option value="WALLET">Wallet</option>
                <option value="DEBIT_CARD">Debit Card</option>
                <option value="ALL">All Channels</option>
              </Select>
            </div>
          </div>
          <div>
            <label htmlFor="action-desc" className="mb-1 block text-xs font-medium text-[#172B4D]">
              Description
            </label>
            <Input
              id="action-desc"
              required
              placeholder="Describe the payment flow change or campaign..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Creating...' : 'Create Action'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
