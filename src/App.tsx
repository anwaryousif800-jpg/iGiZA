import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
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
  CheckCircle2,
  Printer,
  BarChart3,
  Download,
  Upload,
  Bell,
  Megaphone,
} from 'lucide-react';
import {
  archiveEvaluationRecord,
  auth,
  createEvaluationRecord,
  createVoiceLog,
  deleteEvaluationRecord,
  ensureUserProfile,
  isAdminUser,
  seedSampleEvaluations,
  signOutUser,
  subscribeToAnnouncements,
  subscribeToEvaluations,
  subscribeToVoiceLogs,
  updateEvaluationRecord,
  type AdminAnnouncement,
} from './lib/firebase';
import { isNativeMobileApp } from './lib/apiConfig';
import { clearNativeDeviceUser } from './lib/localStore';
import {
  getQualitativePresetForScore,
  type EvaluationDraftInput,
  type PerformanceEvaluation,
  type VoiceInteractionLog,
} from './types/quality';
import { AuthGate } from './components/AuthGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GlassIcon, InstituteCrest } from './components/GlassIcon';
import { VoiceAssistantStudio } from './components/VoiceAssistantStudio';
import { EvaluationMatrixView } from './components/EvaluationMatrixView';
import { EvaluationFormModal } from './components/EvaluationFormModal';
import { PrintableReport } from './components/PrintableReport';
import { PerformanceChartsView } from './components/PerformanceChartsView';
import {
  HeaderVersionBox,
  SidebarUpdateCheckButton,
  UpdateNotifier,
} from './components/UpdateNotifier';
import {
  AdminBroadcastPanel,
  AnnouncementsBanner,
  AnnouncementsModal,
} from './components/AdminBroadcastCenter';
import {
  downloadEvaluationsBackupJson,
  parseAndValidateBackupJson,
} from './lib/backupRestore';

type WorkspaceTab = 'voice' | 'analytics' | 'matrix' | 'faculty' | 'assistants' | 'broadcast';

const DISMISSED_ANNOUNCEMENTS_KEY = 'giza_dismissed_announcements_v1';
const LAST_NOTIFIED_ANNOUNCEMENT_KEY = 'giza_last_notified_announcement_v1';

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
  const [announcements, setAnnouncements] = useState<AdminAnnouncement[]>([]);
  const [dismissedAnnouncementIds, setDismissedAnnouncementIds] = useState<string[]>(() =>
    loadDismissedAnnouncements()
  );
  const [announcementsModalOpen, setAnnouncementsModalOpen] = useState(false);
  const announcementsInitializedRef = useRef(false);
  const [dataLoading, setDataLoading] = useState(true);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('voice');
  const [matrixViewMode, setMatrixViewMode] = useState<'detailed' | 'matrix'>('detailed');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<PerformanceEvaluation | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const [restoringBackup, setRestoringBackup] = useState(false);
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);
  const [printState, setPrintState] = useState<{
    records: PerformanceEvaluation[];
    filterDesc: string;
  } | null>(null);

  // Throw Firestore permission errors cleanly into React ErrorBoundary
  if (fatalError) {
    throw fatalError;
  }

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((current) => (current === msg ? null : current));
    }, 4200);
  };

  useEffect(() => {
    // Clear any legacy local-only session so Google Firebase Auth is always required
    clearNativeDeviceUser();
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

            const nativeBridge = (window as GizaNativeBridgeWindow).GizaNativeNotifications;
            if (nativeBridge && typeof nativeBridge.notifyAdminMessage === 'function') {
              try {
                nativeBridge.notifyAdminMessage(latest.id, latest.title, latest.body);
              } catch {
                // ignore bridge invocation error
              }
            } else if (
              !isNativeMobileApp() &&
              typeof window !== 'undefined' &&
              'Notification' in window &&
              Notification.permission === 'granted'
            ) {
              try {
                new Notification(latest.title, {
                  body: latest.body,
                  icon: '/giza-logo.png',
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
      unsubAnnouncements();
    };
  }, [authReady, user]);

  // Executive KPI Calculations (Live Firestore metrics)
  const kpis = useMemo(() => {
    const total = evaluations.length;
    const avgPerformance =
      total > 0
        ? Math.round(evaluations.reduce((s, e) => s + e.performanceScore, 0) / total)
        : 0;
    const avgSatisfaction =
      total > 0
        ? Math.round(evaluations.reduce((s, e) => s + e.studentSatisfaction, 0) / total)
        : 0;
    const uniqueFaculty = new Set(
      evaluations.filter((e) => e.academicCategory === 'faculty').map((e) => e.facultyName)
    ).size;
    const uniqueAssistants = new Set(
      evaluations.filter((e) => e.academicCategory === 'assistant').map((e) => e.facultyName)
    ).size;

    return {
      total,
      avgPerformance,
      avgSatisfaction,
      uniqueFaculty,
      uniqueAssistants,
    };
  }, [evaluations]);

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

  const handleSeedSamples = async () => {
    if (!user) return;
    await seedSampleEvaluations(user.uid);
    showToast('تمت إضافة 5 نماذج تقييم تجريبية لمعهد الجيزة في قاعدة بيانات Firebase.');
  };

  const handlePrintReport = (records: PerformanceEvaluation[], filterDesc: string) => {
    setPrintState({ records, filterDesc });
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

  const navItems: Array<{
    id: WorkspaceTab;
    label: string;
    subtitle: string;
    icon: typeof Mic;
  }> = [
    {
      id: 'voice',
      label: 'المساعد الصوتي الذكي',
      subtitle: 'الإملاء والتسجيل التلقائي',
      icon: Mic,
    },
    {
      id: 'analytics',
      label: 'الرسوم البيانية والتحليلات',
      subtitle: 'مؤشرات الأداء ورضا الطلاب',
      icon: BarChart3,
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

  const safeActiveTab: WorkspaceTab =
    activeTab === 'broadcast' && !isAdmin ? 'voice' : activeTab;
  const activeNavMeta = navItems.find((n) => n.id === safeActiveTab) ?? navItems[0];
  const displayName =
    user.displayName || user.email?.split('@')[0] || 'مسؤول وحدة الجودة';

  return (
    <>
      <div className="min-h-screen glass-canvas flex no-print">
        {/* Mobile Backdrop */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-30 bg-[#042F24]/45 lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}

        {/* Floating Royal Emerald Sidebar Rail */}
        <aside
          className={`fixed lg:sticky top-0 lg:top-4 right-0 z-40 h-screen lg:h-[calc(100vh-2rem)] lg:my-4 lg:mr-4 w-[278px] shrink-0 glass-sidebar-emerald lg:rounded-[26px] text-white flex flex-col justify-between overflow-hidden transition-transform duration-150 ease-out lg:translate-x-0 ${
            mobileMenuOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'
          }`}
        >
          <div>
            {/* Brand Header */}
            <div className="px-5 pb-5 border-b border-white/14 flex items-center justify-between gap-2 pt-[max(1.25rem,calc(env(safe-area-inset-top)+0.5rem))]">
              <div className="flex items-center gap-3 min-w-0">
                <InstituteCrest size={44} />
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[#F3DC9B] truncate">
                    معهد الجيزة العالي
                  </p>
                  <h1 className="text-sm font-extrabold text-white leading-snug truncate">
                    وحدة ضمان الجودة
                  </h1>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="إغلاق القائمة"
                className="lg:hidden p-2 rounded-xl text-white/80 hover:bg-white/12 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Navigation Links */}
            <nav className="p-3.5 space-y-2" aria-label="التنقل الرئيسي">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = safeActiveTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl text-right transition-all duration-180 cursor-pointer ${
                      active
                        ? 'bg-white/16 text-white ring-1 ring-[#F1D78C]/55 shadow-[0_10px_22px_-12px_rgba(4,47,36,0.5)]'
                        : 'text-white/78 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <GlassIcon variant={active ? 'gold' : 'emerald'} size="sm">
                      <Icon className="w-4 h-4" />
                    </GlassIcon>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-extrabold truncate">{item.label}</div>
                      <div
                        className={`text-[11px] truncate mt-0.5 ${
                          active ? 'text-[#F3DC9B]' : 'text-white/62'
                        }`}
                      >
                        {item.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Authenticated User Footer */}
          <div className="p-4 border-t border-white/14 bg-[#04392B]/90">
            <div className="flex items-center gap-3 mb-3.5">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-full object-cover ring-2 ring-[#F1D78C]/75"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#F1D78C] to-[#C69834] text-[#042F24] flex items-center justify-center text-sm font-extrabold">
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
                className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/18 disabled:opacity-45 border border-white/16 text-white text-[11px] font-bold transition-colors cursor-pointer"
                title="تنزيل نسخة احتياطية JSON بملف محمي برمز تحقق"
              >
                <Download className="w-3.5 h-3.5 text-[#F3DC9B] shrink-0" />
                <span>نسخ احتياطي</span>
              </button>
              <button
                type="button"
                onClick={() => backupFileInputRef.current?.click()}
                disabled={restoringBackup}
                className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/18 disabled:opacity-45 border border-white/16 text-white text-[11px] font-bold transition-colors cursor-pointer"
                title="استعادة نسخة احتياطية JSON مع التحقق التلقائي من السلامة"
              >
                <Upload className="w-3.5 h-3.5 text-[#F3DC9B] shrink-0" />
                <span>{restoringBackup ? 'جارٍ الاستعادة...' : 'استعادة'}</span>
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
        </aside>

        {/* Main Frosted Glass Workspace Viewport */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Clean Frosted White Glass Top Header */}
          <header className="sticky top-0 z-20 glass-header px-5 sm:px-8 flex items-center justify-between gap-4 pt-[env(safe-area-inset-top)] min-h-17">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="فتح القائمة"
                className="lg:hidden p-2 rounded-xl text-[#064E3B] hover:bg-[#ECFDF5] cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2 text-sm min-w-0">
                <span className="text-[#547166] hidden sm:inline whitespace-nowrap">
                  وحدة ضمان الجودة
                </span>
                <span className="text-[#C8A24A] hidden sm:inline">/</span>
                <span className="font-extrabold text-[#064E3B] truncate">
                  {activeNavMeta.label}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Always-visible Installed App Version Box */}
              <HeaderVersionBox />

              {/* Official Announcements Inbox Button */}
              <button
                type="button"
                onClick={() => setAnnouncementsModalOpen(true)}
                aria-label="عرض إشعارات الإدارة"
                title="إشعارات ورسائل الإدارة"
                className="relative p-2 rounded-xl bg-white border border-[#065F46]/16 text-[#064E3B] hover:bg-[#ECFDF5] transition-colors cursor-pointer shrink-0"
              >
                <Bell className="w-4 h-4" />
                {unreadAnnouncementsCount > 0 && (
                  <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-extrabold font-tabular flex items-center justify-center">
                    {unreadAnnouncementsCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  handlePrintReport(
                    evaluations,
                    'التقرير الشامل لتقييم أعضاء هيئة التدريس والهيئة المعاونة'
                  )
                }
                disabled={evaluations.length === 0}
                className="btn-frost-glass hidden sm:inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-4 h-4 text-[#065F46]" />
                <span>طباعة التقرير</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditingRecord(null);
                  setModalOpen(true);
                }}
                className="btn-gold-glass inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ClipboardCheck className="w-4 h-4 text-[#042F24]" />
                <span>تقييم جديد</span>
              </button>
            </div>
          </header>

          {/* Toast Feedback Banner */}
          {toast && (
            <div className="fixed bottom-5 left-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-[#064E3B] text-white text-xs font-bold shadow-[0_14px_28px_-10px_rgba(4,47,36,0.45)] border border-[#F1D78C]/55">
              <CheckCircle2 className="w-4 h-4 text-[#F3DC9B] shrink-0" />
              <span>{toast}</span>
            </div>
          )}

          {/* Main Airy Content Container */}
          <main className="flex-1 p-5 sm:p-8 max-w-[1440px] w-full mx-auto space-y-7">
            {/* Automatic In-App APK Update Notification Banner */}
            <UpdateNotifier onNotify={showToast} />

            {/* Live Admin Broadcast Banner for All Users */}
            <AnnouncementsBanner
              announcements={announcements}
              dismissedIds={dismissedAnnouncementIds}
              onDismiss={dismissAnnouncement}
              onOpenAll={() => setAnnouncementsModalOpen(true)}
            />

            {/* 4-Column Translucent Glass Executive KPI Summary Strip */}
            <section
              aria-label="مؤشرات الأداء الرئيسية"
              className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5"
            >
              <div className="glass-panel rounded-[22px] p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#4C6A5F]">إجمالي التقييمات المسجلة</p>
                  <p className="text-[1.75rem] font-extrabold font-tabular text-[#064E3B] mt-1 leading-tight">
                    {kpis.total}
                  </p>
                  <p className="text-[11px] text-[#5F7B70] mt-1.5">
                    محفوظة سحابياً في Firebase
                  </p>
                </div>
                <GlassIcon variant="emerald-mist" size="md">
                  <ClipboardCheck className="w-5 h-5" />
                </GlassIcon>
              </div>

              <div className="glass-panel rounded-[22px] p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#4C6A5F]">متوسط الأداء التدريسي</p>
                  <p className="text-[1.75rem] font-extrabold text-[#065F46] mt-1 leading-tight">
                    {kpis.total > 0 ? getQualitativePresetForScore(kpis.avgPerformance).label : '—'}
                  </p>
                  <p className="text-[11px] text-[#5F7B70] mt-1.5 font-tabular">
                    {kpis.total > 0 ? `مؤشر ${kpis.avgPerformance}% · الجودة الأكاديمية` : 'بانتظار أول تقييم'}
                  </p>
                </div>
                <GlassIcon variant="emerald-mist" size="md">
                  <TrendingUp className="w-5 h-5" />
                </GlassIcon>
              </div>

              <div className="glass-panel rounded-[22px] p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#4C6A5F]">متوسط رضا الطلاب</p>
                  <p className="text-[1.75rem] font-extrabold text-[#9A7520] mt-1 leading-tight">
                    {kpis.total > 0 ? getQualitativePresetForScore(kpis.avgSatisfaction).label : '—'}
                  </p>
                  <p className="text-[11px] text-[#5F7B70] mt-1.5 font-tabular">
                    {kpis.total > 0 ? `مؤشر ${kpis.avgSatisfaction}% · التقييم اليومي` : 'بانتظار أول تقييم'}
                  </p>
                </div>
                <GlassIcon variant="gold-mist" size="md">
                  <Award className="w-5 h-5" />
                </GlassIcon>
              </div>

              <div className="glass-panel rounded-[22px] p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#4C6A5F]">الأعضاء المقيّمون</p>
                  <p className="text-[1.75rem] font-extrabold font-tabular text-[#064E3B] mt-1 leading-tight">
                    {kpis.uniqueFaculty + kpis.uniqueAssistants}
                  </p>
                  <p className="text-[11px] text-[#5F7B70] mt-1.5">
                    {kpis.uniqueFaculty} تدريس · {kpis.uniqueAssistants} هيئة معاونة
                  </p>
                </div>
                <GlassIcon variant="crystal" size="md">
                  <Users className="w-5 h-5" />
                </GlassIcon>
              </div>
            </section>

            {/* Dynamic Workspace View */}
            {safeActiveTab === 'voice' && (
              <div className="space-y-7">
                <VoiceAssistantStudio
                  evaluations={evaluations}
                  voiceLogs={voiceLogs}
                  onSaveExtractedEvaluations={handleSaveExtractedEvaluations}
                />
                <div className="perf-section">
                  <PerformanceChartsView
                    evaluations={evaluations}
                    loading={dataLoading}
                    mode="compact"
                    onOpenFullAnalytics={() => setActiveTab('analytics')}
                    onGoToVoice={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                    onSeedSamples={handleSeedSamples}
                  />
                </div>
                <div className="perf-section">
                  <EvaluationMatrixView
                    evaluations={evaluations}
                    loading={dataLoading}
                    forcedCategory="all"
                    viewMode={matrixViewMode}
                    onViewModeChange={setMatrixViewMode}
                    onAddManual={() => {
                      setEditingRecord(null);
                      setModalOpen(true);
                    }}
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

            {safeActiveTab === 'analytics' && (
              <PerformanceChartsView
                evaluations={evaluations}
                loading={dataLoading}
                mode="full"
                onGoToVoice={() => setActiveTab('voice')}
                onSeedSamples={handleSeedSamples}
              />
            )}

            {safeActiveTab === 'matrix' && (
              <EvaluationMatrixView
                evaluations={evaluations}
                loading={dataLoading}
                forcedCategory="all"
                viewMode={matrixViewMode}
                onViewModeChange={setMatrixViewMode}
                onAddManual={() => {
                  setEditingRecord(null);
                  setModalOpen(true);
                }}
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
                loading={dataLoading}
                forcedCategory="faculty"
                viewMode={matrixViewMode}
                onViewModeChange={setMatrixViewMode}
                onAddManual={() => {
                  setEditingRecord(null);
                  setModalOpen(true);
                }}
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
                loading={dataLoading}
                forcedCategory="assistant"
                viewMode={matrixViewMode}
                onViewModeChange={setMatrixViewMode}
                onAddManual={() => {
                  setEditingRecord(null);
                  setModalOpen(true);
                }}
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

            {safeActiveTab === 'broadcast' && isAdmin && (
              <AdminBroadcastPanel
                user={user}
                announcements={announcements}
                onNotify={showToast}
              />
            )}
          </main>
        </div>
      </div>

      {/* Official Announcements History Modal */}
      <AnnouncementsModal
        open={announcementsModalOpen}
        announcements={announcements}
        onClose={() => setAnnouncementsModalOpen(false)}
        onMarkAllRead={markAllAnnouncementsRead}
      />

      {/* Manual Add / Edit Modal */}
      <EvaluationFormModal
        open={modalOpen}
        editingRecord={editingRecord}
        onClose={() => {
          setModalOpen(false);
          setEditingRecord(null);
        }}
        onSubmit={handleManualSubmit}
      />

      {/* Official Print Preview & Print-Ready Report */}
      <PrintableReport
        open={printState !== null}
        evaluations={printState?.records ?? evaluations}
        evaluatorName={displayName}
        initialViewMode={matrixViewMode}
        filterDescription={
          printState?.filterDesc ?? 'جميع أعضاء هيئة التدريس والهيئة المعاونة'
        }
        onClose={() => setPrintState(null)}
        onNotify={showToast}
      />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <QualityPortalApp />
    </ErrorBoundary>
  );
}
