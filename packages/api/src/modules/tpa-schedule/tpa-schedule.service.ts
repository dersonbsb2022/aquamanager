import type { PrismaClient, TpaRecurrence, TpaSchedule } from '@prisma/client';
import { badRequest, notFound } from '../../shared/errors/app-error.js';
import {
  aquariumEditableWhere,
  aquariumViewableWhere,
  requireAquariumEdit,
  requireAquariumView,
} from '../../shared/middlewares/aquarium-access.js';
import { actorUserSelect } from '../../shared/types/actor-user.js';
import { computePercentVolume } from '../../shared/utils/percent-volume.js';
import {
  advanceUntilOnOrAfter,
  classifyTpaAlert,
  dateFromYmd,
  nextOccurrenceYmd,
  todayYmdSaoPaulo,
  ymdFromDbDate,
  type TpaAlertKind,
} from '../../shared/utils/tpa-calendar.js';
import { logAquariumActivity } from '../aquarium-activity/aquarium-activity.service.js';
import type { z } from 'zod';
import type {
  completeTpaScheduleBodySchema,
  createTpaScheduleBodySchema,
  updateTpaScheduleBodySchema,
} from './tpa-schedule.schema.js';

type CreateBody = z.infer<typeof createTpaScheduleBodySchema>;
type UpdateBody = z.infer<typeof updateTpaScheduleBodySchema>;
type CompleteBody = z.infer<typeof completeTpaScheduleBodySchema>;

const scheduleInclude = {
  createdBy: { select: actorUserSelect },
} as const;

function recurrenceLabel(recurrence: TpaRecurrence, intervalDays: number | null): string {
  if (recurrence === 'WEEKLY') return 'semanal';
  if (recurrence === 'BIWEEKLY') return 'quinzenal';
  if (recurrence === 'MONTHLY') return 'mensal';
  if (recurrence === 'ONCE') return 'somente nesta data';
  return `a cada ${intervalDays} dias`;
}

function serializeSchedule(row: TpaSchedule & { createdBy?: { id: string; name: string; email: string } | null }) {
  return {
    ...row,
    startsOn: ymdFromDbDate(row.startsOn),
    nextDueOn: ymdFromDbDate(row.nextDueOn),
  };
}

function assertCustomInterval(recurrence: TpaRecurrence, intervalDays: number | null | undefined) {
  if (recurrence === 'CUSTOM' && (intervalDays == null || intervalDays < 1)) {
    throw badRequest('Informe o intervalo em dias para a recorrência customizada');
  }
}

async function findEditableSchedule(prisma: PrismaClient, userId: string, scheduleId: string) {
  const schedule = await prisma.tpaSchedule.findFirst({
    where: { id: scheduleId, aquarium: aquariumEditableWhere(userId) },
    include: { aquarium: true },
  });
  if (!schedule) throw notFound('Agenda de TPA não encontrada');
  return schedule;
}

export async function listTpaSchedules(prisma: PrismaClient, userId: string, aquariumId: string) {
  await requireAquariumView(prisma, userId, aquariumId, { activeOnly: false });
  const items = await prisma.tpaSchedule.findMany({
    where: { aquariumId },
    orderBy: [{ active: 'desc' }, { nextDueOn: 'asc' }],
    include: scheduleInclude,
  });
  return { items: items.map(serializeSchedule) };
}

export type TpaUpcomingItem = {
  id: string;
  aquariumId: string;
  aquariumName: string;
  volumeLiters: number;
  percentVolume: number | null;
  recurrence: TpaRecurrence;
  intervalDays: number | null;
  nextDueOn: string;
  alertKind: TpaAlertKind | null;
  canEdit: boolean;
};

export async function listUpcomingTpaSchedules(prisma: PrismaClient, userId: string) {
  const today = todayYmdSaoPaulo();
  const schedules = await prisma.tpaSchedule.findMany({
    where: {
      active: true,
      aquarium: {
        isActive: true,
        ...aquariumViewableWhere(userId),
      },
    },
    include: {
      aquarium: {
        select: {
          id: true,
          name: true,
          userId: true,
          shares: { where: { userId }, select: { role: true }, take: 1 },
        },
      },
    },
    orderBy: [{ nextDueOn: 'asc' }, { aquarium: { name: 'asc' } }],
  });

  const items: TpaUpcomingItem[] = schedules.map((schedule) => {
    const nextDueOn = ymdFromDbDate(schedule.nextDueOn);
    return {
      id: schedule.id,
      aquariumId: schedule.aquarium.id,
      aquariumName: schedule.aquarium.name,
      volumeLiters: schedule.volumeLiters,
      percentVolume: schedule.percentVolume,
      recurrence: schedule.recurrence,
      intervalDays: schedule.intervalDays,
      nextDueOn,
      alertKind: classifyTpaAlert(nextDueOn, today),
      canEdit: schedule.aquarium.userId === userId || schedule.aquarium.shares[0]?.role === 'EDIT',
    };
  });

  return { today, items };
}

export async function createTpaSchedule(
  prisma: PrismaClient,
  userId: string,
  aquariumId: string,
  body: CreateBody,
) {
  const { aquarium } = await requireAquariumEdit(prisma, userId, aquariumId, { activeOnly: true });
  assertCustomInterval(body.recurrence, body.intervalDays);
  const percentVolume = computePercentVolume(body.volumeLiters, aquarium.volumeLiters);
  const intervalDays = body.recurrence === 'CUSTOM' ? (body.intervalDays ?? null) : null;

  return prisma.$transaction(async (tx) => {
    const created = await tx.tpaSchedule.create({
      data: {
        aquariumId,
        volumeLiters: body.volumeLiters,
        percentVolume: percentVolume ?? undefined,
        usedDechlorinator: body.usedDechlorinator,
        notes: body.notes ?? undefined,
        recurrence: body.recurrence,
        intervalDays,
        startsOn: dateFromYmd(body.startsOn),
        nextDueOn: dateFromYmd(body.startsOn),
        createdByUserId: userId,
      },
      include: scheduleInclude,
    });

    await logAquariumActivity(tx, {
      aquariumId,
      userId,
      action: 'CREATE',
      entityType: 'tpa_schedule',
      entityId: created.id,
      description: `Agendou TPA ${recurrenceLabel(created.recurrence, created.intervalDays)} a partir de ${body.startsOn}`,
    });

    return serializeSchedule(created);
  });
}

export async function updateTpaSchedule(
  prisma: PrismaClient,
  userId: string,
  scheduleId: string,
  body: UpdateBody,
) {
  const existing = await findEditableSchedule(prisma, userId, scheduleId);
  const recurrence = body.recurrence ?? existing.recurrence;
  const intervalDays =
    recurrence === 'CUSTOM'
      ? (body.intervalDays !== undefined ? body.intervalDays : existing.intervalDays)
      : null;
  assertCustomInterval(recurrence, intervalDays);

  const volumeLiters = body.volumeLiters ?? existing.volumeLiters;
  const percentVolume = computePercentVolume(volumeLiters, existing.aquarium.volumeLiters);
  const nextDueOn = body.nextDueOn ?? (body.startsOn ? body.startsOn : ymdFromDbDate(existing.nextDueOn));
  const startsOn = body.startsOn ?? ymdFromDbDate(existing.startsOn);

  return prisma.$transaction(async (tx) => {
    const updated = await tx.tpaSchedule.update({
      where: { id: scheduleId },
      data: {
        volumeLiters,
        percentVolume: percentVolume ?? undefined,
        usedDechlorinator: body.usedDechlorinator ?? existing.usedDechlorinator,
        notes: body.notes === undefined ? existing.notes : body.notes,
        recurrence,
        intervalDays,
        startsOn: dateFromYmd(startsOn),
        nextDueOn: dateFromYmd(nextDueOn),
        active: body.active ?? existing.active,
      },
      include: scheduleInclude,
    });

    await logAquariumActivity(tx, {
      aquariumId: existing.aquariumId,
      userId,
      action: 'UPDATE',
      entityType: 'tpa_schedule',
      entityId: scheduleId,
      description: `Atualizou a agenda de TPA (${recurrenceLabel(updated.recurrence, updated.intervalDays)})`,
    });

    return serializeSchedule(updated);
  });
}

export async function deleteTpaSchedule(prisma: PrismaClient, userId: string, scheduleId: string) {
  const existing = await findEditableSchedule(prisma, userId, scheduleId);
  await prisma.$transaction(async (tx) => {
    await tx.tpaSchedule.delete({ where: { id: scheduleId } });
    await logAquariumActivity(tx, {
      aquariumId: existing.aquariumId,
      userId,
      action: 'DELETE',
      entityType: 'tpa_schedule',
      entityId: scheduleId,
      description: 'Excluiu a agenda de TPA',
    });
  });
}

async function advanceSchedule(
  prisma: PrismaClient,
  userId: string,
  scheduleId: string,
  complete: CompleteBody | null,
) {
  const existing = await findEditableSchedule(prisma, userId, scheduleId);
  if (!existing.active) throw badRequest('Esta agenda de TPA está pausada');

  const today = todayYmdSaoPaulo();
  const due = ymdFromDbDate(existing.nextDueOn);
  const once = existing.recurrence === 'ONCE';
  const following = once ? due : nextOccurrenceYmd(due, existing.recurrence, existing.intervalDays);
  const nextDueOn = once ? due : advanceUntilOnOrAfter(following, today, existing.recurrence, existing.intervalDays);

  return prisma.$transaction(async (tx) => {
    let waterChange = null;
    if (complete) {
      const volumeLiters = complete.volumeLiters ?? existing.volumeLiters;
      const percentVolume = computePercentVolume(volumeLiters, existing.aquarium.volumeLiters);
      waterChange = await tx.waterChange.create({
        data: {
          aquariumId: existing.aquariumId,
          volumeLiters,
          percentVolume: percentVolume ?? undefined,
          usedDechlorinator: complete.usedDechlorinator ?? existing.usedDechlorinator,
          notes: complete.notes ?? existing.notes ?? undefined,
          createdByUserId: userId,
          scheduleId: existing.id,
        },
      });
    }

    const updated = await tx.tpaSchedule.update({
      where: { id: scheduleId },
      data: once ? { active: false } : { nextDueOn: dateFromYmd(nextDueOn) },
      include: scheduleInclude,
    });

    await logAquariumActivity(tx, {
      aquariumId: existing.aquariumId,
      userId,
      action: complete ? 'CREATE' : 'UPDATE',
      entityType: complete ? 'water_change' : 'tpa_schedule',
      entityId: complete ? waterChange?.id : scheduleId,
      description: complete
        ? once
          ? `Concluiu a TPA de ${waterChange?.volumeLiters} L.`
          : `Concluiu a TPA de ${waterChange?.volumeLiters} L. Próxima em ${nextDueOn}`
        : once
          ? `Pulou a TPA de ${due}.`
          : `Pulou a TPA de ${due}. Próxima em ${nextDueOn}`,
    });

    return { schedule: serializeSchedule(updated), waterChange };
  });
}

export async function completeTpaSchedule(
  prisma: PrismaClient,
  userId: string,
  scheduleId: string,
  body: CompleteBody,
) {
  return advanceSchedule(prisma, userId, scheduleId, body);
}

export async function skipTpaSchedule(prisma: PrismaClient, userId: string, scheduleId: string) {
  return advanceSchedule(prisma, userId, scheduleId, null);
}

export type TpaAlertItem = {
  id: string;
  kind: TpaAlertKind;
  dueOn: string;
  aquariumId: string;
  aquariumName: string;
  scheduleId: string;
  volumeLiters: number;
  percentVolume: number | null;
  recurrence: TpaRecurrence;
  intervalDays: number | null;
  canEdit: boolean;
  title: string;
  message: string;
};

export async function listTpaAlerts(prisma: PrismaClient, userId: string) {
  const today = todayYmdSaoPaulo();
  const schedules = await prisma.tpaSchedule.findMany({
    where: {
      active: true,
      aquarium: {
        isActive: true,
        ...aquariumViewableWhere(userId),
      },
    },
    include: {
      aquarium: {
        select: {
          id: true,
          name: true,
          userId: true,
          shares: { where: { userId }, select: { role: true }, take: 1 },
        },
      },
    },
    orderBy: { nextDueOn: 'asc' },
  });

  const items: TpaAlertItem[] = [];
  for (const schedule of schedules) {
    const dueOn = ymdFromDbDate(schedule.nextDueOn);
    const kind = classifyTpaAlert(dueOn, today);
    if (!kind) continue;
    const when =
      kind === 'DAY_BEFORE' ? 'amanhã' : kind === 'DUE_TODAY' ? 'hoje' : 'atrasada';
    items.push({
      id: `${schedule.id}:${dueOn}:${kind}`,
      kind,
      dueOn,
      aquariumId: schedule.aquarium.id,
      aquariumName: schedule.aquarium.name,
      scheduleId: schedule.id,
      volumeLiters: schedule.volumeLiters,
      percentVolume: schedule.percentVolume,
      recurrence: schedule.recurrence,
      intervalDays: schedule.intervalDays,
      canEdit: schedule.aquarium.userId === userId || schedule.aquarium.shares[0]?.role === 'EDIT',
      title: `TPA ${when}: ${schedule.aquarium.name}`,
      message:
        kind === 'DAY_BEFORE'
          ? `Amanhã é dia de TPA no aquário ${schedule.aquarium.name} (${schedule.volumeLiters} L).`
          : kind === 'DUE_TODAY'
            ? `Hoje é dia de TPA no aquário ${schedule.aquarium.name} (${schedule.volumeLiters} L).`
            : `A TPA do aquário ${schedule.aquarium.name} estava marcada para ${dueOn} e ainda não foi concluída.`,
    });
  }

  return {
    today,
    items,
    counts: {
      dayBefore: items.filter((i) => i.kind === 'DAY_BEFORE').length,
      today: items.filter((i) => i.kind === 'DUE_TODAY').length,
      overdue: items.filter((i) => i.kind === 'OVERDUE').length,
      total: items.length,
    },
  };
}
