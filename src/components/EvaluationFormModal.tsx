import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { X, Save, Loader2, ClipboardCheck, SlidersHorizontal, Plus, Check } from 'lucide-react';
import {
  ASSISTANT_TITLES,
  computePerformanceGrade,
  CUSTOM_UNIT_SUGGESTIONS,
  DEPARTMENTS,
  FACULTY_TITLES,
  FIELD_LIMITS,
  GENERAL_TOPIC_CATEGORY,
  getCategoryItemLabel,
  getCategoryLabel,
  getQualitativePresetForScore,
  getTodayIsoDate,
  isBuiltInAcademicCategory,
  QUALITATIVE_LEVELS,
  type AcademicCategory,
  type EvaluationCategoryDraftInput,
  type EvaluationCategoryItem,
  type EvaluationDraftInput,
  type PerformanceEvaluation,
  type SurveyCriterionItem,
  type SurveyTargetMetric,
} from '../types/quality';
import {
  getBucketScoreFromEvaluation,
  resolveCriterionScoreForEvaluation,
  resolveTableCriteriaColumns,
  stripStructuredCriteriaNoteSuffix,
} from '../lib/surveyCallEngine';
import { GlassIcon } from './GlassIcon';

interface EvaluationFormModalProps {
  open: boolean;
  editingRecord: PerformanceEvaluation | null;
  surveyCriteria?: SurveyCriterionItem[];
  evaluationCategories?: EvaluationCategoryItem[];
  defaultCategory?: AcademicCategory;
  onQuickCreateCategory?: (input: EvaluationCategoryDraftInput) => Promise<string | void>;
  onClose: () => void;
  onSubmit: (data: EvaluationDraftInput, editingId?: string) => Promise<void>;
}

function avgScore(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return Math.round(nums.reduce((s, n) => s + n, 0) / nums.length);
}

export function EvaluationFormModal({
  open,
  editingRecord,
  surveyCriteria = [],
  evaluationCategories = [],
  defaultCategory = 'faculty',
  onQuickCreateCategory,
  onClose,
  onSubmit,
}: EvaluationFormModalProps) {
  const criteriaColumns = useMemo(
    () => resolveTableCriteriaColumns(surveyCriteria),
    [surveyCriteria]
  );

  const [facultyName, setFacultyName] = useState('');
  const [academicCategory, setAcademicCategory] = useState<AcademicCategory>('faculty');
  const [academicTitle, setAcademicTitle] = useState('دكتور');
  const [department, setDepartment] = useState<string>(DEPARTMENTS[0]);
  const [courseName, setCourseName] = useState('');
  const [evaluationDate, setEvaluationDate] = useState(getTodayIsoDate());
  const [scoresByCriterionId, setScoresByCriterionId] = useState<Record<string, number>>({});
  const [showExactSliders, setShowExactSliders] = useState(false);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Quick inline custom category creation right inside the modal
  const [quickCatOpen, setQuickCatOpen] = useState(false);
  const [quickCatName, setQuickCatName] = useState('');
  const [quickCatSaving, setQuickCatSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setShowExactSliders(false);
    setQuickCatOpen(false);
    setQuickCatName('');

    const initialScores: Record<string, number> = {};
    if (editingRecord) {
      setFacultyName(editingRecord.facultyName);
      setAcademicCategory(editingRecord.academicCategory);
      setAcademicTitle(editingRecord.academicTitle);
      setDepartment(editingRecord.department);
      setCourseName(editingRecord.courseName);
      setEvaluationDate(editingRecord.evaluationDate);
      for (const col of criteriaColumns) {
        const resolved = resolveCriterionScoreForEvaluation(editingRecord, col);
        initialScores[col.id] =
          resolved !== null
            ? resolved.score
            : getBucketScoreFromEvaluation(editingRecord, col.scoreBucket);
      }
      setNotes(stripStructuredCriteriaNoteSuffix(editingRecord.notes));
    } else {
      const startCat = defaultCategory || 'faculty';
      const isCustom = !isBuiltInAcademicCategory(startCat);
      setFacultyName('');
      setAcademicCategory(startCat);
      setAcademicTitle(
        isCustom
          ? getCategoryItemLabel(startCat, evaluationCategories)
          : startCat === 'assistant'
            ? 'معيد'
            : 'دكتور'
      );
      setDepartment(
        startCat === GENERAL_TOPIC_CATEGORY
          ? 'تقييمات عامة'
          : isCustom
            ? CUSTOM_UNIT_SUGGESTIONS[0]
            : DEPARTMENTS[0]
      );
      setCourseName('');
      setEvaluationDate(getTodayIsoDate());
      for (const col of criteriaColumns) {
        initialScores[col.id] = 85;
      }
      setNotes('');
    }
    setScoresByCriterionId(initialScores);
  }, [open, editingRecord, criteriaColumns, defaultCategory, evaluationCategories]);

  if (!open) return null;

  const isCustomCategory = !isBuiltInAcademicCategory(academicCategory);
  const activeCategoryLabel = getCategoryLabel(academicCategory, evaluationCategories);
  const activeItemLabel = getCategoryItemLabel(academicCategory, evaluationCategories);

  const getScoreForCriterion = (id: string): number => scoresByCriterionId[id] ?? 85;

  const setScoreForCriterion = (id: string, value: number) => {
    setScoresByCriterionId((prev) => ({
      ...prev,
      [id]: Math.max(0, Math.min(100, Math.round(value))),
    }));
  };

  const aggregatedScores = (() => {
    const byBucket: Record<SurveyTargetMetric, number[]> = {
      work: [],
      students: [],
      commitment: [],
      lectures: [],
      overall: [],
    };
    const allValues: number[] = [];

    for (const col of criteriaColumns) {
      const val = getScoreForCriterion(col.id);
      byBucket[col.scoreBucket].push(val);
      allValues.push(val);
    }

    const globalAvg = avgScore(allValues) ?? 85;
    const overallAvg = avgScore(byBucket.overall);
    const performanceScore = avgScore(byBucket.work) ?? overallAvg ?? globalAvg;
    const studentSatisfaction = avgScore(byBucket.students) ?? overallAvg ?? globalAvg;
    const commitmentScore = avgScore(byBucket.commitment) ?? overallAvg ?? performanceScore;
    const academicQuality = avgScore(byBucket.lectures) ?? overallAvg ?? studentSatisfaction;

    return {
      performanceScore,
      studentSatisfaction,
      commitmentScore,
      academicQuality,
      globalAvg,
    };
  })();

  const computedGrade = computePerformanceGrade(aggregatedScores.globalAvg);
  const titleChoices = academicCategory === 'assistant' ? ASSISTANT_TITLES : FACULTY_TITLES;

  const handleCategorySwitch = (cat: AcademicCategory) => {
    setAcademicCategory(cat);
    if (cat === 'faculty') {
      setAcademicTitle('دكتور');
      if (!DEPARTMENTS.includes(department as (typeof DEPARTMENTS)[number])) {
        setDepartment(DEPARTMENTS[0]);
      }
    } else if (cat === 'assistant') {
      setAcademicTitle('معيد');
      if (!DEPARTMENTS.includes(department as (typeof DEPARTMENTS)[number])) {
        setDepartment(DEPARTMENTS[0]);
      }
    } else if (cat === GENERAL_TOPIC_CATEGORY) {
      setAcademicTitle('بند تقييم عام');
      if (DEPARTMENTS.includes(department as (typeof DEPARTMENTS)[number])) {
        setDepartment('تقييمات عامة');
      }
    } else {
      setAcademicTitle(getCategoryItemLabel(cat, evaluationCategories));
      if (DEPARTMENTS.includes(department as (typeof DEPARTMENTS)[number])) {
        setDepartment(CUSTOM_UNIT_SUGGESTIONS[0]);
      }
    }
  };

  const handleQuickAddCategory = async () => {
    const clean = quickCatName.trim();
    if (!onQuickCreateCategory || clean.length < FIELD_LIMITS.categoryName.min || quickCatSaving) {
      return;
    }
    setQuickCatSaving(true);
    try {
      const newId = await onQuickCreateCategory({
        name: clean,
        itemLabel: clean,
        sortOrder: (evaluationCategories.length + 1) * 10,
      });
      if (typeof newId === 'string' && newId) {
        setAcademicCategory(newId);
        setAcademicTitle(clean.slice(0, FIELD_LIMITS.categoryItemLabel.max));
        if (DEPARTMENTS.includes(department as (typeof DEPARTMENTS)[number])) {
          setDepartment(CUSTOM_UNIT_SUGGESTIONS[0]);
        }
      }
      setQuickCatName('');
      setQuickCatOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إضافة الفئة الجديدة.');
    } finally {
      setQuickCatSaving(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (facultyName.trim().length < FIELD_LIMITS.facultyName.min) {
      setError(
        isCustomCategory
          ? `يُرجى إدخال اسم العنصر المراد تقييمه ضمن «${activeCategoryLabel}» بشكل صحيح.`
          : 'يُرجى إدخال اسم عضو هيئة التدريس أو الهيئة المعاونة بشكل صحيح.'
      );
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const cleanBaseNotes = stripStructuredCriteriaNoteSuffix(notes.trim());
      const breakdownLine = `معايير التقييم: ${criteriaColumns
        .map((col) => `${col.label} ${getScoreForCriterion(col.id)}%`)
        .join(' · ')}`;
      const combinedNotes = cleanBaseNotes
        ? `${cleanBaseNotes}\n${breakdownLine}`
        : breakdownLine;

      await onSubmit(
        {
          facultyName: facultyName.trim(),
          academicCategory,
          academicTitle: academicTitle.trim() || activeItemLabel,
          department:
            department.trim() || (isCustomCategory ? CUSTOM_UNIT_SUGGESTIONS[0] : DEPARTMENTS[0]),
          courseName: courseName.trim(),
          evaluationDate,
          performanceScore: aggregatedScores.performanceScore,
          studentSatisfaction: aggregatedScores.studentSatisfaction,
          commitmentScore: aggregatedScores.commitmentScore,
          academicQuality: aggregatedScores.academicQuality,
          performanceGrade: computedGrade,
          notes: combinedNotes.slice(0, FIELD_LIMITS.notes.max),
          source: editingRecord ? editingRecord.source : 'manual',
          voiceTranscript: editingRecord?.voiceTranscript ?? '',
        },
        editingRecord?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ التقييم.');
    } finally {
      setSaving(false);
    }
  };

  const criteriaFields = criteriaColumns.map((col, idx) => {
    const isGold = col.scoreBucket === 'students' || idx % 2 === 1;
    return {
      id: col.id,
      label: col.label,
      value: getScoreForCriterion(col.id),
      setter: (val: number) => setScoreForCriterion(col.id, val),
      accent: isGold ? 'accent-[#C69834]' : 'accent-[#065F46]',
      valueTone: isGold ? 'text-[#9A7520]' : 'text-[#065F46]',
    };
  });

  const getActiveButtonStyle = (tone: (typeof QUALITATIVE_LEVELS)[number]['tone']) => {
    switch (tone) {
      case 'emerald':
        return 'bg-[#065F46] text-white border-[#065F46] shadow-xs';
      case 'emerald-soft':
        return 'bg-[#047857] text-white border-[#047857] shadow-xs';
      case 'gold':
        return 'bg-[#D4AF4A] text-[#042F24] border-[#C69834] shadow-xs';
      case 'amber':
        return 'bg-[#F3DC9B] text-[#5E4106] border-[#D4AF4A] shadow-xs';
      case 'red':
        return 'bg-[#DC2626] text-white border-[#DC2626] shadow-xs';
    }
  };

  const allCategoryButtons: Array<{ id: AcademicCategory; label: string }> = [
    { id: 'faculty', label: 'أعضاء هيئة التدريس' },
    { id: 'assistant', label: 'أعضاء الهيئة المعاونة' },
    { id: GENERAL_TOPIC_CATEGORY, label: 'تقييمات أخرى (غير الدكاترة)' },
    ...evaluationCategories.map((c) => ({ id: c.id, label: c.name })),
  ];

  const unitDatalistOptions = Array.from(
    new Set<string>([...CUSTOM_UNIT_SUGGESTIONS, ...DEPARTMENTS])
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#042F24]/48 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="eval-modal-title"
    >
      <div className="glass-panel bg-white rounded-[26px] w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-[0_22px_54px_-16px_rgba(4,47,36,0.34)]">
        {/* Crisp Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#065F46]/10 sticky top-0 bg-white z-10">
          <div className="flex items-center gap-3">
            <GlassIcon variant="gold-mist" size="sm">
              <ClipboardCheck className="w-4 h-4" />
            </GlassIcon>
            <div>
              <h2 id="eval-modal-title" className="text-lg font-extrabold text-[#064E3B]">
                {editingRecord ? 'تعديل تقييم الأداء' : 'إضافة تقييم جديد'}
              </h2>
              <p className="text-xs text-[#4C6A5F] mt-0.5">
                التقدير العام المحتسب تلقائياً:{' '}
                <strong className="text-[#9A7520]">{computedGrade}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-[#4C6A5F] hover:bg-[#ECFDF5] hover:text-[#064E3B] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div className="p-3.5 rounded-2xl bg-[#FEF2F2]/90 border border-[#DC2626]/20 text-xs text-[#991B1B] font-medium">
              {error}
            </div>
          )}

          {/* Evaluation Category Selector (Built-in + User Custom Categories + Inline Add) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-bold text-[#064E3B]">
                فئة / مجال التقييم
              </label>
              {onQuickCreateCategory && (
                <button
                  type="button"
                  onClick={() => setQuickCatOpen((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FCF8EC] hover:bg-[#FEF3C7] border border-[#C8A24A]/40 text-[#856114] text-[11px] font-extrabold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{quickCatOpen ? 'إلغاء' : 'إضافة فئة جديدة'}</span>
                </button>
              )}
            </div>

            {quickCatOpen && onQuickCreateCategory && (
              <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-2xl bg-[#FCF8EC]/80 border border-[#C8A24A]/35">
                <input
                  type="text"
                  value={quickCatName}
                  maxLength={FIELD_LIMITS.categoryName.max}
                  onChange={(e) => setQuickCatName(e.target.value)}
                  placeholder="اكتب اسم الفئة الجديدة (مثال: الموظفين، المعامل، المكتبة...)"
                  className="glass-input flex-1 min-w-[200px] px-3 py-2 rounded-xl text-xs font-semibold text-[#06281F] bg-white"
                />
                <button
                  type="button"
                  disabled={quickCatSaving || quickCatName.trim().length < 2}
                  onClick={() => void handleQuickAddCategory()}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#065F46] hover:bg-[#047857] text-white text-xs font-extrabold disabled:opacity-50 cursor-pointer"
                >
                  {quickCatSaving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  <span>حفظ واختيار</span>
                </button>
              </div>
            )}

            <div className="flex flex-wrap gap-1.5 p-1.5 bg-[#065F46]/6 rounded-2xl border border-[#065F46]/10">
              {allCategoryButtons.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleCategorySwitch(opt.id)}
                  className={`flex-1 min-w-[130px] py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    academicCategory === opt.id
                      ? 'bg-[#065F46] text-white shadow-sm'
                      : 'text-[#3E5C51] hover:text-[#064E3B] hover:bg-white/60'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Name & Title / Classification */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#064E3B] mb-1.5">
                {isCustomCategory ? `اسم العنصر أو الجهة (${activeCategoryLabel})` : 'الاسم الكامل'}
              </label>
              <input
                type="text"
                required
                maxLength={FIELD_LIMITS.facultyName.max}
                value={facultyName}
                onChange={(e) => setFacultyName(e.target.value)}
                placeholder={
                  isCustomCategory
                    ? `مثال: معمل الحاسب 1، أو اسم ${activeItemLabel}`
                    : 'مثال: أ.د. أحمد محمود عبد الله'
                }
                className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm text-[#06281F]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#064E3B] mb-1.5">
                {isCustomCategory ? 'الصفة / التصنيف' : 'الدرجة العلمية'}
              </label>
              {isCustomCategory ? (
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.academicTitle.max}
                  value={academicTitle}
                  onChange={(e) => setAcademicTitle(e.target.value)}
                  placeholder={activeItemLabel}
                  className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm text-[#06281F]"
                />
              ) : (
                <select
                  value={academicTitle}
                  onChange={(e) => setAcademicTitle(e.target.value)}
                  className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm text-[#06281F]"
                >
                  {titleChoices.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Department / Unit, Course / Details, Date */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#064E3B] mb-1.5">
                {isCustomCategory ? 'القسم / الإدارة / الموقع' : 'القسم العلمي'}
              </label>
              {isCustomCategory ? (
                <>
                  <input
                    type="text"
                    list="custom-unit-suggestions-list"
                    maxLength={FIELD_LIMITS.department.max}
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="مثال: الإدارة العامة، شؤون الطلاب، الدور الثاني..."
                    className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm text-[#06281F]"
                  />
                  <datalist id="custom-unit-suggestions-list">
                    {unitDatalistOptions.map((u) => (
                      <option key={u} value={u} />
                    ))}
                  </datalist>
                </>
              ) : (
                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm text-[#06281F]"
                >
                  {DEPARTMENTS.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-[#064E3B] mb-1.5">
                {isCustomCategory ? 'التفاصيل / النطاق (اختياري)' : 'المقرر الدراسي (اختياري)'}
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.courseName.max}
                value={courseName}
                onChange={(e) => setCourseName(e.target.value)}
                placeholder={
                  isCustomCategory ? 'مثال: الفترة الصباحية، تجهيز الأجهزة...' : 'مثال: المحاسبة الإدارية'
                }
                className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm text-[#06281F]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#064E3B] mb-1.5">
                تاريخ التقييم
              </label>
              <input
                type="date"
                required
                value={evaluationDate}
                onChange={(e) => setEvaluationDate(e.target.value)}
                className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm font-tabular text-[#06281F]"
              />
            </div>
          </div>

          {/* Qualitative-First Criteria Selector */}
          <div className="pt-3 border-t border-[#065F46]/10 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold text-[#064E3B]">
                  اختر التقييم الوصفي (يتم تحويله تلقائياً لدرجة معتمدة في السجل)
                </p>
                <p className="text-[11px] text-[#547166] mt-0.5">
                  لا حاجة لتخمين أرقام دقيقة — اختر المستوى الوصفي المناسب لكل معيار بنقرة واحدة
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowExactSliders((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold text-[#065F46] bg-[#ECFDF5]/80 hover:bg-[#D1FAE5] transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{showExactSliders ? 'إخفاء الضبط الرقمي' : 'ضبط رقمي اختياري'}</span>
              </button>
            </div>

            <div className="space-y-3">
              {criteriaFields.map((field) => {
                const currentPreset = getQualitativePresetForScore(field.value);
                return (
                  <div
                    key={field.label}
                    className="p-3.5 rounded-2xl bg-white/70 border border-[#065F46]/10 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#06281F]">{field.label}</span>
                      <span className={`text-xs font-extrabold ${field.valueTone}`}>
                        {currentPreset.label}{' '}
                        <span className="font-tabular opacity-75">({field.value}%)</span>
                      </span>
                    </div>

                    {/* 5 Intuitive Qualitative Quick-Select Buttons */}
                    <div className="grid grid-cols-5 gap-1.5">
                      {QUALITATIVE_LEVELS.map((lvl) => {
                        const selected = currentPreset.id === lvl.id;
                        return (
                          <button
                            key={lvl.id}
                            type="button"
                            onClick={() => field.setter(lvl.score)}
                            title={lvl.colloquialHint}
                            className={`py-2 px-1.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer ${
                              selected
                                ? getActiveButtonStyle(lvl.tone)
                                : 'bg-white/80 text-[#3E5C51] border-[#065F46]/12 hover:border-[#D4AF4A]/70 hover:bg-[#FCF8EC]/60'
                            }`}
                          >
                            {lvl.label}
                          </button>
                        );
                      })}
                    </div>

                    {showExactSliders && (
                      <div className="pt-1 flex items-center gap-3">
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={field.value}
                          onChange={(e) => field.setter(Number(e.target.value))}
                          className={`flex-1 cursor-pointer ${field.accent}`}
                        />
                        <span className="text-xs font-bold font-tabular text-[#4C6A5F] w-10 text-left">
                          {field.value}%
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-bold text-[#064E3B] mb-1.5">
              ملاحظات وتوصيات وحدة الجودة
            </label>
            <textarea
              rows={3}
              maxLength={FIELD_LIMITS.notes.max}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="سجّل الملاحظات الصفية أو نقاط التميز أو التوصيات التطويرية..."
              className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm text-[#06281F]"
            />
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#065F46]/10">
            <button
              type="button"
              onClick={onClose}
              className="btn-frost-glass px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-gold-glass inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-extrabold disabled:opacity-60 cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{editingRecord ? 'حفظ التعديلات' : 'اعتماد وحفظ التقييم'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
