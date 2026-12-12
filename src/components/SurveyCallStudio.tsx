import { useEffect, useMemo, useRef, useState } from 'react';
import {
  PhoneCall,
  PhoneOff,
  Mic,
  MicOff,
  RotateCcw,
  SkipForward,
  CheckCircle2,
  Star,
  Volume2,
  Sparkles,
  Users,
  Clock,
  Headphones,
  HelpCircle,
  Table2,
  Plus,
  ClipboardList,
  ArrowLeft,
  Loader2,
} from 'lucide-react';
import {
  DEFAULT_GENERAL_SURVEY_TOPICS,
  GENERAL_TOPIC_CATEGORY,
  getCategoryItemLabel,
  getCategoryLabel,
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
} from '../types/quality';
import {
  buildEvaluationDraftFromGeneralTopicRating,
  buildEvaluationDraftFromRecordedAnswers,
  buildFriendlyAck,
  buildGeneralTopicPrompt,
  describeRatingOneToFive,
  formatRatingArabicSpoken,
  parseOneToFiveAnswer,
  ratingOneToFiveToPercent,
  resolveSurveyCallCandidates,
  resolveSurveyQuestions,
  type RecordedSurveyAnswer,
  type SurveyCallDepth,
  type SurveyCandidate,
  type SurveyQuestionDef,
} from '../lib/surveyCallEngine';
import { speakArabicOnDevice, stopDeviceSpeech } from '../lib/deviceActions';
import {
  createWavPlaybackUrl,
  loadAssistantVoicePrefs,
  revokeWavPlaybackUrl,
} from '../lib/assistantVoicePrefs';
import { buildApiUrl, isNativeApiMissing } from '../lib/apiConfig';
import { auth } from '../lib/firebase';
import { SurveyQuestionsTable, SurveyRosterTable } from './SurveyTablesManager';
import { GeneralSurveyTopicsManager } from './GeneralSurveyTopicsManager';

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

type StudioSubTab = 'call' | 'roster' | 'questions' | 'topics';
export type SurveyCallMode = 'academic' | 'general';

interface SurveyCallStudioProps {
  evaluations: PerformanceEvaluation[];
  surveyRoster: SurveyRosterMember[];
  surveyQuestions: SurveyQuestionItem[];
  surveyCriteria: SurveyCriterionItem[];
  generalSurveyTopics?: GeneralSurveyTopicItem[];
  evaluationCategories?: EvaluationCategoryItem[];
  initialCallMode?: SurveyCallMode;
  autoSpeak: boolean;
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
}

interface CallTranscriptEntry {
  id: string;
  sender: 'assistant' | 'user' | 'system';
  text: string;
}

const RATING_BUTTONS: Array<{ value: number; label: string; tone: string }> = [
  { value: 1, label: 'ضعيف', tone: 'border-[#DC2626]/30 hover:bg-[#FEF2F2] text-[#991B1B]' },
  { value: 2, label: 'مقبول', tone: 'border-[#D97706]/30 hover:bg-[#FFFBEB] text-[#92400E]' },
  { value: 3, label: 'جيد', tone: 'border-[#047857]/25 hover:bg-[#ECFDF5] text-[#065F46]' },
  { value: 4, label: 'جيد جداً', tone: 'border-[#047857]/40 hover:bg-[#D1FAE5] text-[#064E3B]' },
  { value: 5, label: 'ممتاز', tone: 'border-[#C8A24A]/65 hover:bg-[#FEF9E7] text-[#856212]' },
];

export function SurveyCallStudio({
  evaluations,
  surveyRoster,
  surveyQuestions,
  surveyCriteria,
  generalSurveyTopics = [],
  evaluationCategories = [],
  initialCallMode = 'academic',
  autoSpeak,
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
}: SurveyCallStudioProps) {
  const [callMode, setCallMode] = useState<SurveyCallMode>(initialCallMode);
  const [studioTab, setStudioTab] = useState<StudioSubTab>('call');

  const resolvedCandidates = useMemo(
    () => resolveSurveyCallCandidates(surveyRoster, evaluations),
    [surveyRoster, evaluations]
  );
  const candidates = resolvedCandidates.candidates;

  const activeGeneralTopics = useMemo(
    () =>
      [...generalSurveyTopics]
        .filter((t) => t.active && t.topicName.trim().length >= 2)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [generalSurveyTopics]
  );

  const generalEvaluationsCount = useMemo(
    () => evaluations.filter((e) => e.academicCategory === GENERAL_TOPIC_CATEGORY).length,
    [evaluations]
  );

  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>([]);
  const [generalSessionLabel, setGeneralSessionLabel] = useState('');
  const [seedingGeneralPresets, setSeedingGeneralPresets] = useState(false);
  const [depth, setDepth] = useState<SurveyCallDepth>('detailed');
  const [handsFreeAutoListen, setHandsFreeAutoListen] = useState(true);

  const resolvedQuestions = useMemo(
    () => resolveSurveyQuestions(surveyQuestions, depth),
    [surveyQuestions, depth]
  );

  // Active call state
  const [callActive, setCallActive] = useState(false);
  const [callPhase, setCallPhase] = useState<'idle' | 'speaking' | 'listening' | 'saving' | 'done'>('idle');
  const [callQueue, setCallQueue] = useState<SurveyCandidate[]>([]);
  const [callQuestions, setCallQuestions] = useState<SurveyQuestionDef[]>([]);
  const [doctorIdx, setDoctorIdx] = useState(0);
  const [questionIdx, setQuestionIdx] = useState(0);
  const [recordedAnswers, setRecordedAnswers] = useState<RecordedSurveyAnswer[]>([]);
  const [generalQueue, setGeneralQueue] = useState<GeneralSurveyTopicItem[]>([]);
  const [generalIdx, setGeneralIdx] = useState(0);
  const [generalSavedRatings, setGeneralSavedRatings] = useState<
    Array<{ topicName: string; rating: number; percent: number; grade: string }>
  >([]);
  const [savedDrafts, setSavedDrafts] = useState<EvaluationDraftInput[]>([]);
  const [callSeconds, setCallSeconds] = useState(0);
  const [liveHeardText, setLiveHeardText] = useState('');
  const [callLog, setCallLog] = useState<CallTranscriptEntry[]>([]);
  const [callNotice, setCallNotice] = useState<string | null>(null);

  const speechRecRef = useRef<BrowserSpeechRecognition | null>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeAudioUrlRef = useRef<string | null>(null);
  const callTimerRef = useRef<number | null>(null);
  const callActiveRef = useRef(false);
  const activeCallModeRef = useRef<SurveyCallMode>(initialCallMode);
  const callQueueRef = useRef<SurveyCandidate[]>([]);
  const callQuestionsRef = useRef<SurveyQuestionDef[]>([]);
  const doctorIdxRef = useRef(0);
  const questionIdxRef = useRef(0);
  const recordedAnswersRef = useRef<RecordedSurveyAnswer[]>([]);
  const generalQueueRef = useRef<GeneralSurveyTopicItem[]>([]);
  const generalIdxRef = useRef(0);
  const generalSessionLabelRef = useRef('');
  const savedDraftsRef = useRef<EvaluationDraftInput[]>([]);
  const handsFreeRef = useRef(true);
  const autoSpeakRef = useRef(autoSpeak);

  // Sync preferred mode when navigated from the standalone General Topics table
  useEffect(() => {
    if (!callActiveRef.current) {
      setCallMode(initialCallMode);
      activeCallModeRef.current = initialCallMode;
      setStudioTab('call');
    }
  }, [initialCallMode]);

  // Sync refs for async speech callbacks
  useEffect(() => {
    handsFreeRef.current = handsFreeAutoListen;
  }, [handsFreeAutoListen]);

  useEffect(() => {
    autoSpeakRef.current = autoSpeak;
  }, [autoSpeak]);

  useEffect(() => {
    generalSessionLabelRef.current = generalSessionLabel;
  }, [generalSessionLabel]);

  // Keep selectedKeys aligned with available candidates
  useEffect(() => {
    setSelectedKeys((prev) => {
      const validSet = new Set(candidates.map((c) => c.key));
      const kept = prev.filter((k) => validSet.has(k));
      return kept.length > 0 ? kept : candidates.map((c) => c.key);
    });
  }, [candidates]);

  // Keep selectedTopicIds aligned with active general topics
  useEffect(() => {
    setSelectedTopicIds((prev) => {
      const validSet = new Set(activeGeneralTopics.map((t) => t.id));
      const kept = prev.filter((id) => validSet.has(id));
      return kept.length > 0 ? kept : activeGeneralTopics.map((t) => t.id);
    });
  }, [activeGeneralTopics]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      callActiveRef.current = false;
      stopAllCallAudioAndMic();
      if (callTimerRef.current) {
        window.clearInterval(callTimerRef.current);
      }
    };
  }, []);

  const stopListeningMic = () => {
    if (speechRecRef.current) {
      try {
        speechRecRef.current.onresult = null;
        speechRecRef.current.onerror = null;
        speechRecRef.current.onend = null;
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }
  };

  const stopAllCallAudioAndMic = () => {
    stopListeningMic();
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
  };

  const appendLog = (sender: CallTranscriptEntry['sender'], text: string) => {
    setCallLog((prev) => [
      ...prev.slice(-18),
      { id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, sender, text },
    ]);
  };

  const speakPromptWithWarmVoice = async (text: string, onFinished?: () => void) => {
    if (!callActiveRef.current && onFinished) return;
    stopAllCallAudioAndMic();
    setCallPhase('speaking');

    if (!autoSpeakRef.current) {
      window.setTimeout(() => {
        if (callActiveRef.current) onFinished?.();
      }, 320);
      return;
    }

    const activeVoiceProfile = loadAssistantVoicePrefs().voiceProfile;

    // Try lifelike human Gemini 3.8 Flash TTS first when server backend is available
    if (!isNativeApiMissing()) {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 14000);
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        const idToken = await auth.currentUser?.getIdToken().catch(() => null);
        if (idToken) headers.Authorization = `Bearer ${idToken}`;

        const res = await fetch(buildApiUrl('/api/assistant/tts'), {
          method: 'POST',
          headers,
          signal: controller.signal,
          body: JSON.stringify({
            text,
            persona: 'survey_friend',
            voiceProfile: activeVoiceProfile,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { audioBase64?: string };
          if (data.audioBase64 && callActiveRef.current) {
            revokeWavPlaybackUrl(activeAudioUrlRef.current);
            const { url } = createWavPlaybackUrl(data.audioBase64);
            activeAudioUrlRef.current = url;
            const audio = new Audio(url);
            activeAudioRef.current = audio;
            const cleanupUrl = () => {
              if (activeAudioUrlRef.current === url) {
                revokeWavPlaybackUrl(url);
                activeAudioUrlRef.current = null;
              }
            };
            audio.onended = () => {
              cleanupUrl();
              activeAudioRef.current = null;
              if (callActiveRef.current) onFinished?.();
            };
            audio.onerror = () => {
              cleanupUrl();
              activeAudioRef.current = null;
              speakArabicOnDevice(text, {
                voiceProfile: activeVoiceProfile,
                onEnd: () => {
                  if (callActiveRef.current) onFinished?.();
                },
                onError: () => {
                  if (callActiveRef.current) onFinished?.();
                },
              });
            };
            await audio.play();
            return;
          }
        }
      } catch {
        // Gracefully fall back to on-device neural Arabic voice
      } finally {
        window.clearTimeout(timeoutId);
      }
    }

    // On-device natural neural Arabic TTS (Android APK / GitHub Pages PWA / offline)
    const started = speakArabicOnDevice(text, {
      voiceProfile: activeVoiceProfile,
      onEnd: () => {
        if (callActiveRef.current) onFinished?.();
      },
      onError: () => {
        if (callActiveRef.current) onFinished?.();
      },
    });
    if (!started && callActiveRef.current) {
      onFinished?.();
    }
  };

  const startListeningForAnswer = () => {
    if (!callActiveRef.current) return;
    stopListeningMic();
    setLiveHeardText('');
    setCallNotice(null);

    const SpeechRecCtor =
      (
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
      setCallPhase('listening');
      setCallNotice('الميكروفون المباشر غير متاح على هذا المتصفح — اضغط على التقييم من 1 إلى 5 بالأسفل.');
      return;
    }

    try {
      const rec = new SpeechRecCtor();
      rec.lang = 'ar-EG';
      rec.continuous = false;
      rec.interimResults = true;
      let latestTranscript = '';
      speechRecRef.current = rec;
      setCallPhase('listening');

      rec.onresult = (event) => {
        let finalPart = '';
        let interimPart = '';
        for (let i = 0; i < event.results.length; i++) {
          const piece = (event.results[i][0]?.transcript ?? '').trim();
          if (!piece) continue;
          if (event.results[i].isFinal) finalPart += (finalPart ? ' ' : '') + piece;
          else interimPart += (interimPart ? ' ' : '') + piece;
        }
        const combined = [finalPart, interimPart].filter(Boolean).join(' ').trim();
        if (combined) {
          latestTranscript = combined;
          setLiveHeardText(combined);
        }
      };

      rec.onerror = (evt) => {
        speechRecRef.current = null;
        if (!callActiveRef.current) return;
        if (evt.error === 'not-allowed') {
          setCallNotice('فعّل صلاحية الميكروفون أو اختار الرقم من 1 إلى 5 مباشرة.');
        } else if (evt.error === 'no-speech') {
          setCallNotice('ما سمعتش رد واضح — اضغط «تحدث الآن» أو اختار رقم من 1 إلى 5.');
        }
      };

      rec.onend = () => {
        speechRecRef.current = null;
        if (!callActiveRef.current) return;
        const spoken = latestTranscript.trim();
        if (spoken) {
          void handleSpokenOrTypedAnswer(spoken);
        }
      };

      rec.start();
    } catch {
      setCallPhase('listening');
      setCallNotice('يمكنك الضغط على التقييم من 1 إلى 5 مباشرة.');
    }
  };

  const askCurrentQuestion = (prevAck?: string, isFirstQuestionOfCall = false) => {
    if (!callActiveRef.current) return;
    const queue = callQueueRef.current;
    const dIdx = doctorIdxRef.current;
    const qIdx = questionIdxRef.current;
    const questions = callQuestionsRef.current;

    if (dIdx >= queue.length || questions.length === 0) {
      void finishSurveyCall(true);
      return;
    }

    const candidate = queue[dIdx];
    const qDef = questions[qIdx];
    if (!qDef) {
      void finishSurveyCall(true);
      return;
    }

    const prompt = qDef.buildPrompt(candidate, isFirstQuestionOfCall, qIdx === 0, prevAck);

    appendLog('assistant', prompt);
    setLiveHeardText('');
    setCallNotice(null);

    void speakPromptWithWarmVoice(prompt, () => {
      if (!callActiveRef.current) return;
      if (handsFreeRef.current) {
        startListeningForAnswer();
      } else {
        setCallPhase('listening');
      }
    });
  };

  const finalizeCurrentDoctorAndAdvance = async (
    answers: RecordedSurveyAnswer[],
    lastAck: string
  ) => {
    const queue = callQueueRef.current;
    const dIdx = doctorIdxRef.current;
    const candidate = queue[dIdx];
    if (!candidate) return;

    setCallPhase('saving');
    const draft = buildEvaluationDraftFromRecordedAnswers(candidate, answers);

    try {
      await onSaveExtractedEvaluations([draft], {
        transcript: `مكالمة استطلاع رأي (1–5) — ${candidate.facultyName}`,
        assistantReply: `${candidate.facultyName}: ${draft.notes}`,
        inputMode: 'voice',
      });
      savedDraftsRef.current = [...savedDraftsRef.current, draft];
      setSavedDrafts([...savedDraftsRef.current]);
      appendLog(
        'system',
        `تم حفظ تقييم ${candidate.facultyName} — الأداء ${draft.performanceScore}% (${draft.performanceGrade}) · رضا الطلاب ${draft.studentSatisfaction}%`
      );
    } catch {
      setCallNotice(`تعذر حفظ تقييم ${candidate.facultyName} حالياً، هنكمل للي بعده.`);
    }

    const nextDocIdx = dIdx + 1;
    doctorIdxRef.current = nextDocIdx;
    questionIdxRef.current = 0;
    recordedAnswersRef.current = [];
    setDoctorIdx(nextDocIdx);
    setQuestionIdx(0);
    setRecordedAnswers([]);

    if (nextDocIdx >= queue.length) {
      await finishSurveyCall(true);
    } else {
      const transitionAck = `${lastAck} عاش يا صديقي، حفظنا تقييم ${candidate.facultyName} بتقدير ${draft.performanceGrade}.`;
      askCurrentQuestion(transitionAck, false);
    }
  };

  const askCurrentGeneralTopic = (prevAck?: string, isFirstOfCall = false) => {
    if (!callActiveRef.current) return;
    const queue = generalQueueRef.current;
    const idx = generalIdxRef.current;

    if (idx >= queue.length) {
      void finishSurveyCall(true);
      return;
    }

    const topic = queue[idx];
    const prompt = buildGeneralTopicPrompt(topic, isFirstOfCall, prevAck);

    appendLog('assistant', prompt);
    setLiveHeardText('');
    setCallNotice(null);

    void speakPromptWithWarmVoice(prompt, () => {
      if (!callActiveRef.current) return;
      if (handsFreeRef.current) {
        startListeningForAnswer();
      } else {
        setCallPhase('listening');
      }
    });
  };

  const applyNumericRating = async (rating: number, displayUserText?: string) => {
    if (!callActiveRef.current) return;
    stopAllCallAudioAndMic();

    if (activeCallModeRef.current === 'general') {
      const queue = generalQueueRef.current;
      const idx = generalIdxRef.current;
      const topic = queue[idx];
      if (!topic) return;

      appendLog('user', displayUserText || `${formatRatingArabicSpoken(rating)} (${rating}/5)`);
      setLiveHeardText('');
      setCallPhase('saving');

      const draft = buildEvaluationDraftFromGeneralTopicRating(
        topic,
        rating,
        generalSessionLabelRef.current
      );

      try {
        await onSaveExtractedEvaluations([draft], {
          transcript: `مكالمة تقييم عام (1–5) — ${topic.topicName}`,
          assistantReply: `${topic.topicName}: ${rating}/5 (${draft.performanceScore}% · ${draft.performanceGrade})`,
          inputMode: 'voice',
        });
        savedDraftsRef.current = [...savedDraftsRef.current, draft];
        setSavedDrafts([...savedDraftsRef.current]);
        setGeneralSavedRatings((prev) => [
          ...prev,
          {
            topicName: topic.topicName,
            rating,
            percent: draft.performanceScore,
            grade: draft.performanceGrade ?? describeRatingOneToFive(rating),
          },
        ]);
        appendLog(
          'system',
          `تم حفظ تقييم «${topic.topicName}» — ${rating}/5 (${draft.performanceScore}% · ${draft.performanceGrade}) في جدول التقييمات الأخرى`
        );
      } catch {
        setCallNotice(`تعذر حفظ تقييم «${topic.topicName}» حالياً، هنكمل للبند اللي بعده.`);
      }

      const ack = buildFriendlyAck(rating, topic.topicName);
      const nextIdx = idx + 1;
      generalIdxRef.current = nextIdx;
      setGeneralIdx(nextIdx);

      if (nextIdx >= queue.length) {
        await finishSurveyCall(true);
      } else {
        askCurrentGeneralTopic(ack, false);
      }
      return;
    }

    const questions = callQuestionsRef.current;
    const qDef = questions[questionIdxRef.current];
    if (!qDef) return;

    appendLog('user', displayUserText || `${formatRatingArabicSpoken(rating)} (${rating}/5)`);
    setLiveHeardText('');

    const updatedAnswers: RecordedSurveyAnswer[] = [
      ...recordedAnswersRef.current,
      {
        questionId: qDef.id,
        shortLabel: qDef.shortLabel,
        targetMetric: qDef.targetMetric,
        rating,
      },
    ];
    recordedAnswersRef.current = updatedAnswers;
    setRecordedAnswers(updatedAnswers);

    const ack = buildFriendlyAck(rating, qDef.shortLabel);
    const nextQIdx = questionIdxRef.current + 1;

    if (nextQIdx >= questions.length) {
      await finalizeCurrentDoctorAndAdvance(updatedAnswers, ack);
    } else {
      questionIdxRef.current = nextQIdx;
      setQuestionIdx(nextQIdx);
      askCurrentQuestion(ack, false);
    }
  };

  const handleSpokenOrTypedAnswer = async (spoken: string) => {
    if (!callActiveRef.current) return;
    const parsed = parseOneToFiveAnswer(spoken);
    const isGeneral = activeCallModeRef.current === 'general';

    if (parsed.kind === 'rating' && parsed.rating !== undefined) {
      await applyNumericRating(parsed.rating, `«${spoken}» ← ${parsed.rating}/5`);
      return;
    }

    if (parsed.kind === 'repeat') {
      appendLog('user', `«${spoken}»`);
      if (isGeneral) {
        askCurrentGeneralTopic('حاضر من عينيا يا صاحبي، أعيدلك السؤال تاني.', false);
      } else {
        askCurrentQuestion('حاضر من عينيا يا صاحبي، أعيدلك السؤال تاني.', false);
      }
      return;
    }

    if (parsed.kind === 'end_call') {
      appendLog('user', `«${spoken}»`);
      await finishSurveyCall(false);
      return;
    }

    if (isGeneral && (parsed.kind === 'skip_doctor' || parsed.kind === 'skip_question')) {
      appendLog('user', `«${spoken}»`);
      const nextIdx = generalIdxRef.current + 1;
      generalIdxRef.current = nextIdx;
      setGeneralIdx(nextIdx);
      if (nextIdx >= generalQueueRef.current.length) {
        await finishSurveyCall(true);
      } else {
        askCurrentGeneralTopic('ولا يهمك، عدينا البند ده.', false);
      }
      return;
    }

    if (parsed.kind === 'skip_doctor') {
      appendLog('user', `«${spoken}»`);
      const nextDocIdx = doctorIdxRef.current + 1;
      doctorIdxRef.current = nextDocIdx;
      questionIdxRef.current = 0;
      recordedAnswersRef.current = [];
      setDoctorIdx(nextDocIdx);
      setQuestionIdx(0);
      setRecordedAnswers([]);
      if (nextDocIdx >= callQueueRef.current.length) {
        await finishSurveyCall(true);
      } else {
        askCurrentQuestion('ولا يهمك، عديناه.', false);
      }
      return;
    }

    if (parsed.kind === 'skip_question') {
      appendLog('user', `«${spoken}»`);
      const questions = callQuestionsRef.current;
      const nextQIdx = questionIdxRef.current + 1;
      if (nextQIdx >= questions.length) {
        if (recordedAnswersRef.current.length > 0) {
          await finalizeCurrentDoctorAndAdvance(recordedAnswersRef.current, 'تمام، عدينا السؤال ده.');
        } else {
          const nextDocIdx = doctorIdxRef.current + 1;
          doctorIdxRef.current = nextDocIdx;
          questionIdxRef.current = 0;
          setDoctorIdx(nextDocIdx);
          setQuestionIdx(0);
          if (nextDocIdx >= callQueueRef.current.length) await finishSurveyCall(true);
          else askCurrentQuestion('تمام، ندخل على اللي بعده.', false);
        }
      } else {
        questionIdxRef.current = nextQIdx;
        setQuestionIdx(nextQIdx);
        askCurrentQuestion('تمام عديناه.', false);
      }
      return;
    }

    // Unrecognized answer -> warmly ask again
    appendLog('user', `«${spoken}»`);
    const retryPrompt = 'معلش يا صديقي ما لقطتش الرقم كويس، قولي بس رقم من واحد لخمسة، أو اضغط عليه من الشاشة.';
    appendLog('assistant', retryPrompt);
    void speakPromptWithWarmVoice(retryPrompt, () => {
      if (callActiveRef.current && handsFreeRef.current) {
        startListeningForAnswer();
      } else if (callActiveRef.current) {
        setCallPhase('listening');
      }
    });
  };

  const startSurveyCall = () => {
    const queue = candidates.filter((c) => selectedKeys.includes(c.key));
    const snapshotQuestions = resolvedQuestions.questions;
    if (queue.length === 0 || snapshotQuestions.length === 0) return;

    stopAllCallAudioAndMic();
    if (callTimerRef.current) window.clearInterval(callTimerRef.current);

    setCallMode('academic');
    activeCallModeRef.current = 'academic';
    setStudioTab('call');
    callActiveRef.current = true;
    callQueueRef.current = queue;
    callQuestionsRef.current = snapshotQuestions;
    doctorIdxRef.current = 0;
    questionIdxRef.current = 0;
    recordedAnswersRef.current = [];
    savedDraftsRef.current = [];

    setCallQueue(queue);
    setCallQuestions(snapshotQuestions);
    setDoctorIdx(0);
    setQuestionIdx(0);
    setRecordedAnswers([]);
    setSavedDrafts([]);
    setCallLog([]);
    setCallSeconds(0);
    setLiveHeardText('');
    setCallNotice(null);
    setCallActive(true);
    setCallPhase('speaking');

    callTimerRef.current = window.setInterval(() => {
      setCallSeconds((s) => s + 1);
    }, 1000);

    askCurrentQuestion(undefined, true);
  };

  const startGeneralSurveyCall = () => {
    const queue = activeGeneralTopics.filter((t) => selectedTopicIds.includes(t.id));
    if (queue.length === 0) return;

    stopAllCallAudioAndMic();
    if (callTimerRef.current) window.clearInterval(callTimerRef.current);

    setCallMode('general');
    activeCallModeRef.current = 'general';
    setStudioTab('call');
    callActiveRef.current = true;
    generalQueueRef.current = queue;
    generalIdxRef.current = 0;
    savedDraftsRef.current = [];

    setGeneralQueue(queue);
    setGeneralIdx(0);
    setGeneralSavedRatings([]);
    setSavedDrafts([]);
    setCallLog([]);
    setCallSeconds(0);
    setLiveHeardText('');
    setCallNotice(null);
    setCallActive(true);
    setCallPhase('speaking');

    callTimerRef.current = window.setInterval(() => {
      setCallSeconds((s) => s + 1);
    }, 1000);

    askCurrentGeneralTopic(undefined, true);
  };

  const handleQuickSeedGeneralPresets = async () => {
    if (!onAddGeneralTopic || seedingGeneralPresets) return;
    setSeedingGeneralPresets(true);
    try {
      let order =
        generalSurveyTopics.length > 0
          ? Math.max(...generalSurveyTopics.map((t) => t.sortOrder)) + 1
          : 1;
      for (const preset of DEFAULT_GENERAL_SURVEY_TOPICS) {
        const exists = generalSurveyTopics.some(
          (t) => t.topicName.trim() === preset.topicName.trim()
        );
        if (exists) continue;
        await onAddGeneralTopic({
          topicName: preset.topicName,
          questionText: preset.questionText,
          groupName: preset.groupName,
          sortOrder: order,
          active: true,
        });
        order += 1;
      }
    } finally {
      setSeedingGeneralPresets(false);
    }
  };

  const finishSurveyCall = async (completedAll: boolean) => {
    stopListeningMic();
    if (callTimerRef.current) {
      window.clearInterval(callTimerRef.current);
      callTimerRef.current = null;
    }

    const totalSaved = savedDraftsRef.current.length;
    const isGeneral = activeCallModeRef.current === 'general';
    const destLabel = isGeneral ? 'في جدول التقييمات الأخرى' : 'في السجل';
    const outro = completedAll
      ? totalSaved > 0
        ? `ألف شكر يا صديقي، كده خلصنا استطلاع الرأي بالكامل وحفظنا ${totalSaved} تقييم ${destLabel}. تحت أمرك في أي وقت!`
        : 'تمام يا صديقي، خلصنا المكالمة. لو احتجت أي حاجة أنا موجود دايماً!'
      : totalSaved > 0
        ? `تمام يا غالي، قفلنا المكالمة وحفظنا الـ ${totalSaved} تقييم اللي خلصناهم ${destLabel}. نكمل الباقي وقت ما تحب!`
        : 'تمام يا صديقي، قفلنا المكالمة. وقت ما تحب نبدأ تاني أنا جاهز معاك.';

    appendLog('assistant', outro);
    setCallPhase('done');

    await speakPromptWithWarmVoice(outro, () => {
      callActiveRef.current = false;
      setCallActive(false);
    });

    if (!autoSpeakRef.current) {
      callActiveRef.current = false;
      setCallActive(false);
    }
  };

  const handleManualEndCall = () => {
    if (!callActiveRef.current) {
      setCallActive(false);
      return;
    }
    void finishSurveyCall(false);
  };

  const toggleCandidate = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key)
        ? prev.length > 1
          ? prev.filter((k) => k !== key)
          : prev
        : [...prev, key]
    );
  };

  const toggleGeneralTopic = (id: string) => {
    setSelectedTopicIds((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((x) => x !== id)
          : prev
        : [...prev, id]
    );
  };

  const handleSwitchCallMode = (mode: SurveyCallMode) => {
    if (callActive) return;
    setCallMode(mode);
    activeCallModeRef.current = mode;
    setStudioTab('call');
  };

  const formatTimer = (sec: number) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  const activeCandidate = callQueue[doctorIdx];
  const activeQuestion = callQuestions[questionIdx];
  const activeGeneralTopic = generalQueue[generalIdx];
  const activeRosterCount = surveyRoster.filter((r) => r.active).length;
  const activeCustomQuestionsCount = surveyQuestions.filter((q) => q.active).length;

  return (
    <div className="mb-6 rounded-[24px] border border-[#C8A24A]/45 bg-gradient-to-bl from-[#064E3B] via-[#054031] to-[#042F24] text-white overflow-hidden shadow-[0_18px_36px_-18px_rgba(4,47,36,0.65)]">
      {/* Header Strip */}
      <div className="px-4 sm:px-6 py-4 border-b border-white/14 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#F3DC9B] to-[#C89B34] text-[#042F24] flex items-center justify-center shrink-0 shadow-md">
            <PhoneCall className={`w-5 h-5 ${callActive ? 'animate-pulse' : ''}`} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm sm:text-base font-extrabold text-white leading-snug">
                مكالمة التقييم الصوتي (من 1 إلى 5)
              </h3>
              <span className="px-2 py-0.5 rounded-lg bg-[#F3DC9B]/20 border border-[#F3DC9B]/45 text-[#F3DC9B] text-[10px] font-extrabold font-tabular">
                {callMode === 'general'
                  ? `${activeGeneralTopics.length} بند عام مفعّل`
                  : `${candidates.length} عضو · ${resolvedQuestions.questions.length} سؤال`}
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-white/75 mt-0.5 leading-relaxed">
              {callMode === 'general'
                ? 'أضف أي أسئلة تقييم غير الدكاترة (المقرر الدراسي، المعامل، الخدمات...) وتتحفظ تلقائياً في جدول مستقل'
                : 'اكتب أسماء الدكاترة والمعيدين وأسئلتك في الجداول، والمكالمة تسحبهم مباشرة وتقيّمهم معاك بصوت ودود'}
            </p>
          </div>
        </div>

        {callActive && (
          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/12 border border-white/20 text-xs font-extrabold font-tabular text-[#F3DC9B]">
              <Clock className="w-3.5 h-3.5" />
              <span>{formatTimer(callSeconds)}</span>
            </span>
            <button
              type="button"
              onClick={handleManualEndCall}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-extrabold transition-colors cursor-pointer"
            >
              <PhoneOff className="w-3.5 h-3.5" />
              <span>إنهاء المكالمة</span>
            </button>
          </div>
        )}
      </div>

      {/* Prominent 2-Mode Switcher: Doctors/Assistants vs General Non-Doctor Topics */}
      <div className="px-4 sm:px-6 py-2.5 border-b border-white/12 bg-black/20 flex flex-wrap items-center justify-between gap-2">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full sm:w-auto flex-1 max-w-2xl">
          <button
            type="button"
            disabled={callActive}
            onClick={() => handleSwitchCallMode('academic')}
            className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer disabled:opacity-50 ${
              callMode === 'academic'
                ? 'bg-[#F3DC9B] text-[#042F24] shadow-sm'
                : 'bg-white/10 text-white/85 hover:bg-white/16 border border-white/15'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" />
            <span>مكالمة الدكاترة والمعيدين</span>
          </button>

          <button
            type="button"
            disabled={callActive}
            onClick={() => handleSwitchCallMode('general')}
            className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer disabled:opacity-50 ${
              callMode === 'general'
                ? 'bg-[#F3DC9B] text-[#042F24] shadow-sm'
                : 'bg-white/10 text-white/85 hover:bg-white/16 border border-white/15'
            }`}
          >
            <ClipboardList className="w-4 h-4 shrink-0" />
            <span>مكالمة تقييمات أخرى (غير الدكاترة)</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-tabular ${
                callMode === 'general' ? 'bg-[#042F24]/15 text-[#042F24]' : 'bg-white/15 text-[#F3DC9B]'
              }`}
            >
              {generalSurveyTopics.length}
            </span>
          </button>
        </div>

        {callMode === 'general' && onOpenGeneralTable && !callActive && (
          <button
            type="button"
            onClick={onOpenGeneralTable}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-[#F3DC9B]/40 text-[#F3DC9B] text-[11px] font-extrabold transition-colors cursor-pointer shrink-0"
          >
            <Table2 className="w-3.5 h-3.5" />
            <span>جدول التقييمات الأخرى ({generalEvaluationsCount})</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Mode-Specific Sub-Tabs */}
      <div className="px-4 sm:px-6 pt-3 pb-0 border-b border-white/12 bg-black/15 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setStudioTab('call')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-t-xl text-xs font-extrabold transition-colors cursor-pointer ${
            studioTab === 'call'
              ? 'bg-white/16 text-[#F3DC9B] border-b-2 border-[#F3DC9B]'
              : 'text-white/75 hover:text-white hover:bg-white/8'
          }`}
        >
          <PhoneCall className="w-3.5 h-3.5" />
          <span>{callMode === 'general' ? 'المكالمة العامة الآن' : 'المكالمة الآن'}</span>
        </button>

        {callMode === 'general' ? (
          <button
            type="button"
            disabled={callActive}
            onClick={() => setStudioTab('topics')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-t-xl text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
              studioTab === 'topics'
                ? 'bg-white/16 text-[#F3DC9B] border-b-2 border-[#F3DC9B]'
                : 'text-white/75 hover:text-white hover:bg-white/8'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>جدول البنود والأسئلة (تحكم كامل)</span>
            <span className="px-1.5 py-0.5 rounded-md bg-white/15 text-[10px] font-tabular">
              {generalSurveyTopics.length}
            </span>
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={callActive}
              onClick={() => setStudioTab('roster')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-t-xl text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                studioTab === 'roster'
                  ? 'bg-white/16 text-[#F3DC9B] border-b-2 border-[#F3DC9B]'
                  : 'text-white/75 hover:text-white hover:bg-white/8'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>جدول الدكاترة والمعيدين</span>
              <span className="px-1.5 py-0.5 rounded-md bg-white/15 text-[10px] font-tabular">
                {surveyRoster.length}
              </span>
            </button>

            <button
              type="button"
              disabled={callActive}
              onClick={() => setStudioTab('questions')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-t-xl text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                studioTab === 'questions'
                  ? 'bg-white/16 text-[#F3DC9B] border-b-2 border-[#F3DC9B]'
                  : 'text-white/75 hover:text-white hover:bg-white/8'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>جدول أسئلة المكالمة</span>
              <span className="px-1.5 py-0.5 rounded-md bg-white/15 text-[10px] font-tabular">
                {surveyQuestions.length}
              </span>
            </button>
          </>
        )}
      </div>

      {/* Body */}
      <div className="p-4 sm:p-6">
        {callMode === 'general' && studioTab === 'topics' && !callActive ? (
          <div className="space-y-3">
            {onAddGeneralTopic && onUpdateGeneralTopic && onDeleteGeneralTopic && (
              <GeneralSurveyTopicsManager
                topics={generalSurveyTopics}
                onAdd={onAddGeneralTopic}
                onUpdate={onUpdateGeneralTopic}
                onDelete={onDeleteGeneralTopic}
              />
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              {onOpenGeneralTable && (
                <button
                  type="button"
                  onClick={onOpenGeneralTable}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 text-white text-xs font-bold cursor-pointer"
                >
                  <Table2 className="w-3.5 h-3.5 text-[#F3DC9B]" />
                  <span>عرض جدول نتائج التقييمات الأخرى</span>
                </button>
              )}
              {activeGeneralTopics.length > 0 && (
                <button
                  type="button"
                  onClick={() => setStudioTab('call')}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F3DC9B] hover:brightness-105 text-[#042F24] text-xs font-extrabold cursor-pointer"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>العودة لبدء المكالمة ({activeGeneralTopics.length} بند مفعّل)</span>
                </button>
              )}
            </div>
          </div>
        ) : callMode === 'academic' && studioTab === 'roster' && !callActive ? (
          <div className="space-y-3">
            <SurveyRosterTable
              roster={surveyRoster}
              evaluations={evaluations}
              evaluationCategories={evaluationCategories}
              onAdd={onAddRosterMember}
              onUpdate={onUpdateRosterMember}
              onDelete={onDeleteRosterMember}
            />
            {activeRosterCount > 0 && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setStudioTab('call')}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F3DC9B] hover:brightness-105 text-[#042F24] text-xs font-extrabold cursor-pointer"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>العودة لبدء المكالمة ({activeRosterCount} مفعّل)</span>
                </button>
              </div>
            )}
          </div>
        ) : callMode === 'academic' && studioTab === 'questions' && !callActive ? (
          <div className="space-y-3">
            <SurveyQuestionsTable
              questions={surveyQuestions}
              criteria={surveyCriteria}
              onAdd={onAddSurveyQuestion}
              onUpdate={onUpdateSurveyQuestion}
              onDelete={onDeleteSurveyQuestion}
              onAddCriterion={onAddSurveyCriterion}
              onUpdateCriterion={onUpdateSurveyCriterion}
              onDeleteCriterion={onDeleteSurveyCriterion}
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setStudioTab('call')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F3DC9B] hover:brightness-105 text-[#042F24] text-xs font-extrabold cursor-pointer"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span>العودة لبدء المكالمة</span>
              </button>
            </div>
          </div>
        ) : !callActive && callMode === 'general' ? (
          /* PRE-CALL SETUP FOR GENERAL (NON-DOCTOR) TOPICS */
          activeGeneralTopics.length === 0 ? (
            <div className="rounded-2xl bg-white/8 border border-white/15 p-5 space-y-3.5">
              <p className="text-sm font-extrabold text-[#F3DC9B]">
                {generalSurveyTopics.length > 0
                  ? 'جميع بنود التقييم العام موقوفة مؤقتاً'
                  : 'أضف أي أسئلة وبنود تقييم غير الدكاترة (المقرر الدراسي، المعامل، الخدمات...)'}
              </p>
              <p className="text-xs text-white/80 leading-relaxed">
                {generalSurveyTopics.length > 0
                  ? 'افتح جدول البنود والأسئلة وفعّل الحاجات اللي حابب المساعد يسألك عليها في المكالمة.'
                  : 'هنا تضيف أي حاجة عايز تقيّمها في المكالمة غير الدكاترة والمعيدين — زي «ما رأيك في المقرر الدراسي؟» أو «ما رأيك في المعامل؟» — ولكل بند يتعمل جدول مستقل بالنتائج والتقارير!'}
              </p>
              <div className="flex flex-wrap gap-2.5 pt-1">
                {onAddGeneralTopic && generalSurveyTopics.length === 0 && (
                  <button
                    type="button"
                    disabled={seedingGeneralPresets}
                    onClick={() => void handleQuickSeedGeneralPresets()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-l from-[#F3DC9B] to-[#D4AF4A] text-[#042F24] text-xs font-extrabold cursor-pointer hover:brightness-105 disabled:opacity-60"
                  >
                    {seedingGeneralPresets ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    <span>إضافة بنود جاهزة (المقرر الدراسي، المعامل...)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setStudioTab('topics')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/14 hover:bg-white/22 border border-white/25 text-white text-xs font-extrabold cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-[#F3DC9B]" />
                  <span>إضافة وإدارة بنودك وأسئلتك الخاصة</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Session Label + Hands-Free Auto-Listen */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-2xl bg-white/8 border border-white/14 p-3.5 space-y-1.5">
                  <label
                    htmlFor="general-session-label"
                    className="block text-[11px] font-bold text-[#F3DC9B]"
                  >
                    عنوان الجلسة / الفرقة أو الفصل الدراسي (اختياري):
                  </label>
                  <input
                    id="general-session-label"
                    type="text"
                    maxLength={80}
                    value={generalSessionLabel}
                    onChange={(e) => setGeneralSessionLabel(e.target.value)}
                    placeholder="مثال: استبيان الفرقة الثالثة - ترم أول"
                    className="w-full px-3 py-2 rounded-xl bg-white/12 border border-white/20 text-xs font-bold text-white placeholder:text-white/50 focus:outline-none focus:border-[#F3DC9B]"
                  />
                </div>

                <div className="rounded-2xl bg-white/8 border border-white/14 p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Headphones className="w-4 h-4 text-[#F3DC9B] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-extrabold text-white">فتح الميكروفون تلقائياً</p>
                      <p className="text-[11px] text-white/70 mt-0.5">
                        يسمع إجابتك (1 إلى 5) تلقائياً فور انتهاء كل سؤال
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setHandsFreeAutoListen((v) => !v)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold whitespace-nowrap cursor-pointer transition-colors ${
                      handsFreeAutoListen
                        ? 'bg-[#10B981] text-[#042F24]'
                        : 'bg-white/15 text-white/80'
                    }`}
                  >
                    {handsFreeAutoListen ? 'مفعّل' : 'يدوي'}
                  </button>
                </div>
              </div>

              {/* Select General Topics for this Call */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white/85">
                    <ClipboardList className="w-3.5 h-3.5 text-[#F3DC9B]" />
                    <span>
                      البنود والأسئلة في المكالمة ({selectedTopicIds.length} من {activeGeneralTopics.length})
                    </span>
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setStudioTab('topics')}
                      className="text-[11px] font-bold text-white/85 hover:text-[#F3DC9B] underline cursor-pointer"
                    >
                      إضافة / تعديل البنود
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedTopicIds(
                          selectedTopicIds.length === activeGeneralTopics.length
                            ? [activeGeneralTopics[0].id]
                            : activeGeneralTopics.map((t) => t.id)
                        )
                      }
                      className="text-[11px] font-bold text-[#F3DC9B] hover:underline cursor-pointer"
                    >
                      {selectedTopicIds.length === activeGeneralTopics.length
                        ? 'تحديد واحد فقط'
                        : 'تحديد الكل'}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto py-0.5">
                  {activeGeneralTopics.map((topic) => {
                    const selected = selectedTopicIds.includes(topic.id);
                    return (
                      <button
                        key={topic.id}
                        type="button"
                        onClick={() => toggleGeneralTopic(topic.id)}
                        title={topic.questionText}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          selected
                            ? 'bg-[#F3DC9B]/20 border-[#F3DC9B] text-white'
                            : 'bg-white/6 border-white/15 text-white/65 hover:bg-white/12'
                        }`}
                      >
                        <CheckCircle2
                          className={`w-3.5 h-3.5 ${selected ? 'text-[#F3DC9B]' : 'text-white/30'}`}
                        />
                        <span>{topic.topicName}</span>
                        {topic.groupName && (
                          <span className="text-[10px] opacity-70">({topic.groupName})</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Start General Call CTA + Open Standalone Table */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={startGeneralSurveyCall}
                  disabled={selectedTopicIds.length === 0}
                  className="inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-2xl bg-gradient-to-l from-[#F3DC9B] via-[#E5C167] to-[#D4AF4A] hover:brightness-105 text-[#042F24] text-sm font-extrabold shadow-lg transition-all cursor-pointer disabled:opacity-50"
                >
                  <PhoneCall className="w-4 h-4" />
                  <span>ابدأ مكالمة التقييم العام الآن ({selectedTopicIds.length} سؤال)</span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  {generalSavedRatings.length > 0 && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#10B981]/20 border border-[#10B981]/40 text-[#A7F3D0] text-xs font-bold">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>تم حفظ {generalSavedRatings.length} تقييم في جدول التقييمات الأخرى</span>
                    </span>
                  )}
                  {onOpenGeneralTable && (generalEvaluationsCount > 0 || generalSavedRatings.length > 0) && (
                    <button
                      type="button"
                      onClick={onOpenGeneralTable}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/14 hover:bg-white/22 border border-[#F3DC9B]/45 text-[#F3DC9B] text-xs font-extrabold cursor-pointer"
                    >
                      <Table2 className="w-3.5 h-3.5" />
                      <span>فتح جدول التقييمات الأخرى</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )
        ) : !callActive ? (
          /* PRE-CALL SETUP TAB (ACADEMIC: DOCTORS & ASSISTANTS) */
          candidates.length === 0 ? (
            <div className="rounded-2xl bg-white/8 border border-white/15 p-5 space-y-3.5">
              <p className="text-sm font-extrabold text-[#F3DC9B]">
                {surveyRoster.length > 0
                  ? 'جميع الأسماء في جدول الدكاترة والمعيدين موقوفة مؤقتاً'
                  : 'أضف أسماء الدكاترة والمعيدين لتفعيل مكالمة التقييم'}
              </p>
              <p className="text-xs text-white/80 leading-relaxed">
                {surveyRoster.length > 0
                  ? 'افتح جدول الدكاترة والمعيدين وفعّل الأسماء اللي حابب تتقيّم في المكالمة.'
                  : 'حالياً لا توجد أسماء جاهزة للمكالمة — تقدر تكتب أسماء الدكاترة والمعيدين في الجدول المخصص دلوقتي، وتضيف أسئلتك الخاصة، أو تسجّل تقييم عادي بالصوت أو الكتابة بالأسفل.'}
              </p>
              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setStudioTab('roster')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-l from-[#F3DC9B] to-[#D4AF4A] text-[#042F24] text-xs font-extrabold cursor-pointer hover:brightness-105"
                >
                  <Plus className="w-4 h-4" />
                  <span>فتح جدول الدكاترة والمعيدين لإضافة الأسماء</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStudioTab('questions')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 text-white text-xs font-bold cursor-pointer"
                >
                  <HelpCircle className="w-4 h-4 text-[#F3DC9B]" />
                  <span>إعداد جدول أسئلة المكالمة</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Survey Questions Source & Hands-free Options */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-2xl bg-white/8 border border-white/14 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold text-[#F3DC9B]">أسئلة المكالمة:</p>
                    <button
                      type="button"
                      onClick={() => setStudioTab('questions')}
                      className="text-[11px] font-bold text-white/85 hover:text-[#F3DC9B] underline cursor-pointer"
                    >
                      {resolvedQuestions.isCustom ? 'تعديل جدول الأسئلة' : 'أضف أسئلتك الخاصة'}
                    </button>
                  </div>

                  {resolvedQuestions.isCustom ? (
                    <div className="rounded-xl bg-[#F3DC9B]/15 border border-[#F3DC9B]/40 px-3 py-2 text-xs font-bold text-white flex items-center justify-between gap-2">
                      <span>مفعّل: {activeCustomQuestionsCount} سؤال مخصص من جدول الأسئلة</span>
                      <Sparkles className="w-4 h-4 text-[#F3DC9B] shrink-0" />
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setDepth('detailed')}
                        className={`px-3 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                          depth === 'detailed'
                            ? 'bg-[#F3DC9B] text-[#042F24] shadow-sm'
                            : 'bg-white/8 text-white/80 hover:bg-white/15'
                        }`}
                      >
                        افتراضي كامل (4 أسئلة)
                      </button>
                      <button
                        type="button"
                        onClick={() => setDepth('quick')}
                        className={`px-3 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                          depth === 'quick'
                            ? 'bg-[#F3DC9B] text-[#042F24] shadow-sm'
                            : 'bg-white/8 text-white/80 hover:bg-white/15'
                        }`}
                      >
                        افتراضي سريع (سؤال واحد)
                      </button>
                    </div>
                  )}
                </div>

                <div className="rounded-2xl bg-white/8 border border-white/14 p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Headphones className="w-4 h-4 text-[#F3DC9B] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-extrabold text-white">فتح الميكروفون تلقائياً</p>
                      <p className="text-[11px] text-white/70 mt-0.5">
                        يسمع إجابتك (1 إلى 5) تلقائياً فور انتهاء السؤال
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setHandsFreeAutoListen((v) => !v)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold whitespace-nowrap cursor-pointer transition-colors ${
                      handsFreeAutoListen
                        ? 'bg-[#10B981] text-[#042F24]'
                        : 'bg-white/15 text-white/80'
                    }`}
                  >
                    {handsFreeAutoListen ? 'مفعّل' : 'يدوي'}
                  </button>
                </div>
              </div>

              {/* Select Doctors / Assistants for the Call */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white/85">
                    <Users className="w-3.5 h-3.5 text-[#F3DC9B]" />
                    <span>
                      الأسماء في المكالمة ({selectedKeys.length} من {candidates.length}) ·{' '}
                      <span className="text-[#F3DC9B]">
                        {resolvedCandidates.source === 'roster'
                          ? 'من جدول الدكاترة والمعيدين'
                          : 'من السجل السابق'}
                      </span>
                    </span>
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setStudioTab('roster')}
                      className="text-[11px] font-bold text-white/85 hover:text-[#F3DC9B] underline cursor-pointer"
                    >
                      تعديل الجدول
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedKeys(
                          selectedKeys.length === candidates.length
                            ? [candidates[0].key]
                            : candidates.map((c) => c.key)
                        )
                      }
                      className="text-[11px] font-bold text-[#F3DC9B] hover:underline cursor-pointer"
                    >
                      {selectedKeys.length === candidates.length ? 'تحديد واحد فقط' : 'تحديد الكل'}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto py-0.5">
                  {candidates.map((c) => {
                    const selected = selectedKeys.includes(c.key);
                    return (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => toggleCandidate(c.key)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          selected
                            ? 'bg-[#F3DC9B]/20 border-[#F3DC9B] text-white'
                            : 'bg-white/6 border-white/15 text-white/65 hover:bg-white/12'
                        }`}
                      >
                        <CheckCircle2
                          className={`w-3.5 h-3.5 ${selected ? 'text-[#F3DC9B]' : 'text-white/30'}`}
                        />
                        <span>{c.facultyName}</span>
                        <span className="text-[10px] opacity-70">
                          ({getCategoryItemLabel(c.academicCategory, evaluationCategories)})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Start Call CTA + Last Call Summary */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={startSurveyCall}
                  disabled={selectedKeys.length === 0 || resolvedQuestions.questions.length === 0}
                  className="inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-2xl bg-gradient-to-l from-[#F3DC9B] via-[#E5C167] to-[#D4AF4A] hover:brightness-105 text-[#042F24] text-sm font-extrabold shadow-lg transition-all cursor-pointer disabled:opacity-50"
                >
                  <PhoneCall className="w-4 h-4" />
                  <span>ابدأ مكالمة التقييم الآن ({selectedKeys.length})</span>
                </button>

                {savedDrafts.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#10B981]/20 border border-[#10B981]/40 text-[#A7F3D0] text-xs font-bold">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>آخر مكالمة: تم حفظ {savedDrafts.length} تقييم بنجاح</span>
                  </span>
                )}
              </div>
            </div>
          )
        ) : (
          /* LIVE INTERACTIVE CALL SCREEN */
          <div className="space-y-4">
            {/* Active Target & Question Progress */}
            {callMode === 'general' && activeGeneralTopic ? (
              <div className="rounded-2xl bg-white/10 border border-white/18 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold text-[#F3DC9B]">
                      تقييم عام · بند {Math.min(generalIdx + 1, generalQueue.length)} من{' '}
                      {generalQueue.length}
                      {activeGeneralTopic.groupName ? ` · ${activeGeneralTopic.groupName}` : ''}
                    </p>
                    <h4 className="text-base sm:text-lg font-extrabold text-white mt-0.5">
                      {activeGeneralTopic.topicName}
                    </h4>
                  </div>

                  {/* Live Phase Status */}
                  <div
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold border shrink-0 ${
                      callPhase === 'speaking'
                        ? 'bg-[#F3DC9B]/20 border-[#F3DC9B]/55 text-[#F3DC9B]'
                        : callPhase === 'listening'
                          ? 'bg-[#10B981]/25 border-[#34D399]/60 text-[#A7F3D0]'
                          : 'bg-white/12 border-white/20 text-white'
                    }`}
                  >
                    {callPhase === 'speaking' ? (
                      <>
                        <Volume2 className="w-4 h-4 animate-pulse" />
                        <span>المساعد بيسألك...</span>
                      </>
                    ) : callPhase === 'listening' ? (
                      <>
                        <Mic className="w-4 h-4 animate-pulse" />
                        <span>قول التقييم من 1 إلى 5...</span>
                      </>
                    ) : callPhase === 'saving' ? (
                      <span>جارٍ حفظ التقييم...</span>
                    ) : (
                      <span>إنهاء المكالمة...</span>
                    )}
                  </div>
                </div>

                <div className="rounded-xl bg-black/22 border border-[#F3DC9B]/35 px-3.5 py-2.5 text-sm font-bold text-[#FEF9E7] leading-relaxed">
                  «{activeGeneralTopic.questionText}»
                </div>

                {generalSavedRatings.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-0.5">
                    {generalSavedRatings.map((item, idx) => (
                      <span
                        key={`${item.topicName}_${idx}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#10B981]/20 border border-[#34D399]/35 text-[11px] font-bold text-[#A7F3D0]"
                      >
                        <span>{item.topicName}:</span>
                        <span className="font-tabular">{item.rating}/5</span>
                        <span className="opacity-80 font-tabular">({item.percent}%)</span>
                      </span>
                    ))}
                  </div>
                )}

                {liveHeardText && (
                  <p className="text-xs font-bold text-[#A7F3D0] bg-[#042F24]/70 rounded-xl px-3 py-2 border border-[#34D399]/30">
                    سمعتك بتقول: «{liveHeardText}»
                  </p>
                )}

                {callNotice && (
                  <p className="text-xs font-semibold text-[#FDE68A] bg-black/25 rounded-xl px-3 py-2">
                    {callNotice}
                  </p>
                )}
              </div>
            ) : (
              activeCandidate &&
              activeQuestion && (
                <div className="rounded-2xl bg-white/10 border border-white/18 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-bold text-[#F3DC9B]">
                        عضو {Math.min(doctorIdx + 1, callQueue.length)} من {callQueue.length} ·{' '}
                        سؤال {Math.min(questionIdx + 1, callQuestions.length)} من {callQuestions.length}
                      </p>
                      <h4 className="text-base sm:text-lg font-extrabold text-white mt-0.5">
                        {activeCandidate.facultyName}
                      </h4>
                      <p className="text-xs text-white/75">
                        {getCategoryLabel(activeCandidate.academicCategory, evaluationCategories)} ·{' '}
                        {activeCandidate.department} · السؤال الحالي:{' '}
                        <span className="text-[#F3DC9B] font-bold">{activeQuestion.shortLabel}</span>
                      </p>
                    </div>

                    {/* Live Phase Status */}
                    <div
                      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold border ${
                        callPhase === 'speaking'
                          ? 'bg-[#F3DC9B]/20 border-[#F3DC9B]/55 text-[#F3DC9B]'
                          : callPhase === 'listening'
                            ? 'bg-[#10B981]/25 border-[#34D399]/60 text-[#A7F3D0]'
                            : 'bg-white/12 border-white/20 text-white'
                      }`}
                    >
                      {callPhase === 'speaking' ? (
                        <>
                          <Volume2 className="w-4 h-4 animate-pulse" />
                          <span>المساعد بيسألك...</span>
                        </>
                      ) : callPhase === 'listening' ? (
                        <>
                          <Mic className="w-4 h-4 animate-pulse" />
                          <span>قول التقييم من 1 إلى 5...</span>
                        </>
                      ) : callPhase === 'saving' ? (
                        <span>جارٍ حفظ التقييم...</span>
                      ) : (
                        <span>إنهاء المكالمة...</span>
                      )}
                    </div>
                  </div>

                  {/* Answered questions preview for current doctor/assistant */}
                  {recordedAnswers.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {recordedAnswers.map((ans, idx) => (
                        <span
                          key={`${ans.questionId}_${idx}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/12 text-[11px] font-bold text-[#F3DC9B]"
                        >
                          <span>{ans.shortLabel}:</span>
                          <span className="font-tabular">{ans.rating}/5</span>
                          <span className="text-white/75 font-tabular">
                            ({ratingOneToFiveToPercent(ans.rating)}%)
                          </span>
                        </span>
                      ))}
                    </div>
                  )}

                  {liveHeardText && (
                    <p className="text-xs font-bold text-[#A7F3D0] bg-[#042F24]/70 rounded-xl px-3 py-2 border border-[#34D399]/30">
                      سمعتك بتقول: «{liveHeardText}»
                    </p>
                  )}

                  {callNotice && (
                    <p className="text-xs font-semibold text-[#FDE68A] bg-black/25 rounded-xl px-3 py-2">
                      {callNotice}
                    </p>
                  )}
                </div>
              )
            )}

            {/* Instant Tactile 1-to-5 Rating Keypad (works alongside voice!) */}
            <div className="rounded-2xl bg-white p-3.5 sm:p-4 text-[#06281F] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-extrabold text-[#064E3B]">
                  رد بصوتك «واحد» إلى «خمسة» أو اضغط مباشرة على التقييم:
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (speechRecRef.current) {
                        stopListeningMic();
                        setCallPhase('listening');
                      } else {
                        startListeningForAnswer();
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#064E3B] hover:bg-[#047857] text-white text-[11px] font-extrabold cursor-pointer"
                  >
                    {speechRecRef.current ? (
                      <>
                        <MicOff className="w-3.5 h-3.5 text-[#F3DC9B]" />
                        <span>إيقاف المايك</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-3.5 h-3.5 text-[#F3DC9B]" />
                        <span>تحدث الآن</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      activeCallModeRef.current === 'general'
                        ? askCurrentGeneralTopic('حاضر، هعيدلك السؤال تاني.', false)
                        : askCurrentQuestion('حاضر، هعيدلك السؤال تاني.', false)
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#065F46] text-[11px] font-bold cursor-pointer"
                    title="إعادة السؤال"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>إعادة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleSpokenOrTypedAnswer(
                        activeCallModeRef.current === 'general' ? 'تخطي السؤال' : 'تخطي الدكتور'
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] text-[11px] font-bold cursor-pointer"
                    title={callMode === 'general' ? 'تخطي للبند التالي' : 'تخطي للعضو التالي'}
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    <span>{callMode === 'general' ? 'تخطي البند' : 'التالي'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {RATING_BUTTONS.map((btn) => (
                  <button
                    key={btn.value}
                    type="button"
                    disabled={callPhase === 'saving' || callPhase === 'done'}
                    onClick={() => void applyNumericRating(btn.value)}
                    className={`flex flex-col items-center justify-center py-2.5 sm:py-3 px-1 rounded-2xl border-2 bg-white transition-all active:scale-95 cursor-pointer disabled:opacity-50 ${btn.tone}`}
                  >
                    <span className="text-lg sm:text-xl font-extrabold font-tabular leading-none">
                      {btn.value}
                    </span>
                    <div className="flex items-center gap-0.5 mt-1">
                      <Star className="w-3 h-3 fill-[#D4AF4A] text-[#D4AF4A]" />
                    </div>
                    <span className="text-[10px] sm:text-[11px] font-extrabold mt-0.5 truncate max-w-full">
                      {btn.label}
                    </span>
                    <span className="text-[9px] opacity-70 font-tabular hidden sm:inline">
                      {ratingOneToFiveToPercent(btn.value)}%
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Compact Live Call Conversation Log */}
            {callLog.length > 0 && (
              <div className="rounded-2xl bg-black/22 border border-white/12 p-3 max-h-40 overflow-y-auto space-y-2">
                {callLog.slice(-6).map((entry) => (
                  <div
                    key={entry.id}
                    className={`text-xs leading-relaxed px-3 py-1.5 rounded-xl ${
                      entry.sender === 'assistant'
                        ? 'bg-white/10 text-white'
                        : entry.sender === 'user'
                          ? 'bg-[#F3DC9B]/20 text-[#F3DC9B] font-bold'
                          : 'bg-[#10B981]/20 text-[#A7F3D0] font-bold'
                    }`}
                  >
                    <span className="opacity-70 ml-1.5">
                      {entry.sender === 'assistant'
                        ? 'المساعد:'
                        : entry.sender === 'user'
                          ? 'إنت:'
                          : '✓'}
                    </span>
                    <span>{entry.text}</span>
                  </div>
                ))}
              </div>
            )}

            {savedDrafts.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#A7F3D0] font-bold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  تم حفظ {savedDrafts.length} تقييم حتى الآن:{' '}
                  {savedDrafts
                    .map(
                      (d) =>
                        `${d.facultyName} (${describeRatingOneToFive(
                          Math.round(((d.performanceScore - 35) / 12.2) * 2) / 2
                        )} ${d.performanceScore}%)`
                    )
                    .join(' · ')}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
