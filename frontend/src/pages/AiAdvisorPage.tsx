import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Bot, CheckCircle2, RefreshCw, Send, ShieldAlert, Sparkles } from 'lucide-react';
import { actionsApi, aiApi } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import { StructuredRecommendation } from '../types';
import { formatCompactInr } from '../utils/format';
import { ErrorState, PageSkeleton } from '../components/shared/StateFeedback';
import { Badge, Button, Card, CardHeader, Input } from '../components/ui/primitives';

const SUGGESTED_QUESTIONS = [
  'Why did my payment success rate decrease?',
  'Which payment method performs best for my margins?',
  'Where am I losing potential revenue?',
  'Which payment channel should I improve first?',
  'Why are customers abandoning high-ticket transactions?',
];

export const AiAdvisorPage: React.FC = () => {
  const { dateFilter, merchant } = useAppStore();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [question, setQuestion] = useState('');
  const [activeConversationId, setActiveConversationId] = useState<string | undefined>();
  const [sentIds, setSentIds] = useState<Record<string, boolean>>({});

  const convQuery = useQuery({
    queryKey: ['ai-conversations', merchant?._id],
    queryFn: () => aiApi.conversations(),
  });

  const recsQuery = useQuery({
    queryKey: ['ai-recommendations', merchant?._id],
    queryFn: () => aiApi.recommendations(),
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
    },
  });

  if (convQuery.isLoading || recsQuery.isLoading) return <PageSkeleton />;
  if (convQuery.isError || recsQuery.isError) {
    const err = convQuery.error || recsQuery.error;
    return (
      <ErrorState
        message={err instanceof Error ? err.message : 'Unable to load AI Growth Advisor'}
        onRetry={() => {
          void convQuery.refetch();
          void recsQuery.refetch();
        }}
      />
    );
  }

  const conversations = convQuery.data || [];
  const activeConversation =
    conversations.find((c) => c._id === activeConversationId) || conversations[0];
  const recommendations = recsQuery.data || [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || askMutation.isPending) return;
    askMutation.mutate(question.trim());
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Rail: Quick Questions & Conversations */}
        <div className="space-y-4 lg:col-span-4">
          <Card>
            <CardHeader
              title="Ask Your Payment Advisor"
              subtitle="Questions run against real MongoDB transaction metrics"
            />
            <div className="space-y-2">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => askMutation.mutate(q)}
                  disabled={askMutation.isPending}
                  className="w-full rounded-lg border border-surface-border bg-surface-subtle px-3 py-2 text-left text-xs font-medium text-ink-primary transition-colors hover:border-brand-blue hover:bg-brand-blueSoft/50 disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Recent Analyses"
              action={
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setActiveConversationId(undefined)}
                >
                  New Thread
                </Button>
              }
            />
            {conversations.length === 0 ? (
              <p className="text-xs text-ink-secondary">
                No conversations yet. Click a suggested question to run an analysis.
              </p>
            ) : (
              <div className="space-y-1.5">
                {conversations.map((c) => (
                  <button
                    key={c._id}
                    type="button"
                    onClick={() => setActiveConversationId(c._id)}
                    className={`w-full truncate rounded-lg px-2.5 py-2 text-left text-xs ${
                      activeConversation?._id === c._id
                        ? 'bg-brand-blueSoft font-semibold text-navy-900'
                        : 'text-ink-secondary hover:bg-surface-subtle'
                    }`}
                  >
                    {c.title}
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Right Pane: Grounded Conversation Thread */}
        <Card className="flex flex-col lg:col-span-8">
          <CardHeader
            title="Grounded AI Reasoning Thread"
            subtitle="Deterministic financial facts + modular LLM/fallback reasoning"
            action={
              <Badge variant="info">
                <Bot className="h-3 w-3" /> Grounded Mode
              </Badge>
            }
          />

          <div className="mb-4 max-h-[520px] flex-1 space-y-4 overflow-y-auto pr-1">
            {!activeConversation || activeConversation.messages.length === 0 ? (
              <div className="rounded-xl border border-dashed border-surface-border bg-surface-subtle p-6 text-center">
                <Sparkles className="mx-auto mb-2 h-6 w-6 text-brand-blueDark" />
                <p className="text-sm font-semibold text-ink-primary">
                  Ready to inspect {merchant?.businessName}&apos;s payment mix
                </p>
                <p className="mt-1 text-xs text-ink-secondary">
                  Ask a question below or select a prompt on the left. Every figure returned is
                  verified by backend analytics services.
                </p>
              </div>
            ) : (
              activeConversation.messages.map((msg, idx) => (
                <div
                  key={idx}
                  className={
                    msg.role === 'user'
                      ? 'ml-auto max-w-[85%] rounded-xl bg-navy-900 px-4 py-3 text-sm text-white'
                      : 'rounded-xl border border-surface-border bg-surface-subtle p-4 text-sm text-ink-primary'
                  }
                >
                  {msg.role === 'user' ? (
                    <p>{msg.content}</p>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold uppercase tracking-wide text-navy-900">
                          VyaparIQ Analysis
                        </span>
                        <Badge variant="neutral">Engine: {msg.providerUsed || 'deterministic'}</Badge>
                      </div>
                      <p className="leading-relaxed text-ink-primary">{msg.content}</p>

                      {msg.keyFindings && msg.keyFindings.length > 0 && (
                        <div className="rounded-lg border border-surface-border bg-white p-3">
                          <p className="mb-1.5 text-[11px] font-semibold uppercase text-ink-secondary">
                            Verified Evidence
                          </p>
                          <ul className="list-disc space-y-1 pl-4 text-xs text-ink-primary">
                            {msg.keyFindings.map((f, i) => (
                              <li key={i}>{f}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {msg.uncertaintyAndLimitations && (
                        <div className="flex items-start gap-2 rounded-lg border border-[#f4d8a8] bg-status-warningSoft px-3 py-2 text-[11px] text-[#8a570c]">
                          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>{msg.uncertaintyAndLimitations}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}

            {askMutation.isPending && (
              <div className="rounded-xl border border-surface-border bg-surface-subtle p-4 text-xs text-ink-secondary">
                Computing backend transaction aggregations and generating grounded recommendations...
              </div>
            )}
          </div>

          {askMutation.isError && (
            <p className="mb-3 text-xs text-status-error">
              {askMutation.error instanceof Error ? askMutation.error.message : 'Advisor failed'}
            </p>
          )}

          <form onSubmit={handleSubmit} className="flex gap-2 border-t border-surface-border pt-3">
            <Input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask why success rate dropped, which channel costs most, or where revenue is leaking..."
            />
            <Button type="submit" disabled={askMutation.isPending || !question.trim()}>
              <Send className="h-4 w-4" />
              Ask
            </Button>
          </form>
        </Card>
      </div>

      {/* Structured Recommendations Queue */}
      <Card>
        <CardHeader
          title="Structured AI Recommendations"
          subtitle="Every recommendation includes supporting evidence, root-cause hypothesis, confidence level, and human approval gate"
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => refreshRecsMutation.mutate()}
              disabled={refreshRecsMutation.isPending}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {refreshRecsMutation.isPending ? 'Refreshing...' : 'Re-run Diagnostics'}
            </Button>
          }
        />

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {recommendations.slice(0, 4).map((rec, idx) => {
            const isSent = sentIds[rec.title] || rec.status === 'CONVERTED';
            return (
              <div
                key={rec._id || idx}
                className="flex flex-col justify-between rounded-xl border border-surface-border bg-surface-subtle/50 p-4"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant={
                          rec.priority === 'CRITICAL'
                            ? 'error'
                            : rec.priority === 'HIGH'
                              ? 'warning'
                              : 'info'
                        }
                      >
                        {rec.priority} Priority
                      </Badge>
                      <Badge variant="neutral">Confidence: {rec.confidenceLevel}</Badge>
                      <Badge variant="info">{rec.targetChannel}</Badge>
                    </div>
                    {rec.approvalRequired && <Badge variant="warning">Approval Required</Badge>}
                  </div>

                  <h4 className="text-sm font-semibold text-ink-primary">{rec.title}</h4>
                  <p className="text-xs text-ink-secondary">
                    <strong className="text-ink-primary">Problem:</strong> {rec.problemIdentified}
                  </p>
                  <div className="rounded-lg border border-surface-border bg-white p-2.5 text-xs">
                    <p className="font-semibold text-ink-primary">Supporting Evidence:</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-ink-secondary">
                      {rec.supportingEvidence.map((ev, i) => (
                        <li key={i}>{ev}</li>
                      ))}
                    </ul>
                  </div>
                  <p className="text-xs text-ink-secondary">
                    <strong className="text-ink-primary">Root-Cause Hypothesis:</strong>{' '}
                    {rec.rootCauseHypothesis}
                  </p>
                  <p className="text-xs text-ink-primary">
                    <strong>Recommended Action:</strong> {rec.recommendedAction}
                  </p>
                  <p className="text-xs font-medium text-status-success">
                    Estimated Impact: {rec.estimatedImpact.summary} (
                    {formatCompactInr(rec.estimatedImpact.monthlyNetGainInr)} potential)
                  </p>
                  <p className="text-[11px] text-ink-muted">
                    Uncertainty: {rec.uncertaintyNotes}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-surface-border pt-3">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => navigate('/simulator')}
                  >
                    Test in Simulator
                  </Button>
                  {isSent ? (
                    <Button variant="ghost" size="sm" onClick={() => navigate('/actions')}>
                      <CheckCircle2 className="h-3.5 w-3.5 text-status-success" />
                      Queued in Actions
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      onClick={() => sendToActionMutation.mutate(rec)}
                      disabled={sendToActionMutation.isPending}
                    >
                      Send to Growth Actions
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
};
