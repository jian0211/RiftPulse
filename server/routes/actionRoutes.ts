import { Router } from 'express';
import type { DifficultyLevel } from '../../src/types/analytics.ts';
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
    const title = String(req.body?.title || '').trim().slice(0, 120);
    if (title.length < 2) {
      res.status(400).json({ error: '과제 제목을 입력해 주세요.' });
      return;
    }

    const teamRow = ensureFixedSquadTeam();
    const roster = parseRosterJson(teamRow.roster_json);
    const allowedScopes = new Set(['TEAM', ...roster.map((m) => m.memberKey)]);

    const difficulty: DifficultyLevel = ['easy', 'medium', 'hard'].includes(req.body?.difficulty)
      ? (req.body.difficulty as DifficultyLevel)
      : 'easy';
    const rawScope = String(req.body?.targetScope || 'TEAM');
    const targetScope = allowedScopes.has(rawScope) ? rawScope : 'TEAM';
    const matchedMember = roster.find((m) => m.memberKey === targetScope);
    const defaultTargetName = matchedMember ? matchedMember.displayName : '팀 전체';

    createActionItem({
      teamId: FIXED_TEAM_ID,
      metricKey: String(req.body?.metricKey || 'vision_habits').slice(0, 40),
      difficulty,
      targetScope,
      targetName: String(req.body?.targetName || defaultTargetName).trim().slice(0, 50),
      title,
      currentValue: String(req.body?.currentValue || '-').trim().slice(0, 80),
      goalValue: String(req.body?.goalValue || '-').trim().slice(0, 80),
      howToExecute: String(req.body?.howToExecute || '').trim().slice(0, 300),
    });

    res.status(201).json(buildTeamBundle());
  });

  router.patch('/actions/:actionId', (req, res) => {
    const actionId = String(req.params.actionId || '').trim();
    const status = req.body?.status === 'done' ? 'done' : 'open';

    const updated = updateActionStatus(actionId, status, FIXED_TEAM_ID);
    if (!updated) {
      res.status(404).json({ error: '개선 과제를 찾을 수 없습니다.' });
      return;
    }
    res.json(buildTeamBundle());
  });

  router.delete('/actions/:actionId', (req, res) => {
    const actionId = String(req.params.actionId || '').trim();
    deleteActionItem(actionId, FIXED_TEAM_ID);
    res.json(buildTeamBundle());
  });

  return router;
}
