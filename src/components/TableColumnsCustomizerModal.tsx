import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Eye,
  EyeOff,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import type { SurveyCriterionItem } from '../types/quality';
import {
  loadTableColumnsPreferences,
  resetScopeColumnsToDefault,
  saveTableColumnsPreferences,
  type ReportTableScope,
  type TableColumnSetting,
  type TableColumnsPreferences,
} from '../lib/tableColumnsConfig';

interface TableColumnsCustomizerModalProps {
  open: boolean;
  initialScope: ReportTableScope;
  surveyCriteria: SurveyCriterionItem[];
  onClose: () => void;
  onSaved?: (prefs: TableColumnsPreferences) => void;
}

export function TableColumnsCustomizerModal({
  open,
  initialScope,
  surveyCriteria,
  onClose,
  onSaved,
}: TableColumnsCustomizerModalProps) {
  const [activeScope, setActiveScope] = useState<ReportTableScope>(initialScope);
  const [draft, setDraft] = useState<TableColumnsPreferences>(() =>
    loadTableColumnsPreferences(surveyCriteria)
  );
  const [newColumnName, setNewColumnName] = useState('');

  useEffect(() => {
    if (open) {
      setActiveScope(initialScope);
      setDraft(loadTableColumnsPreferences(surveyCriteria));
      setNewColumnName('');
    }
  }, [open, initialScope, surveyCriteria]);

  if (!open) return null;

  const scopeConfig = draft[activeScope];
  const visibleCount = scopeConfig.columns.filter((c) => c.visible).length;

  const updateScope = (updater: (prev: typeof scopeConfig) => typeof scopeConfig) => {
    setDraft((prev) => ({
      ...prev,
      [activeScope]: updater(prev[activeScope]),
    }));
  };

  const toggleColumn = (key: string) => {
    updateScope((prev) => {
      const target = prev.columns.find((c) => c.key === key);
      if (!target) return prev;
      // Prevent hiding the last remaining visible column
      if (target.visible && prev.columns.filter((c) => c.visible).length <= 1) {
        return prev;
      }
      return {
        ...prev,
        columns: prev.columns.map((c) => (c.key === key ? { ...c, visible: !c.visible } : c)),
      };
    });
  };

  const renameColumn = (key: string, label: string) => {
    updateScope((prev) => ({
      ...prev,
      columns: prev.columns.map((c) => (c.key === key ? { ...c, label } : c)),
    }));
  };

  const moveColumn = (index: number, direction: -1 | 1) => {
    updateScope((prev) => {
      const targetIdx = index + direction;
      if (targetIdx < 0 || targetIdx >= prev.columns.length) return prev;
      const nextCols = [...prev.columns];
      const [moved] = nextCols.splice(index, 1);
      nextCols.splice(targetIdx, 0, moved);
      return { ...prev, columns: nextCols };
    });
  };

  const deleteCustomColumn = (key: string) => {
    updateScope((prev) => ({
      ...prev,
      columns: prev.columns.filter((c) => c.key !== key),
    }));
  };

  const handleAddCustomColumn = () => {
    const trimmed = newColumnName.trim();
    if (!trimmed) return;
    const customCol: TableColumnSetting = {
      key: `custom:${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: trimmed.slice(0, 60),
      defaultLabel: trimmed.slice(0, 60),
      visible: true,
      align: 'center',
      isCustomBlank: true,
    };
    updateScope((prev) => ({
      ...prev,
      columns: [...prev.columns, customCol],
    }));
    setNewColumnName('');
  };

  const handleResetActiveScope = () => {
    const reset = resetScopeColumnsToDefault(draft, activeScope, surveyCriteria);
    setDraft(reset);
    onSaved?.(reset);
  };

  const handleSaveAndClose = () => {
    const saved = saveTableColumnsPreferences(draft, surveyCriteria);
    onSaved?.(saved);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#042F24]/50 backdrop-blur-md p-3 sm:p-5 no-print"
      role="dialog"
      aria-modal="true"
      aria-label="تخصيص خانات الجدول والتقرير المطبوع"
    >
      <div
        className="glass-panel bg-white/97 rounded-[24px] w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-[0_30px_80px_-20px_rgba(4,47,36,0.45)]"
        dir="rtl"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#065F46]/12 flex items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#ECFDF5] border border-[#065F46]/15 flex items-center justify-center text-[#064E3B] shrink-0">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-[#064E3B] truncate">
                تخصيص خانات الجدول والتقرير المطبوع
              </h2>
              <p className="text-[11px] text-[#4C6A5F]">
                تحكّم في أسماء الخانات وترتيبها وإظهارها أو إخفائها في الجدول وورقة الطباعة
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-8 h-8 rounded-xl flex items-center justify-center text-[#4C6A5F] hover:bg-[#ECFDF5] hover:text-[#064E3B] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scope Switcher */}
        <div className="px-5 pt-4 pb-2 bg-[#F8FAF9] border-b border-[#065F46]/10 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center p-1 bg-white rounded-xl border border-[#065F46]/14">
            <button
              type="button"
              onClick={() => setActiveScope('academic')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                activeScope === 'academic'
                  ? 'bg-[#064E3B] text-white'
                  : 'text-[#4C6A5F] hover:text-[#064E3B]'
              }`}
            >
              جدول الدكاترة والمعيدين
            </button>
            <button
              type="button"
              onClick={() => setActiveScope('general')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                activeScope === 'general'
                  ? 'bg-[#064E3B] text-white'
                  : 'text-[#4C6A5F] hover:text-[#064E3B]'
              }`}
            >
              جدول التقييمات الأخرى
            </button>
          </div>
          <span className="text-[11px] font-bold text-[#065F46]">
            {visibleCount} خانات ظاهرة من {scopeConfig.columns.length}
          </span>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Custom Report & Table Titles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-[#F4F9F6] border border-[#065F46]/12">
            <div>
              <label className="block text-[11px] font-bold text-[#064E3B] mb-1">
                عنوان التقرير الرئيسي (أعلى الورقة)
              </label>
              <input
                type="text"
                value={scopeConfig.reportTitle}
                onChange={(e) =>
                  updateScope((prev) => ({ ...prev, reportTitle: e.target.value }))
                }
                maxLength={140}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#065F46]/18 text-xs font-bold text-[#06281F] focus:outline-none focus:border-[#065F46]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#064E3B] mb-1">
                عنوان الجدول في الورقة
              </label>
              <input
                type="text"
                value={scopeConfig.tableTitle}
                onChange={(e) =>
                  updateScope((prev) => ({ ...prev, tableTitle: e.target.value }))
                }
                maxLength={140}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#065F46]/18 text-xs font-bold text-[#06281F] focus:outline-none focus:border-[#065F46]"
              />
            </div>
          </div>

          {/* Columns List */}
          <div className="space-y-2">
            <p className="text-xs font-extrabold text-[#064E3B]">
              خانات رأس الجدول (عدّل الاسم، أخفِ، أو غيّر الترتيب بحرية):
            </p>
            {scopeConfig.columns.map((col, idx) => (
              <div
                key={col.key}
                className={`flex items-center gap-2 p-2.5 rounded-xl border transition-colors ${
                  col.visible
                    ? 'bg-white border-[#065F46]/16'
                    : 'bg-[#F1F5F9]/80 border-[#CBD5E1]/60 opacity-75'
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleColumn(col.key)}
                  title={col.visible ? 'إخفاء هذه الخانة' : 'إظهار هذه الخانة'}
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                    col.visible
                      ? 'bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5]'
                      : 'bg-slate-200 text-slate-500 hover:bg-slate-300'
                  }`}
                >
                  {col.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                </button>

                <input
                  type="text"
                  value={col.label}
                  onChange={(e) => renameColumn(col.key, e.target.value)}
                  maxLength={60}
                  aria-label={`اسم الخانة ${col.defaultLabel}`}
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[#F8FAF9] border border-[#065F46]/14 text-xs font-bold text-[#06281F] focus:bg-white focus:outline-none focus:border-[#065F46]"
                />

                {col.isCriterion && (
                  <span className="hidden sm:inline-block px-2 py-0.5 rounded-md bg-[#FEF3C7] text-[#92400E] text-[10px] font-bold shrink-0">
                    معيار
                  </span>
                )}

                {col.isCustomBlank && (
                  <button
                    type="button"
                    onClick={() => deleteCustomColumn(col.key)}
                    title="حذف الخانة المخصصة"
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-[#DC2626] hover:bg-[#FEE2E2] cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveColumn(idx, -1)}
                    title="تحريك لأعلى (يمين الجدول)"
                    className="w-7 h-7 rounded-lg border border-[#065F46]/15 bg-white flex items-center justify-center text-[#064E3B] hover:bg-[#ECFDF5] disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === scopeConfig.columns.length - 1}
                    onClick={() => moveColumn(idx, 1)}
                    title="تحريك لأسفل (يسار الجدول)"
                    className="w-7 h-7 rounded-lg border border-[#065F46]/15 bg-white flex items-center justify-center text-[#064E3B] hover:bg-[#ECFDF5] disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Add Extra Blank Column for Printed Sheet (e.g. التوقيع / ملاحظات العميد) */}
          <div className="p-3.5 rounded-2xl bg-[#FCF8EC] border border-[#D4AF4A]/35 space-y-2">
            <label className="block text-xs font-extrabold text-[#78530E]">
              إضافة خانة إضافية جديدة في الجدول (مثلاً: التوقيع، القاعة، توصية العميد)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newColumnName}
                onChange={(e) => setNewColumnName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomColumn();
                  }
                }}
                placeholder="اكتب اسم الخانة الجديدة..."
                maxLength={60}
                className="flex-1 px-3 py-2 rounded-xl bg-white border border-[#D4AF4A]/45 text-xs font-semibold text-[#06281F] focus:outline-none focus:border-[#9A7520]"
              />
              <button
                type="button"
                onClick={handleAddCustomColumn}
                disabled={!newColumnName.trim()}
                className="btn-gold-glass inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold disabled:opacity-45 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة خانة</span>
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#065F46]/12 bg-white flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleResetActiveScope}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-[#4C6A5F] hover:bg-[#F1F5F9] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>استعادة الافتراضي</span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-[#4C6A5F] hover:bg-[#F1F5F9] cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={handleSaveAndClose}
              className="btn-emerald-glass inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer"
            >
              <Check className="w-4 h-4 text-[#F3DC9B]" />
              <span>حفظ وتطبيق فوراً</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
