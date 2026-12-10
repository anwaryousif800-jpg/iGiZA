import JSZip from 'jszip';

export type SafeCellValue = string | number | boolean | null | undefined;

export interface SafeXlsxSheetInput {
  name: string;
  rows: SafeCellValue[][];
  colWidths?: number[];
  rtl?: boolean;
}

const ILLEGAL_XML_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;

/**
 * Neutralizes spreadsheet formula injection (CSV / Excel DDE & formula evaluation)
 * for text cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r`.
 * Preserves standalone placeholder dashes (`-`, `—`) and plain numeric types untouched.
 */
export function neutralizeSpreadsheetFormula(value: string): string {
  if (!value) return '';
  const trimmed = value.trim();
  if (trimmed === '-' || trimmed === '—' || trimmed === '–') {
    return value;
  }
  const first = value[0];
  if (
    first === '=' ||
    first === '+' ||
    first === '@' ||
    first === '\t' ||
    first === '\r' ||
    (first === '-' && !/^-\d+(\.\d+)?%?$/.test(trimmed))
  ) {
    return `'${value}`;
  }
  return value;
}

export function escapeXmlText(value: string): string {
  return value
    .replace(ILLEGAL_XML_CHARS_RE, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function columnIndexToLetters(index: number): string {
  let n = index + 1;
  let letters = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

function sanitizeSheetName(raw: string, used: Set<string>, fallbackIndex: number): string {
  let cleaned = String(raw ?? '')
    .replace(ILLEGAL_XML_CHARS_RE, '')
    .replace(/[:\\/?*[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) cleaned = `Sheet${fallbackIndex}`;
  if (cleaned.length > 31) cleaned = cleaned.slice(0, 31).trim();

  let candidate = cleaned;
  let suffix = 2;
  while (used.has(candidate.toLowerCase())) {
    const tag = ` (${suffix++})`;
    candidate = `${cleaned.slice(0, Math.max(1, 31 - tag.length))}${tag}`;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

function buildWorksheetXml(sheet: SafeXlsxSheetInput): string {
  const rtlAttr = sheet.rtl === false ? '' : ' rightToLeft="1"';

  const colsXml =
    sheet.colWidths && sheet.colWidths.length > 0
      ? `<cols>${sheet.colWidths
          .map((w, idx) => {
            const width = Math.max(6, Math.min(120, Number.isFinite(w) ? w : 16));
            const colNum = idx + 1;
            return `<col min="${colNum}" max="${colNum}" width="${width}" customWidth="1"/>`;
          })
          .join('')}</cols>`
      : '';

  const rowsXml = sheet.rows
    .map((row, rowIdx) => {
      const rNum = rowIdx + 1;
      if (!row || row.length === 0) {
        return `<row r="${rNum}"/>`;
      }
      const cellsXml = row
        .map((cell, colIdx) => {
          if (cell === null || cell === undefined || cell === '') return '';
          const ref = `${columnIndexToLetters(colIdx)}${rNum}`;
          if (typeof cell === 'number' && Number.isFinite(cell)) {
            return `<c r="${ref}" t="n"><v>${cell}</v></c>`;
          }
          if (typeof cell === 'boolean') {
            return `<c r="${ref}" t="b"><v>${cell ? 1 : 0}</v></c>`;
          }
          const safeText = neutralizeSpreadsheetFormula(String(cell));
          const escaped = escapeXmlText(safeText);
          return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escaped}</t></is></c>`;
        })
        .filter(Boolean)
        .join('');
      return `<row r="${rNum}">${cellsXml}</row>`;
    })
    .join('');

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `<sheetViews><sheetView workbookViewId="0"${rtlAttr}/></sheetViews>` +
    colsXml +
    `<sheetData>${rowsXml}</sheetData>` +
    '</worksheet>'
  );
}

/**
 * Generates a standards-compliant OOXML (.xlsx) workbook using JSZip alone
 * without relying on vulnerable third-party spreadsheet parsers.
 */
export async function buildSafeXlsxUint8Array(
  sheets: SafeXlsxSheetInput[]
): Promise<Uint8Array> {
  const safeSheets =
    sheets.length > 0 ? sheets : [{ name: 'البيانات', rows: [[]], rtl: true }];

  const zip = new JSZip();
  const usedNames = new Set<string>();
  const normalized = safeSheets.map((s, idx) => ({
    ...s,
    name: sanitizeSheetName(s.name, usedNames, idx + 1),
    sheetId: idx + 1,
    relId: `rId${idx + 1}`,
    path: `xl/worksheets/sheet${idx + 1}.xml`,
    target: `worksheets/sheet${idx + 1}.xml`,
  }));

  const contentTypesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    normalized
      .map(
        (s) =>
          `<Override PartName="/${s.path}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
      )
      .join('') +
    '</Types>';

  const rootRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '</Relationships>';

  const stylesRelId = `rId${normalized.length + 1}`;
  const workbookRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    normalized
      .map(
        (s) =>
          `<Relationship Id="${s.relId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="${s.target}"/>`
      )
      .join('') +
    `<Relationship Id="${stylesRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    '</Relationships>';

  const workbookXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<bookViews><workbookView activeTab="0"/></bookViews>' +
    '<sheets>' +
    normalized
      .map(
        (s) =>
          `<sheet name="${escapeXmlText(s.name)}" sheetId="${s.sheetId}" r:id="${s.relId}"/>`
      )
      .join('') +
    '</sheets>' +
    '</workbook>';

  const stylesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>' +
    '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs>' +
    '</styleSheet>';

  zip.file('[Content_Types].xml', contentTypesXml);
  zip.file('_rels/.rels', rootRelsXml);
  zip.file('xl/workbook.xml', workbookXml);
  zip.file('xl/_rels/workbook.xml.rels', workbookRelsXml);
  zip.file('xl/styles.xml', stylesXml);

  for (const sheet of normalized) {
    zip.file(sheet.path, buildWorksheetXml(sheet));
  }

  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

export async function buildSafeXlsxBlob(sheets: SafeXlsxSheetInput[]): Promise<Blob> {
  const bytes = await buildSafeXlsxUint8Array(sheets);
  return new Blob([bytes.slice().buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}
