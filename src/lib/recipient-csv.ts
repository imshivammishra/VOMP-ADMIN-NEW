// Developed by Builtify.

import { SYSTEM_PLACEHOLDERS } from '@vomp/types';

/**
 * Client-side CSV helpers for the Phase 4 recipient-preparation flow.
 *
 * These run entirely in the browser: parsing an uploaded recipient file into
 * editable rows, generating a sample CSV from the current placeholders, and
 * triggering a download. Uploaded CSV content is never sent to the server or
 * stored — only the parsed rows (email + placeholder values) are submitted to
 * the validate/preview endpoints.
 */

/** A single parsed recipient row: email plus per-placeholder string values. */
export interface ParsedRecipient {
  id: string;
  email: string;
  values: Record<string, string>;
}

let recipientRowCounter = 0;

const SYSTEM_PLACEHOLDER_NAMES = new Set<string>(SYSTEM_PLACEHOLDERS);

export function isSystemRecipientPlaceholder(name: string): boolean {
  return SYSTEM_PLACEHOLDER_NAMES.has(name);
}

export function createRecipientRow(
  input: Partial<Pick<ParsedRecipient, 'email' | 'values'>> = {},
): ParsedRecipient {
  return {
    id: nextRecipientRowId(),
    email: input.email ?? '',
    values: { ...(input.values ?? {}) },
  };
}

export interface ParsedRecipientCsv {
  /** Column headers as they appeared in the file (excluding `email`). */
  columns: string[];
  /** Header columns present in the file that are not known placeholders. */
  extraColumns: string[];
  /** Known placeholders missing a column in the file. */
  missingColumns: string[];
  rows: ParsedRecipient[];
}

/**
 * Parse RFC 4180-ish CSV text into recipient rows. The first column must be
 * `email`; remaining columns map to placeholder values. `placeholders` is the
 * set of non-system placeholder names expected by the current template, used to
 * compute missing/extra columns for the import summary.
 */
export function parseRecipientCsv(text: string, placeholders: string[]): ParsedRecipientCsv {
  const records = parseCsv(text);
  if (records.length === 0) {
    return { columns: [], extraColumns: [], missingColumns: [...placeholders], rows: [] };
  }

  const header = (records[0] ?? []).map((cell) => cell.trim());
  const emailIndex = header.findIndex((name) => name.toLowerCase() === 'email');
  if (emailIndex === -1) {
    throw new Error('CSV must include an "email" column.');
  }

  const columns = header.filter((_, index) => index !== emailIndex);
  const known = new Set([...placeholders, ...SYSTEM_PLACEHOLDERS]);
  const extraColumns = columns.filter((name) => !known.has(name));
  const missingColumns = placeholders.filter((name) => !columns.includes(name));

  const rows: ParsedRecipient[] = [];
  for (let i = 1; i < records.length; i += 1) {
    const record = records[i] ?? [];
    // Skip blank trailing lines.
    if (record.length === 1 && (record[0] ?? '').trim() === '') continue;

    const values: Record<string, string> = {};
    header.forEach((name, index) => {
      if (index === emailIndex) return;
      values[name] = (record[index] ?? '').trim();
    });
    rows.push(createRecipientRow({ email: (record[emailIndex] ?? '').trim(), values }));
  }

  return { columns, extraColumns, missingColumns, rows };
}

/** Build a sample CSV (header + one example row) from placeholder names. */
export function buildSampleCsv(placeholders: string[]): string {
  const header = ['email', ...placeholders];
  const example = [
    'guest@example.com',
    ...placeholders.map((name) => sampleValueFor(name)),
  ];
  return [header, example].map(toCsvRow).join('\r\n');
}

/** Trigger a browser download for the given CSV text. */
export function downloadCsv(csv: string, fileName: string): void {
  // Prepend the UTF-8 BOM so Excel opens the file with the correct encoding.
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function sampleValueFor(name: string): string {
  if (name.endsWith('_url') || name.endsWith('Url')) return 'https://venueonmyplate.in/example';
  if (name === 'name') return 'Aarav Sharma';
  if (name === 'city') return 'Jaipur';
  return `${name}-value`;
}

function toCsvRow(values: readonly string[]): string {
  return values.map(escapeCell).join(',');
}

function escapeCell(value: string): string {
  if (value === '') return '';
  const guarded = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  const needsQuote = /[",\r\n]/.test(guarded);
  const safe = guarded.replace(/"/g, '""');
  return needsQuote ? `"${safe}"` : safe;
}

function nextRecipientRowId(): string {
  const randomUuid = globalThis.crypto?.randomUUID?.();
  if (randomUuid) return randomUuid;
  recipientRowCounter += 1;
  return `recipient-row-${recipientRowCounter}`;
}

/** Minimal RFC 4180 CSV parser supporting quoted fields and embedded newlines. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let field = '';
  let row: string[] = [];
  let inQuotes = false;

  // Normalise line endings and strip a leading BOM if present.
  const input = text.replace(/^\uFEFF/, '');

  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];

    if (inQuotes) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field);
      rows.push(row);
      field = '';
      row = [];
    } else if (char === '\r') {
      // Swallow CR; the following LF terminates the row.
    } else {
      field += char;
    }
  }

  // Flush the final field/row if the file did not end with a newline.
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}
