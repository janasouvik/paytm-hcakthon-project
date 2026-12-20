import { Types } from 'mongoose';
import { env } from '../../config/env';
import { AIConversation } from '../../models/AIConversation';
import { AppError } from '../../utils/AppError';
import { runGroundedAiAdvisor } from './llmProvider';

export const SUPPORTED_VOICE_LANGUAGES = [
  { code: 'en-IN', label: 'English (India)' },
  { code: 'hi-IN', label: 'Hindi' },
  { code: 'kn-IN', label: 'Kannada' },
  { code: 'ta-IN', label: 'Tamil' },
  { code: 'te-IN', label: 'Telugu' },
  { code: 'bn-IN', label: 'Bengali' },
  { code: 'mr-IN', label: 'Marathi' },
] as const;

const ALLOWED_LANG_CODES = new Set<string>(SUPPORTED_VOICE_LANGUAGES.map((l) => l.code));

export function normalizeVoiceLanguage(raw?: string): string {
  if (!raw) return 'en-IN';
  const cleaned = raw.trim();
  if (ALLOWED_LANG_CODES.has(cleaned)) return cleaned;
  if (cleaned === 'unknown') return 'unknown';
  return 'en-IN';
}

export function getVoiceCapabilities() {
  const sarvamConfigured = Boolean(env.SARVAM_API_KEY && env.SARVAM_API_KEY.trim());
  return {
    sttConfigured: sarvamConfigured,
    ttsConfigured: sarvamConfigured,
    supportedLanguages: SUPPORTED_VOICE_LANGUAGES,
  };
}

export async function transcribeSpeechWithSarvam(
  audioBuffer: Buffer,
  mimeType: string,
  filename: string,
  languageCodeInput?: string,
  attempt = 1
): Promise<{ transcript: string; languageCode: string; provider: string }> {
  if (!env.SARVAM_API_KEY || !env.SARVAM_API_KEY.trim()) {
    throw new AppError(
      'Sarvam speech-to-text is not configured on the backend.',
      503,
      'VOICE_STT_UNAVAILABLE'
    );
  }
  if (!audioBuffer || audioBuffer.length === 0) {
    throw new AppError('Audio recording was empty.', 400, 'EMPTY_AUDIO');
  }

  const languageCode = normalizeVoiceLanguage(languageCodeInput || 'unknown');
  const form = new FormData();
  const safeBlob = new Blob([new Uint8Array(audioBuffer)], {
    type: mimeType || 'audio/webm',
  });
  form.append('file', safeBlob, filename || 'voice-query.webm');
  form.append('model', 'saaras:v3');
  form.append('mode', 'transcribe');
  if (languageCode) {
    form.append('language-code', languageCode);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 14_000);

  try {
    const res = await fetch('https://api.sarvam.ai/speech-to-text', {
      method: 'POST',
      headers: {
        'api-subscription-key': env.SARVAM_API_KEY,
      },
      body: form,
      signal: controller.signal,
    });

    if ((res.status === 429 || res.status >= 500) && attempt < 2) {
      await new Promise((r) => setTimeout(r, 1200));
      return transcribeSpeechWithSarvam(audioBuffer, mimeType, filename, languageCodeInput, attempt + 1);
    }

    if (!res.ok) {
      throw new AppError(
        `Speech recognition provider returned HTTP ${res.status}.`,
        res.status === 429 ? 429 : 502,
        'VOICE_STT_FAILED'
      );
    }

    const body = (await res.json()) as {
      transcript?: string;
      language_code?: string;
    };
    const transcript = (body.transcript || '').trim();
    if (!transcript) {
      throw new AppError(
        'No clear speech was detected in the audio recording.',
        422,
        'EMPTY_TRANSCRIPT'
      );
    }

    return {
      transcript,
      languageCode: body.language_code || (languageCode === 'unknown' ? 'en-IN' : languageCode),
      provider: 'sarvam:saaras:v3',
    };
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(
      'Unable to reach speech recognition service. Try typing your question below.',
      503,
      'VOICE_STT_UNAVAILABLE'
    );
  } finally {
    clearTimeout(timeout);
  }
}

function sanitizeForSpeech(text: string): string {
  return text
    .replace(/[*_`#>]/g, '')
    .replace(/₹\s?/g, 'rupees ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1200);
}

export async function synthesizeSpeechWithSarvam(
  textInput: string,
  languageCodeInput?: string,
  attempt = 1
): Promise<{ audioBase64: string; mimeType: string; languageCode: string; provider: string }> {
  if (!env.SARVAM_API_KEY || !env.SARVAM_API_KEY.trim()) {
    throw new AppError(
      'Sarvam text-to-speech is not configured on the backend.',
      503,
      'VOICE_TTS_UNAVAILABLE'
    );
  }

  const languageCode = normalizeVoiceLanguage(languageCodeInput || 'en-IN');
  const targetLang = languageCode === 'unknown' ? 'en-IN' : languageCode;
  const cleanText = sanitizeForSpeech(textInput);
  if (!cleanText) {
    throw new AppError('Text is required for speech synthesis.', 400, 'EMPTY_TTS_TEXT');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 14_000);

  try {
    const res = await fetch('https://api.sarvam.ai/text-to-speech', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': env.SARVAM_API_KEY,
      },
      signal: controller.signal,
      body: JSON.stringify({
        text: cleanText,
        target_language_code: targetLang,
        language_code: targetLang,
        model: 'bulbul:v3',
        speaker: 'ritu',
        pace: 1.02,
        output_audio_codec: 'wav',
      }),
    });

    if ((res.status === 429 || res.status >= 500) && attempt < 2) {
      await new Promise((r) => setTimeout(r, 1200));
      return synthesizeSpeechWithSarvam(textInput, languageCodeInput, attempt + 1);
    }

    if (!res.ok) {
      throw new AppError(
        `Speech synthesis provider returned HTTP ${res.status}.`,
        res.status === 429 ? 429 : 502,
        'VOICE_TTS_FAILED'
      );
    }

    const body = (await res.json()) as { audios?: string[] };
    const audioBase64 = body.audios?.[0];
    if (!audioBase64) {
      throw new AppError('Empty audio payload from voice synthesizer.', 502, 'VOICE_TTS_FAILED');
    }

    return {
      audioBase64,
      mimeType: 'audio/wav',
      languageCode: targetLang,
      provider: 'sarvam:bulbul:v3',
    };
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(
      'Unable to reach text-to-speech service.',
      503,
      'VOICE_TTS_UNAVAILABLE'
    );
  } finally {
    clearTimeout(timeout);
  }
}

export async function runVoiceAssistantQuery(params: {
  merchantId: string;
  userId: string;
  question: string;
  conversationId?: string;
  preset?: string;
  startDate?: string;
  endDate?: string;
  languageCode?: string;
}) {
  const languageCode = normalizeVoiceLanguage(params.languageCode || 'en-IN');
  const result = await runGroundedAiAdvisor(
    params.merchantId,
    params.question,
    params.preset || '30d',
    params.startDate,
    params.endDate,
    languageCode
  );

  let conversation = params.conversationId
    ? await AIConversation.findOne({
        _id: params.conversationId,
        merchantId: new Types.ObjectId(params.merchantId),
      })
    : null;

  if (!conversation) {
    conversation = await AIConversation.create({
      merchantId: new Types.ObjectId(params.merchantId),
      userId: new Types.ObjectId(params.userId),
      title: `Voice: ${params.question.slice(0, 56)}`,
      messages: [],
    });
  }

  conversation.messages.push(
    {
      role: 'user',
      content: params.question,
      createdAt: new Date(),
    },
    {
      role: 'assistant',
      content: result.answerSummary,
      keyFindings: result.keyFindings,
      structuredRecommendations: result.recommendations,
      uncertaintyAndLimitations: result.uncertaintyAndLimitations,
      providerUsed: result.providerUsed,
      createdAt: new Date(),
    }
  );
  await conversation.save();

  const spokenText = sanitizeForSpeech(result.answerSummary);

  return {
    conversationId: conversation._id,
    reply: result.answerSummary,
    spokenText,
    keyFindings: result.keyFindings,
    recommendations: result.recommendations.slice(0, 2),
    uncertaintyAndLimitations: result.uncertaintyAndLimitations,
    providerUsed: result.providerUsed,
    languageCode,
    analyticsContext: {
      periodLabel: result.factPacket.periodLabel,
      overallSuccessRate: result.factPacket.overallSuccessRate,
      grossTransactionValueInr: result.factPacket.grossTransactionValueInr,
      netProceedsInr: result.factPacket.netProceedsInr,
      estimatedMdrCostInr: result.factPacket.estimatedMdrCostInr,
    },
  };
}
