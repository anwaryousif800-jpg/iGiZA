import {
  getTodayIsoDate,
  sanitizeEvaluationInput,
  type EvaluationDraftInput,
  type EvaluationSource,
  type PerformanceEvaluation,
} from '../types/quality';

export const BACKUP_SCHEMA_VERSION = 1;
const MAX_BACKUP_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_BACKUP_RECORDS = 2000;

export interface BackupEvaluationEntry {
  facultyName: string;
  academicCategory: 'faculty' | 'assistant';
  academicTitle: string;
  department: string;
  courseName: string;
  evaluationDate: string;
  performanceScore: number;
  studentSatisfaction: number;
  commitmentScore: number;
  academicQuality: number;
  notes: string;
  source: EvaluationSource;
  voiceTranscript?: string;
}

export interface QualityBackupPayload {
  app: 'giza-quality-portal';
  schemaVersion: number;
  exportedAt: string;
  exportedBy: string;
  recordCount: number;
  checksum: string;
  evaluations: BackupEvaluationEntry[];
}

export type BackupParseResult =
  | {
      ok: true;
      recordsToImport: EvaluationDraftInput[];
      skippedDuplicates: number;
      totalInFile: number;
      exportedAt: string;
    }
  | {
      ok: false;
      error: string;
    };

/**
 * Deterministic 64-bit-like hex integrity digest (FNV-1a dual-lane) for verifying backup files
 * without requiring async SubtleCrypto in offline WebViews or Node test runs.
 */
export function computeBackupChecksum(entries: BackupEvaluationEntry[]): string {
  const canonical = JSON.stringify(entries);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < canonical.length; i++) {
    const c = canonical.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function buildBackupPayload(
  evaluations: PerformanceEvaluation[],
  exportedBy: string
): QualityBackupPayload {
  const entries: BackupEvaluationEntry[] = evaluations.map((item) => ({
    facultyName: item.facultyName,
    academicCategory: item.academicCategory === 'assistant' ? 'assistant' : 'faculty',
    academicTitle: item.academicTitle,
    department: item.department,
    courseName: item.courseName,
    evaluationDate: item.evaluationDate,
    performanceScore: item.performanceScore,
    studentSatisfaction: item.studentSatisfaction,
    commitmentScore: item.commitmentScore,
    academicQuality: item.academicQuality,
    notes: item.notes,
    source:
      item.source === 'voice_ai' ||
      item.source === 'text_ai' ||
      item.source === 'sample' ||
      item.source === 'manual'
        ? item.source
        : 'manual',
    voiceTranscript: item.voiceTranscript || '',
  }));

  return {
    app: 'giza-quality-portal',
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    exportedBy: (exportedBy || 'وحدة ضمان الجودة').trim().slice(0, 120),
    recordCount: entries.length,
    checksum: computeBackupChecksum(entries),
    evaluations: entries,
  };
}

export function downloadEvaluationsBackupJson(
  evaluations: PerformanceEvaluation[],
  exportedBy: string
): string {
  const payload = buildBackupPayload(evaluations, exportedBy);
  const json = JSON.stringify(payload, null, 2);
  const filename = `giza-quality-backup-${getTodayIsoDate()}.json`;
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return filename;
}

function buildDedupeSignature(item: {
  facultyName: string;
  evaluationDate: string;
  courseName: string;
  performanceScore: number;
  studentSatisfaction: number;
}): string {
  return [
    item.facultyName.trim().toLowerCase(),
    item.evaluationDate.trim(),
    item.courseName.trim().toLowerCase(),
    Math.round(item.performanceScore),
    Math.round(item.studentSatisfaction),
  ].join('|');
}

export function parseAndValidateBackupJson(
  rawText: string,
  existingEvaluations: PerformanceEvaluation[]
): BackupParseResult {
  if (!rawText || rawText.length > MAX_BACKUP_BYTES) {
    return {
      ok: false,
      error: 'ملف النسخة الاحتياطية فارغ أو يتجاوز الحجم المسموح به (5 ميجابايت).',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'تعذر قراءة الملف. تأكد من اختيار ملف نسخة احتياطية بصيغة JSON صالحة.',
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return {
      ok: false,
      error: 'بنية ملف النسخة الاحتياطية غير صالحة.',
    };
  }

  const record = parsed as Record<string, unknown>;
  if (record.app !== 'giza-quality-portal' || !Array.isArray(record.evaluations)) {
    return {
      ok: false,
      error: 'هذا الملف لا ينتمي إلى نسخ وحدة ضمان الجودة الاحتياطية.',
    };
  }

  if (record.evaluations.length === 0) {
    return {
      ok: false,
      error: 'ملف النسخة الاحتياطية لا يحتوي على أي تقييمات لاستعادتها.',
    };
  }

  if (record.evaluations.length > MAX_BACKUP_RECORDS) {
    return {
      ok: false,
      error: `يتجاوز الملف الحد الأقصى المسموح به للاستعادة في المرة الواحدة (${MAX_BACKUP_RECORDS} سجل).`,
    };
  }

  // Verify integrity checksum when present
  if (typeof record.checksum === 'string' && record.checksum.length > 0) {
    const expected = computeBackupChecksum(record.evaluations as BackupEvaluationEntry[]);
    if (expected !== record.checksum) {
      return {
        ok: false,
        error: 'فشل التحقق من سلامة ملف النسخة الاحتياطية (قد يكون الملف تالفاً أو تم تعديله يدوياً).',
      };
    }
  }

  const existingSignatures = new Set(existingEvaluations.map(buildDedupeSignature));
  const recordsToImport: EvaluationDraftInput[] = [];
  let skippedDuplicates = 0;

  for (const rawItem of record.evaluations) {
    if (!rawItem || typeof rawItem !== 'object') continue;
    const item = rawItem as Record<string, unknown>;
    const facultyName = typeof item.facultyName === 'string' ? item.facultyName.trim() : '';
    if (facultyName.length < 2) continue;

    const rawSource = item.source;
    const validSource: EvaluationSource =
      rawSource === 'voice_ai' ||
      rawSource === 'text_ai' ||
      rawSource === 'sample' ||
      rawSource === 'manual'
        ? rawSource
        : 'manual';

    const perfScore = typeof item.performanceScore === 'number' ? item.performanceScore : 85;
    const clean = sanitizeEvaluationInput({
      facultyName,
      academicCategory: item.academicCategory === 'assistant' ? 'assistant' : 'faculty',
      academicTitle: typeof item.academicTitle === 'string' ? item.academicTitle : '',
      department: typeof item.department === 'string' ? item.department : '',
      courseName: typeof item.courseName === 'string' ? item.courseName : '',
      evaluationDate:
        typeof item.evaluationDate === 'string' ? item.evaluationDate : getTodayIsoDate(),
      performanceScore: perfScore,
      studentSatisfaction:
        typeof item.studentSatisfaction === 'number' ? item.studentSatisfaction : perfScore,
      commitmentScore:
        typeof item.commitmentScore === 'number' ? item.commitmentScore : perfScore,
      academicQuality:
        typeof item.academicQuality === 'number' ? item.academicQuality : perfScore,
      notes: typeof item.notes === 'string' ? item.notes : '',
      source: validSource,
      voiceTranscript: typeof item.voiceTranscript === 'string' ? item.voiceTranscript : '',
    });

    const sig = buildDedupeSignature(clean);
    if (existingSignatures.has(sig)) {
      skippedDuplicates += 1;
      continue;
    }

    existingSignatures.add(sig);
    recordsToImport.push({
      facultyName: clean.facultyName,
      academicCategory: clean.academicCategory,
      academicTitle: clean.academicTitle,
      department: clean.department,
      courseName: clean.courseName,
      evaluationDate: clean.evaluationDate,
      performanceScore: clean.performanceScore,
      studentSatisfaction: clean.studentSatisfaction,
      commitmentScore: clean.commitmentScore,
      academicQuality: clean.academicQuality,
      notes: clean.notes,
      source: clean.source,
      voiceTranscript: clean.voiceTranscript,
    });
  }

  if (recordsToImport.length === 0 && skippedDuplicates === 0) {
    return {
      ok: false,
      error: 'لم يتم العثور على سجلات تقييم صالحة داخل ملف النسخة الاحتياطية.',
    };
  }

  return {
    ok: true,
    recordsToImport,
    skippedDuplicates,
    totalInFile: record.evaluations.length,
    exportedAt: typeof record.exportedAt === 'string' ? record.exportedAt : '',
  };
}
