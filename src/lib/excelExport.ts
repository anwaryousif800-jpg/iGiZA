import * as XLSX from 'xlsx';
import {
  buildPerformanceMatrix,
  getCategoryLabel,
  getSourceLabel,
  getTodayIsoDate,
  type PerformanceEvaluation,
} from '../types/quality';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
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
 * Sheet 1: Detailed Evaluation Register
 * Sheet 2: Date × Faculty Performance Matrix
 */
export function exportExcelWorkbookXlsx(evaluations: PerformanceEvaluation[]): void {
  const workbook = XLSX.utils.book_new();
  const today = getTodayIsoDate();

  // Sheet 1: Detailed Register
  const detailedHeaders = [
    'م',
    'الاسم',
    'الفئة الأكاديمية',
    'الدرجة العلمية',
    'القسم العلمي',
    'المقرر الدراسي',
    'تاريخ التقييم',
    'مستوى الأداء (%)',
    'رضا الطلاب (%)',
    'الالتزام والانضباط (%)',
    'جودة المحتوى (%)',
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
    ev.performanceScore,
    ev.studentSatisfaction,
    ev.commitmentScore,
    ev.academicQuality,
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
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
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
    'متوسط رضا الطلاب (%)',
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
      return cell ? `أداء ${cell.performanceScore}% | رضا ${cell.studentSatisfaction}%` : '—';
    }),
    row.avgPerformance,
    row.avgSatisfaction,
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
    ...dates.map(() => ({ wch: 24 })),
    { wch: 16 },
    { wch: 18 },
    { wch: 14 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(workbook, matrixSheet, 'مصفوفة الأداء بالأيام');

  const wbout = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([wbout], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerDownload(blob, `تقرير_وحدة_الجودة_معهد_الجيزة_${today}.xlsx`);
}

/**
 * Version 2: Universal Excel-Compatible CSV (.csv with UTF-8 BOM for Arabic Excel support)
 */
export function exportExcelCsvUtf8(
  evaluations: PerformanceEvaluation[],
  mode: 'detailed' | 'matrix'
): void {
  const today = getTodayIsoDate();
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
      'متوسط رضا الطلاب (%)',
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
            return cell ? `${cell.performanceScore}% / رضا ${cell.studentSatisfaction}%` : '-';
          }),
          `${r.avgPerformance}%`,
          `${r.avgSatisfaction}%`,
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
      'مستوى الأداء (%)',
      'رضا الطلاب (%)',
      'الالتزام (%)',
      'جودة المحتوى (%)',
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
          `${ev.performanceScore}%`,
          `${ev.studentSatisfaction}%`,
          `${ev.commitmentScore}%`,
          `${ev.academicQuality}%`,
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
  triggerDownload(blob, `وحدة_الجودة_معهد_الجيزة_${suffix}_${today}.csv`);
}
