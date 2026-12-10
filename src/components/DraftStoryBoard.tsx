import React, { useEffect, useMemo, useState } from 'react';
import { DEFAULT_DDRAGON_VERSION } from '../lib/constants';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Flame,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Swords,
  Target,
  XCircle,
} from 'lucide-react';
import { ChampionAvatar } from './ChampionAvatar';
import { formatSigned } from '../lib/analyticsEngine';
import { api, IS_STATIC_MODE } from '../lib/api';
import {
  analyzeDraftXRay,
  resolveChampionArchetype,
} from '../lib/championArchetypes';
import { evaluatePlayerRoleScorecard } from '../lib/roleBenchmarks';
import {
  AnalyzedMatch,
  DraftBanSlot,
  DraftPlaybookItem,
  DraftStoryStep,
  EnemyPlayerSlot,
  MatchCompEarlyAnalysis,
  ROLE_LABELS,
  ROLES,
} from '../types/analytics';

interface DraftStoryBoardProps {
  match: AnalyzedMatch;
  ddragonVersion?: string;
}

function normalizeChampKey(name: string): string {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function executionBadge(status: DraftPlaybookItem['executionStatus']) {
  if (status === 'executed') {
    return {
      label: '실행됨',
      cls: 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]',
      Icon: CheckCircle2,
    };
  }
  if (status === 'partial') {
    return {
      label: '부분 실행',
      cls: 'bg-[#FEF9C3] text-[#A16207] border-[#FDE047]',
      Icon: AlertTriangle,
    };
  }
  return {
    label: '어긋남',
    cls: 'bg-[#FFE4E6] text-[#BE123C] border-[#FECDD3]',
    Icon: XCircle,
  };
}

function buildFallbackStorySteps(
  match: AnalyzedMatch,
  enemies: EnemyPlayerSlot[],
  bans: DraftBanSlot[],
  xray: ReturnType<typeof analyzeDraftXRay>
): DraftStoryStep[] {
  const isBlue = match.ourTeamId === 100;
  const allyChamps = match.players.map((p) => p.championName);
  const enemyChamps = enemies.map((e) => e.championName);
  const allyBans = bans.filter((b) => b.teamId === match.ourTeamId).map((b) => b.championName);
  const enemyBans = bans.filter((b) => b.teamId !== match.ourTeamId).map((b) => b.championName);

  const midAlly = match.players.find((p) => p.role === 'MID')?.championName || allyChamps[0] || '';
  const jugAlly = match.players.find((p) => p.role === 'JUG')?.championName || allyChamps[1] || '';
  const topAlly = match.players.find((p) => p.role === 'TOP')?.championName || allyChamps[0] || '';
  const topEnemy = enemies.find((e) => e.role === 'TOP')?.championName || enemyChamps[0] || '';
  const adcAlly = match.players.find((p) => p.role === 'ADC')?.championName || allyChamps[3] || '';
  const supAlly = match.players.find((p) => p.role === 'SUP')?.championName || allyChamps[4] || '';

  return [
    {
      stepNumber: 1,
      phaseLabel: '밴 페이즈',
      turnTag: 'BAN 1~10',
      headline:
        bans.length > 0
          ? `양 팀 ${bans.length}개 밴 완료 — 초반 변수와 카운터 카드 정리`
          : `${isBlue ? '블루 선픽' : '레드 후픽'} 진영으로 드래프트 개시`,
      narrative:
        bans.length > 0
          ? `우리 팀은 [${allyBans.join(', ') || '-'}]을(를) 잘랐고, 상대는 [${enemyBans.join(', ') || '-'}]을(를) 밴하며 서로의 핵심 카드를 견제했습니다. 이제 ${isBlue ? '블루 선픽 주도권' : '레드 후픽 카운터 카드'}을 어떻게 쓰느냐가 관건입니다.`
          : `이 경기는 밴 기록이 아직 동기화되지 않았습니다. 상단의 'AI 밴픽 스토리텔링 생성'을 누르면 Riot 밴 기록을 자동으로 불러와 상세 해설을 생성합니다.`,
      highlightChampions: [...allyBans.slice(0, 2), ...enemyBans.slice(0, 2)],
      tacticalNote: isBlue
        ? '블루 진영은 1픽(B1)으로 OP·플렉스 챔프를 선점하고 2·3픽으로 코어 시너지를 굳히는 게 정석입니다.'
        : '레드 진영은 1·2픽 맞대응으로 핵심 시너지를 확보하고, 마지막 R5 카운터 카드를 아끼는 게 핵심입니다.',
      tone: 'neutral',
    },
    {
      stepNumber: 2,
      phaseLabel: '코어 조합 형성',
      turnTag: 'MID · JUG · BOT',
      headline: `우리 팀 '${xray.ally.identity.primaryStyle}' vs 상대 '${xray.enemy?.identity.primaryStyle || '대응 조합'}'`,
      narrative: `미드-정글(${midAlly}·${jugAlly})과 바텀(${adcAlly}·${supAlly}) 라인이 갖춰지며 우리 팀의 딜 비중은 AD ${xray.ally.adShare}% : AP ${xray.ally.apShare}%로 형성되었습니다. ${xray.ally.identity.winPlanHint}`,
      highlightChampions: [midAlly, jugAlly, adcAlly, supAlly].filter(Boolean),
      tacticalNote:
        xray.ally.bottlenecks[0] ||
        `앞라인 ${xray.ally.identity.frontlineCount}명 · 이니시 ${xray.ally.identity.engageCount}명으로 안정적인 교전 밸런스를 갖췄습니다.`,
      tone: 'ally',
    },
    {
      stepNumber: 3,
      phaseLabel: '라인 상성 & 승부수',
      turnTag: 'TOP · COUNTER',
      headline: `사이드 구도(${topAlly} vs ${topEnemy || '상대'}) 및 최종 조합 완성`,
      narrative: `최종 5:5 구도가 완성되면서 조합의 시간표가 갈렸습니다. ${xray.clockVerdict} 실제 경기 15분 골드 격차는 ${formatSigned(match.goldDiff15)}G였습니다.`,
      highlightChampions: [topAlly, topEnemy].filter(Boolean),
      tacticalNote: `조합 실행 난이도: ${xray.ally.executionDifficultyLabel}`,
      tone: match.goldDiff15 >= 0 ? 'ally' : 'enemy',
    },
    {
      stepNumber: 4,
      phaseLabel: 'AI 심층 복기 준비',
      turnTag: 'DEEP DRAFT',
      headline: '실제 LCK 중계식 밴픽 스토리텔링 & What-If 대안 픽을 생성해보세요',
      narrative:
        'AI 밴픽 분석을 실행하면 선픽·후픽 심리전 5단계 스토리텔링, 이 조합으로 했어야만 한 플레이(Must-Do) vs 실제 실행 대조, 그리고 우리 팀원 챔피언 풀 기반의 더 좋았을 조합(What-If)을 한 번에 확인할 수 있습니다.',
      highlightChampions: allyChamps.slice(0, 3),
      tacticalNote: '한 번 생성된 AI 밴픽 분석은 DB에 자동 캐싱되어 다음부터 즉시 열립니다.',
      tone: 'neutral',
    },
  ];
}

export const DraftStoryBoard: React.FC<DraftStoryBoardProps> = ({
  match,
  ddragonVersion = DEFAULT_DDRAGON_VERSION,
}) => {
  const [analysis, setAnalysis] = useState<MatchCompEarlyAnalysis | null>(null);
  const [resolvedEnemies, setResolvedEnemies] = useState<EnemyPlayerSlot[]>(
    match.enemies || []
  );
  const [resolvedBans, setResolvedBans] = useState<DraftBanSlot[]>(match.bans || []);
  const [loadingCached, setLoadingCached] = useState<boolean>(false);
  const [generating, setGenerating] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Interactive storytelling step state
  const [activeStepIdx, setActiveStepIdx] = useState<number>(0);
  const [autoPlaying, setAutoPlaying] = useState<boolean>(false);

  // Reset & load cached comp-analysis + backfilled bans/enemies when match changes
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
  }, [match.matchId]);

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
    if (hasV2Story && analysis?.draftStorySteps) {
      return analysis.draftStorySteps;
    }
    return buildFallbackStorySteps(match, enemies, bans, xray);
  }, [hasV2Story, analysis, match, enemies, bans, xray]);

  useEffect(() => {
    if (activeStepIdx >= storySteps.length) {
      setActiveStepIdx(0);
    }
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

  const activeStep = storySteps[activeStepIdx] || storySteps[0];
  const highlightedSet = useMemo(
    () => new Set((activeStep?.highlightChampions || []).map(normalizeChampKey)),
    [activeStep]
  );

  const isAllyBlue = match.ourTeamId === 100;
  const blueBans = bans.filter((b) => b.teamId === 100);
  const redBans = bans.filter((b) => b.teamId === 200);

  const blueSlots = useMemo(() => {
    if (isAllyBlue) {
      return ROLES.map((role) => {
        const p = match.players.find((pl) => pl.role === role);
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
  }, [isAllyBlue, match.players, enemies]);

  const redSlots = useMemo(() => {
    if (!isAllyBlue) {
      return ROLES.map((role) => {
        const p = match.players.find((pl) => pl.role === role);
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
  }, [isAllyBlue, match.players, enemies]);

  const roleScorecards = useMemo(() => {
    const enemyByRole = new Map(enemies.map((e) => [e.role, e]));
    const tipByRole = new Map((analysis?.laneMatchupTips || []).map((t) => [t.role, t]));
    return ROLES.map((role) => {
      const player = match.players.find((p) => p.role === role);
      if (!player) return null;
      const enemy = enemyByRole.get(role) || null;
      return {
        player,
        enemy,
        tip: tipByRole.get(role) || null,
        scorecard: evaluatePlayerRoleScorecard(player, enemy ?? undefined, match.gameDurationSec),
      };
    }).filter((x): x is NonNullable<typeof x> => x !== null);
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
      setErrorMsg(
        err instanceof Error ? err.message : 'AI 밴픽 분석 생성 중 오류가 발생했습니다.'
      );
    } finally {
      setGenerating(false);
    }
  };

  // Extract actual 14m / 25m gold diff for Power Curve comparison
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
      {/* =================================================================== */}
      {/* 1. LCK DRAFT STORYTELLING STUDIO                                    */}
      {/* =================================================================== */}
      <section className="rp-card p-5 sm:p-6 space-y-5">
        {/* Studio Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 text-[11px] font-mono font-bold rounded-full bg-[#132118] text-[#84CC16]">
                LCK DRAFT STUDIO
              </span>
              <span
                className={`px-2.5 py-0.5 text-[11px] font-bold rounded-full border ${
                  isAllyBlue
                    ? 'bg-sky-50 text-sky-700 border-sky-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}
              >
                우리 팀: {isAllyBlue ? '블루 진영 (선픽 · B1)' : '레드 진영 (후픽 · R5 카운터)'}
              </span>
              {analysis?.draftVerdictBadge && (
                <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-[#ECFCCB] text-[#3F6212] border border-[#BEF264]">
                  {analysis.draftVerdictBadge}
                </span>
              )}
              {!hasV2Story && (
                <span className="px-2.5 py-0.5 text-[10px] font-medium rounded-full bg-[#F7F8F5] text-[#5A665C] border border-[#E1E5DC]">
                  진영·상성 기반 기본 복기 모드
                </span>
              )}
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-[#121A14] tracking-tight">
              {analysis?.headline || `${xray.ally.identity.primaryStyle} vs ${xray.enemy?.identity.primaryStyle || '상대 조합'} 밴픽 복기`}
            </h3>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hasV2Story &&
              typeof analysis?.draftScoreAlly === 'number' &&
              typeof analysis?.draftScoreEnemy === 'number' && (
                <div className="px-3 py-1.5 rounded-2xl bg-[#F7F8F5] border border-[#E1E5DC] text-xs font-mono tabular-nums flex items-center gap-2">
                  <span className="text-[#3F6212] font-extrabold">
                    우리 {analysis.draftScoreAlly}
                  </span>
                  <span className="text-[#8A978C]">vs</span>
                  <span className="text-[#BE123C] font-extrabold">
                    상대 {analysis.draftScoreEnemy}
                  </span>
                </div>
              )}

            {!IS_STATIC_MODE && (
              <button
                type="button"
                disabled={generating || loadingCached}
                onClick={() => void handleGenerate(hasV2Story)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold bg-[#132118] text-[#F7FAF7] hover:bg-[#1E3326] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {generating ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#84CC16]" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-[#84CC16]" />
                )}
                <span>
                  {generating
                    ? 'AI 밴픽 분석 중...'
                    : hasV2Story
                      ? 'AI 스토리 재분석'
                      : 'AI 밴픽 스토리 · What-If 생성'}
                </span>
              </button>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="px-4 py-2.5 rounded-2xl bg-[#FFE4E6] border border-[#FECDD3] text-xs text-[#BE123C] font-medium">
            {errorMsg}
          </div>
        )}

        {/* 10-Ban Strip */}
        <div className="bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono font-bold text-sky-700 flex items-center gap-1">
              <Ban className="w-3.5 h-3.5" />
              BLUE BANS {isAllyBlue ? '(우리)' : '(상대)'}
            </span>
            <div className="flex items-center gap-1.5">
              {blueBans.length > 0 ? (
                blueBans.map((b, i) => {
                  const isHi = highlightedSet.has(normalizeChampKey(b.championName));
                  return (
                    <div
                      key={`bban-${b.championId}-${i}`}
                      className={`relative rounded-xl transition-transform ${
                        isHi ? 'scale-110 ring-2 ring-[#84CC16]' : 'opacity-80'
                      }`}
                    >
                      <ChampionAvatar
                        championName={b.championName}
                        ddragonVersion={ddragonVersion}
                        size="sm"
                        tone="neutral"
                        className="grayscale-[55%]"
                      />
                      <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <span className="w-7 h-[2px] bg-rose-600/85 rotate-[-45deg] rounded-full" />
                      </span>
                    </div>
                  );
                })
              ) : (
                <span className="text-[11px] text-[#8A978C]">
                  {loadingCached ? '불러오는 중...' : '밴 기록 미수집'}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5">
              {redBans.length > 0 ? (
                redBans.map((b, i) => {
                  const isHi = highlightedSet.has(normalizeChampKey(b.championName));
                  return (
                    <div
                      key={`rban-${b.championId}-${i}`}
                      className={`relative rounded-xl transition-transform ${
                        isHi ? 'scale-110 ring-2 ring-rose-500' : 'opacity-80'
                      }`}
                    >
                      <ChampionAvatar
                        championName={b.championName}
                        ddragonVersion={ddragonVersion}
                        size="sm"
                        tone="neutral"
                        className="grayscale-[55%]"
                      />
                      <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <span className="w-7 h-[2px] bg-rose-600/85 rotate-[-45deg] rounded-full" />
                      </span>
                    </div>
                  );
                })
              ) : (
                <span className="text-[11px] text-[#8A978C]">
                  {loadingCached ? '불러오는 중...' : '밴 기록 미수집'}
                </span>
              )}
            </div>
            <span className="text-[11px] font-mono font-bold text-rose-700 flex items-center gap-1">
              RED BANS {!isAllyBlue ? '(우리)' : '(상대)'}
              <Ban className="w-3.5 h-3.5" />
            </span>
          </div>
        </div>

        {/* 3-Column LCK Draft Board (Blue 5 | Center Narrative Stage | Red 5) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Blue Side 5 Picks */}
          <div className="lg:col-span-3 space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-mono font-bold text-sky-700">
                BLUE SIDE {isAllyBlue ? '· OUR TEAM' : '· ENEMY'}
              </span>
              <span className="text-[10px] font-mono text-[#8A978C]">선픽 진영</span>
            </div>
            <div className="space-y-1.5">
              {blueSlots.map((slot) => {
                const isHi = highlightedSet.has(normalizeChampKey(slot.championName));
                return (
                  <div
                    key={`blue-${slot.role}`}
                    className={`flex items-center gap-2.5 p-2 rounded-2xl border transition-all ${
                      isHi
                        ? slot.isAlly
                          ? 'bg-[#ECFCCB] border-[#84CC16] shadow-xs scale-[1.02]'
                          : 'bg-sky-50 border-sky-400 shadow-xs scale-[1.02]'
                        : 'bg-[#F7F8F5] border-[#E1E5DC]'
                    }`}
                  >
                    <ChampionAvatar
                      championName={slot.championName}
                      ddragonVersion={ddragonVersion}
                      size="sm"
                      tone={slot.isAlly ? 'ally' : 'enemy'}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[#121A14] truncate">
                        {slot.championName}
                      </p>
                      <p className="text-[10px] text-[#5A665C] truncate">
                        {ROLE_LABELS[slot.role]} · {slot.subLabel}
                      </p>
                    </div>
                    {isHi && (
                      <span className="px-1.5 py-0.5 text-[9px] font-mono font-bold rounded-full bg-[#132118] text-[#84CC16]">
                        FOCUS
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Center Storytelling Stage */}
          <div className="lg:col-span-6 flex flex-col justify-between bg-[#132118] text-[#F7FAF7] rounded-3xl p-5 space-y-4">
            {/* Step Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {storySteps.map((st, idx) => {
                const active = idx === activeStepIdx;
                return (
                  <button
                    key={`step-pill-${st.stepNumber}-${idx}`}
                    type="button"
                    onClick={() => {
                      setAutoPlaying(false);
                      setActiveStepIdx(idx);
                    }}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-bold transition-all cursor-pointer ${
                      active
                        ? 'bg-[#84CC16] text-[#132118]'
                        : 'bg-white/10 text-[#C5D1C7] hover:bg-white/20'
                    }`}
                  >
                    0{idx + 1} {st.phaseLabel}
                  </button>
                );
              })}
            </div>

            {/* Active Narrative Body */}
            {activeStep && (
              <div className="space-y-3 my-auto">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 text-[10px] font-mono font-bold rounded-full bg-white/15 text-[#BEF264]">
                    {activeStep.turnTag}
                  </span>
                  <span className="text-[11px] text-[#9FB0A2] font-medium">
                    STEP {activeStepIdx + 1} / {storySteps.length}
                  </span>
                </div>

                <h4 className="text-base sm:text-lg font-extrabold leading-snug text-white">
                  {activeStep.headline}
                </h4>

                <p className="text-xs sm:text-[13px] text-[#DCE5DD] leading-relaxed">
                  {activeStep.narrative}
                </p>

                {activeStep.tacticalNote && (
                  <div className="rounded-2xl bg-white/8 border border-white/12 px-3.5 py-2.5 flex items-start gap-2">
                    <Compass className="w-4 h-4 text-[#84CC16] shrink-0 mt-0.5" />
                    <p className="text-[11px] sm:text-xs text-[#E8F0E9] leading-relaxed">
                      <strong className="text-[#BEF264]">코치 포인트: </strong>
                      {activeStep.tacticalNote}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Playback Controls */}
            <div className="flex items-center justify-between pt-2 border-t border-white/10">
              <button
                type="button"
                disabled={activeStepIdx <= 0}
                onClick={() => {
                  setAutoPlaying(false);
                  setActiveStepIdx((i) => Math.max(0, i - 1));
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold bg-white/10 hover:bg-white/20 disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                이전 턴
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!autoPlaying && activeStepIdx >= storySteps.length - 1) {
                    setActiveStepIdx(0);
                  }
                  setAutoPlaying((p) => !p);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold bg-[#84CC16] text-[#132118] hover:bg-[#A3E635] cursor-pointer"
              >
                {autoPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    일시정지
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    자동 중계
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={activeStepIdx >= storySteps.length - 1}
                onClick={() => {
                  setAutoPlaying(false);
                  setActiveStepIdx((i) => Math.min(storySteps.length - 1, i + 1));
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold bg-white/10 hover:bg-white/20 disabled:opacity-35 cursor-pointer"
              >
                다음 턴
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Red Side 5 Picks */}
          <div className="lg:col-span-3 space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-mono text-[#8A978C]">후픽 카운터</span>
              <span className="text-[11px] font-mono font-bold text-rose-700">
                {!isAllyBlue ? 'OUR TEAM · ' : 'ENEMY · '}RED SIDE
              </span>
            </div>
            <div className="space-y-1.5">
              {redSlots.map((slot) => {
                const isHi = highlightedSet.has(normalizeChampKey(slot.championName));
                return (
                  <div
                    key={`red-${slot.role}`}
                    className={`flex items-center gap-2.5 p-2 rounded-2xl border transition-all ${
                      isHi
                        ? slot.isAlly
                          ? 'bg-[#ECFCCB] border-[#84CC16] shadow-xs scale-[1.02]'
                          : 'bg-rose-50 border-rose-400 shadow-xs scale-[1.02]'
                        : 'bg-[#F7F8F5] border-[#E1E5DC]'
                    }`}
                  >
                    {isHi && (
                      <span className="px-1.5 py-0.5 text-[9px] font-mono font-bold rounded-full bg-rose-600 text-white">
                        FOCUS
                      </span>
                    )}
                    <div className="min-w-0 flex-1 text-right">
                      <p className="text-xs font-bold text-[#121A14] truncate">
                        {slot.championName}
                      </p>
                      <p className="text-[10px] text-[#5A665C] truncate">
                        {slot.subLabel} · {ROLE_LABELS[slot.role]}
                      </p>
                    </div>
                    <ChampionAvatar
                      championName={slot.championName}
                      ddragonVersion={ddragonVersion}
                      size="sm"
                      tone={slot.isAlly ? 'ally' : 'enemy'}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 2. QUANTITATIVE COMP X-RAY & POWER CURVE (Zero-API Instant)         */}
      {/* =================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: 6-Axis Comp X-Ray + AD/AP Balance + Bottlenecks */}
        <section className="rp-card p-5 lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#121A14]">조합 X-Ray · 6대 지표 대결</h3>
              <p className="text-[11px] text-[#5A665C]">
                우리 팀 ({xray.ally.identity.primaryStyle}) vs 상대 팀 (
                {xray.enemy?.identity.primaryStyle || '정보 없음'})
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-mono">
              <span className="inline-flex items-center gap-1 text-[#3F6212] font-bold">
                <span className="w-2.5 h-2.5 rounded-full bg-[#65A30D]" /> 우리
              </span>
              <span className="inline-flex items-center gap-1 text-[#BE123C] font-bold">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> 상대
              </span>
            </div>
          </div>

          {/* 6 Axes Bars */}
          <div className="space-y-2.5">
            {xray.axisComparison.map((ax) => {
              const allyWin = ax.enemy !== null && ax.ally >= ax.enemy;
              return (
                <div key={ax.key} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[#121A14]">{ax.label}</span>
                    <span className="font-mono tabular-nums">
                      <strong className={allyWin ? 'text-[#3F6212]' : 'text-[#5A665C]'}>
                        {ax.ally}
                      </strong>
                      {ax.enemy !== null && (
                        <>
                          <span className="text-[#8A978C] mx-1">vs</span>
                          <strong className={!allyWin ? 'text-[#BE123C]' : 'text-[#5A665C]'}>
                            {ax.enemy}
                          </strong>
                        </>
                      )}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <div className="h-2 rounded-full bg-[#EEF2EA] overflow-hidden flex justify-end">
                      <div
                        className="h-full rounded-full bg-[#65A30D]"
                        style={{ width: `${ax.ally}%` }}
                      />
                    </div>
                    <div className="h-2 rounded-full bg-[#F5ECEE] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-rose-400"
                        style={{ width: `${ax.enemy ?? 0}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* AD / AP Damage Profile Bar */}
          <div className="pt-3 border-t border-[#E1E5DC] space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-[#121A14]">우리 팀 딜 밸런스 (AD / AP)</span>
              <span className="font-mono font-bold tabular-nums">
                <span className="text-amber-700">AD {xray.ally.adShare}%</span>
                <span className="text-[#8A978C] mx-1.5">·</span>
                <span className="text-indigo-700">AP {xray.ally.apShare}%</span>
              </span>
            </div>
            <div className="h-2.5 rounded-full overflow-hidden flex bg-[#E1E5DC]">
              <div
                className="h-full bg-amber-500"
                style={{ width: `${xray.ally.adShare}%` }}
              />
              <div
                className="h-full bg-indigo-500"
                style={{ width: `${xray.ally.apShare}%` }}
              />
            </div>

            {xray.ally.bottlenecks.length > 0 && (
              <div className="space-y-1 pt-1">
                {xray.ally.bottlenecks.map((b, i) => (
                  <div
                    key={`bn-${i}`}
                    className="flex items-start gap-1.5 text-[11px] text-[#B45309] bg-[#FEF9C3]/70 border border-[#FDE68A] rounded-xl px-2.5 py-1.5"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{b}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Right: Time-based Power Curve & Game Clock */}
        <section className="rp-card p-5 lg:col-span-6 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#121A14]">
                시간대별 파워 커브 · 게임 시계 (Game Clock)
              </h3>
              <span
                className={`px-2.5 py-0.5 text-[10px] font-bold rounded-full border ${
                  (analysis?.executionDifficulty || xray.ally.executionDifficulty) === 'high'
                    ? 'bg-[#FFE4E6] text-[#BE123C] border-[#FECDD3]'
                    : (analysis?.executionDifficulty || xray.ally.executionDifficulty) === 'medium'
                      ? 'bg-[#FEF9C3] text-[#A16207] border-[#FDE047]'
                      : 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]'
                }`}
              >
                실행 난이도:{' '}
                {(analysis?.executionDifficulty || xray.ally.executionDifficulty) === 'high'
                  ? '높음'
                  : (analysis?.executionDifficulty || xray.ally.executionDifficulty) === 'medium'
                    ? '보통'
                    : '낮음'}
              </span>
            </div>

            <p className="text-xs text-[#2B372E] bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl px-3.5 py-2.5 leading-relaxed">
              <strong className="text-[#3F6212]">골든타임 판정: </strong>
              {xray.clockVerdict}
              {analysis?.executionDifficultyNote ? ` ${analysis.executionDifficultyNote}` : ''}
            </p>
          </div>

          <div className="h-[195px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={xray.powerCurveSeries}
                margin={{ top: 10, right: 16, left: -18, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E9DF" />
                <XAxis
                  dataKey="phase"
                  tick={{ fontSize: 11, fill: '#5A665C', fontWeight: 600 }}
                  axisLine={{ stroke: '#D5DDD0' }}
                />
                <YAxis
                  domain={[25, 100]}
                  tick={{ fontSize: 10, fill: '#8A978C' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 14,
                    border: '1px solid #E1E5DC',
                    fontSize: 12,
                  }}
                  formatter={(value: unknown, name: unknown) => [
                    `${value}점`,
                    String(name) === 'ally' ? '우리 조합 파워' : '상대 조합 파워',
                  ]}
                  labelFormatter={(label, payload) => {
                    const win = payload?.[0]?.payload?.window;
                    return win ? `${label} (${win})` : String(label);
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="ally"
                  stroke="#65A30D"
                  strokeWidth={3}
                  dot={{ r: 5, fill: '#65A30D', strokeWidth: 2, stroke: '#fff' }}
                />
                {xray.enemy && (
                  <Line
                    type="monotone"
                    dataKey="enemy"
                    stroke="#E11D48"
                    strokeWidth={2.5}
                    strokeDasharray="5 4"
                    dot={{ r: 4, fill: '#E11D48', strokeWidth: 2, stroke: '#fff' }}
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Power Curve vs Actual Gold Diff Strip */}
          <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#E1E5DC]">
            <div className="bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl px-3 py-2">
              <p className="text-[10px] text-[#5A665C]">실제 14~15분 팀 골드차</p>
              <p
                className={`text-sm font-mono font-extrabold tabular-nums ${
                  actualPhaseGold.g14 >= 0 ? 'text-[#3F6212]' : 'text-[#BE123C]'
                }`}
              >
                {formatSigned(actualPhaseGold.g14)}G
              </p>
            </div>
            <div className="bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl px-3 py-2">
              <p className="text-[10px] text-[#5A665C]">실제 25분 시점 골드차</p>
              <p
                className={`text-sm font-mono font-extrabold tabular-nums ${
                  actualPhaseGold.g25 === null
                    ? 'text-[#8A978C]'
                    : actualPhaseGold.g25 >= 0
                      ? 'text-[#3F6212]'
                      : 'text-[#BE123C]'
                }`}
              >
                {actualPhaseGold.g25 !== null ? `${formatSigned(actualPhaseGold.g25)}G` : '25분 전 종료'}
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* =================================================================== */}
      {/* 3. WIN CONDITION PLAYBOOK (했어야만 한 플레이 vs 실제 경기)           */}
      {/* =================================================================== */}
      {hasV2Story && analysis && (
        <section className="rp-card p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-[#4D7C0F]" />
              <h3 className="text-sm sm:text-base font-extrabold text-[#121A14]">
                이 조합으로 했어야만 한 플레이 vs 실제 경기 대조
              </h3>
            </div>
            <span className="text-[11px] font-mono text-[#5A665C]">
              WIN CONDITION PLAYBOOK
            </span>
          </div>

          {analysis.actualVsPlanReview && (
            <p className="text-xs text-[#2B372E] bg-[#ECFCCB]/50 border border-[#BEF264] rounded-2xl px-4 py-3 leading-relaxed">
              <strong className="text-[#3F6212]">총평 (플랜 vs 실제): </strong>
              {analysis.actualVsPlanReview}
            </p>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Must-Do (3 items) */}
            <div className="lg:col-span-7 space-y-2.5">
              <p className="text-xs font-bold text-[#3F6212] flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5" />
                반드시 했어야만 한 플레이 (Must-Do)
              </p>
              {(analysis.mustDoPlays || []).map((item, idx) => {
                const badge = executionBadge(item.executionStatus);
                const BadgeIcon = badge.Icon;
                return (
                  <div
                    key={`mustdo-${idx}`}
                    className="bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl p-3.5 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-[#121A14]">
                        <span className="font-mono text-[#4D7C0F] mr-1.5">0{idx + 1}</span>
                        {item.title}
                      </p>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-full border shrink-0 ${badge.cls}`}
                      >
                        <BadgeIcon className="w-3 h-3" />
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-xs text-[#3C4A3F] leading-relaxed">{item.detail}</p>
                    <p className="text-[11px] text-[#5A665C] pt-1 border-t border-[#E1E5DC]/80">
                      <strong className="text-[#121A14]">실제 경기: </strong>
                      {item.actualEvidence}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Must-Avoid (2 items) */}
            <div className="lg:col-span-5 space-y-2.5">
              <p className="text-xs font-bold text-[#BE123C] flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5" />
                절대 피했어야 할 플레이 (Must-Avoid)
              </p>
              {(analysis.mustAvoidPlays || []).map((item, idx) => {
                const badge = executionBadge(item.executionStatus);
                const BadgeIcon = badge.Icon;
                return (
                  <div
                    key={`avoid-${idx}`}
                    className="bg-rose-50/45 border border-rose-200/80 rounded-2xl p-3.5 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-[#121A14]">{item.title}</p>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-full border shrink-0 ${badge.cls}`}
                      >
                        <BadgeIcon className="w-3 h-3" />
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-xs text-[#3C4A3F] leading-relaxed">{item.detail}</p>
                    <p className="text-[11px] text-[#5A665C] pt-1 border-t border-rose-200/60">
                      <strong className="text-[#BE123C]">실제 경기: </strong>
                      {item.actualEvidence}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Early 1~14m Game Plan Mini Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 pt-2 border-t border-[#E1E5DC]">
            <div className="bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl p-3.5 space-y-1">
              <p className="text-[11px] font-bold text-[#3F6212]">정글 첫 동선 설계</p>
              <p className="text-xs text-[#2B372E] leading-relaxed">{analysis.junglePathingPlan}</p>
            </div>
            <div className="bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl p-3.5 space-y-1">
              <p className="text-[11px] font-bold text-[#3F6212]">강사이드 투자 목표</p>
              <p className="text-xs text-[#2B372E] leading-relaxed">{analysis.strongSideTarget}</p>
            </div>
            <div className="bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl p-3.5 space-y-1">
              <p className="text-[11px] font-bold text-[#5A665C]">약사이드 생존 플랜</p>
              <p className="text-xs text-[#2B372E] leading-relaxed">
                {analysis.weakSideSurvivalPlan}
              </p>
            </div>
            <div className="bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl p-3.5 space-y-1">
              <p className="text-[11px] font-bold text-[#121A14]">첫 용(5분) vs 첫 유충(6분)</p>
              <p className="text-xs text-[#2B372E] leading-relaxed">
                {analysis.firstObjectivePlan}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* =================================================================== */}
      {/* 4. WHAT-IF ALTERNATIVE PICKS (더 좋았을 법한 조합 추천)              */}
      {/* =================================================================== */}
      {hasV2Story && analysis && (analysis.whatIfAlternatives?.length || 0) > 0 && (
        <section className="rp-card p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#4D7C0F]" />
              <h3 className="text-sm sm:text-base font-extrabold text-[#121A14]">
                더 좋았을 법한 조합 (What-If 대안 픽 시뮬레이션)
              </h3>
            </div>
            <span className="text-[11px] font-mono text-[#5A665C]">
              팀원 실제 챔피언 풀 &amp; 상대 조합 기준
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {(analysis.whatIfAlternatives || []).map((alt, idx) => (
              <div
                key={`whatif-${alt.role}-${idx}`}
                className="bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl p-4 flex flex-col justify-between space-y-3"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 text-[10px] font-mono font-bold rounded-full bg-[#132118] text-[#84CC16]">
                      {ROLE_LABELS[alt.role]} 교체안 #{idx + 1}
                    </span>
                    <span className="text-[10px] font-mono text-[#5A665C]">BEFORE → AFTER</span>
                  </div>

                  {/* Before -> After Avatar Swap */}
                  <div className="flex items-center justify-center gap-3 py-2 bg-white rounded-2xl border border-[#E1E5DC]">
                    <div className="flex flex-col items-center gap-1">
                      <ChampionAvatar
                        championName={alt.originalChampion}
                        ddragonVersion={ddragonVersion}
                        size="md"
                        tone="neutral"
                        className="opacity-70"
                      />
                      <span className="text-[10px] font-medium text-[#5A665C]">
                        {alt.originalChampion}
                      </span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#4D7C0F]" />
                    <div className="flex flex-col items-center gap-1">
                      <ChampionAvatar
                        championName={alt.suggestedChampion}
                        ddragonVersion={ddragonVersion}
                        size="md"
                        tone="ally"
                      />
                      <span className="text-[11px] font-extrabold text-[#3F6212]">
                        {alt.suggestedChampion}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-[#2B372E] leading-relaxed">{alt.reason}</p>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-[#E1E5DC]">
                  <p className="text-[11px] font-bold text-[#3F6212]">
                    기대 효과: <span className="font-medium text-[#121A14]">{alt.impactSummary}</span>
                  </p>
                  {alt.rosterFitNote && (
                    <p className="text-[11px] text-[#5A665C] bg-[#ECFCCB]/60 rounded-xl px-2.5 py-1">
                      팀원 풀 적합도: {alt.rosterFitNote}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Key Synergy Pairs */}
          {analysis.synergyPairs && analysis.synergyPairs.length > 0 && (
            <div className="pt-3 border-t border-[#E1E5DC] grid grid-cols-1 md:grid-cols-2 gap-3">
              {analysis.synergyPairs.map((sp, i) => (
                <div
                  key={`syn-${i}`}
                  className="bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl px-3.5 py-2.5 flex items-center gap-3"
                >
                  <div className="flex -space-x-2 shrink-0">
                    {sp.champions.slice(0, 3).map((ch, ci) => (
                      <ChampionAvatar
                        key={`syn-c-${ci}`}
                        championName={ch}
                        ddragonVersion={ddragonVersion}
                        size="sm"
                        tone="ally"
                      />
                    ))}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#121A14]">{sp.pairLabel}</p>
                    <p className="text-[11px] text-[#5A665C] leading-snug">{sp.note}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* =================================================================== */}
      {/* 5. 5v5 LANE MATCHUP & ARCHETYPE TABLE (Upgraded with AI Tips)       */}
      {/* =================================================================== */}
      <section className="rp-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E1E5DC] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Swords className="w-4 h-4 text-[#4D7C0F]" />
            <h3 className="text-sm font-bold text-[#121A14]">
              포지션별 5:5 매치업 · 상성 &amp; 실제 라인전 결과
            </h3>
          </div>
          <span className="text-xs font-mono text-[#5A665C]">
            15분 골드차(GD@15) · CS차(CSD@15) 기준
          </span>
        </div>
        <div className="divide-y divide-[#E1E5DC]">
          {roleScorecards.map(({ player, enemy, tip, scorecard }) => {
            const enemyArch = enemy
              ? resolveChampionArchetype(enemy.championName, enemy.role)
              : null;

            // Compare theoretical advantage vs actual GD@15
            let outcomeTag: { text: string; cls: string } | null = null;
            if (tip) {
              if (tip.advantage === 'ally' && player.goldDiff15 <= -300) {
                outcomeTag = {
                  text: '우세 구도 미활용',
                  cls: 'bg-[#FFE4E6] text-[#BE123C] border-[#FECDD3]',
                };
              } else if (tip.advantage === 'enemy' && player.goldDiff15 >= 0) {
                outcomeTag = {
                  text: '불리 구도 선전',
                  cls: 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]',
                };
              }
            }

            return (
              <div
                key={player.role}
                className="px-5 py-3.5 space-y-2 hover:bg-[#F7F8F5] transition-colors"
              >
                <div className="grid grid-cols-1 md:grid-cols-12 items-center gap-3">
                  <div className="md:col-span-4 flex items-center gap-3">
                    <span className="w-10 text-xs font-mono font-bold text-[#4D7C0F]">
                      {ROLE_LABELS[player.role]}
                    </span>
                    <ChampionAvatar
                      championName={player.championName}
                      ddragonVersion={ddragonVersion}
                      size="md"
                      tone="ally"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#121A14] truncate">
                        {player.displayName}{' '}
                        <span className="text-[#5A665C] font-normal">
                          ({player.championName})
                        </span>
                      </p>
                      <div className="flex flex-wrap items-center gap-1 mt-0.5">
                        {scorecard.archetype && (
                          <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-[#ECFCCB] text-[#3F6212]">
                            {scorecard.archetype.shortTag}
                          </span>
                        )}
                        {tip && (
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${
                              tip.advantage === 'ally'
                                ? 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]'
                                : tip.advantage === 'enemy'
                                  ? 'bg-[#FFE4E6] text-[#BE123C] border-[#FECDD3]'
                                  : 'bg-[#F7F8F5] text-[#5A665C] border-[#E1E5DC]'
                            }`}
                          >
                            {tip.advantageLabel}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="md:col-span-4 flex flex-col items-center justify-center gap-1">
                    <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                      <span
                        className={
                          player.goldDiff15 >= 0
                            ? 'text-[#3F6212] font-bold'
                            : 'text-[#BE123C] font-bold'
                        }
                      >
                        GD@15 {formatSigned(player.goldDiff15)}G
                      </span>
                      <span className="text-[#C8D0BF]">|</span>
                      <span
                        className={
                          player.csDiff15 >= 0
                            ? 'text-[#3F6212] font-semibold'
                            : 'text-[#BE123C] font-semibold'
                        }
                      >
                        CS@15 {formatSigned(player.csDiff15)}
                      </span>
                    </div>
                    {outcomeTag && (
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${outcomeTag.cls}`}
                      >
                        {outcomeTag.text}
                      </span>
                    )}
                  </div>

                  <div className="md:col-span-4 flex items-center md:justify-end gap-3">
                    {enemy ? (
                      <>
                        <div className="min-w-0 md:text-right">
                          <p className="text-xs font-bold text-[#121A14] truncate">
                            {enemy.championName}{' '}
                            <span className="text-[11px] font-mono text-[#5A665C]">
                              ({enemy.kills}/{enemy.deaths}/{enemy.assists})
                            </span>
                          </p>
                          {enemyArch && (
                            <span className="inline-block mt-0.5 px-2 py-0.5 text-[10px] font-semibold rounded-full bg-[#FFE4E6] text-[#BE123C]">
                              {enemyArch.shortTag}
                            </span>
                          )}
                        </div>
                        <ChampionAvatar
                          championName={enemy.championName}
                          ddragonVersion={ddragonVersion}
                          size="md"
                          tone="enemy"
                        />
                      </>
                    ) : (
                      <span className="text-xs text-[#8A978C]">상대 정보 없음</span>
                    )}
                  </div>
                </div>

                {tip?.earlyTip && (
                  <p className="text-[11px] text-[#3C4A3F] bg-[#F7F8F5] border border-[#E1E5DC]/80 rounded-xl px-3 py-1.5 leading-relaxed">
                    <strong className="text-[#4D7C0F] mr-1">운영 포인트:</strong>
                    {tip.earlyTip}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
