import { z } from 'zod';

export const updateProfileBodySchema = z.object({
  name: z.string().min(1).max(120).optional(),
});

export const searchUsersQuerySchema = z.object({
  q: z.string().trim().min(1).max(120),
  limit: z.coerce.number().int().min(1).max(25).default(10),
});
