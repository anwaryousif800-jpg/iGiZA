import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Mic,
  Square,
  Send,
  Volume2,
  VolumeX,
  CheckCircle2,
  Loader2,
  Clock,
  MessageSquareText,
  AudioLines,
} from 'lucide-react';
import {
  getCategoryLabel,
  getTodayIsoDate,
  type AssistantApiResponse,
  type EvaluationDraftInput,
  type PerformanceEvaluation,
  type VoiceInteractionLog,
} from '../types/quality';
import { GlassIcon } from './GlassIcon';
import { buildApiUrl, isNativeApiMissing } from '../lib/apiConfig';
import { auth } from '../lib/firebase';
import { parseArabicCommandLocally } from '../lib/onDeviceVoiceParser';

async function buildAuthJsonHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    const idToken = await auth.currentUser?.getIdToken();
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }
  } catch {
    // Fallback handled gracefully by server auth check / on-device parser
  }
  return headers;
}

interface BrowserSpeechRecognitionEvent {
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: { transcript: string };
    };
  };
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const VOICE_PRISM_SRC = '/src/assets/images/voice_ai_prism_1796323980633.jpg';

const SAMPLE_VOICE_PROMPTS = [
  'الدكتور طارق الشافعي النهارده أداؤه هايل وممتاز في محاضرة المحاسبة والطلاب مبسوطين منه جداً وكان ملتزم بالوقت',
  'الدكتور أحمد محمود كويس في الشغل لكن ليس كويس مع الطلاب في المحاضرات في قسم إدارة الأعمال',
  'المعيدة سارة إبراهيم اليوم أداؤها كويس جداً ورضا الطلاب عنها عالي في سكشن الاقتصاد بقسم الاقتصاد والعلوم السياسية',
];

interface VoiceAssistantStudioProps {
  evaluations: PerformanceEvaluation[];
  voiceLogs: VoiceInteractionLog[];
  onSaveExtractedEvaluations: (
    items: EvaluationDraftInput[],
    meta: { transcript: string; assistantReply: string; inputMode: 'voice' | 'text' }
  ) => Promise<void>;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('تعذر قراءة بيانات التسجيل الصوتي.'));
    reader.readAsDataURL(blob);
  });
}

export function VoiceAssistantStudio({
  evaluations,
  voiceLogs,
  onSaveExtractedEvaluations,
}: VoiceAssistantStudioProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [processing, setProcessing] = useState(false);
  const [statusLabel, setStatusLabel] = useState<string>('');
  const [textInput, setTextInput] = useState('');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedCommand, setLastFailedCommand] = useState<string | null>(null);
  const [prismImgFailed, setPrismImgFailed] = useState(false);
  const [lastResult, setLastResult] = useState<{
    transcript: string;
    assistantReply: string;
    savedCount: number;
    items: EvaluationDraftInput[];
    audioBase64: string | null;
  } | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const speechRecRef = useRef<BrowserSpeechRecognition | null>(null);
  const speechTranscriptRef = useRef<string>('');
  const visualizerBarRefs = useRef<Array<HTMLSpanElement | null>>([]);

  const applyVisualizerLevels = (levels: number[]) => {
    for (let i = 0; i < 16; i++) {
      const el = visualizerBarRefs.current[i];
      if (!el) continue;
      const pct = Math.max(0.18, Math.min(1, (levels[i] ?? 18) / 100));
      el.style.transform = `scaleY(${pct.toFixed(2)})`;
    }
  };

  useEffect(() => {
    return () => {
      cleanupAudioCapture();
      if (speechRecRef.current) {
        try {
          speechRecRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (activeAudioRef.current) {
        activeAudioRef.current.pause();
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const cleanupAudioCapture = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    applyVisualizerLevels(Array(16).fill(18));
  };

  const buildContextPayload = () => {
    const existingNames = Array.from(new Set(evaluations.map((e) => e.facultyName))).slice(0, 80);
    const summaryLines = evaluations
      .slice(0, 20)
      .map(
        (e) =>
          `${e.facultyName} (${getCategoryLabel(e.academicCategory)} - ${e.department}) بتاريخ ${e.evaluationDate}: أداء ${e.performanceScore}%، رضا طلاب ${e.studentSatisfaction}%، التقدير ${e.performanceGrade}`
      )
      .join('\n');

    return {
      todayDate: getTodayIsoDate(),
      existingNames,
      summaryContext: summaryLines,
    };
  };

  const playBase64Wav = (base64Audio: string) => {
    try {
      if (activeAudioRef.current) {
        activeAudioRef.current.pause();
      }
      const audio = new Audio(`data:audio/wav;base64,${base64Audio}`);
      activeAudioRef.current = audio;
      setIsPlayingAudio(true);
      audio.onended = () => setIsPlayingAudio(false);
      audio.onerror = () => setIsPlayingAudio(false);
      void audio.play().catch(() => setIsPlayingAudio(false));
    } catch {
      setIsPlayingAudio(false);
    }
  };

  const speakWithDeviceTts = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'ar-EG';
      utterance.rate = 1.0;
      utterance.onstart = () => setIsPlayingAudio(true);
      utterance.onend = () => setIsPlayingAudio(false);
      utterance.onerror = () => setIsPlayingAudio(false);
      window.speechSynthesis.speak(utterance);
    } catch {
      setIsPlayingAudio(false);
    }
  };

  const replayTextAloud = async (text: string, cachedBase64?: string | null) => {
    if (cachedBase64) {
      playBase64Wav(cachedBase64);
      return;
    }
    if (isNativeApiMissing()) {
      speakWithDeviceTts(text);
      return;
    }
    try {
      setIsPlayingAudio(true);
      const headers = await buildAuthJsonHeaders();
      const res = await fetch(buildApiUrl('/api/assistant/tts'), {
        method: 'POST',
        headers,
        body: JSON.stringify({ text }),
      });
      const data = await res.json();
      if (res.ok && data.audioBase64) {
        playBase64Wav(data.audioBase64);
      } else {
        speakWithDeviceTts(text);
      }
    } catch {
      speakWithDeviceTts(text);
    }
  };

  const handleAssistantPayload = async (
    data: AssistantApiResponse,
    inputMode: 'voice' | 'text'
  ) => {
    const draftItems: EvaluationDraftInput[] = (data.evaluations ?? []).map((item) => ({
      ...item,
      source: inputMode === 'voice' ? 'voice_ai' : 'text_ai',
      voiceTranscript: data.transcript,
    }));

    setStatusLabel(
      draftItems.length > 0 ? 'جارٍ اعتماد وحفظ التقييم في قاعدة بيانات وحدة الجودة...' : ''
    );

    await onSaveExtractedEvaluations(draftItems, {
      transcript: data.transcript,
      assistantReply: data.assistantReply,
      inputMode,
    });

    setLastResult({
      transcript: data.transcript,
      assistantReply: data.assistantReply,
      savedCount: draftItems.length,
      items: draftItems,
      audioBase64: data.audioReplyBase64,
    });

    if (autoSpeak) {
      if (data.audioReplyBase64) {
        playBase64Wav(data.audioReplyBase64);
      } else if (data.assistantReply) {
        speakWithDeviceTts(data.assistantReply);
      }
    }
  };

  const startOnDeviceArabicSpeech = () => {
    const SpeechRecCtor = (
      window as unknown as {
        SpeechRecognition?: new () => BrowserSpeechRecognition;
        webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
      }
    ).SpeechRecognition ||
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
        }
      ).webkitSpeechRecognition;

    if (!SpeechRecCtor) {
      setError(
        'ميكروفون المتصفح المدمج غير مفعّل على هذا الجهاز. يمكنك الضغط على أيقونة الميكروفون في لوحة مفاتيح هاتفك داخل خانة الكتابة أدناه وسيتعرف التطبيق على التقييم ويحفظه فوراً.'
      );
      return;
    }

    try {
      const rec = new SpeechRecCtor();
      rec.lang = 'ar-EG';
      rec.continuous = false;
      rec.interimResults = true;
      speechTranscriptRef.current = '';
      speechRecRef.current = rec;

      rec.onresult = (event) => {
        let finalPart = '';
        let interimPart = '';
        for (let i = 0; i < event.results.length; i++) {
          const piece = (event.results[i][0]?.transcript ?? '').trim();
          if (!piece) continue;
          if (event.results[i].isFinal) {
            finalPart += (finalPart ? ' ' : '') + piece;
          } else {
            interimPart += (interimPart ? ' ' : '') + piece;
          }
        }
        const cleaned = [finalPart, interimPart].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
        if (cleaned) {
          speechTranscriptRef.current = cleaned;
          setTextInput(cleaned);
        }
      };

      rec.onerror = (evt) => {
        setIsRecording(false);
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        if (evt.error === 'not-allowed') {
          setError('يرجى السماح بصلاحية الميكروفون للتطبيق من إعدادات الهاتف.');
        } else if (evt.error !== 'no-speech' && evt.error !== 'aborted') {
          setError(
            'تعذر التقاط الصوت مباشرةً. يمكنك الإملاء عبر ميكروفون لوحة مفاتيح الهاتف داخل خانة النص أدناه.'
          );
        }
      };

      rec.onend = async () => {
        setIsRecording(false);
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        const spoken = speechTranscriptRef.current.trim();
        speechTranscriptRef.current = '';
        if (!spoken) return;
        setProcessing(true);
        setStatusLabel('جارٍ تحليل التقييم الصوتي وحفظه تلقائياً...');
        try {
          const parsed = parseArabicCommandLocally(spoken, evaluations);
          await handleAssistantPayload(parsed, 'voice');
          setTextInput('');
        } catch (err) {
          setError(err instanceof Error ? err.message : 'حدث خطأ أثناء تحليل التقييم.');
        } finally {
          setProcessing(false);
          setStatusLabel('');
        }
      };

      rec.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      applyVisualizerLevels(Array.from({ length: 16 }, (_, idx) => 28 + ((idx * 17) % 58)));
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
        applyVisualizerLevels(Array.from({ length: 16 }, () => 22 + Math.floor(Math.random() * 68)));
      }, 650);
    } catch {
      setError('تعذر تشغيل الميكروفون المباشر. يمكنك الإملاء في خانة الكتابة أدناه.');
    }
  };

  const startVoiceRecording = async () => {
    setError(null);

    if (isNativeApiMissing()) {
      startOnDeviceArabicSpeech();
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      startOnDeviceArabicSpeech();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : 'audio/mp4';

      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (evt) => {
        if (evt.data && evt.data.size > 0) {
          audioChunksRef.current.push(evt.data);
        }
      };

      recorder.onstop = async () => {
        const cleanMime = mimeType.split(';')[0] || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: cleanMime });
        cleanupAudioCapture();

        if (blob.size < 800) {
          setError('التسجيل قصير جداً. اضغط على الميكروفون وتحدث بتقييم الدكتور ثم أوقف التسجيل.');
          return;
        }

        setProcessing(true);
        setStatusLabel('جارٍ تفريغ الصوت وتحليل درجات التقييم عبر الذكاء الاصطناعي...');
        try {
          const audioBase64 = await blobToBase64(blob);
          const ctx = buildContextPayload();
          const headers = await buildAuthJsonHeaders();
          const res = await fetch(buildApiUrl('/api/assistant/voice'), {
            method: 'POST',
            headers,
            body: JSON.stringify({
              audioBase64,
              mimeType: cleanMime,
              ...ctx,
              speakReply: autoSpeak,
            }),
          });
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || 'تعذر معالجة التسجيل الصوتي.');
          }
          await handleAssistantPayload(data as AssistantApiResponse, 'voice');
        } catch (err) {
          setError(err instanceof Error ? err.message : 'حدث خطأ أثناء تحليل الصوت.');
        } finally {
          setProcessing(false);
          setStatusLabel('');
        }
      };

      // Live real-time microphone audio levels via AudioContext AnalyserNode
      const AudioContextCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioContextCtor) {
        const ctx = new AudioContextCtor();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        const freqData = new Uint8Array(analyser.frequencyBinCount);
        let lastFrameTs = 0;

        const updateBars = (ts: number) => {
          if (ts - lastFrameTs >= 70) {
            lastFrameTs = ts;
            analyser.getByteFrequencyData(freqData);
            const levels = Array.from({ length: 16 }, (_, i) => {
              const raw = freqData[i + 1] ?? 0;
              return Math.max(18, Math.min(100, Math.round((raw / 255) * 100)));
            });
            applyVisualizerLevels(levels);
          }
          rafRef.current = window.requestAnimationFrame(updateBars);
        };
        rafRef.current = window.requestAnimationFrame(updateBars);
      }

      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      cleanupAudioCapture();
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('permission')) {
        setError('يرجى السماح بصلاحية الميكروفون من إعدادات المتصفح للتحدث مع المساعد الصوتي.');
      } else {
        setError('تعذر تشغيل الميكروفون حالياً. يمكنك استخدام خانة الأوامر النصية المباشرة أدناه.');
      }
    }
  };

  const stopVoiceRecording = () => {
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const submitTextCommand = async (commandText: string) => {
    const trimmed = commandText.trim();
    if (!trimmed || processing) return;

    setError(null);
    setLastFailedCommand(null);
    setProcessing(true);
    setStatusLabel('جارٍ تحليل التقييم واستخراج المؤشرات وحفظها تلقائياً...');
    try {
      if (isNativeApiMissing()) {
        const localResult = parseArabicCommandLocally(trimmed, evaluations);
        await handleAssistantPayload(localResult, 'text');
        setTextInput('');
        return;
      }
      const ctx = buildContextPayload();
      const headers = await buildAuthJsonHeaders();
      const res = await fetch(buildApiUrl('/api/assistant/text'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          text: trimmed,
          ...ctx,
          speakReply: autoSpeak,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'تعذر تحليل الأمر.');
      }
      await handleAssistantPayload(data as AssistantApiResponse, 'text');
      setTextInput('');
    } catch (err) {
      // Automatic fallback to on-device Arabic engine if remote server is unreachable
      try {
        const localFallback = parseArabicCommandLocally(trimmed, evaluations);
        await handleAssistantPayload(localFallback, 'text');
        setTextInput('');
        return;
      } catch {
        setLastFailedCommand(trimmed);
        setError(err instanceof Error ? err.message : 'حدث خطأ أثناء معالجة الطلب.');
      }
    } finally {
      setProcessing(false);
      setStatusLabel('');
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitTextCommand(textInput);
  };

  const formatTimer = (sec: number) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Main Frosted Glass Voice AI Command Studio */}
      <div className="xl:col-span-8 glass-panel rounded-[26px] overflow-hidden">
        {/* Studio Header */}
        <div className="px-6 py-5 border-b border-[#065F46]/10 flex flex-wrap items-center justify-between gap-4 bg-gradient-to-l from-[#ECFDF5]/60 via-white/35 to-[#FCF8EC]/65">
          <div className="flex items-center gap-3.5">
            <GlassIcon variant="emerald-mist" size="md">
              <AudioLines className="w-5 h-5" />
            </GlassIcon>
            <div>
              <h2 className="text-lg font-extrabold text-[#064E3B]">
                المساعد الصوتي الشخصي لوحدة الجودة
              </h2>
              <p className="text-xs text-[#4C6A5F] mt-0.5">
                تحدث بشكل طبيعي عن أداء الدكتور أو المعيد ورضا الطلاب، وسيتولى المساعد التفريغ
                والتقييم والحفظ الفوري
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setAutoSpeak((v) => !v)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              autoSpeak
                ? 'bg-[#ECFDF5]/85 border border-[#047857]/25 text-[#065F46] shadow-xs'
                : 'btn-frost-glass text-[#4C6A5F]'
            }`}
          >
            {autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span>{autoSpeak ? 'الرد الصوتي مفعّل' : 'الرد الصوتي صامت'}</span>
          </button>
        </div>

        {/* Central Interactive Voice Orb Area */}
        <div className="p-6 sm:p-8">
          <div className="flex flex-col md:flex-row items-center gap-8 pb-7 border-b border-[#065F46]/10">
            {/* Optical Emerald-Gold Voice Orb (GPU-fast, zero backdrop-blur jank) */}
            <div className="relative flex flex-col items-center shrink-0">
              <div className="p-2.5 rounded-full bg-white border border-[#065F46]/12 shadow-[0_14px_30px_-12px_rgba(6,78,59,0.20)]">
                <button
                  type="button"
                  disabled={processing}
                  onClick={isRecording ? stopVoiceRecording : startVoiceRecording}
                  aria-label={
                    isRecording ? 'إيقاف التسجيل وإرسال التقييم' : 'بدء التحدث مع المساعد الصوتي'
                  }
                  className={`group relative w-36 h-36 rounded-full p-1.5 transition-transform duration-150 ease-out cursor-pointer disabled:opacity-60 ${
                    isRecording
                      ? 'scale-105 ring-4 ring-[#D4AF4A]/70 shadow-[0_12px_28px_-8px_rgba(168,127,36,0.48)]'
                      : 'hover:scale-[1.03] ring-2 ring-[#D4AF4A]/55 shadow-[0_10px_24px_-10px_rgba(6,78,59,0.28)]'
                  }`}
                >
                  <div className="relative w-full h-full rounded-full overflow-hidden bg-[#064E3B]">
                    {!prismImgFailed ? (
                      <img
                        src={VOICE_PRISM_SRC}
                        alt="بلورة المساعد الصوتي الذكي"
                        referrerPolicy="no-referrer"
                        onError={() => setPrismImgFailed(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#064E3B] via-[#047857] to-[#D4AF4A]" />
                    )}

                    {/* Measured overlay for crisp icon legibility */}
                    <div
                      className={`absolute inset-0 flex flex-col items-center justify-center transition-colors duration-150 ${
                        isRecording
                          ? 'bg-[#042F24]/65'
                          : 'bg-[#042F24]/45 group-hover:bg-[#042F24]/56'
                      }`}
                    >
                      {processing ? (
                        <Loader2 className="w-9 h-9 text-white animate-spin" />
                      ) : isRecording ? (
                        <Square className="w-8 h-8 text-[#F3DC9B] fill-[#F3DC9B]" />
                      ) : (
                        <Mic className="w-9 h-9 text-[#F5E1A4] drop-shadow" />
                      )}
                      <span className="mt-1.5 text-[11px] font-extrabold text-white tracking-tight">
                        {processing
                          ? 'جارٍ التحليل...'
                          : isRecording
                            ? 'إيقاف وإرسال'
                            : 'اضغط وتحدث'}
                      </span>
                    </div>
                  </div>
                </button>
              </div>

              {/* GPU-Composited Mic Level Visualizer (Zero React re-renders) */}
              <div className="mt-4 h-7 flex items-end justify-center gap-1" aria-hidden="true">
                {Array.from({ length: 16 }).map((_, idx) => (
                  <span
                    key={idx}
                    ref={(el) => {
                      visualizerBarRefs.current[idx] = el;
                    }}
                    style={{ transform: 'scaleY(0.18)', transformOrigin: 'bottom' }}
                    className={`w-1 h-full rounded-full transition-transform duration-100 will-change-transform ${
                      isRecording
                        ? idx % 3 === 0
                          ? 'bg-[#D4AF4A]'
                          : 'bg-[#047857]'
                        : 'bg-[#065F46]/18'
                    }`}
                  />
                ))}
              </div>
              {isRecording && (
                <p className="mt-1.5 text-xs font-extrabold font-tabular text-[#065F46]">
                  جارٍ التسجيل · {formatTimer(recordingSeconds)}
                </p>
              )}
            </div>

            {/* Dictation Guidance & Sample One-Click Commands */}
            <div className="flex-1 w-full">
              <h3 className="text-base font-extrabold text-[#064E3B] mb-2">
                تحدث بكلماتك الطبيعية — دون الحاجة لأرقام
              </h3>
              <p className="text-sm text-[#3E5C51] leading-relaxed mb-4">
                لا داعي لتخمين نسب مئوية دقيقة؛ فقط قُل إن الأداء «ممتاز» أو «كويس» أو «متوسط» أو
                «وحش»، وصِف رأي الطلاب والتزام الدكتور — وسيتولى المساعد الذكي تحويل وصفك تلقائياً
                إلى مؤشرات دقيقة وتحديث الجداول والرسوم البيانية فوراً.
              </p>

              <p className="text-xs font-bold text-[#9A7520] mb-2.5">
                أمثلة سريعة للتجربة الفورية (اضغط للإرسال):
              </p>
              <div className="space-y-2">
                {SAMPLE_VOICE_PROMPTS.map((sample, i) => (
                  <button
                    key={i}
                    type="button"
                    disabled={processing || isRecording}
                    onClick={() => void submitTextCommand(sample)}
                    className="w-full text-right px-4 py-2.5 rounded-2xl border border-[#065F46]/10 bg-white/62 hover:bg-[#ECFDF5]/75 hover:border-[#D4AF4A]/60 text-xs text-[#183A2F] leading-relaxed transition-all duration-180 disabled:opacity-50 cursor-pointer"
                  >
                    «{sample}»
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Direct Natural-Language Text Dictation Input */}
          <form onSubmit={handleFormSubmit} className="mt-6">
            <label
              htmlFor="assistant-command-input"
              className="block text-xs font-bold text-[#064E3B] mb-2"
            >
              أو اكتب تقييمك أو استفسارك مباشرةً للمساعد الذكي
            </label>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                id="assistant-command-input"
                type="text"
                value={textInput}
                disabled={processing || isRecording}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="مثال: الدكتور محمد كمال النهارده أداؤه كويس جداً والطلاب مبسوطين من شرحه في مقرر التسويق..."
                className="glass-input flex-1 px-4 py-3 rounded-2xl text-sm text-[#06281F]"
              />
              <button
                type="submit"
                disabled={processing || isRecording || !textInput.trim()}
                className="btn-gold-glass inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl text-xs font-extrabold disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {processing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>تنفيذ وحفظ تلقائي</span>
              </button>
            </div>
          </form>

          {/* Processing Feedback */}
          {processing && statusLabel && (
            <div className="mt-4 flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-[#ECFDF5]/85 border border-[#047857]/20 text-xs font-semibold text-[#065F46]">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>{statusLabel}</span>
            </div>
          )}

          {/* Error Feedback with One-Tap Retry */}
          {error && (
            <div
              role="alert"
              className="mt-4 px-4 py-3 rounded-2xl bg-[#FEF2F2]/90 border border-[#DC2626]/20 flex flex-wrap items-center justify-between gap-3 text-xs font-semibold text-[#991B1B]"
            >
              <span>{error}</span>
              {lastFailedCommand && !processing && (
                <button
                  type="button"
                  onClick={() => void submitTextCommand(lastFailedCommand)}
                  className="px-3 py-1.5 rounded-xl bg-white border border-[#DC2626]/25 text-[#991B1B] hover:bg-[#FEE2E2] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  إعادة المحاولة
                </button>
              )}
            </div>
          )}

          {/* Last Processed Result Confirmation */}
          {lastResult && !processing && (
            <div className="mt-6 pt-6 border-t border-[#065F46]/10 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <GlassIcon variant="gold-mist" size="sm">
                    <CheckCircle2 className="w-4 h-4" />
                  </GlassIcon>
                  <div>
                    <p className="text-xs text-[#547166]">ما تم التقاطه من حديثك</p>
                    <p className="text-sm font-semibold text-[#06281F] mt-0.5">
                      «{lastResult.transcript}»
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isPlayingAudio}
                  onClick={() =>
                    void replayTextAloud(lastResult.assistantReply, lastResult.audioBase64)
                  }
                  className="btn-gold-glass inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{isPlayingAudio ? 'جارٍ التشغيل...' : 'استماع للرد'}</span>
                </button>
              </div>

              <div className="p-4 rounded-2xl bg-[#ECFDF5]/55 border border-[#047857]/15">
                <p className="text-xs font-extrabold text-[#065F46] mb-1">رد المساعد الشخصي:</p>
                <p className="text-sm text-[#06281F] leading-relaxed">
                  {lastResult.assistantReply}
                </p>
              </div>

              {lastResult.items.length > 0 && (
                <div className="overflow-x-auto border border-[#065F46]/12 rounded-2xl bg-white">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-[#064E3B] text-white">
                        <th className="px-3 py-2.5 text-right font-semibold">الاسم المسجل</th>
                        <th className="px-3 py-2.5 text-right font-semibold">الفئة · القسم</th>
                        <th className="px-3 py-2.5 text-center font-semibold">التاريخ</th>
                        <th className="px-3 py-2.5 text-center font-semibold">الأداء في العمل</th>
                        <th className="px-3 py-2.5 text-center font-semibold">رضا الطلاب</th>
                        <th className="px-3 py-2.5 text-center font-semibold">جودة المحاضرات</th>
                        <th className="px-3 py-2.5 text-center font-semibold">التقدير</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#065F46]/10">
                      {lastResult.items.map((item, idx) => (
                        <tr key={idx} className="hover:bg-[#ECFDF5]/45 transition-colors">
                          <td className="px-3 py-2.5 font-bold text-[#064E3B]">
                            {item.facultyName}
                          </td>
                          <td className="px-3 py-2.5 text-[#3E5C51]">
                            {getCategoryLabel(item.academicCategory)} · {item.department}
                          </td>
                          <td className="px-3 py-2.5 text-center font-tabular text-[#3E5C51]">
                            {item.evaluationDate}
                          </td>
                          <td
                            className={`px-3 py-2.5 text-center font-extrabold font-tabular ${
                              item.performanceScore < 60 ? 'text-[#B91C1C]' : 'text-[#065F46]'
                            }`}
                          >
                            {item.performanceScore}%
                          </td>
                          <td
                            className={`px-3 py-2.5 text-center font-extrabold font-tabular ${
                              item.studentSatisfaction < 60 ? 'text-[#B91C1C]' : 'text-[#9A7520]'
                            }`}
                          >
                            {item.studentSatisfaction}%
                          </td>
                          <td
                            className={`px-3 py-2.5 text-center font-extrabold font-tabular ${
                              item.academicQuality < 60 ? 'text-[#B91C1C]' : 'text-[#047857]'
                            }`}
                          >
                            {item.academicQuality}%
                          </td>
                          <td className="px-3 py-2.5 text-center font-bold text-[#06281F]">
                            {item.performanceGrade}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Recent Voice Sessions Frosted Glass Audit Sidebar */}
      <aside className="xl:col-span-4 glass-panel rounded-[26px] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#065F46]/10 flex items-center gap-3 bg-gradient-to-l from-[#FCF8EC]/55 to-white/40">
          <GlassIcon variant="crystal" size="sm">
            <MessageSquareText className="w-4 h-4" />
          </GlassIcon>
          <div>
            <h3 className="text-sm font-extrabold text-[#064E3B]">سجل جلسات المساعد الصوتي</h3>
            <p className="text-xs text-[#547166]">
              آخر الأوامر الصوتية والنصية المحفوظة سحابياً
            </p>
          </div>
        </div>

        <div className="divide-y divide-[#065F46]/10 max-h-[540px] overflow-y-auto">
          {voiceLogs.length === 0 ? (
            <div className="p-8 text-center">
              <div className="flex justify-center mb-3.5">
                <GlassIcon variant="gold-mist" size="md">
                  <Clock className="w-5 h-5" />
                </GlassIcon>
              </div>
              <p className="text-sm font-extrabold text-[#064E3B] mb-1">لا توجد جلسات مسجلة بعد</p>
              <p className="text-xs text-[#547166] leading-relaxed">
                ابدأ بالتحدث عبر الميكروفون أو جرّب أحد الأمثلة السريعة ليظهر سجل الأوامر هنا
                فوراً.
              </p>
            </div>
          ) : (
            voiceLogs.map((log) => (
              <div key={log.id} className="p-4 hover:bg-white/60 transition-colors">
                <div className="flex items-center justify-between text-[11px] text-[#547166] mb-1.5">
                  <span>
                    {log.inputMode === 'voice' ? 'إملاء صوتي' : 'أمر نصي'} ·{' '}
                    {log.extractedCount > 0
                      ? `تم تسجيل ${log.extractedCount} تقييم`
                      : 'استفسار فوري'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void replayTextAloud(log.assistantReply)}
                    className="text-[#9A7520] hover:text-[#064E3B] font-bold cursor-pointer"
                    title="تشغيل الرد صوتياً"
                  >
                    استماع
                  </button>
                </div>
                <p className="text-xs font-bold text-[#06281F] leading-relaxed mb-1.5 line-clamp-2">
                  «{log.transcript}»
                </p>
                <p className="text-xs text-[#4C6A5F] leading-relaxed line-clamp-2">
                  {log.assistantReply}
                </p>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
