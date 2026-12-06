import {
  computePerformanceGrade,
  getTodayIsoDate,
  type AcademicCategory,
  type EvaluationDraftInput,
  type PerformanceEvaluation,
} from '../types/quality';

export interface SurveyCandidate {
  key: string;
  facultyName: string;
  academicCategory: AcademicCategory;
  academicTitle: string;
  department: string;
  courseName: string;
  previousCount: number;
  lastScore: number;
}

export type SurveyCriterionId = 'work' | 'students' | 'commitment' | 'lectures' | 'overall';

export interface SurveyQuestionDef {
  id: SurveyCriterionId;
  shortLabel: string;
  buildPrompt: (candidate: SurveyCandidate, isFirstQuestionOfCall: boolean, prevAck?: string) => string;
}

export type SurveyCallDepth = 'detailed' | 'quick';

export interface ParsedSurveyVoiceResponse {
  kind: 'rating' | 'repeat' | 'skip_question' | 'skip_doctor' | 'end_call' | 'unknown';
  rating?: number; // 1 to 5 (supports half-steps like 3.5, 4.5)
  rawText: string;
}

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
    name.replace(/^(أ\.د\.|ا\.د\.|أستاذ دكتور|استاذ دكتور|أستاذ مساعد|الدكتور|الدكتورة|الدكتوره|دكتور|دكتورة|دكتوره|د\.|الأستاذ|الاستاذ|المعيدة|المعيده|المعيد|معيدة|معيده|معيد|م\.م\.|م\.)\s*/g, '')
  );
}

/**
 * Extracts unique registered faculty & teaching assistants from existing Firestore evaluations
 * so Survey Call Mode only activates when doctor data actually exists.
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
 * Handles digits (1-5, ١-٥), spoken Egyptian/MSA numerals, half-points (أربعة ونص),
 * qualitative ratings (ممتاز/كويس/ضعيف), and call control voice commands.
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

  // 4. Out-of-10 conversion if user accidentally says "8 من 10"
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

/**
 * Warm, conversational Egyptian-Arabic questions sounding like a trusted close friend
 * you've known for years (telecom IVR structure without robotic stiffness).
 */
export function getSurveyQuestions(depth: SurveyCallDepth): SurveyQuestionDef[] {
  if (depth === 'quick') {
    return [
      {
        id: 'overall',
        shortLabel: 'التقييم العام',
        buildPrompt: (candidate, isFirst, prevAck) => {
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
      shortLabel: 'الأداء في الشغل',
      buildPrompt: (candidate, isFirst, prevAck) => {
        if (isFirst) {
          return `أهلاً يا صديقي، منور الدنيا! يلا نبدأ سوا مكالمة استطلاع الرأي، هسألك وتقولي من واحد لخمسة على طول. نبدأ بـ ${candidate.facultyName} في قسم ${candidate.department}: أول سؤال، تدي أداؤه في الشغل كام من خمسة؟`;
        }
        return `${prevAck ? `${prevAck} ` : ''}ندخل دلوقتي على ${candidate.facultyName} في قسم ${candidate.department}: من واحد لخمسة، تقييمك لأداؤه في الشغل كام؟`;
      },
    },
    {
      id: 'students',
      shortLabel: 'التعامل ورضا الطلاب',
      buildPrompt: (candidate, _isFirst, prevAck) =>
        `${prevAck ? `${prevAck} ` : ''}طب وبالنسبة لتعامله مع الطلاب ورضاهم عنه، تدي ${candidate.facultyName} كام من خمسة؟`,
    },
    {
      id: 'commitment',
      shortLabel: 'الالتزام والمواعيد',
      buildPrompt: (_candidate, _isFirst, prevAck) =>
        `${prevAck ? `${prevAck} ` : ''}جميل الكلام. طب التزامه بالمواعيد والحضور، ياخد كام من خمسة؟`,
    },
    {
      id: 'lectures',
      shortLabel: 'جودة المحاضرات والشرح',
      buildPrompt: (candidate, _isFirst, prevAck) =>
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

export function buildEvaluationDraftFromSurvey(
  candidate: SurveyCandidate,
  answers: Partial<Record<SurveyCriterionId, number>>
): EvaluationDraftInput {
  const overall = answers.overall;
  const workR = answers.work ?? overall ?? 3;
  const studentsR = answers.students ?? overall ?? workR;
  const commitR = answers.commitment ?? overall ?? workR;
  const lecturesR = answers.lectures ?? overall ?? studentsR;

  const performanceScore = ratingOneToFiveToPercent(workR);
  const studentSatisfaction = ratingOneToFiveToPercent(studentsR);
  const commitmentScore = ratingOneToFiveToPercent(commitR);
  const academicQuality = ratingOneToFiveToPercent(lecturesR);
  const performanceGrade = computePerformanceGrade(performanceScore);

  const avgFive = Number(
    ((workR + studentsR + commitR + lecturesR) / 4).toFixed(1)
  );

  const notes =
    overall !== undefined
      ? `استطلاع رأي صوتي سريع (من 1 إلى 5): التقييم العام ${overall}/5 (${describeRatingOneToFive(overall)} — ${performanceScore}%).`
      : `استطلاع رأي صوتي (من 1 إلى 5) بمتوسط ${avgFive}/5: الأداء في الشغل ${workR}/5 · رضا الطلاب ${studentsR}/5 · الالتزام ${commitR}/5 · جودة المحاضرات ${lecturesR}/5.`;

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
