import { z } from 'zod';
import { env } from '../../config/env';
import { Merchant } from '../../models/Merchant';
import {
  AdvisorFactPacket,
  AdvisorResponsePayload,
  buildDeterministicAdvice,
  buildFactPacket,
} from './deterministicAdvisor';

const llmOutputSchema = z.object({
  answerSummary: z.string().min(10),
  keyFindings: z.array(z.string()).min(1).max(6),
  recommendations: z
    .array(
      z.object({
        title: z.string(),
        problemIdentified: z.string(),
        supportingEvidence: z.array(z.string()).min(1),
        rootCauseHypothesis: z.string(),
        recommendedAction: z.string(),
        targetChannel: z.string(),
        estimatedImpact: z.object({
          successRateLiftPct: z.number(),
          monthlyNetGainInr: z.number(),
          mdrSavingsInr: z.number(),
          summary: z.string(),
        }),
        confidenceLevel: z.enum(['HIGH', 'MEDIUM', 'LOW']),
        priority: z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']),
        approvalRequired: z.boolean(),
        uncertaintyNotes: z.string(),
      })
    )
    .min(1)
    .max(4),
  uncertaintyAndLimitations: z.string().min(10),
});

function buildGroundedPrompt(question: string, facts: AdvisorFactPacket): string {
  const compactFacts = {
    merchantName: facts.merchantName,
    category: facts.category,
    city: facts.city,
    periodLabel: facts.periodLabel,
    totalTransactions: facts.totalTransactions,
    successfulTransactions: facts.successfulTransactions,
    failedTransactions: facts.failedTransactions,
    overallSuccessRate: facts.overallSuccessRate,
    prevSuccessRate: facts.prevSuccessRate,
    successRateDeltaPct: facts.successRateDeltaPct,
    grossTransactionValueInr: facts.grossTransactionValueInr,
    estimatedMdrCostInr: facts.estimatedMdrCostInr,
    netProceedsInr: facts.netProceedsInr,
    attemptedFailedValueInr: facts.attemptedFailedValueInr,
    averageTransactionValueInr: facts.averageTransactionValueInr,
    channels: facts.channels.map((c) => ({
      channel: c.channel,
      displayName: c.displayName,
      totalTransactions: c.totalTransactions,
      failedTransactions: c.failedTransactions,
      successRate: c.successRate,
      failureRate: c.failureRate,
      grossTransactionValue: c.grossTransactionValue,
      assumedMdrPercent: c.assumedMdrPercent,
      estimatedMdrCost: c.estimatedMdrCost,
      netProceeds: c.netProceeds,
      topFailureReason: c.topFailureReason,
    })),
    leakageAlerts: facts.leakageAlerts.map((a) => ({
      title: a.title,
      severity: a.severity,
      channel: a.channel,
      observedFacts: a.observedFacts,
      attemptedAtRiskValueInr: a.attemptedAtRiskValueInr,
    })),
  };

  return `You are VyaparIQ, an institutional AI payment growth advisor for Indian merchants.
STRICT RULES:
1. NEVER invent or alter financial numbers. Only cite exact figures from the VERIFIED_FACTS JSON below.
2. Distinguish observed facts from suspected causes.
3. Explicitly note uncertainty and that MDR rates are configurable prototype assumptions.
4. Return ONLY valid JSON matching this exact shape:
{
  "answerSummary": "concise evidence-backed answer",
  "keyFindings": ["finding 1", "finding 2", "finding 3"],
  "recommendations": [
    {
      "title": "...",
      "problemIdentified": "...",
      "supportingEvidence": ["..."],
      "rootCauseHypothesis": "...",
      "recommendedAction": "...",
      "targetChannel": "UPI|QR|DEBIT_CARD|CREDIT_CARD|WALLET|POS|ALL",
      "estimatedImpact": {
        "successRateLiftPct": 2.5,
        "monthlyNetGainInr": 25000,
        "mdrSavingsInr": 4000,
        "summary": "..."
      },
      "confidenceLevel": "HIGH|MEDIUM|LOW",
      "priority": "CRITICAL|HIGH|MEDIUM|LOW",
      "approvalRequired": true,
      "uncertaintyNotes": "..."
    }
  ],
  "uncertaintyAndLimitations": "..."
}

MERCHANT QUESTION: "${question}"

VERIFIED_FACTS:
${JSON.stringify(compactFacts)}`;
}

async function callGemini(prompt: string): Promise<unknown> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8500);
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent?key=${encodeURIComponent(
      env.GEMINI_API_KEY
    )}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
        },
      }),
    });
    if (!res.ok) {
      throw new Error(`Gemini HTTP ${res.status}`);
    }
    const body = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = body.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Empty Gemini response');
    return JSON.parse(text);
  } finally {
    clearTimeout(timeout);
  }
}

async function callSarvam(prompt: string): Promise<unknown> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8500);
  try {
    const res = await fetch('https://api.sarvam.ai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': env.SARVAM_API_KEY,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: env.SARVAM_MODEL,
        temperature: 0.2,
        messages: [
          { role: 'system', content: 'You output strictly valid JSON only.' },
          { role: 'user', content: prompt },
        ],
      }),
    });
    if (!res.ok) {
      throw new Error(`Sarvam HTTP ${res.status}`);
    }
    const body = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = body.choices?.[0]?.message?.content;
    if (!text) throw new Error('Empty Sarvam response');
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    return JSON.parse(jsonMatch ? jsonMatch[0] : text);
  } finally {
    clearTimeout(timeout);
  }
}

export async function runGroundedAiAdvisor(
  merchantId: string,
  question: string,
  preset?: string,
  startDate?: string,
  endDate?: string
): Promise<AdvisorResponsePayload> {
  const [facts, merchant] = await Promise.all([
    buildFactPacket(merchantId, preset, startDate, endDate),
    Merchant.findById(merchantId).select('aiSettings').lean(),
  ]);

  const fallback = buildDeterministicAdvice(question, facts);
  const provider = merchant?.aiSettings?.preferredProvider || env.LLM_PROVIDER;

  if (provider === 'deterministic') {
    return fallback;
  }

  try {
    const prompt = buildGroundedPrompt(question, facts);
    let rawJson: unknown = null;
    let used = 'deterministic';

    if (provider === 'gemini' && env.GEMINI_API_KEY) {
      rawJson = await callGemini(prompt);
      used = `gemini:${env.GEMINI_MODEL}`;
    } else if (provider === 'sarvam' && env.SARVAM_API_KEY) {
      rawJson = await callSarvam(prompt);
      used = `sarvam:${env.SARVAM_MODEL}`;
    } else {
      return fallback;
    }

    const validated = llmOutputSchema.safeParse(rawJson);
    if (!validated.success) {
      return fallback;
    }

    return {
      answerSummary: validated.data.answerSummary,
      keyFindings: validated.data.keyFindings,
      recommendations: validated.data.recommendations,
      uncertaintyAndLimitations: validated.data.uncertaintyAndLimitations,
      providerUsed: used,
      factPacket: facts,
    };
  } catch {
    // Graceful deterministic fallback whenever offline, rate-limited, or unconfigured
    return fallback;
  }
}
