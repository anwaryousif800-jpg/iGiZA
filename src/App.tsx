import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ChangeEvent, type CSSProperties } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Mic,
  FileSpreadsheet,
  GraduationCap,
  Users,
  LogOut,
  TrendingUp,
  Award,
  ClipboardCheck,
  Menu,
  X,
  Printer,
  Download,
  Upload,
  Bell,
  BellRing,
  Megaphone,
  Layers,
  Tag,
  ClipboardList,
  Sparkles,
} from 'lucide-react';
import {
  archiveEvaluationRecord,
  auth,
  completeDesktopRedirectSignIn,
  createEvaluationCategory,
  createEvaluationRecord,
  createGeneralSurveyTopic,
  createSurveyCriterion,
  createSurveyQuestion,
  createSurveyRosterMember,
  createVoiceLog,
  deleteEvaluationCategory,
  deleteEvaluationRecord,
  deleteGeneralSurveyTopic,
  deleteSurveyCriterion,
  deleteSurveyQuestion,
  deleteSurveyRosterMember,
  ensureUserProfile,
  isAdminUser,
  seedSampleEvaluations,
  signOutUser,
  subscribeToAnnouncements,
  subscribeToEvaluationCategories,
  subscribeToEvaluations,
  subscribeToGeneralSurveyTopics,
  subscribeToSurveyCriteria,
  subscribeToSurveyQuestions,
  subscribeToSurveyRoster,
  subscribeToVoiceLogs,
  updateEvaluationCategory,
  updateEvaluationRecord,
  updateGeneralSurveyTopic,
  updateSurveyCriterion,
  updateSurveyQuestion,
  updateSurveyRosterMember,
  type AdminAnnouncement,
} from './lib/firebase';
import {
  computeAverageForCriterion,
  resolveTableCriteriaColumns,
} from './lib/surveyCallEngine';
import {
  filterAcademicCriteriaColumns,
  type ReportTableScope,
} from './lib/tableColumnsConfig';
import { isNativeMobileApp, notifyDesktop } from './lib/apiConfig';
import { resolveChannelStorageKey } from './lib/appUpdater';
import { clearNativeDeviceUser } from './lib/localStore';
import {
  GENERAL_TOPIC_CATEGORY,
  getQualitativePresetForScore,
  isBuiltInAcademicCategory,
  setActiveEvaluationCategories,
  type AcademicCategory,
  type EvaluationCategoryDraftInput,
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
} from './types/quality';
import { AuthGate } from './components/AuthGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GlassIcon, InstituteCrest } from './components/GlassIcon';
import { VoiceAssistantStudio } from './components/VoiceAssistantStudio';
import { type SurveyCallMode } from './components/SurveyCallStudio';
import { EvaluationMatrixView } from './components/EvaluationMatrixView';
import {
  HeaderVersionBox,
  SidebarUpdateCheckButton,
  UpdateNotifier,
} from './components/UpdateNotifier';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { AnnouncementsBanner } from './components/AdminBroadcastCenter';
import {
  downloadEvaluationsBackupJson,
  parseAndValidateBackupJson,
} from './lib/backupRestore';
import { speakArabicOnDevice } from './lib/deviceActions';
import {
  getRingtoneLabel,
  loadNotificationPreferences,
  playNotificationRingtone,
  saveNotificationPreferences,
  syncNotificationPrefsToNative,
  triggerNotificationVibration,
  type NotificationPreferences,
} from './lib/notificationPreferences';
import {
  CustomNotificationOverlay,
  type LiveNotificationPayload,
} from './components/CustomNotificationOverlay';
import { MotionEffectsLayer } from './components/MotionEffectsLayer';

const GeneralTopicsTableView = lazy(() =>
  import('./components/GeneralTopicsTableView').then((m) => ({
    default: m.GeneralTopicsTableView,
  }))
);
const EvaluationFormModal = lazy(() =>
  import('./components/EvaluationFormModal').then((m) => ({
    default: m.EvaluationFormModal,
  }))
);
const EvaluationCategoriesManager = lazy(() =>
  import('./components/EvaluationCategoriesManager').then((m) => ({
    default: m.EvaluationCategoriesManager,
  }))
);
const PrintableReport = lazy(() =>
  import('./components/PrintableReport').then((m) => ({
    default: m.PrintableReport,
  }))
);
const AdminBroadcastPanel = lazy(() =>
  import('./components/AdminBroadcastCenter').then((m) => ({
    default: m.AdminBroadcastPanel,
  }))
);
const AnnouncementsModal = lazy(() =>
  import('./components/AdminBroadcastCenter').then((m) => ({
    default: m.AnnouncementsModal,
  }))
);
const NotificationStudioView = lazy(() =>
  import('./components/NotificationStudioView').then((m) => ({
    default: m.NotificationStudioView,
  }))
);
const MotionEffectsStudio = lazy(() =>
  import('./components/MotionEffectsStudio').then((m) => ({
    default: m.MotionEffectsStudio,
  }))
);
import {
  getMotionDurationSec,
  getPageTransitionClassName,
  getPageTransitionLabel,
  loadMotionPreferences,
  resolveTransitionForStep,
  saveMotionPreferences,
  type MotionPreferences,
} from './lib/motionEffects';

type WorkspaceTab =
  | 'voice'
  | 'matrix'
  | 'faculty'
  | 'assistants'
  | 'general_topics'
  | 'categories'
  | 'notifications'
  | 'motion'
  | 'broadcast'
  | `cat:${string}`;

const DISMISSED_ANNOUNCEMENTS_KEY = resolveChannelStorageKey('giza_dismissed_announcements_v1');
const LAST_NOTIFIED_ANNOUNCEMENT_KEY = resolveChannelStorageKey(
  'giza_last_notified_announcement_v1'
);

interface GizaNativeBridgeWindow extends Window {
  GizaNativeNotifications?: {
    notifyAdminMessage?: (id: string, title: string, body: string) => void;
    syncAuthAndSeen?: (idToken: string, seenIdsJson: string) => void;
  };
}

function loadDismissedAnnouncements(): string[] {
  try {
    const raw = window.localStorage.getItem(DISMISSED_ANNOUNCEMENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function QualityPortalApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);

  const [evaluations, setEvaluations] = useState<PerformanceEvaluation[]>([]);
  const [voiceLogs, setVoiceLogs] = useState<VoiceInteractionLog[]>([]);
  const [surveyRoster, setSurveyRoster] = useState<SurveyRosterMember[]>([]);
  const [surveyQuestions, setSurveyQuestions] = useState<SurveyQuestionItem[]>([]);
  const [surveyCriteria, setSurveyCriteria] = useState<SurveyCriterionItem[]>([]);
  const [generalSurveyTopics, setGeneralSurveyTopics] = useState<GeneralSurveyTopicItem[]>([]);
  const [evaluationCategories, setEvaluationCategories] = useState<EvaluationCategoryItem[]>([]);
  const [announcements, setAnnouncements] = useState<AdminAnnouncement[]>([]);
  const [dismissedAnnouncementIds, setDismissedAnnouncementIds] = useState<string[]>(() =>
    loadDismissedAnnouncements()
  );
  const [announcementsModalOpen, setAnnouncementsModalOpen] = useState(false);
  const announcementsInitializedRef = useRef(false);
  const [dataLoading, setDataLoading] = useState(true);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('voice');
  const [preferredSurveyMode, setPreferredSurveyMode] = useState<SurveyCallMode>('academic');
  const [matrixViewMode, setMatrixViewMode] = useState<'detailed' | 'matrix'>('detailed');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<PerformanceEvaluation | null>(null);
  const [defaultModalCategory, setDefaultModalCategory] = useState<AcademicCategory>('faculty');

  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPreferences>(() =>
    loadNotificationPreferences()
  );
  const notificationPrefsRef = useRef<NotificationPreferences>(notificationPrefs);
  notificationPrefsRef.current = notificationPrefs;

  const [motionPrefs, setMotionPrefs] = useState<MotionPreferences>(() =>
    loadMotionPreferences()
  );
  const [transitionStep, setTransitionStep] = useState(0);

  const [liveNotification, setLiveNotification] = useState<LiveNotificationPayload | null>(null);
  const notificationTimerRef = useRef<number | null>(null);

  const switchTab = (nextTab: WorkspaceTab) => {
    if (nextTab !== activeTab) {
      setTransitionStep((s) => s + 1);
      setActiveTab(nextTab);
    }
  };

  const handleUpdateMotionPrefs = (next: MotionPreferences) => {
    const saved = saveMotionPreferences(next);
    setMotionPrefs(saved);
  };

  const [restoringBackup, setRestoringBackup] = useState(false);
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);
  const [printState, setPrintState] = useState<{
    records: PerformanceEvaluation[];
    filterDesc: string;
    scope: ReportTableScope;
  } | null>(null);

  // Throw Firestore permission errors cleanly into React ErrorBoundary
  if (fatalError) {
    throw fatalError;
  }

  const formatCurrentClock = () => {
    try {
      return new Intl.DateTimeFormat('ar-EG', {
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date());
    } catch {
      return 'الآن';
    }
  };

  const triggerLiveNotification = (payload: {
    title?: string;
    message: string;
    kind: 'toast' | 'admin' | 'urgent';
    forceSound?: boolean;
  }) => {
    const prefs = notificationPrefsRef.current;
    const id = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    if (notificationTimerRef.current !== null) {
      window.clearTimeout(notificationTimerRef.current);
      notificationTimerRef.current = null;
    }

    setLiveNotification({
      id,
      title: payload.title,
      message: payload.message,
      kind: payload.kind,
      timestamp: formatCurrentClock(),
    });

    const isAdminOrUrgent = payload.kind === 'admin' || payload.kind === 'urgent';
    const shouldPlaySound =
      payload.forceSound || (isAdminOrUrgent ? prefs.soundOnAdminAlerts : prefs.soundOnToasts);

    if (shouldPlaySound) {
      playNotificationRingtone(prefs.ringtone, prefs.volume, prefs.customAudioDataUrl);
      triggerNotificationVibration(prefs.vibrateEnabled, payload.kind === 'urgent');
    }

    if (isAdminOrUrgent && prefs.speakAdminAlerts) {
      const spoken = payload.title ? `${payload.title}. ${payload.message}` : payload.message;
      speakArabicOnDevice(spoken);
    }

    const durationMs = Math.max(2000, Math.min(12_000, prefs.durationSec * 1000));
    notificationTimerRef.current = window.setTimeout(() => {
      setLiveNotification((current) => (current?.id === id ? null : current));
      notificationTimerRef.current = null;
    }, durationMs);
  };

  const showToast = (msg: string) => {
    triggerLiveNotification({
      message: msg,
      kind: 'toast',
    });
  };

  const handleUpdateNotificationPrefs = (next: NotificationPreferences) => {
    const saved = saveNotificationPreferences(next);
    notificationPrefsRef.current = saved;
    setNotificationPrefs(saved);
    syncNotificationPrefsToNative(saved);
  };

  useEffect(() => {
    // Sync user's customized phone notification style & ringtone to Android native bridge on launch
    syncNotificationPrefsToNative(notificationPrefsRef.current);

    const onNativeRingtonePicked = (event: Event) => {
      const detail = (
        event as CustomEvent<{ silent?: boolean; uri?: string; title?: string }>
      ).detail;
      if (!detail) return;
      const current = notificationPrefsRef.current;
      const next: NotificationPreferences = detail.silent
        ? { ...current, ringtone: 'silent' }
        : {
            ...current,
            ringtone: 'native_phone_ringtone',
            nativeRingtoneUri: typeof detail.uri === 'string' ? detail.uri : '',
            nativeRingtoneName:
              typeof detail.title === 'string' && detail.title.trim()
                ? detail.title.trim()
                : 'نغمة من الهاتف',
          };
      handleUpdateNotificationPrefs(next);
      triggerLiveNotification({
        title: 'تم تحديث نغمة إشعارات الهاتف',
        message: detail.silent
          ? 'تم ضبط إشعارات الهاتف على الوضع الصامت.'
          : `النغمة المختارة الآن: ${next.nativeRingtoneName}`,
        kind: 'toast',
      });
    };

    window.addEventListener('giza-native-ringtone-picked', onNativeRingtonePicked);
    return () => {
      window.removeEventListener('giza-native-ringtone-picked', onNativeRingtonePicked);
    };
  }, []);

  const handleTriggerTestNotification = (kind: 'toast' | 'urgent') => {
    if (kind === 'urgent') {
      triggerLiveNotification({
        title: 'تنبيه إداري عاجل (تجربة مباشرة)',
        message: 'هكذا سيظهر ويرن الإشعار العاجل عند وصول رسالة مهمة من إدارة وحدة الجودة.',
        kind: 'urgent',
        forceSound: true,
      });
    } else {
      triggerLiveNotification({
        title: 'تم حفظ التخصيص بنجاح',
        message: 'هكذا ستظهر إشعارات البرنامج الجديدة بالشكل والنغمة التي اخترتها.',
        kind: 'toast',
        forceSound: true,
      });
    }
  };

  useEffect(() => {
    // Clear any legacy local-only session so Google Firebase Auth is always required
    clearNativeDeviceUser();
    void completeDesktopRedirectSignIn();
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        try {
          await ensureUserProfile(firebaseUser);
        } catch (err) {
          console.error('Profile sync error:', err);
        }
      } else {
        setEvaluations([]);
        setVoiceLogs([]);
        setSurveyRoster([]);
        setSurveyQuestions([]);
        setSurveyCriteria([]);
        setGeneralSurveyTopics([]);
        setEvaluationCategories([]);
        setActiveEvaluationCategories([]);
        setAnnouncements([]);
        announcementsInitializedRef.current = false;
        setDataLoading(false);
      }
    });
    return () => unsub();
  }, []);

  // Subscribe to real-time Cloud Firestore evaluations, voice logs, and admin announcements
  useEffect(() => {
    if (!authReady || !user) return;
    setDataLoading(true);

    const unsubEvals = subscribeToEvaluations(
      user.uid,
      (items) => {
        setEvaluations(items);
        setDataLoading(false);
      },
      (err) => setFatalError(err)
    );

    const unsubLogs = subscribeToVoiceLogs(
      user.uid,
      (logs) => setVoiceLogs(logs),
      (err) => setFatalError(err)
    );

    const unsubRoster = subscribeToSurveyRoster(
      user.uid,
      (items) => setSurveyRoster(items),
      (err) => setFatalError(err)
    );

    const unsubSurveyQuestions = subscribeToSurveyQuestions(
      user.uid,
      (items) => setSurveyQuestions(items),
      (err) => setFatalError(err)
    );

    const unsubSurveyCriteria = subscribeToSurveyCriteria(
      user.uid,
      (items) => setSurveyCriteria(items),
      (err) => setFatalError(err)
    );

    const unsubGeneralTopics = subscribeToGeneralSurveyTopics(
      user.uid,
      (items) => setGeneralSurveyTopics(items),
      (err) => setFatalError(err)
    );

    const unsubCategories = subscribeToEvaluationCategories(
      user.uid,
      (items) => {
        setEvaluationCategories(items);
        setActiveEvaluationCategories(items);
      },
      (err) => setFatalError(err)
    );

    const unsubAnnouncements = subscribeToAnnouncements(
      (items) => {
        setAnnouncements(items);
        const latest = items.find((item) => item.active);
        if (latest) {
          let lastNotified = '';
          try {
            lastNotified = window.localStorage.getItem(LAST_NOTIFIED_ANNOUNCEMENT_KEY) || '';
          } catch {
            lastNotified = '';
          }

          const createdSec =
            (latest.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
          const isRecent =
            createdSec === 0 || Date.now() / 1000 - createdSec <= 600;
          const shouldAlert =
            latest.id !== lastNotified &&
            (announcementsInitializedRef.current || isRecent);

          if (shouldAlert) {
            try {
              window.localStorage.setItem(LAST_NOTIFIED_ANNOUNCEMENT_KEY, latest.id);
            } catch {
              // ignore storage errors
            }

            triggerLiveNotification({
              title: latest.title,
              message: latest.body,
              kind: latest.priority === 'urgent' ? 'urgent' : 'admin',
            });

            const nativeBridge = (window as GizaNativeBridgeWindow).GizaNativeNotifications;
            if (nativeBridge && typeof nativeBridge.notifyAdminMessage === 'function') {
              try {
                nativeBridge.notifyAdminMessage(latest.id, latest.title, latest.body);
              } catch {
                // ignore bridge invocation error
              }
            } else if (notifyDesktop(latest.title, latest.body)) {
              // Native Windows 10/11 OS notification delivered via Electron tray/main process
            } else if (
              !isNativeMobileApp() &&
              typeof window !== 'undefined' &&
              'Notification' in window &&
              Notification.permission === 'granted'
            ) {
              try {
                new Notification(latest.title, {
                  body: latest.body,
                  icon: `${import.meta.env.BASE_URL}giza-logo.png`,
                });
              } catch {
                // ignore browser notification restrictions
              }
            }
          } else if (!lastNotified) {
            try {
              window.localStorage.setItem(LAST_NOTIFIED_ANNOUNCEMENT_KEY, latest.id);
            } catch {
              // ignore storage errors
            }
          }
        }
        announcementsInitializedRef.current = true;

        // Sync fresh Firebase ID token + seen announcement IDs into native Android closed-app checker
        const nativeBridge = (window as GizaNativeBridgeWindow).GizaNativeNotifications;
        if (nativeBridge && typeof nativeBridge.syncAuthAndSeen === 'function') {
          const allIdsJson = JSON.stringify(items.map((item) => item.id));
          void user
            .getIdToken()
            .then((token) => {
              nativeBridge.syncAuthAndSeen?.(token, allIdsJson);
            })
            .catch(() => {
              nativeBridge.syncAuthAndSeen?.('', allIdsJson);
            });
        }
      },
      (err) => {
        console.error('Announcements subscription error:', err);
      }
    );

    return () => {
      unsubEvals();
      unsubLogs();
      unsubRoster();
      unsubSurveyQuestions();
      unsubSurveyCriteria();
      unsubGeneralTopics();
      unsubCategories();
      unsubAnnouncements();
    };
  }, [authReady, user]);

  // Executive KPI Calculations (Live Firestore metrics + Dynamic Active Criteria)
  const kpis = useMemo(() => {
    const total = evaluations.length;
    const avgPerformance =
      total > 0
        ? Math.round(evaluations.reduce((s, e) => s + e.performanceScore, 0) / total)
        : 0;

    const activeCols = filterAcademicCriteriaColumns(resolveTableCriteriaColumns(surveyCriteria));
    const featuredCriterion =
      activeCols.find((c) => c.scoreBucket === 'students') ??
      activeCols.find((c) => !c.isDefaultFallback) ??
      activeCols[1] ??
      activeCols[0] ??
      null;
    const academicOnlyEvals = evaluations.filter(
      (e) => e.academicCategory !== GENERAL_TOPIC_CATEGORY
    );
    const featuredStats = featuredCriterion
      ? computeAverageForCriterion(
          academicOnlyEvals.length > 0 ? academicOnlyEvals : evaluations,
          featuredCriterion
        )
      : { average: 0, count: 0 };

    const uniqueFaculty = new Set(
      evaluations.filter((e) => e.academicCategory === 'faculty').map((e) => e.facultyName)
    ).size;
    const uniqueAssistants = new Set(
      evaluations.filter((e) => e.academicCategory === 'assistant').map((e) => e.facultyName)
    ).size;
    const uniqueGeneralTopics = new Set(
      evaluations
        .filter((e) => e.academicCategory === GENERAL_TOPIC_CATEGORY)
        .map((e) => e.facultyName)
    ).size;
    const uniqueCustom = new Set(
      evaluations
        .filter((e) => !isBuiltInAcademicCategory(e.academicCategory))
        .map((e) => `${e.academicCategory}::${e.facultyName}`)
    ).size;

    return {
      total,
      avgPerformance,
      featuredCriterionLabel: featuredCriterion?.label ?? 'معيار التقييم',
      featuredCriterionAvg: featuredStats.average,
      featuredCriterionCount: featuredStats.count,
      uniqueFaculty,
      uniqueAssistants,
      uniqueGeneralTopics,
      uniqueCustom,
      uniqueTotal: uniqueFaculty + uniqueAssistants + uniqueCustom,
    };
  }, [evaluations, surveyCriteria]);

  const handleSignOut = async () => {
    await signOutUser();
  };

  const handleSaveExtractedEvaluations = async (
    items: EvaluationDraftInput[],
    meta: { transcript: string; assistantReply: string; inputMode: 'voice' | 'text' }
  ) => {
    if (!user) return;
    for (const item of items) {
      await createEvaluationRecord(user.uid, item);
    }
    await createVoiceLog(
      user.uid,
      meta.transcript,
      meta.assistantReply,
      items.length,
      meta.inputMode
    );
    if (items.length > 0) {
      showToast(`تم تسجيل وحفظ ${items.length} تقييم جديد في قاعدة بيانات وحدة الجودة بنجاح.`);
    }
  };

  const handleManualSubmit = async (data: EvaluationDraftInput, editingId?: string) => {
    if (!user) return;
    if (editingId) {
      await updateEvaluationRecord(editingId, data);
      showToast('تم تحديث بيانات التقييم بنجاح.');
    } else {
      await createEvaluationRecord(user.uid, data);
      showToast('تم اعتماد وإضافة التقييم الجديد إلى السجل.');
    }
  };

  const handleArchiveRecord = async (id: string) => {
    await archiveEvaluationRecord(id);
    showToast('تم اعتماد وإغلاق السجل نهائياً.');
  };

  const handleDeleteRecord = async (id: string) => {
    await deleteEvaluationRecord(id);
    showToast('تم حذف سجل التقييم.');
  };

  const handleAddRosterMember = async (input: SurveyRosterDraftInput) => {
    if (!user) return;
    await createSurveyRosterMember(user.uid, input);
  };

  const handleUpdateRosterMember = async (id: string, input: SurveyRosterDraftInput) => {
    await updateSurveyRosterMember(id, input);
  };

  const handleDeleteRosterMember = async (id: string) => {
    await deleteSurveyRosterMember(id);
    showToast('تم حذف العضو من جدول مكالمة التقييم.');
  };

  const handleAddSurveyQuestion = async (input: SurveyQuestionDraftInput) => {
    if (!user) return;
    await createSurveyQuestion(user.uid, input);
  };

  const handleUpdateSurveyQuestion = async (id: string, input: SurveyQuestionDraftInput) => {
    await updateSurveyQuestion(id, input);
  };

  const handleDeleteSurveyQuestion = async (id: string) => {
    await deleteSurveyQuestion(id);
    showToast('تم حذف السؤال من جدول المكالمة.');
  };

  const handleAddSurveyCriterion = async (input: SurveyCriterionDraftInput) => {
    if (!user) return;
    await createSurveyCriterion(user.uid, input);
  };

  const handleUpdateSurveyCriterion = async (id: string, input: SurveyCriterionDraftInput) => {
    await updateSurveyCriterion(id, input);
  };

  const handleDeleteSurveyCriterion = async (id: string) => {
    await deleteSurveyCriterion(id);
    showToast('تم حذف معيار التقييم.');
  };

  const handleAddGeneralTopic = async (input: GeneralSurveyTopicDraftInput) => {
    if (!user) return;
    await createGeneralSurveyTopic(user.uid, input);
  };

  const handleUpdateGeneralTopic = async (id: string, input: GeneralSurveyTopicDraftInput) => {
    await updateGeneralSurveyTopic(id, input);
  };

  const handleDeleteGeneralTopic = async (id: string) => {
    await deleteGeneralSurveyTopic(id);
    showToast('تم حذف البند من مكالمة التقييم العام.');
  };

  const handleAddEvaluationCategory = async (input: EvaluationCategoryDraftInput) => {
    if (!user) return;
    const newId = await createEvaluationCategory(user.uid, input);
    return newId;
  };

  const handleUpdateEvaluationCategory = async (
    id: string,
    input: EvaluationCategoryDraftInput
  ) => {
    await updateEvaluationCategory(id, input);
  };

  const handleDeleteEvaluationCategory = async (id: string) => {
    await deleteEvaluationCategory(id);
    if (activeTab === `cat:${id}`) {
      setActiveTab('categories');
    }
    showToast('تم حذف فئة التقييم المخصصة.');
  };

  const openNewEvaluationModal = (category?: AcademicCategory) => {
    const resolvedCategory: AcademicCategory =
      category ??
      (activeTab === 'assistants'
        ? 'assistant'
        : activeTab === 'general_topics'
          ? GENERAL_TOPIC_CATEGORY
          : activeTab.startsWith('cat:')
            ? activeTab.slice(4)
            : 'faculty');
    setDefaultModalCategory(resolvedCategory);
    setEditingRecord(null);
    setModalOpen(true);
  };

  const handleSeedSamples = async () => {
    if (!user) return;
    await seedSampleEvaluations(user.uid);
    showToast('تمت إضافة 5 نماذج تقييم تجريبية لمعهد الجيزة في قاعدة بيانات Firebase.');
  };

  const handlePrintReport = (
    records: PerformanceEvaluation[],
    filterDesc: string,
    scope?: ReportTableScope
  ) => {
    const resolvedScope: ReportTableScope =
      scope ??
      (records.length > 0 && records.every((r) => r.academicCategory === GENERAL_TOPIC_CATEGORY)
        ? 'general'
        : 'academic');
    setPrintState({ records, filterDesc, scope: resolvedScope });
  };

  const handleExportBackup = () => {
    if (evaluations.length === 0) {
      showToast('لا توجد تقييمات مسجلة حالياً لإنشاء نسخة احتياطية.');
      return;
    }
    const exporter =
      user?.displayName || user?.email?.split('@')[0] || 'مسؤول وحدة الجودة';
    downloadEvaluationsBackupJson(evaluations, exporter);
    showToast(`تم تنزيل نسخة احتياطية مؤمّنة (${evaluations.length} تقييم) بصيغة JSON.`);
  };

  const handleRestoreBackupFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setRestoringBackup(true);
    try {
      const text = await file.text();
      const parsed = parseAndValidateBackupJson(text, evaluations);
      if (!parsed.ok) {
        showToast(parsed.error);
        return;
      }

      if (parsed.recordsToImport.length === 0) {
        showToast('جميع السجلات في هذه النسخة الاحتياطية موجودة بالفعل.');
        return;
      }

      if (user) {
        for (const item of parsed.recordsToImport) {
          await createEvaluationRecord(user.uid, item);
        }
      }

      const skippedNote =
        parsed.skippedDuplicates > 0
          ? ` (تم تجاوز ${parsed.skippedDuplicates} سجل مكرر)`
          : '';
      showToast(`تمت استعادة ${parsed.recordsToImport.length} تقييم بنجاح${skippedNote}.`);
    } catch {
      showToast('تعذر استعادة النسخة الاحتياطية. يُرجى التأكد من سلامة الملف والمحاولة مجدداً.');
    } finally {
      setRestoringBackup(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen glass-canvas flex flex-col items-center justify-center gap-4">
        <div className="glass-panel rounded-[26px] p-8 flex flex-col items-center gap-4">
          <InstituteCrest size={64} />
          <p className="text-sm font-bold text-[#064E3B]">
            جارٍ تهيئة منظومة وحدة ضمان الجودة...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <UpdateNotifier floating onNotify={showToast} />
        <CustomNotificationOverlay
          notification={liveNotification}
          prefs={notificationPrefs}
          onDismiss={() => setLiveNotification(null)}
        />
        <AuthGate />
      </>
    );
  }

  const isAdmin = isAdminUser(user);

  const dismissAnnouncement = (id: string) => {
    setDismissedAnnouncementIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id].slice(-50);
      try {
        window.localStorage.setItem(DISMISSED_ANNOUNCEMENTS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const markAllAnnouncementsRead = () => {
    const allIds = announcements.map((a) => a.id);
    setDismissedAnnouncementIds(allIds);
    try {
      window.localStorage.setItem(DISMISSED_ANNOUNCEMENTS_KEY, JSON.stringify(allIds));
    } catch {
      // ignore storage errors
    }
  };

  const unreadAnnouncementsCount = announcements.filter(
    (item) => item.active && !dismissedAnnouncementIds.includes(item.id)
  ).length;

  const customCategoryNavItems = evaluationCategories.map((cat) => {
    const uniqueCount = new Set(
      evaluations.filter((e) => e.academicCategory === cat.id).map((e) => e.facultyName)
    ).size;
    return {
      id: `cat:${cat.id}` as WorkspaceTab,
      label: cat.name,
      subtitle: `${uniqueCount} ${cat.itemLabel || 'عنصر'} مقيّم`,
      icon: Tag,
    };
  });

  const navItems: Array<{
    id: WorkspaceTab;
    label: string;
    subtitle: string;
    icon: typeof Mic;
  }> = [
    {
      id: 'voice',
      label: 'المساعد الصوتي الذكي',
      subtitle: 'استطلاع الرأي والإملاء الفوري',
      icon: Mic,
    },
    {
      id: 'matrix',
      label: 'مصفوفة وجدول إكسيل',
      subtitle: 'التقارير والتصدير والطباعة',
      icon: FileSpreadsheet,
    },
    {
      id: 'faculty',
      label: 'أعضاء هيئة التدريس',
      subtitle: `${kpis.uniqueFaculty} عضو مقيّم`,
      icon: GraduationCap,
    },
    {
      id: 'assistants',
      label: 'أعضاء الهيئة المعاونة',
      subtitle: `${kpis.uniqueAssistants} عضو مقيّم`,
      icon: Users,
    },
    {
      id: 'general_topics',
      label: 'تقييمات أخرى (غير الدكاترة)',
      subtitle:
        kpis.uniqueGeneralTopics > 0
          ? `${kpis.uniqueGeneralTopics} بند مقيّم في الجدول`
          : 'جدول المقررات والبنود العامة',
      icon: ClipboardList,
    },
    ...customCategoryNavItems,
    {
      id: 'categories',
      label: 'فئات التقييم المخصصة',
      subtitle:
        evaluationCategories.length > 0
          ? `${evaluationCategories.length} فئة إضافية مفعّلة`
          : 'أضف فئات غير التدريس',
      icon: Layers,
    },
    {
      id: 'notifications',
      label: 'تخصيص الإشعارات والنغمات',
      subtitle: getRingtoneLabel(notificationPrefs),
      icon: BellRing,
    },
    {
      id: 'motion',
      label: 'الحركات والافكتات البصرية',
      subtitle: motionPrefs.enabled
        ? getPageTransitionLabel(motionPrefs.pageTransition)
        : 'متوقفة حالياً',
      icon: Sparkles,
    },
    ...(isAdmin
      ? [
          {
            id: 'broadcast' as WorkspaceTab,
            label: 'إرسال إشعارات للمستخدمين',
            subtitle: 'لوحة المسؤول فقط',
            icon: Megaphone,
          },
        ]
      : []),
  ];

  const activeCustomCategory = activeTab.startsWith('cat:')
    ? evaluationCategories.find((c) => `cat:${c.id}` === activeTab) ?? null
    : null;

  const safeActiveTab: WorkspaceTab =
    activeTab === 'broadcast' && !isAdmin
      ? 'voice'
      : activeTab.startsWith('cat:') && !activeCustomCategory
        ? 'categories'
        : activeTab;
  const activeNavMeta = navItems.find((n) => n.id === safeActiveTab) ?? navItems[0];
  const displayName =
    user.displayName || user.email?.split('@')[0] || 'مسؤول وحدة الجودة';

  const resolvedTabTransition = motionPrefs.enabled
    ? resolveTransitionForStep(motionPrefs.pageTransition, transitionStep)
    : 'none';
  const activeTabTransitionClass = getPageTransitionClassName(resolvedTabTransition);
  const activeTabDurationMs = Math.round(getMotionDurationSec(motionPrefs.speed) * 1000);

  return (
    <>
      <div className="min-h-screen glass-canvas flex no-print relative">
        {/* Global GPU-Composited Ambient Circles, Tap Ripple & Transition Halo */}
        <MotionEffectsLayer prefs={motionPrefs} transitionPulseKey={transitionStep} />

        {/* Mobile Backdrop */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-30 bg-[#042F24]/50 lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}

        {/* Floating Royal Emerald Sidebar Rail */}
        <aside
          className={`fixed lg:sticky top-0 lg:top-4 right-0 z-40 h-[100dvh] lg:h-[calc(100vh-2rem)] lg:my-4 lg:mr-4 w-[min(86vw,304px)] lg:w-[278px] shrink-0 glass-sidebar-emerald lg:rounded-[26px] text-white flex flex-col overflow-hidden transition-transform duration-150 ease-out lg:translate-x-0 ${
            mobileMenuOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'
          }`}
        >
          {/* Fixed Brand Header */}
          <div className="shrink-0 px-4 pb-3.5 border-b border-white/14 flex items-center justify-between gap-2 pt-[max(1rem,calc(env(safe-area-inset-top)+0.45rem))]">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <InstituteCrest size={40} />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold text-[#F3DC9B] truncate">
                  معهد الجيزة العالي
                </p>
                <h1 className="text-[13px] sm:text-sm font-extrabold text-white leading-snug">
                  وحدة ضمان الجودة
                </h1>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="إغلاق القائمة"
              className="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-white/85 hover:bg-white/12 shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable Navigation + User Footer (guarantees zero bottom clipping on any Android phone/font size) */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain flex flex-col justify-between">
            {/* Navigation Links */}
            <nav className="p-3 space-y-1.5" aria-label="التنقل الرئيسي">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = safeActiveTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      switchTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-2xl text-right transition-colors duration-150 cursor-pointer ${
                      active
                        ? 'bg-white/18 text-white ring-1 ring-[#F3DC9B]/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.34)]'
                        : 'text-white/82 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <GlassIcon variant={active ? 'gold' : 'emerald'} size="sm">
                      <Icon className="w-4 h-4" />
                    </GlassIcon>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-extrabold leading-snug">{item.label}</div>
                      <div
                        className={`text-[11px] truncate mt-0.5 ${
                          active ? 'text-[#F3DC9B]' : 'text-white/65'
                        }`}
                      >
                        {item.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </nav>

            {/* Authenticated User Footer */}
            <div className="p-3.5 pb-[max(1.25rem,calc(env(safe-area-inset-bottom)+1rem))] border-t border-white/16 bg-[#032D22]/85">
              <div className="flex items-center gap-2.5 mb-3">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-full object-cover ring-2 ring-[#F1D78C]/75 shrink-0"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#F1D78C] to-[#C69834] text-[#042F24] flex items-center justify-center text-sm font-extrabold shrink-0">
                    {displayName.slice(0, 1)}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-extrabold text-white truncate">{displayName}</p>
                  <p className="text-[11px] text-[#F3DC9B]/90 truncate">{user.email}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 mb-2">
                <button
                  type="button"
                  onClick={handleExportBackup}
                  disabled={evaluations.length === 0}
                  className="flex items-center justify-center gap-1 px-2 py-2 rounded-xl bg-white/10 hover:bg-white/18 disabled:opacity-45 border border-white/16 text-white text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer"
                  title="تنزيل نسخة احتياطية JSON بملف محمي برمز تحقق"
                >
                  <Download className="w-3.5 h-3.5 text-[#F3DC9B] shrink-0" />
                  <span>نسخ احتياطي</span>
                </button>
                <button
                  type="button"
                  onClick={() => backupFileInputRef.current?.click()}
                  disabled={restoringBackup}
                  className="flex items-center justify-center gap-1 px-2 py-2 rounded-xl bg-white/10 hover:bg-white/18 disabled:opacity-45 border border-white/16 text-white text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer"
                  title="استعادة نسخة احتياطية JSON مع التحقق التلقائي من السلامة"
                >
                  <Upload className="w-3.5 h-3.5 text-[#F3DC9B] shrink-0" />
                  <span>{restoringBackup ? 'استعادة...' : 'استعادة'}</span>
                </button>
                <input
                  ref={backupFileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => void handleRestoreBackupFile(e)}
                  className="hidden"
                  aria-label="استعادة ملف نسخة احتياطية JSON"
                />
              </div>
              <PWAInstallButton variant="sidebar" onNotify={showToast} />
              <SidebarUpdateCheckButton onNotify={showToast} />
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/18 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 text-[#F3DC9B]" />
                <span>تسجيل الخروج</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Main Frosted Glass Workspace Viewport */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Clean Frosted White Glass Top Header */}
          <header className="sticky top-0 z-20 glass-header px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4 pt-[env(safe-area-inset-top)] min-h-14 sm:min-h-16 overflow-x-clip">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="فتح القائمة"
                className="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#064E3B] hover:bg-[#ECFDF5] shrink-0 cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
                <span className="text-[#547166] hidden sm:inline whitespace-nowrap">
                  وحدة ضمان الجودة
                </span>
                <span className="text-[#C8A24A] hidden sm:inline">/</span>
                <span className="font-extrabold text-[#064E3B] truncate">
                  {activeNavMeta.label}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Direct Windows / Mobile PWA Install Button (hidden when already installed) */}
              <PWAInstallButton variant="header" onNotify={showToast} />

              {/* Always-visible Installed App Version Box */}
              <HeaderVersionBox />

              {/* Official Announcements Inbox Button */}
              <button
                type="button"
                onClick={() => setAnnouncementsModalOpen(true)}
                aria-label="عرض إشعارات الإدارة"
                title="إشعارات ورسائل الإدارة"
                className="btn-frost-glass relative min-w-[36px] min-h-[36px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center p-1.5 sm:p-2 rounded-xl cursor-pointer shrink-0"
              >
                <Bell className="w-4 h-4" />
                {unreadAnnouncementsCount > 0 && (
                  <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-extrabold font-tabular flex items-center justify-center shadow-xs">
                    {unreadAnnouncementsCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (activeTab === 'general_topics') {
                    const generalOnly = evaluations.filter(
                      (e) => e.academicCategory === GENERAL_TOPIC_CATEGORY
                    );
                    handlePrintReport(
                      generalOnly,
                      'جدول التقييمات الأخرى (غير الدكاترة والمعيدين)',
                      'general'
                    );
                  } else {
                    const academicOnly = evaluations.filter(
                      (e) => e.academicCategory !== GENERAL_TOPIC_CATEGORY
                    );
                    handlePrintReport(
                      academicOnly,
                      'جدول تقييم أداء أعضاء هيئة التدريس والهيئة المعاونة',
                      'academic'
                    );
                  }
                }}
                disabled={evaluations.length === 0}
                className="btn-frost-glass hidden md:inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-4 h-4 text-[#065F46]" />
                <span>طباعة التقرير</span>
              </button>

              <button
                type="button"
                onClick={() => openNewEvaluationModal()}
                className="btn-gold-glass inline-flex items-center justify-center gap-1 sm:gap-2 px-2.5 sm:px-4 py-1.5 sm:py-2 min-h-[36px] sm:min-h-[40px] rounded-xl text-[11px] sm:text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ClipboardCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#042F24] shrink-0" />
                <span className="hidden min-[380px]:inline">تقييم جديد</span>
                <span className="min-[380px]:hidden">تقييم</span>
              </button>
            </div>
          </header>

          {/* Live Customized Notification Overlay */}
          <CustomNotificationOverlay
            notification={liveNotification}
            prefs={notificationPrefs}
            onDismiss={() => setLiveNotification(null)}
          />

          {/* Main Airy Content Container */}
          <main className="flex-1 p-3.5 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto space-y-5 sm:space-y-7">
            {/* Automatic In-App APK Update Notification Banner */}
            <UpdateNotifier onNotify={showToast} />

            {/* Live Admin Broadcast Banner for All Users */}
            <AnnouncementsBanner
              announcements={announcements}
              dismissedIds={dismissedAnnouncementIds}
              onDismiss={dismissAnnouncement}
              onOpenAll={() => setAnnouncementsModalOpen(true)}
              notificationPrefs={notificationPrefs}
            />

            {/* 4-Column Translucent Glass Executive KPI Summary Strip (2x2 balanced on phones) */}
            <section
              aria-label="مؤشرات الأداء الرئيسية"
              className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-5 relative z-10"
            >
              <div
                className={`glass-kpi-card rounded-[20px] sm:rounded-[24px] p-3.5 sm:p-5 flex items-start sm:items-center justify-between gap-2 sm:gap-4 min-w-0 ${
                  motionPrefs.enabled && motionPrefs.cardEntrance
                    ? 'motion-kpi-enter motion-card-interactive'
                    : ''
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] sm:text-xs font-bold text-[#3F5D52] truncate">
                    إجمالي التقييمات
                  </p>
                  <p className="text-xl sm:text-[1.75rem] font-extrabold font-tabular text-[#042F24] mt-1 leading-tight">
                    {kpis.total}
                  </p>
                  <p className="text-[10px] sm:text-[11px] text-[#527065] mt-1 truncate">
                    محفوظة سحابياً
                  </p>
                </div>
                <div className="hidden min-[380px]:block shrink-0">
                  <GlassIcon variant="emerald-mist" size="sm">
                    <ClipboardCheck className="w-4 h-4 sm:w-5 sm:h-5" />
                  </GlassIcon>
                </div>
              </div>

              <div
                className={`glass-kpi-card rounded-[20px] sm:rounded-[24px] p-3.5 sm:p-5 flex items-start sm:items-center justify-between gap-2 sm:gap-4 min-w-0 ${
                  motionPrefs.enabled && motionPrefs.cardEntrance
                    ? 'motion-kpi-enter motion-kpi-delay-1 motion-card-interactive'
                    : ''
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] sm:text-xs font-bold text-[#3F5D52] truncate">
                    متوسط الأداء
                  </p>
                  <p className="text-xl sm:text-[1.75rem] font-extrabold text-[#065F46] mt-1 leading-tight truncate">
                    {kpis.total > 0 ? getQualitativePresetForScore(kpis.avgPerformance).label : '—'}
                  </p>
                  <p className="text-[10px] sm:text-[11px] text-[#527065] mt-1 font-tabular truncate">
                    {kpis.total > 0 ? `مؤشر ${kpis.avgPerformance}%` : 'بانتظار تقييم'}
                  </p>
                </div>
                <div className="hidden min-[380px]:block shrink-0">
                  <GlassIcon variant="emerald-mist" size="sm">
                    <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5" />
                  </GlassIcon>
                </div>
              </div>

              <div
                className={`glass-kpi-card rounded-[20px] sm:rounded-[24px] p-3.5 sm:p-5 flex items-start sm:items-center justify-between gap-2 sm:gap-4 min-w-0 ${
                  motionPrefs.enabled && motionPrefs.cardEntrance
                    ? 'motion-kpi-enter motion-kpi-delay-2 motion-card-interactive'
                    : ''
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] sm:text-xs font-bold text-[#3F5D52] truncate">
                    متوسط {kpis.featuredCriterionLabel}
                  </p>
                  <p className="text-xl sm:text-[1.75rem] font-extrabold text-[#9A7520] mt-1 leading-tight truncate">
                    {kpis.featuredCriterionCount > 0
                      ? getQualitativePresetForScore(kpis.featuredCriterionAvg).label
                      : '—'}
                  </p>
                  <p className="text-[10px] sm:text-[11px] text-[#527065] mt-1 font-tabular truncate">
                    {kpis.featuredCriterionCount > 0
                      ? `مؤشر ${kpis.featuredCriterionAvg}%`
                      : 'بانتظار تقييم'}
                  </p>
                </div>
                <div className="hidden min-[380px]:block shrink-0">
                  <GlassIcon variant="gold-mist" size="sm">
                    <Award className="w-4 h-4 sm:w-5 sm:h-5" />
                  </GlassIcon>
                </div>
              </div>

              <div
                className={`glass-kpi-card rounded-[20px] sm:rounded-[24px] p-3.5 sm:p-5 flex items-start sm:items-center justify-between gap-2 sm:gap-4 min-w-0 ${
                  motionPrefs.enabled && motionPrefs.cardEntrance
                    ? 'motion-kpi-enter motion-kpi-delay-3 motion-card-interactive'
                    : ''
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] sm:text-xs font-bold text-[#3F5D52] truncate">
                    {kpis.uniqueCustom > 0 ? 'العناصر والأعضاء المقيّمون' : 'الأعضاء المقيّمون'}
                  </p>
                  <p className="text-xl sm:text-[1.75rem] font-extrabold font-tabular text-[#042F24] mt-1 leading-tight">
                    {kpis.uniqueTotal}
                  </p>
                  <p className="text-[10px] sm:text-[11px] text-[#527065] mt-1 truncate">
                    {kpis.uniqueFaculty} تدريس · {kpis.uniqueAssistants} معاونة
                    {kpis.uniqueCustom > 0 ? ` · ${kpis.uniqueCustom} أخرى` : ''}
                  </p>
                </div>
                <div className="hidden min-[380px]:block shrink-0">
                  <GlassIcon variant="crystal" size="sm">
                    <Users className="w-4 h-4 sm:w-5 sm:h-5" />
                  </GlassIcon>
                </div>
              </div>
            </section>

            {/* Dynamic Workspace View with Zero-Delay Pure-CSS GPU Transitions */}
            <div
              key={safeActiveTab}
              style={{ '--page-motion-duration': `${activeTabDurationMs}ms` } as CSSProperties}
              className={`relative z-10 ${activeTabTransitionClass}`}
            >
            {safeActiveTab === 'voice' && (
              <div className="space-y-5 sm:space-y-7">
                <VoiceAssistantStudio
                  evaluations={evaluations}
                  voiceLogs={voiceLogs}
                  surveyRoster={surveyRoster}
                  surveyQuestions={surveyQuestions}
                  surveyCriteria={surveyCriteria}
                  generalSurveyTopics={generalSurveyTopics}
                  evaluationCategories={evaluationCategories}
                  initialSurveyCallMode={preferredSurveyMode}
                  onSaveExtractedEvaluations={handleSaveExtractedEvaluations}
                  onAddRosterMember={handleAddRosterMember}
                  onUpdateRosterMember={handleUpdateRosterMember}
                  onDeleteRosterMember={handleDeleteRosterMember}
                  onAddSurveyQuestion={handleAddSurveyQuestion}
                  onUpdateSurveyQuestion={handleUpdateSurveyQuestion}
                  onDeleteSurveyQuestion={handleDeleteSurveyQuestion}
                  onAddSurveyCriterion={handleAddSurveyCriterion}
                  onUpdateSurveyCriterion={handleUpdateSurveyCriterion}
                  onDeleteSurveyCriterion={handleDeleteSurveyCriterion}
                  onAddGeneralTopic={handleAddGeneralTopic}
                  onUpdateGeneralTopic={handleUpdateGeneralTopic}
                  onDeleteGeneralTopic={handleDeleteGeneralTopic}
                  onOpenGeneralTable={() => setActiveTab('general_topics')}
                  onPrintReport={handlePrintReport}
                />
                <div className="perf-section">
                  <EvaluationMatrixView
                    evaluations={evaluations}
                    surveyCriteria={surveyCriteria}
                    evaluationCategories={evaluationCategories}
                    loading={dataLoading}
                    forcedCategory="all"
                    viewMode={matrixViewMode}
                    onViewModeChange={setMatrixViewMode}
                    onAddManual={() => openNewEvaluationModal('faculty')}
                    onEditRecord={(rec) => {
                      setEditingRecord(rec);
                      setModalOpen(true);
                    }}
                    onArchiveRecord={handleArchiveRecord}
                    onDeleteRecord={handleDeleteRecord}
                    onSeedSamples={handleSeedSamples}
                    onGoToVoice={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                    onPrintReport={handlePrintReport}
                    onNotify={showToast}
                  />
                </div>
              </div>
            )}

            {safeActiveTab === 'matrix' && (
              <EvaluationMatrixView
                evaluations={evaluations}
                surveyCriteria={surveyCriteria}
                evaluationCategories={evaluationCategories}
                loading={dataLoading}
                forcedCategory="all"
                viewMode={matrixViewMode}
                onViewModeChange={setMatrixViewMode}
                onAddManual={() => openNewEvaluationModal('faculty')}
                onEditRecord={(rec) => {
                  setEditingRecord(rec);
                  setModalOpen(true);
                }}
                onArchiveRecord={handleArchiveRecord}
                onDeleteRecord={handleDeleteRecord}
                onSeedSamples={handleSeedSamples}
                onGoToVoice={() => setActiveTab('voice')}
                onPrintReport={handlePrintReport}
                onNotify={showToast}
              />
            )}

            {safeActiveTab === 'faculty' && (
              <EvaluationMatrixView
                evaluations={evaluations}
                surveyCriteria={surveyCriteria}
                evaluationCategories={evaluationCategories}
                loading={dataLoading}
                forcedCategory="faculty"
                viewMode={matrixViewMode}
                onViewModeChange={setMatrixViewMode}
                onAddManual={() => openNewEvaluationModal('faculty')}
                onEditRecord={(rec) => {
                  setEditingRecord(rec);
                  setModalOpen(true);
                }}
                onArchiveRecord={handleArchiveRecord}
                onDeleteRecord={handleDeleteRecord}
                onSeedSamples={handleSeedSamples}
                onGoToVoice={() => setActiveTab('voice')}
                onPrintReport={handlePrintReport}
                onNotify={showToast}
              />
            )}

            {safeActiveTab === 'assistants' && (
              <EvaluationMatrixView
                evaluations={evaluations}
                surveyCriteria={surveyCriteria}
                evaluationCategories={evaluationCategories}
                loading={dataLoading}
                forcedCategory="assistant"
                viewMode={matrixViewMode}
                onViewModeChange={setMatrixViewMode}
                onAddManual={() => openNewEvaluationModal('assistant')}
                onEditRecord={(rec) => {
                  setEditingRecord(rec);
                  setModalOpen(true);
                }}
                onArchiveRecord={handleArchiveRecord}
                onDeleteRecord={handleDeleteRecord}
                onSeedSamples={handleSeedSamples}
                onGoToVoice={() => setActiveTab('voice')}
                onPrintReport={handlePrintReport}
                onNotify={showToast}
              />
            )}

            <Suspense
              fallback={
                <div className="glass-panel rounded-[24px] p-10 text-center text-sm font-bold text-[#064E3B]">
                  جارٍ تحميل القسم...
                </div>
              }
            >
            {safeActiveTab === 'general_topics' && (
              <GeneralTopicsTableView
                evaluations={evaluations}
                configuredTopics={generalSurveyTopics}
                loading={dataLoading}
                onStartGeneralCall={() => {
                  setPreferredSurveyMode('general');
                  setActiveTab('voice');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onAddManual={() => openNewEvaluationModal(GENERAL_TOPIC_CATEGORY)}
                onEditRecord={(rec) => {
                  setEditingRecord(rec);
                  setModalOpen(true);
                }}
                onArchiveRecord={handleArchiveRecord}
                onDeleteRecord={handleDeleteRecord}
                onPrintReport={handlePrintReport}
                onNotify={showToast}
              />
            )}

            {safeActiveTab === 'categories' && (
              <EvaluationCategoriesManager
                categories={evaluationCategories}
                evaluations={evaluations}
                onAddCategory={handleAddEvaluationCategory}
                onUpdateCategory={handleUpdateEvaluationCategory}
                onDeleteCategory={handleDeleteEvaluationCategory}
                onOpenCategoryEvaluations={(catId) => setActiveTab(`cat:${catId}`)}
                onAddEvaluationInCategory={(catId) => openNewEvaluationModal(catId)}
                onNotify={showToast}
              />
            )}

            {safeActiveTab.startsWith('cat:') && activeCustomCategory && (
              <EvaluationMatrixView
                evaluations={evaluations}
                surveyCriteria={surveyCriteria}
                evaluationCategories={evaluationCategories}
                loading={dataLoading}
                forcedCategory={activeCustomCategory.id}
                viewMode={matrixViewMode}
                onViewModeChange={setMatrixViewMode}
                onAddManual={() => openNewEvaluationModal(activeCustomCategory.id)}
                onEditRecord={(rec) => {
                  setEditingRecord(rec);
                  setModalOpen(true);
                }}
                onArchiveRecord={handleArchiveRecord}
                onDeleteRecord={handleDeleteRecord}
                onSeedSamples={handleSeedSamples}
                onGoToVoice={() => setActiveTab('voice')}
                onPrintReport={handlePrintReport}
                onNotify={showToast}
              />
            )}

            {safeActiveTab === 'notifications' && (
              <NotificationStudioView
                prefs={notificationPrefs}
                onUpdatePrefs={handleUpdateNotificationPrefs}
                onTriggerTestNotification={handleTriggerTestNotification}
              />
            )}

            {safeActiveTab === 'motion' && (
              <MotionEffectsStudio
                prefs={motionPrefs}
                onUpdatePrefs={handleUpdateMotionPrefs}
                onReplaySampleNotification={(anim) => {
                  const nextNotif = {
                    ...notificationPrefs,
                    animation: anim,
                    visualEffect:
                      anim === 'circle_reveal' ? ('ripple_waves' as const) : ('pulse_circle' as const),
                  };
                  handleUpdateNotificationPrefs(nextNotif);
                  triggerLiveNotification({
                    title: 'معاينة الحركة والمؤثر البصري',
                    message: 'تم تطبيق الحركة المختارة بنجاح — جرّب التنقل بين الصفحات لمشاهدتها حية!',
                    kind: 'admin',
                    forceSound: true,
                  });
                }}
              />
            )}

            {safeActiveTab === 'broadcast' && isAdmin && (
              <AdminBroadcastPanel
                user={user}
                announcements={announcements}
                onNotify={showToast}
              />
            )}
            </Suspense>
            </div>
          </main>
        </div>
      </div>

      {/* Official Announcements History Modal — mounted only when open */}
      {announcementsModalOpen && (
        <Suspense fallback={null}>
          <AnnouncementsModal
            open={announcementsModalOpen}
            announcements={announcements}
            onClose={() => setAnnouncementsModalOpen(false)}
            onMarkAllRead={markAllAnnouncementsRead}
          />
        </Suspense>
      )}

      {/* Manual Add / Edit Modal — mounted only when open */}
      {modalOpen && (
        <Suspense fallback={null}>
          <EvaluationFormModal
            open={modalOpen}
            editingRecord={editingRecord}
            surveyCriteria={surveyCriteria}
            evaluationCategories={evaluationCategories}
            defaultCategory={defaultModalCategory}
            onQuickCreateCategory={handleAddEvaluationCategory}
            onClose={() => {
              setModalOpen(false);
              setEditingRecord(null);
            }}
            onSubmit={handleManualSubmit}
          />
        </Suspense>
      )}

      {/* Official Print Preview & Print-Ready Report — mounted only when open */}
      {printState !== null && (
        <Suspense fallback={null}>
          <PrintableReport
            open
            evaluations={printState.records}
            allEvaluations={evaluations}
            surveyCriteria={surveyCriteria}
            evaluationCategories={evaluationCategories}
            evaluatorName={displayName}
            initialViewMode={matrixViewMode}
            reportScope={printState.scope}
            filterDescription={printState.filterDesc}
            onClose={() => setPrintState(null)}
            onNotify={showToast}
          />
        </Suspense>
      )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <QualityPortalApp />
      <OfflineIndicator />
    </ErrorBoundary>
  );
}
