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
  extractGeneralTopicRatingOutOfFive,
  resolveCriterionScoreForEvaluation,
  resolveTableCriteriaColumns,
} from './surveyCallEngine';
import { saveExportFile } from './deviceActions';
import { buildSafeXlsxBlob, neutralizeSpreadsheetFormula } from './safeXlsxWriter';
import {
  filterAcademicCriteriaColumns,
  resolveCellDisplayValue,
  type TableScopeConfig,
} from './tableColumnsConfig';

async function triggerDownload(blob: Blob, filename: string, mime?: string): Promise<boolean> {
  const res = await saveExportFile(blob, filename, mime);
  return res.ok;
}

function escapeCsvCell(value: string | number): string {
  const raw = typeof value === 'number' ? String(value) : neutralizeSpreadsheetFormula(String(value ?? ''));
  if (/[",\n\r]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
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
  const today = getTodayIsoDate();
  const criteriaCols = filterAcademicCriteriaColumns(resolveTableCriteriaColumns(surveyCriteria));
  const studentsCol = criteriaCols.find((c) => c.scoreBucket === 'students') ?? null;

  // Sheet 1: Detailed Register
  const detailedHeaders = [
    'م',
    'الاسم',
    'الفئة الأكاديمية',
    'الدرجة العلمية',
    'القسم العلمي',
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

  void buildSafeXlsxBlob([
    {
      name: 'سجل التقييم التفصيلي',
      rows: sheet1AoA,
      rtl: true,
      colWidths: [6, 28, 20, 16, 24, 14, ...criteriaCols.map(() => 18), 14, 14, 14, 44],
    },
    {
      name: 'مصفوفة الأداء بالأيام',
      rows: sheet2AoA,
      rtl: true,
      colWidths: [
        6,
        28,
        20,
        24,
        ...dates.map(() => (studentsCol ? 26 : 16)),
        16,
        ...(studentsCol ? [20] : []),
        14,
        14,
      ],
    },
  ]).then((blob) =>
    triggerDownload(
      blob,
      `تقرير_وحدة_الجودة_معهد_الجيزة_${today}.xlsx`,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    )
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
  const criteriaCols = filterAcademicCriteriaColumns(resolveTableCriteriaColumns(surveyCriteria));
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
  surveyCriteria: SurveyCriterionItem[] = [],
  scopeConfig?: TableScopeConfig,
  evaluationCategories: Array<{ id: string; name: string }> = []
): void {
  const today = getTodayIsoDate();
  const criteriaCols = filterAcademicCriteriaColumns(resolveTableCriteriaColumns(surveyCriteria));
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
        return `<tr><td>${idx + 1}</td><td>${escapeWordHtml(r.facultyName)}</td><td>${escapeWordHtml(getCategoryLabel(r.academicCategory, evaluationCategories as never))}</td><td>${escapeWordHtml(r.department)}</td>${dateCells}<td><strong>${r.avgPerformance}%</strong></td>${studentsTd}<td>${escapeWordHtml(r.overallGrade)}</td></tr>`;
      })
      .join('');
    tableHtml = `<table><thead><tr>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table>`;
  } else if (scopeConfig) {
    const visibleCols = scopeConfig.columns.filter((c) => c.visible);
    const headerCells = [
      '<th>م</th>',
      ...visibleCols.map((c) => `<th>${escapeWordHtml(c.label)}</th>`),
    ].join('');
    const bodyRows = evaluations
      .map((ev, idx) => {
        const tds = visibleCols
          .map((col) => {
            const val = resolveCellDisplayValue(
              ev,
              col,
              'academic',
              criteriaCols,
              evaluationCategories
            );
            return `<td>${val.isEmphasis ? `<strong>${escapeWordHtml(val.text)}</strong>` : escapeWordHtml(val.text)}</td>`;
          })
          .join('');
        return `<tr><td>${idx + 1}</td>${tds}</tr>`;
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
          <td>${escapeWordHtml(getCategoryLabel(ev.academicCategory, evaluationCategories as never))}</td>
          <td>${escapeWordHtml(ev.department)}</td>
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
          <th>م</th><th>الاسم</th><th>الفئة</th><th>القسم</th><th>التاريخ</th>${criteriaHeaderCells}<th>التقدير</th><th>الملاحظات</th>
        </tr>
      </thead>
      <tbody>${bodyRows}</tbody>
    </table>`;
  }

  const featuredSummarySnippet =
    featuredCol && featuredStats.count > 0
      ? ` · <strong>متوسط ${escapeWordHtml(featuredCol.label)}:</strong> ${featuredStats.average}%`
      : '';
  const docHeading = scopeConfig?.reportTitle || 'تقرير تقييم أداء أعضاء هيئة التدريس والهيئة المعاونة';

  const wordHtml = `\uFEFF<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>${escapeWordHtml(docHeading)} — معهد الجيزة العالي للعلوم الإدارية</title>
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
  <h1>${escapeWordHtml(docHeading)}</h1>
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

/**
 * Tailored Excel (.xlsx) export for General (Non-Doctor) Topic evaluations
 * Sheet 1: Detailed ledger (Topic, Group, Question/Session, Date, Rating/5, Percent %, Grade, Notes)
 * Sheet 2: Topic × Dates Matrix with 1–5 star averages
 */
export function exportGeneralTopicsWorkbookXlsx(evaluations: PerformanceEvaluation[]): void {
  const today = getTodayIsoDate();

  const detailedHeaders = [
    'م',
    'البند / المحور المقيّم',
    'المجموعة',
    'السؤال / الجلسة',
    'تاريخ التقييم',
    'التقييم (من 5)',
    'النسبة (%)',
    'التقدير العام',
    'حالة السجل',
    'مصدر التسجيل',
    'الملاحظات والتفاصيل',
  ];

  const detailedRows = evaluations.map((ev, idx) => {
    const stars = extractGeneralTopicRatingOutOfFive(ev.notes, ev.performanceScore);
    return [
      idx + 1,
      ev.facultyName,
      ev.department || 'تقييمات عامة',
      ev.courseName || '—',
      ev.evaluationDate,
      `${stars} / 5`,
      ev.performanceScore,
      ev.performanceGrade,
      ev.status === 'archived' ? 'مؤرشف ومعتمد' : 'نشط',
      getSourceLabel(ev.source),
      ev.notes || '—',
    ];
  });

  const sheet1AoA = [
    ['معهد الجيزة العالي للعلوم الإدارية — وحدة ضمان الجودة'],
    [`سجل التقييمات الأخرى (غير الدكاترة) | تاريخ الإصدار: ${today}`],
    [],
    detailedHeaders,
    ...detailedRows,
  ];

  const { dates, rows: matrixRows } = buildPerformanceMatrix(evaluations);
  const matrixHeaders = [
    'م',
    'البند / المحور المقيّم',
    'المجموعة',
    ...dates.map((d) => `يوم ${d}`),
    'عدد التقييمات',
    'متوسط التقييم (من 5)',
    'متوسط النسبة (%)',
    'التقدير العام',
  ];

  const matrixBody = matrixRows.map((row, idx) => {
    const topicRecords = evaluations.filter(
      (e) => e.facultyName === row.facultyName && e.department === row.department
    );
    const avgStars =
      topicRecords.length > 0
        ? Number(
            (
              topicRecords.reduce(
                (s, e) => s + extractGeneralTopicRatingOutOfFive(e.notes, e.performanceScore),
                0
              ) / topicRecords.length
            ).toFixed(1)
          )
        : 0;
    return [
      idx + 1,
      row.facultyName,
      row.department || 'تقييمات عامة',
      ...dates.map((d) => {
        const cell = row.scoresByDate[d];
        if (!cell) return '—';
        const dayRec = topicRecords.find((e) => e.evaluationDate === d);
        const dayStars = dayRec
          ? extractGeneralTopicRatingOutOfFive(dayRec.notes, cell.performanceScore)
          : extractGeneralTopicRatingOutOfFive('', cell.performanceScore);
        return `${dayStars}/5 (${cell.performanceScore}%)`;
      }),
      row.totalEvaluations,
      `${avgStars} / 5`,
      row.avgPerformance,
      row.overallGrade,
    ];
  });

  const sheet2AoA = [
    ['معهد الجيزة العالي للعلوم الإدارية — ملخص ومصفوفة التقييمات الأخرى'],
    [`مصفوفة مقارنة حسب البنود والأيام | تاريخ الإصدار: ${today}`],
    [],
    matrixHeaders,
    ...matrixBody,
  ];

  void buildSafeXlsxBlob([
    {
      name: 'سجل التقييمات الأخرى',
      rows: sheet1AoA,
      rtl: true,
      colWidths: [6, 28, 22, 32, 14, 14, 12, 14, 14, 14, 44],
    },
    {
      name: 'ملخص حسب البند',
      rows: sheet2AoA,
      rtl: true,
      colWidths: [6, 28, 22, ...dates.map(() => 18), 14, 18, 16, 14],
    },
  ]).then((blob) =>
    triggerDownload(
      blob,
      `جدول_التقييمات_الأخرى_معهد_الجيزة_${today}.xlsx`,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    )
  );
}

/**
 * Tailored CSV (UTF-8 BOM) export for General (Non-Doctor) Topic evaluations
 */
export function exportGeneralTopicsCsvUtf8(
  evaluations: PerformanceEvaluation[],
  mode: 'detailed' | 'matrix'
): void {
  const today = getTodayIsoDate();
  let lines: string[] = [];

  if (mode === 'matrix') {
    const { dates, rows } = buildPerformanceMatrix(evaluations);
    const headers = [
      'م',
      'البند / المحور المقيّم',
      'المجموعة',
      ...dates.map((d) => `تاريخ ${d}`),
      'عدد التقييمات',
      'متوسط من 5',
      'متوسط النسبة (%)',
      'التقدير العام',
    ];
    lines = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r, idx) => {
        const topicRecords = evaluations.filter(
          (e) => e.facultyName === r.facultyName && e.department === r.department
        );
        const avgStars =
          topicRecords.length > 0
            ? (
                topicRecords.reduce(
                  (s, e) => s + extractGeneralTopicRatingOutOfFive(e.notes, e.performanceScore),
                  0
                ) / topicRecords.length
              ).toFixed(1)
            : '0';
        return [
          idx + 1,
          r.facultyName,
          r.department || 'تقييمات عامة',
          ...dates.map((d) => {
            const cell = r.scoresByDate[d];
            if (!cell) return '-';
            const dayRec = topicRecords.find((e) => e.evaluationDate === d);
            const dayStars = dayRec
              ? extractGeneralTopicRatingOutOfFive(dayRec.notes, cell.performanceScore)
              : extractGeneralTopicRatingOutOfFive('', cell.performanceScore);
            return `${dayStars}/5 (${cell.performanceScore}%)`;
          }),
          r.totalEvaluations,
          `${avgStars}/5`,
          `${r.avgPerformance}%`,
          r.overallGrade,
        ]
          .map(escapeCsvCell)
          .join(',');
      }),
    ];
  } else {
    const headers = [
      'م',
      'البند / المحور المقيّم',
      'المجموعة',
      'السؤال / الجلسة',
      'التاريخ',
      'التقييم من 5',
      'النسبة (%)',
      'التقدير العام',
      'الملاحظات',
    ];
    lines = [
      headers.map(escapeCsvCell).join(','),
      ...evaluations.map((ev, idx) => {
        const stars = extractGeneralTopicRatingOutOfFive(ev.notes, ev.performanceScore);
        return [
          idx + 1,
          ev.facultyName,
          ev.department || 'تقييمات عامة',
          ev.courseName || '-',
          ev.evaluationDate,
          `${stars}/5`,
          `${ev.performanceScore}%`,
          ev.performanceGrade,
          ev.notes || '-',
        ]
          .map(escapeCsvCell)
          .join(',');
      }),
    ];
  }

  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const suffix = mode === 'matrix' ? 'ملخص' : 'تفصيلي';
  void triggerDownload(blob, `جدول_التقييمات_الأخرى_${suffix}_${today}.csv`, 'text/csv');
}

/**
 * Tailored Word (.doc) export for General (Non-Doctor) Topic evaluations
 */
export function exportGeneralTopicsWordDoc(
  evaluations: PerformanceEvaluation[],
  mode: 'detailed' | 'matrix',
  filterDescription = 'التقييمات الأخرى (غير الدكاترة)',
  scopeConfig?: TableScopeConfig
): void {
  const today = getTodayIsoDate();
  const avgPct =
    evaluations.length > 0
      ? Math.round(evaluations.reduce((s, e) => s + e.performanceScore, 0) / evaluations.length)
      : 0;
  const avgStars =
    evaluations.length > 0
      ? (
          evaluations.reduce(
            (s, e) => s + extractGeneralTopicRatingOutOfFive(e.notes, e.performanceScore),
            0
          ) / evaluations.length
        ).toFixed(1)
      : '0';

  let tableHtml = '';
  if (mode === 'matrix') {
    const { dates, rows } = buildPerformanceMatrix(evaluations);
    const headerCells = [
      '<th>م</th>',
      '<th>البند / المحور</th>',
      '<th>المجموعة</th>',
      ...dates.map((d) => `<th>${escapeWordHtml(d)}</th>`),
      '<th>عدد التقييمات</th>',
      '<th>متوسط من 5</th>',
      '<th>متوسط %</th>',
      '<th>التقدير</th>',
    ].join('');
    const bodyRows = rows
      .map((r, idx) => {
        const topicRecords = evaluations.filter(
          (e) => e.facultyName === r.facultyName && e.department === r.department
        );
        const rowStars =
          topicRecords.length > 0
            ? (
                topicRecords.reduce(
                  (s, e) => s + extractGeneralTopicRatingOutOfFive(e.notes, e.performanceScore),
                  0
                ) / topicRecords.length
              ).toFixed(1)
            : '0';
        const dateCells = dates
          .map((d) => {
            const cell = r.scoresByDate[d];
            if (!cell) return '<td>—</td>';
            const dayRec = topicRecords.find((e) => e.evaluationDate === d);
            const dayStars = dayRec
              ? extractGeneralTopicRatingOutOfFive(dayRec.notes, cell.performanceScore)
              : extractGeneralTopicRatingOutOfFive('', cell.performanceScore);
            return `<td>${dayStars}/5 (${cell.performanceScore}%)</td>`;
          })
          .join('');
        return `<tr><td>${idx + 1}</td><td><strong>${escapeWordHtml(r.facultyName)}</strong></td><td>${escapeWordHtml(r.department || 'تقييمات عامة')}</td>${dateCells}<td>${r.totalEvaluations}</td><td><strong>${rowStars}/5</strong></td><td><strong>${r.avgPerformance}%</strong></td><td>${escapeWordHtml(r.overallGrade)}</td></tr>`;
      })
      .join('');
    tableHtml = `<table><thead><tr>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table>`;
  } else if (scopeConfig) {
    const visibleCols = scopeConfig.columns.filter((c) => c.visible);
    const headerCells = [
      '<th>م</th>',
      ...visibleCols.map((c) => `<th>${escapeWordHtml(c.label)}</th>`),
    ].join('');
    const bodyRows = evaluations
      .map((ev, idx) => {
        const tds = visibleCols
          .map((col) => {
            const val = resolveCellDisplayValue(ev, col, 'general', []);
            return `<td>${val.isEmphasis ? `<strong>${escapeWordHtml(val.text)}</strong>` : escapeWordHtml(val.text)}</td>`;
          })
          .join('');
        return `<tr><td>${idx + 1}</td>${tds}</tr>`;
      })
      .join('');
    tableHtml = `<table><thead><tr>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table>`;
  } else {
    const bodyRows = evaluations
      .map((ev, idx) => {
        const stars = extractGeneralTopicRatingOutOfFive(ev.notes, ev.performanceScore);
        return `<tr>
          <td>${idx + 1}</td>
          <td><strong>${escapeWordHtml(ev.facultyName)}</strong></td>
          <td>${escapeWordHtml(ev.department || 'تقييمات عامة')}</td>
          <td>${escapeWordHtml(ev.evaluationDate)}</td>
          <td><strong>${stars} / 5</strong></td>
          <td><strong>${ev.performanceScore}%</strong></td>
          <td>${escapeWordHtml(ev.performanceGrade)}</td>
          <td>${escapeWordHtml(ev.notes || '—')}</td>
        </tr>`;
      })
      .join('');
    tableHtml = `<table>
      <thead>
        <tr>
          <th>م</th><th>البند / المحور</th><th>المجموعة</th><th>التاريخ</th><th>من 5</th><th>النسبة %</th><th>التقدير</th><th>الملاحظات</th>
        </tr>
      </thead>
      <tbody>${bodyRows}</tbody>
    </table>`;
  }

  const docHeading = scopeConfig?.reportTitle || 'تقرير التقييمات الأخرى (غير الدكاترة والمعيدين)';

  const wordHtml = `\uFEFF<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>${escapeWordHtml(docHeading)} — معهد الجيزة العالي للعلوم الإدارية</title>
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
  <h1>${escapeWordHtml(docHeading)}</h1>
  <div class="summary">
    <p><strong>نطاق التقرير:</strong> ${escapeWordHtml(filterDescription)} · <strong>تاريخ الإصدار:</strong> ${today}</p>
    <p><strong>عدد التقييمات:</strong> ${evaluations.length} · <strong>متوسط التقييم:</strong> ${avgStars} من 5 (${avgPct}%)</p>
  </div>
  ${tableHtml}
</body>
</html>`;

  const blob = new Blob([wordHtml], { type: 'application/msword;charset=utf-8' });
  const suffix = mode === 'matrix' ? 'ملخص' : 'تفصيلي';
  void triggerDownload(blob, `تقرير_التقييمات_الأخرى_${suffix}_${today}.doc`, 'application/msword');
}
