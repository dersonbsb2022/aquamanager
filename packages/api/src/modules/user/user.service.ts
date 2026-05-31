import type { PrismaClient } from '@prisma/client';
import { notFound } from '../../shared/errors/app-error.js';
import type { z } from 'zod';
import type { searchUsersQuerySchema, updateProfileBodySchema } from './user.schema.js';

type UpdateBody = z.infer<typeof updateProfileBodySchema>;
type SearchQuery = z.infer<typeof searchUsersQuerySchema>;

export async function getProfile(prisma: PrismaClient, userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, createdAt: true, updatedAt: true },
  });
  if (!user) throw notFound('Usuário não encontrado');
  return user;
}

export async function updateProfile(prisma: PrismaClient, userId: string, body: UpdateBody) {
  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      name: body.name,
    },
    select: { id: true, name: true, email: true, createdAt: true, updatedAt: true },
  });
  return user;
}

export async function searchUsers(prisma: PrismaClient, currentUserId: string, query: SearchQuery) {
  const term = query.q.trim();
  const items = await prisma.user.findMany({
    where: {
      id: { not: currentUserId },
      OR: [
        { name: { contains: term, mode: 'insensitive' } },
        { email: { contains: term, mode: 'insensitive' } },
      ],
    },
    select: { id: true, name: true, email: true },
    orderBy: [{ name: 'asc' }, { email: 'asc' }],
    take: query.limit,
  });
  return { items };
}
