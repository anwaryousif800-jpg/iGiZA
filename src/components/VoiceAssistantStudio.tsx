import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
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
  FileUp,
  FileText,
  Search,
  Trash2,
  X,
  UserRound,
  Play,
} from 'lucide-react';
import {
  getCategoryLabel,
  getTodayIsoDate,
  sanitizeEvaluationInput,
  type AssistantApiResponse,
  type EvaluationCategoryItem,
  type EvaluationDraftInput,
  type GeneralSurveyTopicDraftInput,
  type GeneralSurveyTopicItem,
  type PerformanceEvaluation,
  type SurveyCriterionDraftInput,
  type SurveyCriterionItem,
  type SurveyQuestionDraftInput,
  type SurveyQuestionItem,
  type SurveyRosterDraftInput,
  type SurveyRosterMember,
  type VoiceInteractionLog,
} from '../types/quality';
import { GlassIcon } from './GlassIcon';
import { IndividualPersonReportCards } from './IndividualPersonReportCards';
import { SurveyCallStudio, type SurveyCallMode } from './SurveyCallStudio';
import { buildApiUrl, isNativeApiMissing } from '../lib/apiConfig';
import { auth } from '../lib/firebase';
import { parseArabicCommandLocally } from '../lib/onDeviceVoiceParser';
import {
  extractEvaluationsFromDocumentTextLocally,
  prepareDocumentForAssistant,
} from '../lib/documentParser';
import {
  findMatchingPersonReports,
  isPersonSearchIntent,
  type IndividualPersonReport,
} from '../lib/personReportEngine';
import { speakArabicOnDevice, stopDeviceSpeech } from '../lib/deviceActions';
import {
  ASSISTANT_VOICE_PROFILES,
  createWavPlaybackUrl,
  getAssistantVoiceProfile,
  loadAssistantVoicePrefs,
  revokeWavPlaybackUrl,
  saveAssistantVoicePrefs,
  type AssistantVoiceProfileId,
} from '../lib/assistantVoicePrefs';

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

const VOICE_PRISM_SRC = `${import.meta.env.BASE_URL}src/assets/images/voice_ai_prism_1796323980633.jpg`;

const SAMPLE_VOICE_PROMPTS = [
  'الدكتور طارق الشافعي النهارده أداؤه هايل وممتاز في محاضرة المحاسبة والطلاب مبسوطين منه جداً وكان ملتزم بالوقت',
  'الدكتور أحمد محمود كويس في الشغل لكن ليس كويس مع الطلاب في المحاضرات في قسم إدارة الأعمال',
  'ابحث عن الدكتور طارق الشافعي والمعيدة سارة إبراهيم وهات تقرير مفصل لكل شخص على حدة',
];

interface VoiceAssistantStudioProps {
  evaluations: PerformanceEvaluation[];
  voiceLogs: VoiceInteractionLog[];
  surveyRoster: SurveyRosterMember[];
  surveyQuestions: SurveyQuestionItem[];
  surveyCriteria: SurveyCriterionItem[];
  generalSurveyTopics?: GeneralSurveyTopicItem[];
  evaluationCategories?: EvaluationCategoryItem[];
  initialSurveyCallMode?: SurveyCallMode;
  onSaveExtractedEvaluations: (
    items: EvaluationDraftInput[],
    meta: { transcript: string; assistantReply: string; inputMode: 'voice' | 'text' }
  ) => Promise<void>;
  onAddRosterMember: (input: SurveyRosterDraftInput) => Promise<void>;
  onUpdateRosterMember: (id: string, input: SurveyRosterDraftInput) => Promise<void>;
  onDeleteRosterMember: (id: string) => Promise<void>;
  onAddSurveyQuestion: (input: SurveyQuestionDraftInput) => Promise<void>;
  onUpdateSurveyQuestion: (id: string, input: SurveyQuestionDraftInput) => Promise<void>;
  onDeleteSurveyQuestion: (id: string) => Promise<void>;
  onAddSurveyCriterion: (input: SurveyCriterionDraftInput) => Promise<void>;
  onUpdateSurveyCriterion: (id: string, input: SurveyCriterionDraftInput) => Promise<void>;
  onDeleteSurveyCriterion: (id: string) => Promise<void>;
  onAddGeneralTopic?: (input: GeneralSurveyTopicDraftInput) => Promise<void>;
  onUpdateGeneralTopic?: (id: string, input: GeneralSurveyTopicDraftInput) => Promise<void>;
  onDeleteGeneralTopic?: (id: string) => Promise<void>;
  onOpenGeneralTable?: () => void;
  onPrintReport?: (records: PerformanceEvaluation[], filterDesc: string) => void;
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
  surveyRoster,
  surveyQuestions,
  surveyCriteria,
  generalSurveyTopics = [],
  evaluationCategories = [],
  initialSurveyCallMode = 'academic',
  onSaveExtractedEvaluations,
  onAddRosterMember,
  onUpdateRosterMember,
  onDeleteRosterMember,
  onAddSurveyQuestion,
  onUpdateSurveyQuestion,
  onDeleteSurveyQuestion,
  onAddSurveyCriterion,
  onUpdateSurveyCriterion,
  onDeleteSurveyCriterion,
  onAddGeneralTopic,
  onUpdateGeneralTopic,
  onDeleteGeneralTopic,
  onOpenGeneralTable,
  onPrintReport,
}: VoiceAssistantStudioProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [processing, setProcessing] = useState(false);
  const [statusLabel, setStatusLabel] = useState<string>('');
  const [textInput, setTextInput] = useState('');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [voicePrefs, setVoicePrefs] = useState(() => loadAssistantVoicePrefs());
  const [testingVoice, setTestingVoice] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedCommand, setLastFailedCommand] = useState<string | null>(null);
  const [prismImgFailed, setPrismImgFailed] = useState(false);
  const [matchedReports, setMatchedReports] = useState<IndividualPersonReport[]>([]);
  const [pendingDocImport, setPendingDocImport] = useState<{
    fileName: string;
    assistantReply: string;
    items: EvaluationDraftInput[];
  } | null>(null);
  const [savingDocImport, setSavingDocImport] = useState(false);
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
  const activeAudioUrlRef = useRef<string | null>(null);
  const speechRecRef = useRef<BrowserSpeechRecognition | null>(null);
  const speechTranscriptRef = useRef<string>('');
  const visualizerBarRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const docFileInputRef = useRef<HTMLInputElement | null>(null);

  const uniqueRegisteredNames = useMemo(
    () => Array.from(new Set(evaluations.map((e) => e.facultyName))).slice(0, 8),
    [evaluations]
  );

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
      revokeWavPlaybackUrl(activeAudioUrlRef.current);
      activeAudioUrlRef.current = null;
      stopDeviceSpeech();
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
          `${e.facultyName} (${getCategoryLabel(e.academicCategory, evaluationCategories)} - ${e.department}) بتاريخ ${e.evaluationDate}: أداء ${e.performanceScore}%، رضا طلاب ${e.studentSatisfaction}%، التقدير ${e.performanceGrade}`
      )
      .join('\n');
    const customCategories = evaluationCategories.map((c) => ({
      id: c.id,
      name: c.name,
      itemLabel: c.itemLabel,
    }));

    return {
      todayDate: getTodayIsoDate(),
      existingNames,
      summaryContext: summaryLines,
      customCategories,
    };
  };

  const playBase64Wav = (base64Audio: string, fallbackText?: string, fallbackProfile?: AssistantVoiceProfileId) => {
    try {
      if (activeAudioRef.current) {
        activeAudioRef.current.pause();
      }
      revokeWavPlaybackUrl(activeAudioUrlRef.current);
      const { url } = createWavPlaybackUrl(base64Audio);
      activeAudioUrlRef.current = url;
      const audio = new Audio(url);
      activeAudioRef.current = audio;
      setIsPlayingAudio(true);
      const cleanupUrl = () => {
        if (activeAudioUrlRef.current === url) {
          revokeWavPlaybackUrl(url);
          activeAudioUrlRef.current = null;
        }
      };
      audio.onended = () => {
        cleanupUrl();
        setIsPlayingAudio(false);
        setTestingVoice(false);
      };
      audio.onerror = () => {
        cleanupUrl();
        setIsPlayingAudio(false);
        setTestingVoice(false);
        if (fallbackText) {
          speakWithDeviceTts(fallbackText, fallbackProfile);
        }
      };
      void audio.play().catch(() => {
        cleanupUrl();
        setIsPlayingAudio(false);
        setTestingVoice(false);
        if (fallbackText) {
          speakWithDeviceTts(fallbackText, fallbackProfile);
        }
      });
    } catch {
      setIsPlayingAudio(false);
      setTestingVoice(false);
      if (fallbackText) {
        speakWithDeviceTts(fallbackText, fallbackProfile);
      }
    }
  };

  const stopAllPlayback = () => {
    if (activeAudioRef.current) {
      try {
        activeAudioRef.current.pause();
        activeAudioRef.current.currentTime = 0;
      } catch {
        // ignore
      }
      activeAudioRef.current = null;
    }
    revokeWavPlaybackUrl(activeAudioUrlRef.current);
    activeAudioUrlRef.current = null;
    stopDeviceSpeech();
    setIsPlayingAudio(false);
  };

  const speakWithDeviceTts = (text: string, overrideProfile?: AssistantVoiceProfileId) => {
    if (!text.trim()) return;
    const started = speakArabicOnDevice(text, {
      voiceProfile: overrideProfile ?? voicePrefs.voiceProfile,
      onStart: () => setIsPlayingAudio(true),
      onEnd: () => {
        setIsPlayingAudio(false);
        setTestingVoice(false);
      },
      onError: () => {
        setIsPlayingAudio(false);
        setTestingVoice(false);
      },
    });
    if (!started) {
      setIsPlayingAudio(false);
      setTestingVoice(false);
      setError('تعذر تشغيل النطق الصوتي على هذا المتصفح حالياً.');
    }
  };

  const replayTextAloud = async (
    text: string,
    cachedBase64?: string | null,
    overrideProfile?: AssistantVoiceProfileId
  ) => {
    if (!text.trim()) return;
    if (isPlayingAudio && !overrideProfile) {
      stopAllPlayback();
      return;
    }
    const chosenProfile = overrideProfile ?? voicePrefs.voiceProfile;
    if (cachedBase64) {
      playBase64Wav(cachedBase64, text, chosenProfile);
      return;
    }
    if (isNativeApiMissing()) {
      speakWithDeviceTts(text, chosenProfile);
      return;
    }
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 14000);
    try {
      setIsPlayingAudio(true);
      const headers = await buildAuthJsonHeaders();
      const res = await fetch(buildApiUrl('/api/assistant/tts'), {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({ text, voiceProfile: chosenProfile }),
      });
      const data = await res.json();
      if (res.ok && data.audioBase64) {
        playBase64Wav(data.audioBase64, text, chosenProfile);
      } else {
        speakWithDeviceTts(text, chosenProfile);
      }
    } catch {
      speakWithDeviceTts(text, chosenProfile);
    } finally {
      window.clearTimeout(timeoutId);
      setTestingVoice(false);
    }
  };

  const handleSelectHumanVoice = (profileId: AssistantVoiceProfileId) => {
    const saved = saveAssistantVoicePrefs({ voiceProfile: profileId });
    setVoicePrefs(saved);
  };

  const handlePreviewHumanVoice = async (profileId?: AssistantVoiceProfileId) => {
    const targetId = profileId ?? voicePrefs.voiceProfile;
    const profile = getAssistantVoiceProfile(targetId);
    stopAllPlayback();
    setTestingVoice(true);
    await replayTextAloud(profile.sampleText, null, targetId);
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

    // Detect individual person report search results (either from Gemini matchedNames or direct name match)
    const shouldBuildPersonReports =
      draftItems.length === 0 &&
      (data.action === 'person_report' ||
        (Array.isArray(data.matchedNames) && data.matchedNames.length > 0) ||
        isPersonSearchIntent(data.transcript, evaluations));

    const foundReports = shouldBuildPersonReports
      ? findMatchingPersonReports(data.transcript, evaluations, data.matchedNames)
      : [];
    setMatchedReports(foundReports);

    const finalReply =
      foundReports.length > 0 && data.action !== 'person_report'
        ? foundReports.length === 1
          ? foundReports[0].spokenSummary
          : `تم العثور على ${foundReports.length} أشخاص وإعداد تقرير مفصل مستقل لكل شخص على حدة.`
        : data.assistantReply;

    setStatusLabel(
      draftItems.length > 0 ? 'جارٍ اعتماد وحفظ التقييم في قاعدة بيانات وحدة الجودة...' : ''
    );

    await onSaveExtractedEvaluations(draftItems, {
      transcript: data.transcript,
      assistantReply: finalReply,
      inputMode,
    });

    setLastResult({
      transcript: data.transcript,
      assistantReply: finalReply,
      savedCount: draftItems.length,
      items: draftItems,
      audioBase64: data.audioReplyBase64,
    });

    if (autoSpeak) {
      if (data.audioReplyBase64) {
        playBase64Wav(data.audioReplyBase64);
      } else if (finalReply) {
        speakWithDeviceTts(finalReply);
      }
    }
  };

  const handleDocumentFileSelect = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || processing) return;

    setError(null);
    setLastFailedCommand(null);
    setPendingDocImport(null);
    setMatchedReports([]);
    setProcessing(true);
    setStatusLabel(`جارٍ قراءة الملف «${file.name}» لاستخراج التقييمات...`);

    try {
      const prepared = await prepareDocumentForAssistant(file);
      const ctx = buildContextPayload();

      let extractedItems: EvaluationDraftInput[] = [];
      let replyText = '';
      let audioBase64: string | null = null;

      if (!isNativeApiMissing()) {
        try {
          const headers = await buildAuthJsonHeaders();
          const res = await fetch(buildApiUrl('/api/assistant/document'), {
            method: 'POST',
            headers,
            body: JSON.stringify({
              fileName: prepared.fileName,
              fileKind: prepared.fileKind,
              pdfBase64: prepared.pdfBase64,
              extractedText: prepared.extractedText,
              todayDate: ctx.todayDate,
              existingNames: ctx.existingNames,
              customCategories: ctx.customCategories,
              speakReply: autoSpeak,
              voiceProfile: voicePrefs.voiceProfile,
            }),
          });
          const data = (await res.json()) as AssistantApiResponse & { error?: string };
          if (!res.ok) {
            throw new Error(data.error || 'تعذر تحليل الملف على الخادم.');
          }
          extractedItems = (data.evaluations ?? []).slice(0, 50).map((item) =>
            sanitizeEvaluationInput({
              ...item,
              source: 'text_ai',
              voiceTranscript: `استيراد من ملف: ${prepared.fileName}`,
            })
          );
          replyText = data.assistantReply;
          audioBase64 = data.audioReplyBase64;
        } catch (serverErr) {
          if (prepared.fileKind === 'pdf' || !prepared.extractedText) {
            throw serverErr;
          }
          extractedItems = extractEvaluationsFromDocumentTextLocally(
            prepared.extractedText,
            prepared.fileName,
            evaluations
          );
          replyText =
            extractedItems.length > 0
              ? `تمت قراءة الملف «${prepared.fileName}» محلياً واستخراج ${extractedItems.length} تقييم جاهز للاعتماد.`
              : `لم يتم العثور على تقييمات واضحة داخل الملف «${prepared.fileName}».`;
        }
      } else {
        if (prepared.fileKind === 'pdf' || !prepared.extractedText) {
          throw new Error(
            'قراءة ملفات PDF تتطلب اتصالاً بخادم الذكاء الاصطناعي؛ يمكنك رفع ملف Word (.docx) أو Excel (.xlsx / .csv) للتحليل المباشر.'
          );
        }
        extractedItems = extractEvaluationsFromDocumentTextLocally(
          prepared.extractedText,
          prepared.fileName,
          evaluations
        );
        replyText =
          extractedItems.length > 0
            ? `تمت قراءة الملف «${prepared.fileName}» واستخراج ${extractedItems.length} تقييم جاهز للمراجعة والاعتماد.`
            : `لم يتم العثور على أسماء وتقييمات واضحة داخل الملف «${prepared.fileName}».`;
      }

      if (extractedItems.length === 0) {
        setError(
          replyText ||
            `لم نتمكن من العثور على تقييمات أعضاء هيئة تدريس داخل «${prepared.fileName}». تأكد من وجود أسماء وتقييمات واضحة.`
        );
        return;
      }

      setPendingDocImport({
        fileName: prepared.fileName,
        assistantReply: replyText,
        items: extractedItems,
      });

      if (autoSpeak) {
        if (audioBase64) playBase64Wav(audioBase64);
        else if (replyText) speakWithDeviceTts(replyText);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر قراءة الملف المرفوع.');
    } finally {
      setProcessing(false);
      setStatusLabel('');
    }
  };

  const handleConfirmDocumentImport = async () => {
    if (!pendingDocImport || pendingDocImport.items.length === 0 || savingDocImport) return;
    setSavingDocImport(true);
    setError(null);
    try {
      const itemsToSave = pendingDocImport.items.slice(0, 50);
      await onSaveExtractedEvaluations(itemsToSave, {
        transcript: `استيراد تقرير من ملف: ${pendingDocImport.fileName}`,
        assistantReply: `تم اعتماد وحفظ ${itemsToSave.length} تقييم من ملف «${pendingDocImport.fileName}» بنجاح.`,
        inputMode: 'text',
      });
      setLastResult({
        transcript: `استيراد تقرير من ملف: ${pendingDocImport.fileName}`,
        assistantReply: `تم اعتماد وحفظ ${itemsToSave.length} تقييم من ملف «${pendingDocImport.fileName}» بنجاح وتحديث السجل تلقائياً.`,
        savedCount: itemsToSave.length,
        items: itemsToSave,
        audioBase64: null,
      });
      setPendingDocImport(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حدث خطأ أثناء حفظ تقييمات الملف.');
    } finally {
      setSavingDocImport(false);
    }
  };

  const handleQuickPersonLookup = (name: string) => {
    const reports = findMatchingPersonReports(name, evaluations, [name]);
    setPendingDocImport(null);
    setError(null);
    setMatchedReports(reports);
    if (reports.length > 0) {
      setLastResult({
        transcript: `تقرير مفصل عن ${name}`,
        assistantReply: reports[0].spokenSummary,
        savedCount: 0,
        items: [],
        audioBase64: null,
      });
      if (autoSpeak) {
        speakWithDeviceTts(reports[0].spokenSummary);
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
        setStatusLabel('جارٍ تسجيل التقييم الصوتي وحفظه تلقائياً...');
        try {
          const parsed = parseArabicCommandLocally(spoken, evaluations, evaluationCategories);
          await handleAssistantPayload(parsed, 'voice');
          setTextInput('');
        } catch (err) {
          setError(err instanceof Error ? err.message : 'حدث خطأ أثناء معالجة التقييم.');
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
        setStatusLabel('جارٍ تفريغ الصوت واستخراج درجات التقييم...');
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
              voiceProfile: voicePrefs.voiceProfile,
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
    setStatusLabel('جارٍ استخراج التقييم وحفظه تلقائياً...');
    try {
      if (isNativeApiMissing()) {
        const localResult = parseArabicCommandLocally(trimmed, evaluations, evaluationCategories);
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
          voiceProfile: voicePrefs.voiceProfile,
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
        const localFallback = parseArabicCommandLocally(trimmed, evaluations, evaluationCategories);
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
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6 items-start">
      {/* Main Frosted Glass Voice AI Command Studio */}
      <div className="xl:col-span-8 glass-panel rounded-[24px] sm:rounded-[28px] overflow-hidden min-w-0">
        {/* Studio Header */}
        <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-white/75 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-l from-[#ECFDF5]/52 via-white/32 to-[#FCF8EC]/56">
          <div className="flex items-center gap-3 min-w-0">
            <GlassIcon variant="emerald-mist" size="md">
              <AudioLines className="w-5 h-5" />
            </GlassIcon>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-[#042F24] leading-snug">
                المساعد الصوتي الشخصي لوحدة الجودة
              </h2>
              <p className="text-xs text-[#3F5D52] mt-0.5 leading-relaxed">
                سجّل بالصوت، أو ارفع ملف PDF / Word / Excel، أو اذكر أسماء الأشخاص لاستخراج تقرير
                مفصل لكل شخص على حدة
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setAutoSpeak((v) => !v)}
            className={`inline-flex items-center gap-2 px-3 sm:px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              autoSpeak
                ? 'bg-[#ECFDF5]/78 backdrop-blur-sm border border-[#047857]/28 text-[#042F24] shadow-xs'
                : 'btn-frost-glass text-[#3F5D52]'
            }`}
          >
            {autoSpeak ? <Volume2 className="w-4 h-4 text-[#065F46]" /> : <VolumeX className="w-4 h-4" />}
            <span>{autoSpeak ? 'الرد الصوتي مفعّل' : 'الرد الصوتي صامت'}</span>
          </button>
        </div>

        {/* Natural Human Voice Selector Bar */}
        <div className="px-4 sm:px-6 py-3 border-b border-[#065F46]/10 bg-white/38 backdrop-blur-sm flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#042F24] shrink-0">
            <UserRound className="w-4 h-4 text-[#9A7520]" />
            <span>نبرة الصوت البشري:</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 flex-1">
            {ASSISTANT_VOICE_PROFILES.map((profile) => {
              const active = voicePrefs.voiceProfile === profile.id;
              return (
                <button
                  key={profile.id}
                  type="button"
                  onClick={() => handleSelectHumanVoice(profile.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                    active
                      ? 'bg-[#042F24]/92 text-[#F5E1A4] border border-[#D4AF4A]/55 shadow-[0_6px_14px_-8px_rgba(4,47,36,0.55)]'
                      : 'bg-white/68 text-[#2F4E43] border border-white/85 ring-1 ring-[#065F46]/10 hover:bg-white/90'
                  }`}
                >
                  <span>{profile.name}</span>
                  <span className={active ? 'text-[#F5E1A4]/80' : 'text-[#547166]'}>
                    · {profile.label}
                  </span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            disabled={testingVoice}
            onClick={() => void handlePreviewHumanVoice()}
            className="btn-gold-glass inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-extrabold cursor-pointer disabled:opacity-60 shrink-0"
          >
            {testingVoice ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
            <span>{testingVoice ? 'جارٍ التشغيل...' : 'جرّب الصوت'}</span>
          </button>
        </div>

        {/* Central Interactive Voice Orb Area */}
        <div className="p-4 sm:p-6 lg:p-8">
          {/* Data-Aware Interactive Telecom Survey Call Studio + Editable Roster & Questions Tables */}
          <SurveyCallStudio
            evaluations={evaluations}
            surveyRoster={surveyRoster}
            surveyQuestions={surveyQuestions}
            surveyCriteria={surveyCriteria}
            generalSurveyTopics={generalSurveyTopics}
            evaluationCategories={evaluationCategories}
            initialCallMode={initialSurveyCallMode}
            autoSpeak={autoSpeak}
            onSaveExtractedEvaluations={onSaveExtractedEvaluations}
            onAddRosterMember={onAddRosterMember}
            onUpdateRosterMember={onUpdateRosterMember}
            onDeleteRosterMember={onDeleteRosterMember}
            onAddSurveyQuestion={onAddSurveyQuestion}
            onUpdateSurveyQuestion={onUpdateSurveyQuestion}
            onDeleteSurveyQuestion={onDeleteSurveyQuestion}
            onAddSurveyCriterion={onAddSurveyCriterion}
            onUpdateSurveyCriterion={onUpdateSurveyCriterion}
            onDeleteSurveyCriterion={onDeleteSurveyCriterion}
            onAddGeneralTopic={onAddGeneralTopic}
            onUpdateGeneralTopic={onUpdateGeneralTopic}
            onDeleteGeneralTopic={onDeleteGeneralTopic}
            onOpenGeneralTable={onOpenGeneralTable}
          />

          <div className="flex flex-col md:flex-row items-center gap-6 sm:gap-8 pb-6 sm:pb-7 border-b border-[#065F46]/10">
            {/* Optical Emerald-Gold Voice Orb (GPU-fast, zero backdrop-blur jank) */}
            <div className="relative flex flex-col items-center shrink-0">
              <div className="p-2 rounded-full bg-white border border-[#065F46]/12 shadow-[0_14px_30px_-12px_rgba(6,78,59,0.20)]">
                <button
                  type="button"
                  disabled={processing}
                  onClick={isRecording ? stopVoiceRecording : startVoiceRecording}
                  aria-label={
                    isRecording ? 'إيقاف التسجيل وإرسال التقييم' : 'بدء التحدث مع المساعد الصوتي'
                  }
                  className={`group relative w-28 h-28 sm:w-36 sm:h-36 rounded-full p-1.5 transition-transform duration-150 ease-out cursor-pointer disabled:opacity-60 ${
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
                          ? 'جارٍ المعالجة...'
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
                اتكلم براحتك زي ما بتتكلم مع صاحبك؛ قولي الأداء «ممتاز» أو «كويس» أو «ضعيف» أو حتى
                رقم «من 1 إلى 5»، وصِف رأي الطلاب والتزام الدكتور — والمساعد هيسجّل كل حاجة بدقة في
                السجل والجداول فوراً.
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

          {/* Direct Natural-Language Text Dictation & Person Search Input */}
          <form onSubmit={handleFormSubmit} className="mt-5 sm:mt-6">
            <label
              htmlFor="assistant-command-input"
              className="block text-xs font-bold text-[#064E3B] mb-2"
            >
              اكتب تقييماً جديداً، أو اذكر اسم شخص (أو عدة أسماء) لإظهار تقرير مفصل لكل شخص على حدة
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3">
              <input
                id="assistant-command-input"
                type="text"
                value={textInput}
                disabled={processing || isRecording}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="مثال: الدكتور أحمد كويس في الشغل لكن ليس كويس مع الطلاب — أو: تقرير طارق الشافعي وسارة إبراهيم"
                className="glass-input flex-1 px-4 py-3 rounded-2xl text-sm text-[#06281F] min-w-0"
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
                <span>تنفيذ / بحث فوري</span>
              </button>
            </div>
          </form>

          {/* Document Import Bar (PDF / Word / Excel) + Quick Person Lookup */}
          <div className="mt-4 pt-4 border-t border-[#065F46]/10 flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-[#F8FCFA] border border-[#065F46]/14 p-3.5">
              <div className="flex items-start gap-2.5 min-w-0">
                <FileText className="w-4 h-4 text-[#065F46] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#064E3B]">
                    استيراد التقرير والأداء من ملف (PDF · Word · Excel)
                  </p>
                  <p className="text-[11px] text-[#4C6A5F] mt-0.5 leading-relaxed">
                    ارفع ملف <span className="font-tabular font-bold">.pdf</span> أو{' '}
                    <span className="font-tabular font-bold">.docx</span> أو{' '}
                    <span className="font-tabular font-bold">.xlsx / .csv</span> ليستخرج المساعد
                    كل التقييمات تلقائياً
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={processing || isRecording}
                onClick={() => docFileInputRef.current?.click()}
                className="btn-emerald-glass inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-55"
              >
                <FileUp className="w-4 h-4 text-[#F3DC9B]" />
                <span>رفع ملف تقرير</span>
              </button>
              <input
                ref={docFileInputRef}
                type="file"
                accept=".pdf,.docx,.xlsx,.csv,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,text/plain"
                onChange={(e) => void handleDocumentFileSelect(e)}
                className="hidden"
                aria-label="رفع ملف تقرير PDF أو Word أو Excel"
              />
            </div>

            {uniqueRegisteredNames.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#547166]">
                  <Search className="w-3.5 h-3.5 text-[#9A7520]" />
                  <span>تقرير فردي سريع:</span>
                </span>
                {uniqueRegisteredNames.map((name) => (
                  <button
                    key={name}
                    type="button"
                    disabled={processing}
                    onClick={() => handleQuickPersonLookup(name)}
                    className="px-2.5 py-1.5 rounded-xl bg-white border border-[#065F46]/16 hover:bg-[#ECFDF5] hover:border-[#047857]/35 text-[11px] font-bold text-[#064E3B] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Pending Document Import Review & 1-Click Confirm Card */}
          {pendingDocImport && !processing && (
            <div className="mt-5 rounded-[22px] border border-[#C8A24A]/45 bg-[#FFFDF7] p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-extrabold text-[#9A7520]">
                    نتائج قراءة الملف: {pendingDocImport.fileName}
                  </p>
                  <p className="text-sm font-bold text-[#064E3B] mt-0.5">
                    تم استخراج {pendingDocImport.items.length} تقييم — راجعهم ثم اضغط اعتماد وحفظ
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingDocImport(null)}
                  aria-label="إلغاء الاستيراد"
                  className="p-1.5 rounded-xl text-[#547166] hover:bg-[#065F46]/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="overflow-x-auto border border-[#065F46]/12 rounded-2xl bg-white">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-[#064E3B] text-white">
                      <th className="px-3 py-2 text-right font-semibold whitespace-nowrap">الاسم</th>
                      <th className="px-3 py-2 text-right font-semibold whitespace-nowrap">القسم</th>
                      <th className="px-2.5 py-2 text-center font-semibold whitespace-nowrap">
                        العمل
                      </th>
                      <th className="px-2.5 py-2 text-center font-semibold whitespace-nowrap">
                        الطلاب
                      </th>
                      <th className="px-2.5 py-2 text-center font-semibold whitespace-nowrap">
                        المحاضرات
                      </th>
                      <th className="px-2.5 py-2 text-center font-semibold whitespace-nowrap">
                        التقدير
                      </th>
                      <th className="px-2 py-2 text-center font-semibold">حذف</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#065F46]/10">
                    {pendingDocImport.items.map((item, idx) => (
                      <tr key={idx} className="hover:bg-[#ECFDF5]/40">
                        <td className="px-3 py-2 font-bold text-[#064E3B] whitespace-nowrap">
                          {item.facultyName}
                        </td>
                        <td className="px-3 py-2 text-[#3E5C51] whitespace-nowrap">
                          {item.department}
                        </td>
                        <td className="px-2.5 py-2 text-center font-extrabold font-tabular text-[#065F46]">
                          {item.performanceScore}%
                        </td>
                        <td className="px-2.5 py-2 text-center font-extrabold font-tabular text-[#9A7520]">
                          {item.studentSatisfaction}%
                        </td>
                        <td className="px-2.5 py-2 text-center font-extrabold font-tabular text-[#047857]">
                          {item.academicQuality}%
                        </td>
                        <td className="px-2.5 py-2 text-center font-bold text-[#06281F] whitespace-nowrap">
                          {item.performanceGrade}
                        </td>
                        <td className="px-2 py-2 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              setPendingDocImport((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      items: prev.items.filter((_, i) => i !== idx),
                                    }
                                  : null
                              )
                            }
                            aria-label="إزالة الصف"
                            className="p-1.5 rounded-lg text-[#B91C1C] hover:bg-[#FEE2E2] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={savingDocImport || pendingDocImport.items.length === 0}
                  onClick={() => void handleConfirmDocumentImport()}
                  className="btn-gold-glass inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer disabled:opacity-55"
                >
                  {savingDocImport ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-[#042F24]" />
                  )}
                  <span>
                    {savingDocImport
                      ? 'جارٍ الحفظ في السجل...'
                      : `اعتماد وحفظ جميع التقييمات (${pendingDocImport.items.length})`}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={savingDocImport}
                  onClick={() => setPendingDocImport(null)}
                  className="btn-frost-glass px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </div>
          )}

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
                  onClick={() =>
                    void replayTextAloud(lastResult.assistantReply, lastResult.audioBase64)
                  }
                  className="btn-gold-glass inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isPlayingAudio ? (
                    <VolumeX className="w-3.5 h-3.5" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                  <span>{isPlayingAudio ? 'إيقاف الصوت' : 'استماع للرد'}</span>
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
                            {getCategoryLabel(item.academicCategory, evaluationCategories)} ·{' '}
                            {item.department}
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

              {/* Individual Detailed Person Reports (one separate card per matched person) */}
              {matchedReports.length > 0 && (
                <IndividualPersonReportCards
                  reports={matchedReports}
                  isPlayingAudio={isPlayingAudio}
                  onSpeakSummary={(txt) => void replayTextAloud(txt)}
                  onPrintPersonReport={onPrintReport}
                />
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
                    onClick={() => void replayTextAloud(log.assistantReply || log.transcript)}
                    className="inline-flex items-center gap-1 text-[#9A7520] hover:text-[#064E3B] font-bold cursor-pointer"
                    title="تشغيل أو إيقاف الرد صوتياً"
                  >
                    {isPlayingAudio ? (
                      <VolumeX className="w-3.5 h-3.5" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                    <span>{isPlayingAudio ? 'إيقاف' : 'استماع'}</span>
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
