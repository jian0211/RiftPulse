import { Router } from 'express';
import { createActionRouter } from './actionRoutes.ts';
import { createCoachRouter } from './coachRoutes.ts';
import { createMatchRouter } from './matchRoutes.ts';
import { createRiotRouter } from './riotRoutes.ts';
import { createWorkspaceRouter } from './workspaceRoutes.ts';

export function createApiRouter(): Router {
  const api = Router();
  api.use(createWorkspaceRouter());
  api.use(createRiotRouter());
  api.use(createCoachRouter());
  api.use(createMatchRouter());
  api.use(createActionRouter());
  return api;
}
