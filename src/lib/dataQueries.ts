import clientesJson from '../data/mock/clientes.json';
import lancamentosJson from '../data/mock/lancamentos.json';
import type { Cliente, FieldType, Lancamento } from '../data/types';
import { TODAY } from './sampleRows';
import { normalize } from './similarity';

const CLIENTES = clientesJson as Cliente[];
const LANCAMENTOS = lancamentosJson as Lancamento[];

export interface Period {
  start: string;
  end: string;
  label: string;
  partial: boolean;
}

const MONTH_NAMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MONTH_WORDS = MONTH_NAMES.map(normalize);
const MONTH_PATTERN = new RegExp(`\\b(${MONTH_WORDS.join('|')})\\b(?:\\s+(?:de\\s+)?(\\d{4}))?`);

const pad = (n: number) => String(n).padStart(2, '0');
const isoDay = (year: number, month0: number, day: number) => `${year}-${pad(month0 + 1)}-${pad(day)}`;
const round2 = (n: number) => Math.round(n * 100) / 100;

export const todayIso = (today = TODAY) => isoDay(today.getFullYear(), today.getMonth(), today.getDate());

export function formatDay(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
}

export function monthPeriod(year: number, month0: number, today = TODAY): Period {
  const lastDay = new Date(year, month0 + 1, 0).getDate();
  const current = year === today.getFullYear() && month0 === today.getMonth();
  return {
    start: isoDay(year, month0, 1),
    end: isoDay(year, month0, current ? today.getDate() : lastDay),
    label: `${MONTH_NAMES[month0]} de ${year}`,
    partial: current,
  };
}

export function previousMonth(period: Period, today = TODAY): Period {
  const year = Number(period.start.slice(0, 4));
  const month0 = Number(period.start.slice(5, 7)) - 1;
  return month0 === 0 ? monthPeriod(year - 1, 11, today) : monthPeriod(year, month0 - 1, today);
}

export function describePeriod(period: Period): string {
  return period.partial ? `${period.label}, até ${formatDay(period.end).slice(0, 5)}` : period.label;
}

const partialNotice = (period: Period) =>
  `O mês de ${period.label} ainda não terminou: os números vão até ${formatDay(period.end)} e ainda podem mudar.`;

export interface PeriodReading {
  period: Period;
  assumptions: string[];
}

export function periodFromText(text: string, today = TODAY): PeriodReading {
  const t = normalize(text);
  const current = monthPeriod(today.getFullYear(), today.getMonth(), today);
  const last = previousMonth(current, today);

  if (/mes (passado|anterior)|ultimo mes/.test(t)) return { period: last, assumptions: [] };
  if (/(este|neste|deste|desse|nesse|esse) mes|mes (atual|corrente)/.test(t)) return { period: current, assumptions: [partialNotice(current)] };

  const named = t.match(MONTH_PATTERN);
  if (named) {
    const month0 = MONTH_WORDS.indexOf(named[1]);
    const explicitYear = named[2] ? Number(named[2]) : undefined;
    const year = explicitYear ?? (month0 > today.getMonth() ? today.getFullYear() - 1 : today.getFullYear());
    const period = monthPeriod(year, month0, today);
    const assumptions = period.partial ? [partialNotice(period)] : explicitYear ? [] : [`Você não disse o ano, então usei ${period.label}.`];
    return { period, assumptions };
  }

  return { period: last, assumptions: [`Você não disse o período, então usei o último mês fechado: ${last.label}.`] };
}

export interface CategoryLine {
  categoria: string;
  valor: number;
  anterior: number;
}

export interface ClosingTotals {
  receitas: number;
  despesas: number;
  resultado: number;
  margem: number;
}

export interface Closing {
  period: Period;
  previous: Period;
  receitas: CategoryLine[];
  despesas: CategoryLine[];
  totals: ClosingTotals;
  previousTotals: ClosingTotals;
  count: number;
}

const inPeriod = (period: Period) => (l: Lancamento) => l.data >= period.start && l.data <= period.end;

function comparablePrevious(period: Period, today: Date): Period {
  const previous = previousMonth(period, today);
  if (!period.partial) return previous;
  const day = Math.min(Number(period.end.slice(8, 10)), Number(previous.end.slice(8, 10)));
  return { ...previous, end: `${previous.start.slice(0, 8)}${pad(day)}`, partial: true };
}

function totalsOf(entries: Lancamento[]): ClosingTotals {
  const receitas = round2(entries.filter((l) => l.tipo === 'Receita').reduce((sum, l) => sum + l.valor, 0));
  const despesas = round2(entries.filter((l) => l.tipo === 'Despesa').reduce((sum, l) => sum + l.valor, 0));
  const resultado = round2(receitas - despesas);
  return { receitas, despesas, resultado, margem: receitas ? (resultado / receitas) * 100 : 0 };
}

function linesOf(tipo: Lancamento['tipo'], current: Lancamento[], previous: Lancamento[]): CategoryLine[] {
  const byCategory = new Map<string, CategoryLine>();
  const lineFor = (categoria: string) => {
    const existing = byCategory.get(categoria);
    if (existing) return existing;
    const created = { categoria, valor: 0, anterior: 0 };
    byCategory.set(categoria, created);
    return created;
  };
  for (const l of current) if (l.tipo === tipo) lineFor(l.categoria).valor += l.valor;
  for (const l of previous) if (l.tipo === tipo) lineFor(l.categoria).anterior += l.valor;
  return [...byCategory.values()]
    .map((line) => ({ ...line, valor: round2(line.valor), anterior: round2(line.anterior) }))
    .sort((a, b) => b.valor - a.valor || b.anterior - a.anterior);
}

export function computeClosing(period: Period, today = TODAY): Closing {
  const previous = comparablePrevious(period, today);
  const current = LANCAMENTOS.filter(inPeriod(period));
  const before = LANCAMENTOS.filter(inPeriod(previous));
  return {
    period,
    previous,
    receitas: linesOf('Receita', current, before),
    despesas: linesOf('Despesa', current, before),
    totals: totalsOf(current),
    previousTotals: totalsOf(before),
    count: current.length,
  };
}

export function percentChange(current: number, previous: number): number | null {
  if (!previous) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

export const RAMOS: Array<{ ramo: string; pattern: RegExp }> = [
  { ramo: 'Posto de combustível', pattern: /posto|combustive/ },
  { ramo: 'Supermercado', pattern: /supermercad|mercado/ },
  { ramo: 'Farmácia', pattern: /farmac|drogari/ },
  { ramo: 'Construtora', pattern: /construtor|construcao/ },
  { ramo: 'Transportadora', pattern: /transportador|logistic/ },
  { ramo: 'Restaurante', pattern: /restaurante|lanchonete/ },
  { ramo: 'Indústria metalúrgica', pattern: /metalurg|industria/ },
  { ramo: 'Oficina mecânica', pattern: /oficina|mecanic/ },
];

export function detectRamo(text: string): string | undefined {
  const t = normalize(text);
  return RAMOS.find((r) => r.pattern.test(t))?.ramo;
}

export function queryClients({ ramo, onlyActive = false }: { ramo?: string; onlyActive?: boolean }): Cliente[] {
  return CLIENTES.filter((c) => (!ramo || c.ramo === ramo) && (!onlyActive || c.situacao === 'Ativo')).sort((a, b) =>
    a.razaoSocial.localeCompare(b.razaoSocial, 'pt-BR'),
  );
}

const CLIENT_FIELD: Record<string, keyof Cliente> = {
  cli_codigo: 'codigo',
  cli_razao: 'razaoSocial',
  cli_cnpj: 'cnpj',
  cli_ramo: 'ramo',
  cli_cidade: 'cidade',
  cli_situacao: 'situacao',
  cli_contato: 'contato',
  cli_telefone: 'telefone',
  cli_email: 'email',
  cli_desde: 'clienteDesde',
  cli_limite: 'limiteCredito',
};

export function clientValue(cliente: Cliente, fieldId: string): string | number {
  const key = CLIENT_FIELD[fieldId];
  return key ? cliente[key] : '';
}

const HIDDEN = '•';

export function mask(fieldId: string, value: string | number): string {
  const text = String(value);
  if (fieldId === 'cli_email') {
    const [local, domain = ''] = text.split('@');
    return `${local.slice(0, 2)}${HIDDEN.repeat(3)}@${domain}`;
  }
  if (fieldId === 'cli_telefone') {
    const areaCode = text.match(/^\(\d{2}\)\s*/)?.[0] ?? '';
    const rest = text.slice(areaCode.length);
    const digits = rest.replace(/\D/g, '').length;
    let seen = 0;
    return areaCode + rest.replace(/\d/g, (digit) => (seen++ < digits - 2 ? HIDDEN : digit));
  }
  if (fieldId === 'cli_contato') {
    return text
      .split(/\s+/)
      .filter((word) => /^\p{Lu}/u.test(word))
      .map((word) => `${word[0]}.`)
      .join(' ');
  }
  return text;
}

export interface CsvColumn {
  id: string;
  label: string;
  type: FieldType;
}

export type CsvRow = Record<string, string | number | null | undefined>;

const csvCell = (raw: string) => (/[;"\r\n]/.test(raw) ? `"${raw.replace(/"/g, '""')}"` : raw);

function csvValue(value: CsvRow[string], type: FieldType): string {
  if (value === null || value === undefined || value === '') return '';
  if (type === 'money') return Number(value).toFixed(2).replace('.', ',');
  if (type === 'percent') return Number(value).toFixed(1).replace('.', ',');
  if (type === 'number') return String(value).replace('.', ',');
  if (type === 'date') return /^\d{4}-\d{2}-\d{2}/.test(String(value)) ? formatDay(String(value)) : String(value);
  return String(value);
}

export function toCsv(columns: CsvColumn[], rows: CsvRow[]): string {
  const header = columns.map((c) => csvCell(c.label)).join(';');
  const body = rows.map((row) => columns.map((c) => csvCell(csvValue(row[c.id], c.type))).join(';'));
  return `﻿${[header, ...body].join('\r\n')}\r\n`;
}

export function download(filename: string, content: string, mimeType = 'text/csv;charset=utf-8'): boolean {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return false;
  try {
    const link = document.createElement('a');
    if (!('download' in link)) return false;
    const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
    link.href = url;
    link.download = filename;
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

export function slug(text: string): string {
  return normalize(text)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
