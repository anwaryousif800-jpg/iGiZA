import type { PerformanceEvaluation, SurveyCriterionItem } from '../types/quality';
import { getCategoryLabel, getQualitativePresetForScore } from '../types/quality';
import {
  extractGeneralTopicRatingOutOfFive,
  resolveCriterionScoreForEvaluation,
  resolveTableCriteriaColumns,
  type EditableSurveyCriterionOption,
} from './surveyCallEngine';

export type ReportTableScope = 'academic' | 'general';

export interface TableColumnSetting {
  key: string;
  label: string;
  defaultLabel: string;
  visible: boolean;
  align: 'right' | 'center';
  isCriterion?: boolean;
  criterionId?: string;
  isCustomBlank?: boolean;
}

export interface TableScopeConfig {
  reportTitle: string;
  tableTitle: string;
  columns: TableColumnSetting[];
}

export interface TableColumnsPreferences {
  academic: TableScopeConfig;
  general: TableScopeConfig;
}

export const TABLE_COLUMNS_STORAGE_KEY = 'giza_table_columns_config_v1';
export const TABLE_COLUMNS_CHANGED_EVENT = 'giza-table-columns-changed';

export const DEFAULT_ACADEMIC_REPORT_TITLE =
  'تقرير وحدة ضمان الجودة لتقييم أداء أعضاء هيئة التدريس والهيئة المعاونة';
export const DEFAULT_ACADEMIC_TABLE_TITLE =
  'جدول سجل تقييم أداء أعضاء هيئة التدريس والهيئة المعاونة';

export const DEFAULT_GENERAL_REPORT_TITLE =
  'تقرير وحدة ضمان الجودة — التقييمات العامة والخدمات الأخرى';
export const DEFAULT_GENERAL_TABLE_TITLE =
  'جدول سجل التقييمات الأخرى (غير الدكاترة والمعيدين)';

const COURSE_CRITERION_NORMALIZED_SET = new Set([
  'المقرر',
  'مقرر',
  'المقرر الدراسي',
  'مقرر دراسي',
  'المقررات',
  'المقررات الدراسيه',
  'المقررات الدراسية',
  'مقررات دراسيه',
  'مقررات دراسية',
  'تقييم المقرر',
  'تقييم المقرر الدراسي',
]);

function normalizeArabicTitle(input: string): string {
  return String(input ?? '')
    .trim()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ');
}

/**
 * Returns true if a criterion label refers to «المقرر» or «المقرر الدراسي».
 * Course evaluations belong strictly to the General/Other Evaluations table
 * and must NEVER pollute the Academic Faculty/Assistants printed report.
 */
export function isExcludedCourseCriterionLabel(label: string): boolean {
  const norm = normalizeArabicTitle(label);
  if (!norm) return false;
  if (COURSE_CRITERION_NORMALIZED_SET.has(norm)) return true;
  if (norm === 'المقرر الدراسي' || norm === 'مقرر دراسي') return true;
  // Also match normalized 'ه' variant
  if (
    norm === 'المقرر الدراسي' ||
    norm === 'المقرر' ||
    norm === 'مقرر' ||
    norm.startsWith('المقرر الدراسي ')
  ) {
    return true;
  }
  return false;
}

/**
 * Filters active survey criteria for the Academic (Faculty & Assistants) table & report,
 * removing any «المقرر» / «المقرر الدراسي» criterion so it never appears in faculty reports.
 */
export function filterAcademicCriteriaColumns(
  cols: EditableSurveyCriterionOption[]
): EditableSurveyCriterionOption[] {
  return cols.filter((col) => !isExcludedCourseCriterionLabel(col.label));
}

export function buildDefaultAcademicColumns(
  surveyCriteria: SurveyCriterionItem[] = []
): TableColumnSetting[] {
  const criteriaCols = filterAcademicCriteriaColumns(resolveTableCriteriaColumns(surveyCriteria));
  return [
    { key: 'name', label: 'الاسم', defaultLabel: 'الاسم', visible: true, align: 'right' },
    { key: 'category', label: 'الفئة', defaultLabel: 'الفئة', visible: true, align: 'right' },
    {
      key: 'department',
      label: 'القسم العلمي',
      defaultLabel: 'القسم العلمي',
      visible: true,
      align: 'right',
    },
    { key: 'date', label: 'التاريخ', defaultLabel: 'التاريخ', visible: true, align: 'center' },
    ...criteriaCols.map((col) => ({
      key: `criterion:${col.id}`,
      label: col.label,
      defaultLabel: col.label,
      visible: true,
      align: 'center' as const,
      isCriterion: true,
      criterionId: col.id,
    })),
    { key: 'grade', label: 'التقدير', defaultLabel: 'التقدير', visible: true, align: 'center' },
    {
      key: 'notes',
      label: 'ملاحظات الجودة',
      defaultLabel: 'ملاحظات الجودة',
      visible: true,
      align: 'right',
    },
  ];
}

export function buildDefaultGeneralColumns(): TableColumnSetting[] {
  return [
    {
      key: 'topic',
      label: 'البند / المحور المقيّم',
      defaultLabel: 'البند / المحور المقيّم',
      visible: true,
      align: 'right',
    },
    {
      key: 'group',
      label: 'التصنيف / المجموعة',
      defaultLabel: 'التصنيف / المجموعة',
      visible: true,
      align: 'right',
    },
    { key: 'date', label: 'التاريخ', defaultLabel: 'التاريخ', visible: true, align: 'center' },
    {
      key: 'rating5',
      label: 'التقييم من 5',
      defaultLabel: 'التقييم من 5',
      visible: true,
      align: 'center',
    },
    {
      key: 'percent',
      label: 'النسبة %',
      defaultLabel: 'النسبة %',
      visible: true,
      align: 'center',
    },
    { key: 'grade', label: 'التقدير', defaultLabel: 'التقدير', visible: true, align: 'center' },
    {
      key: 'notes',
      label: 'الملاحظات',
      defaultLabel: 'الملاحظات',
      visible: true,
      align: 'right',
    },
    {
      key: 'session',
      label: 'تفاصيل السؤال / الجلسة',
      defaultLabel: 'تفاصيل السؤال / الجلسة',
      visible: false,
      align: 'right',
    },
  ];
}

export function createDefaultTableColumnsPreferences(
  surveyCriteria: SurveyCriterionItem[] = []
): TableColumnsPreferences {
  return {
    academic: {
      reportTitle: DEFAULT_ACADEMIC_REPORT_TITLE,
      tableTitle: DEFAULT_ACADEMIC_TABLE_TITLE,
      columns: buildDefaultAcademicColumns(surveyCriteria),
    },
    general: {
      reportTitle: DEFAULT_GENERAL_REPORT_TITLE,
      tableTitle: DEFAULT_GENERAL_TABLE_TITLE,
      columns: buildDefaultGeneralColumns(),
    },
  };
}

function sanitizeLabel(input: unknown, fallback: string, maxLen = 80): string {
  if (typeof input !== 'string') return fallback;
  const cleaned = input.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
  return cleaned || fallback;
}

function mergeScopeConfig(
  rawScope: unknown,
  defaultTitle: string,
  defaultTableTitle: string,
  defaultCols: TableColumnSetting[],
  scope: ReportTableScope
): TableScopeConfig {
  const obj = rawScope && typeof rawScope === 'object' ? (rawScope as Record<string, unknown>) : {};
  const reportTitle = sanitizeLabel(obj.reportTitle, defaultTitle, 140);
  const tableTitle = sanitizeLabel(obj.tableTitle, defaultTableTitle, 140);

  const defaultByKey = new Map(defaultCols.map((c) => [c.key, c]));
  const rawCols = Array.isArray(obj.columns) ? obj.columns : [];

  const merged: TableColumnSetting[] = [];
  const seenKeys = new Set<string>();

  for (const item of rawCols) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const key = typeof rec.key === 'string' ? rec.key.trim() : '';
    if (!key || seenKeys.has(key)) continue;

    // Never allow legacy 'course' column or excluded course criterion back into academic defaults
    if (scope === 'academic' && key === 'course') continue;

    const base = defaultByKey.get(key);
    if (base) {
      merged.push({
        ...base,
        label: sanitizeLabel(rec.label, base.defaultLabel, 60),
        visible: typeof rec.visible === 'boolean' ? rec.visible : base.visible,
      });
      seenKeys.add(key);
    } else if (key.startsWith('custom:') && rec.isCustomBlank) {
      merged.push({
        key,
        label: sanitizeLabel(rec.label, 'خانة مخصصة', 60),
        defaultLabel: sanitizeLabel(rec.defaultLabel, 'خانة مخصصة', 60),
        visible: typeof rec.visible === 'boolean' ? rec.visible : true,
        align: rec.align === 'center' ? 'center' : 'right',
        isCustomBlank: true,
      });
      seenKeys.add(key);
    }
  }

  // Append any newly introduced default columns (e.g., new active surveyCriteria) right before grade/notes
  const missingDefaults = defaultCols.filter((c) => !seenKeys.has(c.key));
  if (missingDefaults.length > 0) {
    if (merged.length === 0) {
      merged.push(...missingDefaults);
    } else {
      const insertIdx = merged.findIndex((c) => c.key === 'grade' || c.key === 'notes');
      if (insertIdx >= 0) {
        merged.splice(insertIdx, 0, ...missingDefaults);
      } else {
        merged.push(...missingDefaults);
      }
    }
  }

  // Guarantee at least one visible column
  if (!merged.some((c) => c.visible) && merged.length > 0) {
    merged[0] = { ...merged[0], visible: true };
  }

  return {
    reportTitle,
    tableTitle,
    columns: merged,
  };
}

export function sanitizeTableColumnsPreferences(
  raw: unknown,
  surveyCriteria: SurveyCriterionItem[] = []
): TableColumnsPreferences {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    academic: mergeScopeConfig(
      obj.academic,
      DEFAULT_ACADEMIC_REPORT_TITLE,
      DEFAULT_ACADEMIC_TABLE_TITLE,
      buildDefaultAcademicColumns(surveyCriteria),
      'academic'
    ),
    general: mergeScopeConfig(
      obj.general,
      DEFAULT_GENERAL_REPORT_TITLE,
      DEFAULT_GENERAL_TABLE_TITLE,
      buildDefaultGeneralColumns(),
      'general'
    ),
  };
}

export function loadTableColumnsPreferences(
  surveyCriteria: SurveyCriterionItem[] = []
): TableColumnsPreferences {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultTableColumnsPreferences(surveyCriteria);
    }
    const raw = window.localStorage.getItem(TABLE_COLUMNS_STORAGE_KEY);
    if (!raw) return createDefaultTableColumnsPreferences(surveyCriteria);
    return sanitizeTableColumnsPreferences(JSON.parse(raw), surveyCriteria);
  } catch {
    return createDefaultTableColumnsPreferences(surveyCriteria);
  }
}

export function saveTableColumnsPreferences(
  next: TableColumnsPreferences,
  surveyCriteria: SurveyCriterionItem[] = []
): TableColumnsPreferences {
  const sanitized = sanitizeTableColumnsPreferences(next, surveyCriteria);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(TABLE_COLUMNS_STORAGE_KEY, JSON.stringify(sanitized));
      window.dispatchEvent(new CustomEvent(TABLE_COLUMNS_CHANGED_EVENT, { detail: sanitized }));
    }
  } catch {
    // ignore storage errors
  }
  return sanitized;
}

export function resetScopeColumnsToDefault(
  current: TableColumnsPreferences,
  scope: ReportTableScope,
  surveyCriteria: SurveyCriterionItem[] = []
): TableColumnsPreferences {
  const defaults = createDefaultTableColumnsPreferences(surveyCriteria);
  return saveTableColumnsPreferences(
    {
      ...current,
      [scope]: defaults[scope],
    },
    surveyCriteria
  );
}

/**
 * Resolves display text for a single cell in either Academic or General detailed table/report.
 */
export function resolveCellDisplayValue(
  ev: PerformanceEvaluation,
  col: TableColumnSetting,
  scope: ReportTableScope,
  criteriaCols: EditableSurveyCriterionOption[],
  evaluationCategories: Array<{ id: string; name: string }> = []
): {
  text: string;
  isEmphasis?: boolean;
  isGold?: boolean;
  isMuted?: boolean;
  isTabular?: boolean;
} {
  if (col.isCustomBlank) {
    return { text: '', isMuted: true };
  }

  if (scope === 'general') {
    const stars = extractGeneralTopicRatingOutOfFive(ev.notes, ev.performanceScore);
    switch (col.key) {
      case 'topic':
        return { text: ev.facultyName || '—', isEmphasis: true };
      case 'group':
        return { text: ev.department || 'تقييمات عامة' };
      case 'session':
        return { text: ev.courseName || '—' };
      case 'date':
        return { text: ev.evaluationDate || '—', isTabular: true };
      case 'rating5':
        return { text: `${stars} / 5`, isEmphasis: true, isGold: true, isTabular: true };
      case 'percent':
        return {
          text: `${getQualitativePresetForScore(ev.performanceScore).label} (${ev.performanceScore}%)`,
          isEmphasis: true,
          isTabular: true,
        };
      case 'grade':
        return { text: ev.performanceGrade || '—', isEmphasis: true };
      case 'notes':
        return { text: ev.notes || '—' };
      default:
        return { text: '—', isMuted: true };
    }
  }

  // Academic scope
  if (col.isCriterion && col.criterionId) {
    const criterionCol = criteriaCols.find((c) => c.id === col.criterionId);
    if (!criterionCol) return { text: '—', isMuted: true };
    const resolved = resolveCriterionScoreForEvaluation(ev, criterionCol);
    if (resolved === null) return { text: '—', isMuted: true };
    const ratingPart =
      resolved.ratingOutOfFive !== undefined ? ` · ${resolved.ratingOutOfFive}/5` : '';
    return {
      text: `${getQualitativePresetForScore(resolved.score).label} (${resolved.score}%${ratingPart})`,
      isEmphasis: true,
      isGold: criterionCol.scoreBucket === 'students',
      isTabular: true,
    };
  }

  switch (col.key) {
    case 'name':
      return { text: ev.facultyName || '—', isEmphasis: true };
    case 'category':
      return { text: getCategoryLabel(ev.academicCategory, evaluationCategories as never) };
    case 'department':
      return { text: ev.department || '—' };
    case 'date':
      return { text: ev.evaluationDate || '—', isTabular: true };
    case 'grade':
      return { text: ev.performanceGrade || '—', isEmphasis: true };
    case 'notes':
      return { text: ev.notes || '—' };
    default:
      return { text: '—', isMuted: true };
  }
}
