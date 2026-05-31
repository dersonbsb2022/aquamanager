import type { AquariumActivityAction, Prisma, PrismaClient } from '@prisma/client';
import { buildMeta, offsetFromPage, paginationQuerySchema } from '../../shared/utils/pagination.js';
import { actorUserSelect } from '../../shared/types/actor-user.js';
import { requireAquariumView } from '../../shared/middlewares/aquarium-access.js';
import type { z } from 'zod';

type DbClient = PrismaClient | Prisma.TransactionClient;

export async function logAquariumActivity(
  prisma: DbClient,
  input: {
    aquariumId: string;
    userId: string;
    action: AquariumActivityAction;
    entityType: string;
    entityId?: string;
    description: string;
  },
): Promise<void> {
  await prisma.aquariumActivityLog.create({
    data: {
      aquariumId: input.aquariumId,
      userId: input.userId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      description: input.description,
    },
  });
}

export async function listAquariumActivity(
  prisma: PrismaClient,
  userId: string,
  aquariumId: string,
  query: z.infer<typeof paginationQuerySchema>,
) {
  await requireAquariumView(prisma, userId, aquariumId, { activeOnly: false });
  const { page, perPage } = query;
  const where = { aquariumId };
  const total = await prisma.aquariumActivityLog.count({ where });
  const items = await prisma.aquariumActivityLog.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    skip: offsetFromPage(page, perPage),
    take: perPage,
    include: {
      user: { select: actorUserSelect },
    },
  });
  return { items, meta: buildMeta(page, perPage, total) };
}
