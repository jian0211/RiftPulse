import { isDomainError } from '@riftpulse/domain';
import {
  enrichEnemiesBodySchema,
  parseRequestPayload,
  syncRiotBodySchema,
  toHttpStatusFromError,
} from '@riftpulse/server/adapters/http';
import { Router } from 'express';
import { FIXED_TEAM_ID } from '../config/roster.ts';
import { createRateLimiter } from '../middleware/security.ts';
import { RiotApiError } from '../services/riot/index.ts';
import {
  enrichRecentMatchesEnemies,
  syncSquadMatches,
} from '../services/riotSyncService.ts';
import { buildTeamBundle } from './workspaceRoutes.ts';

export function createRiotRouter(): Router {
  const router = Router();

  const riotSyncLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 6,
    keyPrefix: 'riot-sync',
    message: 'Riot 동기화 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
  });

  router.post('/riot/sync', riotSyncLimiter, async (req, res) => {
    try {
      const body = parseRequestPayload(syncRiotBodySchema, req.body);
      const result = await syncSquadMatches({
        teamId: FIXED_TEAM_ID,
        rosterOverride: body.roster,
        seasonId: body.seasonId,
        matchCount: body.matchCount,
        batchLimit: body.batchLimit,
      });

      res.json({
        syncedCount: result.syncedCount,
        candidateCount: result.candidateCount,
        skippedExistingCount: result.skippedExistingCount,
        remainingCandidates: result.remainingCandidates,
        rateLimitedPartial: result.rateLimitedPartial,
        ...buildTeamBundle(),
      });
    } catch (err) {
      if (isDomainError(err)) {
        res.status(toHttpStatusFromError(err)).json({ code: err.code, error: err.message });
        return;
      }
      if (err instanceof RiotApiError) {
        res.status(err.status).json({ code: err.code, error: err.message });
        return;
      }
      res.status(500).json({
        error: 'Riot API 동기화 중 예기치 못한 오류가 발생했습니다.',
      });
    }
  });

  router.post('/matches/enrich-enemies', riotSyncLimiter, async (req, res) => {
    try {
      const { limit } = parseRequestPayload(enrichEnemiesBodySchema, req.body);
      const result = await enrichRecentMatchesEnemies(limit, FIXED_TEAM_ID);
      res.json(result);
    } catch (err) {
      if (isDomainError(err)) {
        res.status(toHttpStatusFromError(err)).json({ code: err.code, error: err.message });
        return;
      }
      if (err instanceof RiotApiError) {
        res.status(err.status).json({ code: err.code, error: err.message });
        return;
      }
      res.status(500).json({ error: '상대 팀 지표 보강 중 오류가 발생했습니다.' });
    }
  });

  return router;
}
