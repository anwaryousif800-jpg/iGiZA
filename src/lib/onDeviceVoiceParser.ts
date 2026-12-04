import {
  computePerformanceGrade,
  getTodayIsoDate,
  type AssistantApiResponse,
  type PerformanceEvaluation,
} from '../types/quality';

function normalizeArabic(text: string): string {
  return text
    .replace(/[\u064B-\u065F\u0670]/g, '') // strip tashkeel
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/\s+/g, ' ')
    .trim();
}

const DEPARTMENT_KEYWORDS: Array<{ pattern: RegExp; department: string }> = [
  { pattern: /(محاسب|مراجع|ضرائب|تكاليف|ميزاني)/, department: 'المحاسبة والمراجعة' },
  {
    pattern: /(اداره|اداره الاعمال|اعمال|تسويق|موارد بشريه|تمويل|استراتيج|مشروعات)/,
    department: 'إدارة الأعمال',
  },
  {
    pattern: /(نظم|معلومات|برمج|حاسب|قواعد بيانات|كمبيوتر|تكنولوجيا|ذكاء اصطناعي|شبكات)/,
    department: 'نظم المعلومات الإدارية',
  },
  {
    pattern: /(اقتصاد|علوم سياسيه|سياسه|اقتصاد كلي|اقتصاد جزئي|تنميه)/,
    department: 'الاقتصاد والعلوم السياسية',
  },
  { pattern: /(قانون|تشريع|تجاري|مدني|اداري)/, department: 'القانون والتشريعات الإدارية' },
  { pattern: /(رياض|احصاء|تامين|كمي|بحوث عمليات)/, department: 'الرياضيات والإحصاء والتأمين' },
  { pattern: /(لغه|انجليز|فرنس|مهارات|اتصال)/, department: 'اللغات والمهارات الأكاديمية' },
];

const SPOKEN_ARABIC_NUMBERS: Array<{ pattern: RegExp; value: number }> = [
  { pattern: /خمسه و\s*تسعين/, value: 95 },
  { pattern: /تسعين/, value: 90 },
  { pattern: /خمسه و\s*تمانين|خمسه و\s*ثمانين/, value: 85 },
  { pattern: /تمانين|ثمانين/, value: 80 },
  { pattern: /خمسه و\s*سبعين/, value: 75 },
  { pattern: /سبعين/, value: 70 },
  { pattern: /خمسه و\s*ستين/, value: 65 },
  { pattern: /ستين/, value: 60 },
  { pattern: /خمسه و\s*خمسين/, value: 55 },
  { pattern: /خمسين/, value: 50 },
  { pattern: /اربعين/, value: 40 },
  { pattern: /عشره من عشره/, value: 100 },
  { pattern: /تسعه من عشره/, value: 90 },
  { pattern: /تمانيه من عشره|ثمانيه من عشره/, value: 80 },
  { pattern: /سبعه من عشره/, value: 70 },
  { pattern: /سته من عشره/, value: 60 },
  { pattern: /خمسه من عشره/, value: 50 },
  { pattern: /(?:^|\s)(?:ميه|مائه|مئه)(?:\s+(?:في الميه|بالميه)|%)?(?=\s|$|[،,.])/, value: 100 },
];

// Negation-first, high-precision Egyptian & MSA Arabic sentiment rules
const STRONG_NEGATIVE_RE =
  /(وحش جدا|ضعيف جدا|سيء جدا|سيئ جدا|مش كويس خالص|مش راضيين خالص|بيشتكوا منه|مقصر جدا|كارثه|فاشل|زفت|تعبان جدا|متدني جدا|غير ملتزم نهائيا|بيغيب كتير|مش فاهمين منه حاجه)/;
const NEGATIVE_RE =
  /(مش كويس|مش حلو|مش تمام|مش ممتاز|مش جيد|مش راضيين|مش راضين|مش مبسوطين|غير راض|غير ملتزم|مش ملتزم|مش قد كده|ضعيف|وحش|سيء|سيئ|متدني|مقصر|بيغيب|بيتأخر|بيتاخر|متأخر|متاخر|محتاج متابعه|محتاج تحسين|شكوي|شكاوي|تعبان|بطيء|سريع زياده|مش واضح)/;
const AVERAGE_RE =
  /(متوسط|نص نص|عادي|مقبول|معقول|ماشي حاله|شويه|الي حد ما|لا باس|لاباس|مش بطال|يمشي الحال|متذبذب)/;
const EXCELLENT_RE =
  /(ممتاز|هايل|رائع|روعه|عظيم|فوق الممتاز|متميز جدا|متميز|توب|خرافي|مبهر|فوق الرائع|زي الفل|مبسوطين منه جدا|راضيين عنه تماما|اعلي مستوي|التزام كامل|ممتازه|هايله|رائعه)/;
const VERY_GOOD_RE =
  /(جيد جدا|كويس جدا|كويسه جدا|حلو جدا|حلوه جدا|عالي جدا|عالي|مرتفع|محترم جدا|شاطر جدا|مبسوطين جدا|مبسوطين منه|راضيين جدا|راضين جدا|مظبوط جدا|قوي جدا|تفاعل عالي|تفاعل ممتاز)/;
const GOOD_RE =
  /(كويس|كويسه|جيد|جيده|حلو|حلوه|مرضي|راضيين|راضين|مبسوطين|ملتزم|منتظم|شاطر|واضح|منظم|تفاعل كويس|شرحه حلو|شرحه واضح|محترم)/;

function extractExplicitPercent(normText: string): number | null {
  const digitMatch = normText.match(
    /(\d{1,3})\s*(?:%|في الميه|بالميه|درجه|نقطه)?(?=\s|$|[،,.])/
  );
  if (digitMatch) {
    const num = Number(digitMatch[1]);
    if (Number.isFinite(num) && num >= 20 && num <= 100) {
      return num;
    }
  }
  const outOfTen = normText.match(/(\d{1,2})\s*(?:من|\/)\s*10/);
  if (outOfTen) {
    const val = Number(outOfTen[1]) * 10;
    if (val >= 0 && val <= 100) return val;
  }
  for (const spoken of SPOKEN_ARABIC_NUMBERS) {
    if (spoken.pattern.test(normText)) return spoken.value;
  }
  return null;
}

function calibrateQualitativeScore(normText: string, fallback = 80): number {
  const explicit = extractExplicitPercent(normText);
  if (explicit !== null) return explicit;

  if (STRONG_NEGATIVE_RE.test(normText)) return 44;
  if (NEGATIVE_RE.test(normText)) return 54;
  if (AVERAGE_RE.test(normText)) return 66;
  if (EXCELLENT_RE.test(normText)) return 95;
  if (VERY_GOOD_RE.test(normText)) return 86;
  if (GOOD_RE.test(normText)) return 77;
  return fallback;
}

function extractDate(rawText: string, normText: string): string {
  const isoMatch = rawText.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1];

  const dmyMatch = normText.match(/\b(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](20\d{2}))?\b/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = dmyMatch[3] ? Number(dmyMatch[3]) : new Date().getFullYear();
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  const d = new Date();
  if (/(اول امبارح|قبل امس|من يومين)/.test(normText)) {
    d.setDate(d.getDate() - 2);
    return d.toISOString().slice(0, 10);
  }
  if (/(امبارح|امس|البارحه)/.test(normText)) {
    d.setDate(d.getDate() - 1);
    return d.toISOString().slice(0, 10);
  }

  const weekdayMap: Array<{ pattern: RegExp; dayIdx: number }> = [
    { pattern: /الاحد/, dayIdx: 0 },
    { pattern: /الاثنين/, dayIdx: 1 },
    { pattern: /الثلاثاء|التلات/, dayIdx: 2 },
    { pattern: /الاربعاء|الاربع/, dayIdx: 3 },
    { pattern: /الخميس/, dayIdx: 4 },
    { pattern: /الجمعه/, dayIdx: 5 },
    { pattern: /السبت/, dayIdx: 6 },
  ];
  for (const w of weekdayMap) {
    if (w.pattern.test(normText) && /(اللي فات|الماضي|السابق|يوم)/.test(normText)) {
      const diff = (d.getDay() - w.dayIdx + 7) % 7 || 7;
      d.setDate(d.getDate() - diff);
      return d.toISOString().slice(0, 10);
    }
  }

  return getTodayIsoDate();
}

function extractCategoryAndTitle(normText: string): {
  category: 'faculty' | 'assistant';
  title: string;
} {
  if (/(المعيده|معيده)/.test(normText)) return { category: 'assistant', title: 'معيدة' };
  if (/(المعيد|معيد|المهندس|مهندس)/.test(normText)) return { category: 'assistant', title: 'معيد' };
  if (/(المدرس المساعد|مدرس مساعد|م\.م\.)/.test(normText)) {
    return { category: 'assistant', title: 'مدرس مساعد' };
  }
  if (/(استاذ مساعد)/.test(normText)) return { category: 'faculty', title: 'أستاذ مساعد' };
  if (/(استاذ دكتور|ا\.د\.)/.test(normText)) return { category: 'faculty', title: 'أستاذ' };
  if (/(الدكتوره|دكتوره|د\.)/.test(normText)) return { category: 'faculty', title: 'دكتور' };
  return { category: 'faculty', title: 'دكتور' };
}

function extractDepartment(rawText: string, normText: string): string {
  const explicitDept = rawText.match(
    /(?:بقسم|في قسم|قسم)\s+([\u0600-\u06FF\s]{3,40}?)(?=\s+(?:في|عن|بتاريخ|النهارده|اليوم|أداؤه|ادائه|والطلاب|والمادة|بمادة|وكان|وكانت)|$|[،,.])/
  );
  if (explicitDept && explicitDept[1].trim().length >= 3) {
    return explicitDept[1].trim();
  }
  for (const item of DEPARTMENT_KEYWORDS) {
    if (item.pattern.test(normText)) return item.department;
  }
  return 'العلوم الإدارية';
}

function extractCourse(rawText: string): string {
  const courseMatch = rawText.match(
    /(?:محاضرة|محاضره|سكشن|مادة|ماده|مقرر|كورس)\s+([\u0600-\u06FF0-9\s]{2,42}?)(?=\s+(?:بقسم|في قسم|قسم|والطلاب|وكان|وكانت|النهارده|اليوم|بتاريخ|أداؤه|اداؤه|أداؤها)|$|[،,.])/
  );
  if (courseMatch && courseMatch[1].trim().length >= 2) {
    return courseMatch[1].trim();
  }
  return 'محاضرة أكاديمية';
}

const NAME_STOP_WORDS = new Set([
  'النهارده',
  'اليوم',
  'امبارح',
  'امس',
  'اداؤه',
  'ادائه',
  'اداؤها',
  'ادائها',
  'شرحه',
  'شرحها',
  'في',
  'عن',
  'كان',
  'كانت',
  'ممتاز',
  'ممتازه',
  'هايل',
  'كويس',
  'كويسه',
  'جيد',
  'جيده',
  'متوسط',
  'ضعيف',
  'وحش',
  'بقسم',
  'قسم',
  'بتاريخ',
  'والطلاب',
  'الطلاب',
  'ملتزم',
  'ملتزمه',
  'محاضره',
  'سكشن',
  'ماده',
  'تقييمه',
  'تقييمها',
]);

function extractFacultyName(rawText: string, existingNames: string[]): string {
  const normInput = normalizeArabic(rawText);
  // 1. Exact/fuzzy match against previously registered faculty names
  for (const existing of existingNames) {
    const cleanExisting = existing.replace(/^(أ\.د\.|د\.|م\.م\.|م\.)\s*/g, '').trim();
    const normExisting = normalizeArabic(cleanExisting);
    if (normExisting.length >= 4 && normInput.includes(normExisting)) {
      return existing;
    }
    const parts = normExisting.split(' ').filter((p) => p.length >= 3);
    if (parts.length >= 2 && normInput.includes(`${parts[0]} ${parts[1]}`)) {
      return existing;
    }
  }

  // 2. Title-guided name extraction
  const titlePrefixMatch = rawText.match(
    /(?:أ\.د\.|ا\.د\.|أستاذ دكتور|استاذ دكتور|أستاذ مساعد|استاذ مساعد|الدكتور|الدكتورة|الدكتوره|دكتور|دكتورة|دكتوره|د\.|الأستاذ|الاستاذ|الأستاذة|الاستاذة|المعيد|المعيدة|المعيده|معيد|معيدة|معيده|المدرس المساعد|مدرس مساعد|المهندس|المهندسة|م\.م\.|م\.)\s+([\u0600-\u06FF]+(?:\s+[\u0600-\u06FF]+){0,3})/
  );

  if (titlePrefixMatch) {
    const rawWords = titlePrefixMatch[1].trim().split(/\s+/);
    const nameTokens: string[] = [];
    for (const w of rawWords) {
      const nw = normalizeArabic(w);
      if (NAME_STOP_WORDS.has(nw)) break;
      nameTokens.push(w);
      if (nameTokens.length >= 3) break;
    }
    if (nameTokens.length >= 1) {
      const prefixRaw = normalizeArabic(titlePrefixMatch[0]);
      const prefix = /(معيده|معيد|مهندس)/.test(prefixRaw)
        ? 'م.'
        : /(مدرس مساعد|م\.م\.)/.test(prefixRaw)
          ? 'م.م.'
          : /(استاذ دكتور|ا\.د\.)/.test(prefixRaw)
            ? 'أ.د.'
            : 'د.';
      return `${prefix} ${nameTokens.join(' ')}`;
    }
  }

  return '';
}

/**
 * Split multi-person spoken evaluation sentences into separate segments.
 * e.g. "الدكتور طارق ممتاز، والمعيدة سارة كويسة جداً" -> 2 segments.
 */
function splitMultiEvaluationSegments(rawText: string): string[] {
  const splitRegex =
    /(?:[،,.\n]+\s*(?:و\s*)?|\s+(?:و|وكمان|كمان|اما|أما|بالنسبة ل|وبالنسبة ل)\s+)(?=(?:(?:سجل|سجّل|قيم|قيّم|اضف|أضف)\s+)?(?:تقييم\s+)?(?:أ\.د\.|ا\.د\.|أستاذ|استاذ|الدكتور|الدكتورة|الدكتوره|دكتور|دكتورة|د\.|المعيد|المعيدة|المعيده|معيد|معيدة|المدرس المساعد|مدرس مساعد|م\.م\.|م\.)\s+)/g;

  const segments = rawText
    .split(splitRegex)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6);

  return segments.length > 0 ? segments : [rawText];
}

function handleRichQuery(
  normText: string,
  rawText: string,
  evaluations: PerformanceEvaluation[]
): AssistantApiResponse | null {
  const looksLikeQuery =
    /(كم |كام |مين |ما هو |ما هي |ملخص|احصائ|اعلي |افضل |اقل |اسوا |تقرير|عرض |هات |قولي )/.test(
      normText
    ) &&
    !/(?:^|\s)(?:سجل|قيم|تقييم\s+ل)/.test(normText) &&
    !/(النهارده.*(?:ممتاز|هايل|كويس|جيد|متوسط|ضعيف|وحش))/.test(normText);

  if (!looksLikeQuery) return null;

  if (evaluations.length === 0) {
    return {
      action: 'answer_query',
      transcript: rawText,
      assistantReply:
        'لا توجد تقييمات مسجلة بعد. اذكر اسم الدكتور أو المعيد ووصف أدائه وسأقوم بتسجيله فوراً.',
      evaluations: [],
      audioReplyBase64: null,
    };
  }

  // Filter by specific department if asked
  let scoped = evaluations;
  let scopeLabel = 'إجمالي السجل';
  for (const dept of DEPARTMENT_KEYWORDS) {
    if (dept.pattern.test(normText)) {
      const filtered = evaluations.filter((e) =>
        normalizeArabic(e.department).includes(normalizeArabic(dept.department).split(' ')[0])
      );
      if (filtered.length > 0) {
        scoped = filtered;
        scopeLabel = `قسم ${dept.department}`;
      }
      break;
    }
  }

  if (/(اقل|اضعف|اسوا|محتاج تحسين|متابعه)/.test(normText)) {
    const lowest = [...scoped].sort((a, b) => a.performanceScore - b.performanceScore)[0];
    return {
      action: 'answer_query',
      transcript: rawText,
      assistantReply: `أقل تقييم في ${scopeLabel} هو ${lowest.facultyName} (${lowest.department}) بتقدير «${lowest.performanceGrade}» (${lowest.performanceScore}%) ورضا طلاب ${lowest.studentSatisfaction}%.`,
      evaluations: [],
      audioReplyBase64: null,
    };
  }

  const avgPerf = Math.round(
    scoped.reduce((s, e) => s + e.performanceScore, 0) / scoped.length
  );
  const avgSat = Math.round(
    scoped.reduce((s, e) => s + e.studentSatisfaction, 0) / scoped.length
  );
  const best = [...scoped].sort((a, b) => b.performanceScore - a.performanceScore)[0];

  return {
    action: 'answer_query',
    transcript: rawText,
    assistantReply: `ملخص ${scopeLabel}: إجمالي ${scoped.length} تقييم، متوسط الأداء «${computePerformanceGrade(avgPerf)}» (${avgPerf}%) ومتوسط رضا الطلاب «${computePerformanceGrade(avgSat)}» (${avgSat}%). الأعلى أداءً هو ${best.facultyName} بتقدير «${best.performanceGrade}» (${best.performanceScore}%).`,
    evaluations: [],
    audioReplyBase64: null,
  };
}

/**
 * High-precision Arabic evaluation engine (Egyptian colloquial + MSA) supporting:
 * - Multi-person evaluations in a single spoken sentence
 * - Negation-aware per-criterion scoring (performance, student satisfaction, commitment, teaching quality)
 * - Spoken Arabic numerals, relative weekdays/dates, fuzzy existing-name matching, and live summary queries.
 */
export function parseArabicCommandLocally(
  text: string,
  evaluations: PerformanceEvaluation[]
): AssistantApiResponse {
  const trimmed = text.trim();
  const normAll = normalizeArabic(trimmed);
  const existingNames = Array.from(new Set(evaluations.map((e) => e.facultyName)));

  const queryRes = handleRichQuery(normAll, trimmed, evaluations);
  if (queryRes) return queryRes;

  const segments = splitMultiEvaluationSegments(trimmed);
  const extracted: AssistantApiResponse['evaluations'] = [];
  const sharedDate = extractDate(trimmed, normAll);

  for (const seg of segments) {
    const normSeg = normalizeArabic(seg);
    const facultyName = extractFacultyName(seg, existingNames);
    if (!facultyName) continue;

    const { category, title } = extractCategoryAndTitle(normSeg);
    const department = extractDepartment(seg, normSeg);
    const courseName = extractCourse(seg);
    const evaluationDate = extractDate(seg, normSeg) || sharedDate;

    // Clause-level precision: isolate performance vs student satisfaction vs commitment vs teaching quality
    const studentClause = normSeg.match(/(?:والطلاب|الطلاب|رضا الطلاب|الطلبه)[^،.]*/)?.[0] ?? '';
    const commitClause =
      normSeg.match(/(?:التزام|ملتزم|غير ملتزم|مش ملتزم|مواعيد|الوقت|متاخر|بيتاخر|بيغيب|حضور)[^،.]*/)?.[0] ??
      '';
    const explainClause =
      normSeg.match(/(?:شرحه|شرحها|الشرح|الاسلوب|تفاعل|عرض|التدريس)[^،.]*/)?.[0] ?? '';

    const corePerfClause = normSeg
      .replace(studentClause, ' ')
      .replace(commitClause, ' ')
      .trim();

    const basePerf = calibrateQualitativeScore(corePerfClause || normSeg, 80);
    const studentSatisfaction = studentClause
      ? calibrateQualitativeScore(studentClause, basePerf)
      : Math.max(40, Math.min(98, basePerf));

    const commitmentScore = commitClause
      ? /(غير ملتزم|مش ملتزم|متاخر|بيتاخر|بيغيب)/.test(commitClause)
        ? 50
        : /(التزام كامل|ملتزم جدا|منتظم تماما)/.test(commitClause)
          ? 96
          : /(ملتزم|منتظم|في موعد|بالوقت)/.test(commitClause)
            ? Math.max(88, basePerf)
            : calibrateQualitativeScore(commitClause, basePerf)
      : basePerf;

    const academicQuality = explainClause
      ? calibrateQualitativeScore(explainClause, basePerf)
      : Math.max(40, Math.min(98, Math.round((basePerf + studentSatisfaction) / 2)));

    // Keep explicit performance score faithful to the performance clause while letting
    // commitment and teaching quality gently adjust it only when explicitly mentioned.
    const explicitPerfPercent = extractExplicitPercent(corePerfClause);
    const hasExplicitPerfText =
      explicitPerfPercent !== null ||
      STRONG_NEGATIVE_RE.test(corePerfClause) ||
      NEGATIVE_RE.test(corePerfClause) ||
      AVERAGE_RE.test(corePerfClause) ||
      EXCELLENT_RE.test(corePerfClause) ||
      VERY_GOOD_RE.test(corePerfClause) ||
      GOOD_RE.test(corePerfClause);

    const rawWeightedPerf = hasExplicitPerfText
      ? explicitPerfPercent !== null
        ? explicitPerfPercent
        : Math.round(basePerf * 0.8 + commitmentScore * 0.1 + academicQuality * 0.1)
      : Math.round(
          basePerf * 0.45 +
            studentSatisfaction * 0.25 +
            commitmentScore * 0.15 +
            academicQuality * 0.15
        );

    const performanceScore = Math.max(35, Math.min(100, rawWeightedPerf));
    const grade = computePerformanceGrade(performanceScore);

    extracted.push({
      facultyName,
      academicCategory: category,
      academicTitle: title,
      department,
      courseName,
      evaluationDate,
      performanceScore,
      studentSatisfaction,
      commitmentScore,
      academicQuality,
      performanceGrade: grade,
      notes: seg.slice(0, 950),
    });
  }

  if (extracted.length === 0) {
    return {
      action: 'clarify',
      transcript: trimmed,
      assistantReply:
        'من فضلك اذكر اسم الدكتور أو المعيد مع وصف الأداء (مثال: «الدكتور طارق الشافعي النهارده أداؤه ممتاز والطلاب مبسوطين منه جداً في محاضرة المحاسبة»).',
      evaluations: [],
      audioReplyBase64: null,
    };
  }

  if (extracted.length === 1) {
    const item = extracted[0];
    return {
      action: 'create_evaluations',
      transcript: trimmed,
      assistantReply: `تم تسجيل تقييم ${item.facultyName} (${item.department}) بتاريخ ${item.evaluationDate} بتقدير «${item.performanceGrade}» (${item.performanceScore}%)، ورضا طلاب «${computePerformanceGrade(item.studentSatisfaction)}» (${item.studentSatisfaction}%).`,
      evaluations: extracted,
      audioReplyBase64: null,
    };
  }

  const namesSummary = extracted
    .map((e) => `${e.facultyName} (${e.performanceGrade})`)
    .join('، و');
  return {
    action: 'create_evaluations',
    transcript: trimmed,
    assistantReply: `تم تسجيل وحفظ ${extracted.length} تقييمات دفعة واحدة: ${namesSummary}، وتم تحديث الجداول والرسوم البيانية تلقائياً.`,
    evaluations: extracted,
    audioReplyBase64: null,
  };
}
