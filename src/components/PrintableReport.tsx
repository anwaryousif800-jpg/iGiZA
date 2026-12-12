import { useEffect, useMemo, useState } from 'react';
import {
  Printer,
  Download,
  FileText,
  X,
  TableProperties,
  Grid3X3,
  CheckCircle2,
  SlidersHorizontal,
  Users,
  ClipboardList,
} from 'lucide-react';
import {
  buildPerformanceMatrix,
  GENERAL_TOPIC_CATEGORY,
  getCategoryLabel,
  getQualitativePresetForScore,
  getTodayIsoDate,
  type EvaluationCategoryItem,
  type PerformanceEvaluation,
  type SurveyCriterionItem,
} from '../types/quality';
import {
  computeAverageForCriterion,
  extractGeneralTopicRatingOutOfFive,
  resolveTableCriteriaColumns,
  type EditableSurveyCriterionOption,
} from '../lib/surveyCallEngine';
import {
  filterAcademicCriteriaColumns,
  loadTableColumnsPreferences,
  resolveCellDisplayValue,
  TABLE_COLUMNS_CHANGED_EVENT,
  type ReportTableScope,
  type TableColumnSetting,
  type TableColumnsPreferences,
} from '../lib/tableColumnsConfig';
import { exportGeneralTopicsWordDoc, exportWordDocumentDoc } from '../lib/excelExport';
import { printHtmlDocument, saveExportFile } from '../lib/deviceActions';
import { InstituteCrest } from './GlassIcon';
import { TableColumnsCustomizerModal } from './TableColumnsCustomizerModal';

interface PrintableReportProps {
  open: boolean;
  evaluations: PerformanceEvaluation[];
  allEvaluations?: PerformanceEvaluation[];
  surveyCriteria?: SurveyCriterionItem[];
  evaluationCategories?: EvaluationCategoryItem[];
  evaluatorName: string;
  initialViewMode: 'detailed' | 'matrix';
  reportScope?: ReportTableScope;
  filterDescription: string;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

function escapeHtml(input: string): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function pickFeaturedAcademicCriterion(
  criteriaCols: EditableSurveyCriterionOption[]
): EditableSurveyCriterionOption | null {
  if (criteriaCols.length === 0) return null;
  const students = criteriaCols.find((c) => c.scoreBucket === 'students');
  if (students) return students;
  const custom = criteriaCols.find((c) => !c.isDefaultFallback);
  if (custom) return custom;
  return criteriaCols[1] ?? criteriaCols[0];
}

export function buildStandaloneReportHtml(params: {
  evaluations: PerformanceEvaluation[];
  surveyCriteria: SurveyCriterionItem[];
  evaluationCategories?: EvaluationCategoryItem[];
  evaluatorName: string;
  viewMode: 'detailed' | 'matrix';
  reportScope: ReportTableScope;
  filterDescription: string;
  logoSrc: string;
  columnsPrefs?: TableColumnsPreferences;
}): string {
  const {
    evaluations: rawEvaluations,
    surveyCriteria,
    evaluationCategories = [],
    evaluatorName,
    viewMode,
    reportScope,
    filterDescription,
    logoSrc,
    columnsPrefs,
  } = params;

  const isGeneral = reportScope === 'general';
  // Enforce strict separation so General/Other topics NEVER mix with Doctors & Assistants
  const evaluations = isGeneral
    ? rawEvaluations.filter((e) => e.academicCategory === GENERAL_TOPIC_CATEGORY)
    : rawEvaluations.filter((e) => e.academicCategory !== GENERAL_TOPIC_CATEGORY);

  const today = getTodayIsoDate();
  const { dates, rows: matrixRows } = buildPerformanceMatrix(evaluations);
  const criteriaCols = filterAcademicCriteriaColumns(resolveTableCriteriaColumns(surveyCriteria));
  const studentsCol = criteriaCols.find((c) => c.scoreBucket === 'students') ?? null;
  const featuredCol = pickFeaturedAcademicCriterion(criteriaCols);

  const activePrefs = columnsPrefs ?? loadTableColumnsPreferences(surveyCriteria);
  const scopeConfig = activePrefs[reportScope];
  const visibleColumns = scopeConfig.columns.filter((c) => c.visible);

  const avgPerf =
    evaluations.length > 0
      ? Math.round(
          evaluations.reduce((sum, e) => sum + e.performanceScore, 0) / evaluations.length
        )
      : 0;
  const avgStars =
    evaluations.length > 0
      ? Number(
          (
            evaluations.reduce(
              (sum, e) => sum + extractGeneralTopicRatingOutOfFive(e.notes, e.performanceScore),
              0
            ) / evaluations.length
          ).toFixed(1)
        )
      : 0;

  const featuredStats = featuredCol
    ? computeAverageForCriterion(evaluations, featuredCol)
    : { average: 0, count: 0 };

  const perfQual = evaluations.length > 0 ? getQualitativePresetForScore(avgPerf).label : '—';
  const featuredQual =
    featuredStats.count > 0 ? getQualitativePresetForScore(featuredStats.average).label : '—';

  const kpiCardsHtml = isGeneral
    ? `
      <div class="kpi">
        <div class="kpi-label">إجمالي التقييمات</div>
        <div class="kpi-value num">${evaluations.length}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">متوسط التقييم (من 5)</div>
        <div class="kpi-value gold-text num">${evaluations.length > 0 ? `${avgStars} / 5` : '—'}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">متوسط النسبة المئوية</div>
        <div class="kpi-value">${escapeHtml(perfQual)} <span class="num">(${avgPerf}%)</span></div>
      </div>
      <div class="kpi">
        <div class="kpi-label">البنود المقيّمة</div>
        <div class="kpi-value num">${matrixRows.length}</div>
      </div>`
    : `
      <div class="kpi">
        <div class="kpi-label">إجمالي التقييمات</div>
        <div class="kpi-value num">${evaluations.length}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">متوسط الأداء العام</div>
        <div class="kpi-value">${escapeHtml(perfQual)} <span class="num">(${avgPerf}%)</span></div>
      </div>
      <div class="kpi">
        <div class="kpi-label">متوسط ${escapeHtml(featuredCol?.label ?? 'الأداء الأكاديمي')}</div>
        <div class="kpi-value gold-text">${escapeHtml(featuredQual)}${
          featuredStats.count > 0 ? ` <span class="num">(${featuredStats.average}%)</span>` : ''
        }</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">أعضاء مقيّمون</div>
        <div class="kpi-value num">${matrixRows.length}</div>
      </div>`;

  let tableHtml = '';
  if (viewMode === 'matrix') {
    if (isGeneral) {
      tableHtml = `
        <h2 class="section-title">${escapeHtml(scopeConfig.tableTitle)} — مصفوفة بالأيام</h2>
        <table>
          <thead>
            <tr>
              <th style="width:36px;">م</th>
              <th class="text-right">البند / المحور المقيّم</th>
              <th class="text-right">التصنيف / المجموعة</th>
              ${dates.map((d) => `<th class="num">${escapeHtml(d)}</th>`).join('')}
              <th class="gold-head">متوسط من 5</th>
              <th>متوسط النسبة %</th>
              <th>التقدير العام</th>
            </tr>
          </thead>
          <tbody>
            ${matrixRows
              .map((row, idx) => {
                const topicRecs = evaluations.filter(
                  (e) => e.facultyName === row.facultyName && e.department === row.department
                );
                const rowAvgStars =
                  topicRecs.length > 0
                    ? (
                        topicRecs.reduce(
                          (s, e) =>
                            s + extractGeneralTopicRatingOutOfFive(e.notes, e.performanceScore),
                          0
                        ) / topicRecs.length
                      ).toFixed(1)
                    : '0';
                return `
              <tr>
                <td class="num">${idx + 1}</td>
                <td class="text-right strong">${escapeHtml(row.facultyName)}</td>
                <td class="text-right">${escapeHtml(row.department || 'تقييمات عامة')}</td>
                ${dates
                  .map((d) => {
                    const cell = row.scoresByDate[d];
                    if (!cell) return '<td class="num">—</td>';
                    const dayRec = topicRecs.find((e) => e.evaluationDate === d);
                    const dayStars = extractGeneralTopicRatingOutOfFive(
                      dayRec?.notes ?? '',
                      cell.performanceScore
                    );
                    return `<td class="num">${dayStars}/5 (${cell.performanceScore}%)</td>`;
                  })
                  .join('')}
                <td class="num gold-text">${rowAvgStars} / 5</td>
                <td class="num strong">${escapeHtml(getQualitativePresetForScore(row.avgPerformance).label)} (${row.avgPerformance}%)</td>
                <td class="strong">${escapeHtml(row.overallGrade)}</td>
              </tr>`;
              })
              .join('')}
          </tbody>
        </table>`;
    } else {
      tableHtml = `
        <h2 class="section-title">${escapeHtml(scopeConfig.tableTitle)} — مصفوفة بالأيام</h2>
        <table>
          <thead>
            <tr>
              <th style="width:36px;">م</th>
              <th class="text-right">الاسم</th>
              <th class="text-right">الفئة</th>
              <th class="text-right">القسم العلمي</th>
              ${dates.map((d) => `<th class="num">${escapeHtml(d)}</th>`).join('')}
              <th>متوسط الأداء</th>
              ${studentsCol ? `<th class="gold-head">${escapeHtml(studentsCol.label)}</th>` : ''}
              <th>التقدير العام</th>
            </tr>
          </thead>
          <tbody>
            ${matrixRows
              .map(
                (row, idx) => `
              <tr>
                <td class="num">${idx + 1}</td>
                <td class="text-right strong">${escapeHtml(row.facultyName)}</td>
                <td class="text-right">${escapeHtml(
                  getCategoryLabel(row.academicCategory, evaluationCategories)
                )}</td>
                <td class="text-right">${escapeHtml(row.department)}</td>
                ${dates
                  .map((d) => {
                    const cell = row.scoresByDate[d];
                    if (!cell) return '<td class="num">—</td>';
                    return `<td class="num">${
                      studentsCol
                        ? `${cell.performanceScore}% / ${cell.studentSatisfaction}%`
                        : `${cell.performanceScore}%`
                    }</td>`;
                  })
                  .join('')}
                <td class="num strong">${escapeHtml(getQualitativePresetForScore(row.avgPerformance).label)} (${row.avgPerformance}%)</td>
                ${
                  studentsCol
                    ? `<td class="num gold-text">${escapeHtml(getQualitativePresetForScore(row.avgSatisfaction).label)} (${row.avgSatisfaction}%)</td>`
                    : ''
                }
                <td class="strong">${escapeHtml(row.overallGrade)}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>`;
    }
  } else {
    // Detailed table strictly obeying user-customized visibleColumns (order, visibility, custom labels)
    tableHtml = `
      <h2 class="section-title">${escapeHtml(scopeConfig.tableTitle)}</h2>
      <table>
        <thead>
          <tr>
            <th style="width:36px;">م</th>
            ${visibleColumns
              .map((col, idx) => {
                const classes: string[] = [];
                if (col.align === 'right') classes.push('text-right');
                if (col.isCriterion && idx % 2 === 1) classes.push('gold-head');
                if (col.key === 'rating5') classes.push('gold-head');
                return `<th${classes.length ? ` class="${classes.join(' ')}"` : ''}>${escapeHtml(
                  col.label
                )}</th>`;
              })
              .join('')}
          </tr>
        </thead>
        <tbody>
          ${evaluations
            .map(
              (ev, idx) => `
            <tr>
              <td class="num">${idx + 1}</td>
              ${visibleColumns
                .map((col) => {
                  const cell = resolveCellDisplayValue(
                    ev,
                    col,
                    reportScope,
                    criteriaCols,
                    evaluationCategories
                  );
                  const classes: string[] = [];
                  if (col.align === 'right') classes.push('text-right');
                  if (cell.isTabular) classes.push('num');
                  if (cell.isGold) classes.push('gold-text');
                  else if (cell.isEmphasis) classes.push('strong');
                  return `<td${classes.length ? ` class="${classes.join(' ')}"` : ''}>${escapeHtml(
                    cell.text
                  )}</td>`;
                })
                .join('')}
            </tr>`
            )
            .join('')}
        </tbody>
      </table>`;
  }

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(scopeConfig.reportTitle)} (${escapeHtml(today)})</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@600;700;800&family=Tajawal:wght@400;500;700&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 20px;
      font-family: 'Tajawal', 'Cairo', system-ui, sans-serif;
      background: #ffffff;
      color: #06281F;
      direction: rtl;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .toolbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      padding: 12px 16px;
      margin-bottom: 18px;
      background: #F4F9F6;
      border: 1px solid #C8DDD3;
      border-radius: 12px;
    }
    .toolbar button {
      background: #064E3B;
      color: #ffffff;
      border: none;
      padding: 9px 18px;
      border-radius: 10px;
      font-family: 'Cairo', sans-serif;
      font-weight: 700;
      font-size: 13px;
      cursor: pointer;
    }
    .toolbar span {
      font-size: 13px;
      color: #365248;
      font-weight: 600;
    }
    header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      padding-bottom: 14px;
      margin-bottom: 18px;
      border-bottom: 2.5px solid #064E3B;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .brand img {
      width: 60px;
      height: 60px;
      border-radius: 50%;
      border: 2px solid #D4AF4A;
      background: #fff;
      object-fit: contain;
    }
    .ministry {
      font-size: 12px;
      font-weight: 700;
      color: #9A7520;
      margin: 0 0 2px;
    }
    h1 {
      font-family: 'Cairo', sans-serif;
      font-size: 20px;
      font-weight: 800;
      color: #064E3B;
      margin: 0;
    }
    .scope {
      font-size: 12px;
      color: #446156;
      margin: 3px 0 0;
    }
    .meta {
      text-align: left;
      font-size: 12px;
      color: #3F5950;
      line-height: 1.7;
    }
    .meta strong { color: #064E3B; }
    .kpis {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 18px;
    }
    .kpi {
      border: 1px solid #C8DDD3;
      background: #F8FAF9;
      border-radius: 10px;
      padding: 10px 12px;
    }
    .kpi-label { font-size: 11px; color: #446156; margin-bottom: 4px; }
    .kpi-value { font-family: 'Cairo', sans-serif; font-size: 17px; font-weight: 800; color: #064E3B; }
    .section-title {
      font-family: 'Cairo', sans-serif;
      font-size: 14px;
      font-weight: 800;
      color: #064E3B;
      margin: 0 0 8px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11.5px;
    }
    th {
      background: #064E3B;
      color: #ffffff;
      border: 1px solid #064E3B;
      padding: 7px 6px;
      font-family: 'Cairo', sans-serif;
      font-weight: 700;
      text-align: center;
    }
    th.gold-head { color: #F3DC9B; }
    td {
      border: 1px solid #C8DDD3;
      padding: 6px 7px;
      text-align: center;
      vertical-align: middle;
    }
    tbody tr:nth-child(even) { background: #F8FAF9; }
    .text-right { text-align: right; }
    .num { font-variant-numeric: tabular-nums; }
    .strong { font-weight: 700; color: #064E3B; }
    .gold-text { font-weight: 700; color: #9A7520; }
    footer {
      margin-top: 30px;
      padding-top: 16px;
      border-top: 1px solid #C8DDD3;
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 20px;
      text-align: center;
      font-size: 12px;
    }
    .sig-title { font-weight: 700; color: #064E3B; margin-bottom: 34px; }
    .sig-line { border-top: 1px dashed #6B8B7E; padding-top: 6px; color: #446156; margin: 0 14px; }
    @media print {
      body { padding: 0; }
      .toolbar { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span>نسخة الطباعة الرسمية المعتمدة — معهد الجيزة العالي للعلوم الإدارية</span>
    <button type="button" onclick="window.print()">طباعة / حفظ كملف PDF</button>
  </div>

  <header>
    <div class="brand">
      <img src="${escapeHtml(logoSrc)}" alt="شعار معهد الجيزة العالي للعلوم الإدارية" />
      <div>
        <p class="ministry">وزارة التعليم العالي · معهد الجيزة العالي للعلوم الإدارية</p>
        <h1>${escapeHtml(scopeConfig.reportTitle)}</h1>
        <p class="scope">نطاق التقرير: ${escapeHtml(filterDescription)}</p>
      </div>
    </div>
    <div class="meta">
      <div>تاريخ الإصدار: <strong class="num">${escapeHtml(today)}</strong></div>
      <div>مسؤول الإعداد: <strong>${escapeHtml(evaluatorName)}</strong></div>
      <div>عدد السجلات: <strong class="num">${evaluations.length}</strong></div>
    </div>
  </header>

  <div class="kpis">
    ${kpiCardsHtml}
  </div>

  ${tableHtml}

  <footer>
    <div>
      <div class="sig-title">مسؤول التقييم والمتابعة</div>
      <div class="sig-line">${escapeHtml(evaluatorName)}</div>
    </div>
    <div>
      <div class="sig-title">مدير وحدة ضمان الجودة</div>
      <div class="sig-line">التوقيع والختم</div>
    </div>
    <div>
      <div class="sig-title">عميد المعهد</div>
      <div class="sig-line">يُعتمد / أ.د. عميد المعهد</div>
    </div>
  </footer>
</body>
</html>`;
}

export function PrintableReport({
  open,
  evaluations,
  allEvaluations,
  surveyCriteria = [],
  evaluationCategories = [],
  evaluatorName,
  initialViewMode,
  reportScope: propReportScope,
  filterDescription,
  onClose,
  onNotify,
}: PrintableReportProps) {
  const inferredScope: ReportTableScope = useMemo(() => {
    if (propReportScope) return propReportScope;
    if (
      evaluations.length > 0 &&
      evaluations.every((e) => e.academicCategory === GENERAL_TOPIC_CATEGORY)
    ) {
      return 'general';
    }
    return 'academic';
  }, [propReportScope, evaluations]);

  const [activeScope, setActiveScope] = useState<ReportTableScope>(inferredScope);
  const [reportMode, setReportMode] = useState<'detailed' | 'matrix'>(initialViewMode);
  const [printHintVisible, setPrintHintVisible] = useState(false);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [columnsPrefs, setColumnsPrefs] = useState<TableColumnsPreferences>(() =>
    loadTableColumnsPreferences(surveyCriteria)
  );

  useEffect(() => {
    setReportMode(initialViewMode);
  }, [initialViewMode]);

  useEffect(() => {
    if (open) {
      setActiveScope(inferredScope);
      setPrintHintVisible(false);
      setColumnsPrefs(loadTableColumnsPreferences(surveyCriteria));
    }
  }, [open, inferredScope, surveyCriteria]);

  useEffect(() => {
    const syncPrefs = () => setColumnsPrefs(loadTableColumnsPreferences(surveyCriteria));
    window.addEventListener(TABLE_COLUMNS_CHANGED_EVENT, syncPrefs);
    return () => window.removeEventListener(TABLE_COLUMNS_CHANGED_EVENT, syncPrefs);
  }, [surveyCriteria]);

  const today = getTodayIsoDate();

  // Separate academic and general pools so each table ALWAYS prints independently
  const sourcePool = allEvaluations && allEvaluations.length > 0 ? allEvaluations : evaluations;
  const academicPool = useMemo(() => {
    const fromPassed = evaluations.filter((e) => e.academicCategory !== GENERAL_TOPIC_CATEGORY);
    if (fromPassed.length > 0) return fromPassed;
    return sourcePool.filter((e) => e.academicCategory !== GENERAL_TOPIC_CATEGORY);
  }, [evaluations, sourcePool]);

  const generalPool = useMemo(() => {
    const fromPassed = evaluations.filter((e) => e.academicCategory === GENERAL_TOPIC_CATEGORY);
    if (fromPassed.length > 0) return fromPassed;
    return sourcePool.filter((e) => e.academicCategory === GENERAL_TOPIC_CATEGORY);
  }, [evaluations, sourcePool]);

  const scopedEvaluations = activeScope === 'general' ? generalPool : academicPool;
  const effectiveFilterDesc =
    activeScope === inferredScope
      ? filterDescription
      : activeScope === 'general'
        ? 'التقييمات الأخرى (غير الدكاترة والمعيدين)'
        : 'أعضاء هيئة التدريس والهيئة المعاونة';

  const { dates, rows: matrixRows } = useMemo(
    () => buildPerformanceMatrix(scopedEvaluations),
    [scopedEvaluations]
  );

  const criteriaCols = useMemo(
    () => filterAcademicCriteriaColumns(resolveTableCriteriaColumns(surveyCriteria)),
    [surveyCriteria]
  );
  const studentsCol = useMemo(
    () => criteriaCols.find((c) => c.scoreBucket === 'students') ?? null,
    [criteriaCols]
  );
  const featuredCol = useMemo(() => pickFeaturedAcademicCriterion(criteriaCols), [criteriaCols]);

  const avgPerf = useMemo(
    () =>
      scopedEvaluations.length > 0
        ? Math.round(
            scopedEvaluations.reduce((sum, e) => sum + e.performanceScore, 0) /
              scopedEvaluations.length
          )
        : 0,
    [scopedEvaluations]
  );

  const avgStars = useMemo(
    () =>
      scopedEvaluations.length > 0
        ? Number(
            (
              scopedEvaluations.reduce(
                (sum, e) => sum + extractGeneralTopicRatingOutOfFive(e.notes, e.performanceScore),
                0
              ) / scopedEvaluations.length
            ).toFixed(1)
          )
        : 0,
    [scopedEvaluations]
  );

  const featuredStats = useMemo(
    () =>
      featuredCol
        ? computeAverageForCriterion(scopedEvaluations, featuredCol)
        : { average: 0, count: 0 },
    [scopedEvaluations, featuredCol]
  );

  const scopeConfig = columnsPrefs[activeScope];
  const visibleColumns = useMemo(
    () => scopeConfig.columns.filter((c) => c.visible),
    [scopeConfig.columns]
  );

  const getAbsoluteLogoUrl = () => {
    try {
      return new URL('giza-logo.png', window.location.href).href;
    } catch {
      return '/giza-logo.png';
    }
  };

  const triggerDirectPrint = async () => {
    const html = buildStandaloneReportHtml({
      evaluations: scopedEvaluations,
      surveyCriteria,
      evaluationCategories,
      evaluatorName,
      viewMode: reportMode,
      reportScope: activeScope,
      filterDescription: effectiveFilterDesc,
      logoSrc: getAbsoluteLogoUrl(),
      columnsPrefs,
    });

    const jobPrefix =
      activeScope === 'general' ? 'تقرير التقييمات الأخرى' : 'تقرير أعضاء هيئة التدريس والمعيدين';
    const printedDirectly = await printHtmlDocument(html, `${jobPrefix} - معهد الجيزة (${today})`);
    if (printedDirectly) {
      onNotify?.('تم فتح نافذة الطباعة وحفظ PDF الرسمية على جهازك بنجاح.');
      return;
    }

    setPrintHintVisible(true);
    try {
      window.print();
    } catch {
      onNotify?.('تعذر فتح نافذة الطابعة مباشرة — اضغط «تنزيل نسخة للطباعة» بالأسفل.');
    }
  };

  const handleDownloadWordFile = () => {
    if (activeScope === 'general') {
      exportGeneralTopicsWordDoc(
        scopedEvaluations,
        reportMode,
        effectiveFilterDesc,
        scopeConfig
      );
      onNotify?.('تم تنزيل تقرير التقييمات الأخرى بصيغة وورد (.doc) بنجاح.');
    } else {
      exportWordDocumentDoc(
        scopedEvaluations,
        reportMode,
        effectiveFilterDesc,
        surveyCriteria,
        scopeConfig,
        evaluationCategories
      );
      onNotify?.('تم تنزيل تقرير الدكاترة والمعيدين بصيغة وورد (.doc) بنجاح.');
    }
  };

  const handleDownloadPrintableFile = async () => {
    let logoSrc = getAbsoluteLogoUrl();
    try {
      const resp = await fetch('giza-logo.png');
      if (resp.ok) {
        const blob = await resp.blob();
        logoSrc = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : logoSrc);
          reader.onerror = () => resolve(logoSrc);
          reader.readAsDataURL(blob);
        });
      }
    } catch {
      // Keep relative logo URL fallback
    }

    const html = buildStandaloneReportHtml({
      evaluations: scopedEvaluations,
      surveyCriteria,
      evaluationCategories,
      evaluatorName,
      viewMode: reportMode,
      reportScope: activeScope,
      filterDescription: effectiveFilterDesc,
      logoSrc,
      columnsPrefs,
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const filePrefix =
      activeScope === 'general'
        ? 'تقرير_التقييمات_الأخرى_معهد_الجيزة'
        : 'تقرير_أعضاء_هيئة_التدريس_معهد_الجيزة';
    const saved = await saveExportFile(blob, `${filePrefix}_${today}.html`, 'text/html');
    if (saved.ok) {
      onNotify?.(
        saved.savedNative
          ? 'تم تجهيز التقرير للطباعة أو المشاركة أو الحفظ كـ PDF على جهازك.'
          : 'تم تنزيل التقرير الرسمي الجاهز للطباعة — افتحه في المتصفح ثم اضغط طباعة أو حفظ كـ PDF.'
      );
    }
  };

  const hasBothScopes = academicPool.length > 0 && generalPool.length > 0;

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#042F24]/48 backdrop-blur-md p-3 sm:p-6 no-print"
          role="dialog"
          aria-modal="true"
          aria-label="معاينة وطباعة التقرير الرسمي"
        >
          <div className="glass-panel bg-white/95 rounded-[26px] w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden shadow-[0_30px_80px_-20px_rgba(4,47,36,0.45)]">
            {/* Modal Action Bar */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-[#065F46]/12 bg-white/90 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-sm sm:text-base font-extrabold text-[#064E3B]">
                  {activeScope === 'general'
                    ? 'طباعة جدول التقييمات الأخرى (مستقل)'
                    : 'طباعة جدول الدكاترة والمعيدين (مستقل)'}
                </h2>

                {/* Independent Table Switcher — NEVER mixes the two tables */}
                {hasBothScopes && (
                  <div className="inline-flex items-center p-1 bg-[#ECFDF5] rounded-xl border border-[#065F46]/15">
                    <button
                      type="button"
                      onClick={() => setActiveScope('academic')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-colors cursor-pointer ${
                        activeScope === 'academic'
                          ? 'bg-[#064E3B] text-white'
                          : 'text-[#065F46] hover:bg-white/70'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>الدكاترة والمعيدين ({academicPool.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveScope('general')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-colors cursor-pointer ${
                        activeScope === 'general'
                          ? 'bg-[#064E3B] text-white'
                          : 'text-[#065F46] hover:bg-white/70'
                      }`}
                    >
                      <ClipboardList className="w-3.5 h-3.5" />
                      <span>التقييمات الأخرى ({generalPool.length})</span>
                    </button>
                  </div>
                )}

                <div className="inline-flex items-center p-1 bg-[#065F46]/6 rounded-xl border border-[#065F46]/10">
                  <button
                    type="button"
                    onClick={() => setReportMode('detailed')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      reportMode === 'detailed'
                        ? 'bg-white text-[#064E3B] shadow-xs'
                        : 'text-[#4C6A5F]'
                    }`}
                  >
                    <TableProperties className="w-3.5 h-3.5" />
                    <span>تفصيلي</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportMode('matrix')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      reportMode === 'matrix'
                        ? 'bg-white text-[#064E3B] shadow-xs'
                        : 'text-[#4C6A5F]'
                    }`}
                  >
                    <Grid3X3 className="w-3.5 h-3.5" />
                    <span>مصفوفة أيام</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCustomizerOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold bg-[#FCF8EC] border border-[#D4AF4A]/45 text-[#78530E] hover:bg-[#FEF3C7] whitespace-nowrap cursor-pointer transition-colors"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>تخصيص خانات الجدول</span>
                </button>
                <button
                  type="button"
                  onClick={() => void triggerDirectPrint()}
                  disabled={scopedEvaluations.length === 0}
                  className="btn-gold-glass inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap cursor-pointer disabled:opacity-45"
                >
                  <Printer className="w-4 h-4 text-[#042F24]" />
                  <span>طباعة مباشرة / PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadWordFile}
                  disabled={scopedEvaluations.length === 0}
                  className="btn-frost-glass inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-[#064E3B] whitespace-nowrap cursor-pointer disabled:opacity-45"
                >
                  <FileText className="w-4 h-4 text-[#047857]" />
                  <span>وورد (.doc)</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadPrintableFile()}
                  disabled={scopedEvaluations.length === 0}
                  className="btn-emerald-glass inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-45"
                >
                  <Download className="w-4 h-4 text-[#F3DC9B]" />
                  <span>تنزيل نسخة للطباعة</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="إغلاق المعاينة"
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-[#4C6A5F] hover:bg-[#ECFDF5] hover:text-[#064E3B] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {printHintVisible && (
              <div className="px-5 py-2.5 bg-[#FCF8EC] border-b border-[#D4AF4A]/35 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E4F0E]">
                <span className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-[#9A7520] shrink-0" />
                  <span>
                    إذا لم تظهر نافذة الطابعة بسبب قيود متصفح الهاتف، اضغط «تنزيل نسخة للطباعة» ثم
                    افتح الملف المحمّل للطباعة أو الحفظ كـ PDF بوضوح تام.
                  </span>
                </span>
              </div>
            )}

            {/* Official A4 Sheet Live Preview */}
            <div className="flex-1 overflow-auto p-4 sm:p-8 bg-[#F2F6F4]">
              <div
                className="bg-white text-[#06281F] rounded-2xl border border-[#065F46]/15 shadow-lg p-5 sm:p-8 max-w-[1060px] mx-auto"
                dir="rtl"
              >
                {scopedEvaluations.length === 0 ? (
                  <div className="py-12 text-center space-y-2">
                    <p className="text-base font-extrabold text-[#064E3B]">
                      لا توجد سجلات حالياً في{' '}
                      {activeScope === 'general'
                        ? 'جدول التقييمات الأخرى'
                        : 'جدول الدكاترة والمعيدين'}
                    </p>
                    <p className="text-xs text-[#4C6A5F]">
                      سجّل تقييماً أولاً أو بدّل إلى الجدول الآخر من الشريط العلوي.
                    </p>
                  </div>
                ) : (
                  <ReportDocumentBody
                    evaluations={scopedEvaluations}
                    reportScope={activeScope}
                    reportTitle={scopeConfig.reportTitle}
                    tableTitle={scopeConfig.tableTitle}
                    visibleColumns={visibleColumns}
                    criteriaCols={criteriaCols}
                    evaluationCategories={evaluationCategories}
                    studentsCol={studentsCol}
                    featuredCol={featuredCol}
                    featuredStats={featuredStats}
                    evaluatorName={evaluatorName}
                    viewMode={reportMode}
                    filterDescription={effectiveFilterDesc}
                    today={today}
                    dates={dates}
                    matrixRows={matrixRows}
                    avgPerf={avgPerf}
                    avgStars={avgStars}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Columns Customizer Modal */}
      <TableColumnsCustomizerModal
        open={customizerOpen}
        initialScope={activeScope}
        surveyCriteria={surveyCriteria}
        onClose={() => setCustomizerOpen(false)}
        onSaved={(next) => {
          setColumnsPrefs(next);
          onNotify?.('تم تحديث خانات الجدول والورقة المطبوعة فوراً.');
        }}
      />

      {/* Native @media print Sheet */}
      <section className="hidden print:block bg-white text-[#06281F]" dir="rtl">
        <ReportDocumentBody
          evaluations={scopedEvaluations}
          reportScope={activeScope}
          reportTitle={scopeConfig.reportTitle}
          tableTitle={scopeConfig.tableTitle}
          visibleColumns={visibleColumns}
          criteriaCols={criteriaCols}
          evaluationCategories={evaluationCategories}
          studentsCol={studentsCol}
          featuredCol={featuredCol}
          featuredStats={featuredStats}
          evaluatorName={evaluatorName}
          viewMode={reportMode}
          filterDescription={effectiveFilterDesc}
          today={today}
          dates={dates}
          matrixRows={matrixRows}
          avgPerf={avgPerf}
          avgStars={avgStars}
        />
      </section>
    </>
  );
}

function ReportDocumentBody({
  evaluations,
  reportScope,
  reportTitle,
  tableTitle,
  visibleColumns,
  criteriaCols,
  evaluationCategories,
  studentsCol,
  featuredCol,
  featuredStats,
  evaluatorName,
  viewMode,
  filterDescription,
  today,
  dates,
  matrixRows,
  avgPerf,
  avgStars,
}: {
  evaluations: PerformanceEvaluation[];
  reportScope: ReportTableScope;
  reportTitle: string;
  tableTitle: string;
  visibleColumns: TableColumnSetting[];
  criteriaCols: EditableSurveyCriterionOption[];
  evaluationCategories: EvaluationCategoryItem[];
  studentsCol: EditableSurveyCriterionOption | null;
  featuredCol: EditableSurveyCriterionOption | null;
  featuredStats: { average: number; count: number };
  evaluatorName: string;
  viewMode: 'detailed' | 'matrix';
  filterDescription: string;
  today: string;
  dates: string[];
  matrixRows: ReturnType<typeof buildPerformanceMatrix>['rows'];
  avgPerf: number;
  avgStars: number;
}) {
  const isGeneral = reportScope === 'general';

  return (
    <>
      {/* Official Institutional Letterhead */}
      <header className="flex flex-wrap items-center justify-between gap-4 pb-4 mb-5 border-b-2 border-[#064E3B]">
        <div className="flex items-center gap-3">
          <InstituteCrest size={54} />
          <div>
            <p className="text-xs font-bold text-[#9A7520]">
              وزارة التعليم العالي · معهد الجيزة العالي للعلوم الإدارية
            </p>
            <h1 className="text-xl font-extrabold text-[#064E3B]">{reportTitle}</h1>
            <p className="text-xs text-[#446156] mt-0.5">نطاق التقرير: {filterDescription}</p>
          </div>
        </div>
        <div className="text-left text-xs text-[#3F5950] space-y-1">
          <p>
            تاريخ الإصدار: <strong className="font-tabular text-[#064E3B]">{today}</strong>
          </p>
          <p>
            مسؤول الإعداد: <strong className="text-[#064E3B]">{evaluatorName}</strong>
          </p>
          <p>
            عدد السجلات:{' '}
            <strong className="font-tabular text-[#064E3B]">{evaluations.length}</strong>
          </p>
        </div>
      </header>

      {/* Executive KPI Summary Bar */}
      {isGeneral ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          <div className="border border-[#064E3B]/20 rounded-xl p-3 bg-[#F8FAF9]">
            <p className="text-[11px] text-[#446156]">إجمالي التقييمات</p>
            <p className="text-lg font-extrabold font-tabular text-[#064E3B]">
              {evaluations.length}
            </p>
          </div>
          <div className="border border-[#064E3B]/20 rounded-xl p-3 bg-[#F8FAF9]">
            <p className="text-[11px] text-[#446156]">متوسط التقييم (من 5)</p>
            <p className="text-lg font-extrabold font-tabular text-[#9A7520]">
              {evaluations.length > 0 ? `${avgStars} / 5` : '—'}
            </p>
          </div>
          <div className="border border-[#064E3B]/20 rounded-xl p-3 bg-[#F8FAF9]">
            <p className="text-[11px] text-[#446156]">متوسط النسبة المئوية</p>
            <p className="text-base font-extrabold text-[#064E3B]">
              {evaluations.length > 0 ? getQualitativePresetForScore(avgPerf).label : '—'}{' '}
              <span className="font-tabular text-xs">({avgPerf}%)</span>
            </p>
          </div>
          <div className="border border-[#064E3B]/20 rounded-xl p-3 bg-[#F8FAF9]">
            <p className="text-[11px] text-[#446156]">البنود المقيّمة</p>
            <p className="text-lg font-extrabold font-tabular text-[#064E3B]">
              {matrixRows.length}
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          <div className="border border-[#064E3B]/20 rounded-xl p-3 bg-[#F8FAF9]">
            <p className="text-[11px] text-[#446156]">إجمالي التقييمات</p>
            <p className="text-lg font-extrabold font-tabular text-[#064E3B]">
              {evaluations.length}
            </p>
          </div>
          <div className="border border-[#064E3B]/20 rounded-xl p-3 bg-[#F8FAF9]">
            <p className="text-[11px] text-[#446156]">متوسط الأداء العام</p>
            <p className="text-base font-extrabold text-[#064E3B]">
              {evaluations.length > 0 ? getQualitativePresetForScore(avgPerf).label : '—'}{' '}
              <span className="font-tabular text-xs">({avgPerf}%)</span>
            </p>
          </div>
          <div className="border border-[#064E3B]/20 rounded-xl p-3 bg-[#F8FAF9]">
            <p className="text-[11px] text-[#446156]">
              متوسط {featuredCol?.label ?? 'الأداء الأكاديمي'}
            </p>
            <p className="text-base font-extrabold text-[#9A7520]">
              {featuredStats.count > 0
                ? getQualitativePresetForScore(featuredStats.average).label
                : '—'}{' '}
              {featuredStats.count > 0 && (
                <span className="font-tabular text-xs">({featuredStats.average}%)</span>
              )}
            </p>
          </div>
          <div className="border border-[#064E3B]/20 rounded-xl p-3 bg-[#F8FAF9]">
            <p className="text-[11px] text-[#446156]">أعضاء مقيّمون</p>
            <p className="text-lg font-extrabold font-tabular text-[#064E3B]">
              {matrixRows.length}
            </p>
          </div>
        </div>
      )}

      {/* Excel-Style Bordered Print Table */}
      <div className="overflow-x-auto">
        {viewMode === 'matrix' ? (
          <div>
            <h2 className="text-sm font-bold text-[#064E3B] mb-2">
              {tableTitle} — مصفوفة بالأيام
            </h2>
            {isGeneral ? (
              <table className="w-full text-xs border border-[#064E3B]/35 border-collapse">
                <thead>
                  <tr className="bg-[#064E3B] text-white">
                    <th className="border border-[#064E3B]/35 px-2 py-2 text-center w-8">م</th>
                    <th className="border border-[#064E3B]/35 px-2 py-2 text-right">
                      البند / المحور المقيّم
                    </th>
                    <th className="border border-[#064E3B]/35 px-2 py-2 text-right">
                      التصنيف / المجموعة
                    </th>
                    {dates.map((d) => (
                      <th
                        key={d}
                        className="border border-[#064E3B]/35 px-2 py-2 text-center font-tabular"
                      >
                        {d}
                      </th>
                    ))}
                    <th className="border border-[#064E3B]/35 px-2 py-2 text-center text-[#F3DC9B]">
                      متوسط من 5
                    </th>
                    <th className="border border-[#064E3B]/35 px-2 py-2 text-center">
                      متوسط النسبة %
                    </th>
                    <th className="border border-[#064E3B]/35 px-2 py-2 text-center">التقدير</th>
                  </tr>
                </thead>
                <tbody>
                  {matrixRows.map((row, idx) => {
                    const topicRecs = evaluations.filter(
                      (e) => e.facultyName === row.facultyName && e.department === row.department
                    );
                    const rowAvgStars =
                      topicRecs.length > 0
                        ? (
                            topicRecs.reduce(
                              (s, e) =>
                                s + extractGeneralTopicRatingOutOfFive(e.notes, e.performanceScore),
                              0
                            ) / topicRecs.length
                          ).toFixed(1)
                        : '0';
                    return (
                      <tr key={row.facultyKey} className={idx % 2 === 0 ? 'bg-white' : 'bg-[#F8FAF9]'}>
                        <td className="border border-[#064E3B]/25 px-2 py-1.5 text-center font-tabular">
                          {idx + 1}
                        </td>
                        <td className="border border-[#064E3B]/25 px-2 py-1.5 font-bold text-[#064E3B]">
                          {row.facultyName}
                        </td>
                        <td className="border border-[#064E3B]/25 px-2 py-1.5">
                          {row.department || 'تقييمات عامة'}
                        </td>
                        {dates.map((d) => {
                          const cell = row.scoresByDate[d];
                          if (!cell) {
                            return (
                              <td
                                key={d}
                                className="border border-[#064E3B]/25 px-2 py-1.5 text-center font-tabular"
                              >
                                —
                              </td>
                            );
                          }
                          const dayRec = topicRecs.find((e) => e.evaluationDate === d);
                          const dayStars = extractGeneralTopicRatingOutOfFive(
                            dayRec?.notes ?? '',
                            cell.performanceScore
                          );
                          return (
                            <td
                              key={d}
                              className="border border-[#064E3B]/25 px-2 py-1.5 text-center font-tabular"
                            >
                              {dayStars}/5 ({cell.performanceScore}%)
                            </td>
                          );
                        })}
                        <td className="border border-[#064E3B]/25 px-2 py-1.5 text-center font-bold font-tabular text-[#9A7520]">
                          {rowAvgStars} / 5
                        </td>
                        <td className="border border-[#064E3B]/25 px-2 py-1.5 text-center font-bold font-tabular text-[#064E3B]">
                          {getQualitativePresetForScore(row.avgPerformance).label} ({row.avgPerformance}
                          %)
                        </td>
                        <td className="border border-[#064E3B]/25 px-2 py-1.5 text-center font-bold">
                          {row.overallGrade}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-xs border border-[#064E3B]/35 border-collapse">
                <thead>
                  <tr className="bg-[#064E3B] text-white">
                    <th className="border border-[#064E3B]/35 px-2 py-2 text-center w-8">م</th>
                    <th className="border border-[#064E3B]/35 px-2 py-2 text-right">الاسم</th>
                    <th className="border border-[#064E3B]/35 px-2 py-2 text-right">الفئة</th>
                    <th className="border border-[#064E3B]/35 px-2 py-2 text-right">القسم</th>
                    {dates.map((d) => (
                      <th
                        key={d}
                        className="border border-[#064E3B]/35 px-2 py-2 text-center font-tabular"
                      >
                        {d}
                      </th>
                    ))}
                    <th className="border border-[#064E3B]/35 px-2 py-2 text-center">متوسط الأداء</th>
                    {studentsCol && (
                      <th className="border border-[#064E3B]/35 px-2 py-2 text-center text-[#F3DC9B]">
                        {studentsCol.label}
                      </th>
                    )}
                    <th className="border border-[#064E3B]/35 px-2 py-2 text-center">التقدير</th>
                  </tr>
                </thead>
                <tbody>
                  {matrixRows.map((row, idx) => (
                    <tr key={row.facultyKey} className={idx % 2 === 0 ? 'bg-white' : 'bg-[#F8FAF9]'}>
                      <td className="border border-[#064E3B]/25 px-2 py-1.5 text-center font-tabular">
                        {idx + 1}
                      </td>
                      <td className="border border-[#064E3B]/25 px-2 py-1.5 font-bold text-[#064E3B]">
                        {row.facultyName}
                      </td>
                      <td className="border border-[#064E3B]/25 px-2 py-1.5">
                        {getCategoryLabel(row.academicCategory, evaluationCategories)}
                      </td>
                      <td className="border border-[#064E3B]/25 px-2 py-1.5">{row.department}</td>
                      {dates.map((d) => {
                        const cell = row.scoresByDate[d];
                        return (
                          <td
                            key={d}
                            className="border border-[#064E3B]/25 px-2 py-1.5 text-center font-tabular"
                          >
                            {cell
                              ? studentsCol
                                ? `${cell.performanceScore}% / ${cell.studentSatisfaction}%`
                                : `${cell.performanceScore}%`
                              : '—'}
                          </td>
                        );
                      })}
                      <td className="border border-[#064E3B]/25 px-2 py-1.5 text-center font-bold font-tabular text-[#064E3B]">
                        {getQualitativePresetForScore(row.avgPerformance).label} ({row.avgPerformance}
                        %)
                      </td>
                      {studentsCol && (
                        <td className="border border-[#064E3B]/25 px-2 py-1.5 text-center font-bold font-tabular text-[#9A7520]">
                          {getQualitativePresetForScore(row.avgSatisfaction).label} (
                          {row.avgSatisfaction}%)
                        </td>
                      )}
                      <td className="border border-[#064E3B]/25 px-2 py-1.5 text-center font-bold">
                        {row.overallGrade}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        ) : (
          <div>
            <h2 className="text-sm font-bold text-[#064E3B] mb-2">{tableTitle}</h2>
            <table className="w-full text-xs border border-[#064E3B]/35 border-collapse">
              <thead>
                <tr className="bg-[#064E3B] text-white">
                  <th className="border border-[#064E3B]/35 px-2 py-2 text-center w-8">م</th>
                  {visibleColumns.map((col, idx) => (
                    <th
                      key={col.key}
                      className={`border border-[#064E3B]/35 px-2 py-2 ${
                        col.align === 'right' ? 'text-right' : 'text-center'
                      } ${
                        col.key === 'rating5' || (col.isCriterion && idx % 2 === 1)
                          ? 'text-[#F3DC9B]'
                          : ''
                      }`}
                    >
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {evaluations.map((ev, idx) => (
                  <tr key={ev.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-[#F8FAF9]'}>
                    <td className="border border-[#064E3B]/25 px-2 py-1.5 text-center font-tabular">
                      {idx + 1}
                    </td>
                    {visibleColumns.map((col) => {
                      const cell = resolveCellDisplayValue(
                        ev,
                        col,
                        reportScope,
                        criteriaCols,
                        evaluationCategories
                      );
                      return (
                        <td
                          key={col.key}
                          className={`border border-[#064E3B]/25 px-2 py-1.5 ${
                            col.align === 'right' ? 'text-right' : 'text-center'
                          } ${cell.isTabular ? 'font-tabular' : ''} ${
                            cell.isGold
                              ? 'font-bold text-[#9A7520]'
                              : cell.isEmphasis
                                ? 'font-bold text-[#064E3B]'
                                : cell.isMuted
                                  ? 'text-[#94A3B8]'
                                  : ''
                          }`}
                        >
                          {cell.text}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Official Institutional Signature Block */}
      <footer className="mt-10 pt-6 border-t border-[#064E3B]/25 grid grid-cols-3 gap-6 text-center text-xs">
        <div>
          <p className="font-bold text-[#064E3B] mb-8">مسؤول التقييم والمتابعة</p>
          <p className="text-[#446156] border-t border-dashed border-[#064E3B]/40 pt-1.5 mx-4">
            {evaluatorName}
          </p>
        </div>
        <div>
          <p className="font-bold text-[#064E3B] mb-8">مدير وحدة ضمان الجودة</p>
          <p className="text-[#446156] border-t border-dashed border-[#064E3B]/40 pt-1.5 mx-4">
            التوقيع والختم
          </p>
        </div>
        <div>
          <p className="font-bold text-[#064E3B] mb-8">عميد المعهد</p>
          <p className="text-[#446156] border-t border-dashed border-[#064E3B]/40 pt-1.5 mx-4">
            يُعتمد / أ.د. عميد المعهد
          </p>
        </div>
      </footer>
    </>
  );
}
