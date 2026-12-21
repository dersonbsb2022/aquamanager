import type { PrismaClient, TpaRecurrence } from '@prisma/client';
import { addMonthsYmd, dateFromYmd, todayYmdSaoPaulo, ymdFromInstantSaoPaulo } from '../../shared/utils/tpa-calendar.js';
import { computePercentVolume } from '../../shared/utils/percent-volume.js';

export type FutureTpaRow = {
  id: string;
  ymd: string;
  volumeLiters: number;
  usedDechlorinator: boolean;
  notes: string | null;
  createdByUserId: string | null;
};

export type PlannedImportedSchedule = {
  sourceIds: string[];
  startsOn: string;
  volumeLiters: number;
  usedDechlorinator: boolean;
  notes: string | null;
  createdByUserId: string | null;
  recurrence: TpaRecurrence;
  intervalDays: number | null;
};

function sameVolume(a: number, b: number): boolean {
  return Math.abs(a - b) < 0.001;
}

function weekday(ymd: string): number {
  return dateFromYmd(ymd).getUTCDay();
}

function gapDays(from: string, to: string): number {
  const ms = dateFromYmd(to).getTime() - dateFromYmd(from).getTime();
  return Math.round(ms / 86_400_000);
}

function recurrenceFromGap(gap: number, dates: string[]): { recurrence: TpaRecurrence; intervalDays: number | null } {
  if (gap === 7) return { recurrence: 'WEEKLY', intervalDays: null };
  if (gap === 14) return { recurrence: 'BIWEEKLY', intervalDays: null };
  const monthly = dates.every((ymd, index) => index === 0 || addMonthsYmd(dates[index - 1], 1) === ymd);
  if (monthly) return { recurrence: 'MONTHLY', intervalDays: null };
  return { recurrence: 'CUSTOM', intervalDays: gap };
}

function dedupeSameDay(rows: FutureTpaRow[]): FutureTpaRow[] {
  const seen = new Set<string>();
  const unique: FutureTpaRow[] = [];
  for (const row of [...rows].sort((a, b) => a.ymd.localeCompare(b.ymd) || a.id.localeCompare(b.id))) {
    const key = `${row.ymd}:${row.volumeLiters}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(row);
  }
  return unique;
}

function constantGap(rows: FutureTpaRow[]): number | null {
  if (rows.length < 2) return null;
  const gap = gapDays(rows[0].ymd, rows[1].ymd);
  if (gap < 1) return null;
  for (let i = 2; i < rows.length; i += 1) {
    if (gapDays(rows[i - 1].ymd, rows[i].ymd) !== gap) return null;
  }
  return gap;
}

function planGroup(rows: FutureTpaRow[]): PlannedImportedSchedule[] {
  if (rows.length === 0) return [];
  const gap = constantGap(rows);
  const same = rows.every((row) => sameVolume(row.volumeLiters, rows[0].volumeLiters));
  if (gap != null && same) {
    const cadence = recurrenceFromGap(
      gap,
      rows.map((row) => row.ymd),
    );
    return [
      {
        sourceIds: rows.map((row) => row.id),
        startsOn: rows[0].ymd,
        volumeLiters: rows[0].volumeLiters,
        usedDechlorinator: rows[0].usedDechlorinator,
        notes: rows[0].notes,
        createdByUserId: rows[0].createdByUserId,
        recurrence: cadence.recurrence,
        intervalDays: cadence.intervalDays,
      },
    ];
  }

  const byWeekday = new Map<string, FutureTpaRow[]>();
  for (const row of rows) {
    const key = `${weekday(row.ymd)}:${row.volumeLiters}`;
    const list = byWeekday.get(key) ?? [];
    list.push(row);
    byWeekday.set(key, list);
  }

  const planned: PlannedImportedSchedule[] = [];
  const consumed = new Set<string>();
  for (const group of byWeekday.values()) {
    group.sort((a, b) => a.ymd.localeCompare(b.ymd));
    const groupGap = constantGap(group);
    if (group.length >= 2 && groupGap != null) {
      const cadence = recurrenceFromGap(
        groupGap,
        group.map((row) => row.ymd),
      );
      planned.push({
        sourceIds: group.map((row) => row.id),
        startsOn: group[0].ymd,
        volumeLiters: group[0].volumeLiters,
        usedDechlorinator: group[0].usedDechlorinator,
        notes: group[0].notes,
        createdByUserId: group[0].createdByUserId,
        recurrence: cadence.recurrence,
        intervalDays: cadence.intervalDays,
      });
      for (const row of group) consumed.add(row.id);
    }
  }

  for (const row of rows) {
    if (consumed.has(row.id)) continue;
    planned.push({
      sourceIds: [row.id],
      startsOn: row.ymd,
      volumeLiters: row.volumeLiters,
      usedDechlorinator: row.usedDechlorinator,
      notes: row.notes,
      createdByUserId: row.createdByUserId,
      recurrence: 'ONCE',
      intervalDays: null,
    });
  }

  return planned.sort((a, b) => a.startsOn.localeCompare(b.startsOn));
}

export function planImportedSchedules(rows: FutureTpaRow[]): PlannedImportedSchedule[] {
  return planGroup(dedupeSameDay(rows));
}

export async function importFutureWaterChangesAsSchedules(prisma: PrismaClient): Promise<number> {
  const today = todayYmdSaoPaulo();
  const changes = await prisma.waterChange.findMany({
    include: { aquarium: { select: { id: true, volumeLiters: true } } },
    orderBy: { changedAt: 'asc' },
  });

  const future = changes.filter((row) => ymdFromInstantSaoPaulo(row.changedAt) > today);
  if (future.length === 0) return 0;

  const byAquarium = new Map<string, typeof future>();
  for (const row of future) {
    const list = byAquarium.get(row.aquariumId) ?? [];
    list.push(row);
    byAquarium.set(row.aquariumId, list);
  }

  let created = 0;
  for (const [aquariumId, rows] of byAquarium) {
    const planned = planImportedSchedules(
      rows.map((row) => ({
        id: row.id,
        ymd: ymdFromInstantSaoPaulo(row.changedAt),
        volumeLiters: row.volumeLiters,
        usedDechlorinator: row.usedDechlorinator,
        notes: row.notes,
        createdByUserId: row.createdByUserId,
      })),
    );
    const aquariumVolume = rows[0]?.aquarium.volumeLiters ?? 0;
    const sourceIds = rows.map((row) => row.id);

    await prisma.$transaction(async (tx) => {
      for (const item of planned) {
        const percentVolume = computePercentVolume(item.volumeLiters, aquariumVolume);
        await tx.tpaSchedule.create({
          data: {
            aquariumId,
            volumeLiters: item.volumeLiters,
            percentVolume: percentVolume ?? undefined,
            usedDechlorinator: item.usedDechlorinator,
            notes: item.notes ?? undefined,
            recurrence: item.recurrence,
            intervalDays: item.intervalDays,
            startsOn: dateFromYmd(item.startsOn),
            nextDueOn: dateFromYmd(item.startsOn),
            createdByUserId: item.createdByUserId,
          },
        });
        created += 1;
      }
      await tx.waterChange.deleteMany({ where: { id: { in: sourceIds } } });
    });
  }

  return created;
}
