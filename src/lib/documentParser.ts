import JSZip from 'jszip';
import mammoth from 'mammoth';
import {
  computePerformanceGrade,
  getTodayIsoDate,
  sanitizeEvaluationInput,
  type EvaluationDraftInput,
  type PerformanceEvaluation,
} from '../types/quality';
import { parseArabicCommandLocally } from './onDeviceVoiceParser';

export type SupportedDocumentKind = 'pdf' | 'docx' | 'xlsx' | 'csv' | 'txt';

export interface PreparedDocumentPayload {
  fileName: string;
  fileKind: SupportedDocumentKind;
  pdfBase64?: string;
  extractedText?: string;
}

export const MAX_DOCUMENT_BYTES = 6 * 1024 * 1024; // 6 MB cap

export function detectDocumentKind(file: File): SupportedDocumentKind | null {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf') || file.type === 'application/pdf') return 'pdf';
  if (
    lower.endsWith('.docx') ||
    file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return 'docx';
  }
  if (
    lower.endsWith('.xlsx') ||
    file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ) {
    return 'xlsx';
  }
  if (lower.endsWith('.csv') || file.type === 'text/csv') return 'csv';
  if (lower.endsWith('.txt') || file.type === 'text/plain') return 'txt';
  return null;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function colRefToIndex(ref: string): number {
  const letters = ref.replace(/[0-9]/g, '').toUpperCase();
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, idx - 1);
}

/**
 * Safely parses .xlsx workbooks via JSZip + DOMParser XML inspection
 * without touching prototype-pollutable binary spreadsheet parsers.
 */
async function extractXlsxAsText(buffer: ArrayBuffer): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  const parser = new DOMParser();

  // 1. Load shared strings table
  const sharedStrings: string[] = [];
  const sharedFile = zip.file('xl/sharedStrings.xml');
  if (sharedFile) {
    const xmlStr = await sharedFile.async('string');
    const doc = parser.parseFromString(xmlStr, 'application/xml');
    const siNodes = doc.getElementsByTagName('si');
    for (let i = 0; i < siNodes.length; i++) {
      const tNodes = siNodes[i].getElementsByTagName('t');
      let text = '';
      for (let j = 0; j < tNodes.length; j++) {
        text += tNodes[j].textContent ?? '';
      }
      sharedStrings.push(text.replace(/\s+/g, ' ').trim());
    }
  }

  // 2. Collect all worksheet XML files in numeric order
  const sheetPaths = Object.keys(zip.files)
    .filter((p) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(p))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const lines: string[] = [];

  for (const sheetPath of sheetPaths) {
    const sheetFile = zip.file(sheetPath);
    if (!sheetFile) continue;
    const xmlStr = await sheetFile.async('string');
    const doc = parser.parseFromString(xmlStr, 'application/xml');
    const rowNodes = doc.getElementsByTagName('row');

    for (let r = 0; r < rowNodes.length; r++) {
      const cells = rowNodes[r].getElementsByTagName('c');
      const rowValues: string[] = [];

      for (let c = 0; c < cells.length; c++) {
        const cell = cells[c];
        const ref = cell.getAttribute('r') || '';
        const colIdx = ref ? colRefToIndex(ref) : c;
        const type = cell.getAttribute('t') || '';
        let val = '';

        if (type === 's') {
          const vNode = cell.getElementsByTagName('v')[0];
          const sIdx = Number(vNode?.textContent ?? -1);
          val = Number.isInteger(sIdx) && sIdx >= 0 ? (sharedStrings[sIdx] ?? '') : '';
        } else if (type === 'inlineStr') {
          const tNodes = cell.getElementsByTagName('t');
          for (let j = 0; j < tNodes.length; j++) {
            val += tNodes[j].textContent ?? '';
          }
        } else {
          const vNode = cell.getElementsByTagName('v')[0];
          val = (vNode?.textContent ?? '').trim();
        }

        rowValues[colIdx] = val.replace(/\t|\r|\n/g, ' ').trim();
      }

      const cleanedRow = rowValues.map((v) => v ?? '');
      if (cleanedRow.some((cellVal) => cellVal.length > 0)) {
        lines.push(cleanedRow.join('\t'));
      }
    }
  }

  return lines.join('\n').trim();
}

async function extractDocxAsText(buffer: ArrayBuffer): Promise<string> {
  const result = await mammoth.extractRawText({ arrayBuffer: buffer });
  return (result.value ?? '').trim();
}

export async function prepareDocumentForAssistant(file: File): Promise<PreparedDocumentPayload> {
  const fileKind = detectDocumentKind(file);
  if (!fileKind) {
    throw new Error(
      'صيغة الملف غير مدعومة. الصيغ المدعومة هي: PDF (.pdf)، وورد (.docx)، إكسيل (.xlsx / .csv)، أو نص (.txt).'
    );
  }
  if (file.size === 0) {
    throw new Error('الملف فارغ. يُرجى اختيار ملف يحتوي على بيانات تقييمات.');
  }
  if (file.size > MAX_DOCUMENT_BYTES) {
    throw new Error('حجم الملف يتجاوز الحد الأقصى المسموح (6 ميجابايت).');
  }

  const buffer = await file.arrayBuffer();

  if (fileKind === 'pdf') {
    return {
      fileName: file.name,
      fileKind: 'pdf',
      pdfBase64: arrayBufferToBase64(buffer),
    };
  }

  if (fileKind === 'docx') {
    const extractedText = await extractDocxAsText(buffer);
    if (!extractedText) {
      throw new Error('لم يتم العثور على نص مقروء داخل ملف الوورد.');
    }
    return {
      fileName: file.name,
      fileKind: 'docx',
      extractedText: extractedText.slice(0, 58000),
    };
  }

  if (fileKind === 'xlsx') {
    const extractedText = await extractXlsxAsText(buffer);
    if (!extractedText) {
      throw new Error('لم يتم العثور على صفوف بيانات داخل ملف الإكسيل.');
    }
    return {
      fileName: file.name,
      fileKind: 'xlsx',
      extractedText: extractedText.slice(0, 58000),
    };
  }

  const text = new TextDecoder('utf-8').decode(buffer).trim();
  if (!text) {
    throw new Error('الملف النصي فارغ.');
  }
  return {
    fileName: file.name,
    fileKind,
    extractedText: text.slice(0, 58000),
  };
}

function splitDelimitedRow(line: string, delimiter: string): string[] {
  if (delimiter === '\t') {
    return line.split('\t').map((c) => c.trim());
  }
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseScoreFromCell(raw: string): number | null {
  if (!raw) return null;
  const normalized = raw
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/%/g, '')
    .trim();
  const num = Number(normalized);
  if (Number.isFinite(num) && num >= 0 && num <= 100) {
    return Math.round(num);
  }
  if (/ممتاز/.test(raw)) return 95;
  if (/جيد جدا|جيد جداً/.test(raw)) return 85;
  if (/جيد|كويس/.test(raw)) return 76;
  if (/مقبول|متوسط/.test(raw)) return 65;
  if (/ضعيف|تحسين|وحش/.test(raw)) return 48;
  return null;
}

/**
 * Local fallback parser for Excel/CSV/Word/Text reports (works 100% offline on Android APK too).
 */
export function extractEvaluationsFromDocumentTextLocally(
  rawText: string,
  fileName: string,
  existingEvaluations: PerformanceEvaluation[]
): EvaluationDraftInput[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) return [];

  // 1. Try structured table parsing (Excel TSV / CSV / Pipe table)
  const delimiter = lines[0].includes('\t')
    ? '\t'
    : lines[0].includes(';')
      ? ';'
      : lines[0].includes(',')
        ? ','
        : lines[0].includes('|')
          ? '|'
          : null;

  if (delimiter && lines.length >= 2) {
    // Find header row within first 5 lines
    let headerIdx = -1;
    let headers: string[] = [];
    for (let i = 0; i < Math.min(5, lines.length); i++) {
      const cols = splitDelimitedRow(lines[i], delimiter);
      const joined = cols.join(' ').toLowerCase();
      if (
        /(الاسم|اسم|الدكتور|العضو|faculty|name)/.test(joined) &&
        cols.length >= 2
      ) {
        headerIdx = i;
        headers = cols;
        break;
      }
    }

    if (headerIdx >= 0) {
      const findCol = (re: RegExp) => headers.findIndex((h) => re.test(h.toLowerCase()));
      const nameCol = findCol(/(الاسم|اسم|الدكتور|العضو|faculty|name)/);
      const catCol = findCol(/(الفئة|فئة|تصنيف|category|role)/);
      const titleCol = findCol(/(الدرجة|لقب|الرتبة|title)/);
      const deptCol = findCol(/(القسم|قسم|department)/);
      const courseCol = findCol(/(المقرر|المادة|المحاضرة|course)/);
      const dateCol = findCol(/(التاريخ|تاريخ|date)/);
      const perfCol = findCol(/(الأداء|الاداء|العمل|performance|score|التقييم|الدرجة)/);
      const satCol = findCol(/(الطلاب|رضا|satisfaction|student)/);
      const commitCol = findCol(/(الالتزام|الانضباط|commitment)/);
      const qualCol = findCol(/(المحاضرات|الشرح|الجودة|quality)/);
      const notesCol = findCol(/(ملاحظات|توصيات|notes|comment)/);

      if (nameCol >= 0) {
        const tableItems: EvaluationDraftInput[] = [];
        for (let r = headerIdx + 1; r < lines.length && tableItems.length < 50; r++) {
          const cols = splitDelimitedRow(lines[r], delimiter);
          const rawName = (cols[nameCol] ?? '').trim();
          if (rawName.length < 2) continue;

          const catRaw = catCol >= 0 ? cols[catCol] ?? '' : '';
          const titleRaw = titleCol >= 0 ? cols[titleCol] ?? '' : '';
          const isAssistant =
            /(معاون|معيد|معيدة|مدرس مساعد|م\.م\.|(?:^|\s)م\.\s|assistant)/i.test(
              `${catRaw} ${titleRaw} ${rawName}`
            );

          const perf = (perfCol >= 0 ? parseScoreFromCell(cols[perfCol] ?? '') : null) ?? 80;
          const sat = (satCol >= 0 ? parseScoreFromCell(cols[satCol] ?? '') : null) ?? perf;
          const commit =
            (commitCol >= 0 ? parseScoreFromCell(cols[commitCol] ?? '') : null) ?? perf;
          const qual = (qualCol >= 0 ? parseScoreFromCell(cols[qualCol] ?? '') : null) ?? perf;

          const rawDate = dateCol >= 0 ? (cols[dateCol] ?? '').trim() : '';
          const isoDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : getTodayIsoDate();

          tableItems.push(
            sanitizeEvaluationInput({
              facultyName: rawName,
              academicCategory: isAssistant ? 'assistant' : 'faculty',
              academicTitle: titleRaw || (isAssistant ? 'معيد' : 'دكتور'),
              department: (deptCol >= 0 ? cols[deptCol] : '') || 'العلوم الإدارية',
              courseName: courseCol >= 0 ? cols[courseCol] ?? '' : '',
              evaluationDate: isoDate,
              performanceScore: perf,
              studentSatisfaction: sat,
              commitmentScore: commit,
              academicQuality: qual,
              performanceGrade: computePerformanceGrade(perf),
              notes:
                (notesCol >= 0 ? cols[notesCol] : '') ||
                `تم الاستيراد تلقائياً من ملف: ${fileName}`,
              source: 'text_ai',
              voiceTranscript: `استيراد من ملف: ${fileName}`,
            })
          );
        }

        if (tableItems.length > 0) return tableItems;
      }
    }
  }

  // 2. Prose / paragraph extraction (Word reports, narrative text)
  const extracted: EvaluationDraftInput[] = [];
  for (const line of lines) {
    if (extracted.length >= 50) break;
    if (line.length < 8) continue;
    const parsed = parseArabicCommandLocally(line, existingEvaluations);
    if (parsed.action === 'create_evaluations' && parsed.evaluations.length > 0) {
      for (const item of parsed.evaluations) {
        if (extracted.length >= 50) break;
        extracted.push(
          sanitizeEvaluationInput({
            ...item,
            source: 'text_ai',
            voiceTranscript: `استيراد من ملف: ${fileName}`,
          })
        );
      }
    }
  }

  return extracted;
}
