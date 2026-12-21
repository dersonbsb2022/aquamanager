import type { PrismaClient } from '@prisma/client';
import { buildMeta, offsetFromPage, paginationQuerySchema } from '../../shared/utils/pagination.js';
import { notFound } from '../../shared/errors/app-error.js';
import {
  aquariumEditableWhere,
  requireAquariumEdit,
  requireAquariumView,
} from '../../shared/middlewares/aquarium-access.js';
import { actorUserSelect } from '../../shared/types/actor-user.js';
import { computePercentVolume } from '../../shared/utils/percent-volume.js';
import { startOfNextSaoPauloDay, todayYmdSaoPaulo } from '../../shared/utils/tpa-calendar.js';
import { logAquariumActivity } from '../aquarium-activity/aquarium-activity.service.js';
import type { z } from 'zod';
import type { createWaterChangeBodySchema } from './water-change.schema.js';

type CreateBody = z.infer<typeof createWaterChangeBodySchema>;

export async function listWaterChanges(
  prisma: PrismaClient,
  userId: string,
  aquariumId: string,
  query: z.infer<typeof paginationQuerySchema>,
) {
  await requireAquariumView(prisma, userId, aquariumId, { activeOnly: false });
  const { page, perPage } = query;
  const where = {
    aquariumId,
    changedAt: { lt: startOfNextSaoPauloDay(todayYmdSaoPaulo()) },
  };
  const total = await prisma.waterChange.count({ where });
  const items = await prisma.waterChange.findMany({
    where,
    orderBy: { changedAt: 'desc' },
    skip: offsetFromPage(page, perPage),
    take: perPage,
    include: { createdBy: { select: actorUserSelect } },
  });
  return { items, meta: buildMeta(page, perPage, total) };
}

export async function createWaterChange(
  prisma: PrismaClient,
  userId: string,
  aquariumId: string,
  body: CreateBody,
) {
  const { aquarium } = await requireAquariumEdit(prisma, userId, aquariumId, { activeOnly: true });
  const percentVolume = computePercentVolume(body.volumeLiters, aquarium.volumeLiters);

  return prisma.$transaction(async (tx) => {
    const wc = await tx.waterChange.create({
      data: {
        aquariumId,
        changedAt: body.changedAt ?? undefined,
        volumeLiters: body.volumeLiters,
        percentVolume: percentVolume ?? undefined,
        usedDechlorinator: body.usedDechlorinator,
        notes: body.notes ?? undefined,
        createdByUserId: userId,
      },
      include: { createdBy: { select: actorUserSelect } },
    });

    await logAquariumActivity(tx, {
      aquariumId,
      userId,
      action: 'CREATE',
      entityType: 'water_change',
      entityId: wc.id,
      description: `Registrou TPA de ${wc.volumeLiters} L`,
    });

    return wc;
  });
}

export async function deleteWaterChange(prisma: PrismaClient, userId: string, waterChangeId: string) {
  const wc = await prisma.waterChange.findFirst({
    where: { id: waterChangeId, aquarium: aquariumEditableWhere(userId) },
  });
  if (!wc) throw notFound('TPA não encontrada');

  await prisma.$transaction(async (tx) => {
    await tx.waterChange.delete({ where: { id: waterChangeId } });
    await logAquariumActivity(tx, {
      aquariumId: wc.aquariumId,
      userId,
      action: 'DELETE',
      entityType: 'water_change',
      entityId: waterChangeId,
      description: 'Excluiu TPA',
    });
  });
}
