import type { PrismaClient } from '@prisma/client';
import { buildMeta, offsetFromPage, paginationQuerySchema } from '../../shared/utils/pagination.js';
import { notFound } from '../../shared/errors/app-error.js';
import {
  aquariumEditableWhere,
  requireAquariumEdit,
  requireAquariumView,
} from '../../shared/middlewares/aquarium-access.js';
import { actorUserSelect } from '../../shared/types/actor-user.js';
import { logAquariumActivity } from '../aquarium-activity/aquarium-activity.service.js';
import type { z } from 'zod';
import type { createDosingBodySchema } from './dosing.schema.js';

type CreateBody = z.infer<typeof createDosingBodySchema>;

export async function listDosings(
  prisma: PrismaClient,
  userId: string,
  aquariumId: string,
  query: z.infer<typeof paginationQuerySchema>,
) {
  await requireAquariumView(prisma, userId, aquariumId, { activeOnly: false });
  const { page, perPage } = query;
  const where = { aquariumId };
  const total = await prisma.dosing.count({ where });
  const items = await prisma.dosing.findMany({
    where,
    orderBy: { dosedAt: 'desc' },
    skip: offsetFromPage(page, perPage),
    take: perPage,
    include: { createdBy: { select: actorUserSelect } },
  });
  return { items, meta: buildMeta(page, perPage, total) };
}

export async function createDosing(
  prisma: PrismaClient,
  userId: string,
  aquariumId: string,
  body: CreateBody,
) {
  await requireAquariumEdit(prisma, userId, aquariumId, { activeOnly: true });

  return prisma.$transaction(async (tx) => {
    const dosing = await tx.dosing.create({
      data: {
        aquariumId,
        productName: body.productName,
        amountMl: body.amountMl,
        dosedAt: body.dosedAt ?? undefined,
        purpose: body.purpose ?? undefined,
        notes: body.notes ?? undefined,
        createdByUserId: userId,
      },
      include: { createdBy: { select: actorUserSelect } },
    });

    await logAquariumActivity(tx, {
      aquariumId,
      userId,
      action: 'CREATE',
      entityType: 'dosing',
      entityId: dosing.id,
      description: `Registrou dosagem de ${dosing.productName}`,
    });

    return dosing;
  });
}

export async function deleteDosing(prisma: PrismaClient, userId: string, dosingId: string) {
  const dosing = await prisma.dosing.findFirst({
    where: { id: dosingId, aquarium: aquariumEditableWhere(userId) },
  });
  if (!dosing) throw notFound('Dosagem não encontrada');

  await prisma.$transaction(async (tx) => {
    await tx.dosing.delete({ where: { id: dosingId } });
    await logAquariumActivity(tx, {
      aquariumId: dosing.aquariumId,
      userId,
      action: 'DELETE',
      entityType: 'dosing',
      entityId: dosingId,
      description: `Excluiu dosagem de ${dosing.productName}`,
    });
  });
}
