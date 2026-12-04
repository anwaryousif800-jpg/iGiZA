import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithCredential,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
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
  getTodayIsoDate,
  sanitizeEvaluationInput,
  type EvaluationDraftInput,
  type PerformanceEvaluation,
  type VoiceInteractionLog,
} from '../types/quality';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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

export async function signInWithGoogle(): Promise<User> {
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
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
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
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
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
  const path = 'evaluations';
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
          academicCategory: data.academicCategory === 'assistant' ? 'assistant' : 'faculty',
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
  const path = 'voiceLogs';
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
  const path = `evaluations/${id}`;
  const clean = sanitizeEvaluationInput(input);

  try {
    await setDoc(doc(db, 'evaluations', id), {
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
  const path = `evaluations/${id}`;
  const clean = sanitizeEvaluationInput(input);

  try {
    await updateDoc(doc(db, 'evaluations', id), {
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
  const path = `evaluations/${id}`;
  try {
    await updateDoc(doc(db, 'evaluations', id), {
      status: 'archived',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteEvaluationRecord(id: string): Promise<void> {
  const path = `evaluations/${id}`;
  try {
    await deleteDoc(doc(db, 'evaluations', id));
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
  const path = `voiceLogs/${id}`;
  try {
    await setDoc(doc(db, 'voiceLogs', id), {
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
  const path = 'announcements';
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
  const path = `announcements/${id}`;
  const authorName = (user.displayName || 'مسؤول وحدة الجودة').trim().slice(0, 120);

  try {
    await setDoc(doc(db, 'announcements', id), {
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
  const path = `announcements/${id}`;
  try {
    await deleteDoc(doc(db, 'announcements', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

