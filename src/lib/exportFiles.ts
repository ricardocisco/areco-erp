import type { FieldType } from '../data/types';
import { formatDay, toCsv, type CsvColumn, type CsvRow } from './dataQueries';
import { formatValue } from './format';

export type ExportFormat = 'csv' | 'xlsx' | 'pdf';

export const EXPORT_FORMATS: Record<ExportFormat, { label: string; extension: string; description: string }> = {
  xlsx: { label: 'Excel (.xlsx)', extension: 'xlsx', description: 'Planilha formatada: cabeçalho, moeda, datas e totais prontos para usar.' },
  pdf: { label: 'PDF', extension: 'pdf', description: 'Documento para ler, imprimir ou anexar, com fonte, filtros e páginas numeradas.' },
  csv: { label: 'CSV', extension: 'csv', description: 'Só os dados, separados por ponto e vírgula. Bom para importar em outro sistema.' },
};

export const EXPORT_FORMAT_ORDER: ExportFormat[] = ['xlsx', 'pdf', 'csv'];

export interface ExportDocument {
  title: string;
  source: string;
  details: string[];
  generatedBy: string;
  generatedAt: Date;
  columns: CsvColumn[];
  rows: CsvRow[];
  totalRows?: number[];
  groupBy?: string;
  personalPurpose?: string;
}

export const COMPANY_LINE = 'Areco ERP · Empresa Exemplo Ltda · Matriz';
export const FICTIONAL_NOTE = 'Dados fictícios de demonstração.';

const generatedLine = (doc: ExportDocument) =>
  `Gerado por ${doc.generatedBy} em ${new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(doc.generatedAt)}. ${FICTIONAL_NOTE}`;

const personalLine = (purpose: string) => `Contém dados pessoais (LGPD). Finalidade informada: ${purpose}. Use só para essa finalidade e apague quando não precisar mais.`;

const isNumericType = (type: FieldType) => type === 'money' || type === 'number' || type === 'percent';
const isDateOnly = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

export function formatCell(value: CsvRow[string], type: FieldType): string {
  if (value === null || value === undefined || value === '') return '';
  if (type === 'date' && isDateOnly(value)) return formatDay(String(value));
  if (type === 'percent' && Number.isFinite(Number(value))) return `${Number(value).toFixed(1).replace('.', ',')}%`;
  return formatValue(value, type);
}

export interface ArrangedRows {
  rows: CsvRow[];
  totalRows: number[];
}

export function withTotals(doc: ExportDocument, subtotals: boolean): ArrangedRows {
  if (doc.totalRows?.length) return { rows: doc.rows, totalRows: doc.totalRows };
  const moneyColumns = doc.columns.filter((c) => c.type === 'money');
  const labelColumn = doc.columns[0];
  if (moneyColumns.length === 0 || !labelColumn || doc.rows.length === 0) return { rows: doc.rows, totalRows: [] };

  const sum = (rows: CsvRow[]) => Object.fromEntries(moneyColumns.map((c) => [c.id, Math.round(rows.reduce((acc, row) => acc + (Number(row[c.id]) || 0), 0) * 100) / 100]));
  const lineCount = (n: number) => `${n} ${n === 1 ? 'linha' : 'linhas'}`;
  const rows: CsvRow[] = [];
  const totalRows: number[] = [];
  const groupKey = doc.groupBy && doc.columns.some((c) => c.id === doc.groupBy) ? doc.groupBy : undefined;

  if (subtotals && groupKey) {
    let start = 0;
    while (start < doc.rows.length) {
      const key = doc.rows[start][groupKey];
      let end = start;
      while (end < doc.rows.length && doc.rows[end][groupKey] === key) end++;
      const group = doc.rows.slice(start, end);
      rows.push(...group);
      totalRows.push(rows.length);
      rows.push({ ...sum(group), [labelColumn.id]: `Subtotal ${key ?? ''} (${lineCount(group.length)})`.replace('  ', ' ') });
      start = end;
    }
  } else rows.push(...doc.rows);

  totalRows.push(rows.length);
  rows.push({ ...sum(doc.rows), [labelColumn.id]: `Total (${lineCount(doc.rows.length)})` });
  return { rows, totalRows };
}

export function fileName(base: string, format: ExportFormat): string {
  return `${base}.${EXPORT_FORMATS[format].extension}`;
}

export type Rgb = [number, number, number];

export function tokenRgb(name: string): Rgb | undefined {
  if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') return undefined;
  const raw = getComputedStyle(document.documentElement).getPropertyValue(`--color-${name}`).trim();
  const parts = raw.split(/\s+/).map(Number);
  return parts.length === 3 && parts.every((n) => Number.isFinite(n)) ? (parts as Rgb) : undefined;
}

const toHex = (rgb: Rgb | undefined) => (rgb ? `#${rgb.map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase()}` : undefined);

const PDF_SAFE: Record<string, string> = { '−': '-', '…': '...', '→': '->', '✓': 'sim', '✦': '*' };

export function pdfText(text: string): string {
  return Array.from(text, (ch) => {
    if (PDF_SAFE[ch]) return PDF_SAFE[ch];
    const code = ch.codePointAt(0)!;
    return code <= 0xff || '•–—‘’“”€'.includes(ch) ? ch : '?';
  }).join('');
}

export async function buildExportFile(format: ExportFormat, doc: ExportDocument): Promise<Blob> {
  if (format === 'csv') return new Blob([toCsv(doc.columns, doc.rows)], { type: 'text/csv;charset=utf-8' });
  if (format === 'xlsx') return buildXlsx(doc);
  return buildPdf(doc);
}

const XLSX_FORMAT: Partial<Record<FieldType, string>> = {
  money: '"R$" #,##0.00',
  percent: '0.0"%"',
  date: 'dd/mm/yyyy',
};

function xlsxCell(value: CsvRow[string], type: FieldType, bold: boolean, fill?: string) {
  const style = { ...(bold ? { fontWeight: 'bold' as const } : {}), ...(fill ? { backgroundColor: fill } : {}) };
  if (value === null || value === undefined || value === '') return { value: '', type: String, ...style };
  if (isNumericType(type) && Number.isFinite(Number(value))) {
    const number = Number(value);
    const format = XLSX_FORMAT[type] ?? (Number.isInteger(number) ? '#,##0' : '#,##0.00');
    return { value: number, type: Number, format, align: 'right' as const, ...style };
  }
  if (type === 'date' && isDateOnly(value)) {
    const [year, month, day] = String(value).split('-').map(Number);
    return { value: new Date(Date.UTC(year, month - 1, day)), type: Date, format: XLSX_FORMAT.date, ...style };
  }
  return { value: String(value), type: String, ...style };
}

async function buildXlsx(doc: ExportDocument): Promise<Blob> {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const primary = toHex(tokenRgb('primary'));
  const soft = toHex(tokenRgb('primary-soft'));
  const muted = toHex(tokenRgb('text-muted'));
  const inverse = toHex(tokenRgb('text-inverse'));
  const span = Math.max(1, doc.columns.length);
  const note = (text: string) => [{ value: text, type: String, columnSpan: span, ...(muted ? { textColor: muted } : {}) }];

  const intro = [
    [{ value: doc.title, type: String, fontWeight: 'bold' as const, fontSize: 14, columnSpan: span }],
    note(doc.source),
    ...doc.details.map(note),
    note(generatedLine(doc)),
    ...(doc.personalPurpose ? [note(personalLine(doc.personalPurpose))] : []),
    [],
  ];
  const header = doc.columns.map((c) => ({
    value: c.label,
    type: String,
    fontWeight: 'bold' as const,
    align: isNumericType(c.type) ? ('right' as const) : ('left' as const),
    ...(primary ? { backgroundColor: primary } : {}),
    ...(inverse ? { textColor: inverse } : {}),
  }));
  const arranged = withTotals(doc, false);
  const body = arranged.rows.map((row, index) => {
    const total = arranged.totalRows.includes(index);
    return doc.columns.map((c, column) => xlsxCell(row[c.id], total && column === 0 ? 'text' : c.type, total, total ? soft : undefined));
  });

  const widths = doc.columns.map((c) => {
    const longest = Math.max(c.label.length, ...doc.rows.map((row) => formatCell(row[c.id], c.type).length));
    return { width: Math.min(60, Math.max(10, longest + 2)) };
  });

  return writeXlsxFile([...intro, header, ...body], {
    sheet: doc.title.slice(0, 31).replace(/[\\/?*[\]:]/g, ' '),
    columns: widths,
    stickyRowsCount: intro.length + 1,
  }, { worker: false }).toBlob();
}

async function buildPdf(doc: ExportDocument): Promise<Blob> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const landscape = doc.columns.length > 5;
  const pdf = new jsPDF({ orientation: landscape ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 14;
  const text = tokenRgb('text') ?? [0, 0, 0];
  const muted = tokenRgb('text-muted') ?? text;
  const primary = tokenRgb('primary');
  const soft = tokenRgb('primary-soft');
  const zebra = tokenRgb('surface-muted');
  const border = tokenRgb('border');
  const inverse = tokenRgb('text-inverse');

  let y = margin;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(...muted);
  pdf.text(pdfText(COMPANY_LINE), margin, y);
  y += 7;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(15);
  pdf.setTextColor(...text);
  const titleLines = pdf.splitTextToSize(pdfText(doc.title), pageWidth - margin * 2);
  pdf.text(titleLines, margin, y);
  y += titleLines.length * 6.5;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  for (const line of [doc.source, ...doc.details, generatedLine(doc)]) {
    pdf.setTextColor(...(line === doc.source ? text : muted));
    const wrapped = pdf.splitTextToSize(pdfText(line), pageWidth - margin * 2);
    pdf.text(wrapped, margin, y);
    y += wrapped.length * 4.4;
  }
  if (primary) {
    pdf.setDrawColor(...primary);
    pdf.setLineWidth(0.4);
    pdf.line(margin, y, pageWidth - margin, y);
  }
  y += 4;

  const numericColumns = Object.fromEntries(
    doc.columns.map((c, index) => [index, isNumericType(c.type) ? { halign: 'right' as const } : {}]),
  );
  const footer = doc.personalPurpose ? personalLine(doc.personalPurpose) : FICTIONAL_NOTE;
  const arranged = withTotals(doc, true);
  const totalPagesToken = '{total}';

  autoTable(pdf, {
    startY: y,
    margin: { left: margin, right: margin, bottom: 18 },
    head: [doc.columns.map((c) => pdfText(c.label))],
    body: arranged.rows.map((row, index) =>
      doc.columns.map((c, column) => pdfText(formatCell(row[c.id], arranged.totalRows.includes(index) && column === 0 ? 'text' : c.type))),
    ),
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 1.8, textColor: text, overflow: 'linebreak', ...(border ? { lineColor: border } : {}), lineWidth: 0.1 },
    headStyles: { fontStyle: 'bold', ...(primary ? { fillColor: primary } : {}), ...(inverse ? { textColor: inverse } : {}) },
    alternateRowStyles: zebra ? { fillColor: zebra } : {},
    columnStyles: numericColumns,
    didParseCell: (data) => {
      if (data.section === 'head' && isNumericType(doc.columns[data.column.index]?.type ?? 'text')) data.cell.styles.halign = 'right';
      if (data.section === 'body' && arranged.totalRows.includes(data.row.index)) {
        data.cell.styles.fontStyle = 'bold';
        if (soft) data.cell.styles.fillColor = soft;
      }
    },
    didDrawPage: () => {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.5);
      pdf.setTextColor(...muted);
      const footerLines = pdf.splitTextToSize(pdfText(footer), pageWidth - margin * 2 - 30);
      pdf.text(footerLines, margin, pageHeight - 10);
      pdf.text(`Página ${pdf.getNumberOfPages()} de ${totalPagesToken}`, pageWidth - margin, pageHeight - 10, { align: 'right' });
    },
  });

  pdf.putTotalPages(totalPagesToken);
  pdf.setProperties({ title: pdfText(doc.title), subject: pdfText(doc.source), creator: 'Areco ERP' });
  return pdf.output('blob');
}

export function downloadBlob(name: string, blob: Blob): boolean {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return false;
  try {
    const link = document.createElement('a');
    if (!('download' in link)) return false;
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.download = name;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}
