import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Database,
  EyeOff,
  Filter,
  GitBranch,
  HelpCircle,
  Layers,
  ShieldAlert,
  Sparkles,
  Target,
} from 'lucide-react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import {
  ARCHETYPE_CATALOG,
  getArchetypeRadarData,
  ROLE_CORE_DUTY_SUMMARY,
} from '../lib/championArchetypes';
import {
  computeTeamPillarEvidence,
  evaluateMatchFourPillars,
  EXCLUDED_NOISE_METRICS,
  WinPillarId,
} from '../lib/winPillars';
import {
  AnalyzedMatch,
  ChampionArchetypeId,
  Role,
  ROLE_LABELS,
  ROLES,
} from '../types/analytics';

interface AnalysisPrinciplesViewProps {
  matches: AnalyzedMatch[];
  onGoToLatestMatch?: () => void;
}

type QuadrantId = 'perfect' | 'ace_loss' | 'bus_ride' | 'collapse';

interface DiagnosticQuadrant {
  id: QuadrantId;
  title: string;
  badge: string;
  toneClass: string;
  borderClass: string;
  summary: string;
  howToRead: string;
  nextAction: string;
}

const DIAGNOSTIC_QUADRANTS: DiagnosticQuadrant[] = [
  {
    id: 'ace_loss',
    title: '고군분투 · 억울한 패배',
    badge: '팀 기둥 미달 × 개인 충족',
    toneClass: 'text-sky-300',
    borderClass: 'border-sky-500/40 bg-sky-500/5',
    summary:
      '내 2계층 역할은 다했으나 팀의 4대 기둥(초반·오브젝트·리스크)이 무너진 경기',
    howToRead:
      '개인 등급은 A 이상이지만 팀이 패배했다면, 개인 탓이 아니라 4대 기둥 중 어느 단계가 끊겼는지(예: 오브젝트 직전 잘림, 15분 골드 열세)를 팀 단위로 복기해야 합니다.',
    nextAction:
      '경기 리플레이 상단의 4대 기둥 카드에서 붉은색(미달) 기둥을 먼저 열어 팀 합류 타이밍을 맞추세요.',
  },
  {
    id: 'perfect',
    title: '완벽한 승리 · 이상적 싱크',
    badge: '팀 기둥 충족 × 개인 충족',
    toneClass: 'text-emerald-300',
    borderClass: 'border-emerald-500/40 bg-emerald-500/5',
    summary:
      '팀 승리 공식(4대 기둥)과 개인 역할 수행(60+40점)이 모두 맞물린 모범 경기',
    howToRead:
      '팀이 수적 우세로 오브젝트를 설계하고 한타에서 생존했으며, 각자 픽한 챔피언의 아키타입 특화 지표까지 제 몫을 다한 상태입니다.',
    nextAction:
      '이 경기의 초반 라인전 템포와 오브젝트 40초 전 합류 루틴을 팀의 표준 승리 패턴으로 고정하세요.',
  },
  {
    id: 'collapse',
    title: '연쇄 붕괴 · 최우선 교정',
    badge: '팀 기둥 미달 × 개인 미달',
    toneClass: 'text-rose-300',
    borderClass: 'border-rose-500/40 bg-rose-500/5',
    summary:
      '팀 운영과 개인 기본 의무가 동시에 무너져 스노우볼이 크게 굴러간 경기',
    howToRead:
      '딜량이나 KDA를 보기 전에, 포지션 공통 기본 의무(60점) 3가지 중 몇 개가 Guardrail에 걸렸는지부터 확인해야 합니다.',
    nextAction:
      '아키타입 특화 지표(40점)보다 "안 잘리기·시야·CS" 같은 기본 의무(60점) 1~2개만 회복하는 것을 다음 판 목표로 잡으세요.',
  },
  {
    id: 'bus_ride',
    title: '팀 운영 편승 · 보완 필요',
    badge: '팀 기둥 충족 × 개인 미달',
    toneClass: 'text-amber-300',
    borderClass: 'border-amber-500/40 bg-amber-500/5',
    summary:
      '팀 4대 기둥 덕분에 이겼지만, 본인은 기본 의무 미달 또는 Guardrail(B 상한)에 걸린 경기',
    howToRead:
      '승리에 가려져 놓치기 쉬운 구간입니다. 팀이 이겼더라도 기본 의무 2개 이상 미달로 B 상한이 발동했다면 다음 강한 상대를 만났을 때 구멍이 될 수 있습니다.',
    nextAction:
      '스코어카드에서 황금색(기본 의무) 미달 항목을 체크하고, 이긴 판에서도 기본 책임만은 놓치지 않도록 점검하세요.',
  },
];

export const AnalysisPrinciplesView: React.FC<AnalysisPrinciplesViewProps> = ({
  matches,
  onGoToLatestMatch,
}) => {
  const [selectedRole, setSelectedRole] = useState<Role>('SUP');
  const [selectedArchetypeId, setSelectedArchetypeId] =
    useState<ChampionArchetypeId>('sup_tank');
  const [expandedPillars, setExpandedPillars] = useState<Record<string, boolean>>({});
  const [expandAllPillars, setExpandAllPillars] = useState(false);
  const [highlightedPillarId, setHighlightedPillarId] =
    useState<WinPillarId | null>(null);
  const [selectedQuadrantId, setSelectedQuadrantId] =
    useState<QuadrantId>('perfect');

  const pillarEvidence = useMemo(
    () => computeTeamPillarEvidence(matches),
    [matches]
  );

  const timelinePillars = useMemo(
    () => pillarEvidence.filter((p) => p.phaseType === 'timeline'),
    [pillarEvidence]
  );
  const spanningPillar = useMemo(
    () => pillarEvidence.find((p) => p.phaseType === 'spanning'),
    [pillarEvidence]
  );

  const roleArchetypes = useMemo(
    () =>
      Object.values(ARCHETYPE_CATALOG).filter((a) => a.role === selectedRole),
    [selectedRole]
  );

  const activeArchetype = useMemo(() => {
    const found = roleArchetypes.find((a) => a.id === selectedArchetypeId);
    return found || roleArchetypes[0];
  }, [roleArchetypes, selectedArchetypeId]);

  const radarData = useMemo(
    () =>
      getArchetypeRadarData(
        selectedRole,
        activeArchetype?.id || selectedArchetypeId
      ),
    [selectedRole, activeArchetype, selectedArchetypeId]
  );

  const teamPillarMatchSummary = useMemo(() => {
    if (matches.length === 0) return { metWinRate: 0, missWinRate: 0 };
    const evals = matches.map((m) => ({
      win: m.win,
      passCount: evaluateMatchFourPillars(m).passCount,
    }));
    const met = evals.filter((e) => e.passCount >= 3);
    const miss = evals.filter((e) => e.passCount < 3);
    return {
      metWinRate:
        met.length > 0
          ? Math.round((met.filter((e) => e.win).length / met.length) * 100)
          : 0,
      missWinRate:
        miss.length > 0
          ? Math.round((miss.filter((e) => e.win).length / miss.length) * 100)
          : 0,
    };
  }, [matches]);

  const selectedQuadrant = useMemo(
    () =>
      DIAGNOSTIC_QUADRANTS.find((q) => q.id === selectedQuadrantId) ||
      DIAGNOSTIC_QUADRANTS[0],
    [selectedQuadrantId]
  );

  const wins = matches.filter((m) => m.win).length;
  const losses = matches.length - wins;
  const winRate =
    matches.length > 0 ? Math.round((wins / matches.length) * 100) : 0;

  const handleSelectRole = (role: Role) => {
    setSelectedRole(role);
    const firstArch = Object.values(ARCHETYPE_CATALOG).find(
      (a) => a.role === role
    );
    if (firstArch) setSelectedArchetypeId(firstArch.id);
  };

  const togglePillar = (id: WinPillarId) => {
    setExpandedPillars((prev) => ({
      ...prev,
      [id]: !(expandAllPillars ? prev[id] !== false : prev[id]),
    }));
  };

  const isPillarExpanded = (id: WinPillarId) => {
    if (expandAllPillars) return expandedPillars[id] !== false;
    return Boolean(expandedPillars[id]);
  };

  const handleJumpToPillar = (pillarId: WinPillarId) => {
    setHighlightedPillarId(pillarId);
    setExpandedPillars((prev) => ({ ...prev, [pillarId]: true }));
    const el = document.getElementById(`pillar-card-${pillarId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  return (
    <div className="space-y-6">
      {/* ================================================================ */}
      {/* STEP 1: HERO + DUAL-TRACK SYSTEM ARCHITECTURE MAP                */}
      {/* ================================================================ */}
      <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#E6C577]">
              <BookOpen className="w-4 h-4" />
              <span>RiftPulse 공식 분석 원칙 · v2</span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-50 leading-snug">
              감이나 KDA가 아니라, 우리 팀 실제 승패를 가른 기준으로 복기합니다
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              모든 지표는{' '}
              <strong className="text-slate-200">
                ① 팀이 왜 이겼는가 (4대 기둥)
              </strong>
              와{' '}
              <strong className="text-slate-200">
                ② 각자가 픽한 챔피언의 몫을 다했는가 (2계층 평가)
              </strong>
              라는 두 가지 질문에 답하도록 설계되었습니다.
            </p>
          </div>
          {onGoToLatestMatch && (
            <button
              type="button"
              onClick={onGoToLatestMatch}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-[#192436] hover:bg-[#223149] border border-[#2C3E57] text-[#E6C577] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>최근 1경기 리포트 보기</span>
            </button>
          )}
        </div>

        {/* Dual-Track System Architecture Flow */}
        <div className="bg-[#0D141F] border border-[#1E293B] rounded-lg p-4">
          <div className="grid grid-cols-1 lg:grid-cols-11 gap-2.5 items-center">
            {/* Input Node */}
            <div className="lg:col-span-2 bg-[#111926] border border-[#283548] rounded-md p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-300">
                <Database className="w-3.5 h-3.5 text-slate-400" />
                <span>경기 원천 데이터</span>
              </div>
              <p className="text-[11px] text-slate-500">
                타임라인 · 교전 · 시야 로그
              </p>
            </div>

            <div className="hidden lg:flex justify-center text-slate-600">
              <ArrowRight className="w-4 h-4" />
            </div>

            {/* Dual Tracks */}
            <div className="lg:col-span-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
              <a
                href="#section-team-pillars"
                className="flex items-center justify-between gap-2 bg-[#111926] hover:bg-[#162032] border border-[#C89B3C]/40 rounded-md px-3 py-2 transition-colors"
              >
                <div>
                  <span className="text-[11px] font-bold text-[#E6C577] block">
                    Track A · 팀 승리 4대 기둥
                  </span>
                  <span className="text-[11px] text-slate-400">
                    시간순 운영 + 전 구간 리스크
                  </span>
                </div>
                <Target className="w-4 h-4 text-[#E6C577] shrink-0" />
              </a>
              <a
                href="#section-role-eval"
                className="flex items-center justify-between gap-2 bg-[#111926] hover:bg-[#162032] border border-sky-500/40 rounded-md px-3 py-2 transition-colors"
              >
                <div>
                  <span className="text-[11px] font-bold text-sky-300 block">
                    Track B · 개인 2계층 평가
                  </span>
                  <span className="text-[11px] text-slate-400">
                    기본 의무 60 + 아키타입 40
                  </span>
                </div>
                <Layers className="w-4 h-4 text-sky-400 shrink-0" />
              </a>
            </div>

            <div className="hidden lg:flex justify-center text-slate-600">
              <ArrowRight className="w-4 h-4" />
            </div>

            {/* Noise Filter + Output */}
            <div className="lg:col-span-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
              <a
                href="#section-noise-filter"
                className="flex items-center justify-between gap-2 bg-[#111926] hover:bg-[#162032] border border-rose-500/30 rounded-md px-3 py-2 transition-colors"
              >
                <div>
                  <span className="text-[11px] font-bold text-rose-300 block">
                    노이즈 필터 (3종 제외)
                  </span>
                  <span className="text-[11px] text-slate-400">
                    착시 지표 메인 판정 배제
                  </span>
                </div>
                <Filter className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              </a>
              <a
                href="#section-diagnostic-matrix"
                className="flex items-center justify-between gap-2 bg-emerald-500/10 hover:bg-emerald-500/15 border border-emerald-500/40 rounded-md px-3 py-2 transition-colors"
              >
                <div>
                  <span className="text-[11px] font-bold text-emerald-300 block">
                    2×2 복기 진단 결론
                  </span>
                  <span className="text-[11px] text-slate-300">
                    팀·개인 원인 분리 리포트
                  </span>
                </div>
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              </a>
            </div>
          </div>
        </div>

        {/* Live Sample Evidence Bar */}
        <div className="pt-2 border-t border-[#1E293B] flex flex-wrap items-center gap-4 text-xs text-slate-400 font-mono tabular-nums">
          <span>
            실측 표본{' '}
            <strong className="text-slate-200">{matches.length}경기</strong>
          </span>
          <span className="text-slate-600">·</span>
          <span>
            전적 <strong className="text-emerald-400">{wins}승</strong>{' '}
            <strong className="text-rose-400">{losses}패</strong> ({winRate}%)
          </span>
          <span className="text-slate-600">·</span>
          <span>
            4대 기둥 3개↑ 충족 시 승률{' '}
            <strong className="text-emerald-400">
              {teamPillarMatchSummary.metWinRate}%
            </strong>{' '}
            vs 미달 시{' '}
            <strong className="text-rose-400">
              {teamPillarMatchSummary.missWinRate}%
            </strong>
          </span>
        </div>
      </section>

      {/* ================================================================ */}
      {/* STEP 2: TEAM WIN PILLARS (Timeline Flow + Spanning Guardrail)    */}
      {/* ================================================================ */}
      <section id="section-team-pillars" className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-[#E6C577]" />
              <h3 className="text-sm sm:text-base font-bold text-slate-100">
                1. 팀 승리 기준 — 4대 기둥 (게임 흐름 파이프라인 + 전 구간 안전망)
              </h3>
            </div>
            <p className="text-xs text-slate-400">
              초반(0~14분) → 중반 오브젝트(14~25분) → 한타·철거(12분+) 순서로 굴러가며, 리스크 관리는 전 구간을 지탱합니다.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setExpandAllPillars((v) => !v);
              setExpandedPillars({});
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded bg-[#111926] hover:bg-[#192436] border border-[#1E293B] text-slate-300 cursor-pointer"
          >
            {expandAllPillars ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>실전 수칙 모두 접기</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>실전 수칙 모두 펼치기</span>
              </>
            )}
          </button>
        </div>

        {/* 3-Step Chronological Timeline */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 items-stretch">
          {timelinePillars.map((p, idx) => {
            const isHighlighted = highlightedPillarId === p.id;
            const expanded = isPillarExpanded(p.id);
            const metSharePct =
              p.metWinRate !== null && p.missWinRate !== null
                ? Math.max(
                    12,
                    Math.min(
                      88,
                      Math.round(
                        (p.metWinRate /
                          Math.max(1, p.metWinRate + p.missWinRate)) *
                          100
                      )
                    )
                  )
                : 50;

            return (
              <div key={p.id} className="flex items-stretch">
                <div
                  id={`pillar-card-${p.id}`}
                  onClick={() => togglePillar(p.id)}
                  className={`w-full rounded-lg p-4 border transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                    isHighlighted
                      ? 'bg-[#142235] border-emerald-400/70 ring-1 ring-emerald-400/30'
                      : 'bg-[#111926] border-[#1E293B] hover:border-slate-600'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#192436] border border-[#C89B3C]/50 text-xs font-mono font-bold text-[#E6C577]">
                          {p.order}
                        </span>
                        <div>
                          <h4 className="text-sm font-bold text-slate-100">
                            {p.title}
                          </h4>
                          <p className="text-[11px] text-slate-500">
                            {p.phaseLabel}
                          </p>
                        </div>
                      </div>
                      {p.winRateGap !== null && (
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold ${
                            p.winRateGap >= 20
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                          }`}
                        >
                          {p.winRateGap >= 0 ? '+' : ''}
                          {p.winRateGap}%p
                        </span>
                      )}
                    </div>

                    <p className="text-xs font-semibold text-slate-200">
                      {p.shortRule}
                    </p>
                  </div>

                  {/* Split Win-Rate Gauge */}
                  <div className="bg-[#0D141F] border border-[#1E293B] rounded-md p-2.5 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                      <span className="text-emerald-400 font-semibold">
                        충족 {p.metWinRate ?? '-'}% ({p.metSample})
                      </span>
                      <span className="text-rose-400 font-semibold">
                        미달 {p.missWinRate ?? '-'}% ({p.missSample})
                      </span>
                    </div>
                    {p.metWinRate !== null && p.missWinRate !== null && (
                      <div className="h-2 w-full rounded-full bg-[#1E293B] overflow-hidden flex">
                        <div
                          className="bg-emerald-500/80 h-full transition-all"
                          style={{ width: `${metSharePct}%` }}
                        />
                        <div className="bg-rose-500/75 h-full flex-1" />
                      </div>
                    )}
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                      <span>승리 평균 {p.winAvgDisplay}</span>
                      <span>패배 평균 {p.lossAvgDisplay}</span>
                    </div>
                  </div>

                  {/* Progressive Disclosure Footer */}
                  {expanded ? (
                    <div className="pt-2 border-t border-[#1E293B] space-y-1.5 text-[11px]">
                      <p className="text-slate-300 leading-relaxed">
                        {p.whyItMatters}
                      </p>
                      <p className="text-[#E6C577] font-medium">
                        실행 규칙: {p.actionRule}
                      </p>
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-500 flex items-center justify-between pt-1">
                      <span>핵심 지표 · {p.metricName}</span>
                      <span className="text-slate-400">클릭하여 수칙 보기 ▾</span>
                    </div>
                  )}
                </div>

                {idx < timelinePillars.length - 1 && (
                  <div className="hidden lg:flex items-center justify-center px-1 text-slate-600">
                    <ArrowRight className="w-4 h-4" />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Spanning Guardrail: Pillar 3 */}
        {spanningPillar && (
          <div
            id={`pillar-card-${spanningPillar.id}`}
            onClick={() => togglePillar(spanningPillar.id)}
            className={`rounded-lg p-4 border transition-all cursor-pointer space-y-2.5 ${
              highlightedPillarId === spanningPillar.id
                ? 'bg-[#142235] border-emerald-400/70 ring-1 ring-emerald-400/30'
                : 'bg-[#111926] border-amber-500/30 hover:border-amber-400/50'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-500/15 border border-amber-500/40 text-xs font-mono font-bold text-amber-300">
                  {spanningPillar.order}
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-bold text-slate-100">
                      {spanningPillar.title}
                    </h4>
                    <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-amber-500/10 border border-amber-500/30 text-amber-300">
                      전 구간 관통 안전망
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mt-0.5">
                    {spanningPillar.shortRule}{' '}
                    <span className="text-slate-400">
                      · {spanningPillar.question}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 text-xs font-mono tabular-nums">
                <span className="text-emerald-400">
                  충족 {spanningPillar.metWinRate ?? '-'}% (
                  {spanningPillar.metSample})
                </span>
                <span className="text-slate-600">vs</span>
                <span className="text-rose-400">
                  미달 {spanningPillar.missWinRate ?? '-'}% (
                  {spanningPillar.missSample})
                </span>
                {spanningPillar.winRateGap !== null && (
                  <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-bold border border-emerald-500/30">
                    +{spanningPillar.winRateGap}%p
                  </span>
                )}
              </div>
            </div>

            {isPillarExpanded(spanningPillar.id) && (
              <div className="pt-2 border-t border-[#1E293B] flex flex-wrap justify-between gap-2 text-[11px]">
                <p className="text-slate-300">{spanningPillar.whyItMatters}</p>
                <p className="text-[#E6C577] font-medium">
                  실행 규칙: {spanningPillar.actionRule}
                </p>
              </div>
            )}
          </div>
        )}
      </section>

      {/* ================================================================ */}
      {/* STEP 3: INDIVIDUAL 2-LAYER ROLE EVALUATION (60:40 + Guardrail)   */}
      {/* ================================================================ */}
      <section
        id="section-role-eval"
        className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-sky-400" />
              <h3 className="text-sm sm:text-base font-bold text-slate-100">
                2. 개인 수행 기준 — 2계층 역할 평가 (기본 의무 60점 + 세부 아키타입 40점)
              </h3>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              같은 서포터라도 노틸러스(탱커)와 룰루(엔찬터)의 평가 기준은 다릅니다. 포지션과 아키타입을 골라{' '}
              <strong className="text-slate-200">실제 100점 평가표</strong>가 어떻게 조합되는지 확인하세요.
            </p>
          </div>

          {/* Guardrail Gate Pill */}
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
            <GitBranch className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>
              <strong>Guardrail Gate:</strong> 기본 의무 2개↑ 미달 → 최고 등급{' '}
              <strong className="text-amber-300">B</strong> 상한
            </span>
          </div>
        </div>

        {/* 60:40 Stacked Proportion Bar */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <span className="text-[#E6C577] font-semibold">
              Layer 1 · 포지션 공통 기본 의무 (60점 = 20점 × 3)
            </span>
            <span className="text-sky-300 font-semibold">
              Layer 2 · 챔피언 아키타입 특화 (40점 = 20점 × 2)
            </span>
          </div>
          <div className="h-3 w-full rounded-full overflow-hidden flex bg-[#0D141F] border border-[#1E293B]">
            <div
              className="bg-gradient-to-r from-[#C89B3C] to-[#E6C577] h-full"
              style={{ width: '60%' }}
            />
            <div
              className="bg-gradient-to-r from-sky-500 to-sky-400 h-full"
              style={{ width: '40%' }}
            />
          </div>
        </div>

        {/* Master-Detail Role + Archetype Builder */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 space-y-3">
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-slate-400">
                ① 포지션 선택
              </span>
              <div className="flex flex-wrap gap-1.5">
                {ROLES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => handleSelectRole(r)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      selectedRole === r
                        ? 'bg-[#192436] text-[#E6C577] border border-[#C89B3C]/50'
                        : 'bg-[#0D141F] text-slate-400 hover:text-slate-200 border border-[#1E293B]'
                    }`}
                  >
                    {ROLE_LABELS[r]}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-slate-400">
                ② 세부 아키타입 선택 (총 16종 중 {roleArchetypes.length}종)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
                {roleArchetypes.map((arch) => {
                  const isActive = activeArchetype?.id === arch.id;
                  return (
                    <button
                      key={arch.id}
                      type="button"
                      onClick={() => setSelectedArchetypeId(arch.id)}
                      className={`text-left rounded-md p-2.5 border transition-all cursor-pointer ${
                        isActive
                          ? 'bg-[#132033] border-sky-400/60'
                          : 'bg-[#0D141F] border-[#1E293B] hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-100">
                          {arch.label}
                        </span>
                        <span className="px-1.5 py-0.5 text-[10px] rounded bg-sky-500/10 border border-sky-500/30 text-sky-300">
                          {arch.shortTag}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">
                        {arch.summary}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Live Scorecard Preview + Radar Chart */}
          <div className="lg:col-span-7 bg-[#0D141F] border border-[#1E293B] rounded-lg p-4 flex flex-col justify-between gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#1E293B]">
              <div>
                <span className="text-[11px] text-slate-400">
                  실제 적용 평가표 & 요구 역량 그래프
                </span>
                <h4 className="text-sm font-bold text-slate-100">
                  {ROLE_LABELS[selectedRole]} · {activeArchetype?.label}
                </h4>
              </div>
              <span className="px-2.5 py-1 rounded bg-[#192436] border border-[#2C3E57] text-xs font-mono font-bold text-[#E6C577]">
                TOTAL 100 PTS
              </span>
            </div>

            {/* 5-Axis Radar Chart: Core Duty Baseline vs Archetype Boost */}
            <div className="bg-[#111926] border border-[#1E293B] rounded-md p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <span className="text-[11px] font-semibold text-slate-300">
                  역할 요구 역량 분포 (기본 의무 vs 아키타입 특화)
                </span>
                <div className="flex items-center gap-3 text-[10px] font-mono">
                  <span className="inline-flex items-center gap-1 text-[#E6C577]">
                    <span className="w-2 h-2 rounded-full bg-[#E6C577]" />
                    기본 의무(60)
                  </span>
                  <span className="inline-flex items-center gap-1 text-sky-300">
                    <span className="w-2 h-2 rounded-full bg-sky-400" />
                    아키타입 포함(100)
                  </span>
                </div>
              </div>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart cx="50%" cy="50%" outerRadius="72%" data={radarData}>
                    <PolarGrid stroke="#1E293B" />
                    <PolarAngleAxis
                      dataKey="axis"
                      tick={{ fill: '#94A3B8', fontSize: 11 }}
                    />
                    <PolarRadiusAxis
                      domain={[0, 100]}
                      tick={false}
                      axisLine={false}
                    />
                    <Radar
                      name="기본 의무(60점)"
                      dataKey="coreDuty"
                      stroke="#E6C577"
                      fill="#E6C577"
                      fillOpacity={0.22}
                      strokeWidth={2}
                    />
                    <Radar
                      name="아키타입 포함(100점)"
                      dataKey="withArchetype"
                      stroke="#38BDF8"
                      fill="#38BDF8"
                      fillOpacity={0.22}
                      strokeWidth={2}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0B111A',
                        borderColor: '#1E293B',
                        borderRadius: '0.5rem',
                        fontSize: '11px',
                        color: '#E2E8F0',
                      }}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-2">
                <p className="text-[11px] font-bold text-[#E6C577]">
                  기본 의무 3항목 (60점)
                </p>
                {ROLE_CORE_DUTY_SUMMARY[selectedRole].map((duty) => (
                  <div
                    key={duty}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded bg-[#111926] border border-[#C89B3C]/30 text-xs"
                  >
                    <div className="flex items-center gap-1.5 text-slate-200">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#E6C577] shrink-0" />
                      <span>{duty}</span>
                    </div>
                    <span className="text-[11px] font-mono text-[#E6C577]">
                      20점
                    </span>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-bold text-sky-300">
                  아키타입 특화 2항목 (40점)
                </p>
                {activeArchetype?.keyMetrics.map((metric) => (
                  <div
                    key={metric}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded bg-[#111926] border border-sky-500/30 text-xs"
                  >
                    <div className="flex items-center gap-1.5 text-slate-200">
                      <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span>{metric}</span>
                    </div>
                    <span className="text-[11px] font-mono text-sky-300">
                      20점
                    </span>
                  </div>
                ))}
                <div className="rounded bg-amber-500/5 border border-amber-500/20 px-3 py-2 text-[11px] text-amber-200/90 leading-relaxed flex items-start gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                  <span>
                    기본 의무 2개↑ 미달 시 특화 40점이 만점이어도{' '}
                    <strong className="text-amber-300">최고 B등급</strong>으로 제한됩니다.
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* STEP 4: NOISE FILTER (Myth -> Team DB Proof -> Replaced Pillar)  */}
      {/* ================================================================ */}
      <section
        id="section-noise-filter"
        className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 space-y-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <EyeOff className="w-4 h-4 text-rose-400" />
            <h3 className="text-sm sm:text-base font-bold text-slate-100">
              3. 의도적으로 메인 판정에서 제외한 지표 (노이즈 제거)
            </h3>
          </div>
          <span className="text-[11px] text-slate-400">
            대체 지표를 누르면 위 4대 기둥의 해당 카드로 이동합니다
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {EXCLUDED_NOISE_METRICS.map((item) => (
            <div
              key={item.id}
              className="bg-[#0D141F] border border-[#1E293B] rounded-md p-3.5 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-bold text-slate-200 line-through decoration-rose-400/70">
                    {item.name}
                  </p>
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                </div>
                <p className="text-[11px] text-slate-400 italic">
                  {item.mythBelief}
                </p>
                <p className="text-[11px] text-slate-300 leading-relaxed pt-1">
                  {item.reason}
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleJumpToPillar(item.replacedByPillarId)}
                className="w-full text-left px-2.5 py-1.5 rounded text-[11px] font-semibold bg-emerald-500/10 hover:bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 transition-colors cursor-pointer"
              >
                ↑ {item.replacedByLabel}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* ================================================================ */}
      {/* STEP 5: 2x2 DIAGNOSTIC QUADRANT (Actionable Review Guide)        */}
      {/* ================================================================ */}
      <section
        id="section-diagnostic-matrix"
        className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 sm:p-6 space-y-4"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-[#E6C577]" />
            <h3 className="text-sm sm:text-base font-bold text-slate-100">
              4. 실전 복기 가이드 — 2×2 팀×개인 진단 사분면
            </h3>
          </div>
          <p className="text-xs text-slate-400">
            경기 결과는{' '}
            <strong className="text-slate-200">팀 4대 기둥(가로축)</strong>과{' '}
            <strong className="text-slate-200">개인 2계층 등급(세로축)</strong>의
            조합으로 4가지 복기 시나리오로 나뉩니다. 사분면을 눌러 해석 방법을 확인하세요.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="lg:col-span-7 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 px-1">
              <span>← 팀 4대 기둥 미달</span>
              <span>팀 4대 기둥 충족 →</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {DIAGNOSTIC_QUADRANTS.map((q) => {
                const isSelected = selectedQuadrantId === q.id;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setSelectedQuadrantId(q.id)}
                    className={`text-left rounded-lg p-3.5 border transition-all cursor-pointer space-y-1.5 ${
                      isSelected
                        ? `${q.borderClass} ring-1 ring-white/20`
                        : 'bg-[#0D141F] border-[#1E293B] hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-xs font-bold ${q.toneClass}`}>
                        {q.title}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">
                        {q.badge}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      {q.summary}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 bg-[#0D141F] border border-[#1E293B] rounded-lg p-4 flex flex-col justify-between gap-3">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#1E293B]">
                <span className={`text-sm font-bold ${selectedQuadrant.toneClass}`}>
                  {selectedQuadrant.title}
                </span>
                <span className="px-2 py-0.5 text-[10px] font-mono rounded bg-[#111926] border border-[#283548] text-slate-300">
                  {selectedQuadrant.badge}
                </span>
              </div>

              <div className="space-y-1">
                <p className="text-[11px] font-semibold text-slate-400">
                  이 경기를 어떻게 해석해야 하나요?
                </p>
                <p className="text-xs text-slate-200 leading-relaxed">
                  {selectedQuadrant.howToRead}
                </p>
              </div>

              <div className="bg-[#111926] border border-[#1E293B] rounded-md p-3 space-y-1">
                <p className="text-[11px] font-bold text-[#E6C577]">
                  추천 복기 액션
                </p>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {selectedQuadrant.nextAction}
                </p>
              </div>
            </div>

            {onGoToLatestMatch && (
              <button
                type="button"
                onClick={onGoToLatestMatch}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md bg-[#192436] hover:bg-[#223149] border border-[#2C3E57] text-[#E6C577] transition-colors cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>경기 리플레이에서 내 사분면 확인하기</span>
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
