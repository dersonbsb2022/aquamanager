import { describe, expect, it } from 'vitest';
import { planImportedSchedules, type FutureTpaRow } from '../src/modules/tpa-schedule/tpa-import.js';

function row(id: string, ymd: string, volumeLiters: number): FutureTpaRow {
  return {
    id,
    ymd,
    volumeLiters,
    usedDechlorinator: false,
    notes: null,
    createdByUserId: null,
  };
}

describe('importação de TPAs futuras', () => {
  it('transforma uma sequência semanal no mesmo volume em uma agenda semanal', () => {
    const planned = planImportedSchedules([
      row('a', '2026-12-24', 13),
      row('b', '2026-12-31', 13),
      row('c', '2027-01-07', 13),
    ]);
    expect(planned).toEqual([
      expect.objectContaining({
        startsOn: '2026-12-24',
        volumeLiters: 13,
        recurrence: 'WEEKLY',
        sourceIds: ['a', 'b', 'c'],
      }),
    ]);
  });

  it('separa volume diferente e mantém a data isolada', () => {
    const planned = planImportedSchedules([
      row('a', '2026-12-27', 3),
      row('b', '2027-01-03', 3),
      row('c', '2027-01-10', 3),
      row('d', '2027-01-17', 3),
      row('e', '2027-01-24', 5),
    ]);
    expect(planned).toEqual([
      expect.objectContaining({ startsOn: '2026-12-27', volumeLiters: 3, recurrence: 'WEEKLY' }),
      expect.objectContaining({ startsOn: '2027-01-24', volumeLiters: 5, recurrence: 'ONCE' }),
    ]);
  });

  it('reconhece duas séries semanais em dias diferentes da semana', () => {
    const planned = planImportedSchedules([
      row('a', '2026-12-23', 3),
      row('b', '2026-12-27', 3),
      row('dup', '2026-12-27', 3),
      row('c', '2026-12-30', 3),
      row('d', '2027-01-03', 3),
      row('e', '2027-01-06', 3),
      row('f', '2027-01-10', 3),
      row('g', '2027-01-13', 3),
      row('h', '2027-01-17', 3),
    ]);
    expect(planned.map((item) => [item.startsOn, item.recurrence, item.volumeLiters])).toEqual([
      ['2026-12-23', 'WEEKLY', 3],
      ['2026-12-27', 'WEEKLY', 3],
    ]);
  });

  it('mantém a primeira data avulsa quando o volume muda e o restante é quinzenal', () => {
    const planned = planImportedSchedules([
      row('a', '2026-12-23', 14),
      row('b', '2027-01-06', 24),
      row('c', '2027-01-20', 24),
    ]);
    expect(planned).toEqual([
      expect.objectContaining({ startsOn: '2026-12-23', volumeLiters: 14, recurrence: 'ONCE' }),
      expect.objectContaining({ startsOn: '2027-01-06', volumeLiters: 24, recurrence: 'BIWEEKLY' }),
    ]);
  });
});
