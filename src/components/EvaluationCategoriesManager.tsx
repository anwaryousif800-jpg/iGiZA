import { useState, type FormEvent } from 'react';
import {
  FolderPlus,
  Layers,
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  ClipboardCheck,
  FileSpreadsheet,
  Loader2,
  Sparkles,
} from 'lucide-react';
import {
  DEFAULT_CUSTOM_CATEGORY_PRESETS,
  FIELD_LIMITS,
  type EvaluationCategoryDraftInput,
  type EvaluationCategoryItem,
  type PerformanceEvaluation,
} from '../types/quality';
import { GlassIcon } from './GlassIcon';

interface EvaluationCategoriesManagerProps {
  categories: EvaluationCategoryItem[];
  evaluations: PerformanceEvaluation[];
  onAddCategory: (input: EvaluationCategoryDraftInput) => Promise<string | void>;
  onUpdateCategory: (id: string, input: EvaluationCategoryDraftInput) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
  onOpenCategoryEvaluations: (categoryId: string) => void;
  onAddEvaluationInCategory: (categoryId: string) => void;
  onNotify: (msg: string) => void;
}

export function EvaluationCategoriesManager({
  categories,
  evaluations,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  onOpenCategoryEvaluations,
  onAddEvaluationInCategory,
  onNotify,
}: EvaluationCategoriesManagerProps) {
  const [name, setName] = useState('');
  const [itemLabel, setItemLabel] = useState('');
  const [saving, setSaving] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editItemLabel, setEditItemLabel] = useState('');

  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const countByCategory = (categoryId: string) =>
    evaluations.filter((ev) => ev.academicCategory === categoryId).length;

  const uniqueItemsByCategory = (categoryId: string) =>
    new Set(
      evaluations.filter((ev) => ev.academicCategory === categoryId).map((ev) => ev.facultyName)
    ).size;

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (cleanName.length < FIELD_LIMITS.categoryName.min || saving) return;

    if (categories.some((c) => c.name.trim() === cleanName)) {
      onNotify(`الفئة «${cleanName}» موجودة بالفعل.`);
      return;
    }

    setSaving(true);
    try {
      await onAddCategory({
        name: cleanName,
        itemLabel: itemLabel.trim() || cleanName,
        sortOrder: (categories.length + 1) * 10,
      });
      setName('');
      setItemLabel('');
      onNotify(`تمت إضافة فئة التقييم «${cleanName}» بنجاح وظهرت الآن في القائمة والفلاتر.`);
    } finally {
      setSaving(false);
    }
  };

  const handleAddPreset = async (preset: { name: string; itemLabel: string }) => {
    if (saving) return;
    if (categories.some((c) => c.name.trim() === preset.name.trim())) {
      onNotify(`الفئة «${preset.name}» مضافة بالفعل.`);
      return;
    }
    setSaving(true);
    try {
      await onAddCategory({
        name: preset.name,
        itemLabel: preset.itemLabel,
        sortOrder: (categories.length + 1) * 10,
      });
      onNotify(`تمت إضافة فئة «${preset.name}» بنجاح.`);
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (cat: EvaluationCategoryItem) => {
    setEditingId(cat.id);
    setEditName(cat.name);
    setEditItemLabel(cat.itemLabel);
    setPendingDeleteId(null);
  };

  const saveEdit = async (cat: EvaluationCategoryItem) => {
    const cleanName = editName.trim();
    if (cleanName.length < FIELD_LIMITS.categoryName.min || saving) return;
    setSaving(true);
    try {
      await onUpdateCategory(cat.id, {
        name: cleanName,
        itemLabel: editItemLabel.trim() || cleanName,
        sortOrder: cat.sortOrder,
      });
      setEditingId(null);
      onNotify(`تم تحديث اسم الفئة إلى «${cleanName}».`);
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async (cat: EvaluationCategoryItem) => {
    if (saving) return;
    setSaving(true);
    try {
      await onDeleteCategory(cat.id);
      setPendingDeleteId(null);
    } finally {
      setSaving(false);
    }
  };

  const availablePresets = DEFAULT_CUSTOM_CATEGORY_PRESETS.filter(
    (preset) => !categories.some((c) => c.name.trim() === preset.name.trim())
  );

  return (
    <div className="space-y-6">
      {/* Header & Create Custom Category Card */}
      <div className="glass-panel rounded-[26px] overflow-hidden">
        <div className="px-6 py-5 border-b border-[#065F46]/10 bg-gradient-to-l from-[#ECFDF5]/60 via-white/40 to-[#FCF8EC]/60 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <GlassIcon variant="gold-mist" size="md">
              <Layers className="w-5 h-5" />
            </GlassIcon>
            <div>
              <h2 className="text-lg font-extrabold text-[#064E3B]">
                فئات ومجالات التقييم المخصصة
              </h2>
              <p className="text-xs text-[#4C6A5F] mt-0.5 leading-relaxed">
                أضف أي مجالات تقييم أخرى بجانب أعضاء هيئة التدريس والهيئة المعاونة (مثل الموظفين،
                المعامل والقاعات، شؤون الطلاب، المكتبة، النظافة والمرافق) لتظهر كأقسام مستقلة في
                التطبيق والتقارير.
              </p>
            </div>
          </div>
          <div className="text-xs font-extrabold text-[#065F46] bg-[#ECFDF5] border border-[#047857]/20 px-3.5 py-2 rounded-xl font-tabular">
            {categories.length} فئة مخصصة + 2 أساسية
          </div>
        </div>

        {/* Add Form */}
        <form onSubmit={handleAdd} className="p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
            <div className="md:col-span-5">
              <label className="block text-xs font-bold text-[#064E3B] mb-1.5">
                اسم فئة التقييم الجديدة
              </label>
              <input
                type="text"
                required
                minLength={FIELD_LIMITS.categoryName.min}
                maxLength={FIELD_LIMITS.categoryName.max}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثال: الموظفين والإداريين، المعامل والقاعات، شؤون الطلاب..."
                className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm text-[#06281F]"
              />
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-bold text-[#064E3B] mb-1.5">
                مسمى العنصر بداخلها (اختياري)
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.categoryItemLabel.max}
                value={itemLabel}
                onChange={(e) => setItemLabel(e.target.value)}
                placeholder="مثال: موظف إداري، معمل / قاعة، خدمة طلابية"
                className="glass-input w-full px-3.5 py-2.5 rounded-xl text-sm text-[#06281F]"
              />
            </div>

            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={saving || name.trim().length < FIELD_LIMITS.categoryName.min}
                className="btn-gold-glass w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold disabled:opacity-50 cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FolderPlus className="w-4 h-4 text-[#042F24]" />
                )}
                <span>إضافة الفئة</span>
              </button>
            </div>
          </div>

          {/* One-Click Quick Presets */}
          {availablePresets.length > 0 && (
            <div className="pt-4 border-t border-[#065F46]/10 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#4C6A5F]">
                <Sparkles className="w-3.5 h-3.5 text-[#9A7520]" />
                <span>أو أضف فئة جاهزة بنقرة واحدة (ويمكنك تعديل اسمها في أي وقت):</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {availablePresets.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    disabled={saving}
                    onClick={() => void handleAddPreset(preset)}
                    title={preset.hint}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#065F46]/16 hover:border-[#C8A24A] hover:bg-[#FCF8EC] text-xs font-bold text-[#064E3B] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#047857]" />
                    <span>{preset.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </form>
      </div>

      {/* Active Custom Categories Grid */}
      <div className="glass-panel rounded-[26px] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-extrabold text-[#064E3B]">الفئات المخصصة المضافة</h3>
          <span className="text-xs text-[#547166]">
            كل فئة تظهر تلقائياً في القائمة الجانبية، نموذج التقييم، المكالمة الصوتية، وإكسيل
          </span>
        </div>

        {categories.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#065F46]/25 bg-white/60 p-8 text-center space-y-2">
            <p className="text-sm font-extrabold text-[#064E3B]">
              لم تضف أي فئات تقييم مخصصة بعد
            </p>
            <p className="text-xs text-[#4C6A5F] max-w-md mx-auto leading-relaxed">
              اكتب اسم أي فئة تريد تقييمها بالأعلى (مثل: الموظفين، المعامل والقاعات، المكتبة،
              الخدمات الطلابية) أو اضغط على أي اقتراح جاهز لإضافتها فوراً.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {categories.map((cat) => {
              const isEditing = editingId === cat.id;
              const isConfirmingDelete = pendingDeleteId === cat.id;
              const evalCount = countByCategory(cat.id);
              const itemCount = uniqueItemsByCategory(cat.id);

              return (
                <div
                  key={cat.id}
                  className="rounded-2xl bg-white border border-[#065F46]/15 p-4 flex flex-col justify-between gap-4 shadow-[0_6px_18px_-12px_rgba(4,47,36,0.2)]"
                >
                  {isEditing ? (
                    <div className="space-y-3">
                      <div>
                        <label className="block text-[11px] font-bold text-[#064E3B] mb-1">
                          اسم الفئة
                        </label>
                        <input
                          type="text"
                          value={editName}
                          maxLength={FIELD_LIMITS.categoryName.max}
                          onChange={(e) => setEditName(e.target.value)}
                          className="glass-input w-full px-3 py-2 rounded-xl text-xs font-bold text-[#06281F]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#064E3B] mb-1">
                          مسمى العنصر
                        </label>
                        <input
                          type="text"
                          value={editItemLabel}
                          maxLength={FIELD_LIMITS.categoryItemLabel.max}
                          onChange={(e) => setEditItemLabel(e.target.value)}
                          className="glass-input w-full px-3 py-2 rounded-xl text-xs text-[#06281F]"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#065F46]/20 text-xs font-bold text-[#4C6A5F] hover:bg-gray-50 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>إلغاء</span>
                        </button>
                        <button
                          type="button"
                          disabled={saving || editName.trim().length < 2}
                          onClick={() => void saveEdit(cat)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#065F46] text-white text-xs font-bold hover:bg-[#047857] cursor-pointer disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>حفظ</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="text-sm font-extrabold text-[#064E3B] leading-snug">
                            {cat.name}
                          </h4>
                          <p className="text-[11px] text-[#547166] mt-0.5">
                            مسمى العنصر: <span className="font-bold text-[#065F46]">{cat.itemLabel}</span>
                          </p>
                          <p className="text-[11px] text-[#4C6A5F] mt-1.5 font-tabular">
                            <span className="font-extrabold text-[#9A7520]">{evalCount}</span> تقييم
                            مسجل · <span className="font-extrabold text-[#065F46]">{itemCount}</span>{' '}
                            عنصر
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEdit(cat)}
                            aria-label={`تعديل ${cat.name}`}
                            className="p-1.5 rounded-lg text-[#4C6A5F] hover:bg-[#ECFDF5] hover:text-[#065F46] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingDeleteId(isConfirmingDelete ? null : cat.id)
                            }
                            aria-label={`حذف ${cat.name}`}
                            className="p-1.5 rounded-lg text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {isConfirmingDelete ? (
                        <div className="p-2.5 rounded-xl bg-[#FEF2F2] border border-[#DC2626]/20 space-y-2">
                          <p className="text-[11px] font-bold text-[#991B1B] leading-relaxed">
                            هل تريد حذف الفئة «{cat.name}»؟
                            {evalCount > 0
                              ? ` (تبقى السجلات المسجلة (${evalCount}) محفوظة في الجدول الشامل)`
                              : ''}
                          </p>
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setPendingDeleteId(null)}
                              className="px-2.5 py-1 rounded-lg bg-white border border-gray-200 text-[11px] font-bold text-gray-700 cursor-pointer"
                            >
                              تراجع
                            </button>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void confirmDelete(cat)}
                              className="px-2.5 py-1 rounded-lg bg-[#DC2626] text-white text-[11px] font-bold hover:bg-[#B91C1C] cursor-pointer disabled:opacity-50"
                            >
                              تأكيد الحذف
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#065F46]/10">
                          <button
                            type="button"
                            onClick={() => onAddEvaluationInCategory(cat.id)}
                            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-[#FCF8EC] hover:bg-[#FEF3C7] border border-[#C8A24A]/40 text-[#6E4F0E] text-[11px] font-extrabold cursor-pointer"
                          >
                            <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
                            <span>تقييم جديد</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenCategoryEvaluations(cat.id)}
                            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#047857]/20 text-[#064E3B] text-[11px] font-extrabold cursor-pointer"
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                            <span>عرض السجل</span>
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
