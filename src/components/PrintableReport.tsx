import { useEffect, useMemo, useState } from 'react';
import {
  Printer,
  Download,
  FileText,
  X,
  TableProperties,
  Grid3X3,
  CheckCircle2,
} from 'lucide-react';
import {
  buildPerformanceMatrix,
  getCategoryLabel,
  getQualitativePresetForScore,
  getTodayIsoDate,
  type PerformanceEvaluation,
  type SurveyCriterionItem,
} from '../types/quality';
import {
  computeAverageForCriterion,
  resolveCriterionScoreForEvaluation,
  resolveTableCriteriaColumns,
  type EditableSurveyCriterionOption,
} from '../lib/surveyCallEngine';
import { exportWordDocumentDoc } from '../lib/excelExport';
import { printHtmlDocument, saveExportFile } from '../lib/deviceActions';
import { InstituteCrest } from './GlassIcon';

interface PrintableReportProps {
  open: boolean;
  evaluations: PerformanceEvaluation[];
  surveyCriteria?: SurveyCriterionItem[];
  evaluatorName: string;
  initialViewMode: 'detailed' | 'matrix';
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

function pickFeaturedCriterion(
  criteriaCols: EditableSurveyCriterionOption[]
): EditableSurveyCriterionOption | null {
  if (criteriaCols.length === 0) return null;
  const students = criteriaCols.find((c) => c.scoreBucket === 'students');
  if (students) return students;
  const custom = criteriaCols.find((c) => !c.isDefaultFallback);
  if (custom) return custom;
  return criteriaCols[1] ?? criteriaCols[0];
}

function buildStandaloneReportHtml(params: {
  evaluations: PerformanceEvaluation[];
  surveyCriteria: SurveyCriterionItem[];
  evaluatorName: string;
  viewMode: 'detailed' | 'matrix';
  filterDescription: string;
  logoSrc: string;
}): string {
  const { evaluations, surveyCriteria, evaluatorName, viewMode, filterDescription, logoSrc } = params;
  const today = getTodayIsoDate();
  const { dates, rows: matrixRows } = buildPerformanceMatrix(evaluations);
  const criteriaCols = resolveTableCriteriaColumns(surveyCriteria);
  const studentsCol = criteriaCols.find((c) => c.scoreBucket === 'students') ?? null;
  const featuredCol = pickFeaturedCriterion(criteriaCols);

  const avgPerf =
    evaluations.length > 0
      ? Math.round(
          evaluations.reduce((sum, e) => sum + e.performanceScore, 0) / evaluations.length
        )
      : 0;
  const featuredStats = featuredCol
    ? computeAverageForCriterion(evaluations, featuredCol)
    : { average: 0, count: 0 };

  const perfQual = evaluations.length > 0 ? getQualitativePresetForScore(avgPerf).label : '—';
  const featuredQual =
    featuredStats.count > 0 ? getQualitativePresetForScore(featuredStats.average).label : '—';

  const tableHtml =
    viewMode === 'matrix'
      ? `
        <h2 class="section-title">مصفوفة تقييم الأداء بالأيام (صيغة إكسيل)</h2>
        <table>
          <thead>
            <tr>
              <th style="width:36px;">م</th>
              <th class="text-right">الاسم والدرجة</th>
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
                <td class="text-right">${escapeHtml(getCategoryLabel(row.academicCategory))}</td>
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
        </table>`
      : `
        <h2 class="section-title">جدول سجل تقييم أداء أعضاء هيئة التدريس والهيئة المعاونة</h2>
        <table>
          <thead>
            <tr>
              <th style="width:36px;">م</th>
              <th class="text-right">الاسم</th>
              <th class="text-right">الفئة</th>
              <th class="text-right">القسم العلمي</th>
              <th class="text-right">المقرر</th>
              <th>التاريخ</th>
              ${criteriaCols
                .map(
                  (col, colIdx) =>
                    `<th${
                      col.scoreBucket === 'students' || colIdx % 2 === 1 ? ' class="gold-head"' : ''
                    }>${escapeHtml(col.label)}</th>`
                )
                .join('')}
              <th>التقدير</th>
              <th class="text-right">ملاحظات الجودة</th>
            </tr>
          </thead>
          <tbody>
            ${evaluations
              .map(
                (ev, idx) => `
              <tr>
                <td class="num">${idx + 1}</td>
                <td class="text-right strong">${escapeHtml(ev.facultyName)}</td>
                <td class="text-right">${escapeHtml(getCategoryLabel(ev.academicCategory))}</td>
                <td class="text-right">${escapeHtml(ev.department)}</td>
                <td class="text-right">${escapeHtml(ev.courseName || '—')}</td>
                <td class="num">${escapeHtml(ev.evaluationDate)}</td>
                ${criteriaCols
                  .map((col, colIdx) => {
                    const resolved = resolveCriterionScoreForEvaluation(ev, col);
                    if (resolved === null) return '<td class="num">—</td>';
                    const cls =
                      col.scoreBucket === 'students' || colIdx % 2 === 1
                        ? 'num gold-text'
                        : 'num strong';
                    const ratingPart =
                      resolved.ratingOutOfFive !== undefined
                        ? ` · ${resolved.ratingOutOfFive}/5`
                        : '';
                    return `<td class="${cls}">${escapeHtml(
                      getQualitativePresetForScore(resolved.score).label
                    )} (${resolved.score}%${escapeHtml(ratingPart)})</td>`;
                  })
                  .join('')}
                <td class="strong">${escapeHtml(ev.performanceGrade)}</td>
                <td class="text-right">${escapeHtml(ev.notes || '—')}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>`;

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>تقرير وحدة ضمان الجودة - معهد الجيزة العالي للعلوم الإدارية (${escapeHtml(today)})</title>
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
      background: linear-gradient(135deg, #F1D78C, #C69834);
      color: #042F24;
      border: none;
      border-radius: 10px;
      padding: 10px 20px;
      font-family: 'Cairo', sans-serif;
      font-weight: 800;
      font-size: 13px;
      cursor: pointer;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      padding-bottom: 14px;
      margin-bottom: 18px;
      border-bottom: 3px solid #064E3B;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .brand h1 {
      margin: 2px 0 4px;
      font-family: 'Cairo', sans-serif;
      font-size: 20px;
      color: #064E3B;
    }
    .brand .sub {
      margin: 0;
      font-size: 12px;
      font-weight: 700;
      color: #9A7520;
    }
    .brand .scope {
      margin: 0;
      font-size: 12px;
      color: #446156;
    }
    .meta {
      text-align: left;
      font-size: 12px;
      line-height: 1.8;
      color: #3F5950;
    }
    .kpis {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 12px;
      margin-bottom: 18px;
    }
    .kpi {
      border: 1px solid #C9DDD4;
      border-radius: 10px;
      padding: 10px 14px;
      background: #F9FCFA;
    }
    .kpi .label { font-size: 11px; color: #4C6A5F; margin: 0 0 4px; }
    .kpi .val { font-family: 'Cairo', sans-serif; font-size: 17px; font-weight: 800; color: #064E3B; margin: 0; }
    .kpi .val.gold { color: #9A7520; }
    .section-title {
      font-family: 'Cairo', sans-serif;
      font-size: 14px;
      color: #064E3B;
      margin: 0 0 10px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11.5px;
    }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; }
    th, td {
      border: 1px solid #B7CFC4;
      padding: 7px 8px;
      text-align: center;
    }
    th {
      background: #064E3B;
      color: #ffffff;
      font-family: 'Cairo', sans-serif;
      font-weight: 700;
    }
    th.gold-head { color: #F3DC9B; }
    tbody tr:nth-child(even) { background: #F7FBF9; }
    .text-right { text-align: right; }
    .strong { font-weight: 700; color: #064E3B; }
    .gold-text { font-weight: 700; color: #9A7520; }
    .num { font-variant-numeric: tabular-nums; }
    .signatures {
      margin-top: 34px;
      padding-top: 18px;
      border-top: 1px solid #C9DDD4;
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 24px;
      text-align: center;
      font-size: 12px;
    }
    .sig-title { font-family: 'Cairo', sans-serif; font-weight: 800; color: #064E3B; margin: 0 0 34px; }
    .sig-line { border-top: 1px dashed #6B8F80; padding-top: 6px; margin: 0 22px; color: #446156; }
    @media print {
      body { padding: 0; }
      .toolbar { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span style="font-size:13px;font-weight:700;color:#064E3B;">تقرير وحدة ضمان الجودة الرسمي — جاهز للطباعة أو الحفظ بصيغة PDF</span>
    <button type="button" onclick="window.print()">طباعة / حفظ كملف PDF</button>
  </div>

  <header class="header">
    <div class="brand">
      <img src="${escapeHtml(logoSrc)}" alt="شعار معهد الجيزة العالي للعلوم الإدارية" style="width:68px;height:68px;object-fit:contain;border-radius:50%;border:2px solid #D4AF4A;background:#fff;padding:2px;" />
      <div>
        <p class="sub">وزارة التعليم العالي · معهد الجيزة العالي للعلوم الإدارية</p>
        <h1>تقرير وحدة ضمان الجودة لتقييم الأداء الأكاديمي</h1>
        <p class="scope">نطاق التقرير: ${escapeHtml(filterDescription)}</p>
      </div>
    </div>
    <div class="meta">
      <div>تاريخ الإصدار: <strong>${escapeHtml(today)}</strong></div>
      <div>مسؤول الإعداد: <strong>${escapeHtml(evaluatorName)}</strong></div>
      <div>عدد السجلات: <strong>${evaluations.length}</strong></div>
    </div>
  </header>

  <section class="kpis">
    <div class="kpi"><p class="label">إجمالي التقييمات</p><p class="val num">${evaluations.length}</p></div>
    <div class="kpi"><p class="label">متوسط الأداء العام</p><p class="val">${escapeHtml(perfQual)} (${avgPerf}%)</p></div>
    <div class="kpi"><p class="label">متوسط ${escapeHtml(featuredCol?.label ?? 'التقييم')}</p><p class="val gold">${escapeHtml(featuredQual)}${featuredStats.count > 0 ? ` (${featuredStats.average}%)` : ''}</p></div>
    <div class="kpi"><p class="label">أعضاء مقيّمون</p><p class="val num">${matrixRows.length}</p></div>
  </section>

  ${tableHtml}

  <footer class="signatures">
    <div>
      <p class="sig-title">مسؤول التقييم والمتابعة</p>
      <p class="sig-line">${escapeHtml(evaluatorName)}</p>
    </div>
    <div>
      <p class="sig-title">مدير وحدة ضمان الجودة</p>
      <p class="sig-line">التوقيع والختم</p>
    </div>
    <div>
      <p class="sig-title">عميد المعهد</p>
      <p class="sig-line">يُعتمد / أ.د. عميد المعهد</p>
    </div>
  </footer>
</body>
</html>`;
}

export function PrintableReport({
  open,
  evaluations,
  surveyCriteria = [],
  evaluatorName,
  initialViewMode,
  filterDescription,
  onClose,
  onNotify,
}: PrintableReportProps) {
  const [reportMode, setReportMode] = useState<'detailed' | 'matrix'>(initialViewMode);
  const [printHintVisible, setPrintHintVisible] = useState(false);
  const defaultLogoUrl = `${import.meta.env.BASE_URL}giza-logo.png`;
  const [embeddedLogoSrc, setEmbeddedLogoSrc] = useState<string>(defaultLogoUrl);

  useEffect(() => {
    if (open) {
      setReportMode(initialViewMode);
      setPrintHintVisible(false);
      // Preload official institute logo as inline Data URL so downloaded standalone HTML works offline
      let active = true;
      fetch(defaultLogoUrl)
        .then((r) => (r.ok ? r.blob() : null))
        .then((blob) => {
          if (!blob || !active) return;
          const reader = new FileReader();
          reader.onloadend = () => {
            if (active && typeof reader.result === 'string') {
              setEmbeddedLogoSrc(reader.result);
            }
          };
          reader.readAsDataURL(blob);
        })
        .catch(() => {
          // keep /giza-logo.png fallback
        });
      return () => {
        active = false;
      };
    }
  }, [open, initialViewMode]);

  const today = getTodayIsoDate();
  const { dates, rows: matrixRows } = useMemo(
    () => buildPerformanceMatrix(evaluations),
    [evaluations]
  );
  const criteriaCols = useMemo(
    () => resolveTableCriteriaColumns(surveyCriteria),
    [surveyCriteria]
  );
  const studentsCol = useMemo(
    () => criteriaCols.find((c) => c.scoreBucket === 'students') ?? null,
    [criteriaCols]
  );
  const featuredCol = useMemo(() => pickFeaturedCriterion(criteriaCols), [criteriaCols]);

  const avgPerf =
    evaluations.length > 0
      ? Math.round(
          evaluations.reduce((sum, e) => sum + e.performanceScore, 0) / evaluations.length
        )
      : 0;
  const featuredStats = useMemo(
    () =>
      featuredCol
        ? computeAverageForCriterion(evaluations, featuredCol)
        : { average: 0, count: 0 },
    [evaluations, featuredCol]
  );

  const triggerDirectPrint = () => {
    const html = buildStandaloneReportHtml({
      evaluations,
      surveyCriteria,
      evaluatorName,
      viewMode: reportMode,
      filterDescription,
      logoSrc: embeddedLogoSrc,
    });

    const ok = printHtmlDocument(
      html,
      `تقرير وحدة ضمان الجودة - معهد الجيزة (${today})`
    );
    if (!ok) {
      setPrintHintVisible(true);
    } else {
      onNotify?.('تم فتح نافذة الطباعة / الحفظ بصيغة PDF بنجاح.');
    }
  };

  const handleDownloadPrintableFile = async () => {
    const html = buildStandaloneReportHtml({
      evaluations,
      surveyCriteria,
      evaluatorName,
      viewMode: reportMode,
      filterDescription,
      logoSrc: embeddedLogoSrc,
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const res = await saveExportFile(
      blob,
      `تقرير-وحدة-الجودة-معهد-الجيزة-${today}.html`,
      'text/html'
    );
    if (res.ok) {
      onNotify?.(
        res.savedNative
          ? 'تم حفظ ملف التقرير في مجلد التنزيلات (Downloads/GizaQuality). افتحه لطباعته أو حفظه كـ PDF.'
          : 'تم تنزيل ملف التقرير الرسمي للطباعة. افتحه واضغط طباعة أو حفظ كـ PDF.'
      );
    }
  };

  const handleDownloadWordFile = () => {
    exportWordDocumentDoc(evaluations, reportMode, filterDescription, surveyCriteria);
    onNotify?.('تم تنزيل التقرير بصيغة Word (.doc) بنجاح.');
  };

  return (
    <>
      {/* Interactive Official Print Preview Modal (Works reliably inside iframes & mobile browsers) */}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#042F24]/48 backdrop-blur-md p-3 sm:p-6 no-print"
          role="dialog"
          aria-modal="true"
          aria-label="معاينة وطباعة التقرير الرسمي"
        >
          <div className="glass-panel bg-white/95 rounded-[26px] w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden shadow-[0_30px_80px_-20px_rgba(4,47,36,0.45)]">
            {/* Modal Action Bar */}
            <div className="px-5 py-4 border-b border-[#065F46]/12 bg-white/90 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <h2 className="text-base font-extrabold text-[#064E3B]">
                  معاينة وطباعة التقرير الرسمي لوحدة الجودة
                </h2>
                <div className="inline-flex items-center p-1 bg-[#065F46]/6 rounded-xl border border-[#065F46]/10">
                  <button
                    type="button"
                    onClick={() => setReportMode('detailed')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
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
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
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
                  onClick={triggerDirectPrint}
                  className="btn-gold-glass inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-[#042F24]" />
                  <span>طباعة مباشرة / PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadWordFile}
                  className="btn-frost-glass inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold text-[#064E3B] whitespace-nowrap cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-[#047857]" />
                  <span>تنزيل وورد (.doc)</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadPrintableFile()}
                  className="btn-emerald-glass inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer"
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

            {/* Helpful Mobile / Iframe Print Notice */}
            {printHintVisible && (
              <div className="px-5 py-2.5 bg-[#FCF8EC] border-b border-[#D4AF4A]/35 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E4F0E]">
                <span className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-[#9A7520] shrink-0" />
                  <span>
                    إذا لم تظهر نافذة الطابعة بسبب قيود متصفح الهاتف أو إطار المعاينة، اضغط «تنزيل
                    نسخة للطباعة (للهاتف)» ثم افتح الملف المحمّل للطباعة أو الحفظ كـ PDF بوضوح تام.
                  </span>
                </span>
              </div>
            )}

            {/* Official A4 Sheet Live Preview */}
            <div className="flex-1 overflow-auto p-5 sm:p-8 bg-[#F2F6F4]">
              <div
                className="bg-white text-[#06281F] rounded-2xl border border-[#065F46]/15 shadow-lg p-6 sm:p-8 max-w-[1060px] mx-auto"
                dir="rtl"
              >
                <ReportDocumentBody
                  evaluations={evaluations}
                  criteriaCols={criteriaCols}
                  studentsCol={studentsCol}
                  featuredCol={featuredCol}
                  featuredStats={featuredStats}
                  evaluatorName={evaluatorName}
                  viewMode={reportMode}
                  filterDescription={filterDescription}
                  today={today}
                  dates={dates}
                  matrixRows={matrixRows}
                  avgPerf={avgPerf}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Native @media print Sheet (fallback for Ctrl+P / direct browser Print) */}
      <section className="hidden print:block bg-white text-[#06281F]" dir="rtl">
        <ReportDocumentBody
          evaluations={evaluations}
          criteriaCols={criteriaCols}
          studentsCol={studentsCol}
          featuredCol={featuredCol}
          featuredStats={featuredStats}
          evaluatorName={evaluatorName}
          viewMode={reportMode}
          filterDescription={filterDescription}
          today={today}
          dates={dates}
          matrixRows={matrixRows}
          avgPerf={avgPerf}
        />
      </section>
    </>
  );
}

function ReportDocumentBody({
  evaluations,
  criteriaCols,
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
}: {
  evaluations: PerformanceEvaluation[];
  criteriaCols: EditableSurveyCriterionOption[];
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
}) {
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
            <h1 className="text-xl font-extrabold text-[#064E3B]">
              تقرير وحدة ضمان الجودة لتقييم الأداء الأكاديمي
            </h1>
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
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        <div className="border border-[#064E3B]/20 rounded-xl p-3 bg-[#F8FAF9]">
          <p className="text-[11px] text-[#446156]">إجمالي التقييمات</p>
          <p className="text-lg font-extrabold font-tabular text-[#064E3B]">{evaluations.length}</p>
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
            متوسط {featuredCol?.label ?? 'التقييم'}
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
          <p className="text-lg font-extrabold font-tabular text-[#064E3B]">{matrixRows.length}</p>
        </div>
      </div>

      {/* Excel-Style Bordered Print Table */}
      <div className="overflow-x-auto">
        {viewMode === 'matrix' ? (
          <div>
            <h2 className="text-sm font-bold text-[#064E3B] mb-2">
              مصفوفة تقييم الأداء بالأيام (صيغة إكسيل)
            </h2>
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
                      {getCategoryLabel(row.academicCategory)}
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
                      {getQualitativePresetForScore(row.avgPerformance).label} ({row.avgPerformance}%)
                    </td>
                    {studentsCol && (
                      <td className="border border-[#064E3B]/25 px-2 py-1.5 text-center font-bold font-tabular text-[#9A7520]">
                        {getQualitativePresetForScore(row.avgSatisfaction).label} ({row.avgSatisfaction}%)
                      </td>
                    )}
                    <td className="border border-[#064E3B]/25 px-2 py-1.5 text-center font-bold">
                      {row.overallGrade}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div>
            <h2 className="text-sm font-bold text-[#064E3B] mb-2">
              جدول سجل تقييم أداء أعضاء هيئة التدريس والهيئة المعاونة
            </h2>
            <table className="w-full text-xs border border-[#064E3B]/35 border-collapse">
              <thead>
                <tr className="bg-[#064E3B] text-white">
                  <th className="border border-[#064E3B]/35 px-2 py-2 text-center w-8">م</th>
                  <th className="border border-[#064E3B]/35 px-2 py-2 text-right">الاسم</th>
                  <th className="border border-[#064E3B]/35 px-2 py-2 text-right">الفئة</th>
                  <th className="border border-[#064E3B]/35 px-2 py-2 text-right">القسم</th>
                  <th className="border border-[#064E3B]/35 px-2 py-2 text-right">المقرر</th>
                  <th className="border border-[#064E3B]/35 px-2 py-2 text-center">التاريخ</th>
                  {criteriaCols.map((col, colIdx) => (
                    <th
                      key={col.id}
                      className={`border border-[#064E3B]/35 px-2 py-2 text-center ${
                        col.scoreBucket === 'students' || colIdx % 2 === 1 ? 'text-[#F3DC9B]' : ''
                      }`}
                    >
                      {col.label}
                    </th>
                  ))}
                  <th className="border border-[#064E3B]/35 px-2 py-2 text-center">التقدير</th>
                  <th className="border border-[#064E3B]/35 px-2 py-2 text-right">ملاحظات الجودة</th>
                </tr>
              </thead>
              <tbody>
                {evaluations.map((ev, idx) => (
                  <tr key={ev.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-[#F8FAF9]'}>
                    <td className="border border-[#064E3B]/25 px-2 py-1.5 text-center font-tabular">
                      {idx + 1}
                    </td>
                    <td className="border border-[#064E3B]/25 px-2 py-1.5 font-bold text-[#064E3B]">
                      {ev.facultyName}
                    </td>
                    <td className="border border-[#064E3B]/25 px-2 py-1.5">
                      {getCategoryLabel(ev.academicCategory)}
                    </td>
                    <td className="border border-[#064E3B]/25 px-2 py-1.5">{ev.department}</td>
                    <td className="border border-[#064E3B]/25 px-2 py-1.5">
                      {ev.courseName || '—'}
                    </td>
                    <td className="border border-[#064E3B]/25 px-2 py-1.5 text-center font-tabular">
                      {ev.evaluationDate}
                    </td>
                    {criteriaCols.map((col, colIdx) => {
                      const resolved = resolveCriterionScoreForEvaluation(ev, col);
                      if (resolved === null) {
                        return (
                          <td
                            key={col.id}
                            className="border border-[#064E3B]/25 px-2 py-1.5 text-center text-[#94A3B8]"
                          >
                            —
                          </td>
                        );
                      }
                      const isGold = col.scoreBucket === 'students' || colIdx % 2 === 1;
                      return (
                        <td
                          key={col.id}
                          className={`border border-[#064E3B]/25 px-2 py-1.5 text-center font-bold font-tabular ${
                            isGold ? 'text-[#9A7520]' : 'text-[#064E3B]'
                          }`}
                        >
                          {getQualitativePresetForScore(resolved.score).label} ({resolved.score}%
                          {resolved.ratingOutOfFive !== undefined
                            ? ` · ${resolved.ratingOutOfFive}/5`
                            : ''}
                          )
                        </td>
                      );
                    })}
                    <td className="border border-[#064E3B]/25 px-2 py-1.5 text-center font-bold">
                      {ev.performanceGrade}
                    </td>
                    <td className="border border-[#064E3B]/25 px-2 py-1.5">{ev.notes || '—'}</td>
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
