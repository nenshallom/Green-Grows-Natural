/**
 * Universal CSV Export Helper
 * Includes UTF-8 BOM for Excel/Sheets compatibility and neutralizes CSV formula injection.
 */
export interface CsvColumn<T> {
  header: string;
  accessor: (item: T) => string | number | boolean | null | undefined;
}

const FORMULA_TRIGGER_REGEX = /^[=+\-@\t\r]/;
const PLAIN_SIGNED_NUMBER_REGEX = /^-\d+(\.\d+)?$/;

function sanitizeCsvCell(raw: string): string {
  const escaped = raw.replace(/"/g, '""');
  // Neutralize spreadsheet formula triggers (=, +, -, @, tab, CR) on non-numeric strings
  if (FORMULA_TRIGGER_REGEX.test(escaped) && !PLAIN_SIGNED_NUMBER_REGEX.test(escaped)) {
    return `"'${escaped}"`;
  }
  return `"${escaped}"`;
}

export function exportToCsv<T>(
  filename: string,
  data: T[],
  columns: CsvColumn<T>[]
): boolean {
  if (!data || data.length === 0) {
    return false;
  }

  // 1. Build Headers
  const headerRow = columns.map((col) => sanitizeCsvCell(col.header)).join(',');

  // 2. Build Data Rows
  const dataRows = data.map((item) => {
    return columns
      .map((col) => {
        const val = col.accessor(item);
        if (val === null || val === undefined) {
          return '""';
        }
        if (typeof val === 'number') {
          return Number.isFinite(val) ? val : '""';
        }
        return sanitizeCsvCell(String(val));
      })
      .join(',');
  });

  // 3. Assemble full CSV with UTF-8 BOM
  const BOM = '\uFEFF';
  const csvContent = [headerRow, ...dataRows].join('\r\n');
  const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });

  // 4. Trigger browser download
  const cleanFilename = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', cleanFilename);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return true;
}
