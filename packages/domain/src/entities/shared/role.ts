import { z } from 'zod';

export const ROLE_IDS = ['TOP', 'JUG', 'MID', 'ADC', 'SUP'] as const;
export const roleIdSchema = z.enum(ROLE_IDS);
export type RoleId = z.infer<typeof roleIdSchema>;
