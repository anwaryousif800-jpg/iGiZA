import { useState } from 'react';
import {
  Award,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  FileText,
  Printer,
  TrendingDown,
  TrendingUp,
  Minus,
  UserCheck,
  Volume2,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { getCategoryLabel, type PerformanceEvaluation } from '../types/quality';
import {
  exportIndividualPersonExcel,
  exportIndividualPersonWord,
  type IndividualPersonReport,
} from '../lib/personReportEngine';
import { GlassIcon } from './GlassIcon';

interface IndividualPersonReportCardsProps {
  reports: IndividualPersonReport[];
  isPlayingAudio: boolean;
  onSpeakSummary: (text: string) => void;
  onPrintPersonReport?: (records: PerformanceEvaluation[], filterDesc: string) => void;
}

export function IndividualPersonReportCards({
  reports,
  isPlayingAudio,
  onSpeakSummary,
  onPrintPersonReport,
}: IndividualPersonReportCardsProps) {
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    if (reports.length <= 2) {
      for (const r of reports) initial[r.facultyKey] = true;
    }
    return initial;
  });

  if (reports.length === 0) return null;

  const toggleHistory = (key: string) => {
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <UserCheck className="w-4 h-4 text-[#065F46] shrink-0" />
          <h4 className="text-sm font-extrabold text-[#064E3B]">
            التقارير المفصلة الفردية ({reports.length}{' '}
            {reports.length === 1 ? 'شخص' : 'أشخاص — كل شخص على حدة'})
          </h4>
        </div>
        <span className="text-[11px] font-semibold text-[#547166]">
          يمكن طباعة أو تصدير إكسيل لكل شخص بشكل مستقل
        </span>
      </div>

      {reports.map((report, index) => {
        const isHistoryOpen = Boolean(expandedKeys[report.facultyKey]);
        return (
          <article
            key={report.facultyKey}
            className="rounded-[22px] border border-[#065F46]/16 bg-white shadow-[0_8px_22px_-12px_rgba(6,78,59,0.14)] overflow-hidden"
          >
            {/* Individual Report Header */}
            <div className="px-4 sm:px-5 py-4 bg-gradient-to-l from-[#ECFDF5]/85 via-white to-[#FCF8EC]/80 border-b border-[#065F46]/12 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <GlassIcon variant="emerald-mist" size="sm">
                  <span className="text-xs font-extrabold font-tabular text-[#064E3B]">
                    {index + 1}
                  </span>
                </GlassIcon>
                <div className="min-w-0">
                  <h5 className="text-base font-extrabold text-[#064E3B] leading-snug">
                    {report.facultyName}
                  </h5>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#4C6A5F] mt-1">
                    <span className="font-bold text-[#065F46]">
                      {getCategoryLabel(report.academicCategory)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{report.departments.join('، ') || 'العلوم الإدارية'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-tabular font-semibold">
                      {report.totalEvaluations}{' '}
                      {report.totalEvaluations === 1 ? 'تقييم' : 'تقييمات'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Per-Person Independent Export & Print Controls */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isPlayingAudio}
                  onClick={() => onSpeakSummary(report.spokenSummary)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#065F46]/18 text-[#064E3B] hover:bg-[#ECFDF5] text-xs font-bold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-55"
                >
                  <Volume2 className="w-3.5 h-3.5 text-[#9A7520]" />
                  <span>استماع</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportIndividualPersonExcel(report)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#ECFDF5] border border-[#047857]/25 text-[#064E3B] hover:bg-[#D1FAE5] text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#047857]" />
                  <span>إكسيل</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportIndividualPersonWord(report)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FCF8EC] border border-[#C8A24A]/35 text-[#6E4F0E] hover:bg-[#FEF3C7] text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-[#9A7520]" />
                  <span>وورد</span>
                </button>
                {onPrintPersonReport && (
                  <button
                    type="button"
                    onClick={() =>
                      onPrintPersonReport(
                        report.records,
                        `التقرير التفصيلي الفردي — ${report.facultyName}`
                      )
                    }
                    className="btn-gold-glass inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 text-[#042F24]" />
                    <span>طباعة التقرير</span>
                  </button>
                )}
              </div>
            </div>

            {/* Body */}
            <div className="p-4 sm:p-5 space-y-4">
              {/* Metadata line (clean unboxed text) */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#4C6A5F]">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#9A7520]" />
                  <span>
                    الفترة:{' '}
                    <strong className="font-tabular text-[#06281F]">
                      {report.firstDate === report.latestDate
                        ? report.latestDate
                        : `${report.firstDate} ← ${report.latestDate}`}
                    </strong>
                  </span>
                </span>
                {report.courses.length > 0 && (
                  <span className="inline-flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-[#047857]" />
                    <span>
                      المقررات:{' '}
                      <strong className="text-[#06281F]">{report.courses.join('، ')}</strong>
                    </span>
                  </span>
                )}
                {report.trend !== 'single' && (
                  <span className="inline-flex items-center gap-1 font-bold">
                    {report.trend === 'improving' ? (
                      <>
                        <TrendingUp className="w-3.5 h-3.5 text-[#047857]" />
                        <span className="text-[#047857] font-tabular">
                          اتجاه الأداء: تحسّن (+{report.trendDelta}%)
                        </span>
                      </>
                    ) : report.trend === 'declining' ? (
                      <>
                        <TrendingDown className="w-3.5 h-3.5 text-[#B91C1C]" />
                        <span className="text-[#B91C1C] font-tabular">
                          اتجاه الأداء: تراجع ({report.trendDelta}%)
                        </span>
                      </>
                    ) : (
                      <>
                        <Minus className="w-3.5 h-3.5 text-[#9A7520]" />
                        <span className="text-[#9A7520]">اتجاه الأداء: مستقر</span>
                      </>
                    )}
                  </span>
                )}
              </div>

              {/* 4 Separate Metric Averages */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                <div className="rounded-2xl bg-[#F8FCFA] border border-[#065F46]/12 p-3">
                  <p className="text-[11px] font-semibold text-[#4C6A5F]">الأداء في العمل</p>
                  <p
                    className={`text-xl font-extrabold font-tabular mt-1 ${
                      report.avgPerformance < 60 ? 'text-[#B91C1C]' : 'text-[#064E3B]'
                    }`}
                  >
                    {report.avgPerformance}%
                  </p>
                  <p className="text-[11px] font-bold text-[#547166] mt-0.5">
                    {report.overallGrade}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#FCF8EC]/70 border border-[#C8A24A]/22 p-3">
                  <p className="text-[11px] font-semibold text-[#4C6A5F]">رضا الطلاب والتعامل</p>
                  <p
                    className={`text-xl font-extrabold font-tabular mt-1 ${
                      report.avgSatisfaction < 60 ? 'text-[#B91C1C]' : 'text-[#9A7520]'
                    }`}
                  >
                    {report.avgSatisfaction}%
                  </p>
                  <p className="text-[11px] font-bold text-[#547166] mt-0.5">
                    {report.satisfactionGrade}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#F8FCFA] border border-[#065F46]/12 p-3">
                  <p className="text-[11px] font-semibold text-[#4C6A5F]">جودة المحاضرات</p>
                  <p
                    className={`text-xl font-extrabold font-tabular mt-1 ${
                      report.avgQuality < 60 ? 'text-[#B91C1C]' : 'text-[#047857]'
                    }`}
                  >
                    {report.avgQuality}%
                  </p>
                  <p className="text-[11px] font-bold text-[#547166] mt-0.5">
                    {report.qualityGrade}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#F8FCFA] border border-[#065F46]/12 p-3">
                  <p className="text-[11px] font-semibold text-[#4C6A5F]">الالتزام والانضباط</p>
                  <p
                    className={`text-xl font-extrabold font-tabular mt-1 ${
                      report.avgCommitment < 60 ? 'text-[#B91C1C]' : 'text-[#065F46]'
                    }`}
                  >
                    {report.avgCommitment}%
                  </p>
                  <p className="text-[11px] font-bold text-[#547166] mt-0.5">
                    {report.commitmentGrade}
                  </p>
                </div>
              </div>

              {/* Strengths, Improvement Areas, and Institutional Recommendation */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="rounded-2xl bg-[#ECFDF5]/60 border border-[#047857]/15 p-3.5 space-y-1.5">
                  <p className="font-extrabold text-[#065F46] flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>نقاط القوة</span>
                  </p>
                  <ul className="space-y-1 text-[#183A2F] leading-relaxed">
                    {report.strengths.map((s, i) => (
                      <li key={i}>• {s}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-2xl bg-[#FEF9E7]/75 border border-[#C8A24A]/25 p-3.5 space-y-1.5">
                  <p className="font-extrabold text-[#9A7520] flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>ملاحظات المتابعة والتحسين</span>
                  </p>
                  {report.improvementAreas.length > 0 ? (
                    <ul className="space-y-1 text-[#3E351A] leading-relaxed">
                      {report.improvementAreas.map((a, i) => (
                        <li key={i}>• {a}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-[#3E5C51] leading-relaxed">
                      لا توجد مؤشرات سلبية حالياً — الأداء متوازن وإيجابي.
                    </p>
                  )}
                </div>
              </div>

              <div className="rounded-2xl bg-[#F4FAF7] border border-[#065F46]/12 px-4 py-3 flex items-start gap-2.5 text-xs">
                <Award className="w-4 h-4 text-[#9A7520] shrink-0 mt-0.5" />
                <div>
                  <span className="font-extrabold text-[#064E3B]">توصية وحدة الجودة: </span>
                  <span className="text-[#183A2F] leading-relaxed">{report.recommendation}</span>
                </div>
              </div>

              {/* Chronological History Toggle & Table */}
              <div>
                <button
                  type="button"
                  onClick={() => toggleHistory(report.facultyKey)}
                  className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#065F46] hover:text-[#042F24] cursor-pointer"
                >
                  {isHistoryOpen ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                  <span>
                    {isHistoryOpen
                      ? 'إخفاء سجل التقييمات التفصيلي'
                      : `عرض سجل التقييمات التفصيلي (${report.records.length})`}
                  </span>
                </button>

                {isHistoryOpen && (
                  <div className="mt-2.5 overflow-x-auto border border-[#065F46]/12 rounded-2xl">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-[#064E3B] text-white">
                          <th className="px-3 py-2 text-right font-semibold whitespace-nowrap">
                            التاريخ
                          </th>
                          <th className="px-3 py-2 text-right font-semibold whitespace-nowrap">
                            المقرر
                          </th>
                          <th className="px-2.5 py-2 text-center font-semibold whitespace-nowrap">
                            العمل
                          </th>
                          <th className="px-2.5 py-2 text-center font-semibold whitespace-nowrap">
                            الطلاب
                          </th>
                          <th className="px-2.5 py-2 text-center font-semibold whitespace-nowrap">
                            المحاضرات
                          </th>
                          <th className="px-2.5 py-2 text-center font-semibold whitespace-nowrap">
                            التقدير
                          </th>
                          <th className="px-3 py-2 text-right font-semibold">الملاحظات</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#065F46]/10 bg-white">
                        {report.records.map((rec) => (
                          <tr key={rec.id} className="hover:bg-[#ECFDF5]/35">
                            <td className="px-3 py-2 font-tabular text-[#3E5C51] whitespace-nowrap">
                              {rec.evaluationDate}
                            </td>
                            <td className="px-3 py-2 text-[#06281F] whitespace-nowrap">
                              {rec.courseName || '—'}
                            </td>
                            <td
                              className={`px-2.5 py-2 text-center font-extrabold font-tabular ${
                                rec.performanceScore < 60 ? 'text-[#B91C1C]' : 'text-[#065F46]'
                              }`}
                            >
                              {rec.performanceScore}%
                            </td>
                            <td
                              className={`px-2.5 py-2 text-center font-extrabold font-tabular ${
                                rec.studentSatisfaction < 60 ? 'text-[#B91C1C]' : 'text-[#9A7520]'
                              }`}
                            >
                              {rec.studentSatisfaction}%
                            </td>
                            <td
                              className={`px-2.5 py-2 text-center font-extrabold font-tabular ${
                                rec.academicQuality < 60 ? 'text-[#B91C1C]' : 'text-[#047857]'
                              }`}
                            >
                              {rec.academicQuality}%
                            </td>
                            <td className="px-2.5 py-2 text-center font-bold text-[#064E3B] whitespace-nowrap">
                              {rec.performanceGrade}
                            </td>
                            <td className="px-3 py-2 text-[#3E5C51] min-w-[180px] leading-relaxed">
                              {rec.notes || '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
