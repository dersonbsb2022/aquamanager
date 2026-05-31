import type { PrismaClient } from '@prisma/client';
import { badRequest, notFound } from '../../shared/errors/app-error.js';
import { requireAquariumOwner } from '../../shared/middlewares/aquarium-access.js';
import { actorUserSelect } from '../../shared/types/actor-user.js';
import { logAquariumActivity } from '../aquarium-activity/aquarium-activity.service.js';
import type { z } from 'zod';
import type { createAquariumShareBodySchema, updateAquariumShareBodySchema } from './aquarium-share.schema.js';

type CreateBody = z.infer<typeof createAquariumShareBodySchema>;
type UpdateBody = z.infer<typeof updateAquariumShareBodySchema>;

const shareInclude = {
  user: { select: actorUserSelect },
  invitedBy: { select: actorUserSelect },
} as const;

export async function listAquariumShares(prisma: PrismaClient, ownerUserId: string, aquariumId: string) {
  await requireAquariumOwner(prisma, ownerUserId, aquariumId, { activeOnly: false });
  const items = await prisma.aquariumShare.findMany({
    where: { aquariumId },
    orderBy: { createdAt: 'asc' },
    include: shareInclude,
  });
  return { items };
}

export async function createAquariumShare(
  prisma: PrismaClient,
  ownerUserId: string,
  aquariumId: string,
  body: CreateBody,
) {
  const { aquarium } = await requireAquariumOwner(prisma, ownerUserId, aquariumId, { activeOnly: false });
  const email = body.email.trim().toLowerCase();

  const invited = await prisma.user.findUnique({ where: { email } });
  if (!invited) throw notFound('Usuário não encontrado com este e-mail');
  if (invited.id === ownerUserId) throw badRequest('Você já é o dono deste aquário');
  if (invited.id === aquarium.userId) throw badRequest('Este usuário já é o dono do aquário');

  const existing = await prisma.aquariumShare.findUnique({
    where: { aquariumId_userId: { aquariumId, userId: invited.id } },
  });
  if (existing) throw badRequest('Este usuário já tem acesso a este aquário');

  const share = await prisma.$transaction(async (tx) => {
    const created = await tx.aquariumShare.create({
      data: {
        aquariumId,
        userId: invited.id,
        role: body.role,
        invitedByUserId: ownerUserId,
      },
      include: shareInclude,
    });

    await logAquariumActivity(tx, {
      aquariumId,
      userId: ownerUserId,
      action: 'CREATE',
      entityType: 'aquarium_share',
      entityId: created.id,
      description: `Compartilhou o aquário "${aquarium.name}" com ${invited.name} (${body.role === 'EDIT' ? 'edição' : 'visualização'})`,
    });

    return created;
  });

  return share;
}

export async function updateAquariumShare(
  prisma: PrismaClient,
  ownerUserId: string,
  aquariumId: string,
  shareId: string,
  body: UpdateBody,
) {
  const { aquarium } = await requireAquariumOwner(prisma, ownerUserId, aquariumId, { activeOnly: false });
  const share = await prisma.aquariumShare.findFirst({
    where: { id: shareId, aquariumId },
    include: { user: { select: actorUserSelect } },
  });
  if (!share) throw notFound('Compartilhamento não encontrado');

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.aquariumShare.update({
      where: { id: shareId },
      data: { role: body.role },
      include: shareInclude,
    });

    await logAquariumActivity(tx, {
      aquariumId,
      userId: ownerUserId,
      action: 'UPDATE',
      entityType: 'aquarium_share',
      entityId: shareId,
      description: `Alterou permissão de ${share.user.name} para ${body.role === 'EDIT' ? 'edição' : 'visualização'} no aquário "${aquarium.name}"`,
    });

    return row;
  });

  return updated;
}

export async function deleteAquariumShare(
  prisma: PrismaClient,
  ownerUserId: string,
  aquariumId: string,
  shareId: string,
) {
  const { aquarium } = await requireAquariumOwner(prisma, ownerUserId, aquariumId, { activeOnly: false });
  const share = await prisma.aquariumShare.findFirst({
    where: { id: shareId, aquariumId },
    include: { user: { select: actorUserSelect } },
  });
  if (!share) throw notFound('Compartilhamento não encontrado');

  await prisma.$transaction(async (tx) => {
    await tx.aquariumShare.delete({ where: { id: shareId } });
    await logAquariumActivity(tx, {
      aquariumId,
      userId: ownerUserId,
      action: 'DELETE',
      entityType: 'aquarium_share',
      entityId: shareId,
      description: `Removeu o acesso de ${share.user.name} ao aquário "${aquarium.name}"`,
    });
  });
}
