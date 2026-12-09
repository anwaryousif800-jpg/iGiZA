import { useState, type FormEvent } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  Sparkles,
  Loader2,
  ToggleLeft,
  ToggleRight,
  ClipboardList,
  ArrowUp,
  ArrowDown,
  ListPlus,
} from 'lucide-react';
import {
  DEFAULT_GENERAL_SURVEY_TOPICS,
  FIELD_LIMITS,
  type GeneralSurveyTopicDraftInput,
  type GeneralSurveyTopicItem,
} from '../types/quality';

const GROUP_SUGGESTIONS = [
  'العملية التعليمية',
  'المرافق والتجهيزات',
  'الخدمات الإدارية',
  'مصادر التعلم',
  'تقييمات عامة',
];

interface GeneralSurveyTopicsManagerProps {
  topics: GeneralSurveyTopicItem[];
  onAdd: (input: GeneralSurveyTopicDraftInput) => Promise<void>;
  onUpdate: (id: string, input: GeneralSurveyTopicDraftInput) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function GeneralSurveyTopicsManager({
  topics,
  onAdd,
  onUpdate,
  onDelete,
}: GeneralSurveyTopicsManagerProps) {
  const [topicName, setTopicName] = useState('');
  const [questionText, setQuestionText] = useState('');
  const [questionEditedManually, setQuestionEditedManually] = useState(false);
  const [groupName, setGroupName] = useState('العملية التعليمية');
  const [saving, setSaving] = useState(false);

  // Bulk Quick Add
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkGroup, setBulkGroup] = useState('تقييمات عامة');

  // Inline Edit
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTopicName, setEditTopicName] = useState('');
  const [editQuestionText, setEditQuestionText] = useState('');
  const [editGroupName, setEditGroupName] = useState('');

  const [feedback, setFeedback] = useState<string | null>(null);

  const handleTopicNameChange = (val: string) => {
    setTopicName(val);
    if (!questionEditedManually) {
      const clean = val.trim();
      setQuestionText(clean ? `ما رأيك في ${clean} من واحد لخمسة؟` : '');
    }
  };

  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = topicName.trim();
    if (cleanName.length < 2 || saving) return;
    const cleanQ = questionText.trim() || `ما رأيك في ${cleanName} من واحد لخمسة؟`;

    setSaving(true);
    setFeedback(null);
    try {
      const nextOrder =
        topics.length > 0 ? Math.max(...topics.map((t) => t.sortOrder)) + 1 : 1;
      await onAdd({
        topicName: cleanName,
        questionText: cleanQ,
        groupName: groupName.trim() || 'تقييمات عامة',
        sortOrder: nextOrder,
        active: true,
      });
      setTopicName('');
      setQuestionText('');
      setQuestionEditedManually(false);
      setFeedback(`تمت إضافة البند «${cleanName}» إلى مكالمة التقييم العام بنجاح.`);
    } catch {
      setFeedback('تعذر حفظ البند حالياً، حاول مرة أخرى.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddPreset = async (preset: (typeof DEFAULT_GENERAL_SURVEY_TOPICS)[number]) => {
    if (saving) return;
    const exists = topics.some((t) => t.topicName.trim() === preset.topicName.trim());
    if (exists) {
      setFeedback(`البند «${preset.topicName}» موجود بالفعل في الجدول.`);
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const nextOrder =
        topics.length > 0 ? Math.max(...topics.map((t) => t.sortOrder)) + 1 : 1;
      await onAdd({
        topicName: preset.topicName,
        questionText: preset.questionText,
        groupName: preset.groupName,
        sortOrder: nextOrder,
        active: true,
      });
      setFeedback(`تمت إضافة «${preset.topicName}» بنجاح.`);
    } catch {
      setFeedback('تعذر إضافة البند المقترح حالياً.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddAllPresets = async () => {
    if (saving) return;
    const missing = DEFAULT_GENERAL_SURVEY_TOPICS.filter(
      (p) => !topics.some((t) => t.topicName.trim() === p.topicName.trim())
    );
    if (missing.length === 0) {
      setFeedback('جميع البنود المقترحة مضافة بالفعل في الجدول.');
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      let order = topics.length > 0 ? Math.max(...topics.map((t) => t.sortOrder)) + 1 : 1;
      for (const preset of missing) {
        await onAdd({
          topicName: preset.topicName,
          questionText: preset.questionText,
          groupName: preset.groupName,
          sortOrder: order,
          active: true,
        });
        order += 1;
      }
      setFeedback(`تمت إضافة ${missing.length} بنود جاهزة لمكالمة التقييم العام.`);
    } catch {
      setFeedback('حدث خطأ أثناء إضافة البنود الجاهزة.');
    } finally {
      setSaving(false);
    }
  };

  const handleBulkAdd = async () => {
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length >= 2);
    if (lines.length === 0 || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      let order = topics.length > 0 ? Math.max(...topics.map((t) => t.sortOrder)) + 1 : 1;
      let added = 0;
      for (const line of lines.slice(0, 40)) {
        // Support either "البند" or "البند | السؤال المخصص"
        const [rawName, rawQ] = line.split('|').map((s) => s.trim());
        if (!rawName || rawName.length < 2) continue;
        await onAdd({
          topicName: rawName,
          questionText: rawQ && rawQ.length >= 3 ? rawQ : `ما رأيك في ${rawName} من واحد لخمسة؟`,
          groupName: bulkGroup.trim() || 'تقييمات عامة',
          sortOrder: order,
          active: true,
        });
        order += 1;
        added += 1;
      }
      setBulkText('');
      setBulkOpen(false);
      setFeedback(`تمت إضافة ${added} بند وسؤال دفعة واحدة إلى الجدول.`);
    } catch {
      setFeedback('حدث خطأ أثناء الإضافة الجماعية.');
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (row: GeneralSurveyTopicItem) => {
    setEditingId(row.id);
    setEditTopicName(row.topicName);
    setEditQuestionText(row.questionText);
    setEditGroupName(row.groupName || 'تقييمات عامة');
  };

  const saveEdit = async (row: GeneralSurveyTopicItem) => {
    if (editTopicName.trim().length < 2 || saving) return;
    setSaving(true);
    try {
      await onUpdate(row.id, {
        topicName: editTopicName.trim(),
        questionText:
          editQuestionText.trim() || `ما رأيك في ${editTopicName.trim()} من واحد لخمسة؟`,
        groupName: editGroupName.trim() || 'تقييمات عامة',
        sortOrder: row.sortOrder,
        active: row.active,
      });
      setEditingId(null);
      setFeedback('تم حفظ تعديل البند والسؤال بنجاح.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (row: GeneralSurveyTopicItem) => {
    if (saving) return;
    setSaving(true);
    try {
      await onUpdate(row.id, {
        topicName: row.topicName,
        questionText: row.questionText,
        groupName: row.groupName,
        sortOrder: row.sortOrder,
        active: !row.active,
      });
    } finally {
      setSaving(false);
    }
  };

  const moveOrder = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= topics.length || saving) return;
    const current = topics[index];
    const swapWith = topics[targetIdx];
    setSaving(true);
    try {
      const orderA = current.sortOrder === swapWith.sortOrder ? index + 1 : current.sortOrder;
      const orderB = current.sortOrder === swapWith.sortOrder ? targetIdx + 1 : swapWith.sortOrder;
      await onUpdate(current.id, {
        topicName: current.topicName,
        questionText: current.questionText,
        groupName: current.groupName,
        sortOrder: orderB,
        active: current.active,
      });
      await onUpdate(swapWith.id, {
        topicName: swapWith.topicName,
        questionText: swapWith.questionText,
        groupName: swapWith.groupName,
        sortOrder: orderA,
        active: swapWith.active,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 text-[#06281F]">
      {/* Add Single General Topic & Spoken Question Form */}
      <form
        onSubmit={handleAddSubmit}
        className="rounded-2xl bg-white p-3.5 sm:p-4 border border-[#065F46]/15 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-[#065F46]" />
            <h4 className="text-xs sm:text-sm font-extrabold text-[#064E3B]">
              أضف أي بند أو سؤال تقييم (غير الدكاترة)
            </h4>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleAddAllPresets()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#FCF8EC] hover:bg-[#F5E6B8] text-[#856212] border border-[#C8A24A]/45 text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>إضافة بنود جاهزة</span>
            </button>
            <button
              type="button"
              onClick={() => setBulkOpen((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#065F46] text-[11px] font-extrabold cursor-pointer"
            >
              <ListPlus className="w-3.5 h-3.5" />
              <span>{bulkOpen ? 'إغلاق الإضافة الجماعية' : 'إضافة عدة بنود مرة واحدة'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-4">
            <label className="block text-[11px] font-bold text-[#4C6A5F] mb-1">
              اسم البند / الحاجة اللي هتتقيّم *
            </label>
            <input
              type="text"
              required
              minLength={FIELD_LIMITS.topicName.min}
              maxLength={FIELD_LIMITS.topicName.max}
              value={topicName}
              onChange={(e) => handleTopicNameChange(e.target.value)}
              placeholder="مثال: المقرر الدراسي، المعامل، شؤون الطلاب"
              className="w-full px-3 py-2 rounded-xl border border-[#065F46]/20 bg-[#F8FCFA] text-xs font-bold text-[#06281F] focus:outline-none focus:border-[#065F46]"
            />
          </div>

          <div className="sm:col-span-5">
            <label className="block text-[11px] font-bold text-[#4C6A5F] mb-1">
              السؤال اللي هيسأله المساعد في المكالمة *
            </label>
            <input
              type="text"
              required
              minLength={FIELD_LIMITS.questionText.min}
              maxLength={FIELD_LIMITS.questionText.max}
              value={questionText}
              onChange={(e) => {
                setQuestionText(e.target.value);
                setQuestionEditedManually(e.target.value.trim().length > 0);
              }}
              placeholder="مثال: ما رأيك في المقرر الدراسي وجودة محتواه من واحد لخمسة؟"
              className="w-full px-3 py-2 rounded-xl border border-[#065F46]/20 bg-[#F8FCFA] text-xs font-semibold text-[#06281F] focus:outline-none focus:border-[#065F46]"
            />
          </div>

          <div className="sm:col-span-3">
            <label className="block text-[11px] font-bold text-[#4C6A5F] mb-1">
              المجموعة (اختياري)
            </label>
            <input
              type="text"
              list="general-topic-group-suggestions"
              maxLength={FIELD_LIMITS.topicGroup.max}
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="مثال: العملية التعليمية"
              className="w-full px-3 py-2 rounded-xl border border-[#065F46]/20 bg-[#F8FCFA] text-xs font-semibold text-[#06281F] focus:outline-none focus:border-[#065F46]"
            />
            <datalist id="general-topic-group-suggestions">
              {GROUP_SUGGESTIONS.map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
          </div>
        </div>

        {/* One-Click Preset Chips */}
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="text-[11px] font-bold text-[#547166]">إضافة سريعة:</span>
          {DEFAULT_GENERAL_SURVEY_TOPICS.map((preset) => {
            const added = topics.some((t) => t.topicName.trim() === preset.topicName.trim());
            return (
              <button
                key={preset.topicName}
                type="button"
                disabled={saving || added}
                onClick={() => void handleAddPreset(preset)}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                  added
                    ? 'bg-[#ECFDF5] border-[#047857]/25 text-[#047857] opacity-70 cursor-default'
                    : 'bg-white border-[#065F46]/20 text-[#064E3B] hover:bg-[#FCF8EC] hover:border-[#C8A24A]'
                }`}
              >
                {added ? `✓ ${preset.topicName}` : `+ ${preset.topicName}`}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="text-[11px] text-[#547166]">
            كل بند يتقيّم في المكالمة بيتسجّل تلقائياً في «جدول التقييمات الأخرى (غير الدكاترة)»
          </span>
          <button
            type="submit"
            disabled={saving || topicName.trim().length < 2}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#064E3B] hover:bg-[#047857] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            <span>إضافة البند للمكالمة</span>
          </button>
        </div>

        {bulkOpen && (
          <div className="pt-3 border-t border-[#065F46]/12 space-y-2">
            <p className="text-[11px] font-bold text-[#064E3B]">
              اكتب كل بند في سطر (أو اكتب: اسم البند | صيغة السؤال):
            </p>
            <textarea
              rows={3}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={
                'المقرر الدراسي | ما رأيك في المقرر الدراسي من واحد لخمسة؟\nالمعامل والقاعات\nشؤون الطلاب'
              }
              className="w-full px-3 py-2 rounded-xl border border-[#065F46]/20 bg-[#F8FCFA] text-xs text-[#06281F] focus:outline-none focus:border-[#065F46]"
            />
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={bulkGroup}
                onChange={(e) => setBulkGroup(e.target.value)}
                placeholder="المجموعة الافتراضية"
                className="px-3 py-1.5 rounded-xl border border-[#065F46]/20 bg-white text-xs font-semibold"
              />
              <button
                type="button"
                disabled={saving || !bulkText.trim()}
                onClick={() => void handleBulkAdd()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#C8A24A] hover:brightness-105 text-[#042F24] text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>حفظ كل السطور</span>
              </button>
            </div>
          </div>
        )}
      </form>

      {feedback && (
        <div className="px-3.5 py-2 rounded-xl bg-[#ECFDF5] border border-[#047857]/25 text-xs font-bold text-[#065F46]">
          {feedback}
        </div>
      )}

      {/* Editable General Survey Topics Table */}
      <div className="rounded-2xl bg-white border border-[#065F46]/15 overflow-hidden">
        <div className="px-4 py-2.5 bg-[#F4FAF7] border-b border-[#065F46]/12 flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold text-[#064E3B]">
            بنود وأسئلة المكالمة العامة ({topics.length})
          </span>
          <span className="text-[11px] font-bold text-[#547166]">
            المفعّل: {topics.filter((t) => t.active).length} من {topics.length}
          </span>
        </div>

        {topics.length === 0 ? (
          <div className="p-6 text-center space-y-2">
            <p className="text-xs font-extrabold text-[#064E3B]">
              لم تضف أي بنود للتقييم العام بعد
            </p>
            <p className="text-[11px] text-[#547166]">
              اكتب اسم أي بند فوق (زي «المقرر الدراسي» أو «المعامل») أو اضغط «إضافة بنود جاهزة» لتبدأ المكالمة فوراً.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#064E3B] text-white">
                  <th className="px-2.5 py-2 text-center font-bold w-14">ترتيب</th>
                  <th className="px-3 py-2 text-right font-bold min-w-[130px]">البند المقيّم</th>
                  <th className="px-3 py-2 text-right font-bold min-w-[220px]">السؤال في المكالمة</th>
                  <th className="px-3 py-2 text-right font-bold min-w-[110px]">المجموعة</th>
                  <th className="px-2.5 py-2 text-center font-bold w-20">الحالة</th>
                  <th className="px-2.5 py-2 text-center font-bold w-24">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#065F46]/10">
                {topics.map((row, idx) => {
                  const isEditing = editingId === row.id;
                  return (
                    <tr
                      key={row.id}
                      className={`${row.active ? 'bg-white' : 'bg-[#F9FAFB] opacity-65'} hover:bg-[#ECFDF5]/40`}
                    >
                      <td className="px-2 py-2 text-center">
                        <div className="inline-flex items-center gap-0.5">
                          <button
                            type="button"
                            disabled={saving || idx === 0}
                            onClick={() => void moveOrder(idx, -1)}
                            aria-label="تحريك لأعلى"
                            className="p-1 rounded-lg text-[#065F46] hover:bg-[#ECFDF5] disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={saving || idx === topics.length - 1}
                            onClick={() => void moveOrder(idx, 1)}
                            aria-label="تحريك لأسفل"
                            className="p-1 rounded-lg text-[#065F46] hover:bg-[#ECFDF5] disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>

                      <td className="px-3 py-2">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editTopicName}
                            onChange={(e) => setEditTopicName(e.target.value)}
                            className="w-full px-2 py-1 rounded-lg border border-[#065F46]/30 text-xs font-bold"
                          />
                        ) : (
                          <span className="font-extrabold text-[#064E3B]">{row.topicName}</span>
                        )}
                      </td>

                      <td className="px-3 py-2">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editQuestionText}
                            onChange={(e) => setEditQuestionText(e.target.value)}
                            className="w-full px-2 py-1 rounded-lg border border-[#065F46]/30 text-xs"
                          />
                        ) : (
                          <span className="text-[#183A2F] leading-relaxed">{row.questionText}</span>
                        )}
                      </td>

                      <td className="px-3 py-2">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editGroupName}
                            onChange={(e) => setEditGroupName(e.target.value)}
                            className="w-full px-2 py-1 rounded-lg border border-[#065F46]/30 text-xs"
                          />
                        ) : (
                          <span className="text-[#547166] font-semibold">
                            {row.groupName || 'تقييمات عامة'}
                          </span>
                        )}
                      </td>

                      <td className="px-2.5 py-2 text-center">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void toggleActive(row)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer"
                          title={row.active ? 'إيقاف مؤقتاً' : 'تفعيل في المكالمة'}
                        >
                          {row.active ? (
                            <>
                              <ToggleRight className="w-5 h-5 text-[#047857]" />
                              <span className="text-[#047857]">مفعّل</span>
                            </>
                          ) : (
                            <>
                              <ToggleLeft className="w-5 h-5 text-[#9CA3AF]" />
                              <span className="text-[#6B7280]">موقوف</span>
                            </>
                          )}
                        </button>
                      </td>

                      <td className="px-2.5 py-2 text-center">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void saveEdit(row)}
                              aria-label="حفظ التعديل"
                              className="p-1.5 rounded-lg bg-[#064E3B] text-white hover:bg-[#047857] cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              aria-label="إلغاء"
                              className="p-1.5 rounded-lg bg-[#F3F4F6] text-[#4B5563] hover:bg-[#E5E7EB] cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEdit(row)}
                              aria-label="تعديل البند"
                              className="p-1.5 rounded-lg text-[#065F46] hover:bg-[#ECFDF5] cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void onDelete(row.id)}
                              aria-label="حذف البند"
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
    </div>
  );
}
