import {
  FIELD_LIMITS,
  getTodayIsoDate,
  sanitizeEvaluationInput,
  type EvaluationDraftInput,
  type PerformanceEvaluation,
  type VoiceInteractionLog,
} from '../types/quality';
import { resolveChannelStorageKey } from './appUpdater';

export interface NativeDeviceUser {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string | null;
}

const NATIVE_USER_KEY = resolveChannelStorageKey('giza_quality_native_user_v1');
const LOCAL_EVALS_KEY = resolveChannelStorageKey('giza_quality_local_evaluations_v1');
const LOCAL_LOGS_KEY = resolveChannelStorageKey('giza_quality_local_voice_logs_v1');

function createLocalId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

function nowTimestamp() {
  return { seconds: Math.floor(Date.now() / 1000) };
}

function safeParseJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadNativeDeviceUser(): NativeDeviceUser | null {
  return safeParseJson<NativeDeviceUser | null>(
    window.localStorage.getItem(NATIVE_USER_KEY),
    null
  );
}

export function saveNativeDeviceUser(displayName: string): NativeDeviceUser {
  const cleanName = (displayName.trim() || 'مسؤول وحدة ضمان الجودة').slice(0, 120);
  const user: NativeDeviceUser = {
    uid: 'native_device_evaluator',
    displayName: cleanName,
    email: 'حفظ محلي على الهاتف · وحدة ضمان الجودة',
    photoURL: null,
  };
  window.localStorage.setItem(NATIVE_USER_KEY, JSON.stringify(user));
  return user;
}

export function clearNativeDeviceUser(): void {
  window.localStorage.removeItem(NATIVE_USER_KEY);
}

function sortEvaluations(records: PerformanceEvaluation[]): PerformanceEvaluation[] {
  return [...records].sort((a, b) => {
    const dateCmp = b.evaluationDate.localeCompare(a.evaluationDate);
    if (dateCmp !== 0) return dateCmp;
    return a.facultyName.localeCompare(b.facultyName, 'ar');
  });
}

export function loadLocalEvaluations(): PerformanceEvaluation[] {
  const list = safeParseJson<PerformanceEvaluation[]>(
    window.localStorage.getItem(LOCAL_EVALS_KEY),
    []
  );
  return sortEvaluations(Array.isArray(list) ? list : []);
}

function persistLocalEvaluations(list: PerformanceEvaluation[]): PerformanceEvaluation[] {
  const sorted = sortEvaluations(list);
  window.localStorage.setItem(LOCAL_EVALS_KEY, JSON.stringify(sorted));
  return sorted;
}

export function createLocalEvaluation(
  ownerId: string,
  input: EvaluationDraftInput
): PerformanceEvaluation[] {
  const clean = sanitizeEvaluationInput(input);
  const record: PerformanceEvaluation = {
    id: createLocalId('eval'),
    ownerId,
    facultyName: clean.facultyName,
    academicCategory: clean.academicCategory,
    academicTitle: clean.academicTitle,
    department: clean.department,
    courseName: clean.courseName,
    evaluationDate: clean.evaluationDate,
    performanceScore: clean.performanceScore,
    studentSatisfaction: clean.studentSatisfaction,
    commitmentScore: clean.commitmentScore,
    academicQuality: clean.academicQuality,
    performanceGrade: clean.performanceGrade,
    notes: clean.notes,
    source: clean.source,
    voiceTranscript: clean.voiceTranscript,
    status: 'active',
    createdAt: nowTimestamp(),
    updatedAt: nowTimestamp(),
  };
  return persistLocalEvaluations([record, ...loadLocalEvaluations()]);
}

export function updateLocalEvaluation(
  id: string,
  input: EvaluationDraftInput
): PerformanceEvaluation[] {
  const clean = sanitizeEvaluationInput(input);
  const updated = loadLocalEvaluations().map((item) =>
    item.id === id
      ? {
          ...item,
          facultyName: clean.facultyName,
          academicCategory: clean.academicCategory,
          academicTitle: clean.academicTitle,
          department: clean.department,
          courseName: clean.courseName,
          evaluationDate: clean.evaluationDate,
          performanceScore: clean.performanceScore,
          studentSatisfaction: clean.studentSatisfaction,
          commitmentScore: clean.commitmentScore,
          academicQuality: clean.academicQuality,
          performanceGrade: clean.performanceGrade,
          notes: clean.notes,
          updatedAt: nowTimestamp(),
        }
      : item
  );
  return persistLocalEvaluations(updated);
}

export function archiveLocalEvaluation(id: string): PerformanceEvaluation[] {
  const updated = loadLocalEvaluations().map((item) =>
    item.id === id
      ? { ...item, status: 'archived' as const, updatedAt: nowTimestamp() }
      : item
  );
  return persistLocalEvaluations(updated);
}

export function deleteLocalEvaluation(id: string): PerformanceEvaluation[] {
  const filtered = loadLocalEvaluations().filter((item) => item.id !== id);
  return persistLocalEvaluations(filtered);
}

export function seedLocalSampleEvaluations(ownerId: string): PerformanceEvaluation[] {
  const today = getTodayIsoDate();
  const d1 = new Date();
  d1.setDate(d1.getDate() - 1);
  const yesterday = d1.toISOString().slice(0, 10);
  const d2 = new Date();
  d2.setDate(d2.getDate() - 3);
  const threeDaysAgo = d2.toISOString().slice(0, 10);

  const samples: EvaluationDraftInput[] = [
    {
      facultyName: 'أ.د. طارق محمود الشافعي',
      academicCategory: 'faculty',
      academicTitle: 'أستاذ',
      department: 'المحاسبة والمراجعة',
      courseName: 'المحاسبة الإدارية المتقدمة',
      evaluationDate: today,
      performanceScore: 95,
      studentSatisfaction: 93,
      commitmentScore: 98,
      academicQuality: 94,
      notes: 'التزام كامل بمواعيد المحاضرة وشرح تطبيقي متميز لحالات الشركات المصرية مع تفاعل مرتفع من الطلاب.',
      source: 'sample',
    },
    {
      facultyName: 'د. هبة الله عبد الرحمن',
      academicCategory: 'faculty',
      academicTitle: 'أستاذ مساعد',
      department: 'إدارة الأعمال',
      courseName: 'الإدارة الاستراتيجية',
      evaluationDate: today,
      performanceScore: 91,
      studentSatisfaction: 94,
      commitmentScore: 92,
      academicQuality: 90,
      notes: 'استخدام ممتاز للعروض التقديمية الحديثة وتقييم دوري فعال للطلاب.',
      source: 'sample',
    },
    {
      facultyName: 'م.م. كريم أحمد المنصوري',
      academicCategory: 'assistant',
      academicTitle: 'مدرس مساعد',
      department: 'نظم المعلومات الإدارية',
      courseName: 'قواعد البيانات الإدارية (سكشن تطبيقي)',
      evaluationDate: yesterday,
      performanceScore: 88,
      studentSatisfaction: 90,
      commitmentScore: 91,
      academicQuality: 87,
      notes: 'متابعة دقيقة للتدريبات العملية داخل المعمل ومساعدة فورية للطلاب.',
      source: 'sample',
    },
    {
      facultyName: 'أ.د. طارق محمود الشافعي',
      academicCategory: 'faculty',
      academicTitle: 'أستاذ',
      department: 'المحاسبة والمراجعة',
      courseName: 'معايير المراجعة الدولية',
      evaluationDate: threeDaysAgo,
      performanceScore: 93,
      studentSatisfaction: 91,
      commitmentScore: 95,
      academicQuality: 92,
      notes: 'تنظيم أكاديمي رفيع وتوفير مراجع محدثة للفرقة الرابعة.',
      source: 'sample',
    },
    {
      facultyName: 'م. سارة إبراهيم حسنين',
      academicCategory: 'assistant',
      academicTitle: 'معيدة',
      department: 'الاقتصاد والعلوم السياسية',
      courseName: 'مبادئ الاقتصاد الكلي (سكشن)',
      evaluationDate: yesterday,
      performanceScore: 84,
      studentSatisfaction: 86,
      commitmentScore: 89,
      academicQuality: 83,
      notes: 'أداء تدريسي واضح مع توصية بزيادة التطبيقات البيانية في المحاضرات القادمة.',
      source: 'sample',
    },
  ];

  let list = loadLocalEvaluations();
  for (const sample of samples) {
    list = createLocalEvaluation(ownerId, sample);
  }
  return list;
}

export function loadLocalVoiceLogs(): VoiceInteractionLog[] {
  const logs = safeParseJson<VoiceInteractionLog[]>(
    window.localStorage.getItem(LOCAL_LOGS_KEY),
    []
  );
  return Array.isArray(logs) ? logs.slice(0, 25) : [];
}

export function createLocalVoiceLog(
  ownerId: string,
  transcript: string,
  assistantReply: string,
  extractedCount: number,
  inputMode: 'voice' | 'text'
): VoiceInteractionLog[] {
  const next: VoiceInteractionLog = {
    id: createLocalId('vlog'),
    ownerId,
    transcript: (transcript.trim() || 'أمر صوتي').slice(0, FIELD_LIMITS.transcript.max),
    assistantReply: (assistantReply.trim() || 'تمت المعالجة').slice(
      0,
      FIELD_LIMITS.assistantReply.max
    ),
    extractedCount: Math.max(0, Math.min(50, Math.round(extractedCount))),
    inputMode,
    createdAt: nowTimestamp(),
  };
  const updated = [next, ...loadLocalVoiceLogs()].slice(0, 25);
  window.localStorage.setItem(LOCAL_LOGS_KEY, JSON.stringify(updated));
  return updated;
}
