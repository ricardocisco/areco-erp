import type { FieldType } from '../data/types';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const number = new Intl.NumberFormat('pt-BR');
const date = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const dateTime = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

export function formatValue(value: unknown, type: FieldType): string {
  if (value === null || value === undefined || value === '') return '—';
  switch (type) {
    case 'money':
      return money.format(Number(value));
    case 'number':
      return number.format(Number(value));
    case 'percent':
      return `${number.format(Math.round(Number(value) * 10) / 10)}%`;
    case 'date':
      return date.format(new Date(/^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? `${value}T12:00:00` : String(value)));
    default:
      return String(value);
  }
}

export const formatMoney = (value: number) => money.format(value);
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso));

/** "há 3 dias", "há 2 meses" — para listas, onde a data exata importa menos. */
export function relativeTime(iso: string, now = new Date()): string {
  const diff = Math.max(0, now.getTime() - new Date(iso).getTime());
  const min = Math.round(diff / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  const hours = Math.round(min / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.round(hours / 24);
  if (days < 30) return `há ${days} ${days === 1 ? 'dia' : 'dias'}`;
  const months = Math.round(days / 30);
  if (months < 12) return `há ${months} ${months === 1 ? 'mês' : 'meses'}`;
  return `há ${Math.round(months / 12)} ano(s)`;
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
