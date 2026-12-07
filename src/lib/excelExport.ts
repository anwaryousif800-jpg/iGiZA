import * as XLSX from 'xlsx';
import {
  buildPerformanceMatrix,
  getCategoryLabel,
  getSourceLabel,
  getTodayIsoDate,
  type PerformanceEvaluation,
  type SurveyCriterionItem,
} from '../types/quality';
import {
  computeAverageForCriterion,
  resolveCriterionScoreForEvaluation,
  resolveTableCriteriaColumns,
} from './surveyCallEngine';
import { saveExportFile } from './deviceActions';

async function triggerDownload(blob: Blob, filename: string, mime?: string): Promise<boolean> {
  const res = await saveExportFile(blob, filename, mime);
  return res.ok;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Version 1: Formatted Multi-Sheet RTL Excel Workbook (.xlsx)
 * Sheet 1: Detailed Evaluation Register (dynamic columns linked to active surveyCriteria)
 * Sheet 2: Date × Faculty Performance Matrix
 */
export function exportExcelWorkbookXlsx(
  evaluations: PerformanceEvaluation[],
  surveyCriteria: SurveyCriterionItem[] = []
): void {
  const workbook = XLSX.utils.book_new();
  const today = getTodayIsoDate();
  const criteriaCols = resolveTableCriteriaColumns(surveyCriteria);
  const studentsCol = criteriaCols.find((c) => c.scoreBucket === 'students') ?? null;

  // Sheet 1: Detailed Register
  const detailedHeaders = [
    'م',
    'الاسم',
    'الفئة الأكاديمية',
    'الدرجة العلمية',
    'القسم العلمي',
    'المقرر الدراسي',
    'تاريخ التقييم',
    ...criteriaCols.map((c) => `${c.label} (%)`),
    'التقدير العام',
    'حالة السجل',
    'مصدر التسجيل',
    'ملاحظات وتوصيات وحدة الجودة',
  ];

  const detailedRows = evaluations.map((ev, idx) => [
    idx + 1,
    ev.facultyName,
    getCategoryLabel(ev.academicCategory),
    ev.academicTitle,
    ev.department,
    ev.courseName || '—',
    ev.evaluationDate,
    ...criteriaCols.map((col) => {
      const resolved = resolveCriterionScoreForEvaluation(ev, col);
      return resolved !== null ? resolved.score : '—';
    }),
    ev.performanceGrade,
    ev.status === 'archived' ? 'مؤرشف ومعتمد' : 'نشط',
    getSourceLabel(ev.source),
    ev.notes || '—',
  ]);

  const sheet1AoA = [
    ['معهد الجيزة العالي للعلوم الإدارية — وحدة ضمان الجودة'],
    [`تقرير تقييم أداء أعضاء هيئة التدريس والهيئة المعاونة | تاريخ الإصدار: ${today}`],
    [],
    detailedHeaders,
    ...detailedRows,
  ];

  const detailedSheet = XLSX.utils.aoa_to_sheet(sheet1AoA);
  detailedSheet['!views'] = [{ RTL: true }];
  detailedSheet['!cols'] = [
    { wch: 6 },
    { wch: 28 },
    { wch: 20 },
    { wch: 16 },
    { wch: 24 },
    { wch: 24 },
    { wch: 14 },
    ...criteriaCols.map(() => ({ wch: 18 })),
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 44 },
  ];
  XLSX.utils.book_append_sheet(workbook, detailedSheet, 'سجل التقييم التفصيلي');

  // Sheet 2: Performance Matrix (Faculty Name × Dates)
  const { dates, rows: matrixRows } = buildPerformanceMatrix(evaluations);
  const matrixHeaders = [
    'م',
    'الاسم',
    'الفئة',
    'القسم العلمي',
    ...dates.map((d) => `يوم ${d}`),
    'متوسط الأداء (%)',
    ...(studentsCol ? [`متوسط ${studentsCol.label} (%)`] : []),
    'عدد التقييمات',
    'التقدير العام',
  ];

  const matrixBody = matrixRows.map((row, idx) => [
    idx + 1,
    row.facultyName,
    getCategoryLabel(row.academicCategory),
    row.department,
    ...dates.map((d) => {
      const cell = row.scoresByDate[d];
      if (!cell) return '—';
      return studentsCol
        ? `أداء ${cell.performanceScore}% | ${studentsCol.label} ${cell.studentSatisfaction}%`
        : `${cell.performanceScore}%`;
    }),
    row.avgPerformance,
    ...(studentsCol ? [row.avgSatisfaction] : []),
    row.totalEvaluations,
    row.overallGrade,
  ]);

  const sheet2AoA = [
    ['معهد الجيزة العالي للعلوم الإدارية — مصفوفة تقييم الأداء بالأيام'],
    [`مصفوفة إكسيل مقارنة حسب الأيام | تاريخ الإصدار: ${today}`],
    [],
    matrixHeaders,
    ...matrixBody,
  ];

  const matrixSheet = XLSX.utils.aoa_to_sheet(sheet2AoA);
  matrixSheet['!views'] = [{ RTL: true }];
  matrixSheet['!cols'] = [
    { wch: 6 },
    { wch: 28 },
    { wch: 20 },
    { wch: 24 },
    ...dates.map(() => ({ wch: studentsCol ? 26 : 16 })),
    { wch: 16 },
    ...(studentsCol ? [{ wch: 20 }] : []),
    { wch: 14 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(workbook, matrixSheet, 'مصفوفة الأداء بالأيام');

  const wbout = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([wbout], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  void triggerDownload(
    blob,
    `تقرير_وحدة_الجودة_معهد_الجيزة_${today}.xlsx`,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
}

/**
 * Version 2: Universal Excel-Compatible CSV (.csv with UTF-8 BOM for Arabic Excel support)
 */
export function exportExcelCsvUtf8(
  evaluations: PerformanceEvaluation[],
  mode: 'detailed' | 'matrix',
  surveyCriteria: SurveyCriterionItem[] = []
): void {
  const today = getTodayIsoDate();
  const criteriaCols = resolveTableCriteriaColumns(surveyCriteria);
  const studentsCol = criteriaCols.find((c) => c.scoreBucket === 'students') ?? null;
  let lines: string[] = [];

  if (mode === 'matrix') {
    const { dates, rows } = buildPerformanceMatrix(evaluations);
    const headers = [
      'م',
      'الاسم',
      'الفئة الأكاديمية',
      'الدرجة العلمية',
      'القسم العلمي',
      ...dates.map((d) => `تاريخ ${d}`),
      'متوسط الأداء (%)',
      ...(studentsCol ? [`متوسط ${studentsCol.label} (%)`] : []),
      'عدد التقييمات',
      'التقدير العام',
    ];
    lines = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r, idx) =>
        [
          idx + 1,
          r.facultyName,
          getCategoryLabel(r.academicCategory),
          r.academicTitle,
          r.department,
          ...dates.map((d) => {
            const cell = r.scoresByDate[d];
            if (!cell) return '-';
            return studentsCol
              ? `${cell.performanceScore}% / ${studentsCol.label} ${cell.studentSatisfaction}%`
              : `${cell.performanceScore}%`;
          }),
          `${r.avgPerformance}%`,
          ...(studentsCol ? [`${r.avgSatisfaction}%`] : []),
          r.totalEvaluations,
          r.overallGrade,
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];
  } else {
    const headers = [
      'م',
      'الاسم',
      'الفئة الأكاديمية',
      'الدرجة العلمية',
      'القسم العلمي',
      'المقرر الدراسي',
      'التاريخ',
      ...criteriaCols.map((c) => `${c.label} (%)`),
      'التقدير العام',
      'ملاحظات وحدة الجودة',
    ];
    lines = [
      headers.map(escapeCsvCell).join(','),
      ...evaluations.map((ev, idx) =>
        [
          idx + 1,
          ev.facultyName,
          getCategoryLabel(ev.academicCategory),
          ev.academicTitle,
          ev.department,
          ev.courseName || '-',
          ev.evaluationDate,
          ...criteriaCols.map((col) => {
            const resolved = resolveCriterionScoreForEvaluation(ev, col);
            return resolved !== null ? `${resolved.score}%` : '-';
          }),
          ev.performanceGrade,
          ev.notes || '-',
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];
  }

  // UTF-8 BOM ensures Arabic opens properly in Microsoft Excel
  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const suffix = mode === 'matrix' ? 'مصفوفة' : 'تفصيلي';
  void triggerDownload(blob, `وحدة_الجودة_معهد_الجيزة_${suffix}_${today}.csv`, 'text/csv');
}

function escapeWordHtml(value: string | number): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Version 3: Formatted RTL Microsoft Word Document (.doc) compatible with Word, WPS, Google Docs & Android Office
 */
export function exportWordDocumentDoc(
  evaluations: PerformanceEvaluation[],
  mode: 'detailed' | 'matrix',
  filterDescription = 'جميع أعضاء هيئة التدريس والهيئة المعاونة',
  surveyCriteria: SurveyCriterionItem[] = []
): void {
  const today = getTodayIsoDate();
  const criteriaCols = resolveTableCriteriaColumns(surveyCriteria);
  const studentsCol = criteriaCols.find((c) => c.scoreBucket === 'students') ?? null;
  const featuredCol = studentsCol ?? criteriaCols[0] ?? null;

  const avgPerf =
    evaluations.length > 0
      ? Math.round(evaluations.reduce((s, e) => s + e.performanceScore, 0) / evaluations.length)
      : 0;
  const featuredStats = featuredCol
    ? computeAverageForCriterion(evaluations, featuredCol)
    : { average: 0, count: 0 };

  let tableHtml = '';
  if (mode === 'matrix') {
    const { dates, rows } = buildPerformanceMatrix(evaluations);
    const headerCells = [
      '<th>م</th>',
      '<th>الاسم</th>',
      '<th>الفئة</th>',
      '<th>القسم</th>',
      ...dates.map((d) => `<th>${escapeWordHtml(d)}</th>`),
      '<th>متوسط الأداء</th>',
      ...(studentsCol ? [`<th>${escapeWordHtml(studentsCol.label)}</th>`] : []),
      '<th>التقدير</th>',
    ].join('');
    const bodyRows = rows
      .map((r, idx) => {
        const dateCells = dates
          .map((d) => {
            const cell = r.scoresByDate[d];
            if (!cell) return '<td>—</td>';
            return `<td>${
              studentsCol
                ? `${cell.performanceScore}% / ${cell.studentSatisfaction}%`
                : `${cell.performanceScore}%`
            }</td>`;
          })
          .join('');
        const studentsTd = studentsCol ? `<td>${r.avgSatisfaction}%</td>` : '';
        return `<tr><td>${idx + 1}</td><td>${escapeWordHtml(r.facultyName)}</td><td>${escapeWordHtml(getCategoryLabel(r.academicCategory))}</td><td>${escapeWordHtml(r.department)}</td>${dateCells}<td><strong>${r.avgPerformance}%</strong></td>${studentsTd}<td>${escapeWordHtml(r.overallGrade)}</td></tr>`;
      })
      .join('');
    tableHtml = `<table><thead><tr>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table>`;
  } else {
    const criteriaHeaderCells = criteriaCols
      .map((col) => `<th>${escapeWordHtml(col.label)}</th>`)
      .join('');
    const bodyRows = evaluations
      .map((ev, idx) => {
        const criteriaTds = criteriaCols
          .map((col) => {
            const resolved = resolveCriterionScoreForEvaluation(ev, col);
            if (resolved === null) return '<td>—</td>';
            const starSuffix =
              resolved.ratingOutOfFive !== undefined ? ` (${resolved.ratingOutOfFive}/5)` : '';
            return `<td><strong>${resolved.score}%</strong>${escapeWordHtml(starSuffix)}</td>`;
          })
          .join('');
        return `<tr>
          <td>${idx + 1}</td>
          <td>${escapeWordHtml(ev.facultyName)}</td>
          <td>${escapeWordHtml(getCategoryLabel(ev.academicCategory))}</td>
          <td>${escapeWordHtml(ev.department)}</td>
          <td>${escapeWordHtml(ev.courseName || '—')}</td>
          <td>${escapeWordHtml(ev.evaluationDate)}</td>
          ${criteriaTds}
          <td>${escapeWordHtml(ev.performanceGrade)}</td>
          <td>${escapeWordHtml(ev.notes || '—')}</td>
        </tr>`;
      })
      .join('');
    tableHtml = `<table>
      <thead>
        <tr>
          <th>م</th><th>الاسم</th><th>الفئة</th><th>القسم</th><th>المقرر</th><th>التاريخ</th>${criteriaHeaderCells}<th>التقدير</th><th>الملاحظات</th>
        </tr>
      </thead>
      <tbody>${bodyRows}</tbody>
    </table>`;
  }

  const featuredSummarySnippet =
    featuredCol && featuredStats.count > 0
      ? ` · <strong>متوسط ${escapeWordHtml(featuredCol.label)}:</strong> ${featuredStats.average}%`
      : '';

  const wordHtml = `\uFEFF<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>تقرير وحدة ضمان الجودة — معهد الجيزة العالي للعلوم الإدارية</title>
  <style>
    body { font-family: 'Cairo', 'Arial', sans-serif; direction: rtl; color: #06281F; padding: 24px; }
    h1 { color: #064E3B; font-size: 18pt; margin: 0 0 6px; }
    p { font-size: 10.5pt; line-height: 1.6; margin: 3px 0; }
    .summary { background: #ECFDF5; border: 1px solid #A7F3D0; padding: 10px 14px; margin: 12px 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 9.5pt; }
    th { background: #064E3B; color: #FFFFFF; padding: 7px 6px; border: 1px solid #064E3B; text-align: right; }
    td { padding: 6px; border: 1px solid #CBD5E1; text-align: right; }
  </style>
</head>
<body>
  <p style="color:#9A7520;font-weight:bold;">وزارة التعليم العالي · معهد الجيزة العالي للعلوم الإدارية — وحدة ضمان الجودة</p>
  <h1>تقرير تقييم أداء أعضاء هيئة التدريس والهيئة المعاونة</h1>
  <div class="summary">
    <p><strong>نطاق التقرير:</strong> ${escapeWordHtml(filterDescription)} · <strong>تاريخ الإصدار:</strong> ${today}</p>
    <p><strong>عدد السجلات:</strong> ${evaluations.length} · <strong>متوسط الأداء العام:</strong> ${avgPerf}%${featuredSummarySnippet}</p>
  </div>
  ${tableHtml}
</body>
</html>`;

  const blob = new Blob([wordHtml], { type: 'application/msword;charset=utf-8' });
  const suffix = mode === 'matrix' ? 'مصفوفة' : 'تفصيلي';
  void triggerDownload(blob, `تقرير_وحدة_الجودة_${suffix}_${today}.doc`, 'application/msword');
}
