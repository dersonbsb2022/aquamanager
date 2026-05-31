import type { PrismaClient } from '@prisma/client';
import { notFound } from '../../shared/errors/app-error.js';
import { buildMeta, offsetFromPage } from '../../shared/utils/pagination.js';
import {
  aquariumEditableWhere,
  aquariumViewableWhere,
  requireAquariumEdit,
  requireAquariumView,
} from '../../shared/middlewares/aquarium-access.js';
import { actorUserSelect } from '../../shared/types/actor-user.js';
import { computeIsWithinRange } from '../../shared/utils/range.js';
import { logAquariumActivity } from '../aquarium-activity/aquarium-activity.service.js';
import type { z } from 'zod';
import type {
  createWaterTestBodySchema,
  listWaterTestsQuerySchema,
  waterTestHistoryQuerySchema,
} from './water-test.schema.js';

type CreateBody = z.infer<typeof createWaterTestBodySchema>;
type HistoryQuery = z.infer<typeof waterTestHistoryQuerySchema>;
type ListQuery = z.infer<typeof listWaterTestsQuerySchema>;

const createdByInclude = { createdBy: { select: actorUserSelect } } as const;

export async function listWaterTests(
  prisma: PrismaClient,
  userId: string,
  aquariumId: string,
  query: ListQuery,
) {
  await requireAquariumView(prisma, userId, aquariumId, { activeOnly: false });
  const { page, perPage } = query;
  const where = {
    aquariumId,
    testedAt: {
      gte: query.from ?? undefined,
      lte: query.to ?? undefined,
    },
  };
  const total = await prisma.waterTest.count({ where });
  const items = await prisma.waterTest.findMany({
    where,
    orderBy: { testedAt: 'desc' },
    skip: offsetFromPage(page, perPage),
    take: perPage,
    include: {
      results: {
        include: { testParameter: true },
      },
      ...createdByInclude,
    },
  });
  return { items, meta: buildMeta(page, perPage, total) };
}

export async function createWaterTest(
  prisma: PrismaClient,
  userId: string,
  aquariumId: string,
  body: CreateBody,
) {
  const { aquarium } = await requireAquariumEdit(prisma, userId, aquariumId, { activeOnly: true });

  const parameterIds = [...new Set(body.results.map((r) => r.testParameterId))];
  const ranges = await prisma.parameterRange.findMany({
    where: {
      testParameterId: { in: parameterIds },
      waterType: aquarium.waterType,
    },
  });
  const rangeByParam = new Map(ranges.map((r) => [r.testParameterId, r]));
  const params = await prisma.testParameter.findMany({
    where: { id: { in: parameterIds } },
    select: { id: true, name: true },
  });
  const nameByParamId = new Map(params.map((p) => [p.id, p.name]));

  return prisma.$transaction(async (tx) => {
    const test = await tx.waterTest.create({
      data: {
        aquariumId,
        testedAt: body.testedAt ?? undefined,
        notes: body.notes ?? undefined,
        createdByUserId: userId,
      },
    });

    for (const row of body.results) {
      const range = rangeByParam.get(row.testParameterId) ?? null;
      const paramName = nameByParamId.get(row.testParameterId);
      const isWithinRange = computeIsWithinRange(row.value, range, paramName);
      await tx.waterTestResult.create({
        data: {
          waterTestId: test.id,
          testParameterId: row.testParameterId,
          value: row.value,
          isWithinRange,
        },
      });
    }

    await logAquariumActivity(tx, {
      aquariumId,
      userId,
      action: 'CREATE',
      entityType: 'water_test',
      entityId: test.id,
      description: 'Registrou teste de água',
    });

    return tx.waterTest.findUniqueOrThrow({
      where: { id: test.id },
      include: {
        results: { include: { testParameter: true } },
        ...createdByInclude,
      },
    });
  });
}

export async function getWaterTestById(prisma: PrismaClient, userId: string, id: string) {
  const test = await prisma.waterTest.findFirst({
    where: { id, aquarium: aquariumViewableWhere(userId) },
    include: {
      aquarium: { select: { id: true, name: true, waterType: true } },
      results: { include: { testParameter: true } },
      ...createdByInclude,
    },
  });
  if (!test) throw notFound('Teste de água não encontrado');
  return test;
}

export async function deleteWaterTest(prisma: PrismaClient, userId: string, id: string) {
  const test = await prisma.waterTest.findFirst({
    where: { id, aquarium: aquariumEditableWhere(userId) },
    select: { id: true, aquariumId: true },
  });
  if (!test) throw notFound('Teste de água não encontrado');

  await prisma.$transaction(async (tx) => {
    await tx.waterTest.delete({ where: { id } });
    await logAquariumActivity(tx, {
      aquariumId: test.aquariumId,
      userId,
      action: 'DELETE',
      entityType: 'water_test',
      entityId: id,
      description: 'Excluiu teste de água',
    });
  });
}

export async function historyForParameter(
  prisma: PrismaClient,
  userId: string,
  aquariumId: string,
  query: HistoryQuery,
) {
  const { aquarium } = await requireAquariumView(prisma, userId, aquariumId, { activeOnly: false });
  const tp = await prisma.testParameter.findFirst({
    where: { name: query.parameter },
  });
  if (!tp) throw notFound('Parâmetro não encontrado pelo nome');

  const range = await prisma.parameterRange.findUnique({
    where: {
      testParameterId_waterType: {
        testParameterId: tp.id,
        waterType: aquarium.waterType,
      },
    },
  });

  const tests = await prisma.waterTest.findMany({
    where: {
      aquariumId,
      testedAt: {
        gte: query.from ?? undefined,
        lte: query.to ?? undefined,
      },
      results: {
        some: { testParameterId: tp.id },
      },
    },
    orderBy: { testedAt: 'asc' },
    include: {
      results: {
        where: { testParameterId: tp.id },
      },
    },
  });

  const points = tests
    .map((t) => {
      const r = t.results[0];
      if (!r) return null;
      return {
        testedAt: t.testedAt,
        value: r.value,
        isWithinRange: r.isWithinRange,
      };
    })
    .filter((p): p is NonNullable<typeof p> => p !== null);

  return {
    parameter: {
      id: tp.id,
      name: tp.name,
      unit: tp.unit,
    },
    idealRange: range
      ? { idealMin: range.idealMin, idealMax: range.idealMax, waterType: aquarium.waterType }
      : null,
    points,
  };
}
