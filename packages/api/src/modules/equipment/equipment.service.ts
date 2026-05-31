import type { PrismaClient } from '@prisma/client';
import { notFound } from '../../shared/errors/app-error.js';
import { buildMeta, offsetFromPage, paginationQuerySchema } from '../../shared/utils/pagination.js';
import {
  aquariumEditableWhere,
  requireAquariumEdit,
  requireAquariumView,
} from '../../shared/middlewares/aquarium-access.js';
import { actorUserSelect } from '../../shared/types/actor-user.js';
import { logAquariumActivity } from '../aquarium-activity/aquarium-activity.service.js';
import type { z } from 'zod';
import type {
  createEquipmentBodySchema,
  equipmentMaintenanceBodySchema,
  updateEquipmentBodySchema,
} from './equipment.schema.js';

type CreateBody = z.infer<typeof createEquipmentBodySchema>;
type UpdateBody = z.infer<typeof updateEquipmentBodySchema>;
type MaintBody = z.infer<typeof equipmentMaintenanceBodySchema>;

const actorInclude = {
  createdBy: { select: actorUserSelect },
  updatedBy: { select: actorUserSelect },
} as const;

export async function listEquipments(
  prisma: PrismaClient,
  userId: string,
  aquariumId: string,
  query: z.infer<typeof paginationQuerySchema>,
) {
  await requireAquariumView(prisma, userId, aquariumId, { activeOnly: false });
  const { page, perPage } = query;
  const where = { aquariumId };
  const total = await prisma.equipment.count({ where });
  const items = await prisma.equipment.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    skip: offsetFromPage(page, perPage),
    take: perPage,
    include: actorInclude,
  });
  return { items, meta: buildMeta(page, perPage, total) };
}

export async function createEquipment(
  prisma: PrismaClient,
  userId: string,
  aquariumId: string,
  body: CreateBody,
) {
  await requireAquariumEdit(prisma, userId, aquariumId, { activeOnly: true });

  return prisma.$transaction(async (tx) => {
    const equipment = await tx.equipment.create({
      data: {
        aquariumId,
        type: body.type,
        brand: body.brand ?? undefined,
        model: body.model ?? undefined,
        installedAt: body.installedAt ?? undefined,
        lastMaintenanceAt: body.lastMaintenanceAt ?? undefined,
        nextMaintenanceAt: body.nextMaintenanceAt ?? undefined,
        notes: body.notes ?? undefined,
        createdByUserId: userId,
      },
      include: actorInclude,
    });

    await logAquariumActivity(tx, {
      aquariumId,
      userId,
      action: 'CREATE',
      entityType: 'equipment',
      entityId: equipment.id,
      description: 'Registrou equipamento',
    });

    return equipment;
  });
}

export async function updateEquipment(
  prisma: PrismaClient,
  userId: string,
  equipmentId: string,
  body: UpdateBody,
) {
  const equipment = await prisma.equipment.findFirst({
    where: { id: equipmentId, aquarium: aquariumEditableWhere(userId) },
  });
  if (!equipment) throw notFound('Equipamento não encontrado');

  return prisma.$transaction(async (tx) => {
    const updated = await tx.equipment.update({
      where: { id: equipmentId },
      data: { ...body, updatedByUserId: userId },
      include: actorInclude,
    });

    await logAquariumActivity(tx, {
      aquariumId: equipment.aquariumId,
      userId,
      action: 'UPDATE',
      entityType: 'equipment',
      entityId: equipmentId,
      description: 'Atualizou equipamento',
    });

    return updated;
  });
}

export async function recordEquipmentMaintenance(
  prisma: PrismaClient,
  userId: string,
  equipmentId: string,
  body: MaintBody,
) {
  const equipment = await prisma.equipment.findFirst({
    where: { id: equipmentId, aquarium: aquariumEditableWhere(userId) },
  });
  if (!equipment) throw notFound('Equipamento não encontrado');

  return prisma.$transaction(async (tx) => {
    const updated = await tx.equipment.update({
      where: { id: equipmentId },
      data: {
        lastMaintenanceAt: body.performedAt,
        nextMaintenanceAt: body.nextMaintenanceAt ?? undefined,
        updatedByUserId: userId,
      },
      include: actorInclude,
    });

    await logAquariumActivity(tx, {
      aquariumId: equipment.aquariumId,
      userId,
      action: 'UPDATE',
      entityType: 'equipment',
      entityId: equipmentId,
      description: 'Registrou manutenção de equipamento',
    });

    return updated;
  });
}

export async function deleteEquipment(prisma: PrismaClient, userId: string, equipmentId: string) {
  const equipment = await prisma.equipment.findFirst({
    where: { id: equipmentId, aquarium: aquariumEditableWhere(userId) },
  });
  if (!equipment) throw notFound('Equipamento não encontrado');

  await prisma.$transaction(async (tx) => {
    await tx.equipment.delete({ where: { id: equipmentId } });
    await logAquariumActivity(tx, {
      aquariumId: equipment.aquariumId,
      userId,
      action: 'DELETE',
      entityType: 'equipment',
      entityId: equipmentId,
      description: 'Excluiu equipamento',
    });
  });
}
