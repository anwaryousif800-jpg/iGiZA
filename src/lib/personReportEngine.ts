import * as XLSX from 'xlsx';
import {
  computePerformanceGrade,
  getCategoryLabel,
  type AcademicCategory,
  type PerformanceEvaluation,
  type PerformanceGrade,
} from '../types/quality';
import { saveExportFile } from './deviceActions';

export interface IndividualPersonReport {
  facultyKey: string;
  facultyName: string;
  academicCategory: AcademicCategory;
  academicTitle: string;
  departments: string[];
  courses: string[];
  totalEvaluations: number;
  firstDate: string;
  latestDate: string;
  avgPerformance: number;
  avgSatisfaction: number;
  avgCommitment: number;
  avgQuality: number;
  overallGrade: PerformanceGrade;
  satisfactionGrade: PerformanceGrade;
  commitmentGrade: PerformanceGrade;
  qualityGrade: PerformanceGrade;
  trend: 'improving' | 'stable' | 'declining' | 'single';
  trendDelta: number;
  strengths: string[];
  improvementAreas: string[];
  recommendation: string;
  spokenSummary: string;
  records: PerformanceEvaluation[];
}

export function normalizeArabicForSearch(text: string): string {
  return text
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[^\u0600-\u06FFa-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function stripAcademicTitlePrefix(name: string): string {
  return name
    .replace(
      /^(?:أ\.د\.|ا\.د\.|أستاذ دكتور|استاذ دكتور|أستاذ مساعد|استاذ مساعد|الأستاذ|الاستاذ|الأستاذة|الاستاذة|الدكتور|الدكتورة|الدكتوره|دكتور|دكتورة|دكتوره|د\.|م\.م\.|مدرس مساعد|المدرس المساعد|المعيد|المعيدة|المعيده|معيد|معيدة|معيده|المهندس|المهندسة|م\.)\s*/i,
      ''
    )
    .trim();
}

const GENERIC_QUERY_TOKENS = new Set([
  'دكتور',
  'دكتوره',
  'الدكتور',
  'الدكتوره',
  'استاذ',
  'الاستاذ',
  'معيد',
  'معيده',
  'المعيد',
  'المعيده',
  'مدرس',
  'مساعد',
  'عضو',
  'هيئه',
  'التدريس',
  'المعاونه',
  'تقرير',
  'تقارير',
  'تفاصيل',
  'مفصل',
  'ابحث',
  'بحث',
  'عن',
  'علي',
  'في',
  'من',
  'الي',
  'مع',
  'هات',
  'هاتلي',
  'اعرض',
  'طلع',
  'طلعلي',
  'وريني',
  'قولي',
  'عايز',
  'اريد',
  'محتاج',
  'ملف',
  'بيانات',
  'اداء',
  'تقييم',
  'تقييمات',
  'النهارده',
  'اليوم',
  'امبارح',
  'امس',
  'قسم',
  'ماده',
  'محاضره',
  'محاضرات',
  'الطلاب',
  'شخص',
  'اشخاص',
  'لكل',
  'واحد',
  'حده',
  'اخبار',
  'عامل',
  'عامله',
  'ايه',
]);

const PERSON_SEARCH_TRIGGER_RE =
  /(ابحث|بحث عن|تقرير|تقارير|تفاصيل|مفصل|ملف|بيانات|سجل |هات|اعرض|طلع|وريني|قولي عن|قولي |عايز اعرف|اريد اعرف|اخبار|عامل ايه|عامله ايه|ايه اخبار|تقييمه ايه|تقييمها ايه|تقييمه كام|تقييمها كام|تقييمه اي|مستواه ايه|مستواها ايه|اداؤه ايه|اداءه ايه|ادائه ايه|ادائها ايه|مستوي|اداء .* ايه|تقييم .* ايه|حاله )/;

const NEW_EVALUATION_INTENT_RE =
  /(?:^|\s)(?:سجل|قيم|اضف|اضافه)\s+(?:تقييم\s+)?(?:ال)?(?:دكتور|دكتوره|استاذ|معيد|معيده|مدرس|مهندس|د\.|م\.)/;

const RATING_SENTIMENT_OR_SCORE_RE =
  /(ممتاز|ممتازه|هايل|هايله|رائع|رائعه|زي الفل|ميه ميه|كويس|كويسه|جيد|جيده|وحش|وحشه|ضعيف|ضعيفه|سيء|سيئ|سيئه|متوسط|متوسطه|مقبول|مقبوله|مقصر|مقصره|مش كويس|ليس كويس|مبسوطين|بيشتكوا|غير ملتزم|غير منضبط|مش منضبط|ملتزم|منتظم|\b(?:[3-9]\d|100)\s*(?:%|في الميه|بالميه)|\b[1-5](?:[.,]5)?\s*(?:من|\/|علي)\s*(?:5|خمسه)|(?:واحد|اتنين|اثنين|تلاته|ثلاثه|تلات|ثلاث|اربعه|اربع|خمسه|خمس)(?:\s*و\s*نص(?:ف)?)?\s*(?:من|علي)\s*(?:5|خمسه)|(?:تقييمه|تقييمها|ياخد|تاخد|اديله|اديلها|نديه|نديها)\s*[1-5]|\b[5-9]\s*(?:من|\/)\s*10|خمسه و\s*تسعين|تسعين|خمسه و\s*تمانين|تمانين|سبعين|ستين|خمسين)/;

export function buildIndividualPersonReport(
  records: PerformanceEvaluation[]
): IndividualPersonReport {
  const sorted = [...records].sort((a, b) => b.evaluationDate.localeCompare(a.evaluationDate));
  const latest = sorted[0];
  const oldest = sorted[sorted.length - 1];
  const n = sorted.length;

  const avgPerformance = Math.round(sorted.reduce((s, r) => s + r.performanceScore, 0) / n);
  const avgSatisfaction = Math.round(sorted.reduce((s, r) => s + r.studentSatisfaction, 0) / n);
  const avgCommitment = Math.round(sorted.reduce((s, r) => s + r.commitmentScore, 0) / n);
  const avgQuality = Math.round(sorted.reduce((s, r) => s + r.academicQuality, 0) / n);

  const overallGrade = computePerformanceGrade(avgPerformance);
  const satisfactionGrade = computePerformanceGrade(avgSatisfaction);
  const commitmentGrade = computePerformanceGrade(avgCommitment);
  const qualityGrade = computePerformanceGrade(avgQuality);

  const departments = Array.from(new Set(sorted.map((r) => r.department).filter(Boolean)));
  const courses = Array.from(new Set(sorted.map((r) => r.courseName).filter(Boolean)));

  let trend: IndividualPersonReport['trend'] = 'single';
  let trendDelta = 0;
  if (n >= 2) {
    trendDelta = latest.performanceScore - oldest.performanceScore;
    if (trendDelta >= 4) trend = 'improving';
    else if (trendDelta <= -4) trend = 'declining';
    else trend = 'stable';
  }

  const strengths: string[] = [];
  const improvementAreas: string[] = [];

  if (avgPerformance >= 80) {
    strengths.push(`أداء وظيفي ومهني قوي (${avgPerformance}% — ${overallGrade}).`);
  } else if (avgPerformance < 65) {
    improvementAreas.push(`الأداء المهني العام يحتاج إلى خطة تطوير ومتابعة (${avgPerformance}%).`);
  }

  if (avgSatisfaction >= 80) {
    strengths.push(`تفاعل إيجابي ورضا طلابي مرتفع (${avgSatisfaction}% — ${satisfactionGrade}).`);
  } else if (avgSatisfaction < 65) {
    improvementAreas.push(
      `التعامل مع الطلاب ورضا الطلاب داخل المحاضرات يحتاج تحسيناً عاجلاً (${avgSatisfaction}%).`
    );
  }

  if (avgCommitment >= 85) {
    strengths.push(`التزام وانضباط متميز بالمواعيد والعمل (${avgCommitment}%).`);
  } else if (avgCommitment < 70) {
    improvementAreas.push(`الالتزام والانضباط بالمواعيد يحتاج إلى متابعة (${avgCommitment}%).`);
  }

  if (avgQuality >= 80) {
    strengths.push(`جودة عالية في تقديم المحاضرات وتوصيل المادة العلمية (${avgQuality}%).`);
  } else if (avgQuality < 65) {
    improvementAreas.push(`أسلوب الشرح وجودة المحاضرات يحتاجان إلى دعم وتوجيه (${avgQuality}%).`);
  }

  if (strengths.length === 0) {
    strengths.push(`أداء مستقر في الحدود المقبولة عبر ${n} تقييم مسجّل.`);
  }

  let recommendation = '';
  if (avgPerformance >= 75 && avgSatisfaction < 60) {
    recommendation =
      'الأداء في العمل جيد، ولكن يوصى بعقد جلسة توجيه مع وحدة الجودة لتحسين أسلوب التواصل والتفاعل مع الطلاب داخل المحاضرات.';
  } else if (avgSatisfaction >= 80 && avgCommitment < 65) {
    recommendation =
      'يحظى بتقدير ممتاز من الطلاب؛ يوصى بالتنبيه الإداري على الالتزام الكامل بالمواعيد والانضباط الوظيفي.';
  } else if (avgPerformance >= 88 && avgSatisfaction >= 85) {
    recommendation =
      'أداء أكاديمي ومهني متميز يُوصى بتكريمه والاستفادة من خبرته كقدوة داخل القسم ووحدة ضمان الجودة.';
  } else if (avgPerformance < 65 || avgSatisfaction < 65 || avgQuality < 65) {
    recommendation =
      'يوصى بإعداد خطة متابعة قريبة من وحدة ضمان الجودة ورئيس القسم خلال الأسبوعين القادمين لرفع المؤشرات المنخفضة.';
  } else {
    recommendation =
      'أداء جيد ومستقر؛ يُوصى بالاستمرار على نفس النهج مع متابعة دورية لتعزيز التميز الأكاديمي.';
  }

  const trendText =
    trend === 'improving'
      ? `في تحسّن (+${trendDelta}%)`
      : trend === 'declining'
        ? `تراجع (${trendDelta}%)`
        : trend === 'stable'
          ? 'مستقر'
          : 'تقييم مسجّل';

  const spokenSummary = `بص يا صديقي، ده ملخص ${latest.facultyName} (${getCategoryLabel(latest.academicCategory)} - ${departments[0] || 'العلوم الإدارية'}): ليه ${n} تقييم في السجل، متوسط الأداء في الشغل ${avgPerformance}% (${overallGrade})، رضا الطلاب ${avgSatisfaction}% (${satisfactionGrade})، جودة المحاضرات ${avgQuality}%، والالتزام ${avgCommitment}%. مستواه ${trendText}. ${recommendation}`;

  return {
    facultyKey: `${latest.facultyName.trim()}__${latest.academicCategory}`,
    facultyName: latest.facultyName.trim(),
    academicCategory: latest.academicCategory,
    academicTitle: latest.academicTitle,
    departments,
    courses,
    totalEvaluations: n,
    firstDate: oldest.evaluationDate,
    latestDate: latest.evaluationDate,
    avgPerformance,
    avgSatisfaction,
    avgCommitment,
    avgQuality,
    overallGrade,
    satisfactionGrade,
    commitmentGrade,
    qualityGrade,
    trend,
    trendDelta,
    strengths,
    improvementAreas,
    recommendation,
    spokenSummary,
    records: sorted,
  };
}

function groupEvaluationsByPerson(
  evaluations: PerformanceEvaluation[]
): Map<string, PerformanceEvaluation[]> {
  const groups = new Map<string, PerformanceEvaluation[]>();
  for (const ev of evaluations) {
    const cleanKey = normalizeArabicForSearch(stripAcademicTitlePrefix(ev.facultyName));
    const key = cleanKey || ev.facultyName.trim();
    const list = groups.get(key) ?? [];
    list.push(ev);
    groups.set(key, list);
  }
  return groups;
}

export function findMatchingPersonReports(
  queryText: string,
  evaluations: PerformanceEvaluation[],
  explicitMatchedNames?: string[]
): IndividualPersonReport[] {
  if (evaluations.length === 0) return [];

  const groups = groupEvaluationsByPerson(evaluations);
  const matchedKeys = new Set<string>();

  // 1. Match explicit names returned by Gemini AI first
  if (explicitMatchedNames && explicitMatchedNames.length > 0) {
    for (const target of explicitMatchedNames) {
      const normTarget = normalizeArabicForSearch(stripAcademicTitlePrefix(target));
      if (!normTarget) continue;
      for (const [key, records] of groups.entries()) {
        const canonical = normalizeArabicForSearch(
          stripAcademicTitlePrefix(records[0].facultyName)
        );
        if (
          canonical === normTarget ||
          canonical.includes(normTarget) ||
          normTarget.includes(canonical)
        ) {
          matchedKeys.add(key);
        }
      }
    }
  }

  // 2. Match directly from queryText (supports multiple people in one voice/text command!)
  const normQuery = normalizeArabicForSearch(queryText);
  if (normQuery) {
    const queryTokens = normQuery
      .split(' ')
      .filter((t) => t.length >= 2 && !GENERIC_QUERY_TOKENS.has(t));

    // Pass A: Full name or 2-word name pair match
    for (const [key, records] of groups.entries()) {
      const canonical = normalizeArabicForSearch(
        stripAcademicTitlePrefix(records[0].facultyName)
      );
      if (!canonical) continue;
      const parts = canonical.split(' ').filter((p) => p.length >= 2);

      if (canonical.length >= 3 && normQuery.includes(canonical)) {
        matchedKeys.add(key);
        continue;
      }

      if (parts.length >= 2) {
        const firstTwo = `${parts[0]} ${parts[1]}`;
        const firstLast = `${parts[0]} ${parts[parts.length - 1]}`;
        if (normQuery.includes(firstTwo) || normQuery.includes(firstLast)) {
          matchedKeys.add(key);
          continue;
        }
      }
    }

    // Pass B: Individual token match (e.g., user says "طارق وسارة" or "الشافعي")
    if (queryTokens.length > 0) {
      for (const token of queryTokens) {
        // Also strip leading Arabic conjunction "و" (e.g. "وسارة" -> "سارة")
        const candidates =
          token.startsWith('و') && token.length >= 4 ? [token, token.slice(1)] : [token];

        for (const cand of candidates) {
          if (cand.length < 3 || GENERIC_QUERY_TOKENS.has(cand)) continue;
          for (const [key, records] of groups.entries()) {
            if (matchedKeys.has(key)) continue;
            const canonical = normalizeArabicForSearch(
              stripAcademicTitlePrefix(records[0].facultyName)
            );
            const parts = canonical.split(' ').filter((p) => p.length >= 3);
            // Match exact name token or prefix match for Al- prefixed surnames (الشافعي / شافعي)
            const matched = parts.some((p) => {
              const pNoAl = p.startsWith('ال') && p.length > 4 ? p.slice(2) : p;
              const cNoAl = cand.startsWith('ال') && cand.length > 4 ? cand.slice(2) : cand;
              return p === cand || pNoAl === cNoAl;
            });
            if (matched) {
              matchedKeys.add(key);
            }
          }
        }
      }
    }
  }

  const reports: IndividualPersonReport[] = [];
  for (const key of matchedKeys) {
    const records = groups.get(key);
    if (records && records.length > 0) {
      reports.push(buildIndividualPersonReport(records));
    }
  }

  return reports.sort((a, b) => b.avgPerformance - a.avgPerformance);
}

/**
 * Determines whether the user's spoken/typed input is asking to search for specific people
 * and display individual detailed reports (rather than recording a brand-new evaluation).
 */
export function isPersonSearchIntent(
  rawText: string,
  evaluations: PerformanceEvaluation[]
): boolean {
  if (evaluations.length === 0) return false;
  const norm = normalizeArabicForSearch(rawText);
  if (!norm) return false;

  // Never hijack explicit "سجّل / قيّم دكتور ..." commands
  if (NEW_EVALUATION_INTENT_RE.test(norm)) return false;

  const matched = findMatchingPersonReports(rawText, evaluations);
  if (matched.length === 0) return false;

  // Explicit search/report verb + matched person name(s)
  if (PERSON_SEARCH_TRIGGER_RE.test(norm)) {
    return true;
  }

  // User simply said/typed person name(s) without dictating any new rating or score!
  if (!RATING_SENTIMENT_OR_SCORE_RE.test(norm)) {
    return true;
  }

  return false;
}

export function exportIndividualPersonExcel(report: IndividualPersonReport): void {
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };

  const summaryRows = [
    ['التقرير التفصيلي الفردي — وحدة ضمان الجودة (معهد الجيزة العالي للعلوم الإدارية)', ''],
    ['الاسم الكامل', report.facultyName],
    ['الفئة الأكاديمية', getCategoryLabel(report.academicCategory)],
    ['الدرجة العلمية', report.academicTitle],
    ['الأقسام', report.departments.join('، ') || 'العلوم الإدارية'],
    ['المقررات', report.courses.join('، ') || '—'],
    ['إجمالي التقييمات المسجلة', report.totalEvaluations],
    ['الفترة الزمنية', `${report.firstDate} إلى ${report.latestDate}`],
    ['متوسط الأداء في العمل', `${report.avgPerformance}% (${report.overallGrade})`],
    ['متوسط رضا الطلاب والتعامل', `${report.avgSatisfaction}% (${report.satisfactionGrade})`],
    ['متوسط الالتزام والانضباط', `${report.avgCommitment}% (${report.commitmentGrade})`],
    ['متوسط جودة المحاضرات والشرح', `${report.avgQuality}% (${report.qualityGrade})`],
    ['نقاط القوة', report.strengths.join(' | ')],
    ['جوانب تحتاج تحسين', report.improvementAreas.join(' | ') || 'لا توجد ملاحظات سلبية'],
    ['توصية وحدة الجودة', report.recommendation],
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 28 }, { wch: 62 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'ملخص العضو');

  const historyHeader = [
    'التاريخ',
    'القسم',
    'المقرر / المحاضرة',
    'الأداء في العمل %',
    'رضا الطلاب %',
    'الالتزام %',
    'جودة المحاضرات %',
    'التقدير',
    'الملاحظات',
  ];
  const historyRows = report.records.map((r) => [
    r.evaluationDate,
    r.department,
    r.courseName || '—',
    r.performanceScore,
    r.studentSatisfaction,
    r.commitmentScore,
    r.academicQuality,
    r.performanceGrade,
    r.notes || '—',
  ]);
  const wsHistory = XLSX.utils.aoa_to_sheet([historyHeader, ...historyRows]);
  wsHistory['!cols'] = [
    { wch: 14 },
    { wch: 22 },
    { wch: 22 },
    { wch: 16 },
    { wch: 14 },
    { wch: 12 },
    { wch: 16 },
    { wch: 14 },
    { wch: 44 },
  ];
  XLSX.utils.book_append_sheet(wb, wsHistory, 'سجل التقييمات');

  const safeFileName = report.facultyName.replace(/[^\u0600-\u06FFa-zA-Z0-9_-]+/g, '_');
  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([wbout], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  void saveExportFile(blob, `تقرير_${safeFileName}_${report.latestDate}.xlsx`);
}

function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function exportIndividualPersonWord(report: IndividualPersonReport): void {
  const safeFileName = report.facultyName.replace(/[^\u0600-\u06FFa-zA-Z0-9_-]+/g, '_');
  const rowsHtml = report.records
    .map(
      (r, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td>${escapeHtml(r.evaluationDate)}</td>
        <td>${escapeHtml(r.department)}</td>
        <td>${escapeHtml(r.courseName || '—')}</td>
        <td>${r.performanceScore}%</td>
        <td>${r.studentSatisfaction}%</td>
        <td>${r.commitmentScore}%</td>
        <td>${r.academicQuality}%</td>
        <td>${escapeHtml(r.performanceGrade)}</td>
        <td>${escapeHtml(r.notes || '—')}</td>
      </tr>`
    )
    .join('');

  const wordHtml = `\uFEFF<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>التقرير الفردي — ${escapeHtml(report.facultyName)}</title>
  <style>
    body { font-family: 'Cairo', 'Arial', sans-serif; direction: rtl; color: #06281F; padding: 24px; }
    h1 { color: #064E3B; font-size: 20pt; margin: 0 0 6px; }
    h2 { color: #065F46; font-size: 13pt; margin: 18px 0 8px; border-bottom: 2px solid #C8A24A; padding-bottom: 4px; }
    p { font-size: 11pt; line-height: 1.7; margin: 4px 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 10pt; }
    th { background: #064E3B; color: #FFFFFF; padding: 8px 6px; border: 1px solid #064E3B; text-align: right; }
    td { padding: 7px 6px; border: 1px solid #CBD5E1; text-align: right; }
    .meta { background: #ECFDF5; border: 1px solid #A7F3D0; padding: 12px; margin: 12px 0; }
  </style>
</head>
<body>
  <p style="color:#9A7520;font-weight:bold;">وزارة التعليم العالي · معهد الجيزة العالي للعلوم الإدارية — وحدة ضمان الجودة</p>
  <h1>التقرير التفصيلي الفردي: ${escapeHtml(report.facultyName)}</h1>
  <div class="meta">
    <p><strong>الفئة الأكاديمية:</strong> ${escapeHtml(getCategoryLabel(report.academicCategory))} · <strong>الدرجة:</strong> ${escapeHtml(report.academicTitle)}</p>
    <p><strong>الأقسام:</strong> ${escapeHtml(report.departments.join('، ') || 'العلوم الإدارية')} · <strong>عدد التقييمات:</strong> ${report.totalEvaluations}</p>
    <p><strong>متوسط الأداء العام:</strong> ${report.avgPerformance}% (${escapeHtml(report.overallGrade)}) · <strong>رضا الطلاب:</strong> ${report.avgSatisfaction}% (${escapeHtml(report.satisfactionGrade)})</p>
    <p><strong>الالتزام والانضباط:</strong> ${report.avgCommitment}% · <strong>جودة المحاضرات:</strong> ${report.avgQuality}%</p>
  </div>
  <h2>نقاط القوة وجوانب التحسين والتوصية</h2>
  <p><strong>نقاط القوة:</strong> ${escapeHtml(report.strengths.join(' | '))}</p>
  <p><strong>جوانب التحسين:</strong> ${escapeHtml(report.improvementAreas.join(' | ') || 'لا توجد ملاحظات سلبية')}</p>
  <p><strong>توصية وحدة الجودة:</strong> ${escapeHtml(report.recommendation)}</p>
  <h2>سجل التقييمات التفصيلي</h2>
  <table>
    <thead>
      <tr>
        <th>م</th><th>التاريخ</th><th>القسم</th><th>المقرر</th><th>الأداء</th><th>رضا الطلاب</th><th>الالتزام</th><th>الجودة</th><th>التقدير</th><th>الملاحظات</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body>
</html>`;

  const blob = new Blob([wordHtml], { type: 'application/msword;charset=utf-8' });
  void saveExportFile(blob, `تقرير_${safeFileName}_${report.latestDate}.doc`, 'application/msword');
}
