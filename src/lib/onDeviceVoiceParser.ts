import {
  computePerformanceGrade,
  getTodayIsoDate,
  type AssistantApiResponse,
  type PerformanceEvaluation,
} from '../types/quality';

interface QualitativeMatch {
  score: number;
  label: string;
}

const POSITIVE_EXCELLENT_RE =
  /(ممتاز|ممتازة|ممتازه|هايل|هايلة|هايله|رائع|رائعة|رائعه|روعة|روعه|عظيم|فوق الممتاز|متميز|متميزة|متميزه|توب|خرافي|مبهر|فوق الرائع)/;
const VERY_GOOD_RE =
  /(جيد جدا|جيد جداً|كويس جدا|كويس جداً|كويسة جدا|كويسة جداً|حلو جدا|حلو جداً|عالي جدا|عالي جداً|عالي|مبسوطين منه جدا|مبسوطين جداً|مبسوطين منه|راضيين جدا|راضيين جداً|راضين جدا|محترم جدا|مرتفع)/;
const GOOD_RE =
  /(كويس|كويسة|كويسه|جيد|جيدة|جيده|حلو|حلوة|حلوه|مقبول جدا|مرضي|راضيين|راضين|مبسوطين|ملتزم|منتظم|شاطر|واضح)/;
const AVERAGE_RE =
  /(متوسط|متوسطة|متوسطه|عادي|عادية|عاديه|نص نص|مقبول|مقبولة|مقبوله|شوية|معقول|ماشي حاله)/;
const WEAK_RE =
  /(ضعيف|ضعيفة|ضعيفه|وحش|وحشة|وحشه|سيء|سيئ|سيئة|سيئه|مش كويس|مش راضيين|مش راضين|مش مبسوطين|متدني|غير ملتزم|بيغيب|محتاج متابعة|تعبان|سيء جدا|ضعيف جدا)/;

const DEPARTMENT_KEYWORDS: Array<{ pattern: RegExp; department: string }> = [
  { pattern: /(محاسب|مراجع|ضرائب|تكاليف)/, department: 'المحاسبة والمراجعة' },
  { pattern: /(اداره|إدارة|ادارة|اعمال|أعمال|تسويق|موارد بشرية|تمويل|استراتيج)/, department: 'إدارة الأعمال' },
  { pattern: /(نظم|معلومات|برمج|حاسب|قواعد بيانات|كمبيوتر|تكنولوجيا)/, department: 'نظم المعلومات الإدارية' },
  { pattern: /(اقتصاد|علوم سياسية|سياسة|كلي|جزئي)/, department: 'الاقتصاد والعلوم السياسية' },
  { pattern: /(قانون|تشريع|تجاري)/, department: 'القانون والتشريعات الإدارية' },
  { pattern: /(رياض|احصاء|إحصاء|كمي)/, department: 'الرياضيات والإحصاء والتأمين' },
  { pattern: /(لغة|لغه|انجليز|إنجليز|فرنس)/, department: 'اللغات والمهارات الأكاديمية' },
];

function extractExplicitPercent(text: string): number | null {
  const match = text.match(/(\d{1,3})\s*(?:%|في المية|في الميه|بالمية|بالميه|درجة|درجه)/);
  if (!match) return null;
  const val = Number(match[1]);
  if (Number.isFinite(val) && val >= 0 && val <= 100) return val;
  return null;
}

function scoreFromQualitative(text: string, fallback = 82): QualitativeMatch {
  const explicit = extractExplicitPercent(text);
  if (explicit !== null) {
    return { score: explicit, label: computePerformanceGrade(explicit) };
  }
  if (WEAK_RE.test(text)) return { score: 52, label: 'يحتاج تحسين' };
  if (AVERAGE_RE.test(text)) return { score: 70, label: 'مقبول' };
  if (POSITIVE_EXCELLENT_RE.test(text)) return { score: 95, label: 'ممتاز' };
  if (VERY_GOOD_RE.test(text)) return { score: 88, label: 'جيد جداً' };
  if (GOOD_RE.test(text)) return { score: 80, label: 'جيد' };
  return { score: fallback, label: computePerformanceGrade(fallback) };
}

function extractDate(text: string): string {
  const isoMatch = text.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1];

  const today = new Date();
  if (/(امبارح|أمس|امس|البارحة|البارحه)/.test(text)) {
    today.setDate(today.getDate() - 1);
    return today.toISOString().slice(0, 10);
  }
  if (/(أول امبارح|اول امبارح|قبل أمس|قبل امس)/.test(text)) {
    today.setDate(today.getDate() - 2);
    return today.toISOString().slice(0, 10);
  }
  return getTodayIsoDate();
}

function extractCategoryAndTitle(text: string): {
  category: 'faculty' | 'assistant';
  title: string;
} {
  if (/(المعيدة|المعيده|معيدة|معيده)/.test(text)) {
    return { category: 'assistant', title: 'معيدة' };
  }
  if (/(المعيد|معيد|المهندس|مهندس)/.test(text)) {
    return { category: 'assistant', title: 'معيد' };
  }
  if (/(المدرس المساعد|مدرس مساعد|م\.م\.)/.test(text)) {
    return { category: 'assistant', title: 'مدرس مساعد' };
  }
  if (/(أستاذ مساعد|استاذ مساعد)/.test(text)) {
    return { category: 'faculty', title: 'أستاذ مساعد' };
  }
  if (/(أستاذ دكتور|استاذ دكتور|أ\.د\.|ا\.د\.)/.test(text)) {
    return { category: 'faculty', title: 'أستاذ' };
  }
  if (/(الدكتورة|الدكتوره|دكتورة|دكتوره|د\.)/.test(text)) {
    return { category: 'faculty', title: 'مدرس' };
  }
  return { category: 'faculty', title: 'عضو هيئة تدريس' };
}

function extractDepartment(text: string): string {
  const explicitDept = text.match(/(?:بقسم|في قسم|قسم)\s+([\u0600-\u06FF\s]{3,38}?)(?=\s+(?:في|عن|بتاريخ|النهارده|اليوم|أداؤه|ادائه|والطلاب|والمادة|بمادة)|$|[،,.])/);
  if (explicitDept && explicitDept[1].trim().length >= 3) {
    return explicitDept[1].trim();
  }
  for (const item of DEPARTMENT_KEYWORDS) {
    if (item.pattern.test(text)) return item.department;
  }
  return 'وحدة ضمان الجودة';
}

function extractCourse(text: string): string {
  const courseMatch = text.match(
    /(?:محاضرة|محاضره|سكشن|مادة|ماده|مقرر)\s+([\u0600-\u06FF0-9\s]{2,42}?)(?=\s+(?:بقسم|في قسم|قسم|والطلاب|وكان|وكانت|النهارده|اليوم|بتاريخ|أداؤه|اداؤه)|$|[،,.])/
  );
  if (courseMatch && courseMatch[1].trim().length >= 2) {
    return courseMatch[1].trim();
  }
  return 'محاضرة أكاديمية';
}

function extractFacultyName(text: string, existingNames: string[]): string {
  // Check if an existing recorded name is mentioned
  const normalized = text.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');
  for (const existing of existingNames) {
    const cleanExisting = existing
      .replace(/^(أ\.د\.|د\.|م\.م\.|م\.)\s*/g, '')
      .trim();
    const normExisting = cleanExisting.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');
    if (normExisting.length >= 4 && normalized.includes(normExisting)) {
      return existing;
    }
  }

  const titlePrefixMatch = text.match(
    /(?:أ\.د\.|ا\.د\.|أستاذ دكتور|استاذ دكتور|الدكتور|الدكتورة|الدكتوره|دكتور|دكتورة|دكتوره|د\.|الأستاذ|الاستاذ|المعيد|المعيدة|المعيده|معيد|معيدة|معيده|المدرس المساعد|مدرس مساعد|م\.م\.|م\.)\s+([\u0600-\u06FF]+(?:\s+[\u0600-\u06FF]+){0,3})/
  );

  if (titlePrefixMatch) {
    const rawWords = titlePrefixMatch[1].trim().split(/\s+/);
    const stopWords = new Set([
      'النهارده',
      'النهاردة',
      'اليوم',
      'امبارح',
      'أمس',
      'امس',
      'أداؤه',
      'ادائه',
      'أدائه',
      'اداؤه',
      'أداؤها',
      'ادائها',
      'أدائها',
      'اداؤها',
      'في',
      'عن',
      'كان',
      'كانت',
      'ممتاز',
      'كويس',
      'جيد',
      'متوسط',
      'ضعيف',
      'وحش',
      'بقسم',
      'قسم',
      'بتاريخ',
    ]);
    const nameTokens: string[] = [];
    for (const w of rawWords) {
      if (stopWords.has(w)) break;
      nameTokens.push(w);
      if (nameTokens.length >= 3) break;
    }
    if (nameTokens.length >= 1) {
      const prefix = /(المعيدة|المعيده|معيدة|معيده|المعيد|معيد)/.test(titlePrefixMatch[0])
        ? 'م.'
        : /(مدرس مساعد|م\.م\.)/.test(titlePrefixMatch[0])
          ? 'م.م.'
          : /(أ\.د\.|أستاذ دكتور|استاذ دكتور)/.test(titlePrefixMatch[0])
            ? 'أ.د.'
            : 'د.';
      return `${prefix} ${nameTokens.join(' ')}`;
    }
  }

  return '';
}

function isQueryOnly(text: string): boolean {
  return (
    /(كم |كام |مين |ما هو |ما هي |ملخص|إحصائ|احصائ|أعلى |اعلى |أفضل |افضل |تقرير|عرض )/.test(
      text
    ) &&
    !/(أداؤه|ادائه|أداؤها|ادائها|سجل|سجّل|قيّم|قيم |تقييم ل|النهارده.*(?:ممتاز|كويس|جيد|متوسط|ضعيف|وحش))/.test(
      text
    )
  );
}

/**
 * Deterministic Arabic evaluation engine that runs 100% locally inside the Android/iOS APK
 * when no remote Cloud Gemini backend URL (VITE_API_BASE_URL) is configured yet.
 */
export function parseArabicCommandLocally(
  text: string,
  evaluations: PerformanceEvaluation[]
): AssistantApiResponse {
  const trimmed = text.trim();
  const existingNames = Array.from(new Set(evaluations.map((e) => e.facultyName)));

  if (isQueryOnly(trimmed)) {
    if (evaluations.length === 0) {
      return {
        action: 'answer_query',
        transcript: trimmed,
        assistantReply:
          'لا توجد تقييمات مسجلة حالياً على الهاتف. يمكنك إملاء أول تقييم صوتياً أو نصياً وسأحفظه فوراً.',
        evaluations: [],
        audioReplyBase64: null,
      };
    }
    const avgPerf = Math.round(
      evaluations.reduce((s, e) => s + e.performanceScore, 0) / evaluations.length
    );
    const avgSat = Math.round(
      evaluations.reduce((s, e) => s + e.studentSatisfaction, 0) / evaluations.length
    );
    const best = [...evaluations].sort((a, b) => b.performanceScore - a.performanceScore)[0];
    return {
      action: 'answer_query',
      transcript: trimmed,
      assistantReply: `لديك حالياً ${evaluations.length} تقييم مسجل؛ متوسط الأداء العام ${computePerformanceGrade(avgPerf)} (${avgPerf}%) ومتوسط رضا الطلاب ${computePerformanceGrade(avgSat)} (${avgSat}%)، وأعلى تقييم مسجل هو ${best.facultyName} بتقدير ${best.performanceGrade} (${best.performanceScore}%).`,
      evaluations: [],
      audioReplyBase64: null,
    };
  }

  const facultyName = extractFacultyName(trimmed, existingNames);
  if (!facultyName) {
    return {
      action: 'clarify',
      transcript: trimmed,
      assistantReply:
        'من فضلك اذكر اسم الدكتور أو المعيد مع وصف الأداء (مثال: «الدكتور طارق الشافعي النهارده أداؤه ممتاز والطلاب مبسوطين منه جداً في محاضرة المحاسبة»).',
      evaluations: [],
      audioReplyBase64: null,
    };
  }

  const { category, title } = extractCategoryAndTitle(trimmed);
  const department = extractDepartment(trimmed);
  const courseName = extractCourse(trimmed);
  const evaluationDate = extractDate(trimmed);

  // Split student satisfaction clause if present for finer accuracy
  const studentClauseMatch = trimmed.match(/(?:والطلاب|الطلاب|رضا الطلاب|الطلبة)[^،.]*/);
  const perfBase = scoreFromQualitative(trimmed, 82);
  const satBase = studentClauseMatch
    ? scoreFromQualitative(studentClauseMatch[0], perfBase.score)
    : { score: Math.max(45, Math.min(98, perfBase.score - 1)), label: perfBase.label };

  const commitmentBoost = /(ملتزم|منتظم|في موعد|بالوقت)/.test(trimmed)
    ? Math.min(98, Math.max(perfBase.score + 3, 92))
    : /(متأخر|بيغيب|غير ملتزم)/.test(trimmed)
      ? Math.min(perfBase.score, 58)
      : perfBase.score;

  const academicQuality = Math.max(45, Math.min(98, Math.round((perfBase.score + satBase.score) / 2)));
  const grade = computePerformanceGrade(perfBase.score);

  return {
    action: 'create_evaluations',
    transcript: trimmed,
    assistantReply: `تم تسجيل تقييم ${facultyName} (${department}) بتاريخ ${evaluationDate} بتقدير «${grade}» ومستوى رضا طلاب «${computePerformanceGrade(satBase.score)}» وحفظه مباشرةً في السجل.`,
    evaluations: [
      {
        facultyName,
        academicCategory: category,
        academicTitle: title,
        department,
        courseName,
        evaluationDate,
        performanceScore: perfBase.score,
        studentSatisfaction: satBase.score,
        commitmentScore: commitmentBoost,
        academicQuality,
        performanceGrade: grade,
        notes: trimmed.slice(0, 950),
      },
    ],
    audioReplyBase64: null,
  };
}
