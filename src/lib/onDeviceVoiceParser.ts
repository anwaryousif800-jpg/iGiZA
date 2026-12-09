import {
  computePerformanceGrade,
  getTodayIsoDate,
  isBuiltInAcademicCategory,
  type AcademicCategory,
  type AssistantApiResponse,
  type EvaluationCategoryItem,
  type PerformanceEvaluation,
} from '../types/quality';
import {
  findMatchingPersonReports,
  isPersonSearchIntent,
} from './personReportEngine';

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

// Negation-first, high-precision Egyptian colloquial & MSA Arabic sentiment rules
const STRONG_NEGATIVE_RE =
  /(وحش جدا|وحشه جدا|ضعيف جدا|ضعيفه جدا|سيء جدا|سيئ جدا|سيئه جدا|مش كويس خالص|مش كويسه خالص|ليس كويس خالص|ليس جيدا ابدا|ليس جيد خالص|مش راضيين خالص|مش راضين خالص|بيشتكوا منه جدا|بيشتكوا منه كتير|بيشتكوا منه|مقصر جدا|مقصره جدا|كارثه|فاشل|فاشله|زفت|تعبان جدا|تعبانه جدا|متدني جدا|غير ملتزم نهائيا|غير ملتزمه نهائيا|بيغيب كتير|بتغيب كتير|مش فاهمين منه حاجه|مش فاهمين منها حاجه|الطلاب متضايقين جدا|مفيش تفاعل خالص|بيتعامل وحش جدا)/;

const NEGATIVE_RE =
  /(ليس كويس|ليس كويسا|ليست كويسه|ليس جيد|ليس جيدا|ليست جيده|ليس ممتاز|ليس حلو|ليس مرضي|ليس مرضيا|ليس متعاون|ليس متعاونا|غير كويس|غير جيد|غير مرضي|غير مناسب|غير متعاون|غير متعاونه|غير متفاعل|غير متفاعله|غير منضبط|غير منضبطه|غير منتظم|غير منتظمه|مش منضبط|مش منضبطه|مش منتظم|مش منتظمه|مش كويس|مش كويسه|مش حلو|مش حلوه|مش تمام|مش ممتاز|مش ممتازه|مش جيد|مش جيده|مش شاطر|مش مريح|مش لطيف|مش محبوب|مش متعاون|مش متعاونه|مش متفاعل|مش راضيين|مش راضين|مش مبسوطين|مش مرتاحين|مش فاهمين|مش حابين|غير راض|غير راضين|غير راضيين|غير ملتزم|غير ملتزمه|مش ملتزم|مش ملتزمه|لا يتعامل جيد|لا تتعامل جيد|لا يشرح جيد|لا تشرح جيد|مش قد كده|ضعيف|ضعيفه|وحش|وحشه|سيء|سيئ|سيئه|متدني|متدنيه|مقصر|مقصره|بيغيب|بتغيب|بيتأخر|بيتاخر|بتتاخر|متأخر|متاخر|متاخره|محتاج متابعه|محتاجه متابعه|محتاج تحسين|محتاجه تحسين|شكوي|شكاوي|تعبان|تعبانه|بطيء|سريع زياده|مش واضح|مش واضحه|قاسي|عصبي|عصبيه|صعب التعامل|اسلوبه وحش|اسلوبها وحش|معاملته وحشه|معاملتها وحشه|معاملته سيئه|تعامله وحش|تعامله سيئ|الطلاب متضايقين|الطلاب مش مرتاحين)/;

const AVERAGE_RE =
  /(متوسط|متوسطه|نص نص|عادي|عاديه|مقبول|مقبوله|معقول|معقوله|ماشي حاله|ماشي حالها|شويه|الي حد ما|لا باس|لاباس|مش بطال|يمشي الحال|متذبذب|متذبذبه)/;

const EXCELLENT_RE =
  /(ممتاز|ممتازه|هايل|هايله|رائع|رائعه|روعه|عظيم|عظيمه|فوق الممتاز|متميز جدا|متميزه جدا|متميز|متميزه|توب|خرافي|مبهر|فوق الرائع|زي الفل|ميه ميه|عشره علي عشره|في المظبوط|مبسوطين منه جدا|مبسوطين منها جدا|راضيين عنه تماما|راضين عنه تماما|اعلي مستوي|التزام كامل)/;

const VERY_GOOD_RE =
  /(جيد جدا|جيده جدا|كويس جدا|كويسه جدا|حلو جدا|حلوه جدا|عالي جدا|عالي|عاليه|مرتفع|مرتفعه|محترم جدا|محترمه جدا|شاطر جدا|شاطره جدا|مبسوطين جدا|مبسوطين منه|مبسوطين منها|راضيين جدا|راضين جدا|مظبوط جدا|قوي جدا|تفاعل عالي|تفاعل ممتاز|ممتاز في|كويس اوي|كويسه اوي|تمام التمام)/;

const GOOD_RE =
  /(كويس|كويسه|جيد|جيده|حلو|حلوه|مرضي|مرضيه|راضيين|راضين|مبسوطين|مرتاحين|ملتزم|ملتزمه|منتظم|منتظمه|شاطر|شاطره|واضح|واضحه|منظم|منظمه|تفاعل كويس|شرحه حلو|شرحه واضح|شرحها حلو|شرحها واضح|محترم|محترمه|متعاون|متعاونه|تمام|شغال كويس)/;

// Domain-axis classifiers for multi-criterion clause separation
const STUDENT_AXIS_RE =
  /(الطلاب|الطلبه|طلاب|طلبه|تلاميذ|رضا الطلاب|مع الطلاب|مع الطلبه|اسلوبه مع|اسلوبها مع|معاملته|معاملتها|تعامله|تعاملها|متعاون مع|متعاونه مع|بيشتكوا|مبسوطين|راضيين|راضين|مرتاحين|فاهمين منه|فاهمين منها|متضايقين|حابين)/;

const LECTURE_AXIS_RE =
  /(المحاضرات|المحاضره|محاضرات|محاضره|السكشن|السكاشن|سكشن|سكاشن|شرحه|شرحها|الشرح|شرح|اسلوب الشرح|التدريس|تفاعل|عرض الماده|توصيل المعلومه|القاء)/;

const COMMITMENT_AXIS_RE =
  /(التزام|ملتزم|ملتزمه|غير ملتزم|غير ملتزمه|مش ملتزم|مش ملتزمه|مواعيد|الوقت|متاخر|متاخره|بيتاخر|بتتاخر|بيغيب|بتغيب|حضور|انضباط|منضبط|منضبطه|منتظم|منتظمه)/;

const WORK_AXIS_RE =
  /(في الشغل|الشغل|شغله|شغلها|شغل|في العمل|العمل|عمله|عملها|عمل|الاداء|اداء|اداؤه|ادائه|اداؤها|ادائها|مهني|مهنيا|اداريا|كفاءه|كفاءته|كفاءتها|مستواه|مستواها|تقييمه|تقييمها)/;

const ONE_TO_FIVE_SCORE_MAP: Record<number, number> = {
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

function mapOneToFiveToPct(val: number): number {
  const rounded = Math.max(1, Math.min(5, Math.round(val * 2) / 2));
  return ONE_TO_FIVE_SCORE_MAP[rounded] ?? Math.round(35 + rounded * 12.2);
}

function extractExplicitPercent(normText: string): number | null {
  // 1. Explicit 1-to-5 numeric or spoken scale (e.g., "4 من 5", "أربعة ونص من خمسة", "ياخد 5 من 5")
  const digitOutOfFive = normText.match(/\b([1-5](?:[.,]5)?)\s*(?:من|\/|علي)\s*(?:5|خمسه)\b/);
  if (digitOutOfFive) {
    const val = Number(digitOutOfFive[1].replace(',', '.'));
    if (Number.isFinite(val) && val >= 1 && val <= 5) {
      return mapOneToFiveToPct(val);
    }
  }
  const spokenOutOfFive: Array<{ pattern: RegExp; val: number }> = [
    { pattern: /(?:اربعه|اربع)\s*و\s*نص(?:ف)?\s*(?:من|علي)\s*(?:5|خمسه)/, val: 4.5 },
    { pattern: /(?:تلاته|ثلاثه|تلات|ثلاث)\s*و\s*نص(?:ف)?\s*(?:من|علي)\s*(?:5|خمسه)/, val: 3.5 },
    { pattern: /(?:اتنين|اثنين)\s*و\s*نص(?:ف)?\s*(?:من|علي)\s*(?:5|خمسه)/, val: 2.5 },
    { pattern: /واحد\s*و\s*نص(?:ف)?\s*(?:من|علي)\s*(?:5|خمسه)/, val: 1.5 },
    { pattern: /(?:خمسه|خمس)\s*(?:من|علي)\s*(?:5|خمسه)/, val: 5 },
    { pattern: /(?:اربعه|اربع)\s*(?:من|علي)\s*(?:5|خمسه)/, val: 4 },
    { pattern: /(?:تلاته|ثلاثه|تلات|ثلاث)\s*(?:من|علي)\s*(?:5|خمسه)/, val: 3 },
    { pattern: /(?:اتنين|اثنين)\s*(?:من|علي)\s*(?:5|خمسه)/, val: 2 },
    { pattern: /واحد\s*(?:من|علي)\s*(?:5|خمسه)/, val: 1 },
  ];
  for (const sp of spokenOutOfFive) {
    if (sp.pattern.test(normText)) return mapOneToFiveToPct(sp.val);
  }

  // 2. Explicit out-of-10 scale
  const outOfTen = normText.match(/(\d{1,2})\s*(?:من|\/)\s*10/);
  if (outOfTen) {
    const val = Number(outOfTen[1]) * 10;
    if (val >= 0 && val <= 100) return val;
  }

  // 3. Explicit percentage (20-100)
  const digitMatch = normText.match(
    /(\d{1,3})\s*(?:%|في الميه|بالميه|درجه|نقطه)?(?=\s|$|[،,.])/
  );
  if (digitMatch) {
    const num = Number(digitMatch[1]);
    if (Number.isFinite(num) && num >= 20 && num <= 100) {
      return num;
    }
  }

  // 4. Contextual bare 1-to-5 rating after rating verbs (e.g., "تقييمه 4", "ياخد 5", "اديله 3")
  const contextualFive = normText.match(/(?:تقييمه|تقييمها|ياخد|تاخد|اديله|اديلها|نديه|نديها|تقديره)\s*([1-5])(?=\s|$|[،,.])/);
  if (contextualFive) {
    return mapOneToFiveToPct(Number(contextualFive[1]));
  }

  for (const spoken of SPOKEN_ARABIC_NUMBERS) {
    if (spoken.pattern.test(normText)) return spoken.value;
  }
  return null;
}

function hasSentimentOrScore(normText: string): boolean {
  return (
    extractExplicitPercent(normText) !== null ||
    STRONG_NEGATIVE_RE.test(normText) ||
    NEGATIVE_RE.test(normText) ||
    AVERAGE_RE.test(normText) ||
    EXCELLENT_RE.test(normText) ||
    VERY_GOOD_RE.test(normText) ||
    GOOD_RE.test(normText)
  );
}

function calibrateQualitativeScore(normText: string, fallback = 80): number {
  const explicit = extractExplicitPercent(normText);
  if (explicit !== null) return explicit;

  if (STRONG_NEGATIVE_RE.test(normText)) return 42;
  if (NEGATIVE_RE.test(normText)) return 50;
  if (AVERAGE_RE.test(normText)) return 66;
  if (EXCELLENT_RE.test(normText)) return 95;
  if (VERY_GOOD_RE.test(normText)) return 86;
  if (GOOD_RE.test(normText)) return 78;
  return fallback;
}

/**
 * Split a single person's spoken evaluation into independent clauses at punctuation,
 * contrast conjunctions (لكن / بس / غير أنه / مع ذلك / إلا أن), and cross-criterion
 * coordination (" و" followed by a new criterion or negation like "والطلاب" / "وليس" / "ومش").
 */
function splitIntoEvaluationClauses(normSeg: string): string[] {
  const primaryParts = normSeg.split(
    /(?:[،,.;؛]+|\s+(?:ولكنه|ولكنها|ولكن|لكنه|لكنها|لكن|بس|انما|الا انه|الا انها|الا ان|غير انه|غير انها|غير ان|مع انه|مع انها|مع ان|مع ذلك|رغم انه|رغم انها|رغم ان|في حين ان|بينما|اما|وبالنسبه ل|بالنسبه ل)\s+)/
  );

  const clauses: string[] = [];
  for (const part of primaryParts) {
    const subParts = part.split(
      /\s+و(?=(?:الطلاب|الطلبه|رضا|التعامل|مع الطلاب|مع الطلبه|معاملته|معاملتها|تعامله|تعاملها|اسلوبه|اسلوبها|الشرح|شرحه|شرحها|الالتزام|التزامه|التزامها|ملتزم|ملتزمه|غير ملتزم|مش ملتزم|كان ملتزم|كانت ملتزمه|بيتاخر|متاخر|بيغيب|في المحاضرات|المحاضرات|المحاضره|السكشن|السكاشن|في الشغل|الشغل|شغله|شغلها|في العمل|العمل|عمله|عملها|الاداء|اداؤه|ادائه|اداؤها|ادائها|مش |ليس |ليست |غير |لا |وحش |وحشه |سيء |سيئ |ضعيف |محتاج ))/
    );
    for (const s of subParts) {
      const clean = s.trim();
      if (clean) clauses.push(clean);
    }
  }

  return clauses.length > 0 ? clauses : [normSeg];
}

function averageScores(scores: number[]): number {
  return Math.round(scores.reduce((sum, s) => sum + s, 0) / scores.length);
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

const GENERIC_CATEGORY_WORDS = new Set([
  'فئه',
  'تقييم',
  'عنصر',
  'قسم',
  'الاقسام',
  'عام',
  'عامه',
  'اخر',
  'اخري',
  'غير',
  'وحدات',
  'وحده',
  'المعهد',
  'معهد',
  'الجيزه',
]);

function stripArabicDefiniteArticle(word: string): string {
  return word.startsWith('ال') && word.length >= 5 ? word.slice(2) : word;
}

function matchCustomCategory(
  normText: string,
  customCategories: EvaluationCategoryItem[]
): EvaluationCategoryItem | null {
  if (customCategories.length === 0) return null;

  // 1. Exact full category name or itemLabel match
  for (const cat of customCategories) {
    const normName = normalizeArabic(cat.name);
    const normItem = normalizeArabic(cat.itemLabel || '');
    if (normName.length >= 3 && normText.includes(normName)) {
      return cat;
    }
    if (normItem.length >= 3 && !GENERIC_CATEGORY_WORDS.has(normItem) && normText.includes(normItem)) {
      return cat;
    }
  }

  // 2. Distinctive token match from category name / itemLabel (e.g., "معمل" matches "المعامل والقاعات الدراسية")
  let bestMatch: { cat: EvaluationCategoryItem; score: number } | null = null;
  for (const cat of customCategories) {
    const tokens = `${cat.name} ${cat.itemLabel || ''}`
      .split(/[\s،,/\-و]+/)
      .map((t) => stripArabicDefiniteArticle(normalizeArabic(t)))
      .filter((t) => t.length >= 3 && !GENERIC_CATEGORY_WORDS.has(t));

    let hits = 0;
    for (const token of new Set(tokens)) {
      if (normText.includes(token)) {
        hits += token.length;
      }
    }
    if (hits > 0 && (!bestMatch || hits > bestMatch.score)) {
      bestMatch = { cat, score: hits };
    }
  }

  return bestMatch ? bestMatch.cat : null;
}

function hasExplicitAcademicTitle(normText: string): boolean {
  return /(الدكتور|الدكتوره|دكتور|دكتوره|د\.|ا\.د\.|استاذ دكتور|استاذ مساعد|المعيد|المعيده|معيد|معيده|المدرس المساعد|مدرس مساعد|م\.م\.)/.test(
    normText
  );
}

function extractCategoryAndTitle(
  normText: string,
  matchedCustomCat: EvaluationCategoryItem | null
): {
  category: AcademicCategory;
  title: string;
} {
  if (matchedCustomCat && !hasExplicitAcademicTitle(normText)) {
    return {
      category: matchedCustomCat.id,
      title: matchedCustomCat.itemLabel || matchedCustomCat.name,
    };
  }
  if (/(المعيده|معيده)/.test(normText)) return { category: 'assistant', title: 'معيدة' };
  if (/(المعيد|معيد|المهندس|مهندس)/.test(normText)) return { category: 'assistant', title: 'معيد' };
  if (/(المدرس المساعد|مدرس مساعد|م\.م\.)/.test(normText)) {
    return { category: 'assistant', title: 'مدرس مساعد' };
  }
  if (/(استاذ مساعد)/.test(normText)) return { category: 'faculty', title: 'أستاذ مساعد' };
  if (/(استاذ دكتور|ا\.د\.)/.test(normText)) return { category: 'faculty', title: 'أستاذ' };
  if (/(الدكتوره|دكتوره|د\.)/.test(normText)) return { category: 'faculty', title: 'دكتور' };
  if (matchedCustomCat) {
    return {
      category: matchedCustomCat.id,
      title: matchedCustomCat.itemLabel || matchedCustomCat.name,
    };
  }
  return { category: 'faculty', title: 'دكتور' };
}

function extractDepartment(
  rawText: string,
  normText: string,
  matchedCustomCat: EvaluationCategoryItem | null
): string {
  const explicitDept = rawText.match(
    /(?:بقسم|في قسم|قسم|بإدارة|بادارة|في إدارة|في ادارة|بمبنى|بمبني|في مبنى|في مبني)\s+([\u0600-\u06FF\s]{3,40}?)(?=\s+(?:في|عن|بتاريخ|النهارده|اليوم|أداؤه|ادائه|والطلاب|والمادة|بمادة|وكان|وكانت|لكن|بس|ممتاز|كويس|جيد|ضعيف)|$|[،,.])/
  );
  if (explicitDept && explicitDept[1].trim().length >= 3) {
    return explicitDept[1].trim();
  }
  if (matchedCustomCat && !hasExplicitAcademicTitle(normText)) {
    return matchedCustomCat.name;
  }
  for (const item of DEPARTMENT_KEYWORDS) {
    if (item.pattern.test(normText)) return item.department;
  }
  return matchedCustomCat ? matchedCustomCat.name : 'العلوم الإدارية';
}

function extractCourse(rawText: string, isCustomCategory: boolean): string {
  const courseMatch = rawText.match(
    /(?:^|\s)(?:محاضرة|محاضره|سكشن|مادة|ماده|مقرر|كورس)\s+([\u0600-\u06FF0-9\s]{2,42}?)(?=\s+(?:بقسم|في قسم|قسم|والطلاب|وكان|وكانت|النهارده|اليوم|بتاريخ|أداؤه|اداؤه|أداؤها|الأداء|الاداء|لكن|بس|مش|ليس|ليست|غير)|$|[،,.])/
  );
  if (courseMatch) {
    const candidate = courseMatch[1].trim();
    const normCandidate = normalizeArabic(candidate);
    if (
      candidate.length >= 2 &&
      !/^(مش|ليس|ليست|غير|كويس|وحش|ممتاز|جيد|ضعيف|متوسط|مع|في|عن)/.test(normCandidate)
    ) {
      return candidate;
    }
  }
  return isCustomCategory ? '' : 'محاضرة أكاديمية';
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
  'الاداء',
  'شرحه',
  'شرحها',
  'شغله',
  'شغلها',
  'الشغل',
  'عمله',
  'عملها',
  'العمل',
  'اسلوبه',
  'اسلوبها',
  'تعامله',
  'تعاملها',
  'معاملته',
  'معاملتها',
  'في',
  'عن',
  'مع',
  'كان',
  'كانت',
  'ليس',
  'ليست',
  'مش',
  'غير',
  'لا',
  'بس',
  'لكن',
  'ولكن',
  'ممتاز',
  'ممتازه',
  'هايل',
  'هايله',
  'رائع',
  'رائعه',
  'متميز',
  'متميزه',
  'كويس',
  'كويسه',
  'جيد',
  'جيده',
  'حلو',
  'حلوه',
  'شاطر',
  'شاطره',
  'محترم',
  'محترمه',
  'متوسط',
  'متوسطه',
  'ضعيف',
  'ضعيفه',
  'وحش',
  'وحشه',
  'سيئ',
  'سيء',
  'سيئه',
  'تعبان',
  'تعبانه',
  'مقصر',
  'مقصره',
  'بقسم',
  'قسم',
  'بتاريخ',
  'والطلاب',
  'الطلاب',
  'ملتزم',
  'ملتزمه',
  'محاضره',
  'المحاضره',
  'المحاضرات',
  'سكشن',
  'ماده',
  'تقييمه',
  'تقييمها',
  'الشخص',
  'شخص',
]);

function extractCustomEntityName(
  rawText: string,
  matchedCat: EvaluationCategoryItem | null
): string {
  if (!matchedCat) return '';

  // 1. Common non-academic entity prefixes (labs, halls, staff, offices, services, libraries, buildings)
  const entityPrefixMatch = rawText.match(
    /(?:معمل|المعمل|قاعة|قاعه|القاعة|القاعه|مدرج|المدرج|مكتب|المكتب|موظف|الموظف|موظفة|موظفه|الموظفة|الموظفه|إداري|اداري|الإداري|الاداري|مكتبة|مكتبه|المكتبة|المكتبه|شؤون|شئون|كافتيريا|الكافتيريا|أمن|امن|الأمن|الامن|نظافة|نظافه|النظافة|النظافه|مبنى|مبني|المبنى|المبني|مركز|المركز|خدمة|خدمه|الخدمة|الخدمه|مرفق|المرفق|بوابة|بوابه|البوابة|البوابه|عيادة|عياده|العيادة|العياده)\s*([\u0600-\u06FF0-9]+(?:\s+[\u0600-\u06FF0-9]+){0,3})?/
  );
  if (entityPrefixMatch) {
    const head = entityPrefixMatch[0].trim().split(/\s+/)[0];
    const tailWords = (entityPrefixMatch[1] ?? '').trim().split(/\s+/).filter(Boolean);
    const kept: string[] = [head];
    for (const w of tailWords) {
      const nw = normalizeArabic(w);
      if (NAME_STOP_WORDS.has(nw) || nw === 'فئه' || nw === 'تقييم') break;
      kept.push(w);
      if (kept.length >= 4) break;
    }
    if (kept.length >= 1) {
      return kept.join(' ').trim();
    }
  }

  // 2. Command-verb guided extraction (e.g. "قيّم شباك الخزينة ممتاز 95%")
  const verbMatch = rawText.match(
    /(?:سجل|سجّل|قيم|قيّم|أضف|اضف|تقييم)\s+(?:تقييم\s+)?(?:لـ\s*|ل\s+)?([\u0600-\u06FF0-9]+(?:\s+[\u0600-\u06FF0-9]+){0,3})/
  );
  if (verbMatch) {
    const words = verbMatch[1].trim().split(/\s+/);
    const kept: string[] = [];
    for (const w of words) {
      const nw = normalizeArabic(w);
      if (NAME_STOP_WORDS.has(nw) || nw === 'فئه') break;
      kept.push(w);
      if (kept.length >= 3) break;
    }
    if (kept.length >= 1) {
      return kept.join(' ').trim();
    }
  }

  // 3. Fallback to the custom category name itself if the user evaluated the whole service/unit
  return matchedCat.name;
}

function extractFacultyName(
  rawText: string,
  existingNames: string[],
  matchedCustomCat: EvaluationCategoryItem | null
): string {
  const normInput = normalizeArabic(rawText);
  // 1. Exact/fuzzy match against previously registered names (faculty, assistants, or custom items)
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

  // 2. Title-guided name extraction (for built-in academic titles)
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
            : /(استاذ|الاستاذ|استاذه|الاستاذه)/.test(prefixRaw) && matchedCustomCat
              ? 'أ.'
              : 'د.';
      return `${prefix} ${nameTokens.join(' ')}`;
    }
  }

  // 3. Custom category non-academic item extraction
  if (matchedCustomCat) {
    return extractCustomEntityName(rawText, matchedCustomCat);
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
 * - Clause-level contrast & negation separation (e.g., "كويس في الشغل لكن ليس كويس مع الطلاب في المحاضرات")
 *   so work performance, student satisfaction, lecture quality, and commitment are each scored independently
 * - Spoken Arabic numerals, relative weekdays/dates, fuzzy existing-name matching, and live summary queries.
 */
export function parseArabicCommandLocally(
  text: string,
  evaluations: PerformanceEvaluation[],
  customCategories: EvaluationCategoryItem[] = []
): AssistantApiResponse {
  const trimmed = text.trim();
  const normAll = normalizeArabic(trimmed);
  const existingNames = Array.from(new Set(evaluations.map((e) => e.facultyName)));

  // 1. Instant Person Search & Individual Detailed Reports (single or multiple names)
  if (isPersonSearchIntent(trimmed, evaluations)) {
    const reports = findMatchingPersonReports(trimmed, evaluations);
    if (reports.length > 0) {
      const matchedNames = reports.map((r) => r.facultyName);
      const assistantReply =
        reports.length === 1
          ? reports[0].spokenSummary
          : `تم العثور على ${reports.length} أشخاص وإعداد تقرير مفصل مستقل لكل شخص على حدة: ${reports
              .map(
                (r) =>
                  `${r.facultyName} (العمل: ${r.avgPerformance}% ${r.overallGrade} · رضا الطلاب: ${r.avgSatisfaction}%)`
              )
              .join('، و')}.`;
      return {
        action: 'person_report',
        transcript: trimmed,
        assistantReply,
        evaluations: [],
        matchedNames,
        audioReplyBase64: null,
      };
    }
  }

  const queryRes = handleRichQuery(normAll, trimmed, evaluations);
  if (queryRes) return queryRes;

  const segments = splitMultiEvaluationSegments(trimmed);
  const extracted: AssistantApiResponse['evaluations'] = [];
  const sharedDate = extractDate(trimmed, normAll);

  for (const seg of segments) {
    const normSeg = normalizeArabic(seg);
    const matchedCustomCat = matchCustomCategory(normSeg, customCategories);
    const facultyName = extractFacultyName(seg, existingNames, matchedCustomCat);
    if (!facultyName) continue;

    // If the item already exists under a custom category and speaker didn't specify a built-in title, preserve it
    const existingItem = evaluations.find((e) => e.facultyName === facultyName);
    const existingCustomCat =
      existingItem && !isBuiltInAcademicCategory(existingItem.academicCategory)
        ? customCategories.find((c) => c.id === existingItem.academicCategory) ?? null
        : null;
    const effectiveCustomCat = matchedCustomCat ?? existingCustomCat;

    const { category, title } = extractCategoryAndTitle(normSeg, effectiveCustomCat);
    const isCustomCat = !isBuiltInAcademicCategory(category);
    const department = extractDepartment(seg, normSeg, effectiveCustomCat);
    const courseName = extractCourse(seg, isCustomCat);
    const evaluationDate = extractDate(seg, normSeg) || sharedDate;

    // Split segment into independent clauses so contrast phrases like
    // "كويس في الشغل لكن ليس كويس مع الطلاب في المحاضرات" never bleed into each other
    const clauses = splitIntoEvaluationClauses(normSeg);

    const workScores: number[] = [];
    const genericScores: number[] = [];
    const studentScores: number[] = [];
    const lectureScores: number[] = [];
    const commitScores: number[] = [];
    let explicitWorkPercent: number | null = null;

    for (const clause of clauses) {
      if (!hasSentimentOrScore(clause)) continue;

      const isStudent = STUDENT_AXIS_RE.test(clause);
      const isLecture = LECTURE_AXIS_RE.test(clause);
      const isCommit = COMMITMENT_AXIS_RE.test(clause);
      const isWork = WORK_AXIS_RE.test(clause);

      const score = calibrateQualitativeScore(clause, 78);
      const explicitInClause = extractExplicitPercent(clause);

      if (isWork) {
        workScores.push(score);
        if (explicitInClause !== null && explicitWorkPercent === null) {
          explicitWorkPercent = explicitInClause;
        }
      }

      if (isStudent) {
        studentScores.push(score);
      }

      if (isLecture) {
        lectureScores.push(score);
      }

      if (isCommit) {
        const calibratedCommit = /(غير ملتزم|غير ملتزمه|مش ملتزم|مش ملتزمه|متاخر|متاخره|بيتاخر|بتتاخر|بيغيب|بتغيب)/.test(
          clause
        )
          ? 50
          : /(التزام كامل|ملتزم جدا|ملتزمه جدا|منتظم تماما)/.test(clause)
            ? 96
            : /(ملتزم|ملتزمه|منتظم|منتظمه|في موعد|بالوقت)/.test(clause)
              ? Math.max(88, score)
              : score;
        commitScores.push(calibratedCommit);
      }

      // Generic praise/criticism not explicitly tagged with a specific axis
      if (!isWork && !isStudent && !isLecture && !isCommit) {
        genericScores.push(score);
        if (explicitInClause !== null && explicitWorkPercent === null) {
          explicitWorkPercent = explicitInClause;
        }
      }
    }

    // Resolve Work / General Performance Score independently from Student Satisfaction
    const hasExplicitWork = workScores.length > 0 || genericScores.length > 0;
    const rawWorkScore =
      explicitWorkPercent !== null
        ? explicitWorkPercent
        : workScores.length > 0
          ? averageScores(workScores)
          : genericScores.length > 0
            ? averageScores(genericScores)
            : null;

    const studentSatisfaction =
      studentScores.length > 0
        ? averageScores(studentScores)
        : rawWorkScore ?? (lectureScores.length > 0 ? averageScores(lectureScores) : 78);

    const commitmentScore =
      commitScores.length > 0
        ? averageScores(commitScores)
        : rawWorkScore ?? (studentScores.length > 0 ? averageScores(studentScores) : 78);

    const academicQuality =
      lectureScores.length > 0
        ? averageScores(lectureScores)
        : studentScores.length > 0 && rawWorkScore !== null && Math.abs(rawWorkScore - studentSatisfaction) >= 15
          ? Math.round((rawWorkScore + studentSatisfaction) / 2)
          : rawWorkScore ?? studentSatisfaction;

    // When the speaker explicitly describes work/general performance (e.g., "كويس في الشغل"),
    // keep performanceScore faithful to work performance so student-interaction contrasts stay crystal clear!
    let performanceScore: number;
    if (explicitWorkPercent !== null) {
      performanceScore = explicitWorkPercent;
    } else if (hasExplicitWork && rawWorkScore !== null) {
      performanceScore =
        commitScores.length > 0
          ? Math.round(rawWorkScore * 0.85 + commitmentScore * 0.15)
          : rawWorkScore;
    } else {
      performanceScore = Math.round(
        studentSatisfaction * 0.4 + academicQuality * 0.35 + commitmentScore * 0.25
      );
    }

    performanceScore = Math.max(35, Math.min(100, performanceScore));
    const clampedSat = Math.max(35, Math.min(100, studentSatisfaction));
    const clampedCommit = Math.max(35, Math.min(100, commitmentScore));
    const clampedAcademic = Math.max(35, Math.min(100, academicQuality));
    const grade = computePerformanceGrade(performanceScore);

    // Build structured notes highlighting contrast clearly when dimensions diverge
    const hasNotableContrast =
      Math.abs(performanceScore - clampedSat) >= 15 ||
      Math.abs(performanceScore - clampedAcademic) >= 15;
    const structuredNotes = hasNotableContrast
      ? `الأداء في العمل: ${grade} (${performanceScore}%) | التعامل ورضا الطلاب: ${computePerformanceGrade(clampedSat)} (${clampedSat}%) | جودة المحاضرات: ${computePerformanceGrade(clampedAcademic)} (${clampedAcademic}%) — ${seg}`
      : seg;

    extracted.push({
      facultyName,
      academicCategory: category,
      academicTitle: title,
      department,
      courseName,
      evaluationDate,
      performanceScore,
      studentSatisfaction: clampedSat,
      commitmentScore: clampedCommit,
      academicQuality: clampedAcademic,
      performanceGrade: grade,
      notes: structuredNotes.slice(0, 950),
    });
  }

  if (extracted.length === 0) {
    return {
      action: 'clarify',
      transcript: trimmed,
      assistantReply:
        'معلش يا صديقي ما لقطتش الاسم أو التقييم كويس — قولي اسم الدكتور ووصف أداؤه أو تقييمه من 1 لـ 5، وهسجّلهولك على طول.',
      evaluations: [],
      audioReplyBase64: null,
    };
  }

  if (extracted.length === 1) {
    const item = extracted[0];
    const satGrade = computePerformanceGrade(item.studentSatisfaction);
    const hasContrast = Math.abs(item.performanceScore - item.studentSatisfaction) >= 15;
    const assistantReply = hasContrast
      ? `تمام يا صديقي، سجلتلك تقييم ${item.facultyName} (${item.department}) بتاريخ ${item.evaluationDate} بدقة: الأداء في العمل «${item.performanceGrade}» (${item.performanceScore}%)، لكن التعامل مع الطلاب في المحاضرات «${satGrade}» (${item.studentSatisfaction}%). كله اتحفظ في السجل!`
      : `عاش يا صديقي، سجلنا تقييم ${item.facultyName} (${item.department}) بتاريخ ${item.evaluationDate} بتقدير «${item.performanceGrade}» (${item.performanceScore}%) ورضا طلاب «${satGrade}» (${item.studentSatisfaction}%).`;

    return {
      action: 'create_evaluations',
      transcript: trimmed,
      assistantReply,
      evaluations: extracted,
      audioReplyBase64: null,
    };
  }

  const namesSummary = extracted
    .map((e) => `${e.facultyName} (العمل: ${e.performanceGrade} · الطلاب: ${computePerformanceGrade(e.studentSatisfaction)})`)
    .join('، و');
  return {
    action: 'create_evaluations',
    transcript: trimmed,
    assistantReply: `تمام يا باشا، حفظتلك ${extracted.length} تقييمات دفعة واحدة في السجل: ${namesSummary}. كله متسجّل ومظبوط!`,
    evaluations: extracted,
    audioReplyBase64: null,
  };
}
