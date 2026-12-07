import { useState, type FormEvent } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  Users,
  HelpCircle,
  Download,
  Sparkles,
  ListPlus,
  Loader2,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import {
  ASSISTANT_TITLES,
  DEPARTMENTS,
  FACULTY_TITLES,
  type AcademicCategory,
  type PerformanceEvaluation,
  type SurveyQuestionDraftInput,
  type SurveyQuestionItem,
  type SurveyRosterDraftInput,
  type SurveyRosterMember,
  type SurveyTargetMetric,
} from '../types/quality';
import {
  DEFAULT_SURVEY_QUESTION_TEMPLATES,
  extractSurveyCandidates,
  SURVEY_METRIC_LABELS,
} from '../lib/surveyCallEngine';

interface SurveyRosterTableProps {
  roster: SurveyRosterMember[];
  evaluations: PerformanceEvaluation[];
  onAdd: (input: SurveyRosterDraftInput) => Promise<void>;
  onUpdate: (id: string, input: SurveyRosterDraftInput) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function SurveyRosterTable({
  roster,
  evaluations,
  onAdd,
  onUpdate,
  onDelete,
}: SurveyRosterTableProps) {
  const [facultyName, setFacultyName] = useState('');
  const [academicCategory, setAcademicCategory] = useState<AcademicCategory>('faculty');
  const [academicTitle, setAcademicTitle] = useState('دكتور');
  const [department, setDepartment] = useState<string>(DEPARTMENTS[0]);
  const [courseName, setCourseName] = useState('');
  const [saving, setSaving] = useState(false);

  // Quick Bulk Add (paste multiple lines)
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkCategory, setBulkCategory] = useState<AcademicCategory>('faculty');
  const [bulkDepartment, setBulkDepartment] = useState<string>(DEPARTMENTS[0]);

  // Inline Editing
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<AcademicCategory>('faculty');
  const [editTitle, setEditTitle] = useState('دكتور');
  const [editDept, setEditDept] = useState<string>(DEPARTMENTS[0]);
  const [editCourse, setEditCourse] = useState('');

  const [feedback, setFeedback] = useState<string | null>(null);

  const importableCandidates = extractSurveyCandidates(evaluations).filter(
    (c) => !roster.some((r) => r.facultyName.trim() === c.facultyName.trim())
  );

  const handleCategoryChange = (cat: AcademicCategory) => {
    setAcademicCategory(cat);
    setAcademicTitle(cat === 'assistant' ? 'معيد' : 'دكتور');
  };

  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = facultyName.trim();
    if (clean.length < 2 || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      await onAdd({
        facultyName: clean,
        academicCategory,
        academicTitle: academicTitle.trim() || (academicCategory === 'assistant' ? 'معيد' : 'دكتور'),
        department: department.trim() || 'العلوم الإدارية',
        courseName: courseName.trim(),
        active: true,
      });
      setFacultyName('');
      setCourseName('');
      setFeedback(`تمت إضافة «${clean}» إلى جدول مكالمة التقييم.`);
    } catch {
      setFeedback('تعذر حفظ الاسم حالياً، حاول مرة أخرى.');
    } finally {
      setSaving(false);
    }
  };

  const handleBulkImport = async () => {
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length >= 2);
    if (lines.length === 0 || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      let added = 0;
      for (const line of lines.slice(0, 60)) {
        const isAssistant = /^(م\.|م\.م\.|معيد|معيدة|معيده|المعيد|المعيدة|مدرس مساعد)/.test(line);
        const cat: AcademicCategory = isAssistant ? 'assistant' : bulkCategory;
        const title = cat === 'assistant' ? 'معيد' : 'دكتور';
        await onAdd({
          facultyName: line,
          academicCategory: cat,
          academicTitle: title,
          department: bulkDepartment,
          courseName: '',
          active: true,
        });
        added += 1;
      }
      setBulkText('');
      setBulkOpen(false);
      setFeedback(`تمت إضافة ${added} عضو دفعة واحدة إلى الجدول بنجاح.`);
    } catch {
      setFeedback('حدث خطأ أثناء الإضافة الجماعية.');
    } finally {
      setSaving(false);
    }
  };

  const handleImportFromEvaluations = async () => {
    if (importableCandidates.length === 0 || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      for (const c of importableCandidates.slice(0, 60)) {
        await onAdd({
          facultyName: c.facultyName,
          academicCategory: c.academicCategory,
          academicTitle: c.academicTitle,
          department: c.department,
          courseName: c.courseName,
          active: true,
        });
      }
      setFeedback(`تم استيراد ${importableCandidates.length} عضو من السجل إلى جدول المكالمة.`);
    } catch {
      setFeedback('تعذر استيراد الأسماء حالياً.');
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (row: SurveyRosterMember) => {
    setEditingId(row.id);
    setEditName(row.facultyName);
    setEditCategory(row.academicCategory);
    setEditTitle(row.academicTitle);
    setEditDept(row.department);
    setEditCourse(row.courseName);
  };

  const saveEdit = async (row: SurveyRosterMember) => {
    if (editName.trim().length < 2 || saving) return;
    setSaving(true);
    try {
      await onUpdate(row.id, {
        facultyName: editName.trim(),
        academicCategory: editCategory,
        academicTitle: editTitle.trim() || (editCategory === 'assistant' ? 'معيد' : 'دكتور'),
        department: editDept.trim() || 'العلوم الإدارية',
        courseName: editCourse.trim(),
        active: row.active,
      });
      setEditingId(null);
      setFeedback('تم حفظ التعديل بنجاح.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (row: SurveyRosterMember) => {
    if (saving) return;
    setSaving(true);
    try {
      await onUpdate(row.id, {
        facultyName: row.facultyName,
        academicCategory: row.academicCategory,
        academicTitle: row.academicTitle,
        department: row.department,
        courseName: row.courseName,
        active: !row.active,
      });
    } finally {
      setSaving(false);
    }
  };

  const titles = academicCategory === 'assistant' ? ASSISTANT_TITLES : FACULTY_TITLES;

  return (
    <div className="space-y-4 text-[#06281F]">
      {/* Add Single Doctor / Assistant Form */}
      <form
        onSubmit={handleAddSubmit}
        className="rounded-2xl bg-white p-3.5 sm:p-4 border border-[#065F46]/15 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-extrabold text-[#064E3B] inline-flex items-center gap-1.5">
            <Users className="w-4 h-4 text-[#9A7520]" />
            <span>أضف دكتور أو معيد إلى جدول مكالمة التقييم</span>
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setBulkOpen((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#065F46] text-[11px] font-bold cursor-pointer"
            >
              <ListPlus className="w-3.5 h-3.5" />
              <span>{bulkOpen ? 'إخفاء الإضافة الجماعية' : 'إضافة عدة أسماء مرة واحدة'}</span>
            </button>
            {importableCandidates.length > 0 && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleImportFromEvaluations()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] text-[11px] font-bold cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>استيراد من السجل ({importableCandidates.length})</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
          <input
            type="text"
            required
            value={facultyName}
            onChange={(e) => setFacultyName(e.target.value)}
            placeholder="الاسم (مثال: د. طارق الشافعي أو م. سارة إبراهيم)"
            className="glass-input lg:col-span-4 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-[#06281F]"
          />
          <select
            value={academicCategory}
            onChange={(e) => handleCategoryChange(e.target.value as AcademicCategory)}
            aria-label="الفئة"
            className="glass-input lg:col-span-2 px-3 py-2.5 rounded-xl text-xs font-bold text-[#06281F]"
          >
            <option value="faculty">دكتور (هيئة تدريس)</option>
            <option value="assistant">معيد (هيئة معاونة)</option>
          </select>
          <select
            value={academicTitle}
            onChange={(e) => setAcademicTitle(e.target.value)}
            aria-label="الدرجة"
            className="glass-input lg:col-span-2 px-3 py-2.5 rounded-xl text-xs font-bold text-[#06281F]"
          >
            {titles.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            aria-label="القسم"
            className="glass-input lg:col-span-2 px-3 py-2.5 rounded-xl text-xs font-bold text-[#06281F]"
          >
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={saving || facultyName.trim().length < 2}
            className="lg:col-span-2 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#064E3B] hover:bg-[#047857] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5 text-[#F3DC9B]" />}
            <span>إضافة للجدول</span>
          </button>
        </div>

        {/* Optional Bulk Paste Box */}
        {bulkOpen && (
          <div className="pt-3 border-t border-[#065F46]/10 space-y-2.5">
            <p className="text-[11px] font-bold text-[#4C6A5F]">
              اكتب أو الصق كل اسم في سطر مستقل (لو بدأ بـ «معيد / م.» يتصنّف معيد تلقائياً):
            </p>
            <textarea
              rows={4}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={'د. أحمد محمود\nد. هبة الله عبد الرحمن\nم. سارة إبراهيم\nم. كريم حسن'}
              className="glass-input w-full px-3.5 py-2.5 rounded-xl text-xs text-[#06281F]"
            />
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={bulkCategory}
                onChange={(e) => setBulkCategory(e.target.value as AcademicCategory)}
                className="glass-input px-3 py-2 rounded-xl text-xs font-bold"
              >
                <option value="faculty">الافتراضي: دكتور</option>
                <option value="assistant">الافتراضي: معيد</option>
              </select>
              <select
                value={bulkDepartment}
                onChange={(e) => setBulkDepartment(e.target.value)}
                className="glass-input px-3 py-2 rounded-xl text-xs font-bold"
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={saving || !bulkText.trim()}
                onClick={() => void handleBulkImport()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D4AF4A] hover:bg-[#C69834] text-[#042F24] text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                <span>حفظ كل الأسماء</span>
              </button>
            </div>
          </div>
        )}

        {feedback && (
          <p className="text-[11px] font-bold text-[#065F46] bg-[#ECFDF5] border border-[#047857]/20 rounded-xl px-3 py-2">
            {feedback}
          </p>
        )}
      </form>

      {/* Editable Doctors & Assistants Data Table */}
      <div className="rounded-2xl bg-white border border-[#065F46]/15 overflow-hidden">
        {roster.length === 0 ? (
          <div className="p-6 text-center space-y-1.5">
            <p className="text-sm font-extrabold text-[#064E3B]">جدول الدكاترة والمعيدين فارغ حالياً</p>
            <p className="text-xs text-[#4C6A5F]">
              أضف أسماء الدكاترة والمعيدين بالأعلى عشان مكالمة التقييم تسحبهم مباشرة وتقيّمهم واحد ورا التاني.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#064E3B] text-white">
                  <th className="px-3 py-2.5 text-right font-semibold">#</th>
                  <th className="px-3 py-2.5 text-right font-semibold">الاسم</th>
                  <th className="px-3 py-2.5 text-right font-semibold">الفئة · الدرجة</th>
                  <th className="px-3 py-2.5 text-right font-semibold">القسم</th>
                  <th className="px-2.5 py-2.5 text-center font-semibold">في المكالمة</th>
                  <th className="px-3 py-2.5 text-center font-semibold">تعديل / حذف</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#065F46]/10">
                {roster.map((row, idx) => {
                  const isEditing = editingId === row.id;
                  return (
                    <tr
                      key={row.id}
                      className={row.active ? 'hover:bg-[#ECFDF5]/40' : 'bg-gray-50/80 opacity-65'}
                    >
                      <td className="px-3 py-2.5 font-tabular font-bold text-[#547166]">{idx + 1}</td>
                      <td className="px-3 py-2.5 font-bold text-[#064E3B]">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="glass-input w-full min-w-[140px] px-2.5 py-1.5 rounded-lg text-xs"
                          />
                        ) : (
                          row.facultyName
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-[#3E5C51]">
                        {isEditing ? (
                          <div className="flex gap-1.5">
                            <select
                              value={editCategory}
                              onChange={(e) => {
                                const c = e.target.value as AcademicCategory;
                                setEditCategory(c);
                                setEditTitle(c === 'assistant' ? 'معيد' : 'دكتور');
                              }}
                              className="glass-input px-2 py-1.5 rounded-lg text-xs"
                            >
                              <option value="faculty">دكتور</option>
                              <option value="assistant">معيد</option>
                            </select>
                            <input
                              type="text"
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              className="glass-input w-24 px-2 py-1.5 rounded-lg text-xs"
                            />
                          </div>
                        ) : (
                          <span>
                            {row.academicCategory === 'assistant' ? 'معيد / هيئة معاونة' : 'دكتور / هيئة تدريس'} ·{' '}
                            <span className="font-bold">{row.academicTitle}</span>
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-[#3E5C51]">
                        {isEditing ? (
                          <select
                            value={editDept}
                            onChange={(e) => setEditDept(e.target.value)}
                            className="glass-input px-2 py-1.5 rounded-lg text-xs"
                          >
                            {DEPARTMENTS.map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                          </select>
                        ) : (
                          row.department
                        )}
                      </td>
                      <td className="px-2.5 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => void toggleActive(row)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer"
                          title={row.active ? 'مفعّل في المكالمة' : 'موقوف مؤقتاً'}
                        >
                          {row.active ? (
                            <ToggleRight className="w-5 h-5 text-[#047857]" />
                          ) : (
                            <ToggleLeft className="w-5 h-5 text-gray-400" />
                          )}
                        </button>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center justify-center gap-1.5">
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void saveEdit(row)}
                                aria-label="حفظ التعديل"
                                className="p-1.5 rounded-lg bg-[#047857] text-white hover:bg-[#065F46] cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                aria-label="إلغاء التعديل"
                                className="p-1.5 rounded-lg bg-gray-100 text-gray-700 hover:bg-gray-200 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => startEdit(row)}
                                aria-label="تعديل الاسم"
                                className="p-1.5 rounded-lg bg-[#ECFDF5] text-[#065F46] hover:bg-[#D1FAE5] cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void onDelete(row.id)}
                                aria-label="حذف من الجدول"
                                className="p-1.5 rounded-lg bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

interface SurveyQuestionsTableProps {
  questions: SurveyQuestionItem[];
  onAdd: (input: SurveyQuestionDraftInput) => Promise<void>;
  onUpdate: (id: string, input: SurveyQuestionDraftInput) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function SurveyQuestionsTable({
  questions,
  onAdd,
  onUpdate,
  onDelete,
}: SurveyQuestionsTableProps) {
  const [questionText, setQuestionText] = useState('');
  const [shortLabel, setShortLabel] = useState('');
  const [targetMetric, setTargetMetric] = useState<SurveyTargetMetric>('work');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Inline Editing
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editQuestionText, setEditQuestionText] = useState('');
  const [editShortLabel, setEditShortLabel] = useState('');
  const [editMetric, setEditMetric] = useState<SurveyTargetMetric>('work');
  const [editOrder, setEditOrder] = useState<number>(1);

  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanQ = questionText.trim();
    if (cleanQ.length < 3 || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      const nextOrder =
        questions.length > 0 ? Math.max(...questions.map((q) => q.sortOrder)) + 1 : 1;
      await onAdd({
        questionText: cleanQ,
        shortLabel: shortLabel.trim() || SURVEY_METRIC_LABELS[targetMetric],
        targetMetric,
        sortOrder: nextOrder,
        active: true,
      });
      setQuestionText('');
      setShortLabel('');
      setFeedback('تمت إضافة السؤال إلى جدول المكالمة بنجاح.');
    } catch {
      setFeedback('تعذر حفظ السؤال حالياً، حاول مرة أخرى.');
    } finally {
      setSaving(false);
    }
  };

  const handleLoadDefaults = async () => {
    if (saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      const baseOrder =
        questions.length > 0 ? Math.max(...questions.map((q) => q.sortOrder)) : 0;
      for (let i = 0; i < DEFAULT_SURVEY_QUESTION_TEMPLATES.length; i++) {
        const tpl = DEFAULT_SURVEY_QUESTION_TEMPLATES[i];
        await onAdd({
          ...tpl,
          sortOrder: baseOrder + i + 1,
        });
      }
      setFeedback('تمت إضافة الأسئلة الـ 4 الأساسية ويمكنك تعديلها أو الإضافة عليها بحرية.');
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (q: SurveyQuestionItem) => {
    setEditingId(q.id);
    setEditQuestionText(q.questionText);
    setEditShortLabel(q.shortLabel);
    setEditMetric(q.targetMetric);
    setEditOrder(q.sortOrder);
  };

  const saveEdit = async (q: SurveyQuestionItem) => {
    if (editQuestionText.trim().length < 3 || saving) return;
    setSaving(true);
    try {
      await onUpdate(q.id, {
        questionText: editQuestionText.trim(),
        shortLabel: editShortLabel.trim() || SURVEY_METRIC_LABELS[editMetric],
        targetMetric: editMetric,
        sortOrder: editOrder,
        active: q.active,
      });
      setEditingId(null);
      setFeedback('تم تعديل السؤال بنجاح.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (q: SurveyQuestionItem) => {
    if (saving) return;
    setSaving(true);
    try {
      await onUpdate(q.id, {
        questionText: q.questionText,
        shortLabel: q.shortLabel,
        targetMetric: q.targetMetric,
        sortOrder: q.sortOrder,
        active: !q.active,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 text-[#06281F]">
      {/* Add Custom Question Form */}
      <form
        onSubmit={handleAddSubmit}
        className="rounded-2xl bg-white p-3.5 sm:p-4 border border-[#065F46]/15 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-extrabold text-[#064E3B] inline-flex items-center gap-1.5">
              <HelpCircle className="w-4 h-4 text-[#9A7520]" />
              <span>أضف سؤال جديد لمكالمة التقييم (المساعد هيقوله بصوته)</span>
            </p>
            <p className="text-[11px] text-[#547166] mt-0.5">
              تقدر تكتب <span className="font-bold text-[#064E3B]">{'{الاسم}'}</span> جوه السؤال عشان
              المساعد ينطق اسم كل دكتور أو معيد تلقائياً
            </p>
          </div>
          {questions.length === 0 && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleLoadDefaults()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] text-[11px] font-bold cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>تحميل الـ 4 أسئلة الافتراضية</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
          <input
            type="text"
            required
            value={questionText}
            onChange={(e) => setQuestionText(e.target.value)}
            placeholder="مثال: من واحد لخمسة، إيه تقييمك لتعامل {الاسم} مع الطلاب في المحاضرة؟"
            className="glass-input lg:col-span-6 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-[#06281F]"
          />
          <input
            type="text"
            value={shortLabel}
            onChange={(e) => setShortLabel(e.target.value)}
            placeholder="عنوان قصير (اختياري)"
            className="glass-input lg:col-span-2 px-3 py-2.5 rounded-xl text-xs text-[#06281F]"
          />
          <select
            value={targetMetric}
            onChange={(e) => setTargetMetric(e.target.value as SurveyTargetMetric)}
            aria-label="المعيار المرتبط بالسؤال"
            className="glass-input lg:col-span-2 px-3 py-2.5 rounded-xl text-xs font-bold text-[#06281F]"
          >
            {(Object.keys(SURVEY_METRIC_LABELS) as SurveyTargetMetric[]).map((m) => (
              <option key={m} value={m}>
                {SURVEY_METRIC_LABELS[m]}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={saving || questionText.trim().length < 3}
            className="lg:col-span-2 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#064E3B] hover:bg-[#047857] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5 text-[#F3DC9B]" />}
            <span>إضافة السؤال</span>
          </button>
        </div>

        {feedback && (
          <p className="text-[11px] font-bold text-[#065F46] bg-[#ECFDF5] border border-[#047857]/20 rounded-xl px-3 py-2">
            {feedback}
          </p>
        )}
      </form>

      {/* Editable Questions Table */}
      <div className="rounded-2xl bg-white border border-[#065F46]/15 overflow-hidden">
        {questions.length === 0 ? (
          <div className="p-6 text-center space-y-1.5">
            <p className="text-sm font-extrabold text-[#064E3B]">
              لم تضف أسئلة مخصصة بعد (المكالمة تستخدم الأسئلة الافتراضية حالياً)
            </p>
            <p className="text-xs text-[#4C6A5F]">
              أضف أسئلتك الخاصة بالأعلى عشان المساعد يسألها بنفس الصياغة والترتيب في كل مكالمة.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#064E3B] text-white">
                  <th className="px-3 py-2.5 text-center font-semibold">ترتيب</th>
                  <th className="px-3 py-2.5 text-right font-semibold">نص السؤال في المكالمة</th>
                  <th className="px-3 py-2.5 text-right font-semibold">المعيار</th>
                  <th className="px-2.5 py-2.5 text-center font-semibold">مفعّل</th>
                  <th className="px-3 py-2.5 text-center font-semibold">تعديل / حذف</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#065F46]/10">
                {questions.map((q) => {
                  const isEditing = editingId === q.id;
                  return (
                    <tr
                      key={q.id}
                      className={q.active ? 'hover:bg-[#ECFDF5]/40' : 'bg-gray-50/80 opacity-65'}
                    >
                      <td className="px-3 py-2.5 text-center font-tabular font-extrabold text-[#065F46]">
                        {isEditing ? (
                          <input
                            type="number"
                            min={1}
                            max={500}
                            value={editOrder}
                            onChange={(e) => setEditOrder(Number(e.target.value) || 1)}
                            className="glass-input w-14 px-2 py-1 rounded-lg text-center text-xs font-tabular"
                          />
                        ) : (
                          q.sortOrder
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-[#06281F]">
                        {isEditing ? (
                          <div className="space-y-1.5">
                            <input
                              type="text"
                              value={editQuestionText}
                              onChange={(e) => setEditQuestionText(e.target.value)}
                              className="glass-input w-full min-w-[200px] px-2.5 py-1.5 rounded-lg text-xs"
                            />
                            <input
                              type="text"
                              value={editShortLabel}
                              onChange={(e) => setEditShortLabel(e.target.value)}
                              placeholder="عنوان مختصر"
                              className="glass-input w-full px-2.5 py-1 rounded-lg text-[11px]"
                            />
                          </div>
                        ) : (
                          <div>
                            <p className="font-bold text-[#064E3B] leading-relaxed">{q.questionText}</p>
                            <p className="text-[11px] text-[#547166] mt-0.5">{q.shortLabel}</p>
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-[#3E5C51] whitespace-nowrap">
                        {isEditing ? (
                          <select
                            value={editMetric}
                            onChange={(e) => setEditMetric(e.target.value as SurveyTargetMetric)}
                            className="glass-input px-2 py-1.5 rounded-lg text-xs"
                          >
                            {(Object.keys(SURVEY_METRIC_LABELS) as SurveyTargetMetric[]).map((m) => (
                              <option key={m} value={m}>
                                {SURVEY_METRIC_LABELS[m]}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="px-2 py-1 rounded-lg bg-[#ECFDF5] text-[#065F46] font-bold text-[11px]">
                            {SURVEY_METRIC_LABELS[q.targetMetric]}
                          </span>
                        )}
                      </td>
                      <td className="px-2.5 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => void toggleActive(q)}
                          className="inline-flex items-center justify-center cursor-pointer"
                          title={q.active ? 'مفعّل في المكالمة' : 'موقوف'}
                        >
                          {q.active ? (
                            <ToggleRight className="w-5 h-5 text-[#047857]" />
                          ) : (
                            <ToggleLeft className="w-5 h-5 text-gray-400" />
                          )}
                        </button>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center justify-center gap-1.5">
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void saveEdit(q)}
                                aria-label="حفظ السؤال"
                                className="p-1.5 rounded-lg bg-[#047857] text-white hover:bg-[#065F46] cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                aria-label="إلغاء"
                                className="p-1.5 rounded-lg bg-gray-100 text-gray-700 hover:bg-gray-200 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => startEdit(q)}
                                aria-label="تعديل السؤال"
                                className="p-1.5 rounded-lg bg-[#ECFDF5] text-[#065F46] hover:bg-[#D1FAE5] cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void onDelete(q.id)}
                                aria-label="حذف السؤال"
                                className="p-1.5 rounded-lg bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
