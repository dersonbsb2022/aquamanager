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
import type { createAquariumNoteBodySchema, updateAquariumNoteBodySchema } from './aquarium-note.schema.js';

type CreateBody = z.infer<typeof createAquariumNoteBodySchema>;
type UpdateBody = z.infer<typeof updateAquariumNoteBodySchema>;

const actorInclude = {
  createdBy: { select: actorUserSelect },
  updatedBy: { select: actorUserSelect },
} as const;

export async function listAquariumNotes(
  prisma: PrismaClient,
  userId: string,
  aquariumId: string,
  query: z.infer<typeof paginationQuerySchema>,
) {
  await requireAquariumView(prisma, userId, aquariumId, { activeOnly: false });
  const { page, perPage } = query;
  const where = { aquariumId };
  const total = await prisma.aquariumNote.count({ where });
  const items = await prisma.aquariumNote.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    skip: offsetFromPage(page, perPage),
    take: perPage,
    include: actorInclude,
  });
  return { items, meta: buildMeta(page, perPage, total) };
}

export async function createAquariumNote(
  prisma: PrismaClient,
  userId: string,
  aquariumId: string,
  body: CreateBody,
) {
  await requireAquariumEdit(prisma, userId, aquariumId, { activeOnly: true });

  return prisma.$transaction(async (tx) => {
    const note = await tx.aquariumNote.create({
      data: {
        aquariumId,
        content: body.content.trim(),
        createdByUserId: userId,
      },
      include: actorInclude,
    });

    await logAquariumActivity(tx, {
      aquariumId,
      userId,
      action: 'CREATE',
      entityType: 'aquarium_note',
      entityId: note.id,
      description: 'Adicionou nota ao aquário',
    });

    return note;
  });
}

async function findEditableNote(prisma: PrismaClient, userId: string, noteId: string) {
  const note = await prisma.aquariumNote.findFirst({
    where: {
      id: noteId,
      aquarium: aquariumEditableWhere(userId),
    },
  });
  if (!note) throw notFound('Nota não encontrada');
  return note;
}

export async function updateAquariumNote(
  prisma: PrismaClient,
  userId: string,
  noteId: string,
  body: UpdateBody,
) {
  const note = await findEditableNote(prisma, userId, noteId);

  return prisma.$transaction(async (tx) => {
    const updated = await tx.aquariumNote.update({
      where: { id: noteId },
      data: {
        content: body.content.trim(),
        updatedByUserId: userId,
      },
      include: actorInclude,
    });

    await logAquariumActivity(tx, {
      aquariumId: note.aquariumId,
      userId,
      action: 'UPDATE',
      entityType: 'aquarium_note',
      entityId: noteId,
      description: 'Editou nota do aquário',
    });

    return updated;
  });
}

export async function deleteAquariumNote(prisma: PrismaClient, userId: string, noteId: string) {
  const note = await findEditableNote(prisma, userId, noteId);

  await prisma.$transaction(async (tx) => {
    await tx.aquariumNote.delete({ where: { id: noteId } });
    await logAquariumActivity(tx, {
      aquariumId: note.aquariumId,
      userId,
      action: 'DELETE',
      entityType: 'aquarium_note',
      entityId: noteId,
      description: 'Excluiu nota do aquário',
    });
  });
}
