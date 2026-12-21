import { TpaRecurrence } from '@prisma/client';
import { z } from 'zod';
import { isYmd } from '../../shared/utils/tpa-calendar.js';

const ymdSchema = z.string().refine(isYmd, 'Informe a data no formato AAAA-MM-DD');

export const createTpaScheduleBodySchema = z
  .object({
    startsOn: ymdSchema,
    volumeLiters: z.number().positive(),
    usedDechlorinator: z.boolean().default(false),
    notes: z.string().max(5000).optional().nullable(),
    recurrence: z.nativeEnum(TpaRecurrence),
    intervalDays: z.number().int().min(1).max(365).optional().nullable(),
  })
  .superRefine((body, ctx) => {
    if (body.recurrence === 'CUSTOM' && (body.intervalDays == null || body.intervalDays < 1)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['intervalDays'],
        message: 'Informe o intervalo em dias para a recorrência customizada',
      });
    }
  });

export const updateTpaScheduleBodySchema = z
  .object({
    startsOn: ymdSchema.optional(),
    nextDueOn: ymdSchema.optional(),
    volumeLiters: z.number().positive().optional(),
    usedDechlorinator: z.boolean().optional(),
    notes: z.string().max(5000).optional().nullable(),
    recurrence: z.nativeEnum(TpaRecurrence).optional(),
    intervalDays: z.number().int().min(1).max(365).optional().nullable(),
    active: z.boolean().optional(),
  })
  .superRefine((body, ctx) => {
    if (body.recurrence === 'CUSTOM' && body.intervalDays != null && body.intervalDays < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['intervalDays'],
        message: 'Informe o intervalo em dias para a recorrência customizada',
      });
    }
  });

export const completeTpaScheduleBodySchema = z.object({
  volumeLiters: z.number().positive().optional(),
  usedDechlorinator: z.boolean().optional(),
  notes: z.string().max(5000).optional().nullable(),
});
