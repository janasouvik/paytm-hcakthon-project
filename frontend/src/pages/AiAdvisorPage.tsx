import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, RefreshCw, Send, ShieldAlert } from 'lucide-react';
import { actionsApi, aiApi, analyticsApi } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import { StructuredRecommendation } from '../types';
import { formatCompactInr, formatPercent } from '../utils/format';
import {
  DateRangeBar,
  ErrorState,
  PageHeading,
  PageSkeleton,
} from '../components/shared/StateFeedback';
import { useToast } from '../components/shared/Toast';
import { Badge, Button, Card, CardHeader, Drawer, Input, StatusIndicator } from '../components/ui/primitives';

const DIAGNOSTIC_PROMPTS = [
  'Why did my payment success rate decrease this month?',
  'Which payment method performs best for my margins?',
  'Where am I losing potential revenue?',
  'Which payment channel should I improve first?',
  'Why are customers abandoning high-ticket transactions?',
];

export const AiAdvisorPage: React.FC = () => {
  const { dateFilter, merchant } = useAppStore();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { notify } = useToast();

  const [question, setQuestion] = useState('');
  const [activeConversationId, setActiveConversationId] = useState<string | undefined>();
  const [sentIds, setSentIds] = useState<Record<string, boolean>>({});
  const [selectedRec, setSelectedRec] = useState<StructuredRecommendation | null>(null);

  const convQuery = useQuery({
    queryKey: ['ai-conversations', merchant?._id],
    queryFn: () => aiApi.conversations(),
  });

  const recsQuery = useQuery({
    queryKey: ['ai-recommendations', merchant?._id],
    queryFn: () => aiApi.recommendations(),
  });

  const contextDashQuery = useQuery({
    queryKey: ['advisor-context-dashboard', merchant?._id, dateFilter],
    queryFn: () => analyticsApi.dashboard(dateFilter),
  });

  const contextLeakageQuery = useQuery({
    queryKey: ['advisor-context-leakage', merchant?._id, dateFilter],
    queryFn: () => analyticsApi.leakage(dateFilter),
  });

  const askMutation = useMutation({
    mutationFn: (q: string) =>
      aiApi.ask({
        question: q,
        conversationId: activeConversationId,
        preset: dateFilter.preset,
        startDate: dateFilter.startDate,
        endDate: dateFilter.endDate,
      }),
    onSuccess: (data) => {
      setActiveConversationId(data.conversationId);
      setQuestion('');
      queryClient.invalidateQueries({ queryKey: ['ai-conversations'] });
      queryClient.invalidateQueries({ queryKey: ['ai-recommendations'] });
    },
  });

  const refreshRecsMutation = useMutation({
    mutationFn: () => aiApi.refreshRecommendations(dateFilter.preset),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ai-recommendations'] });
      notify('Diagnostics refreshed from live merchant aggregations.', 'success');
    },
  });

  const sendToActionMutation = useMutation({
    mutationFn: (rec: StructuredRecommendation) =>
      actionsApi.create({
        recommendationId: rec._id,
        title: rec.title,
        actionType:
          rec.targetChannel === 'QR' || rec.recommendedAction.toLowerCase().includes('shift')
            ? 'OPTIMIZE_MIX'
            : 'IMPROVE_ACCEPTANCE',
        description: `${rec.problemIdentified} Action: ${rec.recommendedAction}`,
        targetChannel: rec.targetChannel,
        expectedImpactSummary: rec.estimatedImpact.summary,
        estimatedMonthlyGainInr: rec.estimatedImpact.monthlyNetGainInr,
        estimatedSuccessLiftPct: rec.estimatedImpact.successRateLiftPct,
      }),
    onSuccess: (_data, variables) => {
      setSentIds((prev) => ({ ...prev, [variables.title]: true }));
      queryClient.invalidateQueries({ queryKey: ['actions'] });
      notify(`Added "${variables.title}" to Growth Actions queue.`, 'success');
    },
  });

  const recStatusMutation = useMutation({
    mutationFn: (payload: {
      id: string;
      status: 'OPEN' | 'REVIEWED' | 'ACCEPTED' | 'REJECTED' | 'COMPLETED';
    }) => aiApi.updateRecommendationStatus(payload.id, { status: payload.status }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['ai-recommendations'] });
      queryClient.invalidateQueries({ queryKey: ['reports'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-recs-count'] });
      if (selectedRec && selectedRec._id === updated._id) {
        setSelectedRec(updated);
      }
      notify(`Recommendation marked as ${updated.status?.toLowerCase()}.`, 'success');
    },
  });

  if (convQuery.isLoading || recsQuery.isLoading) return <PageSkeleton />;
  if (convQuery.isError || recsQuery.isError) {
    const err = convQuery.error || recsQuery.error;
    return (
      <div className="space-y-5">
        <PageHeading
          title="Your Merchant Growth Advisor"
          subtitle="Evidence-based analysis and structured recommendations grounded in real ledger math."
        />
        <ErrorState
          message={err instanceof Error ? err.message : 'Unable to load AI Growth Advisor'}
          onRetry={() => {
            void convQuery.refetch();
            void recsQuery.refetch();
          }}
        />
      </div>
    );
  }

  const conversations = convQuery.data || [];
  const activeConversation =
    conversations.find((c) => c._id === activeConversationId) || conversations[0];
  const recommendations = recsQuery.data || [];
  const kpis = contextDashQuery.data?.kpis;
  const alerts = contextLeakageQuery.data?.alerts || [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || askMutation.isPending) return;
    askMutation.mutate(question.trim());
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title="Your Merchant Growth Advisor"
        subtitle="Evidence-based analysis, detected opportunities, and structured recommendations."
        breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'AI Growth Advisor' }]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <DateRangeBar tone="dark" />
            <Button
              variant="pillWhite"
              size="sm"
              onClick={() => refreshRecsMutation.mutate()}
              disabled={refreshRecsMutation.isPending}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              {refreshRecsMutation.isPending ? 'Refreshing...' : 'Re-run Diagnostics'}
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Main Structured Intelligence Panel */}
        <div className="space-y-5 lg:col-span-8">
          <Card className="rounded-[24px]">
            <CardHeader
              title="Evidence-Based Analysis"
              subtitle="Every metric cited is computed by MongoDB pipelines before AI synthesis"
              action={
                <div className="flex items-center gap-2">
                  {conversations.length > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setActiveConversationId(undefined)}
                    >
                      New Analysis
                    </Button>
                  )}
                  <Badge variant="info">Grounded Engine</Badge>
                </div>
              }
            />

            <div className="mb-4 flex flex-wrap gap-1.5">
              {DIAGNOSTIC_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => askMutation.mutate(prompt)}
                  disabled={askMutation.isPending}
                  className="rounded-full border border-[#E5EDF3] bg-[#F2FAFD] px-3 py-1.5 text-left text-xs font-medium text-[#172B4D] transition-colors hover:border-[#00BAF2] hover:bg-[#E6F8FE] disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="mb-5 flex gap-2">
              <Input
                aria-label="Ask AI Growth Advisor"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask why success rate changed, which channel performs best, or where revenue is leaking..."
              />
              <Button type="submit" disabled={askMutation.isPending || !question.trim()}>
                <Send className="h-4 w-4" aria-hidden="true" />
                Analyze
              </Button>
            </form>

            {askMutation.isError && (
              <div className="mb-4">
                <ErrorState
                  message={
                    askMutation.error instanceof Error
                      ? askMutation.error.message
                      : 'Unable to run AI analysis'
                  }
                  onRetry={() => {
                    if (question.trim()) askMutation.mutate(question.trim());
                  }}
                />
              </div>
            )}

            {conversations.length > 1 && (
              <div className="mb-4 flex items-center gap-1.5 overflow-x-auto pb-1">
                {conversations.slice(0, 5).map((c) => (
                  <button
                    key={c._id}
                    type="button"
                    onClick={() => setActiveConversationId(c._id)}
                    className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-medium transition-colors ${
                      activeConversation?._id === c._id
                        ? 'border-[#00BAF2] bg-[#E6F8FE] text-[#002970]'
                        : 'border-[#E5EDF3] bg-white text-[#718096] hover:text-[#172B4D]'
                    }`}
                  >
                    {c.title.slice(0, 38)}
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-4">
              {askMutation.isPending && (
                <div className="rounded-[18px] border border-[#B8E6FA] bg-[#E6F8FE] p-4 text-xs text-[#002970]">
                  Computing transaction aggregations and generating structured recommendations...
                </div>
              )}

              {!activeConversation || activeConversation.messages.length === 0 ? (
                <div className="rounded-[18px] border border-dashed border-[#E5EDF3] bg-[#F2FAFD] p-8 text-center">
                  <p className="text-sm font-semibold text-[#002970]">
                    Ready to analyze {merchant?.businessName || 'your merchant'} payment mix
                  </p>
                  <p className="mt-1 text-xs text-[#718096]">
                    Choose a diagnostic prompt above or ask a custom question. Each analysis breaks
                    down Opportunity Detected, Supporting Data, Recommended Action, and Estimated
                    Impact.
                  </p>
                </div>
              ) : (
                activeConversation.messages.map((msg, idx) =>
                  msg.role === 'user' ? (
                    <div
                      key={idx}
                      className="rounded-[18px] border border-[#E5EDF3] bg-[#F2FAFD] px-4 py-3"
                    >
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#718096]">
                        Merchant Inquiry
                      </span>
                      <p className="mt-1 text-sm font-medium text-[#002970]">{msg.content}</p>
                    </div>
                  ) : (
                    <div
                      key={idx}
                      className="space-y-4 rounded-[20px] border border-[#E5EDF3] bg-white p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5EDF3] pb-3">
                        <span className="text-xs font-semibold text-[#002970]">
                          Opportunity Detected &amp; Analysis
                        </span>
                        <Badge variant="neutral">Engine: {msg.providerUsed || 'deterministic'}</Badge>
                      </div>

                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#718096]">
                          Observation
                        </p>
                        <p className="mt-1 text-sm leading-relaxed text-[#172B4D]">{msg.content}</p>
                      </div>

                      {msg.keyFindings && msg.keyFindings.length > 0 && (
                        <div className="rounded-[16px] border border-[#E5EDF3] bg-[#F2FAFD] p-4">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#718096]">
                            Supporting Transaction Data
                          </p>
                          <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[#172B4D]">
                            {msg.keyFindings.map((f, i) => (
                              <li key={i}>{f}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {msg.structuredRecommendations && msg.structuredRecommendations.length > 0 && (
                        <div className="space-y-2.5">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#718096]">
                            Recommended Action &amp; Estimated Impact
                          </p>
                          {msg.structuredRecommendations.map((r, rIdx) => (
                            <div
                              key={rIdx}
                              className="rounded-[16px] border border-[#E5EDF3] bg-[#F2FAFD] p-4 text-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold text-[#002970]">{r.title}</span>
                                <Badge variant="info">{r.targetChannel}</Badge>
                              </div>
                              <p className="mt-1.5 text-[#718096]">
                                <strong className="text-[#172B4D]">Explanation:</strong>{' '}
                                {r.rootCauseHypothesis}
                              </p>
                              <p className="mt-1 text-[#172B4D]">
                                <strong>Recommended Action:</strong> {r.recommendedAction}
                              </p>
                              <p className="mt-1.5 font-semibold text-[#16845B]">
                                Estimated Impact: {r.estimatedImpact.summary} (
                                {formatCompactInr(r.estimatedImpact.monthlyNetGainInr)} est.)
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      {msg.uncertaintyAndLimitations && (
                        <div className="flex items-start gap-2 rounded-[14px] border border-[#B8E6FA] bg-[#E6F8FE] px-3.5 py-2.5 text-[11px] text-[#002970]">
                          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#007FC4]" aria-hidden="true" />
                          <span>
                            <strong>Confidence &amp; Limitations:</strong>{' '}
                            {msg.uncertaintyAndLimitations}
                          </span>
                        </div>
                      )}
                    </div>
                  )
                )
              )}
            </div>
          </Card>
        </div>

        {/* Right Contextual Rail */}
        <div className="space-y-5 lg:col-span-4">
          <Card className="rounded-[24px]">
            <CardHeader
              title="Merchant Performance Context"
              subtitle={
                merchant ? `${merchant.businessName} · ${dateFilter.preset.toUpperCase()}` : undefined
              }
            />
            {kpis ? (
              <div className="divide-y divide-[#E5EDF3] text-xs">
                {[
                  ['Payment Success Rate', formatPercent(kpis.paymentSuccessRate)],
                  ['Gross Payment Volume', formatCompactInr(kpis.totalTransactionValue)],
                  ['Estimated MDR Cost', formatCompactInr(kpis.estimatedPaymentCosts)],
                  ['Net Proceeds', formatCompactInr(kpis.netProceeds)],
                  ['Attempted Failed Value', formatCompactInr(kpis.attemptedFailedValue)],
                ].map(([label, val]) => (
                  <div key={label} className="flex items-center justify-between py-2.5">
                    <span className="text-[#718096]">{label}</span>
                    <span className="tabular-nums font-semibold text-[#002970]">{val}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#718096]">Loading merchant context...</p>
            )}
          </Card>

          <Card className="rounded-[24px]">
            <CardHeader
              title="Identified Opportunities"
              subtitle="Signals detected in ledger"
              action={
                <Link to="/leakage" className="text-xs font-semibold text-[#007FC4] hover:text-[#002970] hover:underline">
                  Inspect all
                </Link>
              }
            />
            {alerts.length === 0 ? (
              <p className="text-xs text-[#718096]">No active anomalies detected.</p>
            ) : (
              <div className="space-y-2.5">
                {alerts.slice(0, 3).map((alert) => (
                  <div
                    key={alert.id}
                    className="rounded-[16px] border border-[#E5EDF3] bg-[#F2FAFD] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <StatusIndicator
                        status={alert.severity}
                        tone={
                          alert.severity === 'CRITICAL'
                            ? 'error'
                            : alert.severity === 'HIGH'
                              ? 'warning'
                              : 'info'
                        }
                      />
                      <span className="text-[11px] text-[#718096]">{alert.channel}</span>
                    </div>
                    <p className="mt-1.5 font-medium text-[#172B4D]">{alert.title}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="rounded-[24px]">
            <CardHeader
              title="Recommended Actions"
              subtitle="Human approval required before simulated rollout"
            />
            <div className="space-y-3">
              {recommendations.slice(0, 6).map((rec, idx) => {
                const isSent = sentIds[rec.title] || rec.status === 'CONVERTED';
                const currentStatus = rec.status || 'OPEN';
                const statusTone =
                  currentStatus === 'ACCEPTED' ||
                  currentStatus === 'COMPLETED' ||
                  currentStatus === 'CONVERTED'
                    ? 'success'
                    : currentStatus === 'REJECTED' || currentStatus === 'DISMISSED'
                      ? 'error'
                      : currentStatus === 'REVIEWED'
                        ? 'info'
                        : 'warning';
                return (
                  <div
                    key={rec._id || idx}
                    className="rounded-[16px] border border-[#E5EDF3] bg-[#F2FAFD] p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <StatusIndicator
                        status={`${rec.priority} Priority`}
                        tone={
                          rec.priority === 'CRITICAL'
                            ? 'error'
                            : rec.priority === 'HIGH'
                              ? 'warning'
                              : 'info'
                        }
                      />
                      <StatusIndicator status={currentStatus.replace(/_/g, ' ')} tone={statusTone} />
                    </div>
                    <h4 className="mt-2 font-semibold text-[#002970]">{rec.title}</h4>
                    <p className="mt-1 text-[#718096]">{rec.recommendedAction}</p>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-[#16845B]">
                        Est. impact: {formatCompactInr(rec.estimatedImpact.monthlyNetGainInr)}
                      </span>
                      <span className="text-[#718096]">{rec.confidenceLevel} confidence</span>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#E5EDF3] pt-2.5">
                      <Button variant="secondary" size="sm" onClick={() => setSelectedRec(rec)}>
                        Details
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => navigate('/simulator')}>
                        Simulate
                      </Button>
                      {rec._id && (
                        <>
                          {currentStatus === 'OPEN' && (
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={recStatusMutation.isPending}
                              onClick={() =>
                                recStatusMutation.mutate({ id: rec._id!, status: 'REVIEWED' })
                              }
                            >
                              Mark Reviewed
                            </Button>
                          )}
                          {currentStatus !== 'ACCEPTED' && currentStatus !== 'COMPLETED' && (
                            <Button
                              size="sm"
                              disabled={recStatusMutation.isPending}
                              onClick={() =>
                                recStatusMutation.mutate({ id: rec._id!, status: 'ACCEPTED' })
                              }
                            >
                              Accept
                            </Button>
                          )}
                          {currentStatus === 'ACCEPTED' && (
                            <Button
                              size="sm"
                              disabled={recStatusMutation.isPending}
                              onClick={() =>
                                recStatusMutation.mutate({ id: rec._id!, status: 'COMPLETED' })
                              }
                            >
                              Mark Completed
                            </Button>
                          )}
                          {currentStatus !== 'REJECTED' && currentStatus !== 'COMPLETED' && (
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={recStatusMutation.isPending}
                              onClick={() =>
                                recStatusMutation.mutate({ id: rec._id!, status: 'REJECTED' })
                              }
                            >
                              Reject
                            </Button>
                          )}
                        </>
                      )}
                      {isSent ? (
                        <Button variant="ghost" size="sm" onClick={() => navigate('/actions')}>
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#16845B]" aria-hidden="true" />
                          Queued
                        </Button>
                      ) : (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => sendToActionMutation.mutate(rec)}
                          disabled={sendToActionMutation.isPending}
                        >
                          Send to Actions
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      </div>

      {/* Recommendation Detail Drawer */}
      <Drawer
        open={Boolean(selectedRec)}
        onClose={() => setSelectedRec(null)}
        title="Recommendation Details"
      >
        {selectedRec && (
          <div className="space-y-4 text-xs">
            <div className="rounded-[18px] border border-[#E5EDF3] bg-[#F2FAFD] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge variant="info">{selectedRec.targetChannel}</Badge>
                <Badge variant="neutral">{selectedRec.confidenceLevel} Confidence</Badge>
              </div>
              <h2 className="mt-2 text-sm font-semibold text-[#002970]">{selectedRec.title}</h2>
              <p className="mt-1 text-[#718096]">
                Priority: <strong className="text-[#172B4D]">{selectedRec.priority}</strong> ·
                Status:{' '}
                <strong className="text-[#172B4D]">{selectedRec.status || 'OPEN'}</strong>
              </p>
            </div>

            <div className="space-y-3 rounded-[18px] border border-[#E5EDF3] bg-white p-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#718096]">
                  1. Observation
                </p>
                <p className="mt-1 leading-relaxed text-[#172B4D]">
                  {selectedRec.problemIdentified}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#718096]">
                  2. Supporting Evidence
                </p>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-[#172B4D]">
                  {selectedRec.supportingEvidence.map((ev, i) => (
                    <li key={i}>{ev}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#718096]">
                  3. Possible Explanation
                </p>
                <p className="mt-1 leading-relaxed text-[#172B4D]">
                  {selectedRec.rootCauseHypothesis}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#718096]">
                  4. Recommended Action
                </p>
                <p className="mt-1 leading-relaxed text-[#172B4D]">
                  {selectedRec.recommendedAction}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#718096]">
                  5. Estimated Business Impact (Modelled)
                </p>
                <p className="mt-1 font-semibold text-[#16845B]">
                  {selectedRec.estimatedImpact.summary} (
                  {formatCompactInr(selectedRec.estimatedImpact.monthlyNetGainInr)}/mo est.,{' '}
                  {formatCompactInr(selectedRec.estimatedImpact.mdrSavingsInr)} MDR savings)
                </p>
              </div>
              <div className="rounded-[12px] border border-[#B8E6FA] bg-[#E6F8FE] p-3 text-[#002970]">
                <p className="font-semibold">Data Limitations &amp; Confidence</p>
                <p className="mt-0.5 leading-relaxed">{selectedRec.uncertaintyNotes}</p>
              </div>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
};
