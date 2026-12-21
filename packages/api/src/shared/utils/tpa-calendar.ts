import type { TpaRecurrence } from '@prisma/client';

const TZ = 'America/Sao_Paulo';

export type TpaAlertKind = 'DAY_BEFORE' | 'DUE_TODAY' | 'OVERDUE';

export function todayYmdSaoPaulo(now = new Date()): string {
  return ymdFromInstantSaoPaulo(now);
}

export function ymdFromInstantSaoPaulo(value: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(value);
}

/** Início do dia seguinte em America/Sao_Paulo, como instante UTC. O fuso não observa horário de verão. */
export function startOfNextSaoPauloDay(todayYmd: string): Date {
  return new Date(`${addDaysYmd(todayYmd, 1)}T03:00:00.000Z`);
}

export function addDaysYmd(ymd: string, days: number): string {
  const d = dateFromYmd(ymd);
  d.setUTCDate(d.getUTCDate() + days);
  return ymdFromUtcDate(d);
}

export function addMonthsYmd(ymd: string, months: number): string {
  const [year, month, day] = ymd.split('-').map(Number);
  const firstOfTarget = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(
    Date.UTC(firstOfTarget.getUTCFullYear(), firstOfTarget.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const clamped = Math.min(day, lastDay);
  const mm = String(firstOfTarget.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(clamped).padStart(2, '0');
  return `${firstOfTarget.getUTCFullYear()}-${mm}-${dd}`;
}

export function nextOccurrenceYmd(
  currentYmd: string,
  recurrence: TpaRecurrence,
  intervalDays: number | null,
): string {
  if (recurrence === 'ONCE') return currentYmd;
  if (recurrence === 'WEEKLY') return addDaysYmd(currentYmd, 7);
  if (recurrence === 'BIWEEKLY') return addDaysYmd(currentYmd, 14);
  if (recurrence === 'MONTHLY') return addMonthsYmd(currentYmd, 1);
  const days = intervalDays ?? 0;
  if (days < 1) {
    throw new Error('intervalDays inválido para recorrência customizada');
  }
  return addDaysYmd(currentYmd, days);
}

/** Avança a data até ela ficar no dia informado ou depois. */
export function advanceUntilOnOrAfter(
  dueYmd: string,
  minYmd: string,
  recurrence: TpaRecurrence,
  intervalDays: number | null,
): string {
  let next = dueYmd;
  let guard = 0;
  while (next < minYmd && guard < 400) {
    next = nextOccurrenceYmd(next, recurrence, intervalDays);
    guard += 1;
  }
  return next;
}

export function classifyTpaAlert(dueYmd: string, todayYmd: string): TpaAlertKind | null {
  if (dueYmd < todayYmd) return 'OVERDUE';
  if (dueYmd === todayYmd) return 'DUE_TODAY';
  if (dueYmd === addDaysYmd(todayYmd, 1)) return 'DAY_BEFORE';
  return null;
}

export function dateFromYmd(ymd: string): Date {
  return new Date(`${ymd}T00:00:00.000Z`);
}

export function ymdFromDbDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function ymdFromUtcDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function isYmd(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = dateFromYmd(value);
  return !Number.isNaN(d.getTime()) && ymdFromUtcDate(d) === value;
}
