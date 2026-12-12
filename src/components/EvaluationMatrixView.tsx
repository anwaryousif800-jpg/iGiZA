import { memo, useEffect, useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  FileText,
  Download,
  Printer,
  Plus,
  Search,
  Edit3,
  Trash2,
  Lock,
  Grid3X3,
  TableProperties,
  Database,
  Mic,
  SlidersHorizontal,
} from 'lucide-react';
import {
  buildPerformanceMatrix,
  DEPARTMENTS,
  GENERAL_TOPIC_CATEGORY,
  getCategoryLabel,
  getQualitativePresetForScore,
  getSourceLabel,
  GRADE_OPTIONS,
  type AcademicCategory,
  type EvaluationCategoryItem,
  type PerformanceEvaluation,
  type PerformanceGrade,
  type SurveyCriterionItem,
} from '../types/quality';
import {
  exportExcelCsvUtf8,
  exportExcelWorkbookXlsx,
  exportWordDocumentDoc,
} from '../lib/excelExport';
import {
  resolveCriterionScoreForEvaluation,
  resolveTableCriteriaColumns,
} from '../lib/surveyCallEngine';
import {
  filterAcademicCriteriaColumns,
  loadTableColumnsPreferences,
  TABLE_COLUMNS_CHANGED_EVENT,
  type ReportTableScope,
  type TableColumnsPreferences,
} from '../lib/tableColumnsConfig';
import { GlassIcon } from './GlassIcon';
import { TableColumnsCustomizerModal } from './TableColumnsCustomizerModal';

interface EvaluationMatrixViewProps {
  evaluations: PerformanceEvaluation[];
  surveyCriteria?: SurveyCriterionItem[];
  evaluationCategories?: EvaluationCategoryItem[];
  loading: boolean;
  forcedCategory?: AcademicCategory | 'all';
  viewMode: 'detailed' | 'matrix';
  onViewModeChange: (mode: 'detailed' | 'matrix') => void;
  onAddManual: () => void;
  onEditRecord: (record: PerformanceEvaluation) => void;
  onArchiveRecord: (id: string) => Promise<void>;
  onDeleteRecord: (id: string) => Promise<void>;
  onSeedSamples: () => Promise<void>;
  onGoToVoice: () => void;
  onPrintReport: (
    filtered: PerformanceEvaluation[],
    filterDesc: string,
    scope?: ReportTableScope
  ) => void;
  onNotify: (message: string) => void;
}

export const EvaluationMatrixView = memo(function EvaluationMatrixView({
  evaluations,
  surveyCriteria = [],
  evaluationCategories = [],
  loading,
  forcedCategory = 'all',
  viewMode,
  onViewModeChange,
  onAddManual,
  onEditRecord,
  onArchiveRecord,
  onDeleteRecord,
  onSeedSamples,
  onGoToVoice,
  onPrintReport,
  onNotify,
}: EvaluationMatrixViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | AcademicCategory>(forcedCategory);
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [gradeFilter, setGradeFilter] = useState<'all' | PerformanceGrade>('all');
  const [seeding, setSeeding] = useState(false);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [columnsPrefs, setColumnsPrefs] = useState<TableColumnsPreferences>(() =>
    loadTableColumnsPreferences(surveyCriteria)
  );

  useEffect(() => {
    setColumnsPrefs(loadTableColumnsPreferences(surveyCriteria));
  }, [surveyCriteria]);

  useEffect(() => {
    const onChanged = () => setColumnsPrefs(loadTableColumnsPreferences(surveyCriteria));
    window.addEventListener(TABLE_COLUMNS_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(TABLE_COLUMNS_CHANGED_EVENT, onChanged);
  }, [surveyCriteria]);

  const effectiveCategory = forcedCategory !== 'all' ? forcedCategory : categoryFilter;

  const filteredEvaluations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return evaluations.filter((ev) => {
      // Strictly keep General/Other Evaluations separated in their own dedicated table
      if (forcedCategory === 'all' && ev.academicCategory === GENERAL_TOPIC_CATEGORY) {
        return false;
      }
      if (effectiveCategory !== 'all' && ev.academicCategory !== effectiveCategory) return false;
      if (departmentFilter !== 'all' && ev.department !== departmentFilter) return false;
      if (gradeFilter !== 'all' && ev.performanceGrade !== gradeFilter) return false;
      if (q) {
        const hay =
          `${ev.facultyName} ${ev.department} ${ev.courseName} ${ev.academicTitle} ${ev.notes} ${ev.evaluationDate}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [evaluations, forcedCategory, effectiveCategory, departmentFilter, gradeFilter, searchQuery]);

  const { dates: matrixDates, rows: matrixRows } = useMemo(
    () => buildPerformanceMatrix(filteredEvaluations),
    [filteredEvaluations]
  );

  const filterDescription = useMemo(() => {
    const parts: string[] = [];
    if (effectiveCategory !== 'all') {
      parts.push(getCategoryLabel(effectiveCategory, evaluationCategories));
    } else if (evaluationCategories.length > 0) {
      parts.push('جميع فئات التقييم (الأكاديمية والمخصصة)');
    } else {
      parts.push('جميع أعضاء هيئة التدريس والهيئة المعاونة');
    }
    if (departmentFilter !== 'all') parts.push(`قسم / جهة ${departmentFilter}`);
    if (gradeFilter !== 'all') parts.push(`تقدير ${gradeFilter}`);
    return parts.join(' · ');
  }, [effectiveCategory, evaluationCategories, departmentFilter, gradeFilter]);

  const departmentOptions = useMemo(() => {
    const set = new Set<string>(DEPARTMENTS);
    for (const ev of evaluations) {
      if (ev.department.trim()) set.add(ev.department.trim());
    }
    return Array.from(set);
  }, [evaluations]);

  const criteriaColumns = useMemo(
    () => filterAcademicCriteriaColumns(resolveTableCriteriaColumns(surveyCriteria)),
    [surveyCriteria]
  );
  const studentsCriterion = useMemo(
    () => criteriaColumns.find((c) => c.scoreBucket === 'students') ?? null,
    [criteriaColumns]
  );
  const academicVisibleColumns = useMemo(
    () => columnsPrefs.academic.columns.filter((c) => c.visible),
    [columnsPrefs.academic.columns]
  );

  const handleExportXlsx = () => {
    if (filteredEvaluations.length === 0) {
      onNotify('لا توجد سجلات لتصديرها حالياً.');
      return;
    }
    exportExcelWorkbookXlsx(filteredEvaluations, surveyCriteria);
    onNotify('تم تحميل ملف إكسيل المنسّق (XLSX) بورقتي السجل التفصيلي ومصفوفة الأيام.');
  };

  const handleExportCsv = () => {
    if (filteredEvaluations.length === 0) {
      onNotify('لا توجد سجلات لتصديرها حالياً.');
      return;
    }
    exportExcelCsvUtf8(filteredEvaluations, viewMode, surveyCriteria);
    onNotify('تم تحميل ملف إكسيل المتوافق (CSV بترميز عربي UTF-8) بنجاح.');
  };

  const handleExportWord = () => {
    if (filteredEvaluations.length === 0) {
      onNotify('لا توجد سجلات لتصديرها حالياً.');
      return;
    }
    exportWordDocumentDoc(
      filteredEvaluations,
      viewMode,
      filterDescription,
      surveyCriteria,
      columnsPrefs.academic,
      evaluationCategories
    );
    onNotify('تم تحميل التقرير بصيغة وورد (Word .doc) بنجاح.');
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onSeedSamples();
    } finally {
      setSeeding(false);
    }
  };

  const getScoreColor = (score: number) => {
    if (score >= 90) return 'text-[#065F46]';
    if (score >= 80) return 'text-[#047857]';
    if (score >= 70) return 'text-[#9A7520]';
    return 'text-[#B91C1C]';
  };

  const getBarColor = (score: number) => {
    if (score >= 90) return 'bg-[#065F46]';
    if (score >= 80) return 'bg-[#059669]';
    if (score >= 70) return 'bg-[#D4AF4A]';
    return 'bg-[#DC2626]';
  };

  return (
    <div className="glass-panel rounded-[26px] overflow-hidden">
      {/* Top Frosted Action & Export Toolbar */}
      <div className="px-6 py-5 border-b border-[#065F46]/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-gradient-to-l from-[#ECFDF5]/50 via-white/35 to-[#FCF8EC]/55">
        <div className="flex items-center gap-3.5">
          <GlassIcon variant="gold-mist" size="md">
            <FileSpreadsheet className="w-5 h-5" />
          </GlassIcon>
          <div>
            <h2 className="text-lg font-extrabold text-[#064E3B]">
              {viewMode === 'matrix'
                ? 'مصفوفة تقييم الأداء بالأيام (صيغة إكسيل)'
                : 'سجل تقييمات الأداء التفصيلي (جدول إكسيل)'}
            </h2>
            <p className="text-xs text-[#4C6A5F] mt-0.5">
              {filterDescription} ·{' '}
              <span className="font-tabular font-extrabold text-[#065F46]">
                {filteredEvaluations.length}
              </span>{' '}
              سجل تقييم
            </p>
          </div>
        </div>

        {/* Dual Excel Downloads + Official Print + Manual Add */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportXlsx}
            disabled={filteredEvaluations.length === 0}
            className="btn-gold-glass inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#042F24]" />
            <span>تحميل إكسيل (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredEvaluations.length === 0}
            className="btn-frost-glass inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-[#856114] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#9A7520]" />
            <span>تحميل إكسيل (.csv)</span>
          </button>

          <button
            type="button"
            onClick={handleExportWord}
            disabled={filteredEvaluations.length === 0}
            className="btn-frost-glass inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-[#064E3B] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="w-4 h-4 text-[#047857]" />
            <span>تحميل وورد (.doc)</span>
          </button>

          <button
            type="button"
            onClick={() => setCustomizerOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-extrabold bg-[#FCF8EC] border border-[#D4AF4A]/45 text-[#78530E] hover:bg-[#FEF3C7] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>تخصيص خانات الجدول</span>
          </button>

          <button
            type="button"
            onClick={() => onPrintReport(filteredEvaluations, filterDescription, 'academic')}
            disabled={filteredEvaluations.length === 0}
            className="btn-frost-glass inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-4 h-4 text-[#065F46]" />
            <span>طباعة الدكاترة والمعيدين</span>
          </button>

          <button
            type="button"
            onClick={onAddManual}
            className="btn-emerald-glass inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#F3DC9B]" />
            <span>إضافة يدوية</span>
          </button>
        </div>
      </div>

      {/* Filter & View Switcher Strip */}
      <div className="px-6 py-4 border-b border-[#065F46]/10 bg-white/45 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        {/* View Mode Segmented Control */}
        <div className="inline-flex items-center p-1 bg-[#065F46]/6 rounded-xl border border-[#065F46]/10 self-start">
          <button
            type="button"
            onClick={() => onViewModeChange('detailed')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              viewMode === 'detailed'
                ? 'bg-white text-[#064E3B] shadow-xs'
                : 'text-[#4C6A5F] hover:text-[#064E3B]'
            }`}
          >
            <TableProperties className="w-3.5 h-3.5" />
            <span>الجدول التفصيلي</span>
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange('matrix')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              viewMode === 'matrix'
                ? 'bg-white text-[#064E3B] shadow-xs'
                : 'text-[#4C6A5F] hover:text-[#064E3B]'
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5" />
            <span>مصفوفة الأداء بالأيام</span>
          </button>
        </div>

        {/* Search & Faceted Filters */}
        <div className="flex flex-wrap items-center gap-2.5 flex-1 xl:justify-end">
          <div className="relative min-w-[220px] flex-1 sm:flex-initial">
            <Search className="w-4 h-4 text-[#547166] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث بالاسم، المقرر، أو التاريخ..."
              className="glass-input w-full pr-9 pl-3 py-2 rounded-xl text-xs text-[#06281F]"
            />
          </div>

          {forcedCategory === 'all' && (
            <div className="inline-flex flex-wrap items-center p-1 bg-[#065F46]/6 rounded-xl border border-[#065F46]/10 gap-0.5">
              {[
                { id: 'all', label: 'الكل (الدكاترة والمعيدين)' },
                { id: 'faculty', label: 'هيئة التدريس' },
                { id: 'assistant', label: 'الهيئة المعاونة' },
                ...evaluationCategories.map((c) => ({ id: c.id, label: c.name })),
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCategoryFilter(opt.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    categoryFilter === opt.id
                      ? 'bg-[#065F46] text-white shadow-xs'
                      : 'text-[#3E5C51] hover:text-[#064E3B]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          <select
            aria-label="تصفية حسب القسم أو الإدارة"
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="glass-input px-3 py-2 rounded-xl text-xs font-medium text-[#06281F]"
          >
            <option value="all">كل الأقسام والإدارات</option>
            {departmentOptions.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>

          <select
            aria-label="تصفية حسب التقدير"
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value as 'all' | PerformanceGrade)}
            className="glass-input px-3 py-2 rounded-xl text-xs font-medium text-[#06281F]"
          >
            <option value="all">كل التقديرات</option>
            {GRADE_OPTIONS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Loading Skeleton State */}
      {loading ? (
        <div className="p-6 space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-11 rounded-xl bg-[#065F46]/6 animate-pulse" />
          ))}
        </div>
      ) : filteredEvaluations.length === 0 ? (
        /* Empty State */
        <div className="px-6 py-16 text-center max-w-lg mx-auto">
          <div className="flex justify-center mb-4">
            <GlassIcon variant="emerald-mist" size="lg">
              <FileSpreadsheet className="w-6 h-6" />
            </GlassIcon>
          </div>
          <h3 className="text-base font-extrabold text-[#064E3B] mb-1.5">
            {evaluations.length === 0
              ? 'لا توجد تقييمات مسجلة في قاعدة البيانات بعد'
              : 'لا توجد نتائج مطابقة لمعايير البحث الحالية'}
          </h3>
          <p className="text-xs text-[#4C6A5F] leading-relaxed mb-6">
            {evaluations.length === 0
              ? 'ابدأ بالتحدث مع المساعد الصوتي الذكي لتسجيل أول تقييم، أو أضف نماذج معاينة جاهزة لتجربة مصفوفة إكسيل والطباعة فوراً.'
              : 'جرّب تغيير القسم أو التقدير أو مسح نص البحث لعرض السجلات المتاحة.'}
          </p>
          {evaluations.length === 0 && (
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onGoToVoice}
                className="btn-emerald-glass inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
              >
                <Mic className="w-4 h-4 text-[#F3DC9B]" />
                <span>التسجيل بالمساعد الصوتي</span>
              </button>
              <button
                type="button"
                disabled={seeding}
                onClick={() => void handleSeed()}
                className="btn-gold-glass inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold disabled:opacity-50 cursor-pointer"
              >
                <Database className="w-4 h-4" />
                <span>
                  {seeding ? 'جارٍ إضافة النماذج...' : 'تحميل 5 نماذج معاينة في Firebase'}
                </span>
              </button>
            </div>
          )}
        </div>
      ) : viewMode === 'matrix' ? (
        /* Excel Matrix View: Faculty Name × Evaluation Dates */
        <div className="overflow-x-auto bg-white/65">
          <table className="w-full text-xs border-collapse excel-grid">
            <thead>
              <tr className="bg-[#064E3B] text-white">
                <th className="border px-3 py-3 text-center w-10 font-bold">#</th>
                <th className="border px-4 py-3 text-right font-bold min-w-[210px]">
                  الاسم والدرجة العلمية
                </th>
                <th className="border px-3 py-3 text-right font-bold min-w-[140px]">
                  الفئة · القسم
                </th>
                {matrixDates.map((d) => (
                  <th
                    key={d}
                    className="border px-3 py-3 text-center font-bold font-tabular min-w-[125px] bg-[#065F46]"
                  >
                    {d}
                  </th>
                ))}
                <th className="border px-3 py-3 text-center font-bold min-w-[100px] bg-[#043B2D]">
                  متوسط الأداء
                </th>
                {studentsCriterion && (
                  <th className="border px-3 py-3 text-center font-bold min-w-[110px] bg-[#043B2D] text-[#F3DC9B]">
                    {studentsCriterion.label}
                  </th>
                )}
                <th className="border px-3 py-3 text-center font-bold min-w-[95px] bg-[#043B2D]">
                  التقدير العام
                </th>
              </tr>
            </thead>
            <tbody>
              {matrixRows.map((row, idx) => (
                <tr
                  key={row.facultyKey}
                  className={`${
                    idx % 2 === 0 ? 'bg-white/80' : 'bg-[#F7FBF9]/75'
                  } hover:bg-[#ECFDF5]/65 transition-colors`}
                >
                  <td className="border px-3 py-3 text-center font-tabular text-[#547166]">
                    {idx + 1}
                  </td>
                  <td className="border px-4 py-3">
                    <div className="font-extrabold text-[#064E3B]">{row.facultyName}</div>
                    <div className="text-[11px] text-[#547166] mt-0.5">
                      {row.academicTitle} · {row.totalEvaluations} تقييم
                    </div>
                  </td>
                  <td className="border px-3 py-3 text-[#3E5C51]">
                    <div className="font-semibold text-[#06281F]">
                      {getCategoryLabel(row.academicCategory, evaluationCategories)}
                    </div>
                    <div className="text-[11px] text-[#547166] mt-0.5">{row.department}</div>
                  </td>
                  {matrixDates.map((d) => {
                    const cell = row.scoresByDate[d];
                    return (
                      <td key={d} className="border px-3 py-3 text-center">
                        {cell ? (
                          <div>
                            <div
                              className={`font-extrabold font-tabular text-sm ${getScoreColor(
                                cell.performanceScore
                              )}`}
                            >
                              {cell.performanceScore}%
                            </div>
                            {studentsCriterion && (
                              <div className="text-[11px] text-[#9A7520] font-tabular">
                                {cell.studentSatisfaction}%
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#A8B8B2]">—</span>
                        )}
                      </td>
                    );
                  })}
                  <td className="border px-3 py-3 text-center bg-[#ECFDF5]/45">
                    <span
                      className={`text-sm font-extrabold font-tabular ${getScoreColor(
                        row.avgPerformance
                      )}`}
                    >
                      {row.avgPerformance}%
                    </span>
                  </td>
                  {studentsCriterion && (
                    <td className="border px-3 py-3 text-center bg-[#FCF8EC]/70">
                      <span className="text-sm font-extrabold font-tabular text-[#9A7520]">
                        {row.avgSatisfaction}%
                      </span>
                    </td>
                  )}
                  <td className="border px-3 py-3 text-center font-extrabold text-[#064E3B]">
                    {row.overallGrade}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        /* Detailed Excel Ledger Table View (Dynamic User-Customizable Columns) */
        <div className="overflow-x-auto bg-white/65">
          <table className="w-full text-xs border-collapse excel-grid">
            <thead>
              <tr className="bg-[#064E3B] text-white">
                <th className="border px-3 py-3 text-center w-10 font-bold">#</th>
                {academicVisibleColumns.map((col, colIdx) => (
                  <th
                    key={col.key}
                    className={`border px-3 py-3 font-bold ${
                      col.align === 'right' ? 'text-right' : 'text-center'
                    } ${
                      col.key === 'name'
                        ? 'min-w-[180px]'
                        : col.key === 'notes'
                          ? 'min-w-[190px]'
                          : col.isCriterion
                            ? 'min-w-[130px]'
                            : 'min-w-[100px]'
                    } ${col.isCriterion && colIdx % 2 === 1 ? 'text-[#F3DC9B]' : ''}`}
                  >
                    {col.label}
                  </th>
                ))}
                <th className="border px-3 py-3 text-center font-bold min-w-[100px]">إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {filteredEvaluations.map((ev, idx) => (
                <tr
                  key={ev.id}
                  className={`${
                    idx % 2 === 0 ? 'bg-white/80' : 'bg-[#F7FBF9]/75'
                  } hover:bg-[#ECFDF5]/65 transition-colors`}
                >
                  <td className="border px-3 py-3 text-center font-tabular text-[#547166]">
                    {idx + 1}
                  </td>
                  {academicVisibleColumns.map((col, colIdx) => {
                    if (col.key === 'name') {
                      return (
                        <td key={col.key} className="border px-4 py-3">
                          <div className="font-extrabold text-[#064E3B]">{ev.facultyName}</div>
                          <div className="text-[11px] text-[#547166] mt-0.5">
                            {ev.academicTitle} · {getSourceLabel(ev.source)}
                            {ev.status === 'archived' ? ' · معتمد ومغلق' : ''}
                          </div>
                        </td>
                      );
                    }
                    if (col.key === 'category') {
                      return (
                        <td key={col.key} className="border px-3 py-3 font-semibold text-[#06281F]">
                          {getCategoryLabel(ev.academicCategory, evaluationCategories)}
                        </td>
                      );
                    }
                    if (col.key === 'department') {
                      return (
                        <td key={col.key} className="border px-3 py-3 text-[#3E5C51]">
                          {ev.department}
                        </td>
                      );
                    }
                    if (col.key === 'date') {
                      return (
                        <td
                          key={col.key}
                          className="border px-3 py-3 text-center font-tabular text-[#3E5C51]"
                        >
                          {ev.evaluationDate}
                        </td>
                      );
                    }
                    if (col.key === 'grade') {
                      return (
                        <td
                          key={col.key}
                          className="border px-3 py-3 text-center font-extrabold text-[#064E3B]"
                        >
                          {ev.performanceGrade}
                        </td>
                      );
                    }
                    if (col.key === 'notes') {
                      return (
                        <td
                          key={col.key}
                          className="border px-3 py-3 text-[#3E5C51] leading-relaxed max-w-[260px]"
                        >
                          <p className="line-clamp-2">{ev.notes || '—'}</p>
                        </td>
                      );
                    }
                    if (col.isCriterion && col.criterionId) {
                      const criterionCol = criteriaColumns.find((c) => c.id === col.criterionId);
                      const resolved = criterionCol
                        ? resolveCriterionScoreForEvaluation(ev, criterionCol)
                        : null;
                      if (!criterionCol || resolved === null) {
                        return (
                          <td key={col.key} className="border px-3 py-3 text-center">
                            <span className="text-[#A8B8B2] font-bold">—</span>
                          </td>
                        );
                      }
                      const isGoldAccent =
                        criterionCol.scoreBucket === 'students' || colIdx % 2 === 1;
                      const textTone = isGoldAccent
                        ? resolved.score < 60
                          ? 'text-[#B91C1C]'
                          : 'text-[#9A7520]'
                        : getScoreColor(resolved.score);
                      const trackTone = isGoldAccent
                        ? resolved.score < 60
                          ? 'bg-[#FEE2E2]'
                          : 'bg-[#F5ECCF]'
                        : 'bg-[#E3EEE9]';
                      const fillTone = isGoldAccent
                        ? resolved.score < 60
                          ? 'bg-[#DC2626]'
                          : 'bg-[#D4AF4A]'
                        : getBarColor(resolved.score);

                      return (
                        <td key={col.key} className="border px-3 py-3">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className={`font-extrabold ${textTone}`}>
                              {getQualitativePresetForScore(resolved.score).label}{' '}
                              <span className="font-tabular text-[11px] opacity-80">
                                {resolved.score}%
                              </span>
                            </span>
                            {resolved.ratingOutOfFive !== undefined && (
                              <span className="text-[10px] font-bold font-tabular text-[#547166]">
                                {resolved.ratingOutOfFive}/5
                              </span>
                            )}
                          </div>
                          <div className={`h-1.5 w-full rounded-full overflow-hidden ${trackTone}`}>
                            <div
                              className={`h-full rounded-full ${fillTone}`}
                              style={{ width: `${resolved.score}%` }}
                            />
                          </div>
                        </td>
                      );
                    }
                    return (
                      <td key={col.key} className="border px-3 py-3 text-center text-[#94A3B8]">
                        —
                      </td>
                    );
                  })}
                  <td className="border px-2 py-3">
                    <div className="flex items-center justify-center gap-1">
                      {ev.status === 'active' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onEditRecord(ev)}
                            title="تعديل التقييم"
                            aria-label={`تعديل تقييم ${ev.facultyName}`}
                            className="p-1.5 rounded-lg text-[#065F46] hover:bg-[#ECFDF5] transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onArchiveRecord(ev.id)}
                            title="اعتماد وإغلاق السجل"
                            aria-label={`اعتماد سجل ${ev.facultyName}`}
                            className="p-1.5 rounded-lg text-[#9A7520] hover:bg-[#FCF8EC] transition-colors cursor-pointer"
                          >
                            <Lock className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <span
                          title="سجل معتمد ومؤرشف"
                          className="p-1.5 text-[#9A7520] opacity-75"
                        >
                          <Lock className="w-3.5 h-3.5" />
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => void onDeleteRecord(ev.id)}
                        title="حذف السجل"
                        aria-label={`حذف سجل ${ev.facultyName}`}
                        className="p-1.5 rounded-lg text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <TableColumnsCustomizerModal
        open={customizerOpen}
        initialScope="academic"
        surveyCriteria={surveyCriteria}
        onClose={() => setCustomizerOpen(false)}
        onSaved={(next) => {
          setColumnsPrefs(next);
          onNotify('تم حفظ وتطبيق خانات جدول الدكاترة والمعيدين بنجاح.');
        }}
      />
    </div>
  );
});
