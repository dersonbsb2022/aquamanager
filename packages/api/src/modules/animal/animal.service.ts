import type { PrismaClient } from '@prisma/client';
import { notFound } from '../../shared/errors/app-error.js';
import { buildMeta, offsetFromPage, paginationQuerySchema } from '../../shared/utils/pagination.js';
import {
  aquariumEditableWhere,
  requireAquariumEdit,
  requireAquariumView,
} from '../../shared/middlewares/aquarium-access.js';
import { actorUserSelect } from '../../shared/types/actor-user.js';
import { deletePhotoFile } from '../../shared/uploads/storage.js';
import { logAquariumActivity } from '../aquarium-activity/aquarium-activity.service.js';
import type { z } from 'zod';
import type { createAnimalBodySchema, patchAnimalStatusSchema, updateAnimalBodySchema } from './animal.schema.js';

type CreateBody = z.infer<typeof createAnimalBodySchema>;
type UpdateBody = z.infer<typeof updateAnimalBodySchema>;
type PatchStatusBody = z.infer<typeof patchAnimalStatusSchema>;

const actorInclude = {
  createdBy: { select: actorUserSelect },
  updatedBy: { select: actorUserSelect },
} as const;

export async function listAnimals(
  prisma: PrismaClient,
  userId: string,
  aquariumId: string,
  query: z.infer<typeof paginationQuerySchema>,
) {
  await requireAquariumView(prisma, userId, aquariumId, { activeOnly: false });
  const { page, perPage } = query;
  const where = { aquariumId };
  const total = await prisma.animal.count({ where });
  const items = await prisma.animal.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    skip: offsetFromPage(page, perPage),
    take: perPage,
    include: actorInclude,
  });
  return { items, meta: buildMeta(page, perPage, total) };
}

export async function createAnimal(
  prisma: PrismaClient,
  userId: string,
  aquariumId: string,
  body: CreateBody,
) {
  await requireAquariumEdit(prisma, userId, aquariumId, { activeOnly: true });
  return prisma.$transaction(async (tx) => {
    const animal = await tx.animal.create({
      data: {
        aquariumId,
        speciesName: body.speciesName,
        commonName: body.commonName,
        quantity: body.quantity ?? 1,
        notes: body.notes ?? undefined,
        addedDate: body.addedDate ?? undefined,
        createdByUserId: userId,
      },
      include: actorInclude,
    });

    await logAquariumActivity(tx, {
      aquariumId,
      userId,
      action: 'CREATE',
      entityType: 'animal',
      entityId: animal.id,
      description: `Registrou animal "${animal.commonName}"`,
    });

    return animal;
  });
}

export async function updateAnimal(
  prisma: PrismaClient,
  userId: string,
  animalId: string,
  body: UpdateBody,
) {
  const animal = await prisma.animal.findFirst({
    where: { id: animalId, aquarium: aquariumEditableWhere(userId) },
  });
  if (!animal) throw notFound('Animal não encontrado');

  return prisma.$transaction(async (tx) => {
    const updated = await tx.animal.update({
      where: { id: animalId },
      data: {
        speciesName: body.speciesName,
        commonName: body.commonName,
        quantity: body.quantity,
        notes: body.notes === undefined ? undefined : body.notes,
        addedDate: body.addedDate,
        status: body.status,
        removedDate: body.removedDate === undefined ? undefined : body.removedDate,
        updatedByUserId: userId,
      },
      include: actorInclude,
    });

    await logAquariumActivity(tx, {
      aquariumId: animal.aquariumId,
      userId,
      action: 'UPDATE',
      entityType: 'animal',
      entityId: animalId,
      description: `Atualizou animal "${updated.commonName}"`,
    });

    return updated;
  });
}

export async function patchAnimalStatus(
  prisma: PrismaClient,
  userId: string,
  animalId: string,
  body: PatchStatusBody,
) {
  const animal = await prisma.animal.findFirst({
    where: { id: animalId, aquarium: aquariumEditableWhere(userId) },
  });
  if (!animal) throw notFound('Animal não encontrado');

  return prisma.$transaction(async (tx) => {
    const updated = await tx.animal.update({
      where: { id: animalId },
      data: {
        status: body.status,
        removedDate: body.removedDate ?? undefined,
        updatedByUserId: userId,
      },
      include: actorInclude,
    });

    await logAquariumActivity(tx, {
      aquariumId: animal.aquariumId,
      userId,
      action: 'UPDATE',
      entityType: 'animal',
      entityId: animalId,
      description: `Alterou status de "${updated.commonName}"`,
    });

    return updated;
  });
}

export async function deleteAnimal(prisma: PrismaClient, userId: string, animalId: string) {
  const animal = await prisma.animal.findFirst({
    where: { id: animalId, aquarium: aquariumEditableWhere(userId) },
  });
  if (!animal) throw notFound('Animal não encontrado');

  await prisma.$transaction(async (tx) => {
    if (animal.photoUrl) await deletePhotoFile(animal.photoUrl);
    await tx.animal.delete({ where: { id: animalId } });
    await logAquariumActivity(tx, {
      aquariumId: animal.aquariumId,
      userId,
      action: 'DELETE',
      entityType: 'animal',
      entityId: animalId,
      description: `Excluiu animal "${animal.commonName}"`,
    });
  });
}
