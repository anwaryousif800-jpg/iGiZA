import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import { isDesktopApp } from './apiConfig';
import { resolveFirestoreCollectionName } from './appUpdater';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  FIELD_LIMITS,
  getCategoryItemLabel,
  getTodayIsoDate,
  isBuiltInAcademicCategory,
  normalizeCategoryId,
  sanitizeEvaluationInput,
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
  type SurveyTargetMetric,
  type VoiceInteractionLog,
} from '../types/quality';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const FIRESTORE_COLLECTIONS = {
  users: resolveFirestoreCollectionName('users'),
  evaluations: resolveFirestoreCollectionName('evaluations'),
  voiceLogs: resolveFirestoreCollectionName('voiceLogs'),
  announcements: resolveFirestoreCollectionName('announcements'),
  surveyRoster: resolveFirestoreCollectionName('surveyRoster'),
  surveyQuestions: resolveFirestoreCollectionName('surveyQuestions'),
  surveyCriteria: resolveFirestoreCollectionName('surveyCriteria'),
  evaluationCategories: resolveFirestoreCollectionName('evaluationCategories'),
  generalSurveyTopics: resolveFirestoreCollectionName('generalSurveyTopics'),
} as const;

// Startup Firestore connection validation (required by Firebase Integration guidelines)
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function createSafeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

/**
 * Finalizes pending Google OAuth redirect login inside the standalone Windows Electron app
 * if signInWithPopup fell back to signInWithRedirect.
 */
export async function completeDesktopRedirectSignIn(): Promise<User | null> {
  if (!isDesktopApp()) return null;
  try {
    const result = await getRedirectResult(auth);
    return result?.user ?? null;
  } catch (err) {
    console.error('Desktop redirect sign-in completion failed:', err);
    return null;
  }
}

export async function signInWithGoogle(): Promise<User | null> {
  if (Capacitor.isNativePlatform()) {
    let idToken: string | undefined;
    try {
      // Use Android Credential Manager first (returns clean GoogleIdTokenCredential without legacy GoogleAuthUtil issues)
      const result = await FirebaseAuthentication.signInWithGoogle({
        useCredentialManager: true,
      });
      idToken = result.credential?.idToken;
    } catch (firstErr) {
      const msg = firstErr instanceof Error ? firstErr.message.toLowerCase() : '';
      // Never pop a second account picker if user cancelled or Firebase SHA-1 / console setup failed
      const shouldSkipFallback =
        msg.includes('cancel') ||
        msg.includes('12501') ||
        msg.includes('28444') ||
        msg.includes('developer console') ||
        msg.includes('developer_error') ||
        /\b10\b/.test(msg) ||
        msg.includes('12500');
      if (shouldSkipFallback) {
        throw firstErr;
      }
      // Fallback to classic Google Play Services picker on older Android devices without Credential Manager
      const fallbackResult = await FirebaseAuthentication.signInWithGoogle({
        useCredentialManager: false,
      });
      idToken = fallbackResult.credential?.idToken;
    }

    if (!idToken) {
      throw new Error('NATIVE_GOOGLE_CONFIG_MISSING');
    }
    const credential = GoogleAuthProvider.credential(idToken);
    const userCredential = await signInWithCredential(auth, credential);
    return userCredential.user;
  }

  const startedAt = Date.now();
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (err) {
    // Inside our standalone Windows Electron desktop window (top-level http://localhost, NOT an iframe),
    // automatically fall back to in-window Google OAuth redirect if the popup was blocked or auto-closed immediately.
    if (isDesktopApp()) {
      const code =
        typeof (err as { code?: unknown })?.code === 'string'
          ? String((err as { code: string }).code).toLowerCase()
          : '';
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      const combined = `${code} ${msg}`;
      const elapsedMs = Date.now() - startedAt;
      const shouldFallbackToRedirect =
        combined.includes('popup-blocked') ||
        combined.includes('cancelled-popup-request') ||
        combined.includes('internal-error') ||
        combined.includes('operation-not-supported-in-this-environment') ||
        (combined.includes('popup-closed-by-user') && elapsedMs < 1500);

      if (shouldFallbackToRedirect) {
        await signInWithRedirect(auth, googleProvider);
        return null;
      }
    }
    throw err;
  }
}

export async function signOutUser(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await FirebaseAuthentication.signOut();
    } catch {
      // ignore if native provider was not active
    }
  }
  await signOut(auth);
}

export async function ensureUserProfile(user: User): Promise<void> {
  const usersCol = FIRESTORE_COLLECTIONS.users;
  const path = `${usersCol}/${user.uid}`;
  const ref = doc(db, usersCol, user.uid);
  try {
    const snap = await getDoc(ref);
    const displayName = (user.displayName || user.email?.split('@')[0] || 'عضو وحدة الجودة')
      .trim()
      .slice(0, 120);
    const photoUrl = (user.photoURL || '').slice(0, 500);

    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        photoUrl,
        role: 'evaluator',
        department: 'وحدة ضمان الجودة',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        photoUrl,
        department: 'وحدة ضمان الجودة',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToEvaluations(
  ownerId: string,
  onData: (items: PerformanceEvaluation[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = FIRESTORE_COLLECTIONS.evaluations;
  const q = query(collection(db, path), where('ownerId', '==', ownerId));
  return onSnapshot(
    q,
    (snapshot) => {
      const records: PerformanceEvaluation[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? ''),
          facultyName: String(data.facultyName ?? ''),
          academicCategory: normalizeCategoryId(data.academicCategory),
          academicTitle: String(data.academicTitle ?? ''),
          department: String(data.department ?? ''),
          courseName: String(data.courseName ?? ''),
          evaluationDate: String(data.evaluationDate ?? ''),
          performanceScore: Number(data.performanceScore ?? 0),
          studentSatisfaction: Number(data.studentSatisfaction ?? 0),
          commitmentScore: Number(data.commitmentScore ?? 0),
          academicQuality: Number(data.academicQuality ?? 0),
          performanceGrade: data.performanceGrade ?? 'جيد',
          notes: String(data.notes ?? ''),
          source: data.source ?? 'manual',
          voiceTranscript: String(data.voiceTranscript ?? ''),
          status: data.status === 'archived' ? 'archived' : 'active',
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
      });
      // Sort newest date first, then by faculty name
      records.sort((a, b) => {
        const dateCmp = b.evaluationDate.localeCompare(a.evaluationDate);
        if (dateCmp !== 0) return dateCmp;
        return a.facultyName.localeCompare(b.facultyName, 'ar');
      });
      onData(records);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeToVoiceLogs(
  ownerId: string,
  onData: (items: VoiceInteractionLog[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = FIRESTORE_COLLECTIONS.voiceLogs;
  const q = query(collection(db, path), where('ownerId', '==', ownerId));
  return onSnapshot(
    q,
    (snapshot) => {
      const logs: VoiceInteractionLog[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? ''),
          transcript: String(data.transcript ?? ''),
          assistantReply: String(data.assistantReply ?? ''),
          extractedCount: Number(data.extractedCount ?? 0),
          inputMode: data.inputMode === 'text' ? 'text' : 'voice',
          createdAt: data.createdAt,
        };
      });
      logs.sort((a, b) => {
        const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        return bSec - aSec;
      });
      onData(logs.slice(0, 25));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createEvaluationRecord(
  ownerId: string,
  input: EvaluationDraftInput
): Promise<string> {
  const id = createSafeDocId('eval');
  const col = FIRESTORE_COLLECTIONS.evaluations;
  const path = `${col}/${id}`;
  const clean = sanitizeEvaluationInput(input);

  try {
    await setDoc(doc(db, col, id), {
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
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateEvaluationRecord(
  id: string,
  input: EvaluationDraftInput
): Promise<void> {
  const col = FIRESTORE_COLLECTIONS.evaluations;
  const path = `${col}/${id}`;
  const clean = sanitizeEvaluationInput(input);

  try {
    await updateDoc(doc(db, col, id), {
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
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function archiveEvaluationRecord(id: string): Promise<void> {
  const col = FIRESTORE_COLLECTIONS.evaluations;
  const path = `${col}/${id}`;
  try {
    await updateDoc(doc(db, col, id), {
      status: 'archived',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteEvaluationRecord(id: string): Promise<void> {
  const col = FIRESTORE_COLLECTIONS.evaluations;
  const path = `${col}/${id}`;
  try {
    await deleteDoc(doc(db, col, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createVoiceLog(
  ownerId: string,
  transcript: string,
  assistantReply: string,
  extractedCount: number,
  inputMode: 'voice' | 'text'
): Promise<void> {
  const id = createSafeDocId('vlog');
  const col = FIRESTORE_COLLECTIONS.voiceLogs;
  const path = `${col}/${id}`;
  try {
    await setDoc(doc(db, col, id), {
      ownerId,
      transcript: (transcript.trim() || 'أمر صوتي').slice(0, FIELD_LIMITS.transcript.max),
      assistantReply: (assistantReply.trim() || 'تمت المعالجة').slice(
        0,
        FIELD_LIMITS.assistantReply.max
      ),
      extractedCount: Math.max(0, Math.min(50, Math.round(extractedCount))),
      inputMode,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function seedSampleEvaluations(ownerId: string): Promise<void> {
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

  for (const item of samples) {
    await createEvaluationRecord(ownerId, item);
  }
}

export const ADMIN_EMAIL = 'anwaryousif800@gmail.com';

export function isAdminUser(user: User | null): boolean {
  return Boolean(
    user &&
      user.emailVerified &&
      typeof user.email === 'string' &&
      user.email.trim().toLowerCase() === ADMIN_EMAIL
  );
}

export interface AdminAnnouncement {
  id: string;
  authorUid: string;
  authorName: string;
  title: string;
  body: string;
  priority: 'normal' | 'urgent';
  audience: 'all';
  active: boolean;
  createdAt?: unknown;
}

export function subscribeToAnnouncements(
  onData: (items: AdminAnnouncement[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = FIRESTORE_COLLECTIONS.announcements;
  const q = query(collection(db, path), where('audience', '==', 'all'), limit(20));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: AdminAnnouncement[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          authorUid: String(data.authorUid ?? ''),
          authorName: String(data.authorName ?? 'إدارة التطبيق'),
          title: String(data.title ?? ''),
          body: String(data.body ?? ''),
          priority: data.priority === 'urgent' ? 'urgent' : 'normal',
          audience: 'all',
          active: data.active !== false,
          createdAt: data.createdAt,
        };
      });
      items.sort((a, b) => {
        const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        return bSec - aSec;
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function publishAdminAnnouncement(
  user: User,
  input: { title: string; body: string; priority: 'normal' | 'urgent' }
): Promise<string> {
  if (!isAdminUser(user)) {
    throw new Error('هذه الميزة مخصصة لمسؤول النظام فقط.');
  }
  const cleanTitle = input.title.trim().slice(0, 120);
  const cleanBody = input.body.trim().slice(0, 600);
  if (cleanTitle.length < 2 || cleanBody.length < 2) {
    throw new Error('يُرجى كتابة عنوان ونص الرسالة بشكل واضح (حرفان على الأقل).');
  }

  const id = createSafeDocId('msg');
  const col = FIRESTORE_COLLECTIONS.announcements;
  const path = `${col}/${id}`;
  const authorName = (user.displayName || 'مسؤول وحدة الجودة').trim().slice(0, 120);

  try {
    await setDoc(doc(db, col, id), {
      authorUid: user.uid,
      authorName,
      title: cleanTitle,
      body: cleanBody,
      priority: input.priority === 'urgent' ? 'urgent' : 'normal',
      audience: 'all',
      active: true,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteAdminAnnouncement(id: string): Promise<void> {
  const col = FIRESTORE_COLLECTIONS.announcements;
  const path = `${col}/${id}`;
  try {
    await deleteDoc(doc(db, col, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Editable Survey Roster (Doctors & Teaching Assistants Directory)
// ---------------------------------------------------------------------------

function sanitizeRosterInput(input: SurveyRosterDraftInput) {
  const category = normalizeCategoryId(input.academicCategory);
  const isCustom = !isBuiltInAcademicCategory(category);
  const defaultTitle = isCustom
    ? getCategoryItemLabel(category)
    : category === 'assistant'
      ? 'معيد'
      : 'دكتور';
  const defaultDept = isCustom ? 'الإدارة العامة' : 'العلوم الإدارية';

  let facultyName = String(input.facultyName ?? '').trim().slice(0, FIELD_LIMITS.facultyName.max);
  if (facultyName.length < FIELD_LIMITS.facultyName.min) {
    facultyName = `${defaultTitle} ${facultyName}`.trim();
  }
  let academicTitle = String(input.academicTitle ?? '').trim().slice(0, FIELD_LIMITS.academicTitle.max);
  if (academicTitle.length < FIELD_LIMITS.academicTitle.min) {
    academicTitle = defaultTitle;
  }
  let department = String(input.department ?? '').trim().slice(0, FIELD_LIMITS.department.max);
  if (department.length < FIELD_LIMITS.department.min) {
    department = defaultDept;
  }
  const courseName = String(input.courseName ?? '').trim().slice(0, FIELD_LIMITS.courseName.max);
  const active = input.active !== false;

  return {
    facultyName,
    academicCategory: category,
    academicTitle,
    department,
    courseName,
    active,
  };
}

export function subscribeToSurveyRoster(
  ownerId: string,
  onData: (items: SurveyRosterMember[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = FIRESTORE_COLLECTIONS.surveyRoster;
  const q = query(collection(db, path), where('ownerId', '==', ownerId), limit(300));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: SurveyRosterMember[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? ''),
          facultyName: String(data.facultyName ?? ''),
          academicCategory: normalizeCategoryId(data.academicCategory),
          academicTitle: String(data.academicTitle ?? 'دكتور'),
          department: String(data.department ?? 'العلوم الإدارية'),
          courseName: String(data.courseName ?? ''),
          active: data.active !== false,
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
      });
      items.sort((a, b) => a.facultyName.localeCompare(b.facultyName, 'ar'));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createSurveyRosterMember(
  ownerId: string,
  input: SurveyRosterDraftInput
): Promise<string> {
  const id = createSafeDocId('rost');
  const col = FIRESTORE_COLLECTIONS.surveyRoster;
  const path = `${col}/${id}`;
  const clean = sanitizeRosterInput(input);
  try {
    await setDoc(doc(db, col, id), {
      ownerId,
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSurveyRosterMember(
  id: string,
  input: SurveyRosterDraftInput
): Promise<void> {
  const col = FIRESTORE_COLLECTIONS.surveyRoster;
  const path = `${col}/${id}`;
  const clean = sanitizeRosterInput(input);
  try {
    await updateDoc(doc(db, col, id), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSurveyRosterMember(id: string): Promise<void> {
  const col = FIRESTORE_COLLECTIONS.surveyRoster;
  const path = `${col}/${id}`;
  try {
    await deleteDoc(doc(db, col, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Editable Custom Survey Questions Table
// ---------------------------------------------------------------------------

const VALID_TARGET_METRICS = new Set<SurveyTargetMetric>([
  'work',
  'students',
  'commitment',
  'lectures',
  'overall',
]);

function sanitizeSurveyQuestionInput(input: SurveyQuestionDraftInput) {
  let questionText = String(input.questionText ?? '').trim().slice(0, FIELD_LIMITS.questionText.max);
  if (questionText.length < FIELD_LIMITS.questionText.min) {
    questionText = 'ما تقييمك من 1 إلى 5؟';
  }

  let shortLabel = String(input.shortLabel ?? '').trim().slice(0, FIELD_LIMITS.shortLabel.max);
  if (shortLabel.length < FIELD_LIMITS.shortLabel.min) {
    shortLabel = questionText.slice(0, 32).trim();
    if (shortLabel.length < FIELD_LIMITS.shortLabel.min) {
      shortLabel = 'سؤال تقييم';
    }
  }

  const targetMetric: SurveyTargetMetric = VALID_TARGET_METRICS.has(input.targetMetric)
    ? input.targetMetric
    : 'overall';

  const rawOrder = Number(input.sortOrder ?? 10);
  const sortOrder = Number.isFinite(rawOrder) ? Math.max(0, Math.min(500, Math.round(rawOrder))) : 10;
  const active = input.active !== false;

  return {
    questionText,
    shortLabel,
    targetMetric,
    sortOrder,
    active,
  };
}

export function subscribeToSurveyQuestions(
  ownerId: string,
  onData: (items: SurveyQuestionItem[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = FIRESTORE_COLLECTIONS.surveyQuestions;
  const q = query(collection(db, path), where('ownerId', '==', ownerId), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: SurveyQuestionItem[] = snapshot.docs.map((d) => {
        const data = d.data();
        const metric = VALID_TARGET_METRICS.has(data.targetMetric as SurveyTargetMetric)
          ? (data.targetMetric as SurveyTargetMetric)
          : 'overall';
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? ''),
          questionText: String(data.questionText ?? ''),
          shortLabel: String(data.shortLabel ?? ''),
          targetMetric: metric,
          sortOrder: Number(data.sortOrder ?? 0),
          active: data.active !== false,
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
      });
      items.sort((a, b) => a.sortOrder - b.sortOrder || a.shortLabel.localeCompare(b.shortLabel, 'ar'));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createSurveyQuestion(
  ownerId: string,
  input: SurveyQuestionDraftInput
): Promise<string> {
  const id = createSafeDocId('sq');
  const col = FIRESTORE_COLLECTIONS.surveyQuestions;
  const path = `${col}/${id}`;
  const clean = sanitizeSurveyQuestionInput(input);
  try {
    await setDoc(doc(db, col, id), {
      ownerId,
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSurveyQuestion(
  id: string,
  input: SurveyQuestionDraftInput
): Promise<void> {
  const col = FIRESTORE_COLLECTIONS.surveyQuestions;
  const path = `${col}/${id}`;
  const clean = sanitizeSurveyQuestionInput(input);
  try {
    await updateDoc(doc(db, col, id), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSurveyQuestion(id: string): Promise<void> {
  const col = FIRESTORE_COLLECTIONS.surveyQuestions;
  const path = `${col}/${id}`;
  try {
    await deleteDoc(doc(db, col, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Editable Evaluation Criteria Options (Survey Questions Criterion Selector)
// ---------------------------------------------------------------------------

function sanitizeSurveyCriterionInput(input: SurveyCriterionDraftInput) {
  let label = String(input.label ?? '').trim().slice(0, FIELD_LIMITS.criterionLabel.max);
  if (label.length < FIELD_LIMITS.criterionLabel.min) {
    label = 'معيار تقييم';
  }
  const scoreBucket: SurveyTargetMetric = VALID_TARGET_METRICS.has(input.scoreBucket)
    ? input.scoreBucket
    : 'overall';
  const rawOrder = Number(input.sortOrder ?? 10);
  const sortOrder = Number.isFinite(rawOrder) ? Math.max(0, Math.min(500, Math.round(rawOrder))) : 10;

  return {
    label,
    scoreBucket,
    sortOrder,
  };
}

export function subscribeToSurveyCriteria(
  ownerId: string,
  onData: (items: SurveyCriterionItem[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = FIRESTORE_COLLECTIONS.surveyCriteria;
  const q = query(collection(db, path), where('ownerId', '==', ownerId), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: SurveyCriterionItem[] = snapshot.docs.map((d) => {
        const data = d.data();
        const bucket = VALID_TARGET_METRICS.has(data.scoreBucket as SurveyTargetMetric)
          ? (data.scoreBucket as SurveyTargetMetric)
          : 'overall';
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? ''),
          label: String(data.label ?? ''),
          scoreBucket: bucket,
          sortOrder: Number(data.sortOrder ?? 0),
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
      });
      items.sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label, 'ar'));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createSurveyCriterion(
  ownerId: string,
  input: SurveyCriterionDraftInput
): Promise<string> {
  const id = createSafeDocId('crit');
  const col = FIRESTORE_COLLECTIONS.surveyCriteria;
  const path = `${col}/${id}`;
  const clean = sanitizeSurveyCriterionInput(input);
  try {
    await setDoc(doc(db, col, id), {
      ownerId,
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSurveyCriterion(
  id: string,
  input: SurveyCriterionDraftInput
): Promise<void> {
  const col = FIRESTORE_COLLECTIONS.surveyCriteria;
  const path = `${col}/${id}`;
  const clean = sanitizeSurveyCriterionInput(input);
  try {
    await updateDoc(doc(db, col, id), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSurveyCriterion(id: string): Promise<void> {
  const col = FIRESTORE_COLLECTIONS.surveyCriteria;
  const path = `${col}/${id}`;
  try {
    await deleteDoc(doc(db, col, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// User-Managed Custom Evaluation Categories (Staff, Labs, Facilities, etc.)
// ---------------------------------------------------------------------------

function sanitizeEvaluationCategoryInput(input: EvaluationCategoryDraftInput) {
  let name = String(input.name ?? '').trim().slice(0, FIELD_LIMITS.categoryName.max);
  if (name.length < FIELD_LIMITS.categoryName.min) {
    name = 'فئة تقييم جديدة';
  }
  let itemLabel = String(input.itemLabel ?? '').trim().slice(0, FIELD_LIMITS.categoryItemLabel.max);
  if (itemLabel.length < FIELD_LIMITS.categoryItemLabel.min) {
    itemLabel = name.slice(0, FIELD_LIMITS.categoryItemLabel.max).trim();
    if (itemLabel.length < FIELD_LIMITS.categoryItemLabel.min) {
      itemLabel = 'عنصر تقييم';
    }
  }
  const rawOrder = Number(input.sortOrder ?? 10);
  const sortOrder = Number.isFinite(rawOrder) ? Math.max(0, Math.min(500, Math.round(rawOrder))) : 10;

  return {
    name,
    itemLabel,
    sortOrder,
  };
}

export function subscribeToEvaluationCategories(
  ownerId: string,
  onData: (items: EvaluationCategoryItem[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = FIRESTORE_COLLECTIONS.evaluationCategories;
  const q = query(collection(db, path), where('ownerId', '==', ownerId), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: EvaluationCategoryItem[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? ''),
          name: String(data.name ?? ''),
          itemLabel: String(data.itemLabel ?? ''),
          sortOrder: Number(data.sortOrder ?? 0),
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
      });
      items.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'ar'));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createEvaluationCategory(
  ownerId: string,
  input: EvaluationCategoryDraftInput
): Promise<string> {
  const id = createSafeDocId('cat');
  const col = FIRESTORE_COLLECTIONS.evaluationCategories;
  const path = `${col}/${id}`;
  const clean = sanitizeEvaluationCategoryInput(input);
  try {
    await setDoc(doc(db, col, id), {
      ownerId,
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateEvaluationCategory(
  id: string,
  input: EvaluationCategoryDraftInput
): Promise<void> {
  const col = FIRESTORE_COLLECTIONS.evaluationCategories;
  const path = `${col}/${id}`;
  const clean = sanitizeEvaluationCategoryInput(input);
  try {
    await updateDoc(doc(db, col, id), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteEvaluationCategory(id: string): Promise<void> {
  const col = FIRESTORE_COLLECTIONS.evaluationCategories;
  const path = `${col}/${id}`;
  try {
    await deleteDoc(doc(db, col, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Editable General (Non-Doctor) Survey Topics & Questions Table
// ---------------------------------------------------------------------------

function sanitizeGeneralSurveyTopicInput(input: GeneralSurveyTopicDraftInput) {
  let topicName = String(input.topicName ?? '').trim().slice(0, FIELD_LIMITS.topicName.max);
  if (topicName.length < FIELD_LIMITS.topicName.min) {
    topicName = 'بند تقييم عام';
  }

  let questionText = String(input.questionText ?? '').trim().slice(0, FIELD_LIMITS.questionText.max);
  if (questionText.length < FIELD_LIMITS.questionText.min) {
    questionText = `ما رأيك في ${topicName} من واحد لخمسة؟`;
  }

  const groupName = String(input.groupName ?? '').trim().slice(0, FIELD_LIMITS.topicGroup.max);
  const rawOrder = Number(input.sortOrder ?? 10);
  const sortOrder = Number.isFinite(rawOrder) ? Math.max(0, Math.min(500, Math.round(rawOrder))) : 10;
  const active = input.active !== false;

  return {
    topicName,
    questionText,
    groupName,
    sortOrder,
    active,
  };
}

export function subscribeToGeneralSurveyTopics(
  ownerId: string,
  onData: (items: GeneralSurveyTopicItem[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = FIRESTORE_COLLECTIONS.generalSurveyTopics;
  const q = query(collection(db, path), where('ownerId', '==', ownerId), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: GeneralSurveyTopicItem[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? ''),
          topicName: String(data.topicName ?? ''),
          questionText: String(data.questionText ?? ''),
          groupName: String(data.groupName ?? ''),
          sortOrder: Number(data.sortOrder ?? 0),
          active: data.active !== false,
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
      });
      items.sort((a, b) => a.sortOrder - b.sortOrder || a.topicName.localeCompare(b.topicName, 'ar'));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createGeneralSurveyTopic(
  ownerId: string,
  input: GeneralSurveyTopicDraftInput
): Promise<string> {
  const id = createSafeDocId('gtopic');
  const col = FIRESTORE_COLLECTIONS.generalSurveyTopics;
  const path = `${col}/${id}`;
  const clean = sanitizeGeneralSurveyTopicInput(input);
  try {
    await setDoc(doc(db, col, id), {
      ownerId,
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateGeneralSurveyTopic(
  id: string,
  input: GeneralSurveyTopicDraftInput
): Promise<void> {
  const col = FIRESTORE_COLLECTIONS.generalSurveyTopics;
  const path = `${col}/${id}`;
  const clean = sanitizeGeneralSurveyTopicInput(input);
  try {
    await updateDoc(doc(db, col, id), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteGeneralSurveyTopic(id: string): Promise<void> {
  const col = FIRESTORE_COLLECTIONS.generalSurveyTopics;
  const path = `${col}/${id}`;
  try {
    await deleteDoc(doc(db, col, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}




