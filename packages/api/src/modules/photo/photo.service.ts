import type { PrismaClient } from '@prisma/client';
import { notFound } from '../../shared/errors/app-error.js';
import {
  aquariumEditableWhere,
  requireAquariumEdit,
} from '../../shared/middlewares/aquarium-access.js';
import { deletePhotoFile, saveImageFile } from '../../shared/uploads/storage.js';
import { logAquariumActivity } from '../aquarium-activity/aquarium-activity.service.js';

type ImagePayload = {
  buffer: Buffer;
  mimetype: string;
};

export async function uploadAquariumPhoto(
  prisma: PrismaClient,
  userId: string,
  aquariumId: string,
  file: ImagePayload,
) {
  const { aquarium } = await requireAquariumEdit(prisma, userId, aquariumId, { activeOnly: false });

  const photoUrl = await saveImageFile(file);
  if (aquarium.photoUrl) await deletePhotoFile(aquarium.photoUrl);

  return prisma.$transaction(async (tx) => {
    const updated = await tx.aquarium.update({
      where: { id: aquariumId },
      data: { photoUrl },
    });

    await logAquariumActivity(tx, {
      aquariumId,
      userId,
      action: 'UPDATE',
      entityType: 'aquarium',
      entityId: aquariumId,
      description: 'Atualizou foto do aquário',
    });

    return updated;
  });
}

export async function deleteAquariumPhoto(prisma: PrismaClient, userId: string, aquariumId: string) {
  const { aquarium } = await requireAquariumEdit(prisma, userId, aquariumId, { activeOnly: false });

  if (aquarium.photoUrl) await deletePhotoFile(aquarium.photoUrl);

  return prisma.$transaction(async (tx) => {
    const updated = await tx.aquarium.update({
      where: { id: aquariumId },
      data: { photoUrl: null },
    });

    await logAquariumActivity(tx, {
      aquariumId,
      userId,
      action: 'UPDATE',
      entityType: 'aquarium',
      entityId: aquariumId,
      description: 'Removeu foto do aquário',
    });

    return updated;
  });
}

export async function uploadAnimalPhoto(
  prisma: PrismaClient,
  userId: string,
  animalId: string,
  file: ImagePayload,
) {
  const animal = await prisma.animal.findFirst({
    where: { id: animalId, aquarium: aquariumEditableWhere(userId) },
  });
  if (!animal) throw notFound('Animal não encontrado');

  const photoUrl = await saveImageFile(file);
  if (animal.photoUrl) await deletePhotoFile(animal.photoUrl);

  return prisma.$transaction(async (tx) => {
    const updated = await tx.animal.update({
      where: { id: animalId },
      data: { photoUrl, updatedByUserId: userId },
    });

    await logAquariumActivity(tx, {
      aquariumId: animal.aquariumId,
      userId,
      action: 'UPDATE',
      entityType: 'animal',
      entityId: animalId,
      description: `Atualizou foto do animal "${animal.commonName}"`,
    });

    return updated;
  });
}

export async function deleteAnimalPhoto(prisma: PrismaClient, userId: string, animalId: string) {
  const animal = await prisma.animal.findFirst({
    where: { id: animalId, aquarium: aquariumEditableWhere(userId) },
  });
  if (!animal) throw notFound('Animal não encontrado');

  if (animal.photoUrl) await deletePhotoFile(animal.photoUrl);

  return prisma.$transaction(async (tx) => {
    const updated = await tx.animal.update({
      where: { id: animalId },
      data: { photoUrl: null, updatedByUserId: userId },
    });

    await logAquariumActivity(tx, {
      aquariumId: animal.aquariumId,
      userId,
      action: 'UPDATE',
      entityType: 'animal',
      entityId: animalId,
      description: `Removeu foto do animal "${animal.commonName}"`,
    });

    return updated;
  });
}
