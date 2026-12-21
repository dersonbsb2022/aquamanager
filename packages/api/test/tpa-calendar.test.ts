import { describe, expect, it } from 'vitest';
import {
  addMonthsYmd,
  advanceUntilOnOrAfter,
  classifyTpaAlert,
  nextOccurrenceYmd,
} from '../src/shared/utils/tpa-calendar.js';

describe('calendário de TPA', () => {
  it('avança semanal, quinzenal e customizado', () => {
    expect(nextOccurrenceYmd('2026-12-21', 'WEEKLY', null)).toBe('2026-12-28');
    expect(nextOccurrenceYmd('2026-12-21', 'BIWEEKLY', null)).toBe('2027-01-04');
    expect(nextOccurrenceYmd('2026-12-21', 'CUSTOM', 10)).toBe('2026-12-31');
    expect(nextOccurrenceYmd('2026-12-21', 'ONCE', null)).toBe('2026-12-21');
  });

  it('mensal respeita o último dia do mês', () => {
    expect(addMonthsYmd('2026-01-31', 1)).toBe('2026-02-28');
    expect(nextOccurrenceYmd('2026-01-31', 'MONTHLY', null)).toBe('2026-02-28');
  });

  it('pula ocorrências atrasadas até o próximo dia válido', () => {
    expect(advanceUntilOnOrAfter('2026-12-01', '2026-12-21', 'WEEKLY', null)).toBe('2026-12-22');
  });

  it('classifica alerta do dia anterior, do dia e atrasado', () => {
    expect(classifyTpaAlert('2026-12-22', '2026-12-21')).toBe('DAY_BEFORE');
    expect(classifyTpaAlert('2026-12-21', '2026-12-21')).toBe('DUE_TODAY');
    expect(classifyTpaAlert('2026-12-20', '2026-12-21')).toBe('OVERDUE');
    expect(classifyTpaAlert('2026-12-23', '2026-12-21')).toBe(null);
  });
});
