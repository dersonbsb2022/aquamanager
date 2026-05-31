import { AquariumShareRole } from '@prisma/client';
import { z } from 'zod';

export const createAquariumShareBodySchema = z.object({
  email: z.string().email(),
  role: z.nativeEnum(AquariumShareRole),
});

export const updateAquariumShareBodySchema = z.object({
  role: z.nativeEnum(AquariumShareRole),
});
