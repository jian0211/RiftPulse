import { Router } from 'express';
import { FIXED_TEAM_ID } from '../config/roster.ts';
import {
  getCompAnalysis,
  getDeepReview,
  getMatchRow,
  getStoryFeedback,
  saveCompAnalysis,
  saveDeepReview,
  saveStoryFeedback,
  updateMatchNote,
} from '../db/repositories/index.ts';
import { createRateLimiter } from '../middleware/security.ts';
import {
  CoachAgentError,
  generateMatchCompEarlyAnalysis,
  generateMatchDeepReview,
  generateMatchStoryFeedback,
} from '../services/coach/index.ts';
import { getLatestDdragonVersion } from '../services/ddragonService.ts';
import { RiotApiError } from '../services/riot/index.ts';
import {
  buildMemberChampionPools,
  enrichStoredMatchForDeepReview,
  ensureMatchWithEnemies,
  reanalyzeStoredMatch,
} from '../services/riotSyncService.ts';

export function createMatchRouter(): Router {
  const router = Router();

  const matchAiLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 8,
    keyPrefix: 'match-ai',
    message: '경기 AI 분석 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
  });

  const matchRiotLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 10,
    keyPrefix: 'match-reanalyze',
    message: '경기 재분석 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
  });

  router.post('/matches/:matchId/reanalyze', matchRiotLimiter, async (req, res) => {
    const matchId = String(req.params.matchId || '').trim();
    try {
      const result = await reanalyzeStoredMatch(matchId, FIXED_TEAM_ID);
      if (!result) {
        res.status(404).json({ error: '해당 경기를 찾을 수 없습니다.' });
        return;
      }
      res.json({ match: result.match });
    } catch (err) {
      if (err instanceof RiotApiError) {
        res.status(err.status).json({ code: err.code, error: err.message });
        return;
      }
      res.status(500).json({ error: '단일 경기 타임라인 재분석 중 오류가 발생했습니다.' });
    }
  });

  router.put('/matches/:matchId/note', (req, res) => {
    const matchId = String(req.params.matchId || '').trim();
    const note = String(req.body?.note || '').trim().slice(0, 1000);

    const updated = updateMatchNote(matchId, note, FIXED_TEAM_ID);
    if (!updated) {
      res.status(404).json({ error: '해당 경기를 찾을 수 없습니다.' });
      return;
    }
    res.json({ ok: true, matchId, note });
  });

  router.get('/matches/:matchId/comp-analysis', async (req, res) => {
    const matchId = String(req.params.matchId || '').trim();
    const resolved = await ensureMatchWithEnemies(matchId, FIXED_TEAM_ID);
    if (!resolved) {
      res.status(404).json({ error: '해당 경기를 찾을 수 없습니다.' });
      return;
    }

    const analysis = getCompAnalysis(matchId, FIXED_TEAM_ID);
    const ddragonVersion = await getLatestDdragonVersion();
    res.json({
      matchId,
      enemies: resolved.enemies,
      bans: resolved.bans,
      analysis,
      ddragonVersion,
    });
  });

  router.post('/matches/:matchId/comp-analysis', matchAiLimiter, async (req, res) => {
    const matchId = String(req.params.matchId || '').trim();
    const force = Boolean(req.body?.force);

    const resolved = await ensureMatchWithEnemies(matchId, FIXED_TEAM_ID);
    if (!resolved) {
      res.status(404).json({ error: '해당 경기를 찾을 수 없습니다.' });
      return;
    }

    const ddragonVersion = await getLatestDdragonVersion();
    if (!force) {
      const cached = getCompAnalysis(matchId, FIXED_TEAM_ID);
      if (cached && Number(cached.draftVersion || 1) >= 2) {
        res.json({
          matchId,
          enemies: resolved.enemies,
          bans: resolved.bans,
          analysis: cached,
          ddragonVersion,
        });
        return;
      }
    }

    if (resolved.enemies.length === 0) {
      res.status(400).json({
        error: '상대 팀 챔피언 정보를 불러오지 못했습니다. Riot 동기화 또는 키 상태를 확인해 주세요.',
      });
      return;
    }

    try {
      const memberChampionPools = buildMemberChampionPools(resolved.match, FIXED_TEAM_ID);
      const analysis = await generateMatchCompEarlyAnalysis({
        match: resolved.match,
        enemies: resolved.enemies,
        memberChampionPools,
      });
      saveCompAnalysis(matchId, analysis, FIXED_TEAM_ID);

      res.json({
        matchId,
        enemies: resolved.enemies,
        bans: resolved.bans,
        analysis,
        ddragonVersion,
      });
    } catch (err) {
      if (err instanceof CoachAgentError) {
        res.status(err.status).json({ code: err.code, error: err.message });
        return;
      }
      res.status(500).json({ error: '경기 조합 AI 분석 중 오류가 발생했습니다.' });
    }
  });

  router.get('/matches/:matchId/deep-review', (req, res) => {
    const matchId = String(req.params.matchId || '').trim();
    if (!getMatchRow(matchId, FIXED_TEAM_ID)) {
      res.status(404).json({ error: '해당 경기를 찾을 수 없습니다.' });
      return;
    }

    res.json({
      matchId,
      review: getDeepReview(matchId, FIXED_TEAM_ID),
    });
  });

  router.post('/matches/:matchId/deep-review', matchAiLimiter, async (req, res) => {
    const matchId = String(req.params.matchId || '').trim();
    const force = Boolean(req.body?.force);

    if (!getMatchRow(matchId, FIXED_TEAM_ID)) {
      res.status(404).json({ error: '해당 경기를 찾을 수 없습니다.' });
      return;
    }

    if (!force) {
      const cached = getDeepReview(matchId, FIXED_TEAM_ID);
      if (cached) {
        res.json({
          matchId,
          review: cached,
          upgradedMatch: null,
        });
        return;
      }
    }

    const enriched = await enrichStoredMatchForDeepReview(matchId, FIXED_TEAM_ID);
    if (!enriched) {
      res.status(404).json({ error: '해당 경기를 찾을 수 없습니다.' });
      return;
    }

    try {
      const review = await generateMatchDeepReview({ match: enriched.match });
      saveDeepReview(matchId, review, FIXED_TEAM_ID);

      res.json({
        matchId,
        review,
        upgradedMatch: enriched.upgradedMatch,
      });
    } catch (err) {
      if (err instanceof CoachAgentError) {
        res.status(err.status).json({ code: err.code, error: err.message });
        return;
      }
      res.status(500).json({ error: '경기 심층 AI 복기 생성 중 오류가 발생했습니다.' });
    }
  });

  router.get('/matches/:matchId/story-feedback', (req, res) => {
    const matchId = String(req.params.matchId || '').trim();
    if (!getMatchRow(matchId, FIXED_TEAM_ID)) {
      res.status(404).json({ error: '해당 경기를 찾을 수 없습니다.' });
      return;
    }

    res.json({
      matchId,
      feedback: getStoryFeedback(matchId, FIXED_TEAM_ID),
    });
  });

  router.post('/matches/:matchId/story-feedback', matchAiLimiter, async (req, res) => {
    const matchId = String(req.params.matchId || '').trim();
    const force = Boolean(req.body?.force);

    if (!getMatchRow(matchId, FIXED_TEAM_ID)) {
      res.status(404).json({ error: '해당 경기를 찾을 수 없습니다.' });
      return;
    }

    if (!force) {
      const cached = getStoryFeedback(matchId, FIXED_TEAM_ID);
      if (cached) {
        res.json({
          matchId,
          feedback: cached,
          upgradedMatch: null,
        });
        return;
      }
    }

    const enriched = await enrichStoredMatchForDeepReview(matchId, FIXED_TEAM_ID);
    if (!enriched) {
      res.status(404).json({ error: '해당 경기를 찾을 수 없습니다.' });
      return;
    }

    try {
      const feedback = await generateMatchStoryFeedback({ match: enriched.match });
      saveStoryFeedback(matchId, feedback, FIXED_TEAM_ID);

      res.json({
        matchId,
        feedback,
        upgradedMatch: enriched.upgradedMatch,
      });
    } catch (err) {
      if (err instanceof CoachAgentError) {
        res.status(err.status).json({ code: err.code, error: err.message });
        return;
      }
      res.status(500).json({ error: '시간순 맵 스토리텔링 AI 피드백 생성 중 오류가 발생했습니다.' });
    }
  });

  return router;
}
