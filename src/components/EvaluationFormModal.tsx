import { useEffect, useState, type FormEvent } from 'react';
import { X, Save, Loader2, ClipboardCheck, SlidersHorizontal } from 'lucide-react';
import {
  ASSISTANT_TITLES,
  computePerformanceGrade,
  DEPARTMENTS,
  FACULTY_TITLES,
  FIELD_LIMITS,
  getQualitativePresetForScore,
  getTodayIsoDate,
  QUALITATIVE_LEVELS,
  type AcademicCategory,
  type EvaluationDraftInput,
  type PerformanceEvaluation,
} from '../types/quality';
import { GlassIcon } from './GlassIcon';

interface EvaluationFormModalProps {
  open: boolean;
  editingRecord: PerformanceEvaluation | null;
  onClose: () => void;
  onSubmit: (data: EvaluationDraftInput, editingId?: string) => Promise<void>;
}

export function EvaluationFormModal({
  open,
  editingRecord,
  onClose,
  onSubmit,
}: EvaluationFormModalProps) {
  const [facultyName, setFacultyName] = useState('');
  const [academicCategory, setAcademicCategory] = useState<AcademicCategory>('faculty');
  const [academicTitle, setAcademicTitle] = useState('دكتور');
  const [department, setDepartment] = useState<string>(DEPARTMENTS[0]);
  const [courseName, setCourseName] = useState('');
  const [evaluationDate, setEvaluationDate] = useState(getTodayIsoDate());
  const [performanceScore, setPerformanceScore] = useState(95);
  const [studentSatisfaction, setStudentSatisfaction] = useState(95);
  const [commitmentScore, setCommitmentScore] = useState(95);
  const [academicQuality, setAcademicQuality] = useState(95);
  const [showExactSliders, setShowExactSliders] = useState(false);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setShowExactSliders(false);
    if (editingRecord) {
      setFacultyName(editingRecord.facultyName);
      setAcademicCategory(editingRecord.academicCategory);
      setAcademicTitle(editingRecord.academicTitle);
      setDepartment(editingRecord.department);
      setCourseName(editingRecord.courseName);
      setEvaluationDate(editingRecord.evaluationDate);
      setPerformanceScore(editingRecord.performanceScore);
      setStudentSatisfaction(editingRecord.studentSatisfaction);
      setCommitmentScore(editingRecord.commitmentScore);
      setAcademicQuality(editingRecord.academicQuality);
      setNotes(editingRecord.notes);
    } else {
      setFacultyName('');
      setAcademicCategory('faculty');
      setAcademicTitle('دكتور');
      setDepartment(DEPARTMENTS[0]);
      setCourseName('');
      setEvaluationDate(getTodayIsoDate());
      setPerformanceScore(85);
      setStudentSatisfaction(85);
      setCommitmentScore(85);
      setAcademicQuality(85);
      setNotes('');
    }
  }, [open, editingRecord]);

  if (!open) return null;

  const computedGrade = computePerformanceGrade(performanceScore);
  const titleChoices = academicCategory === 'assistant' ? ASSISTANT_TITLES : FACULTY_TITLES;

  const handleCategorySwitch = (cat: AcademicCategory) => {
    setAcademicCategory(cat);
    setAcademicTitle(cat === 'assistant' ? 'معيد' : 'دكتور');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (facultyName.trim().length < FIELD_LIMITS.facultyName.min) {
      setError('يُرجى إدخال اسم عضو هيئة التدريس أو الهيئة المعاونة بشكل صحيح.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSubmit(
        {
          facultyName: facultyName.trim(),
          academicCategory,
          academicTitle: academicTitle.trim(),
          department: department.trim(),
          courseName: courseName.trim(),
          evaluationDate,
          performanceScore,
          studentSatisfaction,
          commitmentScore,
          academicQuality,
          performanceGrade: computedGrade,
          notes: notes.trim(),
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

  const criteriaFields = [
    {
      label: 'مستوى الأداء العام',
      value: performanceScore,
      setter: setPerformanceScore,
      accent: 'accent-[#065F46]',
      valueTone: 'text-[#065F46]',
    },
    {
      label: 'مستوى رضا الطلاب',
      value: studentSatisfaction,
      setter: setStudentSatisfaction,
      accent: 'accent-[#C69834]',
      valueTone: 'text-[#9A7520]',
    },
    {
      label: 'الالتزام بالمواعيد والانضباط',
      value: commitmentScore,
      setter: setCommitmentScore,
      accent: 'accent-[#047857]',
      valueTone: 'text-[#065F46]',
    },
    {
      label: 'جودة المحتوى والتفاعل العلمي',
      value: academicQuality,
      setter: setAcademicQuality,
      accent: 'accent-[#047857]',
      valueTone: 'text-[#065F46]',
    },
  ];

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#042F24]/38 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="eval-modal-title"
    >
      <div className="glass-panel bg-white/92 rounded-[26px] w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-[0_28px_70px_-18px_rgba(4,47,36,0.36)]">
        {/* Glass Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#065F46]/10 sticky top-0 bg-white/90 backdrop-blur-xl z-10">
          <div className="flex items-center gap-3">
            <GlassIcon variant="gold-mist" size="sm">
              <ClipboardCheck className="w-4 h-4" />
            </GlassIcon>
            <div>
              <h2 id="eval-modal-title" className="text-lg font-extrabold text-[#064E3B]">
                {editingRecord ? 'تعديل تقييم الأداء' : 'إضافة تقييم أداء جديد'}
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

          {/* Academic Category Segmented Toggle */}
          <div>
            <label className="block text-xs font-bold text-[#064E3B] mb-2">
              الفئة الأكاديمية
            </label>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#065F46]/6 rounded-2xl border border-[#065F46]/10">
              <button
                type="button"
                onClick={() => handleCategorySwitch('faculty')}
                className={`py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  academicCategory === 'faculty'
                    ? 'bg-[#065F46] text-white shadow-sm'
                    : 'text-[#3E5C51] hover:text-[#064E3B]'
                }`}
              >
                أعضاء هيئة التدريس
              </button>
              <button
                type="button"
                onClick={() => handleCategorySwitch('assistant')}
                className={`py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  academicCategory === 'assistant'
                    ? 'bg-[#065F46] text-white shadow-sm'
                    : 'text-[#3E5C51] hover:text-[#064E3B]'
                }`}
              >
                أعضاء الهيئة المعاونة
              </button>
            </div>
          </div>

          {/* Name & Title */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#064E3B] mb-1.5">
                الاسم الكامل
              </label>
              <input
                type="text"
                required
                maxLength={FIELD_LIMITS.facultyName.max}
                value={facultyName}
                onChange={(e) => setFacultyName(e.target.value)}
                placeholder="مثال: أ.د. أحمد محمود عبد الله"
                className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm text-[#06281F]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#064E3B] mb-1.5">
                الدرجة العلمية
              </label>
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
            </div>
          </div>

          {/* Department, Course, Date */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#064E3B] mb-1.5">
                القسم العلمي
              </label>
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
            </div>

            <div>
              <label className="block text-xs font-bold text-[#064E3B] mb-1.5">
                المقرر الدراسي (اختياري)
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.courseName.max}
                value={courseName}
                onChange={(e) => setCourseName(e.target.value)}
                placeholder="مثال: المحاسبة الإدارية"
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
                  اختر التقييم الوصفي (يتم تحويله تلقائياً لمؤشرات ورسوم بيانية)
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
