import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, Check, Play, Plus, X } from 'lucide-react';
import { actionsApi } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import { formatCompactInr, formatDateTime } from '../utils/format';
import {
  DemoDisclosureBanner,
  EmptyState,
  ErrorState,
  PageSkeleton,
} from '../components/shared/StateFeedback';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Input,
  Modal,
  Select,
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
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [createOpen, setCreateOpen] = useState(false);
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
      if (vars.status === 'EXECUTED_SIMULATED') {
        setBannerMsg(
          `Simulated execution complete for "${res.action.title}". Impact record created in Impact Tracker.`
        );
      }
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
    },
  });

  if (isLoading) return <PageSkeleton />;
  if (isError) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Unable to load growth actions'}
        onRetry={() => refetch()}
      />
    );
  }

  const actions = data || [];

  return (
    <div className="space-y-5">
      <DemoDisclosureBanner
        text="Human-in-the-Loop Execution: Approving or executing an action runs a simulated prototype workflow and logs a measurable Impact Record. No live bank or gateway transactions are modified."
        tone="warning"
      />

      {bannerMsg && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#bfe3d5] bg-status-successSoft px-4 py-2.5 text-xs text-status-success">
          <span>{bannerMsg}</span>
          <Button variant="secondary" size="sm" onClick={() => navigate('/impact')}>
            View Impact Tracker
          </Button>
        </div>
      )}

      <Card>
        <CardHeader
          title="Growth Action Approval Queue"
          subtitle="Review AI-recommended or custom payment optimizations before simulated rollout"
          action={
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              New Action
            </Button>
          }
        />

        <div className="mb-4 flex flex-wrap gap-1.5">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === tab
                  ? 'border-navy-900 bg-navy-900 text-white'
                  : 'border-surface-border bg-white text-ink-secondary hover:bg-surface-subtle'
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
          <div className="space-y-3">
            {actions.map((action) => (
              <div
                key={action._id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-surface-border bg-surface-subtle/40 p-4 md:flex-row md:items-center"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={
                        action.status === 'EXECUTED_SIMULATED'
                          ? 'success'
                          : action.status === 'APPROVED' || action.status === 'SCHEDULED'
                            ? 'info'
                            : action.status === 'REJECTED'
                              ? 'error'
                              : 'warning'
                      }
                    >
                      {action.status.replace(/_/g, ' ')}
                    </Badge>
                    <Badge variant="neutral">{action.targetChannel}</Badge>
                    <Badge variant="neutral">Simulated Workflow</Badge>
                  </div>
                  <h4 className="text-sm font-semibold text-ink-primary">{action.title}</h4>
                  <p className="text-xs text-ink-secondary">{action.description}</p>
                  <p className="text-xs font-medium text-status-success">
                    Expected: {action.expectedImpactSummary} (
                    {formatCompactInr(action.estimatedMonthlyGainInr)} est.)
                  </p>
                  {action.executedAt && (
                    <p className="text-[11px] text-ink-muted">
                      Simulated execution logged on {formatDateTime(action.executedAt)}
                    </p>
                  )}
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
                        <X className="h-3.5 w-3.5" />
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
                        <CalendarClock className="h-3.5 w-3.5" />
                        Schedule
                      </Button>
                      <Button
                        size="sm"
                        onClick={() =>
                          statusMutation.mutate({ id: action._id, status: 'APPROVED' })
                        }
                        disabled={statusMutation.isPending}
                      >
                        <Check className="h-3.5 w-3.5" />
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
                      onClick={() =>
                        statusMutation.mutate({
                          id: action._id,
                          status: 'EXECUTED_SIMULATED',
                        })
                      }
                      disabled={statusMutation.isPending}
                    >
                      <Play className="h-3.5 w-3.5" />
                      Run Simulated Execution
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Growth Action">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-3.5"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-ink-primary">Action Title</label>
            <Input
              required
              placeholder="e.g., Enable UPI fallback on evening card timeouts"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-primary">Action Type</label>
              <Select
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
              <label className="mb-1 block text-xs font-medium text-ink-primary">
                Target Channel
              </label>
              <Select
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
            <label className="mb-1 block text-xs font-medium text-ink-primary">Description</label>
            <Input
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
