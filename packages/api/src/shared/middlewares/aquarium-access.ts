import type { Aquarium, AquariumShareRole, Prisma, PrismaClient } from '@prisma/client';
import { forbidden, notFound } from '../errors/app-error.js';

export type AquariumAccessRole = 'OWNER' | AquariumShareRole;

export type AquariumAccess = {
  aquarium: Aquarium;
  role: AquariumAccessRole;
  isOwner: boolean;
};

type AccessOptions = {
  activeOnly?: boolean;
};

export function aquariumViewableWhere(userId: string): Prisma.AquariumWhereInput {
  return {
    OR: [{ userId }, { shares: { some: { userId } } }],
  };
}

export function aquariumEditableWhere(userId: string): Prisma.AquariumWhereInput {
  return {
    OR: [{ userId }, { shares: { some: { userId, role: 'EDIT' } } }],
  };
}

export function aquariumOwnedWhere(userId: string): Prisma.AquariumWhereInput {
  return { userId };
}

async function resolveAquariumAccess(
  prisma: PrismaClient,
  userId: string,
  aquariumId: string,
  options: AccessOptions = {},
): Promise<AquariumAccess | null> {
  const { activeOnly = false } = options;
  const aquarium = await prisma.aquarium.findFirst({
    where: {
      id: aquariumId,
      ...(activeOnly ? { isActive: true } : {}),
    },
    include: {
      shares: {
        where: { userId },
        take: 1,
      },
    },
  });

  if (!aquarium) return null;

  if (aquarium.userId === userId) {
    return { aquarium, role: 'OWNER', isOwner: true };
  }

  const share = aquarium.shares[0];
  if (!share) return null;

  return { aquarium, role: share.role, isOwner: false };
}

export async function requireAquariumView(
  prisma: PrismaClient,
  userId: string,
  aquariumId: string,
  options: AccessOptions = {},
): Promise<AquariumAccess> {
  const access = await resolveAquariumAccess(prisma, userId, aquariumId, options);
  if (!access) throw notFound('Aquário não encontrado');
  return access;
}

export async function requireAquariumEdit(
  prisma: PrismaClient,
  userId: string,
  aquariumId: string,
  options: AccessOptions = {},
): Promise<AquariumAccess> {
  const access = await requireAquariumView(prisma, userId, aquariumId, options);
  if (access.isOwner || access.role === 'EDIT') return access;
  throw forbidden('Você só tem permissão para visualizar este aquário');
}

export async function requireAquariumOwner(
  prisma: PrismaClient,
  userId: string,
  aquariumId: string,
  options: AccessOptions = {},
): Promise<AquariumAccess> {
  const access = await resolveAquariumAccess(prisma, userId, aquariumId, options);
  if (!access?.isOwner) throw notFound('Aquário não encontrado');
  return access;
}

/** @deprecated use requireAquariumOwner */
export async function findOwnedAquarium(
  prisma: PrismaClient,
  userId: string,
  aquariumId: string,
  options: AccessOptions = {},
): Promise<Aquarium> {
  const access = await requireAquariumOwner(prisma, userId, aquariumId, options);
  return access.aquarium;
}
