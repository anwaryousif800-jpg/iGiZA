import { memo, useEffect, useMemo, useState } from 'react';
import {
  ClipboardList,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  Grid3X3,
  Lock,
  PhoneCall,
  Plus,
  Printer,
  Search,
  SlidersHorizontal,
  Star,
  TableProperties,
  Trash2,
  TrendingUp,
  Award,
} from 'lucide-react';
import {
  buildPerformanceMatrix,
  computePerformanceGrade,
  GENERAL_TOPIC_CATEGORY,
  getSourceLabel,
  GRADE_OPTIONS,
  type GeneralSurveyTopicItem,
  type PerformanceEvaluation,
  type PerformanceGrade,
} from '../types/quality';
import {
  exportGeneralTopicsCsvUtf8,
  exportGeneralTopicsWorkbookXlsx,
  exportGeneralTopicsWordDoc,
} from '../lib/excelExport';
import { extractGeneralTopicRatingOutOfFive } from '../lib/surveyCallEngine';
import {
  loadTableColumnsPreferences,
  TABLE_COLUMNS_CHANGED_EVENT,
  type ReportTableScope,
  type TableColumnsPreferences,
} from '../lib/tableColumnsConfig';
import { GlassIcon } from './GlassIcon';
import { TableColumnsCustomizerModal } from './TableColumnsCustomizerModal';

interface GeneralTopicsTableViewProps {
  evaluations: PerformanceEvaluation[];
  configuredTopics?: GeneralSurveyTopicItem[];
  loading: boolean;
  onStartGeneralCall: () => void;
  onAddManual: () => void;
  onEditRecord: (record: PerformanceEvaluation) => void;
  onArchiveRecord: (id: string) => Promise<void>;
  onDeleteRecord: (id: string) => Promise<void>;
  onPrintReport: (
    records: PerformanceEvaluation[],
    filterDesc: string,
    scope?: ReportTableScope
  ) => void;
  onNotify: (message: string) => void;
}

export const GeneralTopicsTableView = memo(function GeneralTopicsTableView({
  evaluations,
  configuredTopics = [],
  loading,
  onStartGeneralCall,
  onAddManual,
  onEditRecord,
  onArchiveRecord,
  onDeleteRecord,
  onPrintReport,
  onNotify,
}: GeneralTopicsTableViewProps) {
  const [viewMode, setViewMode] = useState<'matrix' | 'detailed'>('matrix');
  const [searchQuery, setSearchQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<string>('all');
  const [gradeFilter, setGradeFilter] = useState<'all' | PerformanceGrade>('all');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [columnsPrefs, setColumnsPrefs] = useState<TableColumnsPreferences>(() =>
    loadTableColumnsPreferences()
  );

  useEffect(() => {
    const onChanged = () => setColumnsPrefs(loadTableColumnsPreferences());
    window.addEventListener(TABLE_COLUMNS_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(TABLE_COLUMNS_CHANGED_EVENT, onChanged);
  }, []);

  const generalVisibleColumns = useMemo(
    () => columnsPrefs.general.columns.filter((c) => c.visible),
    [columnsPrefs.general.columns]
  );

  const generalEvaluations = useMemo(
    () => evaluations.filter((ev) => ev.academicCategory === GENERAL_TOPIC_CATEGORY),
    [evaluations]
  );

  const groupOptions = useMemo(() => {
    const set = new Set<string>();
    for (const ev of generalEvaluations) {
      if (ev.department.trim()) set.add(ev.department.trim());
    }
    for (const t of configuredTopics) {
      if (t.groupName.trim()) set.add(t.groupName.trim());
    }
    return Array.from(set);
  }, [generalEvaluations, configuredTopics]);

  const filteredEvaluations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return generalEvaluations.filter((ev) => {
      if (groupFilter !== 'all' && (ev.department || 'تقييمات عامة') !== groupFilter) return false;
      if (gradeFilter !== 'all' && ev.performanceGrade !== gradeFilter) return false;
      if (q) {
        const hay =
          `${ev.facultyName} ${ev.department} ${ev.courseName} ${ev.notes} ${ev.evaluationDate}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [generalEvaluations, groupFilter, gradeFilter, searchQuery]);

  const { dates: matrixDates, rows: matrixRows } = useMemo(
    () => buildPerformanceMatrix(filteredEvaluations),
    [filteredEvaluations]
  );

  // Per-topic 1-to-5 star stats & summary KPIs
  const summaryStats = useMemo(() => {
    const totalRecords = filteredEvaluations.length;
    const uniqueTopicsCount = matrixRows.length;
    if (totalRecords === 0) {
      return {
        totalRecords: 0,
        uniqueTopicsCount: 0,
        avgPercent: 0,
        avgStars: 0,
        overallGrade: '—' as string,
        topTopic: null as { name: string; avgPercent: number; avgStars: number } | null,
        lowestTopic: null as { name: string; avgPercent: number; avgStars: number } | null,
      };
    }

    const avgPercent = Math.round(
      filteredEvaluations.reduce((s, e) => s + e.performanceScore, 0) / totalRecords
    );
    const avgStars = Number(
      (
        filteredEvaluations.reduce(
          (s, e) => s + extractGeneralTopicRatingOutOfFive(e.notes, e.performanceScore),
          0
        ) / totalRecords
      ).toFixed(1)
    );

    const ranked = matrixRows
      .map((row) => {
        const recs = filteredEvaluations.filter(
          (e) => e.facultyName === row.facultyName && e.department === row.department
        );
        const stars =
          recs.length > 0
            ? Number(
                (
                  recs.reduce(
                    (s, e) => s + extractGeneralTopicRatingOutOfFive(e.notes, e.performanceScore),
                    0
                  ) / recs.length
                ).toFixed(1)
              )
            : 0;
        return { name: row.facultyName, avgPercent: row.avgPerformance, avgStars: stars };
      })
      .sort((a, b) => b.avgPercent - a.avgPercent);

    return {
      totalRecords,
      uniqueTopicsCount,
      avgPercent,
      avgStars,
      overallGrade: computePerformanceGrade(avgPercent),
      topTopic: ranked[0] ?? null,
      lowestTopic: ranked.length > 1 ? ranked[ranked.length - 1] : null,
    };
  }, [filteredEvaluations, matrixRows]);

  const filterDescription = useMemo(() => {
    const parts = ['جدول التقييمات الأخرى (غير الدكاترة والمعيدين)'];
    if (groupFilter !== 'all') parts.push(`مجموعة: ${groupFilter}`);
    if (gradeFilter !== 'all') parts.push(`تقدير: ${gradeFilter}`);
    return parts.join(' · ');
  }, [groupFilter, gradeFilter]);

  const handleExportXlsx = () => {
    if (filteredEvaluations.length === 0) {
      onNotify('لا توجد تقييمات أخرى لتصديرها حالياً.');
      return;
    }
    exportGeneralTopicsWorkbookXlsx(filteredEvaluations);
    onNotify('تم تحميل جدول التقييمات الأخرى بصيغة إكسيل (.xlsx) بنجاح.');
  };

  const handleExportCsv = () => {
    if (filteredEvaluations.length === 0) {
      onNotify('لا توجد تقييمات أخرى لتصديرها حالياً.');
      return;
    }
    exportGeneralTopicsCsvUtf8(filteredEvaluations, viewMode);
    onNotify('تم تحميل ملف CSV بترميز عربي لجدول التقييمات الأخرى.');
  };

  const handleExportWord = () => {
    if (filteredEvaluations.length === 0) {
      onNotify('لا توجد تقييمات أخرى لتصديرها حالياً.');
      return;
    }
    exportGeneralTopicsWordDoc(
      filteredEvaluations,
      viewMode,
      filterDescription,
      columnsPrefs.general
    );
    onNotify('تم تحميل تقرير التقييمات الأخرى بصيغة وورد (Word .doc) بنجاح.');
  };

  const getScoreColor = (score: number) => {
    if (score >= 90) return 'text-[#065F46]';
    if (score >= 80) return 'text-[#047857]';
    if (score >= 70) return 'text-[#9A7520]';
    return 'text-[#B91C1C]';
  };

  const getGradeBadgeClass = (grade: PerformanceGrade) => {
    switch (grade) {
      case 'ممتاز':
        return 'bg-[#ECFDF5] text-[#065F46] border-[#047857]/25';
      case 'جيد جداً':
        return 'bg-[#F0FDF4] text-[#047857] border-[#10B981]/25';
      case 'جيد':
        return 'bg-[#FCF8EC] text-[#856114] border-[#C8A24A]/40';
      case 'مقبول':
        return 'bg-[#FFFBEB] text-[#92400E] border-[#F59E0B]/35';
      default:
        return 'bg-[#FEF2F2] text-[#991B1B] border-[#DC2626]/25';
    }
  };

  return (
    <div className="space-y-5">
      {/* Mini KPI Summary Strip Specific to Non-Doctor General Topics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="glass-panel rounded-[20px] p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#4C6A5F] truncate">البنود المقيّمة</p>
            <p className="text-2xl font-extrabold font-tabular text-[#064E3B] mt-0.5">
              {summaryStats.uniqueTopicsCount}
            </p>
            <p className="text-[11px] text-[#5F7B70] mt-0.5 truncate">
              من أصل {configuredTopics.length} بند مُعدّ
            </p>
          </div>
          <GlassIcon variant="emerald-mist" size="sm">
            <ClipboardList className="w-4 h-4" />
          </GlassIcon>
        </div>

        <div className="glass-panel rounded-[20px] p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#4C6A5F] truncate">إجمالي التقييمات</p>
            <p className="text-2xl font-extrabold font-tabular text-[#064E3B] mt-0.5">
              {summaryStats.totalRecords}
            </p>
            <p className="text-[11px] text-[#5F7B70] mt-0.5 truncate">سجل غير الدكاترة</p>
          </div>
          <GlassIcon variant="crystal" size="sm">
            <TableProperties className="w-4 h-4" />
          </GlassIcon>
        </div>

        <div className="glass-panel rounded-[20px] p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#4C6A5F] truncate">متوسط التقييم العام</p>
            <div className="flex items-center gap-1.5 mt-0.5">
              <p className="text-2xl font-extrabold font-tabular text-[#9A7520]">
                {summaryStats.totalRecords > 0 ? `${summaryStats.avgStars}/5` : '—'}
              </p>
              {summaryStats.totalRecords > 0 && (
                <Star className="w-4 h-4 fill-[#D4AF4A] text-[#D4AF4A] shrink-0" />
              )}
            </div>
            <p className="text-[11px] text-[#5F7B70] mt-0.5 font-tabular truncate">
              {summaryStats.totalRecords > 0
                ? `${summaryStats.avgPercent}% · ${summaryStats.overallGrade}`
                : 'بانتظار تقييم'}
            </p>
          </div>
          <GlassIcon variant="gold-mist" size="sm">
            <Award className="w-4 h-4" />
          </GlassIcon>
        </div>

        <div className="glass-panel rounded-[20px] p-4 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold text-[#4C6A5F] truncate">أعلى بند تقييماً</p>
            <p className="text-sm sm:text-base font-extrabold text-[#065F46] mt-1 truncate">
              {summaryStats.topTopic ? summaryStats.topTopic.name : '—'}
            </p>
            <p className="text-[11px] text-[#5F7B70] mt-0.5 font-tabular truncate">
              {summaryStats.topTopic
                ? `${summaryStats.topTopic.avgStars}/5 (${summaryStats.topTopic.avgPercent}%)`
                : 'ابدأ مكالمة التقييم العام'}
            </p>
          </div>
          <GlassIcon variant="emerald-mist" size="sm">
            <TrendingUp className="w-4 h-4" />
          </GlassIcon>
        </div>
      </div>

      {/* Main Frosted Glass Table Card */}
      <div className="glass-panel rounded-[26px] overflow-hidden">
        {/* Top Action & Export Toolbar */}
        <div className="px-6 py-5 border-b border-[#065F46]/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-gradient-to-l from-[#ECFDF5]/55 via-white/40 to-[#FCF8EC]/60">
          <div className="flex items-center gap-3.5">
            <GlassIcon variant="gold-mist" size="md">
              <ClipboardList className="w-5 h-5" />
            </GlassIcon>
            <div>
              <h2 className="text-lg font-extrabold text-[#064E3B]">
                جدول التقييمات الأخرى (غير الدكاترة والمعيدين)
              </h2>
              <p className="text-xs text-[#4C6A5F] mt-0.5">
                جدول مستقل للمقررات والمعامل والخدمات وأي بنود تضيفها ·{' '}
                <span className="font-tabular font-extrabold text-[#065F46]">
                  {filteredEvaluations.length}
                </span>{' '}
                سجل تقييم
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onStartGeneralCall}
              className="btn-gold-glass inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <PhoneCall className="w-4 h-4 text-[#042F24]" />
              <span>ابدأ مكالمة التقييم العام</span>
            </button>

            <button
              type="button"
              onClick={handleExportXlsx}
              disabled={filteredEvaluations.length === 0}
              className="btn-frost-glass inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-extrabold text-[#064E3B] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#047857]" />
              <span>إكسيل (.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredEvaluations.length === 0}
              className="btn-frost-glass inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold text-[#856114] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#9A7520]" />
              <span>CSV</span>
            </button>

            <button
              type="button"
              onClick={handleExportWord}
              disabled={filteredEvaluations.length === 0}
              className="btn-frost-glass inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold text-[#064E3B] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-[#047857]" />
              <span>وورد (.doc)</span>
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
              onClick={() => onPrintReport(filteredEvaluations, filterDescription, 'general')}
              disabled={filteredEvaluations.length === 0}
              className="btn-frost-glass inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-4 h-4 text-[#065F46]" />
              <span>طباعة التقييمات الأخرى</span>
            </button>

            <button
              type="button"
              onClick={onAddManual}
              className="btn-emerald-glass inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#F3DC9B]" />
              <span>تقييم يدوي</span>
            </button>
          </div>
        </div>

        {/* Filter & View Switcher Strip */}
        <div className="px-6 py-4 border-b border-[#065F46]/10 bg-white/45 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="inline-flex items-center p-1 bg-[#065F46]/6 rounded-xl border border-[#065F46]/10 self-start">
            <button
              type="button"
              onClick={() => setViewMode('matrix')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                viewMode === 'matrix'
                  ? 'bg-white text-[#064E3B] shadow-xs'
                  : 'text-[#4C6A5F] hover:text-[#064E3B]'
              }`}
            >
              <Grid3X3 className="w-3.5 h-3.5" />
              <span>ملخص ومصفوفة حسب البند</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('detailed')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                viewMode === 'detailed'
                  ? 'bg-white text-[#064E3B] shadow-xs'
                  : 'text-[#4C6A5F] hover:text-[#064E3B]'
              }`}
            >
              <TableProperties className="w-3.5 h-3.5" />
              <span>السجل التفصيلي</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 flex-1 xl:justify-end">
            <div className="relative min-w-[210px] flex-1 sm:flex-initial">
              <Search className="w-4 h-4 text-[#547166] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث بالبند، المجموعة، السؤال، أو التاريخ..."
                className="glass-input w-full pr-9 pl-3 py-2 rounded-xl text-xs text-[#06281F]"
              />
            </div>

            {groupOptions.length > 0 && (
              <select
                aria-label="تصفية حسب المجموعة"
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                className="glass-input px-3 py-2 rounded-xl text-xs font-medium text-[#06281F]"
              >
                <option value="all">كل المجموعات</option>
                {groupOptions.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            )}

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

        {/* Content */}
        {loading ? (
          <div className="p-10 text-center text-sm text-[#4C6A5F] font-semibold">
            جارٍ تحميل جدول التقييمات الأخرى...
          </div>
        ) : filteredEvaluations.length === 0 ? (
          <div className="p-8 sm:p-12 text-center space-y-4">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-[#ECFDF5] border border-[#047857]/20 flex items-center justify-center text-[#065F46]">
              <ClipboardList className="w-7 h-7" />
            </div>
            <div className="max-w-md mx-auto space-y-1.5">
              <h3 className="text-base font-extrabold text-[#064E3B]">
                {generalEvaluations.length === 0
                  ? 'لم يتم تسجيل أي تقييمات أخرى (غير الدكاترة) بعد'
                  : 'لا توجد نتائج مطابقة للبحث أو التصفية'}
              </h3>
              <p className="text-xs text-[#4C6A5F] leading-relaxed">
                {generalEvaluations.length === 0
                  ? 'ابدأ «مكالمة تقييمات أخرى» وأضف أي أسئلة تريدها (مثل: ما رأيك في المقرر الدراسي؟ ما رأيك في المعامل؟)، وكل إجابة بتتحفظ هنا تلقائياً في جدول مستقل.'
                  : 'جرّب تغيير كلمة البحث أو إعادة ضبط الفلاتر لعرض جميع التقييمات.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={onStartGeneralCall}
                className="btn-gold-glass inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer"
              >
                <PhoneCall className="w-4 h-4 text-[#042F24]" />
                <span>ابدأ مكالمة التقييم العام الآن</span>
              </button>
              <button
                type="button"
                onClick={onAddManual}
                className="btn-emerald-glass inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4 text-[#F3DC9B]" />
                <span>إضافة تقييم يدوي</span>
              </button>
            </div>
          </div>
        ) : viewMode === 'matrix' ? (
          /* SUMMARY & MATRIX TABLE BY GENERAL TOPIC */
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[#064E3B] text-white">
                  <th className="px-3 py-3 text-center font-bold w-10">#</th>
                  <th className="px-4 py-3 text-right font-bold min-w-[180px]">
                    البند / المحور المقيّم
                  </th>
                  <th className="px-3 py-3 text-right font-bold min-w-[130px]">المجموعة</th>
                  {matrixDates.map((d) => (
                    <th
                      key={d}
                      className="px-3 py-3 text-center font-bold font-tabular whitespace-nowrap min-w-[110px]"
                    >
                      {d}
                    </th>
                  ))}
                  <th className="px-3 py-3 text-center font-bold whitespace-nowrap">
                    عدد التقييمات
                  </th>
                  <th className="px-3 py-3 text-center font-bold whitespace-nowrap">متوسط من 5</th>
                  <th className="px-3 py-3 text-center font-bold whitespace-nowrap">متوسط %</th>
                  <th className="px-3 py-3 text-center font-bold whitespace-nowrap">التقدير العام</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#065F46]/10 bg-white/80">
                {matrixRows.map((row, idx) => {
                  const topicRecords = filteredEvaluations.filter(
                    (e) => e.facultyName === row.facultyName && e.department === row.department
                  );
                  const avgStars =
                    topicRecords.length > 0
                      ? Number(
                          (
                            topicRecords.reduce(
                              (s, e) =>
                                s + extractGeneralTopicRatingOutOfFive(e.notes, e.performanceScore),
                              0
                            ) / topicRecords.length
                          ).toFixed(1)
                        )
                      : 0;

                  return (
                    <tr
                      key={`${row.facultyName}_${row.department}_${idx}`}
                      className="hover:bg-[#ECFDF5]/45 transition-colors"
                    >
                      <td className="px-3 py-3 text-center font-tabular text-[#547166] font-bold">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3 font-extrabold text-[#064E3B]">
                        {row.facultyName}
                      </td>
                      <td className="px-3 py-3 text-[#4C6A5F] font-semibold">
                        {row.department || 'تقييمات عامة'}
                      </td>
                      {matrixDates.map((d) => {
                        const cell = row.scoresByDate[d];
                        if (!cell) {
                          return (
                            <td key={d} className="px-3 py-3 text-center text-[#94A3B8]">
                              —
                            </td>
                          );
                        }
                        const dayRec = topicRecords.find((e) => e.evaluationDate === d);
                        const dayStars = dayRec
                          ? extractGeneralTopicRatingOutOfFive(dayRec.notes, cell.performanceScore)
                          : extractGeneralTopicRatingOutOfFive('', cell.performanceScore);
                        return (
                          <td key={d} className="px-3 py-3 text-center font-tabular">
                            <div className="inline-flex flex-col items-center">
                              <span className="inline-flex items-center gap-0.5 font-extrabold text-[#856114]">
                                {dayStars}/5
                                <Star className="w-3 h-3 fill-[#D4AF4A] text-[#D4AF4A]" />
                              </span>
                              <span className={`text-[11px] font-bold ${getScoreColor(cell.performanceScore)}`}>
                                {cell.performanceScore}%
                              </span>
                            </div>
                          </td>
                        );
                      })}
                      <td className="px-3 py-3 text-center font-tabular font-extrabold text-[#064E3B]">
                        {row.totalEvaluations}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#FCF8EC] border border-[#C8A24A]/45 font-tabular font-extrabold text-[#856114]">
                          {avgStars} / 5
                          <Star className="w-3 h-3 fill-[#D4AF4A] text-[#D4AF4A]" />
                        </span>
                      </td>
                      <td
                        className={`px-3 py-3 text-center font-tabular font-extrabold ${getScoreColor(row.avgPerformance)}`}
                      >
                        {row.avgPerformance}%
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span
                          className={`inline-block px-2.5 py-1 rounded-xl border text-[11px] font-extrabold whitespace-nowrap ${getGradeBadgeClass(row.overallGrade)}`}
                        >
                          {row.overallGrade}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          /* DETAILED LEDGER TABLE FOR GENERAL TOPICS (User-Customizable Columns) */
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[#064E3B] text-white">
                  <th className="px-3 py-3 text-center font-bold w-10">#</th>
                  {generalVisibleColumns.map((col) => (
                    <th
                      key={col.key}
                      className={`px-3 py-3 font-bold ${
                        col.align === 'right' ? 'text-right' : 'text-center whitespace-nowrap'
                      } ${
                        col.key === 'topic'
                          ? 'min-w-[160px]'
                          : col.key === 'notes'
                            ? 'min-w-[190px]'
                            : ''
                      }`}
                    >
                      {col.label}
                    </th>
                  ))}
                  <th className="px-3 py-3 text-center font-bold whitespace-nowrap">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#065F46]/10 bg-white/80">
                {filteredEvaluations.map((ev, idx) => {
                  const stars = extractGeneralTopicRatingOutOfFive(ev.notes, ev.performanceScore);
                  const isArchived = ev.status === 'archived';
                  const confirmingDelete = pendingDeleteId === ev.id;
                  return (
                    <tr
                      key={ev.id}
                      className={`hover:bg-[#ECFDF5]/45 transition-colors ${isArchived ? 'bg-[#F8FAFC]' : ''}`}
                    >
                      <td className="px-3 py-3 text-center font-tabular text-[#547166] font-bold">
                        {idx + 1}
                      </td>
                      {generalVisibleColumns.map((col) => {
                        if (col.key === 'topic') {
                          return (
                            <td key={col.key} className="px-3.5 py-3">
                              <div className="font-extrabold text-[#064E3B]">{ev.facultyName}</div>
                              <div className="text-[10px] text-[#5F7B70] mt-0.5">
                                {getSourceLabel(ev.source)}
                                {isArchived ? ' · معتمد ومؤرشف' : ''}
                              </div>
                            </td>
                          );
                        }
                        if (col.key === 'group') {
                          return (
                            <td key={col.key} className="px-3 py-3 text-[#4C6A5F] font-semibold">
                              {ev.department || 'تقييمات عامة'}
                            </td>
                          );
                        }
                        if (col.key === 'session') {
                          return (
                            <td key={col.key} className="px-3 py-3 text-[#183A2F] leading-relaxed">
                              {ev.courseName || '—'}
                            </td>
                          );
                        }
                        if (col.key === 'date') {
                          return (
                            <td
                              key={col.key}
                              className="px-3 py-3 text-center font-tabular text-[#3E5C51] whitespace-nowrap"
                            >
                              {ev.evaluationDate}
                            </td>
                          );
                        }
                        if (col.key === 'rating5') {
                          return (
                            <td key={col.key} className="px-3 py-3 text-center">
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#FCF8EC] border border-[#C8A24A]/45 font-tabular font-extrabold text-[#856114]">
                                {stars} / 5
                                <Star className="w-3 h-3 fill-[#D4AF4A] text-[#D4AF4A]" />
                              </span>
                            </td>
                          );
                        }
                        if (col.key === 'percent') {
                          return (
                            <td
                              key={col.key}
                              className={`px-3 py-3 text-center font-tabular font-extrabold ${getScoreColor(ev.performanceScore)}`}
                            >
                              {ev.performanceScore}%
                            </td>
                          );
                        }
                        if (col.key === 'grade') {
                          return (
                            <td key={col.key} className="px-3 py-3 text-center">
                              <span
                                className={`inline-block px-2.5 py-1 rounded-xl border text-[11px] font-extrabold whitespace-nowrap ${getGradeBadgeClass(ev.performanceGrade)}`}
                              >
                                {ev.performanceGrade}
                              </span>
                            </td>
                          );
                        }
                        if (col.key === 'notes') {
                          return (
                            <td
                              key={col.key}
                              className="px-3 py-3 text-[#3E5C51] leading-relaxed max-w-xs"
                            >
                              {ev.notes || '—'}
                            </td>
                          );
                        }
                        return (
                          <td key={col.key} className="px-3 py-3 text-center text-[#94A3B8]">
                            —
                          </td>
                        );
                      })}
                      <td className="px-3 py-3 text-center">
                        {confirmingDelete ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setPendingDeleteId(null);
                                void onDeleteRecord(ev.id);
                              }}
                              className="px-2 py-1 rounded-lg bg-[#DC2626] text-white text-[10px] font-extrabold cursor-pointer"
                            >
                              تأكيد الحذف
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteId(null)}
                              className="px-2 py-1 rounded-lg bg-[#E5E7EB] text-[#374151] text-[10px] font-bold cursor-pointer"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isArchived}
                              onClick={() => onEditRecord(ev)}
                              title="تعديل التقييم"
                              aria-label="تعديل التقييم"
                              className="p-1.5 rounded-lg text-[#065F46] hover:bg-[#ECFDF5] disabled:opacity-35 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isArchived}
                              onClick={() => void onArchiveRecord(ev.id)}
                              title="اعتماد وإغلاق نهائي"
                              aria-label="اعتماد وإغلاق نهائي"
                              className="p-1.5 rounded-lg text-[#9A7520] hover:bg-[#FCF8EC] disabled:opacity-35 cursor-pointer"
                            >
                              <Lock className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteId(ev.id)}
                              title="حذف السجل"
                              aria-label="حذف السجل"
                              className="p-1.5 rounded-lg text-[#B91C1C] hover:bg-[#FEE2E2] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <TableColumnsCustomizerModal
        open={customizerOpen}
        initialScope="general"
        surveyCriteria={[]}
        onClose={() => setCustomizerOpen(false)}
        onSaved={(next) => {
          setColumnsPrefs(next);
          onNotify('تم حفظ وتطبيق خانات جدول التقييمات الأخرى بنجاح.');
        }}
      />
    </div>
  );
});
