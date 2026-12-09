export type BuiltInAcademicCategory = 'faculty' | 'assistant';
export type AcademicCategory = string;

export const CATEGORY_ID_REGEX = /^[a-zA-Z0-9_\-]+$/;

export type PerformanceGrade =
  | 'ممتاز'
  | 'جيد جداً'
  | 'جيد'
  | 'مقبول'
  | 'يحتاج تحسين';

export type EvaluationSource = 'voice_ai' | 'text_ai' | 'manual' | 'sample';
export type EvaluationStatus = 'active' | 'archived';

export interface PerformanceEvaluation {
  id: string;
  ownerId: string;
  facultyName: string;
  academicCategory: AcademicCategory;
  academicTitle: string;
  department: string;
  courseName: string;
  evaluationDate: string; // YYYY-MM-DD
  performanceScore: number;
  studentSatisfaction: number;
  commitmentScore: number;
  academicQuality: number;
  performanceGrade: PerformanceGrade;
  notes: string;
  source: EvaluationSource;
  voiceTranscript: string;
  status: EvaluationStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EvaluationDraftInput {
  facultyName: string;
  academicCategory: AcademicCategory;
  academicTitle: string;
  department: string;
  courseName: string;
  evaluationDate: string;
  performanceScore: number;
  studentSatisfaction: number;
  commitmentScore: number;
  academicQuality: number;
  performanceGrade?: PerformanceGrade;
  notes: string;
  source: EvaluationSource;
  voiceTranscript?: string;
}

export interface VoiceInteractionLog {
  id: string;
  ownerId: string;
  transcript: string;
  assistantReply: string;
  extractedCount: number;
  inputMode: 'voice' | 'text';
  createdAt?: unknown;
}

export type SurveyTargetMetric = 'work' | 'students' | 'commitment' | 'lectures' | 'overall';

export interface SurveyRosterMember {
  id: string;
  ownerId: string;
  facultyName: string;
  academicCategory: AcademicCategory;
  academicTitle: string;
  department: string;
  courseName: string;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SurveyRosterDraftInput {
  facultyName: string;
  academicCategory: AcademicCategory;
  academicTitle?: string;
  department?: string;
  courseName?: string;
  active?: boolean;
}

export interface SurveyQuestionItem {
  id: string;
  ownerId: string;
  questionText: string;
  shortLabel: string;
  targetMetric: SurveyTargetMetric;
  sortOrder: number;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SurveyQuestionDraftInput {
  questionText: string;
  shortLabel?: string;
  targetMetric: SurveyTargetMetric;
  sortOrder?: number;
  active?: boolean;
}

export interface SurveyCriterionItem {
  id: string;
  ownerId: string;
  label: string;
  scoreBucket: SurveyTargetMetric;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SurveyCriterionDraftInput {
  label: string;
  scoreBucket: SurveyTargetMetric;
  sortOrder?: number;
}

export interface EvaluationCategoryItem {
  id: string;
  ownerId: string;
  name: string;
  itemLabel: string;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EvaluationCategoryDraftInput {
  name: string;
  itemLabel?: string;
  sortOrder?: number;
}

export const GENERAL_TOPIC_CATEGORY = 'general_topic' as const;

export interface GeneralSurveyTopicItem {
  id: string;
  ownerId: string;
  topicName: string;
  questionText: string;
  groupName: string;
  sortOrder: number;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GeneralSurveyTopicDraftInput {
  topicName: string;
  questionText: string;
  groupName?: string;
  sortOrder?: number;
  active?: boolean;
}

export interface AssistantApiResponse {
  transcript: string;
  action: 'create_evaluations' | 'person_report' | 'answer_query' | 'clarify';
  assistantReply: string;
  evaluations: Array<Omit<EvaluationDraftInput, 'source' | 'voiceTranscript'>>;
  matchedNames?: string[];
  audioReplyBase64: string | null;
}

export interface MatrixFacultyRow {
  facultyKey: string;
  facultyName: string;
  academicCategory: AcademicCategory;
  academicTitle: string;
  department: string;
  scoresByDate: Record<
    string,
    {
      performanceScore: number;
      studentSatisfaction: number;
      grade: PerformanceGrade;
      count: number;
    }
  >;
  avgPerformance: number;
  avgSatisfaction: number;
  avgCommitment: number;
  avgQuality: number;
  totalEvaluations: number;
  overallGrade: PerformanceGrade;
}

// Synchronized verbatim with firebase-blueprint.json & firestore.rules
export const FIELD_LIMITS = {
  facultyName: { min: 2, max: 120 },
  academicTitle: { min: 2, max: 60 },
  department: { min: 2, max: 100 },
  courseName: { min: 0, max: 120 },
  notes: { min: 0, max: 1000 },
  voiceTranscript: { min: 0, max: 1500 },
  transcript: { min: 1, max: 1500 },
  assistantReply: { min: 1, max: 1500 },
  questionText: { min: 3, max: 300 },
  shortLabel: { min: 2, max: 80 },
  criterionLabel: { min: 2, max: 80 },
  categoryName: { min: 2, max: 80 },
  categoryItemLabel: { min: 2, max: 60 },
  topicName: { min: 2, max: 100 },
  topicGroup: { min: 0, max: 80 },
} as const;

export const DEPARTMENTS = [
  'إدارة الأعمال',
  'المحاسبة والمراجعة',
  'نظم المعلومات الإدارية',
  'الاقتصاد والعلوم السياسية',
  'العلوم الإدارية',
  'التسويق والتجارة الإلكترونية',
] as const;

export const CUSTOM_UNIT_SUGGESTIONS = [
  'الإدارة العامة',
  'شؤون الطلاب',
  'المعامل والقاعات',
  'المكتبة ومصادر التعلم',
  'الشؤون المالية والإدارية',
  'المرافق والخدمات',
  'الأمن والنظافة',
  'وحدة ضمان الجودة',
] as const;

export const DEFAULT_CUSTOM_CATEGORY_PRESETS: ReadonlyArray<{
  name: string;
  itemLabel: string;
  hint: string;
}> = [
  { name: 'الموظفين والإداريين', itemLabel: 'موظف إداري', hint: 'شؤون الطلاب، الخزينة، السكرتارية، والإدارات' },
  { name: 'المعامل والقاعات الدراسية', itemLabel: 'معمل / قاعة', hint: 'تجهيز المعامل، النظافة، أجهزة العرض، والتكييف' },
  { name: 'شؤون الطلاب والخدمات', itemLabel: 'وحدة خدمية', hint: 'سرعة الإنجاز، حسن المعاملة، ودقة السجلات' },
  { name: 'المكتبة ومصادر التعلم', itemLabel: 'قسم / مرفق', hint: 'توافر المراجع، التنظيم، ومساعدة الباحثين' },
  { name: 'الأمن والنظافة والمرافق', itemLabel: 'مرفق / خدمة', hint: 'النظافة العامة، الصيانة، والانضباط الأمني' },
];

export const DEFAULT_GENERAL_SURVEY_TOPICS: ReadonlyArray<{
  topicName: string;
  questionText: string;
  groupName: string;
}> = [
  {
    topicName: 'المقرر الدراسي',
    questionText: 'ما رأيك في المقرر الدراسي وجودة محتواه وتنظيمه من واحد لخمسة؟',
    groupName: 'العملية التعليمية',
  },
  {
    topicName: 'المعامل والقاعات الدراسية',
    questionText: 'ما رأيك في تجهيز المعامل والقاعات الدراسية والسبورات وأجهزة العرض من واحد لخمسة؟',
    groupName: 'المرافق والتجهيزات',
  },
  {
    topicName: 'شؤون الطلاب والخدمات',
    questionText: 'ما رأيك في خدمات شؤون الطلاب وسرعة إنهاء الإجراءات وحسن المعاملة من واحد لخمسة؟',
    groupName: 'الخدمات الإدارية',
  },
  {
    topicName: 'المكتبة ومصادر التعلم',
    questionText: 'ما رأيك في المكتبة وتوافر الكتب والمراجع ومصادر التعلم من واحد لخمسة؟',
    groupName: 'مصادر التعلم',
  },
  {
    topicName: 'النظافة والمرافق العامة',
    questionText: 'ما رأيك في مستوى النظافة والصيانة والمرافق العامة داخل المعهد من واحد لخمسة؟',
    groupName: 'المرافق والتجهيزات',
  },
  {
    topicName: 'جدول المحاضرات والامتحانات',
    questionText: 'ما رأيك في تنظيم جدول المحاضرات ومواعيد الامتحانات من واحد لخمسة؟',
    groupName: 'العملية التعليمية',
  },
];

export const FACULTY_TITLES = [
  'أستاذ',
  'أستاذ مساعد',
  'مدرس',
  'دكتور',
] as const;

export const ASSISTANT_TITLES = [
  'مدرس مساعد',
  'معيد',
  'معيدة',
] as const;

export const GRADE_OPTIONS: PerformanceGrade[] = [
  'ممتاز',
  'جيد جداً',
  'جيد',
  'مقبول',
  'يحتاج تحسين',
];

export const DATE_REGEX = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function clampScore(val: unknown, fallback = 80): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}

export interface QualitativeLevelPreset {
  id: 'excellent' | 'very_good' | 'good' | 'average' | 'needs_improvement';
  label: string;
  colloquialHint: string;
  grade: PerformanceGrade;
  score: number;
  tone: 'emerald' | 'emerald-soft' | 'gold' | 'amber' | 'red';
}

export const QUALITATIVE_LEVELS: readonly QualitativeLevelPreset[] = [
  {
    id: 'excellent',
    label: 'ممتاز',
    colloquialHint: 'هايل / رائع',
    grade: 'ممتاز',
    score: 95,
    tone: 'emerald',
  },
  {
    id: 'very_good',
    label: 'جيد جداً',
    colloquialHint: 'كويس جداً',
    grade: 'جيد جداً',
    score: 85,
    tone: 'emerald-soft',
  },
  {
    id: 'good',
    label: 'جيد',
    colloquialHint: 'كويس',
    grade: 'جيد',
    score: 76,
    tone: 'gold',
  },
  {
    id: 'average',
    label: 'متوسط',
    colloquialHint: 'مقبول / نص نص',
    grade: 'مقبول',
    score: 65,
    tone: 'amber',
  },
  {
    id: 'needs_improvement',
    label: 'ضعيف',
    colloquialHint: 'وحش / يحتاج تحسين',
    grade: 'يحتاج تحسين',
    score: 48,
    tone: 'red',
  },
] as const;

export function computePerformanceGrade(score: number): PerformanceGrade {
  if (score >= 90) return 'ممتاز';
  if (score >= 80) return 'جيد جداً';
  if (score >= 70) return 'جيد';
  if (score >= 60) return 'مقبول';
  return 'يحتاج تحسين';
}

export function getQualitativePresetForScore(score: number): QualitativeLevelPreset {
  if (score >= 90) return QUALITATIVE_LEVELS[0];
  if (score >= 80) return QUALITATIVE_LEVELS[1];
  if (score >= 70) return QUALITATIVE_LEVELS[2];
  if (score >= 60) return QUALITATIVE_LEVELS[3];
  return QUALITATIVE_LEVELS[4];
}

export function sanitizeEvaluationInput(input: EvaluationDraftInput): Required<EvaluationDraftInput> {
  const cleanStr = (v: unknown, max: number, fallback = ''): string => {
    const s = String(v ?? '').trim();
    return (s || fallback).slice(0, max);
  };

  const category: AcademicCategory = normalizeCategoryId(input.academicCategory);
  const isCustom = !isBuiltInAcademicCategory(category);
  const defaultTitle = isCustom
    ? getCategoryItemLabel(category)
    : category === 'assistant'
      ? 'معيد'
      : 'دكتور';
  const customCatRecord = isCustom
    ? activeEvaluationCategoriesRegistry.find((c) => c.id === category)
    : undefined;
  const defaultNameFallback = isCustom ? 'عنصر تقييم' : 'عضو هيئة تدريس';
  const defaultDepartmentFallback =
    category === GENERAL_TOPIC_CATEGORY
      ? 'تقييمات عامة'
      : isCustom
        ? customCatRecord?.name || 'الإدارة العامة'
        : 'العلوم الإدارية';

  let facultyName = cleanStr(input.facultyName, FIELD_LIMITS.facultyName.max, defaultNameFallback);
  if (facultyName.length < FIELD_LIMITS.facultyName.min) {
    facultyName = `${defaultTitle} ${facultyName}`.trim();
  }

  let academicTitle = cleanStr(input.academicTitle, FIELD_LIMITS.academicTitle.max, defaultTitle);
  if (academicTitle.length < FIELD_LIMITS.academicTitle.min) {
    academicTitle = defaultTitle;
  }

  let department = cleanStr(input.department, FIELD_LIMITS.department.max, defaultDepartmentFallback);
  if (department.length < FIELD_LIMITS.department.min) {
    department = defaultDepartmentFallback;
  }

  const evaluationDate = DATE_REGEX.test(String(input.evaluationDate ?? ''))
    ? String(input.evaluationDate)
    : getTodayIsoDate();

  const performanceScore = clampScore(input.performanceScore, 85);
  const studentSatisfaction = clampScore(input.studentSatisfaction, performanceScore);
  const commitmentScore = clampScore(input.commitmentScore, performanceScore);
  const academicQuality = clampScore(input.academicQuality, performanceScore);

  const validGrades = new Set<string>(GRADE_OPTIONS);
  const performanceGrade: PerformanceGrade =
    input.performanceGrade && validGrades.has(input.performanceGrade)
      ? input.performanceGrade
      : computePerformanceGrade(performanceScore);

  const validSources = new Set<EvaluationSource>(['voice_ai', 'text_ai', 'manual', 'sample']);
  const source: EvaluationSource = validSources.has(input.source) ? input.source : 'manual';

  return {
    facultyName,
    academicCategory: category,
    academicTitle,
    department,
    courseName: cleanStr(input.courseName, FIELD_LIMITS.courseName.max, ''),
    evaluationDate,
    performanceScore,
    studentSatisfaction,
    commitmentScore,
    academicQuality,
    performanceGrade,
    notes: cleanStr(input.notes, FIELD_LIMITS.notes.max, ''),
    source,
    voiceTranscript: cleanStr(input.voiceTranscript, FIELD_LIMITS.voiceTranscript.max, ''),
  };
}

export function buildPerformanceMatrix(evaluations: PerformanceEvaluation[]): {
  dates: string[];
  rows: MatrixFacultyRow[];
} {
  const dateSet = new Set<string>();
  const map = new Map<
    string,
    {
      facultyName: string;
      academicCategory: AcademicCategory;
      academicTitle: string;
      department: string;
      entries: PerformanceEvaluation[];
    }
  >();

  for (const ev of evaluations) {
    dateSet.add(ev.evaluationDate);
    const key = `${ev.facultyName.trim()}__${ev.academicCategory}`;
    const existing = map.get(key);
    if (existing) {
      existing.entries.push(ev);
    } else {
      map.set(key, {
        facultyName: ev.facultyName.trim(),
        academicCategory: ev.academicCategory,
        academicTitle: ev.academicTitle,
        department: ev.department,
        entries: [ev],
      });
    }
  }

  const dates = Array.from(dateSet).sort((a, b) => a.localeCompare(b));
  const rows: MatrixFacultyRow[] = [];

  for (const [facultyKey, group] of map.entries()) {
    const scoresByDate: MatrixFacultyRow['scoresByDate'] = {};
    const dateGroups = new Map<string, PerformanceEvaluation[]>();

    for (const ev of group.entries) {
      const list = dateGroups.get(ev.evaluationDate) ?? [];
      list.push(ev);
      dateGroups.set(ev.evaluationDate, list);
    }

    for (const [date, list] of dateGroups.entries()) {
      const avgPerf = Math.round(
        list.reduce((s, item) => s + item.performanceScore, 0) / list.length
      );
      const avgSat = Math.round(
        list.reduce((s, item) => s + item.studentSatisfaction, 0) / list.length
      );
      scoresByDate[date] = {
        performanceScore: avgPerf,
        studentSatisfaction: avgSat,
        grade: computePerformanceGrade(avgPerf),
        count: list.length,
      };
    }

    const n = group.entries.length;
    const avgPerformance = Math.round(
      group.entries.reduce((s, e) => s + e.performanceScore, 0) / n
    );
    const avgSatisfaction = Math.round(
      group.entries.reduce((s, e) => s + e.studentSatisfaction, 0) / n
    );
    const avgCommitment = Math.round(
      group.entries.reduce((s, e) => s + e.commitmentScore, 0) / n
    );
    const avgQuality = Math.round(
      group.entries.reduce((s, e) => s + e.academicQuality, 0) / n
    );

    rows.push({
      facultyKey,
      facultyName: group.facultyName,
      academicCategory: group.academicCategory,
      academicTitle: group.academicTitle,
      department: group.department,
      scoresByDate,
      avgPerformance,
      avgSatisfaction,
      avgCommitment,
      avgQuality,
      totalEvaluations: n,
      overallGrade: computePerformanceGrade(avgPerformance),
    });
  }

  rows.sort((a, b) => b.avgPerformance - a.avgPerformance);
  return { dates, rows };
}

let activeEvaluationCategoriesRegistry: EvaluationCategoryItem[] = [];

export function setActiveEvaluationCategories(items: EvaluationCategoryItem[]): void {
  activeEvaluationCategoriesRegistry = Array.isArray(items) ? items : [];
}

export function getActiveEvaluationCategories(): EvaluationCategoryItem[] {
  return activeEvaluationCategoriesRegistry;
}

export function isBuiltInAcademicCategory(
  cat: AcademicCategory
): cat is BuiltInAcademicCategory {
  return cat === 'faculty' || cat === 'assistant';
}

export function normalizeCategoryId(raw: unknown): AcademicCategory {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (s === 'faculty' || s === 'assistant') return s;
  if (s.length >= 1 && s.length <= 64 && CATEGORY_ID_REGEX.test(s)) {
    return s;
  }
  return 'faculty';
}

export function getCategoryLabel(
  cat: AcademicCategory,
  customCategories: EvaluationCategoryItem[] = activeEvaluationCategoriesRegistry
): string {
  if (cat === 'faculty') return 'أعضاء هيئة التدريس';
  if (cat === 'assistant') return 'الهيئة المعاونة';
  if (cat === GENERAL_TOPIC_CATEGORY) return 'تقييمات أخرى (غير الدكاترة)';
  const match = customCategories.find((c) => c.id === cat);
  return match?.name || 'فئة مخصصة';
}

export function getCategoryItemLabel(
  cat: AcademicCategory,
  customCategories: EvaluationCategoryItem[] = activeEvaluationCategoriesRegistry
): string {
  if (cat === 'faculty') return 'دكتور';
  if (cat === 'assistant') return 'معيد';
  if (cat === GENERAL_TOPIC_CATEGORY) return 'بند تقييم عام';
  const match = customCategories.find((c) => c.id === cat);
  return match?.itemLabel || match?.name || 'عنصر تقييم';
}

export function getSourceLabel(source: EvaluationSource): string {
  switch (source) {
    case 'voice_ai':
      return 'مساعد صوتي';
    case 'text_ai':
      return 'مساعد نصي';
    case 'sample':
      return 'نموذج معاينة';
    default:
      return 'إدخال يدوي';
  }
}
