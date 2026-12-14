import { isDomainError } from '@riftpulse/domain';
import {
  parseRequestPayload,
  saveRosterBodySchema,
  toHttpStatusFromError,
} from '@riftpulse/server/adapters/http';
import { Router } from 'express';
import { getRiotApiKey } from '../config/env.ts';
import { FIXED_SQUAD_ROSTER, FIXED_TEAM_ID } from '../config/roster.ts';
import {
  ensureFixedSquadTeam,
  listActions,
  listMatches,
  parseRosterJson,
  sanitizeFixedRoster,
  syncActionTargetNames,
  toTeamInfo,
  updateTeamMetadata,
} from '../db/repositories/index.ts';
import {
  getCachedDdragonVersion,
  getLatestDdragonVersion,
} from '../services/ddragonService.ts';

export function buildTeamBundle(ddragonVersion = getCachedDdragonVersion()) {
  const teamRow = ensureFixedSquadTeam();
  const matches = listMatches({ teamId: FIXED_TEAM_ID, limit: 500, includeNotes: true });
  const actions = listActions(FIXED_TEAM_ID, 80);

  return {
    team: toTeamInfo(teamRow, { ddragonVersion, stripPuuid: false }),
    matches,
    actions,
  };
}

export function createWorkspaceRouter(): Router {
  const router = Router();

  router.get('/status', async (_req, res) => {
    const ddragonVersion = await getLatestDdragonVersion();
    res.json({
      ok: true,
      riotKeyConfigured: Boolean(getRiotApiKey()),
      squadSize: FIXED_SQUAD_ROSTER.length,
      ddragonVersion,
    });
  });

  router.get('/workspace', async (_req, res) => {
    const ddragonVersion = await getLatestDdragonVersion();
    res.json(buildTeamBundle(ddragonVersion));
  });

  router.put('/team/roster', (req, res) => {
    try {
      const body = parseRequestPayload(saveRosterBodySchema, req.body);
      const current = ensureFixedSquadTeam();
      const prevRoster = parseRosterJson(current.roster_json);

      const name =
        String(body.name || current.name).trim().slice(0, 40) || current.name;
      const region = ['kr', 'na', 'eu', 'sea'].includes(String(body.region))
        ? String(body.region)
        : current.region;
      const roster = sanitizeFixedRoster(body.roster, prevRoster);

      updateTeamMetadata({ teamId: FIXED_TEAM_ID, name, region, roster });
      syncActionTargetNames(roster, FIXED_TEAM_ID);

      res.json(buildTeamBundle());
    } catch (err) {
      if (isDomainError(err)) {
        res.status(toHttpStatusFromError(err)).json({ code: err.code, error: err.message });
        return;
      }
      throw err;
    }
  });

  return router;
}
