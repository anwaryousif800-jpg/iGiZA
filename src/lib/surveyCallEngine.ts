import {
  computePerformanceGrade,
  GENERAL_TOPIC_CATEGORY,
  getTodayIsoDate,
  type AcademicCategory,
  type EvaluationDraftInput,
  type GeneralSurveyTopicItem,
  type PerformanceEvaluation,
  type SurveyCriterionItem,
  type SurveyQuestionDraftInput,
  type SurveyQuestionItem,
  type SurveyRosterMember,
  type SurveyTargetMetric,
} from '../types/quality';

export interface SurveyCandidate {
  key: string;
  rosterId?: string;
  facultyName: string;
  academicCategory: AcademicCategory;
  academicTitle: string;
  department: string;
  courseName: string;
  previousCount: number;
  lastScore: number;
}

export type SurveyCriterionId = SurveyTargetMetric;

export interface SurveyQuestionDef {
  id: string;
  targetMetric: SurveyTargetMetric;
  shortLabel: string;
  rawQuestionText?: string;
  buildPrompt: (
    candidate: SurveyCandidate,
    isFirstQuestionOfCall: boolean,
    isFirstQuestionOfDoctor: boolean,
    prevAck?: string
  ) => string;
}

export type SurveyCallDepth = 'detailed' | 'quick';

export interface ParsedSurveyVoiceResponse {
  kind: 'rating' | 'repeat' | 'skip_question' | 'skip_doctor' | 'end_call' | 'unknown';
  rating?: number; // 1 to 5 (supports half-steps like 3.5, 4.5)
  rawText: string;
}

export interface RecordedSurveyAnswer {
  questionId: string;
  shortLabel: string;
  targetMetric: SurveyTargetMetric;
  rating: number;
}

export const SURVEY_METRIC_LABELS: Record<SurveyTargetMetric, string> = {
  work: 'الأداء في الشغل',
  students: 'التعامل ورضا الطلاب',
  commitment: 'الالتزام بالمواعيد',
  lectures: 'جودة المحاضرات والشرح',
  overall: 'التقييم العام (كل المعايير)',
};

export interface EditableSurveyCriterionOption {
  id: string;
  label: string;
  scoreBucket: SurveyTargetMetric;
  sortOrder: number;
  isDefaultFallback: boolean;
}

export const DEFAULT_SURVEY_CRITERIA: readonly EditableSurveyCriterionOption[] = [
  { id: 'default_work', label: 'الأداء في الشغل', scoreBucket: 'work', sortOrder: 1, isDefaultFallback: true },
  { id: 'default_students', label: 'التعامل ورضا الطلاب', scoreBucket: 'students', sortOrder: 2, isDefaultFallback: true },
  { id: 'default_commitment', label: 'الالتزام بالمواعيد', scoreBucket: 'commitment', sortOrder: 3, isDefaultFallback: true },
  { id: 'default_lectures', label: 'جودة المحاضرات والشرح', scoreBucket: 'lectures', sortOrder: 4, isDefaultFallback: true },
  { id: 'default_overall', label: 'التقييم العام (كل المعايير)', scoreBucket: 'overall', sortOrder: 5, isDefaultFallback: true },
];

export function resolveEditableSurveyCriteria(
  savedCriteria: SurveyCriterionItem[]
): EditableSurveyCriterionOption[] {
  if (savedCriteria.length === 0) {
    return [...DEFAULT_SURVEY_CRITERIA];
  }
  return [...savedCriteria]
    .sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label, 'ar'))
    .map((item) => ({
      id: item.id,
      label: item.label,
      scoreBucket: item.scoreBucket,
      sortOrder: item.sortOrder,
      isDefaultFallback: false,
    }));
}

const DEFAULT_OVERALL_LABEL = 'التقييم العام (كل المعايير)';

/**
 * Resolves the exact dynamic evaluation criteria columns to display in the ledger table,
 * manual entry form, KPI summary, and Excel/CSV/Word/PDF exports.
 * - Any criterion added by the user appears automatically as a column.
 * - Any criterion deleted by the user disappears automatically from tables & exports.
 * - Excludes the catch-all default "التقييم العام (كل المعايير)" column when other criteria exist
 *   to avoid duplicating the overall grade column.
 */
export function resolveTableCriteriaColumns(
  savedCriteria: SurveyCriterionItem[]
): EditableSurveyCriterionOption[] {
  const all = resolveEditableSurveyCriteria(savedCriteria);
  const filtered = all.filter(
    (c) => !(c.scoreBucket === 'overall' && c.label.trim() === DEFAULT_OVERALL_LABEL)
  );
  return filtered.length > 0 ? filtered : all;
}

export interface ParsedNoteCriterionScore {
  label: string;
  score: number;
  ratingOutOfFive?: number;
}

export interface ResolvedCriterionScore {
  score: number;
  ratingOutOfFive?: number;
  isExplicit: boolean;
}

/**
 * Extracts explicit per-criterion scores stored in evaluation notes from either:
 * 1) Voice survey calls: "استطلاع رأي صوتي (1–5) بمتوسط 5/5 (ممتاز): المقرر الدراسي 5/5 · الأداء في الشغل 4/5"
 * 2) Structured manual entries: "معايير التقييم: المقرر الدراسي 95% · الأداء في الشغل 85%"
 */
export function parseCriterionRatingsFromNotes(notes: string): {
  hasExplicitBreakdown: boolean;
  entries: ParsedNoteCriterionScore[];
} {
  const raw = (notes || '').trim();
  if (!raw) {
    return { hasExplicitBreakdown: false, entries: [] };
  }

  let breakdownText = '';
  const surveyMatch = raw.match(/استطلاع\s+رأي\s+صوتي\s*\([^)]*\)[^:]*:\s*(.+)$/);
  if (surveyMatch) {
    breakdownText = surveyMatch[1].trim();
  } else {
    const manualMatch = raw.match(/معايير\s+التقييم\s*:\s*([^\n]+)$/);
    if (manualMatch) {
      breakdownText = manualMatch[1].trim();
    }
  }

  if (!breakdownText) {
    return { hasExplicitBreakdown: false, entries: [] };
  }

  const entries: ParsedNoteCriterionScore[] = [];
  const parts = breakdownText
    .split(/\s*[·|]\s*/)
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of parts) {
    const outOfFive = part.match(/^(.+?)\s+([1-5](?:[.,]5)?)\s*\/\s*5$/);
    if (outOfFive) {
      const label = outOfFive[1].trim();
      const rating = Number(outOfFive[2].replace(',', '.'));
      if (label && Number.isFinite(rating) && rating >= 1 && rating <= 5) {
        entries.push({
          label,
          score: ratingOneToFiveToPercent(rating),
          ratingOutOfFive: rating,
        });
        continue;
      }
    }

    const percentMatch = part.match(/^(.+?)\s+(\d{1,3})\s*%$/);
    if (percentMatch) {
      const label = percentMatch[1].trim();
      const score = Math.max(0, Math.min(100, Number(percentMatch[2])));
      if (label && Number.isFinite(score)) {
        entries.push({ label, score });
      }
    }
  }

  return {
    hasExplicitBreakdown: entries.length > 0,
    entries,
  };
}

export function getBucketScoreFromEvaluation(
  ev: PerformanceEvaluation,
  bucket: SurveyTargetMetric
): number {
  switch (bucket) {
    case 'students':
      return ev.studentSatisfaction;
    case 'commitment':
      return ev.commitmentScore;
    case 'lectures':
      return ev.academicQuality;
    case 'work':
    case 'overall':
    default:
      return ev.performanceScore;
  }
}

/**
 * Resolves the accurate score for a specific active criterion column on a given evaluation row.
 * - First matches explicit per-criterion scores recorded in notes (works for custom & renamed criteria).
 * - If the evaluation came from a targeted survey/custom entry that did NOT rate this criterion,
 *   returns null so the table displays "—" instead of fabricating a score.
 * - For legacy/dictation records without an explicit breakdown, falls back to the mapped score bucket.
 */
export function resolveCriterionScoreForEvaluation(
  ev: PerformanceEvaluation,
  criterion: EditableSurveyCriterionOption
): ResolvedCriterionScore | null {
  const { hasExplicitBreakdown, entries } = parseCriterionRatingsFromNotes(ev.notes);
  if (hasExplicitBreakdown) {
    const targetNorm = normalizeArabicSurvey(criterion.label);
    const matched = entries.find((entry) => normalizeArabicSurvey(entry.label) === targetNorm);
    if (matched) {
      return {
        score: matched.score,
        ratingOutOfFive: matched.ratingOutOfFive,
        isExplicit: true,
      };
    }
    return null;
  }

  return {
    score: getBucketScoreFromEvaluation(ev, criterion.scoreBucket),
    isExplicit: false,
  };
}

export function computeAverageForCriterion(
  evaluations: PerformanceEvaluation[],
  criterion: EditableSurveyCriterionOption
): { average: number; count: number } {
  let sum = 0;
  let count = 0;
  for (const ev of evaluations) {
    const resolved = resolveCriterionScoreForEvaluation(ev, criterion);
    if (resolved !== null) {
      sum += resolved.score;
      count += 1;
    }
  }
  return {
    average: count > 0 ? Math.round(sum / count) : 0,
    count,
  };
}

export function stripStructuredCriteriaNoteSuffix(notes: string): string {
  return (notes || '')
    .replace(/\s*\n?\s*معايير\s+التقييم\s*:\s*[^\n]+$/m, '')
    .trim();
}

export const DEFAULT_SURVEY_QUESTION_TEMPLATES: SurveyQuestionDraftInput[] = [
  {
    shortLabel: 'الأداء في الشغل',
    questionText: 'من واحد لخمسة، تدي أداؤه في الشغل لـ {الاسم} كام؟',
    targetMetric: 'work',
    sortOrder: 1,
    active: true,
  },
  {
    shortLabel: 'التعامل ورضا الطلاب',
    questionText: 'بالنسبة لتعامله مع الطلاب ورضاهم عنه، {الاسم} ياخد كام من خمسة؟',
    targetMetric: 'students',
    sortOrder: 2,
    active: true,
  },
  {
    shortLabel: 'الالتزام والمواعيد',
    questionText: 'التزامه بالمواعيد والحضور في الشغل، تديله كام من خمسة؟',
    targetMetric: 'commitment',
    sortOrder: 3,
    active: true,
  },
  {
    shortLabel: 'جودة المحاضرات والشرح',
    questionText: 'جودة محاضراته وطريقة شرحه للطلاب، ياخد كام من خمسة؟',
    targetMetric: 'lectures',
    sortOrder: 4,
    active: true,
  },
];

function normalizeArabicSurvey(text: string): string {
  return text
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function stripTitleForKey(name: string): string {
  return normalizeArabicSurvey(
    name.replace(
      /^(أ\.د\.|ا\.د\.|أستاذ دكتور|استاذ دكتور|أستاذ مساعد|الدكتور|الدكتورة|الدكتوره|دكتور|دكتورة|دكتوره|د\.|الأستاذ|الاستاذ|المعيدة|المعيده|المعيد|معيدة|معيده|معيد|م\.م\.|م\.)\s*/g,
      ''
    )
  );
}

/**
 * Extracts unique doctors & teaching assistants from prior evaluations (used as fallback
 * or for 1-click import into the editable survey roster table).
 */
export function extractSurveyCandidates(evaluations: PerformanceEvaluation[]): SurveyCandidate[] {
  if (!evaluations.length) return [];

  const sorted = [...evaluations].sort((a, b) =>
    b.evaluationDate.localeCompare(a.evaluationDate)
  );
  const byKey = new Map<string, SurveyCandidate>();

  for (const ev of sorted) {
    const cleanName = ev.facultyName.trim();
    if (!cleanName) continue;
    const key = stripTitleForKey(cleanName) || normalizeArabicSurvey(cleanName);
    const existing = byKey.get(key);
    if (existing) {
      existing.previousCount += 1;
    } else {
      byKey.set(key, {
        key,
        facultyName: cleanName,
        academicCategory: ev.academicCategory,
        academicTitle: ev.academicTitle || (ev.academicCategory === 'assistant' ? 'معيد' : 'دكتور'),
        department: ev.department || 'العلوم الإدارية',
        courseName: ev.courseName || 'محاضرة أكاديمية',
        previousCount: 1,
        lastScore: ev.performanceScore,
      });
    }
  }

  return Array.from(byKey.values());
}

/**
 * Builds the active call roster strictly from the user's editable Doctors & Assistants table
 * when populated (active rows), or falls back to existing evaluations if the table is still empty.
 */
export function resolveSurveyCallCandidates(
  roster: SurveyRosterMember[],
  evaluations: PerformanceEvaluation[]
): { candidates: SurveyCandidate[]; source: 'roster' | 'evaluations' | 'empty' } {
  const activeRoster = roster.filter((m) => m.active && m.facultyName.trim().length >= 2);
  if (activeRoster.length > 0) {
    return {
      source: 'roster',
      candidates: activeRoster.map((m) => ({
        key: m.id,
        rosterId: m.id,
        facultyName: m.facultyName.trim(),
        academicCategory: m.academicCategory,
        academicTitle: m.academicTitle || (m.academicCategory === 'assistant' ? 'معيد' : 'دكتور'),
        department: m.department || 'العلوم الإدارية',
        courseName: m.courseName || 'محاضرة أكاديمية',
        previousCount: 0,
        lastScore: 0,
      })),
    };
  }

  // If the user explicitly manages rows in the roster table and deactivated all of them, respect that
  if (roster.length > 0) {
    return { source: 'empty', candidates: [] };
  }

  const fromEvals = extractSurveyCandidates(evaluations);
  if (fromEvals.length > 0) {
    return { source: 'evaluations', candidates: fromEvals };
  }

  return { source: 'empty', candidates: [] };
}

/**
 * Maps a 1-to-5 survey rating (including half-steps like 3.5 or 4.5) to an official 0-100 quality score.
 */
export function ratingOneToFiveToPercent(rating: number): number {
  const clamped = Math.max(1, Math.min(5, Math.round(rating * 2) / 2));
  const table: Record<number, number> = {
    1: 45,
    1.5: 53,
    2: 62,
    2.5: 68,
    3: 75,
    3.5: 81,
    4: 86,
    4.5: 91,
    5: 96,
  };
  return table[clamped] ?? Math.round(35 + clamped * 12.2);
}

export function describeRatingOneToFive(rating: number): string {
  if (rating >= 4.5) return 'ممتاز';
  if (rating >= 3.5) return 'جيد جداً';
  if (rating >= 2.5) return 'جيد';
  if (rating >= 1.5) return 'مقبول';
  return 'يحتاج تحسين';
}

export function formatRatingArabicSpoken(rating: number): string {
  const map: Record<number, string> = {
    1: 'واحد من خمسة',
    1.5: 'واحد ونص من خمسة',
    2: 'اتنين من خمسة',
    2.5: 'اتنين ونص من خمسة',
    3: 'تلاتة من خمسة',
    3.5: 'تلاتة ونص من خمسة',
    4: 'أربعة من خمسة',
    4.5: 'أربعة ونص من خمسة',
    5: 'خمسة من خمسة',
  };
  const rounded = Math.max(1, Math.min(5, Math.round(rating * 2) / 2));
  return map[rounded] ?? `${rounded} من خمسة`;
}

/**
 * High-accuracy Arabic voice parser for telecom-style 1-to-5 survey answers.
 */
export function parseOneToFiveAnswer(rawText: string): ParsedSurveyVoiceResponse {
  const trimmed = rawText.trim();
  const norm = normalizeArabicSurvey(trimmed);
  if (!norm) {
    return { kind: 'unknown', rawText: trimmed };
  }

  // 1. Voice call navigation commands
  if (/(انهي|انهاء|اقفل|كفايه|وقف المكالمه|خلصنا|انهاء المكالمه|قفل المكالمه)/.test(norm)) {
    return { kind: 'end_call', rawText: trimmed };
  }
  if (/(عيد|اعد|تاني|قول تاني|مش سامع|ما سمعتش|كرر|اعاده)/.test(norm)) {
    return { kind: 'repeat', rawText: trimmed };
  }
  if (/(تخطي الدكتور|عدي الدكتور|اللي بعده|الدكتور اللي بعده|سيبك منه|فوت الدكتور)/.test(norm)) {
    return { kind: 'skip_doctor', rawText: trimmed };
  }
  if (/(تخطي|عدي|فوت|السؤال اللي بعده|بلاش السؤال)/.test(norm)) {
    return { kind: 'skip_question', rawText: trimmed };
  }

  // 2. Numeric decimals & integers (e.g. "4.5", "4 من 5", "5/5", "3")
  const explicitOutOfFive = norm.match(/\b([1-5](?:[.,]5)?)\s*(?:من|\/|علي)\s*(?:5|خمسه)\b/);
  if (explicitOutOfFive) {
    const val = Number(explicitOutOfFive[1].replace(',', '.'));
    if (val >= 1 && val <= 5) return { kind: 'rating', rating: val, rawText: trimmed };
  }

  const decimalMatch = norm.match(/\b([1-5][.,]5)\b/);
  if (decimalMatch) {
    const val = Number(decimalMatch[1].replace(',', '.'));
    if (val >= 1 && val <= 5) return { kind: 'rating', rating: val, rawText: trimmed };
  }

  const digitHalfMatch = norm.match(/\b([1-4])\s*و\s*نص(?:ف)?\b/);
  if (digitHalfMatch) {
    const val = Number(digitHalfMatch[1]) + 0.5;
    if (val >= 1 && val <= 5) return { kind: 'rating', rating: val, rawText: trimmed };
  }

  // 3. Spoken Arabic numerals with optional "ونص" (match explicit "X من خمسة" before bare denominator!)
  const spokenHalves: Array<{ pattern: RegExp; val: number }> = [
    { pattern: /(?:اربعه|اربع)\s*و\s*نص(?:ف)?/, val: 4.5 },
    { pattern: /(?:تلاته|ثلاثه|تلات|ثلاث)\s*و\s*نص(?:ف)?/, val: 3.5 },
    { pattern: /(?:اتنين|اثنين)\s*و\s*نص(?:ف)?/, val: 2.5 },
    { pattern: /(?:واحد)\s*و\s*نص(?:ف)?/, val: 1.5 },
  ];
  for (const h of spokenHalves) {
    if (h.pattern.test(norm)) {
      return { kind: 'rating', rating: h.val, rawText: trimmed };
    }
  }

  const spokenOutOfFive: Array<{ pattern: RegExp; val: number }> = [
    { pattern: /(?:واحد)\s*(?:من|علي|\/)\s*(?:5|خمسه)/, val: 1 },
    { pattern: /(?:اتنين|اثنين)\s*(?:من|علي|\/)\s*(?:5|خمسه)/, val: 2 },
    { pattern: /(?:تلاته|ثلاثه|تلات|ثلاث)\s*(?:من|علي|\/)\s*(?:5|خمسه)/, val: 3 },
    { pattern: /(?:اربعه|اربع)\s*(?:من|علي|\/)\s*(?:5|خمسه)/, val: 4 },
    { pattern: /(?:خمسه|خمس)\s*(?:من|علي|\/)\s*(?:5|خمسه)/, val: 5 },
  ];
  for (const sp of spokenOutOfFive) {
    if (sp.pattern.test(norm)) {
      return { kind: 'rating', rating: sp.val, rawText: trimmed };
    }
  }

  // Strip trailing denominator "من خمسة / من 5" before matching standalone spoken numbers
  const numeratorNorm = norm.replace(/\s*(?:من|علي|\/)\s*(?:5|خمسه)\b/g, '').trim();
  const spokenIntegers: Array<{ pattern: RegExp; val: number }> = [
    { pattern: /(?:^|\s)(?:خمسه|خمس|فايف|five)(?=\s|$|[،,.])/, val: 5 },
    { pattern: /(?:^|\s)(?:اربعه|اربع|فور|four)(?=\s|$|[،,.])/, val: 4 },
    { pattern: /(?:^|\s)(?:تلاته|ثلاثه|تلات|ثلاث|ثري|three)(?=\s|$|[،,.])/, val: 3 },
    { pattern: /(?:^|\s)(?:اتنين|اثنين|تو|two)(?=\s|$|[،,.])/, val: 2 },
    { pattern: /(?:^|\s)(?:واحد|ون|one)(?=\s|$|[،,.])/, val: 1 },
  ];
  for (const sp of spokenIntegers) {
    if (sp.pattern.test(numeratorNorm)) {
      return { kind: 'rating', rating: sp.val, rawText: trimmed };
    }
  }

  // Bare digit 1..5 anywhere in short utterance
  const bareDigit = norm.match(/(?:^|\s)([1-5])(?=\s|$|[،,.])/);
  if (bareDigit) {
    return { kind: 'rating', rating: Number(bareDigit[1]), rawText: trimmed };
  }

  // 4. Out-of-10 conversion if user says "8 من 10"
  const outOfTen = norm.match(/\b(10|[1-9])\s*(?:من|\/|علي)\s*(?:10|عشره)\b/);
  if (outOfTen) {
    const scaled = Math.max(1, Math.min(5, Math.round((Number(outOfTen[1]) / 2) * 2) / 2));
    return { kind: 'rating', rating: scaled, rawText: trimmed };
  }

  // 5. Qualitative Arabic sentiment fallback (negation-first!)
  if (
    /(وحش|ضعيف|سيء|سيئ|مش كويس|ليس كويس|مقصر|تعبان|فاشل|زفت|غير ملتزم|غير منضبط|مش ملتزم|بيغيب)/.test(
      norm
    )
  ) {
    return { kind: 'rating', rating: 1, rawText: trimmed };
  }
  if (/(مقبول|نص نص|مش قد كده|عادي|ماشي حاله|يمشي الحال)/.test(norm)) {
    return { kind: 'rating', rating: 2, rawText: trimmed };
  }
  if (/(متوسط|معقول|لا باس|لاباس)/.test(norm)) {
    return { kind: 'rating', rating: 3, rawText: trimmed };
  }
  if (/(ممتاز|هايل|رائع|روعه|زي الفل|ميه ميه|عشره علي عشره|فوق الممتاز|توب|عظيم)/.test(norm)) {
    return { kind: 'rating', rating: 5, rawText: trimmed };
  }
  if (/(جيد جدا|كويس جدا|كويس اوي|شاطر|حلو جدا|عالي|تمام التمام|محترم جدا)/.test(norm)) {
    return { kind: 'rating', rating: 4, rawText: trimmed };
  }
  if (/(جيد|كويس|حلو|تمام|ملتزم|منتظم|مبسوطين)/.test(norm)) {
    return { kind: 'rating', rating: 3, rawText: trimmed };
  }

  return { kind: 'unknown', rawText: trimmed };
}

function interpolateCustomQuestion(template: string, candidate: SurveyCandidate): string {
  const hasNamePlaceholder = /\{الاسم\}|\{الدكتور\}|\{name\}/i.test(template);
  const replaced = template
    .replace(/\{الاسم\}|\{الدكتور\}|\{name\}/gi, candidate.facultyName)
    .replace(/\{القسم\}|\{department\}/gi, candidate.department)
    .trim();
  return hasNamePlaceholder ? replaced : replaced;
}

/**
 * Resolves the spoken question sequence:
 * - Uses active custom questions from the user's editable Questions Table when present.
 * - Otherwise falls back cleanly to the built-in warm 4-question (detailed) or 1-question (quick) script.
 */
export function resolveSurveyQuestions(
  customQuestions: SurveyQuestionItem[],
  depth: SurveyCallDepth
): { questions: SurveyQuestionDef[]; isCustom: boolean } {
  const activeCustom = [...customQuestions]
    .filter((q) => q.active && q.questionText.trim().length >= 3)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  if (activeCustom.length > 0) {
    return {
      isCustom: true,
      questions: activeCustom.map((item) => ({
        id: item.id,
        targetMetric: item.targetMetric,
        shortLabel: item.shortLabel || SURVEY_METRIC_LABELS[item.targetMetric],
        rawQuestionText: item.questionText,
        buildPrompt: (candidate, isFirstOfCall, isFirstOfDoctor, prevAck) => {
          const rendered = interpolateCustomQuestion(item.questionText, candidate);
          const mentionsName =
            rendered.includes(candidate.facultyName) ||
            /\{الاسم\}|\{الدكتور\}|\{name\}/i.test(item.questionText);
          const hasScaleHint = /(1|واحد).*(5|خمسه|خمسة)/.test(rendered);
          const questionBody = hasScaleHint ? rendered : `${rendered} (من واحد لخمسة)`;

          if (isFirstOfCall) {
            const intro = mentionsName
              ? `أهلاً يا صديقي، منور الدنيا! يلا نبدأ مكالمة استطلاع الرأي على طول.`
              : `أهلاً يا صديقي، منور الدنيا! يلا نبدأ مكالمة استطلاع الرأي. نبدأ بـ ${candidate.facultyName} في قسم ${candidate.department}:`;
            return `${intro} ${questionBody}`;
          }

          if (isFirstOfDoctor) {
            const intro = mentionsName
              ? `${prevAck ? `${prevAck} ` : ''}ندخل دلوقتي على ${candidate.facultyName}:`
              : `${prevAck ? `${prevAck} ` : ''}ندخل دلوقتي على ${candidate.facultyName} في قسم ${candidate.department}:`;
            return `${intro} ${questionBody}`;
          }

          return `${prevAck ? `${prevAck} ` : ''}${questionBody}`;
        },
      })),
    };
  }

  return {
    isCustom: false,
    questions: getSurveyQuestions(depth),
  };
}

/**
 * Default warm Egyptian-Arabic questions when the user hasn't added custom questions yet.
 */
export function getSurveyQuestions(depth: SurveyCallDepth): SurveyQuestionDef[] {
  if (depth === 'quick') {
    return [
      {
        id: 'overall',
        targetMetric: 'overall',
        shortLabel: 'التقييم العام',
        buildPrompt: (candidate, isFirst, _isFirstDoc, prevAck) => {
          if (isFirst) {
            return `أهلاً يا صديقي، نورتني والله! يلا نبدأ سوا استطلاع الرأي السريع على دكاترتنا. أول واحد معانا ${candidate.facultyName} في قسم ${candidate.department}: من واحد لخمسة، تدي تقييمه العام النهارده كام؟`;
          }
          return `${prevAck ? `${prevAck} ` : ''}اللي بعده معانا ${candidate.facultyName} في قسم ${candidate.department}، من واحد لخمسة تديله كام يا غالي؟`;
        },
      },
    ];
  }

  return [
    {
      id: 'work',
      targetMetric: 'work',
      shortLabel: 'الأداء في الشغل',
      buildPrompt: (candidate, isFirst, _isFirstDoc, prevAck) => {
        if (isFirst) {
          return `أهلاً يا صديقي، منور الدنيا! يلا نبدأ سوا مكالمة استطلاع الرأي، هسألك وتقولي من واحد لخمسة على طول. نبدأ بـ ${candidate.facultyName} في قسم ${candidate.department}: أول سؤال، تدي أداؤه في الشغل كام من خمسة؟`;
        }
        return `${prevAck ? `${prevAck} ` : ''}ندخل دلوقتي على ${candidate.facultyName} في قسم ${candidate.department}: من واحد لخمسة، تقييمك لأداؤه في الشغل كام؟`;
      },
    },
    {
      id: 'students',
      targetMetric: 'students',
      shortLabel: 'التعامل ورضا الطلاب',
      buildPrompt: (candidate, _isFirst, _isFirstDoc, prevAck) =>
        `${prevAck ? `${prevAck} ` : ''}طب وبالنسبة لتعامله مع الطلاب ورضاهم عنه، تدي ${candidate.facultyName} كام من خمسة؟`,
    },
    {
      id: 'commitment',
      targetMetric: 'commitment',
      shortLabel: 'الالتزام والمواعيد',
      buildPrompt: (_candidate, _isFirst, _isFirstDoc, prevAck) =>
        `${prevAck ? `${prevAck} ` : ''}جميل الكلام. طب التزامه بالمواعيد والحضور، ياخد كام من خمسة؟`,
    },
    {
      id: 'lectures',
      targetMetric: 'lectures',
      shortLabel: 'جودة المحاضرات والشرح',
      buildPrompt: (candidate, _isFirst, _isFirstDoc, prevAck) =>
        `${prevAck ? `${prevAck} ` : ''}آخر سؤال لـ ${candidate.facultyName}: جودة محاضراته وطريقة شرحه، تديله كام من خمسة؟`,
    },
  ];
}

export function buildFriendlyAck(rating: number, shortLabel: string): string {
  const spoken = formatRatingArabicSpoken(rating);
  if (rating >= 4.5) {
    return `يا سلام، ${spoken} في ${shortLabel}، حاجة تفرح بجد!`;
  }
  if (rating >= 3.5) {
    return `تمام يا باشا، سجلناله ${spoken} في ${shortLabel}.`;
  }
  if (rating >= 2.5) {
    return `وصلت يا صديقي، ${spoken} في ${shortLabel}.`;
  }
  return `تمام فهمتك، سجلنا ${spoken} في ${shortLabel} عشان نتابعها كويس.`;
}

function avgNums(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return nums.reduce((s, n) => s + n, 0) / nums.length;
}

/**
 * Converts recorded survey answers (supporting any number of custom questions!)
 * into a clean EvaluationDraftInput ready for Cloud Firestore.
 */
export function buildEvaluationDraftFromRecordedAnswers(
  candidate: SurveyCandidate,
  recorded: RecordedSurveyAnswer[]
): EvaluationDraftInput {
  const byMetric: Record<SurveyTargetMetric, number[]> = {
    work: [],
    students: [],
    commitment: [],
    lectures: [],
    overall: [],
  };

  for (const ans of recorded) {
    byMetric[ans.targetMetric].push(ans.rating);
  }

  const allRatings = recorded.map((r) => r.rating);
  const globalAvg = avgNums(allRatings) ?? 3;
  const overallAvg = avgNums(byMetric.overall);

  const workR = avgNums(byMetric.work) ?? overallAvg ?? globalAvg;
  const studentsR = avgNums(byMetric.students) ?? overallAvg ?? globalAvg;
  const commitR = avgNums(byMetric.commitment) ?? overallAvg ?? workR;
  const lecturesR = avgNums(byMetric.lectures) ?? overallAvg ?? studentsR;

  const performanceScore = ratingOneToFiveToPercent(workR);
  const studentSatisfaction = ratingOneToFiveToPercent(studentsR);
  const commitmentScore = ratingOneToFiveToPercent(commitR);
  const academicQuality = ratingOneToFiveToPercent(lecturesR);
  const performanceGrade = computePerformanceGrade(performanceScore);

  const avgFive = Number(globalAvg.toFixed(1));
  const breakdown = recorded.map((r) => `${r.shortLabel} ${r.rating}/5`).join(' · ');
  const notes = `استطلاع رأي صوتي (1–5) بمتوسط ${avgFive}/5 (${describeRatingOneToFive(avgFive)}): ${breakdown}`.slice(
    0,
    980
  );

  return {
    facultyName: candidate.facultyName,
    academicCategory: candidate.academicCategory,
    academicTitle: candidate.academicTitle,
    department: candidate.department,
    courseName: candidate.courseName,
    evaluationDate: getTodayIsoDate(),
    performanceScore,
    studentSatisfaction,
    commitmentScore,
    academicQuality,
    performanceGrade,
    notes,
    source: 'voice_ai',
    voiceTranscript: `مكالمة استطلاع رأي (1–5) — ${candidate.facultyName}: متوسط ${avgFive} من 5`,
  };
}

/**
 * Backward-compatible helper for fixed criterion map inputs.
 */
export function buildEvaluationDraftFromSurvey(
  candidate: SurveyCandidate,
  answers: Partial<Record<SurveyCriterionId, number>>
): EvaluationDraftInput {
  const recorded: RecordedSurveyAnswer[] = [];
  (Object.entries(answers) as Array<[SurveyCriterionId, number | undefined]>).forEach(
    ([metric, rating]) => {
      if (typeof rating === 'number') {
        recorded.push({
          questionId: metric,
          shortLabel: SURVEY_METRIC_LABELS[metric],
          targetMetric: metric,
          rating,
        });
      }
    }
  );
  return buildEvaluationDraftFromRecordedAnswers(candidate, recorded);
}

/**
 * Builds the warm Egyptian-Arabic spoken prompt for a general (non-doctor) survey topic
 * such as "المقرر الدراسي", "المعامل والقاعات", "شؤون الطلاب", etc.
 */
export function buildGeneralTopicPrompt(
  topic: Pick<GeneralSurveyTopicItem, 'topicName' | 'questionText'>,
  isFirstOfCall: boolean,
  prevAck?: string
): string {
  const cleanQ = topic.questionText.trim() || `ما رأيك في ${topic.topicName} من واحد لخمسة؟`;
  const hasScaleHint = /(1|واحد).*(5|خمسه|خمسة)/.test(cleanQ);
  const questionBody = hasScaleHint ? cleanQ : `${cleanQ} (من واحد لخمسة)`;

  if (isFirstOfCall) {
    return `أهلاً يا صديقي، منور الدنيا! يلا نبدأ مكالمة التقييم العام، هسألك وتقولي من واحد لخمسة على طول. أول حاجة معانا عن ${topic.topicName}: ${questionBody}`;
  }
  return `${prevAck ? `${prevAck} ` : ''}ندخل دلوقتي على ${topic.topicName}: ${questionBody}`;
}

/**
 * Converts a single answered general (non-doctor) survey topic into a clean EvaluationDraftInput
 * stored under the dedicated GENERAL_TOPIC_CATEGORY ('general_topic') so it populates its own standalone table.
 */
export function buildEvaluationDraftFromGeneralTopicRating(
  topic: Pick<GeneralSurveyTopicItem, 'topicName' | 'questionText' | 'groupName'>,
  rating: number,
  sessionLabel?: string
): EvaluationDraftInput {
  const rounded = Math.max(1, Math.min(5, Math.round(rating * 2) / 2));
  const pct = ratingOneToFiveToPercent(rounded);
  const grade = computePerformanceGrade(pct);
  const group = (topic.groupName || '').trim() || 'تقييمات عامة';
  const cleanSession = (sessionLabel || '').trim();
  const cleanQuestion = (topic.questionText || '').trim();
  const notes = `مكالمة تقييم عام (1–5) — ${rounded}/5 (${describeRatingOneToFive(rounded)}): ${cleanQuestion}${
    cleanSession ? ` · ${cleanSession}` : ''
  }`.slice(0, 980);

  return {
    facultyName: topic.topicName.trim(),
    academicCategory: GENERAL_TOPIC_CATEGORY,
    academicTitle: 'بند تقييم عام',
    department: group,
    courseName: (cleanSession || cleanQuestion).slice(0, 120),
    evaluationDate: getTodayIsoDate(),
    performanceScore: pct,
    studentSatisfaction: pct,
    commitmentScore: pct,
    academicQuality: pct,
    performanceGrade: grade,
    notes,
    source: 'voice_ai',
    voiceTranscript: `مكالمة تقييم عام (1–5) — ${topic.topicName.trim()}: ${rounded} من 5`,
  };
}

/**
 * Extracts the 1-to-5 star rating for a general topic record from its saved notes,
 * or converts the percentage score back to a clean 1..5 half-step value.
 */
export function extractGeneralTopicRatingOutOfFive(
  notes: string,
  fallbackPercent: number
): number {
  const m = (notes || '').match(/([1-5](?:[.,]5)?)\s*\/\s*5/);
  if (m) {
    const val = Number(m[1].replace(',', '.'));
    if (Number.isFinite(val) && val >= 1 && val <= 5) {
      return val;
    }
  }
  const approx = Math.max(1, Math.min(5, Math.round(((fallbackPercent - 35) / 12.2) * 2) / 2));
  return approx;
}

