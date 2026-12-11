import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Crosshair,
  Eye,
  EyeOff,
  FileJson,
  Loader2,
  Plus,
  RotateCcw,
  ShieldAlert,
  Skull,
  Target,
} from 'lucide-react';
import { api, IS_STATIC_MODE } from '../lib/api';
import { formatKstDateTime } from '../lib/dateFormat';
import { createBuiltInSimulationTimeline } from '../lib/vision/mockSimulationData';
import { buildParticipantsMetaFromMatch } from '../lib/vision/storyVisionBridge';
import {
  buildVisionDatasetFromAnalyzedMatch,
  formatClock,
  parseRiotTimelineToVisionDataset,
} from '../lib/vision/visionAnalyzer';
import type {
  RiotMatchTimelineRaw,
  VisionAnalysisDataset,
  VisionDeathEvent,
  VisionIntentId,
  VisionPerspectiveMode,
  VisionSide,
} from '../lib/vision/visionTypes';
import { VISION_INTENT_GUIDES } from '../lib/vision/visionZones';
import type {
  AnalyzedMatch,
  DifficultyLevel,
  MetricKey,
  RosterMember,
} from '../types/analytics';
import { VisionJsonModal } from './vision/VisionJsonModal';
import { VisionRiftMinimap } from './vision/VisionRiftMinimap';
import { VisionTimelineScrubber } from './vision/VisionTimelineScrubber';

interface VisionIntentStudioViewProps {
  matches: AnalyzedMatch[];
  roster?: RosterMember[];
  ddragonVersion?: string;
  initialMatchId?: string | null;
  initialTimeSec?: number | null;
  onOpenReplay?: (matchId: string) => void;
  onAddTeamAction?: (payload: {
    metricKey: MetricKey;
    difficulty: DifficultyLevel;
    title: string;
    currentValue: string;
    goalValue: string;
    howToExecute: string;
  }) => Promise<void>;
}

const DEFAULT_ACTIVE_INTENTS = new Set<VisionIntentId>(['border', 'preview']);

export const VisionIntentStudioView: React.FC<VisionIntentStudioViewProps> = ({
  matches,
  roster,
  ddragonVersion,
  initialMatchId,
  initialTimeSec,
  onOpenReplay,
  onAddTeamAction,
}) => {
  const simulationRaw = useMemo(() => createBuiltInSimulationTimeline(), []);

  const [sourceChoice, setSourceChoice] = useState<'simulation' | 'json' | 'synced'>('simulation');
  const [selectedSyncedMatchId, setSelectedSyncedMatchId] = useState<string>('');
  const [rawTimeline, setRawTimeline] = useState<RiotMatchTimelineRaw | null>(simulationRaw);
  const [syncedFallbackMatch, setSyncedFallbackMatch] = useState<AnalyzedMatch | null>(null);
  const [syncedNotice, setSyncedNotice] = useState<string | undefined>(undefined);
  const [loadingSynced, setLoadingSynced] = useState(false);

  const [perspectiveSide, setPerspectiveSide] = useState<VisionSide>('BLUE');
  const [visionPerspective, setVisionPerspective] = useState<VisionPerspectiveMode>('both');
  const [activeIntents, setActiveIntents] = useState<Set<VisionIntentId>>(
    () => new Set(DEFAULT_ACTIVE_INTENTS)
  );
  const [currentTimeSec, setCurrentTimeSec] = useState<number>(1030); // Starts right at 17:10 (T-30s of key scene #1)
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 2 | 4>(2);
  const [activeRewindDeathId, setActiveRewindDeathId] = useState<string | null>(null);
  const [feedScope, setFeedScope] = useState<'window' | 'all'>('window');
  const [jsonModalOpen, setJsonModalOpen] = useState(false);
  const [addedRoleAction, setAddedRoleAction] = useState<Record<string, boolean>>({});

  // Compute complete VisionAnalysisDataset whenever source or BLUE/RED side changes
  const dataset: VisionAnalysisDataset = useMemo(() => {
    if (sourceChoice === 'synced' && syncedFallbackMatch && !rawTimeline) {
      return buildVisionDatasetFromAnalyzedMatch(
        syncedFallbackMatch,
        perspectiveSide,
        syncedNotice
      );
    }
    const targetRaw = rawTimeline ?? simulationRaw;
    if (sourceChoice === 'simulation') {
      return parseRiotTimelineToVisionDataset(targetRaw, {
        perspectiveSide,
        mode: 'simulation',
        title: '26분 역전패 시뮬레이션 · 초반 +2,800G 리드 → 15분 이후 시야 붕괴',
        subtitle: `${perspectiveSide === 'BLUE' ? '블루 진영' : '레드 진영'} 시점 · 17:40 사이드 데스 & 22:15 바론 둥지 안쪽 와딩 재현`,
        matchId: 'KR_SIM_26M_VISION_THROW',
      });
    }
    if (sourceChoice === 'synced' && syncedFallbackMatch) {
      return parseRiotTimelineToVisionDataset(targetRaw, {
        perspectiveSide,
        mode: 'synced_full',
        title: `팀 동기화 경기 정밀 복기 · ${syncedFallbackMatch.matchId} (${syncedFallbackMatch.win ? '승리' : '패배'})`,
        subtitle: `${syncedFallbackMatch.compTag} · Riot Match-V5 전체 타임라인 기반`,
        matchId: syncedFallbackMatch.matchId,
        participantsMeta: buildParticipantsMetaFromMatch(syncedFallbackMatch, targetRaw, roster),
        notice: syncedNotice,
      });
    }
    return parseRiotTimelineToVisionDataset(targetRaw, {
      perspectiveSide,
      mode: 'json_paste',
      title: `Riot Match-V5 Timeline 분석 (${targetRaw.metadata?.matchId || '사용자 JSON'})`,
      matchId: targetRaw.metadata?.matchId,
    });
  }, [sourceChoice, rawTimeline, syncedFallbackMatch, syncedNotice, perspectiveSide, simulationRaw, roster]);

  // Smooth playback loop (requestAnimationFrame)
  const lastTickRef = useRef<number | null>(null);
  useEffect(() => {
    if (!isPlaying) {
      lastTickRef.current = null;
      return;
    }
    let rafId = 0;
    const step = (now: number) => {
      if (lastTickRef.current !== null) {
        const dtSec = (now - lastTickRef.current) / 1000;
        const advance = dtSec * playbackSpeed * 6; // 1x = 6 game-sec/real-sec for snappy tactical review
        setCurrentTimeSec((prev) => {
          const next = prev + advance;
          if (next >= dataset.sourceMeta.durationSec) {
            setIsPlaying(false);
            return dataset.sourceMeta.durationSec;
          }
          return next;
        });
      }
      lastTickRef.current = now;
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, playbackSpeed, dataset.sourceMeta.durationSec]);

  const handleToggleIntent = (id: VisionIntentId) => {
    setActiveIntents((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSwitchToSimulation = () => {
    setIsPlaying(false);
    setSourceChoice('simulation');
    setSelectedSyncedMatchId('');
    setSyncedFallbackMatch(null);
    setSyncedNotice(undefined);
    setRawTimeline(simulationRaw);
    setPerspectiveSide('BLUE');
    setActiveRewindDeathId(null);
    setCurrentTimeSec(1030);
  };

  const handleSelectSyncedMatch = useCallback(
    async (matchId: string, seekOverrideSec?: number | null) => {
      if (!matchId) {
        handleSwitchToSimulation();
        return;
      }
      const found = matches.find((m) => m.matchId === matchId);
      if (!found) return;

      setIsPlaying(false);
      setSelectedSyncedMatchId(matchId);
      setSourceChoice('synced');
      setSyncedFallbackMatch(found);
      setPerspectiveSide(found.ourTeamId === 200 ? 'RED' : 'BLUE');
      setActiveRewindDeathId(null);
      setLoadingSynced(true);

      try {
        const res = await api.getMatchVisionTimeline(matchId);
        if (res.available && res.timeline) {
          setRawTimeline(res.timeline as RiotMatchTimelineRaw);
          setSyncedNotice(
            res.cached
              ? 'SQLite 캐시에 보관된 Riot Match-V5 전체 타임라인으로 정밀 분석 중입니다.'
              : 'Riot Match-V5 전체 타임라인을 새로 불러와 캐시에 저장했습니다.'
          );
        } else {
          setRawTimeline(null);
          setSyncedNotice(res.reason);
        }
      } catch {
        setRawTimeline(null);
        setSyncedNotice(
          'Riot Timeline API 조회에 실패해 저장된 경기 요약 데이터(데스·오브젝트 주변 와드)로 복기합니다.'
        );
      } finally {
        setLoadingSynced(false);
        const targetSec =
          typeof seekOverrideSec === 'number' && Number.isFinite(seekOverrideSec)
            ? Math.max(0, Math.min(found.gameDurationSec, seekOverrideSec))
            : Math.min(found.gameDurationSec, 900);
        setCurrentTimeSec(targetSec);
      }
    },
    [matches]
  );

  // Auto-load synced match & seek timestamp when navigated via deep-link from Replay Story Player
  const lastDeepLinkKeyRef = useRef<string>('');
  useEffect(() => {
    if (!initialMatchId || matches.length === 0) return;
    const key = `${initialMatchId}:${initialTimeSec ?? ''}`;
    if (lastDeepLinkKeyRef.current === key) return;
    const exists = matches.some((m) => m.matchId === initialMatchId);
    if (!exists) return;
    lastDeepLinkKeyRef.current = key;
    void handleSelectSyncedMatch(initialMatchId, initialTimeSec ?? null);
  }, [initialMatchId, initialTimeSec, matches, handleSelectSyncedMatch]);

  const handleApplyPastedJson = (parsed: RiotMatchTimelineRaw, side: VisionSide) => {
    setIsPlaying(false);
    setSourceChoice('json');
    setSelectedSyncedMatchId('');
    setSyncedFallbackMatch(null);
    setSyncedNotice(undefined);
    setRawTimeline(parsed);
    setPerspectiveSide(side);
    setActiveRewindDeathId(null);
    setCurrentTimeSec(900);
  };

  const handleRewindToDeath = useCallback((death: VisionDeathEvent) => {
    setIsPlaying(false);
    setActiveRewindDeathId(death.id);
    setCurrentTimeSec(death.rewind.rewindSec);
  }, []);

  const handleSeek = useCallback((sec: number) => {
    setActiveRewindDeathId(null);
    setCurrentTimeSec(sec);
  }, []);

  const activeRewindDeath = useMemo(
    () => (activeRewindDeathId ? dataset.deaths.find((d) => d.id === activeRewindDeathId) ?? null : null),
    [dataset.deaths, activeRewindDeathId]
  );

  // Post-Phase-Shift Blind Spot check at current playback time (strictly AFTER Phase Shift!)
  const activeBlindSpot = useMemo(() => {
    if (currentTimeSec < dataset.phaseShift.timestampSec) return null;
    return (
      dataset.blindSpots.find(
        (bs) => currentTimeSec >= bs.startSec && currentTimeSec <= bs.endSec
      ) ?? null
    );
  }, [dataset.blindSpots, dataset.phaseShift.timestampSec, currentTimeSec]);

  // Filtered timeline feed items
  const visibleFeedItems = useMemo(() => {
    if (feedScope === 'all') return dataset.feedItems;
    return dataset.feedItems.filter(
      (item) => item.timestampSec >= currentTimeSec - 75 && item.timestampSec <= currentTimeSec + 45
    );
  }, [dataset.feedItems, feedScope, currentTimeSec]);

  const handleRegisterRoleAction = async (roleGroup: string, title: string, basis: string, detail: string) => {
    if (!onAddTeamAction) return;
    await onAddTeamAction({
      metricKey: roleGroup === 'JUG' ? 'objective_vision_60s' : 'vision_habits',
      difficulty: 'medium',
      title: `[시야 의도 · ${roleGroup}] ${title}`,
      currentValue: basis,
      goalValue: '15분 이후 시야 의도 70%+',
      howToExecute: detail,
    });
    setAddedRoleAction((prev) => ({ ...prev, [roleGroup]: true }));
  };

  const phaseShift = dataset.phaseShift;
  const scores = dataset.intentScores;

  return (
    <div className="rounded-3xl bg-[#0B140E] border border-[#22382A] text-[#F2F7F3] p-4 sm:p-6 lg:p-7 space-y-8 shadow-2xl">
      {/* ===================================================================== */}
      {/* SECTION 1. 요약 진단 헤더 (Executive Summary)                           */}
      {/* ===================================================================== */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#22382A]">
          <div className="space-y-1.5 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#9EB3A4] font-mono tabular-nums">
              <span className="text-[#84CC16] font-semibold">15분 전환점 (Phase Shift)</span>
              <span aria-hidden="true">·</span>
              <span>{phaseShift.triggerLabel}</span>
              {dataset.sourceMeta.filteredOutWardCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    망원형/함정 {dataset.sourceMeta.filteredOutWardCount}개 별도 필터링
                  </span>
                </>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#F2F7F3]">
              {dataset.sourceMeta.title}
            </h2>
            <p className="text-xs sm:text-sm text-[#9EB3A4] leading-relaxed">
              15분 전 시야는 <strong className="text-[#E4EFE7]">갱킹 방어용 점(Dot)</strong>이지만,
              15분 이후 시야는 <strong className="text-[#BEF264]">다음 1분 뒤 팀 행동의 허가증(Line &amp; Zone)</strong>으로 전환되어야 합니다.
            </p>
          </div>

          {/* Source Switcher & Riot JSON Paste Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSwitchToSimulation}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sourceChoice === 'simulation'
                  ? 'bg-[#84CC16] text-[#0B140E] border-[#84CC16] font-bold'
                  : 'bg-[#132118] text-[#CBD8CF] border-[#263D2E] hover:border-[#84CC16]/60'
              }`}
            >
              26분 시뮬레이션 목업
            </button>

            {matches.length > 0 && (
              <div className="relative inline-flex items-center">
                <select
                  aria-label="동기화된 팀 경기 선택"
                  value={selectedSyncedMatchId}
                  onChange={(e) => void handleSelectSyncedMatch(e.target.value)}
                  className={`px-3 py-2 rounded-lg text-xs font-medium border bg-[#132118] text-[#F2F7F3] focus:outline-none focus:border-[#84CC16] max-w-[230px] cursor-pointer ${
                    sourceChoice === 'synced' ? 'border-[#84CC16]' : 'border-[#263D2E]'
                  }`}
                >
                  <option value="">팀 동기화 경기 불러오기 ({matches.length}판)</option>
                  {matches.slice(0, 25).map((m) => (
                    <option key={m.matchId} value={m.matchId}>
                      {m.win ? '[승]' : '[패]'} {formatKstDateTime(m.gameCreation)} · 15분{' '}
                      {m.goldDiff15 >= 0 ? '+' : ''}
                      {m.goldDiff15}G
                    </option>
                  ))}
                </select>
                {loadingSynced && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#84CC16] ml-2 shrink-0" />
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setJsonModalOpen(true)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sourceChoice === 'json'
                  ? 'bg-[#84CC16] text-[#0B140E] border-[#84CC16]'
                  : 'bg-[#1A2B20] text-[#E4EFE7] border-[#304D3B] hover:border-[#84CC16]'
              }`}
            >
              <FileJson className="w-3.5 h-3.5 shrink-0" />
              <span>Riot Timeline JSON 붙여넣기</span>
            </button>

            {sourceChoice === 'synced' && selectedSyncedMatchId && onOpenReplay && (
              <button
                type="button"
                onClick={() => onOpenReplay(selectedSyncedMatchId)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold border bg-[#1A2B20] text-[#BEF264] border-[#84CC16]/50 hover:bg-[#233A2C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5 shrink-0" />
                <span>리플레이 스토리로 보기</span>
              </button>
            )}
          </div>
        </div>

        {/* Synced Match Mode Notice (if applicable) */}
        {dataset.sourceMeta.notice && (
          <div className="px-4 py-2.5 rounded-xl bg-[#132118] border border-[#2C4736] text-xs text-[#BFD0C4] flex flex-wrap items-center justify-between gap-2">
            <span>{dataset.sourceMeta.notice}</span>
            {dataset.sourceMeta.mode === 'synced_fallback' && (
              <button
                type="button"
                onClick={() => setJsonModalOpen(true)}
                className="text-[#84CC16] hover:underline font-semibold whitespace-nowrap cursor-pointer"
              >
                원본 JSON 직접 붙여넣기 →
              </button>
            )}
          </div>
        )}

        {/* 3 Executive Summary KPI Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* KPI 1: Pre-15m vs Post-15m Flow Comparison */}
          <div className="bg-[#132118] border border-[#263D2E] rounded-2xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#9EB3A4]">
                15분 전 vs 15분 후 흐름 비교
              </p>
              <div className="flex items-baseline gap-3 pt-1 font-mono tabular-nums">
                <div>
                  <span className="text-[11px] text-[#7D9484] block">14:30 우위</span>
                  <span
                    className={`text-xl font-extrabold ${
                      phaseShift.pre15GoldDiff >= 0 ? 'text-[#84CC16]' : 'text-[#FB7185]'
                    }`}
                  >
                    {phaseShift.pre15GoldDiff >= 0 ? '+' : ''}
                    {phaseShift.pre15GoldDiff.toLocaleString()}G
                  </span>
                </div>
                <span className="text-[#4B6353] text-sm">→</span>
                <div>
                  <span className="text-[11px] text-[#7D9484] block">15분 이후 변화</span>
                  <span
                    className={`inline-flex items-center gap-0.5 text-xl font-extrabold ${
                      phaseShift.post15GoldSwing >= 0 ? 'text-[#84CC16]' : 'text-[#FB7185]'
                    }`}
                  >
                    {phaseShift.post15GoldSwing >= 0 ? (
                      <ArrowUpRight className="w-4 h-4" />
                    ) : (
                      <ArrowDownRight className="w-4 h-4" />
                    )}
                    {phaseShift.post15GoldSwing >= 0 ? '+' : ''}
                    {phaseShift.post15GoldSwing.toLocaleString()}G
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[#22382A] space-y-1.5">
              <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[#9EB3A4]">
                <span>
                  15분 전 킬 {phaseShift.pre15AllyKills}:{phaseShift.pre15EnemyKills}
                </span>
                <span>
                  15분 후 킬 {phaseShift.post15AllyKills}:{phaseShift.post15EnemyKills}
                </span>
              </div>
              <p className="text-xs text-[#D7E4DA] leading-relaxed">{phaseShift.flowVerdict}</p>
            </div>
          </div>

          {/* KPI 2: Post-15m 3 Vision Intent Achievement Gauges */}
          <div className="bg-[#132118] border border-[#263D2E] rounded-2xl p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#9EB3A4]">15분 이후 시야 의도 달성률</p>
              <span className="text-[11px] font-mono tabular-nums text-[#7D9484]">
                핵심 와드 기준
              </span>
            </div>

            <div className="space-y-3">
              {[
                {
                  id: 'border' as const,
                  label: '① 국경선 시야',
                  score: scores.border.score,
                  sub: scores.border.detail,
                  barColor: '#84CC16',
                },
                {
                  id: 'darkness' as const,
                  label: '② 어둠 시야',
                  score: scores.darkness.score,
                  sub: scores.darkness.detail,
                  barColor: '#C084FC',
                },
                {
                  id: 'preview' as const,
                  label: '③ 예고편 시야',
                  score: scores.preview.score,
                  sub: scores.preview.detail,
                  barColor: '#F59E0B',
                },
              ].map((g) => (
                <div key={g.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#E4EFE7]">{g.label}</span>
                    <span
                      className="font-mono font-extrabold tabular-nums"
                      style={{ color: g.score < 35 ? '#FB7185' : g.barColor }}
                    >
                      {g.score}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#0B140E] overflow-hidden border border-[#22382A]">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.max(4, g.score)}%`,
                        backgroundColor: g.score < 35 ? '#FB7185' : g.barColor,
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-[#7D9484] truncate">{g.sub}</p>
                </div>
              ))}
            </div>
          </div>

          {/* KPI 3: Core Loss Cause 1-Line Auto Diagnosis */}
          <div className="bg-[#132118] border border-[#263D2E] rounded-2xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#FDA4AF]">핵심 패인 한 줄 진단</p>
                <span className="text-[11px] font-mono text-[#9EB3A4]">
                  최저 의도:{' '}
                  {scores.weakestIntent === 'preview'
                    ? '예고편 시야'
                    : scores.weakestIntent === 'border'
                      ? '국경선 시야'
                      : '어둠 시야'}
                </span>
              </div>
              <p className="text-sm font-bold text-[#F2F7F3] leading-relaxed">
                {scores.headlineDiagnosis}
              </p>
            </div>

            <div className="pt-3 border-t border-[#22382A] flex flex-wrap items-center justify-between gap-2 text-xs text-[#9EB3A4]">
              <span className="font-mono tabular-nums">
                15분 이후 시야 공백기 {dataset.blindSpots.length}구간
              </span>
              {dataset.deaths.find((d) => d.isAllyDeath && d.afterPhaseShift) && (
                <button
                  type="button"
                  onClick={() => {
                    const firstCrit =
                      dataset.deaths.find(
                        (d) => d.isAllyDeath && d.afterPhaseShift && d.rewind.severity === 'critical'
                      ) ?? dataset.deaths.find((d) => d.isAllyDeath && d.afterPhaseShift);
                    if (firstCrit) handleRewindToDeath(firstCrit);
                  }}
                  className="text-xs font-bold text-[#84CC16] hover:underline whitespace-nowrap cursor-pointer"
                >
                  치명적 데스 T-30s 바로 보기 →
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* SECTION 2. 15분 이후 시야의 3가지 의도 (기준 가이드 카드)                */}
      {/* ===================================================================== */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <h3 className="text-base sm:text-lg font-extrabold text-[#F2F7F3]">
              15분 이후 시야의 3가지 핵심 의도
            </h3>
            <p className="text-xs text-[#9EB3A4]">
              카드를 클릭(토글)하면 아래 소환사의 협곡 미니맵에 해당 의도의{' '}
              <strong className="text-[#E4EFE7]">권장 설치 구역(Target Zone Polygon)</strong>이 즉시 하이라이트됩니다.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveIntents(new Set(['border', 'darkness', 'preview']))}
              className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-[#132118] hover:bg-[#1B2F22] border border-[#263D2E] text-[#CBD8CF] whitespace-nowrap cursor-pointer"
            >
              3개 구역 모두 표시
            </button>
            <button
              type="button"
              onClick={() => setActiveIntents(new Set())}
              className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-[#132118] hover:bg-[#1B2F22] border border-[#263D2E] text-[#8EA495] whitespace-nowrap cursor-pointer"
            >
              오버레이 숨기기
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {VISION_INTENT_GUIDES.map((guide) => {
            const isActive = activeIntents.has(guide.id);
            const intentScore = scores[guide.id].score;
            return (
              <button
                key={guide.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => handleToggleIntent(guide.id)}
                className={`text-left rounded-2xl p-5 border transition-all duration-200 flex flex-col justify-between gap-4 cursor-pointer ${
                  isActive
                    ? 'bg-[#16271C] shadow-lg'
                    : 'bg-[#111D15] border-[#22382A] opacity-80 hover:opacity-100 hover:border-[#345340]'
                }`}
                style={
                  isActive
                    ? {
                        borderColor: guide.accentHex,
                      }
                    : undefined
                }
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="font-mono text-xs font-extrabold tabular-nums"
                        style={{ color: guide.accentHex }}
                      >
                        {guide.number}.
                      </span>
                      <span className="text-base font-extrabold text-[#F2F7F3] truncate">
                        {guide.title}
                      </span>
                    </div>
                    <span
                      className="inline-flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap shrink-0"
                      style={{ color: isActive ? guide.accentHex : '#7D9484' }}
                    >
                      {isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>{isActive ? '맵 표시 중' : '맵에 표시'}</span>
                    </span>
                  </div>

                  <p className="text-xs font-bold" style={{ color: guide.accentHex }}>
                    “{guide.tagline}”
                  </p>
                  <p className="text-xs text-[#CBD8CF] leading-relaxed">{guide.definition}</p>
                </div>

                <div className="pt-3 border-t border-[#22382A] space-y-2 text-[11px]">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[#7D9484] shrink-0">설치 타이밍</span>
                    <span className="text-[#E4EFE7] text-right font-medium">{guide.timing}</span>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[#FDA4AF] font-semibold block">없으면 벌어지는 일</span>
                    <p className="text-[#9EB3A4] leading-relaxed">{guide.consequenceIfMissing}</p>
                  </div>
                  <div className="pt-1 flex items-center justify-between font-mono tabular-nums text-[#7D9484]">
                    <span>현재 경기 달성률</span>
                    <span
                      className="font-bold"
                      style={{ color: intentScore < 35 ? '#FB7185' : guide.accentHex }}
                    >
                      {intentScore}%
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* ===================================================================== */}
      {/* SECTION 3. 인터랙티브 시야 복기 스튜디오 (60:40 + Bottom Scrubber)      */}
      {/* ===================================================================== */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div className="space-y-0.5">
            <h3 className="text-base sm:text-lg font-extrabold text-[#F2F7F3]">
              인터랙티브 시야 복기 스튜디오
            </h3>
            <p className="text-xs text-[#9EB3A4]">
              미니맵이나 하단 타임라인의 <strong className="text-[#FDA4AF]">데스 마커를 클릭</strong>하면
              데스 순간이 아닌 <strong className="text-[#FDE047]">30초 전(T-30s) 스냅샷</strong>으로 즉시 역추적합니다.
            </p>
          </div>
        </div>

        {/* 60% Left Minimap + 40% Right Live Event & Auto-Coaching Feed */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Left 60% (7 cols) */}
          <div className="lg:col-span-7">
            <VisionRiftMinimap
              dataset={dataset}
              currentTimeSec={currentTimeSec}
              perspectiveSide={perspectiveSide}
              visionPerspective={visionPerspective}
              onChangeVisionPerspective={setVisionPerspective}
              activeIntents={activeIntents}
              activeRewindDeath={activeRewindDeath}
              ddragonVersion={ddragonVersion}
              onClickDeath={handleRewindToDeath}
              onToggleSide={(nextSide) => {
                setPerspectiveSide(nextSide);
                setActiveRewindDeathId(null);
              }}
              onClearRewind={() => setActiveRewindDeathId(null)}
            />
          </div>

          {/* Right 40% (5 cols) — Timeline-Synced Event & Rule-Based Auto-Coaching Feed */}
          <div className="lg:col-span-5 flex flex-col bg-[#132118] border border-[#263D2E] rounded-2xl overflow-hidden max-h-[680px]">
            <div className="px-4 py-3 border-b border-[#263D2E] bg-[#101C14] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Crosshair className="w-4 h-4 text-[#84CC16] shrink-0" />
                <span className="text-xs font-bold text-[#F2F7F3] truncate">
                  타임라인 연동 이벤트 · 자동 코칭 피드
                </span>
              </div>
              <div className="inline-flex p-0.5 rounded-lg bg-[#0B140E] border border-[#263D2E] shrink-0">
                <button
                  type="button"
                  onClick={() => setFeedScope('window')}
                  className={`px-2 py-1 text-[11px] font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                    feedScope === 'window' ? 'bg-[#263D2E] text-[#84CC16]' : 'text-[#8EA495]'
                  }`}
                >
                  현재 구간
                </button>
                <button
                  type="button"
                  onClick={() => setFeedScope('all')}
                  className={`px-2 py-1 text-[11px] font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                    feedScope === 'all' ? 'bg-[#263D2E] text-[#84CC16]' : 'text-[#8EA495]'
                  }`}
                >
                  전체 ({dataset.feedItems.length})
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {/* Special Panel 1: T-30s Rewind Death Snapshot Analysis */}
              {activeRewindDeath && (
                <div className="rounded-xl bg-[#221018] border border-[#FB7185]/55 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <span className="text-[11px] font-mono font-bold text-[#FDA4AF]">
                        T-30s 역추적 스냅샷 · {formatClock(activeRewindDeath.rewind.rewindSec)} 시점
                      </span>
                      <h4 className="text-sm font-extrabold text-[#FFE4E6]">
                        {formatClock(activeRewindDeath.timestampSec)} {activeRewindDeath.victimLabel} 데스 원인
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveRewindDeathId(null)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#361522] hover:bg-[#491B2D] text-[11px] font-semibold text-[#FFE4E6] shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>닫기</span>
                    </button>
                  </div>

                  {/* 4-Metric T-30s Snapshot Telemetry Grid */}
                  <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums pt-1">
                    <div className="rounded-lg bg-[#160A0F] border border-[#471D2B] px-3 py-2">
                      <span className="text-[10px] text-[#C899A7] block">30초 전 활성 와드</span>
                      <span className="text-sm font-extrabold text-[#FFE4E6]">
                        아군 {activeRewindDeath.rewind.activeAllyCoreWards} / 적{' '}
                        {activeRewindDeath.rewind.activeEnemyCoreWards}
                      </span>
                    </div>
                    <div className="rounded-lg bg-[#160A0F] border border-[#471D2B] px-3 py-2">
                      <span className="text-[10px] text-[#C899A7] block">최단 아군 거리</span>
                      <span className="text-sm font-extrabold text-[#FDE047]">
                        {activeRewindDeath.rewind.nearestAllyDistance !== null
                          ? `${activeRewindDeath.rewind.nearestAllyDistance.toLocaleString()}`
                          : '-'}
                      </span>
                    </div>
                    <div className="rounded-lg bg-[#160A0F] border border-[#471D2B] px-3 py-2">
                      <span className="text-[10px] text-[#C899A7] block">국경선 시야</span>
                      <span
                        className={`text-xs font-bold ${
                          activeRewindDeath.rewind.hasBorderVision ? 'text-[#84CC16]' : 'text-[#FB7185]'
                        }`}
                      >
                        {activeRewindDeath.rewind.hasBorderVision
                          ? `확보 (${activeRewindDeath.rewind.borderWardCount}개)`
                          : '미확보 (0개)'}
                      </span>
                    </div>
                    <div className="rounded-lg bg-[#160A0F] border border-[#471D2B] px-3 py-2">
                      <span className="text-[10px] text-[#C899A7] block">예고편 시야</span>
                      <span
                        className={`text-xs font-bold ${
                          activeRewindDeath.rewind.hasPreviewVision ? 'text-[#F59E0B]' : 'text-[#FB7185]'
                        }`}
                      >
                        {activeRewindDeath.rewind.hasPreviewVision
                          ? `확보 (${activeRewindDeath.rewind.previewWardCount}개)`
                          : '미확보 (0개)'}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-[#FFE4E6] leading-relaxed">
                    {activeRewindDeath.rewind.coachingDiagnosis}
                  </p>
                </div>
              )}

              {/* Special Panel 2: Blind Spot Alert (Strictly Activated AFTER Phase Shift) */}
              {activeBlindSpot && (
                <div className="rounded-xl bg-[#261D0D] border border-[#F59E0B]/50 px-3.5 py-3 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-[#FBBF24] shrink-0 mt-0.5" />
                  <div className="space-y-0.5 text-xs">
                    <p className="font-bold text-[#FEF08A]">
                      15분 이후 시야 공백기(Blind Spot) 경보
                    </p>
                    <p className="text-[#E5CFA0] leading-relaxed">
                      {activeBlindSpot.reason} — 국경선·어둠·예고편 구역에 아군 핵심 와드가 전혀 없어 사이드 압박과 오브젝트 합류가 위험합니다.
                    </p>
                  </div>
                </div>
              )}

              {/* Chronological Event & Rule-Based Coaching Cards */}
              {visibleFeedItems.length === 0 ? (
                <div className="py-12 text-center space-y-2 text-xs text-[#7D9484]">
                  <Clock className="w-5 h-5 mx-auto opacity-60" />
                  <p>현재 시간({formatClock(currentTimeSec)}) 주변에 기록된 시야·교전 이벤트가 없습니다.</p>
                  <button
                    type="button"
                    onClick={() => setFeedScope('all')}
                    className="text-[#84CC16] font-semibold hover:underline cursor-pointer"
                  >
                    전체 이벤트 목록 보기
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[#1F3427]">
                  {visibleFeedItems.map((item) => {
                    const isNear = Math.abs(item.timestampSec - currentTimeSec) <= 15;
                    const linkedDeath = item.relatedDeathId
                      ? dataset.deaths.find((d) => d.id === item.relatedDeathId)
                      : null;

                    return (
                      <div
                        key={item.id}
                        onClick={() => {
                          if (linkedDeath) {
                            handleRewindToDeath(linkedDeath);
                          } else {
                            handleSeek(item.timestampSec);
                          }
                        }}
                        className={`py-3 px-2.5 -mx-2.5 rounded-lg transition-colors cursor-pointer ${
                          isNear ? 'bg-[#1B2F22]' : 'hover:bg-[#17281D]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                          <span
                            className={`font-bold ${
                              item.tone === 'rose'
                                ? 'text-[#FDA4AF]'
                                : item.tone === 'amber'
                                  ? 'text-[#FCD34D]'
                                  : item.tone === 'violet'
                                    ? 'text-[#D8B4FE]'
                                    : item.tone === 'lime'
                                      ? 'text-[#BEF264]'
                                      : 'text-[#9EB3A4]'
                            }`}
                          >
                            {formatClock(item.timestampSec)}
                          </span>
                          <span className="text-[#7D9484]">
                            {item.antiPatternTag === 'pit_inside'
                              ? '안티패턴 · 둥지 안쪽'
                              : item.antiPatternTag === 'late_aftermath'
                                ? '안티패턴 · 뒷북 와딩'
                                : item.antiPatternTag === 'solo_no_turn'
                                  ? '안티패턴 · 턴 없는 단독'
                                  : item.intentTag === 'border'
                                    ? '국경선 시야'
                                    : item.intentTag === 'darkness'
                                      ? '어둠 시야'
                                      : item.intentTag === 'preview'
                                        ? '예고편 시야'
                                        : item.type === 'CHAMPION_KILL' && linkedDeath
                                          ? '클릭 → T-30s 역추적'
                                          : ''}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-[#F2F7F3] mt-1">{item.title}</p>
                        <p className="text-[11px] text-[#9EB3A4] leading-relaxed mt-0.5">
                          {item.detail}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bottom 100%: Dual-Layer Timeline Scrubber */}
        <VisionTimelineScrubber
          dataset={dataset}
          currentTimeSec={currentTimeSec}
          isPlaying={isPlaying}
          playbackSpeed={playbackSpeed}
          activeRewindDeathId={activeRewindDeathId}
          onSeek={handleSeek}
          onTogglePlay={() => setIsPlaying((p) => !p)}
          onChangeSpeed={setPlaybackSpeed}
          onRewindToDeath={handleRewindToDeath}
        />
      </section>

      {/* ===================================================================== */}
      {/* SECTION 4. 반복 실수 패턴 & 다음 게임 액션 아이템                        */}
      {/* ===================================================================== */}
      <section className="space-y-5 pt-2 border-t border-[#22382A]">
        <div className="space-y-1">
          <h3 className="text-base sm:text-lg font-extrabold text-[#F2F7F3]">
            반복 실수 패턴 (의도 없는 와딩) &amp; 다음 게임 실행 과제
          </h3>
          <p className="text-xs text-[#9EB3A4]">
            경기에서 적발된 3가지 의도 없는 와딩 빈도를 확인하고, 각 발생 시점을 클릭해 스튜디오에서 바로 복기하세요.
          </p>
        </div>

        {/* 3 Anti-Pattern Frequency Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {dataset.antiPatterns.map((ap) => (
            <div
              key={ap.id}
              className="bg-[#132118] border border-[#263D2E] rounded-2xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldAlert
                      className={`w-4 h-4 shrink-0 ${
                        ap.count > 0 ? 'text-[#FB7185]' : 'text-[#84CC16]'
                      }`}
                    />
                    <h4 className="text-sm font-extrabold text-[#F2F7F3]">{ap.title}</h4>
                  </div>
                  <span
                    className={`font-mono text-lg font-extrabold tabular-nums ${
                      ap.count > 0 ? 'text-[#FB7185]' : 'text-[#84CC16]'
                    }`}
                  >
                    {ap.count}회
                  </span>
                </div>
                <p className="text-xs text-[#9EB3A4] leading-relaxed">{ap.subtitle}</p>
              </div>

              <div className="pt-3 border-t border-[#22382A] space-y-1.5">
                {ap.occurrences.length === 0 ? (
                  <p className="text-xs text-[#84CC16] flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>이 경기에서는 적발되지 않았습니다.</span>
                  </p>
                ) : (
                  ap.occurrences.slice(0, 3).map((occ) => (
                    <button
                      key={occ.id}
                      type="button"
                      onClick={() => {
                        const death = occ.relatedDeathId
                          ? dataset.deaths.find((d) => d.id === occ.relatedDeathId)
                          : null;
                        if (death) {
                          handleRewindToDeath(death);
                        } else {
                          handleSeek(occ.timestampSec);
                        }
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-lg bg-[#0E1812] hover:bg-[#1B2F22] border border-[#22382A] text-[11px] text-[#D7E4DA] leading-relaxed transition-colors cursor-pointer"
                    >
                      {occ.detail}
                    </button>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Role-Specific 1-Line Next-Game Action Items */}
        <div className="bg-[#132118] border border-[#263D2E] rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-[#84CC16] shrink-0" />
              <h4 className="text-sm font-extrabold text-[#F2F7F3]">
                포지션별 다음 게임 1줄 실행 약속
              </h4>
            </div>
            <span className="text-[11px] text-[#7D9484]">
              정글 · 서포터 · 미드/사이드 라이너 즉시 적용 가이드
            </span>
          </div>

          <div className="divide-y divide-[#22382A]">
            {dataset.roleActions.map((ra) => {
              const registered = Boolean(addedRoleAction[ra.roleGroup]);
              return (
                <div
                  key={ra.roleGroup}
                  className="py-3.5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-extrabold text-[#84CC16]">{ra.roleTitle}</span>
                      <span className="text-[#4B6353]" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-bold text-[#F2F7F3]">{ra.headline}</span>
                      <span className="text-[#4B6353]" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono text-[11px] text-[#7D9484] tabular-nums">
                        {ra.metricBasis}
                      </span>
                    </div>
                    <p className="text-xs text-[#BFD0C4] leading-relaxed">{ra.actionLine}</p>
                  </div>

                  {onAddTeamAction && !IS_STATIC_MODE && (
                    <button
                      type="button"
                      disabled={registered}
                      onClick={() =>
                        void handleRegisterRoleAction(
                          ra.roleGroup,
                          ra.headline,
                          ra.metricBasis,
                          ra.actionLine
                        )
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-default ${
                        registered
                          ? 'bg-[#17281B] border-[#84CC16]/45 text-[#BEF264]'
                          : 'bg-[#1A2B20] hover:bg-[#243B2C] border-[#304D3B] text-[#E4EFE7]'
                      }`}
                    >
                      {registered ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#84CC16]" />
                          <span>팀 체크리스트 등록됨</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5 text-[#84CC16]" />
                          <span>팀 체크리스트에 추가</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Riot Match-V5 Timeline JSON Paste Modal */}
      <VisionJsonModal
        open={jsonModalOpen}
        initialSide={perspectiveSide}
        onClose={() => setJsonModalOpen(false)}
        onApplyJson={handleApplyPastedJson}
      />
    </div>
  );
};
