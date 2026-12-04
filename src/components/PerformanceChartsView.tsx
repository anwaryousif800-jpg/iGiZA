import { memo, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
} from 'recharts';
import {
  BarChart3,
  PieChart as PieChartIcon,
  TrendingUp,
  Compass,
  Mic,
  Database,
  ArrowLeft,
} from 'lucide-react';
import {
  DEPARTMENTS,
  getQualitativePresetForScore,
  GRADE_OPTIONS,
  type AcademicCategory,
  type PerformanceEvaluation,
  type PerformanceGrade,
} from '../types/quality';
import { GlassIcon } from './GlassIcon';

interface PerformanceChartsViewProps {
  evaluations: PerformanceEvaluation[];
  loading: boolean;
  mode?: 'full' | 'compact';
  onOpenFullAnalytics?: () => void;
  onGoToVoice: () => void;
  onSeedSamples: () => Promise<void>;
}

const GRADE_COLORS: Record<PerformanceGrade, string> = {
  ممتاز: '#065F46',
  'جيد جداً': '#10B981',
  جيد: '#D4AF4A',
  مقبول: '#E8C56E',
  'يحتاج تحسين': '#DC2626',
};

interface ChartTooltipEntry {
  name?: string;
  value?: number;
  color?: string;
}

function GlassChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: ChartTooltipEntry[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div
      dir="rtl"
      className="rounded-2xl bg-white border border-[#065F46]/15 shadow-[0_12px_26px_-10px_rgba(4,47,36,0.22)] px-4 py-3 text-xs min-w-[170px]"
    >
      {label && <p className="font-extrabold text-[#064E3B] mb-2 border-b border-[#065F46]/10 pb-1.5">{label}</p>}
      <div className="space-y-1.5">
        {payload.map((entry, idx) => {
          const score = typeof entry.value === 'number' ? Math.round(entry.value) : 0;
          const qual = getQualitativePresetForScore(score);
          return (
            <div key={idx} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-[#3E5C51] font-semibold">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: entry.color || '#065F46' }}
                />
                <span>{entry.name}</span>
              </span>
              <span className="font-extrabold text-[#06281F]">
                {qual.label}{' '}
                <span className="font-tabular text-[#547166]">({score}%)</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export const PerformanceChartsView = memo(function PerformanceChartsView({
  evaluations,
  loading,
  mode = 'full',
  onOpenFullAnalytics,
  onGoToVoice,
  onSeedSamples,
}: PerformanceChartsViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<'all' | AcademicCategory>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [barGroupBy, setBarGroupBy] = useState<'faculty' | 'department'>('faculty');
  const [seeding, setSeeding] = useState(false);

  const filtered = useMemo(() => {
    return evaluations.filter((ev) => {
      if (mode === 'full' && categoryFilter !== 'all' && ev.academicCategory !== categoryFilter) {
        return false;
      }
      if (mode === 'full' && departmentFilter !== 'all' && ev.department !== departmentFilter) {
        return false;
      }
      return true;
    });
  }, [evaluations, categoryFilter, departmentFilter, mode]);

  // 1. Grouped Bar Chart Data (By Faculty Member or By Department)
  const comparisonData = useMemo(() => {
    const groups = new Map<
      string,
      { label: string; perfSum: number; satSum: number; count: number }
    >();

    for (const ev of filtered) {
      const key = barGroupBy === 'faculty' ? ev.facultyName.trim() : ev.department.trim();
      const prev = groups.get(key);
      if (prev) {
        prev.perfSum += ev.performanceScore;
        prev.satSum += ev.studentSatisfaction;
        prev.count += 1;
      } else {
        groups.set(key, {
          label: key,
          perfSum: ev.performanceScore,
          satSum: ev.studentSatisfaction,
          count: 1,
        });
      }
    }

    return Array.from(groups.values())
      .map((g) => ({
        name: g.label.length > 18 ? `${g.label.slice(0, 17)}…` : g.label,
        fullName: g.label,
        الأداء: Math.round(g.perfSum / g.count),
        'رضا الطلاب': Math.round(g.satSum / g.count),
      }))
      .sort((a, b) => b.الأداء - a.الأداء)
      .slice(0, 10);
  }, [filtered, barGroupBy]);

  // 2. Qualitative Grade Distribution Donut Chart Data
  const gradeDistribution = useMemo(() => {
    const counts: Record<PerformanceGrade, number> = {
      ممتاز: 0,
      'جيد جداً': 0,
      جيد: 0,
      مقبول: 0,
      'يحتاج تحسين': 0,
    };

    for (const ev of filtered) {
      counts[ev.performanceGrade] = (counts[ev.performanceGrade] ?? 0) + 1;
    }

    const total = filtered.length || 1;
    return GRADE_OPTIONS.map((grade) => ({
      name: grade,
      value: counts[grade],
      percent: Math.round((counts[grade] / total) * 100),
      color: GRADE_COLORS[grade],
    })).filter((item) => item.value > 0);
  }, [filtered]);

  // 3. Daily Trend Area Chart Data
  const dailyTrendData = useMemo(() => {
    const byDate = new Map<string, { perfSum: number; satSum: number; count: number }>();
    for (const ev of filtered) {
      const prev = byDate.get(ev.evaluationDate);
      if (prev) {
        prev.perfSum += ev.performanceScore;
        prev.satSum += ev.studentSatisfaction;
        prev.count += 1;
      } else {
        byDate.set(ev.evaluationDate, {
          perfSum: ev.performanceScore,
          satSum: ev.studentSatisfaction,
          count: 1,
        });
      }
    }

    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, stats]) => ({
        date: date.slice(5), // MM-DD
        الأداء: Math.round(stats.perfSum / stats.count),
        'رضا الطلاب': Math.round(stats.satSum / stats.count),
      }));
  }, [filtered]);

  // 4. Radar Chart comparing Faculty vs Teaching Assistants across 4 Criteria
  const radarData = useMemo(() => {
    const facultyItems = filtered.filter((e) => e.academicCategory === 'faculty');
    const assistantItems = filtered.filter((e) => e.academicCategory === 'assistant');

    const avg = (items: PerformanceEvaluation[], key: keyof PerformanceEvaluation) => {
      if (items.length === 0) return 0;
      const sum = items.reduce((acc, item) => acc + Number(item[key] ?? 0), 0);
      return Math.round(sum / items.length);
    };

    return [
      {
        criterion: 'الأداء العام',
        'هيئة التدريس': avg(facultyItems, 'performanceScore'),
        'الهيئة المعاونة': avg(assistantItems, 'performanceScore'),
      },
      {
        criterion: 'رضا الطلاب',
        'هيئة التدريس': avg(facultyItems, 'studentSatisfaction'),
        'الهيئة المعاونة': avg(assistantItems, 'studentSatisfaction'),
      },
      {
        criterion: 'الالتزام والانضباط',
        'هيئة التدريس': avg(facultyItems, 'commitmentScore'),
        'الهيئة المعاونة': avg(assistantItems, 'commitmentScore'),
      },
      {
        criterion: 'جودة الشرح',
        'هيئة التدريس': avg(facultyItems, 'academicQuality'),
        'الهيئة المعاونة': avg(assistantItems, 'academicQuality'),
      },
    ];
  }, [filtered]);

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onSeedSamples();
    } finally {
      setSeeding(false);
    }
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {Array.from({ length: mode === 'compact' ? 2 : 4 }).map((_, i) => (
          <div key={i} className="glass-panel rounded-[26px] p-6 h-[340px] animate-pulse" />
        ))}
      </div>
    );
  }

  if (evaluations.length === 0) {
    if (mode === 'compact') return null;
    return (
      <div className="glass-panel rounded-[26px] px-6 py-16 text-center max-w-xl mx-auto">
        <div className="flex justify-center mb-4">
          <GlassIcon variant="gold-mist" size="lg">
            <BarChart3 className="w-6 h-6" />
          </GlassIcon>
        </div>
        <h3 className="text-lg font-extrabold text-[#064E3B] mb-2">
          الرسوم البيانية جاهزة لعرض تقييماتك
        </h3>
        <p className="text-xs text-[#4C6A5F] leading-relaxed mb-6">
          تحدث مع المساعد الصوتي بوصفك الطبيعي (مثل: الدكتور فلان أداؤه ممتاز أو كويس أو وحش) أو
          حمّل نماذج المعاينة الجاهزة لرؤية الرسوم البيانية التفاعلية فوراً.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onGoToVoice}
            className="btn-emerald-glass inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
          >
            <Mic className="w-4 h-4 text-[#F3DC9B]" />
            <span>سجّل بصوتك الآن</span>
          </button>
          <button
            type="button"
            disabled={seeding}
            onClick={() => void handleSeed()}
            className="btn-gold-glass inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold disabled:opacity-50 cursor-pointer"
          >
            <Database className="w-4 h-4" />
            <span>{seeding ? 'جارٍ التحميل...' : 'تحميل 5 نماذج معاينة'}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <section aria-label="الرسوم البيانية وتحليلات الأداء" className="space-y-6">
      {/* Header & Filters */}
      <div className="glass-panel rounded-[24px] px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <GlassIcon variant="emerald-mist" size="md">
            <BarChart3 className="w-5 h-5" />
          </GlassIcon>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#064E3B]">
              {mode === 'compact'
                ? 'الرسوم البيانية الفورية للأداء ورضا الطلاب'
                : 'لوحة الرسوم البيانية والتحليلات التفاعلية لوحدة الجودة'}
            </h2>
            <p className="text-xs text-[#4C6A5F] mt-0.5">
              يتم تحويل الأوصاف اللفظية (ممتاز · جيد جداً · جيد · متوسط · يحتاج تحسين) تلقائياً إلى
              مؤشرات بصرية دقيقة
            </p>
          </div>
        </div>

        {mode === 'compact' && onOpenFullAnalytics ? (
          <button
            type="button"
            onClick={onOpenFullAnalytics}
            className="btn-gold-glass inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold self-start lg:self-auto whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>عرض كل الرسوم البيانية</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center p-1 bg-[#065F46]/6 rounded-xl border border-[#065F46]/10">
              {(
                [
                  { id: 'all', label: 'الكل' },
                  { id: 'faculty', label: 'هيئة التدريس' },
                  { id: 'assistant', label: 'الهيئة المعاونة' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCategoryFilter(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    categoryFilter === opt.id
                      ? 'bg-[#065F46] text-white'
                      : 'text-[#3E5C51] hover:text-[#064E3B]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <select
              aria-label="تصفية الرسوم حسب القسم"
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="glass-input px-3 py-2 rounded-xl text-xs font-medium text-[#06281F]"
            >
              <option value="all">كل الأقسام العلمية</option>
              {DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Chart 1: Grouped Bar Chart (Performance vs Student Satisfaction) */}
        <div className="xl:col-span-7 glass-panel rounded-[26px] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="text-sm font-extrabold text-[#064E3B]">
                مقارنة الأداء التدريسي مقابل رضا الطلاب
              </h3>
              <p className="text-xs text-[#547166] mt-0.5">
                الأخضر: مستوى الأداء العام · الذهبي: مستوى رضا الطلاب
              </p>
            </div>
            <div className="inline-flex items-center p-1 bg-[#065F46]/6 rounded-xl border border-[#065F46]/10">
              <button
                type="button"
                onClick={() => setBarGroupBy('faculty')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  barGroupBy === 'faculty'
                    ? 'bg-white text-[#064E3B] shadow-xs'
                    : 'text-[#4C6A5F] hover:text-[#064E3B]'
                }`}
              >
                حسب الأعضاء
              </button>
              <button
                type="button"
                onClick={() => setBarGroupBy('department')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  barGroupBy === 'department'
                    ? 'bg-white text-[#064E3B] shadow-xs'
                    : 'text-[#4C6A5F] hover:text-[#064E3B]'
                }`}
              >
                حسب الأقسام
              </button>
            </div>
          </div>

          <div className="h-[290px] w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={comparisonData}
                margin={{ top: 10, right: 12, left: -14, bottom: 20 }}
                barGap={6}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(6, 95, 70, 0.09)" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#3E5C51', fontSize: 11, fontWeight: 600 }}
                  axisLine={{ stroke: 'rgba(6, 95, 70, 0.14)' }}
                  tickLine={false}
                  interval={0}
                  angle={-14}
                  textAnchor="end"
                  height={48}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fill: '#547166', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip content={<GlassChartTooltip />} cursor={{ fill: 'rgba(6, 95, 70, 0.04)' }} />
                <Bar
                  dataKey="الأداء"
                  name="الأداء العام"
                  fill="#065F46"
                  radius={[8, 8, 0, 0]}
                  maxBarSize={26}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="رضا الطلاب"
                  name="رضا الطلاب"
                  fill="#D4AF4A"
                  radius={[8, 8, 0, 0]}
                  maxBarSize={26}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Qualitative Grade Distribution Donut Chart */}
        <div className="xl:col-span-5 glass-panel rounded-[26px] p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-extrabold text-[#064E3B]">توزيع التقديرات الوصفية</h3>
              <p className="text-xs text-[#547166] mt-0.5">
                تصنيف تلقائي لجميع التقييمات ({filtered.length} تقييم)
              </p>
            </div>
            <GlassIcon variant="gold-mist" size="sm">
              <PieChartIcon className="w-4 h-4" />
            </GlassIcon>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4 flex-1">
            <div className="h-[220px] w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={gradeDistribution}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={86}
                    paddingAngle={3}
                    stroke="rgba(255,255,255,0.9)"
                    strokeWidth={2}
                    isAnimationActive={false}
                  >
                    {gradeDistribution.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val, name) => [`${val} تقييم`, String(name)]}
                    contentStyle={{
                      backgroundColor: 'rgba(255,255,255,0.96)',
                      borderRadius: '14px',
                      border: '1px solid rgba(6,95,70,0.14)',
                      fontSize: '12px',
                      direction: 'rtl',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-2.5">
              {gradeDistribution.map((item) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between text-xs py-1.5 border-b border-[#065F46]/8 last:border-b-0"
                >
                  <span className="flex items-center gap-2 font-bold text-[#06281F]">
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span>{item.name}</span>
                  </span>
                  <span className="font-tabular text-[#4C6A5F] font-bold">
                    {item.value} · {item.percent}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Full Analytics Mode: 2 Additional Deep-Dive Charts */}
        {mode === 'full' && (
          <>
            {/* Chart 3: Daily Trend Area Chart */}
            <div className="xl:col-span-7 glass-panel rounded-[26px] p-6">
              <div className="flex items-center justify-between gap-3 mb-5">
                <div>
                  <h3 className="text-sm font-extrabold text-[#064E3B]">
                    منحنى تطور الأداء ورضا الطلاب عبر الأيام
                  </h3>
                  <p className="text-xs text-[#547166] mt-0.5">
                    متابعة يومية لمسار التحسن والجودة الأكاديمية
                  </p>
                </div>
                <GlassIcon variant="emerald-mist" size="sm">
                  <TrendingUp className="w-4 h-4" />
                </GlassIcon>
              </div>

              <div className="h-[270px] w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={dailyTrendData}
                    margin={{ top: 10, right: 14, left: -14, bottom: 8 }}
                  >
                    <defs>
                      <linearGradient id="emeraldAreaFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#065F46" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#065F46" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="goldAreaFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#D4AF4A" stopOpacity={0.32} />
                        <stop offset="95%" stopColor="#D4AF4A" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="rgba(6, 95, 70, 0.09)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="date"
                      tick={{ fill: '#3E5C51', fontSize: 11, fontWeight: 600 }}
                      axisLine={{ stroke: 'rgba(6, 95, 70, 0.14)' }}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fill: '#547166', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${v}%`}
                    />
                    <Tooltip content={<GlassChartTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="الأداء"
                      name="متوسط الأداء"
                      stroke="#065F46"
                      strokeWidth={2.5}
                      fill="url(#emeraldAreaFill)"
                      isAnimationActive={false}
                    />
                    <Area
                      type="monotone"
                      dataKey="رضا الطلاب"
                      name="رضا الطلاب"
                      stroke="#C69834"
                      strokeWidth={2.5}
                      fill="url(#goldAreaFill)"
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 4: 4-Criteria Quality Radar Chart (Faculty vs Assistants) */}
            <div className="xl:col-span-5 glass-panel rounded-[26px] p-6">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div>
                  <h3 className="text-sm font-extrabold text-[#064E3B]">
                    رادار معايير الجودة الأربعة
                  </h3>
                  <p className="text-xs text-[#547166] mt-0.5">
                    مقارنة هيئة التدريس (أخضر) مقابل الهيئة المعاونة (ذهبي)
                  </p>
                </div>
                <GlassIcon variant="crystal" size="sm">
                  <Compass className="w-4 h-4" />
                </GlassIcon>
              </div>

              <div className="h-[270px] w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart cx="50%" cy="50%" outerRadius="74%" data={radarData}>
                    <PolarGrid stroke="rgba(6, 95, 70, 0.14)" />
                    <PolarAngleAxis
                      dataKey="criterion"
                      tick={{ fill: '#064E3B', fontSize: 11, fontWeight: 700 }}
                    />
                    <PolarRadiusAxis
                      angle={30}
                      domain={[0, 100]}
                      tick={{ fill: '#547166', fontSize: 10 }}
                    />
                    <Tooltip content={<GlassChartTooltip />} />
                    <Radar
                      name="هيئة التدريس"
                      dataKey="هيئة التدريس"
                      stroke="#065F46"
                      strokeWidth={2}
                      fill="#065F46"
                      fillOpacity={0.22}
                      isAnimationActive={false}
                    />
                    <Radar
                      name="الهيئة المعاونة"
                      dataKey="الهيئة المعاونة"
                      stroke="#C69834"
                      strokeWidth={2}
                      fill="#D4AF4A"
                      fillOpacity={0.28}
                      isAnimationActive={false}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
});
