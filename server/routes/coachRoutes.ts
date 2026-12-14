import { isDomainError } from '@riftpulse/domain';
import {
  coachChatBodySchema,
  parseRequestPayload,
  toHttpStatusFromError,
} from '@riftpulse/server/adapters/http';
import crypto from 'crypto';
import { Router } from 'express';
import { getGeminiApiKey } from '../config/env.ts';
import { FIXED_TEAM_ID } from '../config/roster.ts';
import {
  clearCoachMessages,
  getLatestCoachReport,
  listCoachMessages,
  saveCoachMessagePair,
  saveCoachReport,
} from '../db/repositories/index.ts';
import { createRateLimiter } from '../middleware/security.ts';
import {
  askHeadCoach,
  CoachAgentError,
  generateHeadCoachReport,
} from '../services/coach/index.ts';
import { buildTeamBundle } from './workspaceRoutes.ts';

export function createCoachRouter(): Router {
  const router = Router();

  const coachReportLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 4,
    keyPrefix: 'coach-report',
    message: 'AI 감독 리포트 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
  });

  const coachChatLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 15,
    keyPrefix: 'coach-chat',
    message: 'AI 감독 질문 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
  });

  router.get('/coach/state', (_req, res) => {
    const bundle = buildTeamBundle();
    const latestReport = getLatestCoachReport(FIXED_TEAM_ID);
    const messages = listCoachMessages(FIXED_TEAM_ID, 60);

    res.json({
      latestReport,
      messages,
      storedMatchCount: bundle.matches.length,
      geminiConfigured: Boolean(getGeminiApiKey()),
    });
  });

  router.post('/coach/report', coachReportLimiter, async (_req, res) => {
    const bundle = buildTeamBundle();
    if (bundle.matches.length === 0) {
      res.status(400).json({
        error: '분석할 자유랭크 경기가 아직 없습니다. 먼저 Riot 경기 동기화를 진행해 주세요.',
      });
      return;
    }

    try {
      const report = await generateHeadCoachReport(bundle.matches, bundle.team.roster);
      saveCoachReport(report, FIXED_TEAM_ID);
      res.json({ report });
    } catch (err) {
      if (err instanceof CoachAgentError) {
        res.status(err.status).json({ code: err.code, error: err.message });
        return;
      }
      res.status(500).json({ error: 'AI 감독 리포트 생성 중 오류가 발생했습니다.' });
    }
  });

  router.post('/coach/chat', coachChatLimiter, async (req, res) => {
    let question: string;
    try {
      ({ question } = parseRequestPayload(
        coachChatBodySchema,
        req.body,
        '감독님께 물어볼 질문을 입력해 주세요.'
      ));
    } catch (err) {
      if (isDomainError(err)) {
        res.status(toHttpStatusFromError(err)).json({ code: err.code, error: err.message });
        return;
      }
      throw err;
    }

    const bundle = buildTeamBundle();
    if (bundle.matches.length === 0) {
      res.status(400).json({
        error: '분석할 자유랭크 경기가 아직 없습니다. 먼저 Riot 동기화로 경기를 불러와 주세요.',
      });
      return;
    }

    const history = listCoachMessages(FIXED_TEAM_ID, 40);

    try {
      const answer = await askHeadCoach({
        matches: bundle.matches,
        roster: bundle.team.roster,
        history,
        question,
      });

      const nowUser = new Date().toISOString();
      const nowCoach = new Date(Date.now() + 5).toISOString();
      const userMsg = {
        id: crypto.randomUUID(),
        role: 'user' as const,
        content: question,
        matchCount: bundle.matches.length,
        createdAt: nowUser,
      };
      const coachMsg = {
        id: crypto.randomUUID(),
        role: 'coach' as const,
        content: answer,
        matchCount: bundle.matches.length,
        createdAt: nowCoach,
      };

      saveCoachMessagePair(userMsg, coachMsg, FIXED_TEAM_ID);
      res.json({ userMessage: userMsg, coachMessage: coachMsg });
    } catch (err) {
      if (err instanceof CoachAgentError) {
        res.status(err.status).json({ code: err.code, error: err.message });
        return;
      }
      res.status(500).json({ error: 'AI 감독 질의응답 중 오류가 발생했습니다.' });
    }
  });

  router.delete('/coach/chat', (_req, res) => {
    clearCoachMessages(FIXED_TEAM_ID);
    res.json({ ok: true });
  });

  return router;
}
