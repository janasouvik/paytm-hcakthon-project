import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Bot,
  Mic,
  MicOff,
  Minus,
  Send,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { aiApi } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import { cn } from '../../utils/format';

type VoicePhase = 'idle' | 'listening' | 'processing' | 'speaking';

interface AssistantTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  findings?: string[];
  providerUsed?: string;
  languageCode?: string;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

const QUICK_VOICE_PROMPTS = [
  'What are my net proceeds & MDR costs?',
  'Which channel has the best acceptance rate?',
  'Best Smart Checkout rail for margins?',
];

const GREETING_MESSAGE = 'Hello! How can I help grow your business today?';

export const VyaparIQAssistant: React.FC = () => {
  const { dateFilter, merchant } = useAppStore();

  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [phase, setPhase] = useState<VoicePhase>('idle');
  const [languageCode, setLanguageCode] = useState('en-IN');
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [textInput, setTextInput] = useState('');
  const [liveTranscript, setLiveTranscript] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [turns, setTurns] = useState<AssistantTurn[]>([
    {
      id: 'greeting',
      role: 'assistant',
      text: GREETING_MESSAGE,
    },
  ]);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const busyLockRef = useRef(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const speechRecRef = useRef<BrowserSpeechRecognition | null>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const listenTimeoutRef = useRef<number | null>(null);

  const capabilitiesQuery = useQuery({
    queryKey: ['voice-capabilities'],
    queryFn: () => aiApi.voiceCapabilities(),
    staleTime: 5 * 60_000,
    retry: false,
  });

  const stopAudioPlayback = useCallback(() => {
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current.currentTime = 0;
      activeAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const cleanupRecording = useCallback(() => {
    if (listenTimeoutRef.current !== null) {
      window.clearTimeout(listenTimeoutRef.current);
      listenTimeoutRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore already stopped recorder
      }
    }
    mediaRecorderRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.abort();
      } catch {
        // Ignore
      }
      speechRecRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cleanupRecording();
      stopAudioPlayback();
    };
  }, [cleanupRecording, stopAudioPlayback]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [turns, liveTranscript, phase, errorMsg]);

  const speakResponse = useCallback(
    async (text: string, lang: string) => {
      if (voiceMuted || !text.trim()) {
        setPhase('idle');
        busyLockRef.current = false;
        return;
      }

      stopAudioPlayback();
      setPhase('speaking');

      // Try Sarvam TTS cleanly through backend when configured
      const ttsConfigured = capabilitiesQuery.data?.ttsConfigured ?? false;
      if (ttsConfigured) {
        try {
          const ttsRes = await aiApi.voiceTts({ text, languageCode: lang });
          const audio = new Audio(`data:${ttsRes.mimeType};base64,${ttsRes.audioBase64}`);
          activeAudioRef.current = audio;

          await new Promise<void>((resolve) => {
            audio.onended = () => resolve();
            audio.onerror = () => resolve();
            void audio.play().catch(() => resolve());
          });

          if (activeAudioRef.current === audio) {
            activeAudioRef.current = null;
          }
          setPhase('idle');
          busyLockRef.current = false;
          return;
        } catch {
          // Graceful fallback to browser speech synthesis if Sarvam TTS fails
        }
      }

      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          await new Promise<void>((resolve) => {
            const utter = new SpeechSynthesisUtterance(text);
            utter.lang = lang || 'en-IN';
            utter.rate = 1.02;
            utter.onend = () => resolve();
            utter.onerror = () => resolve();
            window.speechSynthesis.speak(utter);
          });
        } catch {
          // Text reply stays visible even if speech playback fails
        }
      }

      setPhase('idle');
      busyLockRef.current = false;
    },
    [capabilitiesQuery.data?.ttsConfigured, stopAudioPlayback, voiceMuted]
  );

  const submitQuestion = useCallback(
    async (rawQuestion: string, langOverride?: string) => {
      const cleaned = rawQuestion.trim();
      if (!cleaned) {
        setPhase('idle');
        busyLockRef.current = false;
        return;
      }

      busyLockRef.current = true;
      setErrorMsg('');
      setLiveTranscript('');
      setPhase('processing');

      const lang = langOverride || languageCode;
      setTurns((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, role: 'user', text: cleaned, languageCode: lang },
      ]);

      try {
        const res = await aiApi.voiceQuery({
          question: cleaned,
          conversationId,
          preset: dateFilter.preset,
          startDate: dateFilter.startDate,
          endDate: dateFilter.endDate,
          languageCode: lang,
        });

        setConversationId(res.conversationId);
        setTurns((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: res.reply,
            findings: res.keyFindings.slice(0, 2),
            providerUsed: res.providerUsed,
            languageCode: res.languageCode,
          },
        ]);

        await speakResponse(res.spokenText || res.reply, res.languageCode || lang);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Unable to reach VyaparIQ assistant. Please try again.'
        );
        setPhase('idle');
        busyLockRef.current = false;
      }
    },
    [conversationId, dateFilter.endDate, dateFilter.preset, dateFilter.startDate, languageCode, speakResponse]
  );

  const handleStopListening = useCallback(() => {
    if (listenTimeoutRef.current !== null) {
      window.clearTimeout(listenTimeoutRef.current);
      listenTimeoutRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    } else if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        setPhase('idle');
        busyLockRef.current = false;
      }
    }
  }, []);

  const handleMicToggle = async () => {
    if (phase === 'speaking') {
      stopAudioPlayback();
      setPhase('idle');
      busyLockRef.current = false;
      return;
    }

    if (phase === 'listening') {
      handleStopListening();
      return;
    }

    if (busyLockRef.current || phase === 'processing') return;

    setErrorMsg('');
    setLiveTranscript('');

    const sttConfigured = capabilitiesQuery.data?.sttConfigured ?? false;
    const SpeechRec = getSpeechRecognitionCtor();

    // Prefer Sarvam backend STT via MediaRecorder when SARVAM_API_KEY is active
    if (sttConfigured && typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        busyLockRef.current = true;
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        audioChunksRef.current = [];

        const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : MediaRecorder.isTypeSupported('audio/webm')
            ? 'audio/webm'
            : '';

        const recorder = preferredMime
          ? new MediaRecorder(stream, { mimeType: preferredMime })
          : new MediaRecorder(stream);

        mediaRecorderRef.current = recorder;
        setPhase('listening');

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            audioChunksRef.current.push(ev.data);
          }
        };

        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          mediaStreamRef.current = null;
          mediaRecorderRef.current = null;

          const audioBlob = new Blob(audioChunksRef.current, {
            type: recorder.mimeType || 'audio/webm',
          });
          audioChunksRef.current = [];

          if (audioBlob.size < 400) {
            setErrorMsg('No voice audio captured. Please speak clearly or type your question.');
            setPhase('idle');
            busyLockRef.current = false;
            return;
          }

          setPhase('processing');
          try {
            const stt = await aiApi.voiceStt(audioBlob, languageCode);
            setLiveTranscript(stt.transcript);
            await submitQuestion(stt.transcript, stt.languageCode || languageCode);
          } catch (err) {
            setErrorMsg(
              err instanceof Error
                ? `${err.message} You can still type your question below.`
                : 'Speech recognition unavailable. Please type your question below.'
            );
            setPhase('idle');
            busyLockRef.current = false;
          }
        };

        recorder.start(250);
        listenTimeoutRef.current = window.setTimeout(() => {
          if (recorder.state === 'recording') {
            recorder.stop();
          }
        }, 12_000);
        return;
      } catch (err) {
        cleanupRecording();
        busyLockRef.current = false;
        setPhase('idle');
        const msg = err instanceof Error ? err.name : '';
        if (msg === 'NotAllowedError' || msg === 'PermissionDeniedError') {
          setErrorMsg('Microphone permission denied. Allow mic access or type your question below.');
          return;
        }
        if (!SpeechRec) {
          setErrorMsg('Microphone unavailable. Please type your question below.');
          return;
        }
      }
    }

    // Fallback to browser Web Speech Recognition if available
    if (SpeechRec) {
      try {
        busyLockRef.current = true;
        const recognition = new SpeechRec();
        recognition.lang = languageCode;
        recognition.continuous = false;
        recognition.interimResults = true;
        speechRecRef.current = recognition;
        setPhase('listening');

        let finalTranscript = '';

        recognition.onresult = (event) => {
          let combined = '';
          for (let i = 0; i < event.results.length; i++) {
            combined += event.results[i][0].transcript;
          }
          finalTranscript = combined.trim();
          setLiveTranscript(finalTranscript);
        };

        recognition.onerror = (ev) => {
          speechRecRef.current = null;
          setPhase('idle');
          busyLockRef.current = false;
          if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
            setErrorMsg('Microphone permission was denied. You can still type below.');
          } else if (ev.error !== 'aborted') {
            setErrorMsg('Voice capture failed. Please retry or type your question.');
          }
        };

        recognition.onend = () => {
          speechRecRef.current = null;
          if (finalTranscript) {
            void submitQuestion(finalTranscript, languageCode);
          } else {
            setPhase('idle');
            busyLockRef.current = false;
          }
        };

        recognition.start();
        return;
      } catch {
        speechRecRef.current = null;
        setPhase('idle');
        busyLockRef.current = false;
      }
    }

    setErrorMsg(
      'Voice capture is not supported in this browser or backend voice key is unset. Type your question below.'
    );
  };

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim() || phase === 'processing' || phase === 'listening') return;
    const q = textInput;
    setTextInput('');
    void submitQuestion(q, languageCode);
  };

  const languages = capabilitiesQuery.data?.supportedLanguages || [
    { code: 'en-IN', label: 'English (India)' },
    { code: 'hi-IN', label: 'Hindi' },
    { code: 'kn-IN', label: 'Kannada' },
  ];

  return (
    <>
      {/* Compact Floating Voice Assistant Panel */}
      {isOpen && !isMinimized && (
        <section
          aria-label="VyaparIQ Voice Assistant"
          className="fixed bottom-[96px] right-[28px] z-40 flex w-[min(390px,calc(100vw-40px))] flex-col overflow-hidden rounded-[22px] border border-[#E5EDF3] bg-white text-[#172B4D] shadow-elevated transition-all"
        >
          {/* Panel Header */}
          <div className="flex items-center justify-between gap-2 border-b border-[#E5EDF3] bg-[#F2FAFD] px-4 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#002970] text-[#00BAF2]">
                <Bot className="h-4 w-4" aria-hidden="true" />
                <span
                  className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#16845B]"
                  aria-hidden="true"
                />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-xs font-semibold text-[#002970]">
                  VyaparIQ Assistant
                </h2>
                <p className="truncate text-[10px] text-[#718096]">
                  {merchant?.businessName || 'Merchant'} · Voice &amp; BI Insights
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <select
                aria-label="Voice language"
                value={languageCode}
                onChange={(e) => setLanguageCode(e.target.value)}
                disabled={phase === 'listening' || phase === 'processing'}
                className="h-7 rounded-full border border-[#E5EDF3] bg-white px-2 text-[11px] font-medium text-[#002970] focus:border-[#00BAF2] focus:outline-none"
              >
                {languages.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label.split(' ')[0]}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  if (!voiceMuted) stopAudioPlayback();
                  setVoiceMuted((v) => !v);
                }}
                aria-label={voiceMuted ? 'Unmute assistant voice' : 'Mute assistant voice'}
                title={voiceMuted ? 'Unmute voice replies' : 'Mute voice replies'}
                className="flex h-7 w-7 items-center justify-center rounded-full text-[#718096] hover:bg-white hover:text-[#002970]"
              >
                {voiceMuted ? (
                  <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setIsMinimized(true)}
                aria-label="Minimize assistant"
                title="Minimize"
                className="flex h-7 w-7 items-center justify-center rounded-full text-[#718096] hover:bg-white hover:text-[#002970]"
              >
                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => {
                  cleanupRecording();
                  stopAudioPlayback();
                  setPhase('idle');
                  busyLockRef.current = false;
                  setIsOpen(false);
                }}
                aria-label="Close assistant"
                title="Close"
                className="flex h-7 w-7 items-center justify-center rounded-full text-[#718096] hover:bg-white hover:text-[#DC4545]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Conversation Stream */}
          <div ref={scrollRef} className="max-h-72 space-y-3 overflow-y-auto px-4 py-3.5 text-xs">
            {turns.map((turn) => (
              <div
                key={turn.id}
                className={cn(
                  'rounded-[16px] px-3.5 py-2.5 leading-relaxed',
                  turn.role === 'user'
                    ? 'ml-6 border border-[#B8E6FA] bg-[#E6F8FE] text-[#002970]'
                    : 'mr-4 border border-[#E5EDF3] bg-[#F2FAFD] text-[#172B4D]'
                )}
              >
                <div className="mb-1 flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider text-[#718096]">
                  <span>{turn.role === 'user' ? 'You' : 'VyaparIQ Assistant'}</span>
                  {turn.role === 'assistant' && turn.id !== 'greeting' && (
                    <button
                      type="button"
                      onClick={() => void speakResponse(turn.text, turn.languageCode || languageCode)}
                      aria-label="Listen to response"
                      className="inline-flex items-center gap-1 text-[#007FC4] hover:text-[#002970]"
                    >
                      <Volume2 className="h-3 w-3" aria-hidden="true" />
                      Play
                    </button>
                  )}
                </div>
                <p>{turn.text}</p>
                {turn.findings && turn.findings.length > 0 && (
                  <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[11px] text-[#718096]">
                    {turn.findings.map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}

            {turns.length === 1 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {QUICK_VOICE_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    disabled={phase === 'processing' || phase === 'listening'}
                    onClick={() => void submitQuestion(p)}
                    className="rounded-full border border-[#E5EDF3] bg-white px-2.5 py-1 text-[11px] font-medium text-[#002970] transition-colors hover:border-[#00BAF2] hover:bg-[#E6F8FE] disabled:opacity-50"
                  >
                    {p}
                  </button>
                ))}
              </div>
            )}

            {liveTranscript && (
              <div className="rounded-[12px] border border-dashed border-[#00BAF2] bg-[#E6F8FE]/70 px-3 py-2 text-[11px] text-[#002970]">
                <span className="font-semibold">Transcript:</span> {liveTranscript}
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="rounded-[12px] border border-[#F5C4C4] bg-[#FDECEC] px-3 py-2 text-[11px] text-[#DC4545]"
              >
                {errorMsg}
              </div>
            )}
          </div>

          {/* Voice Status & Controls */}
          <div className="border-t border-[#E5EDF3] bg-[#F2FAFD] px-4 py-3">
            <div className="mb-2 flex items-center justify-between text-[11px]">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    'inline-block h-2 w-2 rounded-full',
                    phase === 'listening'
                      ? 'animate-ping bg-[#DC4545]'
                      : phase === 'processing'
                        ? 'animate-pulse bg-[#00BAF2]'
                        : phase === 'speaking'
                          ? 'animate-pulse bg-[#16845B]'
                          : 'bg-[#718096]'
                  )}
                />
                <span className="font-medium text-[#002970]">
                  {phase === 'listening'
                    ? 'Listening… click mic to send'
                    : phase === 'processing'
                      ? 'Analyzing merchant data…'
                      : phase === 'speaking'
                        ? 'Speaking response…'
                        : 'Ready · Click mic or type'}
                </span>
              </div>
              {phase === 'speaking' && (
                <button
                  type="button"
                  onClick={() => {
                    stopAudioPlayback();
                    setPhase('idle');
                    busyLockRef.current = false;
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-[#DC4545] hover:underline"
                >
                  <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                  Stop
                </button>
              )}
            </div>

            <form onSubmit={handleTextSubmit} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleMicToggle()}
                disabled={phase === 'processing'}
                aria-label={
                  phase === 'listening'
                    ? 'Stop listening and send voice question'
                    : phase === 'speaking'
                      ? 'Stop speaking'
                      : 'Start voice question'
                }
                className={cn(
                  'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00BAF2] focus-visible:ring-offset-1 disabled:opacity-50',
                  phase === 'listening'
                    ? 'bg-[#DC4545] ring-4 ring-[#DC4545]/20'
                    : phase === 'speaking'
                      ? 'bg-[#002970]'
                      : 'bg-[#00BAF2] text-[#002970] hover:bg-[#19C4F7]'
                )}
              >
                {phase === 'listening' ? (
                  <MicOff className="h-4 w-4 text-white" aria-hidden="true" />
                ) : phase === 'speaking' ? (
                  <Square className="h-3.5 w-3.5 fill-current text-white" aria-hidden="true" />
                ) : (
                  <Mic className="h-4 w-4 text-[#002970]" aria-hidden="true" />
                )}
              </button>

              <input
                type="text"
                aria-label="Ask VyaparIQ Assistant"
                placeholder="Ask volume, MDR, Smart Checkout..."
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                disabled={phase === 'processing' || phase === 'listening'}
                className="h-9 min-w-0 flex-1 rounded-full border border-[#E5EDF3] bg-white px-3.5 text-xs text-[#172B4D] placeholder:text-[#718096] focus:border-[#00BAF2] focus:outline-none focus:ring-2 focus:ring-[#00BAF2]/20 disabled:bg-[#F2FAFD]"
              />

              <button
                type="submit"
                disabled={!textInput.trim() || phase === 'processing' || phase === 'listening'}
                aria-label="Send message"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#002970] text-white transition-colors hover:bg-[#172B75] disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </form>
          </div>
        </section>
      )}

      {/* Minimized Pill */}
      {isOpen && isMinimized && (
        <button
          type="button"
          onClick={() => setIsMinimized(false)}
          className="fixed bottom-[96px] right-[28px] z-40 inline-flex items-center gap-2 rounded-full border border-[#E5EDF3] bg-white px-3.5 py-2 text-xs font-semibold text-[#002970] shadow-elevated transition-transform hover:scale-[1.02]"
        >
          <span className="h-2 w-2 rounded-full bg-[#16845B]" aria-hidden="true" />
          VyaparIQ Assistant
        </button>
      )}

      {/* Floating Circular Paytm-Blue/Cyan Voice Button at Bottom-Right (28px, 28px) */}
      <button
        type="button"
        onClick={() => {
          if (!isOpen) {
            setIsOpen(true);
            setIsMinimized(false);
          } else if (isMinimized) {
            setIsMinimized(false);
          } else {
            setIsOpen(false);
          }
        }}
        aria-label={isOpen ? 'Toggle VyaparIQ Voice Assistant' : 'Open VyaparIQ Voice Assistant'}
        aria-expanded={isOpen && !isMinimized}
        style={{
          background: 'linear-gradient(135deg, #002970 0%, #007FC4 55%, #00BAF2 100%)',
        }}
        className="fixed bottom-[28px] right-[28px] z-40 flex h-14 w-14 items-center justify-center rounded-full text-white shadow-elevated ring-2 ring-white/80 transition-transform duration-200 hover:scale-105 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#00BAF2]/40"
      >
        {phase === 'speaking' ? (
          <Volume2 className="h-6 w-6 animate-pulse text-white" aria-hidden="true" />
        ) : (
          <Mic className="h-6 w-6 text-white" aria-hidden="true" />
        )}
        <span
          title="Assistant Online"
          className={cn(
            'absolute right-0.5 top-0.5 h-3 w-3 rounded-full border-2 border-white',
            phase === 'listening' ? 'animate-ping bg-[#DC4545]' : 'bg-[#16845B]'
          )}
          aria-hidden="true"
        />
      </button>
    </>
  );
};
