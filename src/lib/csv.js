/**
 * Escapes a single CSV value safely.
 */
function escapeCsvCell(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Converts an array of row objects into a CSV download in the browser.
 */
export function downloadCsv(filename, headers, rows) {
  const lines = [
    headers.map((h) => escapeCsvCell(h.label)).join(','),
    ...rows.map((row) =>
      headers.map((h) => escapeCsvCell(row[h.key])).join(',')
    ),
  ];

  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
