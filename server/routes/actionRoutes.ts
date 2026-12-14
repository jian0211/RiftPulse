import { isDomainError } from '@riftpulse/domain';
import {
  actionIdParamSchema,
  createActionBodySchema,
  parseRequestPayload,
  toHttpStatusFromError,
  toggleActionBodySchema,
} from '@riftpulse/server/adapters/http';
import { Router } from 'express';
import { FIXED_TEAM_ID } from '../config/roster.ts';
import {
  createActionItem,
  deleteActionItem,
  ensureFixedSquadTeam,
  parseRosterJson,
  updateActionStatus,
} from '../db/repositories/index.ts';
import { buildTeamBundle } from './workspaceRoutes.ts';

export function createActionRouter(): Router {
  const router = Router();

  router.post('/actions', (req, res) => {
    try {
      const body = parseRequestPayload(
        createActionBodySchema,
        req.body,
        '과제 제목을 입력해 주세요.'
      );
      const teamRow = ensureFixedSquadTeam();
      const roster = parseRosterJson(teamRow.roster_json);
      const allowedScopes = new Set(['TEAM', ...roster.map((m) => m.memberKey)]);

      const targetScope = allowedScopes.has(body.targetScope) ? body.targetScope : 'TEAM';
      const matchedMember = roster.find((m) => m.memberKey === targetScope);
      const defaultTargetName = matchedMember ? matchedMember.displayName : '팀 전체';

      createActionItem({
        teamId: FIXED_TEAM_ID,
        metricKey: body.metricKey,
        difficulty: body.difficulty,
        targetScope,
        targetName: body.targetName || defaultTargetName,
        title: body.title,
        currentValue: body.currentValue,
        goalValue: body.goalValue,
        howToExecute: body.howToExecute,
      });

      res.status(201).json(buildTeamBundle());
    } catch (err) {
      if (isDomainError(err)) {
        res.status(toHttpStatusFromError(err)).json({ code: err.code, error: err.message });
        return;
      }
      throw err;
    }
  });

  router.patch('/actions/:actionId', (req, res) => {
    try {
      const { actionId } = parseRequestPayload(actionIdParamSchema, req.params);
      const { status } = parseRequestPayload(toggleActionBodySchema, req.body);

      const updated = updateActionStatus(actionId, status, FIXED_TEAM_ID);
      if (!updated) {
        res.status(404).json({ error: '개선 과제를 찾을 수 없습니다.' });
        return;
      }
      res.json(buildTeamBundle());
    } catch (err) {
      if (isDomainError(err)) {
        res.status(toHttpStatusFromError(err)).json({ code: err.code, error: err.message });
        return;
      }
      throw err;
    }
  });

  router.delete('/actions/:actionId', (req, res) => {
    try {
      const { actionId } = parseRequestPayload(actionIdParamSchema, req.params);
      deleteActionItem(actionId, FIXED_TEAM_ID);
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
