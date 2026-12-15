import type React from 'react';
import { useEffect, useMemo, useState } from 'react';
import {
  analyzeDraftXRay,
  getChampionArchetypeInfo,
} from '../../../entities/champion-archetype/index.ts';
import { evaluatePlayerRoleScorecard } from '../../../entities/role-scorecard/index.ts';
import { api, IS_STATIC_MODE } from '../../../shared/api/index.ts';
import { DEFAULT_DDRAGON_VERSION } from '../../../shared/lib/index.ts';
import {
  type AnalyzedMatch,
  type DraftBanSlot,
  type DraftStoryStep,
  type EnemyPlayerSlot,
  type MatchCompEarlyAnalysis,
  ROLE_LABELS,
  ROLES,
} from '../../../shared/model/index.ts';
import { DraftCompXRaySection } from './DraftCompXraySection.tsx';
import { DraftLaneMatchupTable, type DraftLaneScorecardEntry } from './DraftLaneMatchupTable.tsx';
import { DraftPlaybookAndWhatIfSection } from './DraftPlaybookAndWhatIfSection.tsx';
import { type DraftSideSlot, DraftStudioSection } from './DraftStudioSection.tsx';
import { buildFallbackStorySteps, normalizeChampKey } from './draftFallbackSteps.ts';

interface DraftStoryBoardProps {
  match: AnalyzedMatch;
  ddragonVersion?: string;
}

function buildTeamSlots(
  isAllySide: boolean,
  players: AnalyzedMatch['players'],
  enemies: EnemyPlayerSlot[]
): DraftSideSlot[] {
  if (isAllySide) {
    return ROLES.map((role) => {
      const p = players.find((pl) => pl.role === role);
      return {
        role,
        championName: p?.championName || 'Unknown',
        subLabel: p?.displayName || ROLE_LABELS[role],
        isAlly: true,
      };
    });
  }
  return ROLES.map((role) => {
    const e = enemies.find((en) => en.role === role);
    return {
      role,
      championName: e?.championName || 'Unknown',
      subLabel: '상대 팀',
      isAlly: false,
    };
  });
}

export const DraftStoryBoard: React.FC<DraftStoryBoardProps> = ({
  match,
  ddragonVersion = DEFAULT_DDRAGON_VERSION,
}) => {
  const [analysis, setAnalysis] = useState<MatchCompEarlyAnalysis | null>(null);
  const [resolvedEnemies, setResolvedEnemies] = useState<EnemyPlayerSlot[]>(match.enemies || []);
  const [resolvedBans, setResolvedBans] = useState<DraftBanSlot[]>(match.bans || []);
  const [loadingCached, setLoadingCached] = useState<boolean>(false);
  const [generating, setGenerating] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [activeStepIdx, setActiveStepIdx] = useState<number>(0);
  const [autoPlaying, setAutoPlaying] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    setAnalysis(null);
    setResolvedEnemies(match.enemies || []);
    setResolvedBans(match.bans || []);
    setActiveStepIdx(0);
    setAutoPlaying(false);
    setErrorMsg(null);
    setLoadingCached(true);

    api
      .getMatchCompAnalysis(match.matchId)
      .then((res) => {
        if (cancelled) return;
        if (res.enemies && res.enemies.length > 0) setResolvedEnemies(res.enemies);
        if (res.bans && res.bans.length > 0) setResolvedBans(res.bans);
        if (res.analysis) setAnalysis(res.analysis);
      })
      .catch(() => {
        // Non-fatal: fallback quantitative X-Ray still works
      })
      .finally(() => {
        if (!cancelled) setLoadingCached(false);
      });

    return () => {
      cancelled = true;
    };
  }, [match.matchId, match.enemies, match.bans]);

  const enemies = resolvedEnemies.length > 0 ? resolvedEnemies : match.enemies || [];
  const bans = resolvedBans.length > 0 ? resolvedBans : match.bans || [];

  const xray = useMemo(
    () =>
      analyzeDraftXRay(
        match.players.map((p) => ({ championName: p.championName, role: p.role })),
        enemies.map((e) => ({ championName: e.championName, role: e.role }))
      ),
    [match.players, enemies]
  );

  const hasV2Story = Boolean(
    analysis &&
      Number(analysis.draftVersion || 1) >= 2 &&
      Array.isArray(analysis.draftStorySteps) &&
      analysis.draftStorySteps.length > 0
  );

  const storySteps: DraftStoryStep[] = useMemo(() => {
    if (hasV2Story && analysis?.draftStorySteps) return analysis.draftStorySteps;
    return buildFallbackStorySteps(match, enemies, bans, xray);
  }, [hasV2Story, analysis, match, enemies, bans, xray]);

  useEffect(() => {
    if (activeStepIdx >= storySteps.length) setActiveStepIdx(0);
  }, [storySteps.length, activeStepIdx]);

  useEffect(() => {
    if (!autoPlaying || storySteps.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveStepIdx((prev) => {
        const next = prev + 1;
        if (next >= storySteps.length) {
          setAutoPlaying(false);
          return prev;
        }
        return next;
      });
    }, 3600);
    return () => window.clearInterval(timer);
  }, [autoPlaying, storySteps.length]);

  const activeStep = storySteps[activeStepIdx] ?? storySteps[0];
  const highlightedSet = useMemo(
    () => new Set((activeStep?.highlightChampions || []).map(normalizeChampKey)),
    [activeStep]
  );

  const isAllyBlue = match.ourTeamId === 100;
  const blueBans = bans.filter((b) => b.teamId === 100);
  const redBans = bans.filter((b) => b.teamId === 200);

  const blueSlots = useMemo(
    () => buildTeamSlots(isAllyBlue, match.players, enemies),
    [isAllyBlue, match.players, enemies]
  );
  const redSlots = useMemo(
    () => buildTeamSlots(!isAllyBlue, match.players, enemies),
    [isAllyBlue, match.players, enemies]
  );

  const roleScorecards: DraftLaneScorecardEntry[] = useMemo(() => {
    const enemyByRole = new Map(enemies.map((e) => [e.role, e]));
    const tipByRole = new Map((analysis?.laneMatchupTips || []).map((t) => [t.role, t]));
    return ROLES.flatMap((role) => {
      const player = match.players.find((p) => p.role === role);
      if (!player) return [];
      const enemy = enemyByRole.get(role) || null;
      return [
        {
          player,
          enemy,
          tip: tipByRole.get(role) || null,
          scorecard: evaluatePlayerRoleScorecard(
            player,
            enemy ?? undefined,
            match.gameDurationSec,
            getChampionArchetypeInfo
          ),
        },
      ];
    });
  }, [match.players, match.gameDurationSec, enemies, analysis]);

  const handleGenerate = async (force = false) => {
    if (IS_STATIC_MODE) return;
    setGenerating(true);
    setErrorMsg(null);
    try {
      const res = await api.generateMatchCompAnalysis(match.matchId, force);
      if (res.enemies && res.enemies.length > 0) setResolvedEnemies(res.enemies);
      if (res.bans && res.bans.length > 0) setResolvedBans(res.bans);
      setAnalysis(res.analysis);
      setActiveStepIdx(0);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AI 밴픽 분석 생성 중 오류가 발생했습니다.');
    } finally {
      setGenerating(false);
    }
  };

  const actualPhaseGold = useMemo(() => {
    const gt = match.goldTimeline || [];
    const at = (min: number) => {
      const exact = gt.find((pt) => pt.minute === min);
      if (exact) return exact.teamGoldDiff;
      const before = [...gt].reverse().find((pt) => pt.minute <= min);
      return before ? before.teamGoldDiff : null;
    };
    const g14 = at(14) ?? match.goldDiff15;
    const g25 = match.gameDurationSec >= 1400 ? at(25) : null;
    return { g14, g25 };
  }, [match.goldTimeline, match.goldDiff15, match.gameDurationSec]);

  return (
    <div className="space-y-5">
      <DraftStudioSection
        isAllyBlue={isAllyBlue}
        analysis={analysis}
        hasV2Story={hasV2Story}
        xray={xray}
        generating={generating}
        loadingCached={loadingCached}
        errorMsg={errorMsg}
        blueBans={blueBans}
        redBans={redBans}
        blueSlots={blueSlots}
        redSlots={redSlots}
        storySteps={storySteps}
        activeStepIdx={activeStepIdx}
        activeStep={activeStep}
        highlightedSet={highlightedSet}
        autoPlaying={autoPlaying}
        ddragonVersion={ddragonVersion}
        onGenerate={(force) => void handleGenerate(force)}
        onSelectStep={(idx) => {
          setAutoPlaying(false);
          setActiveStepIdx(idx);
        }}
        onPrevStep={() => {
          setAutoPlaying(false);
          setActiveStepIdx((i) => Math.max(0, i - 1));
        }}
        onNextStep={() => {
          setAutoPlaying(false);
          setActiveStepIdx((i) => Math.min(storySteps.length - 1, i + 1));
        }}
        onToggleAutoPlay={() => {
          if (!autoPlaying && activeStepIdx >= storySteps.length - 1) setActiveStepIdx(0);
          setAutoPlaying((p) => !p);
        }}
      />

      <DraftCompXRaySection xray={xray} analysis={analysis} actualPhaseGold={actualPhaseGold} />

      {hasV2Story && analysis && (
        <DraftPlaybookAndWhatIfSection analysis={analysis} ddragonVersion={ddragonVersion} />
      )}

      <DraftLaneMatchupTable roleScorecards={roleScorecards} ddragonVersion={ddragonVersion} />
    </div>
  );
};
