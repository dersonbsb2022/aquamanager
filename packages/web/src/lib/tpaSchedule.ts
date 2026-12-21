import type { TpaRecurrence } from '../types/api.js';

export function recurrenceLabel(recurrence: TpaRecurrence, intervalDays: number | null): string {
  if (recurrence === 'WEEKLY') return 'Semanal';
  if (recurrence === 'BIWEEKLY') return 'Quinzenal';
  if (recurrence === 'MONTHLY') return 'Mensal';
  if (recurrence === 'ONCE') return 'Somente nesta data';
  return intervalDays ? `A cada ${intervalDays} dias` : 'Customizada';
}

export function formatYmdBr(ymd: string): string {
  const [y, m, d] = ymd.split('-');
  if (!y || !m || !d) return ymd;
  return `${d}/${m}/${y}`;
}

export function todayYmdLocal(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function alertKindLabel(kind: 'DAY_BEFORE' | 'DUE_TODAY' | 'OVERDUE'): string {
  if (kind === 'DAY_BEFORE') return 'Amanhã';
  if (kind === 'DUE_TODAY') return 'Hoje';
  return 'Atrasada';
}
