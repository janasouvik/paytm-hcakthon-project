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

function buildGroundedPrompt(
  question: string,
  facts: AdvisorFactPacket,
  languageCode = 'en-IN'
): string {
  const languageHint =
    languageCode === 'hi-IN'
      ? 'Respond in natural Hindi (Devanagari script) using clear Indian financial phrasing, while keeping JSON keys in English.'
      : languageCode === 'kn-IN'
        ? 'Respond in natural Kannada script using clear Indian financial phrasing, while keeping JSON keys in English.'
        : languageCode !== 'en-IN'
          ? `Respond in language code ${languageCode} using clear Indian financial phrasing, while keeping JSON keys in English.`
          : 'Respond in clear, concise English.';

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
    smartCheckoutSummary: facts.smartCheckoutSummary,
    whatIfSummary: facts.whatIfSummary,
    recentTransactionsSummary: facts.recentTransactionsSummary?.slice(0, 3),
  };

  return `You are VyaparIQ, an institutional AI payment growth advisor for Indian merchants.
STRICT RULES:
1. NEVER invent or alter financial numbers. Only cite exact figures from the VERIFIED_FACTS JSON below.
2. Distinguish observed facts from suspected causes.
3. Explicitly note uncertainty and that MDR rates are configurable prototype assumptions.
4. ${languageHint}
5. Return ONLY valid JSON matching this exact shape:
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

function resolveSarvamModel(): string {
  const configured = (env.SARVAM_MODEL || 'sarvam-105b').trim();
  if (configured === 'sarvam-m') {
    console.warn('[ai] SARVAM_MODEL=sarvam-m is deprecated by Sarvam AI; using sarvam-105b instead.');
    return 'sarvam-105b';
  }
  return configured;
}

function extractJsonObject(text: string): unknown {
  const trimmed = text.trim();
  const withoutFences = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const jsonMatch = withoutFences.match(/\{[\s\S]*\}/);
  return JSON.parse(jsonMatch ? jsonMatch[0] : withoutFences);
}

async function callSarvam(prompt: string, attempt = 1): Promise<unknown> {
  const model = resolveSarvamModel();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch('https://api.sarvam.ai/v2/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': env.SARVAM_API_KEY,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 1400,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: 'You are VyaparIQ. Output strictly valid JSON only.' },
          { role: 'user', content: prompt },
        ],
      }),
    });

    if ((res.status === 429 || res.status >= 500) && attempt < 2) {
      const retryAfterSec = Number(res.headers.get('retry-after') || '1');
      const delayMs = Math.min(Math.max(retryAfterSec, 1) * 1000, 3000);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      return callSarvam(prompt, attempt + 1);
    }

    if (!res.ok) {
      throw new Error(`Sarvam HTTP ${res.status}`);
    }

    const body = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = body.choices?.[0]?.message?.content;
    if (!text) throw new Error('Empty Sarvam response');
    return extractJsonObject(text);
  } finally {
    clearTimeout(timeout);
  }
}

export async function invokeConfiguredLlmJson(
  preferredProvider: string | undefined,
  prompt: string
): Promise<{ rawJson: unknown; providerUsed: string } | null> {
  const provider = preferredProvider || env.LLM_PROVIDER;
  if (provider === 'deterministic') {
    return null;
  }

  if (provider === 'gemini' && env.GEMINI_API_KEY) {
    const rawJson = await callGemini(prompt);
    return { rawJson, providerUsed: `gemini:${env.GEMINI_MODEL}` };
  }
  if (provider === 'sarvam' && env.SARVAM_API_KEY) {
    const rawJson = await callSarvam(prompt);
    return { rawJson, providerUsed: `sarvam:${resolveSarvamModel()}` };
  }
  return null;
}

export async function runGroundedAiAdvisor(
  merchantId: string,
  question: string,
  preset?: string,
  startDate?: string,
  endDate?: string,
  languageCode = 'en-IN'
): Promise<AdvisorResponsePayload> {
  const [facts, merchant] = await Promise.all([
    buildFactPacket(merchantId, preset, startDate, endDate),
    Merchant.findById(merchantId).select('aiSettings').lean(),
  ]);

  const fallback = buildDeterministicAdvice(question, facts);

  try {
    const prompt = buildGroundedPrompt(question, facts, languageCode);
    const llmResult = await invokeConfiguredLlmJson(merchant?.aiSettings?.preferredProvider, prompt);
    if (!llmResult) {
      return fallback;
    }

    const validated = llmOutputSchema.safeParse(llmResult.rawJson);
    if (!validated.success) {
      console.warn('[ai] LLM output failed schema validation; using deterministic fallback.');
      return fallback;
    }

    return {
      answerSummary: validated.data.answerSummary,
      keyFindings: validated.data.keyFindings,
      recommendations: validated.data.recommendations,
      uncertaintyAndLimitations: validated.data.uncertaintyAndLimitations,
      providerUsed: llmResult.providerUsed,
      factPacket: facts,
    };
  } catch (err) {
    console.warn(
      '[ai] External LLM provider unavailable, falling back to deterministic advisor:',
      err instanceof Error ? err.message : 'Unknown error'
    );
    // Graceful deterministic fallback whenever offline, rate-limited, or unconfigured
    return fallback;
  }
}
