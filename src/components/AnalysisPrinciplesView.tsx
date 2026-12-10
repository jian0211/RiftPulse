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
  RotateCcw,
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
  activeClass: string;
  summary: string;
  howToRead: string;
  nextAction: string;
}

const DIAGNOSTIC_QUADRANTS: DiagnosticQuadrant[] = [
  {
    id: 'ace_loss',
    title: '고군분투 · 억울한 패배',
    badge: '팀 기둥 미달 × 개인 충족',
    toneClass: 'text-[#0369A1]',
    activeClass: 'border-[#38BDF8] bg-[#F0F9FF] ring-1 ring-[#38BDF8]/30',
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
    toneClass: 'text-[#3F6212]',
    activeClass: 'border-[#84CC16] bg-[#ECFCCB]/60 ring-1 ring-[#84CC16]/35',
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
    toneClass: 'text-[#BE123C]',
    activeClass: 'border-[#FB7185] bg-[#FFF1F2] ring-1 ring-[#FB7185]/30',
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
    toneClass: 'text-[#A16207]',
    activeClass: 'border-[#FACC15] bg-[#FEFCE8] ring-1 ring-[#FACC15]/35',
    summary:
      '팀 4대 기둥 덕분에 이겼지만, 본인은 기본 의무 미달 또는 Guardrail(B 상한)에 걸린 경기',
    howToRead:
      '승리에 가려져 놓치기 쉬운 구간입니다. 팀이 이겼더라도 기본 의무 2개 이상 미달로 B 상한이 발동했다면 다음 강한 상대를 만났을 때 구멍이 될 수 있습니다.',
    nextAction:
      '스코어카드에서 기본 의무 미달 항목을 체크하고, 이긴 판에서도 기본 책임만은 놓치지 않도록 점검하세요.',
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

  // Explorable Win-Hub Simulator States
  const [simGd15, setSimGd15] = useState(1200);
  const [simNumAdv, setSimNumAdv] = useState(0.8);
  const [simPreDeaths, setSimPreDeaths] = useState(5);
  const [simSurvival, setSimSurvival] = useState(66);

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

  // Live Explorable Simulator Evaluation
  const simResult = useMemo(() => {
    const p1: 'pass' | 'warn' | 'fail' =
      simGd15 >= 0 ? 'pass' : simGd15 >= -1000 ? 'warn' : 'fail';
    const p2: 'pass' | 'warn' | 'fail' =
      simNumAdv >= 0 ? 'pass' : simNumAdv >= -0.4 ? 'warn' : 'fail';
    const p3: 'pass' | 'warn' | 'fail' =
      simPreDeaths <= 4 ? 'pass' : simPreDeaths <= 6 ? 'warn' : 'fail';
    const p4: 'pass' | 'warn' | 'fail' =
      simSurvival >= 60 ? 'pass' : simSurvival >= 50 ? 'warn' : 'fail';

    const list = [p1, p2, p3, p4];
    const passCount = list.filter((s) => s === 'pass').length;

    let prob = 50;
    prob += Math.max(-18, Math.min(18, simGd15 / 140));
    prob += simNumAdv * 9;
    prob += (4 - simPreDeaths) * 4.2;
    prob += (simSurvival - 55) * 0.55;
    prob = Math.max(12, Math.min(96, Math.round(prob)));

    const verdict =
      prob >= 72
        ? '안정적 운영승'
        : prob >= 48
          ? '접전 · 한타 승부'
          : '역전 필요 · 경고';

    const insight =
      prob >= 72
        ? `4대 기둥 중 ${passCount}개를 충족해 오브젝트 주도권이 확실합니다. 30분 이전 깔끔한 마무리가 유력합니다.`
        : p3 !== 'pass'
          ? `오브젝트 직전 데스(${simPreDeaths}회)가 승률을 크게 깎고 있습니다. 60초 전 합류 콜로 4회 이하만 지켜도 흐름이 바뀝니다.`
          : '초중반이 팽팽합니다. 오브젝트 60초 전 선합류 인원차를 +0.5명 이상 만드는 쪽이 승기를 잡습니다.';

    return { p1, p2, p3, p4, passCount, prob, verdict, insight };
  }, [simGd15, simNumAdv, simPreDeaths, simSurvival]);

  const beamStyle = (status: 'pass' | 'warn' | 'fail') => {
    if (status === 'pass') {
      return {
        stroke: '#84CC16',
        nodeStroke: '#4D7C0F',
        textColor: '#3F6212',
        cls: 'rp-beam-fast',
      };
    }
    if (status === 'warn') {
      return {
        stroke: '#CA8A04',
        nodeStroke: '#CA8A04',
        textColor: '#A16207',
        cls: 'rp-beam',
      };
    }
    return {
      stroke: '#E11D48',
      nodeStroke: '#E11D48',
      textColor: '#BE123C',
      cls: 'rp-beam-slow',
    };
  };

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

  const b1 = beamStyle(simResult.p1);
  const b2 = beamStyle(simResult.p2);
  const b3 = beamStyle(simResult.p3);
  const b4 = beamStyle(simResult.p4);

  return (
    <div className="space-y-6">
      {/* ================================================================ */}
      {/* STEP 0: EXPLORABLE ANIMATED BEAM WIN-HUB SIMULATOR (200ms Style) */}
      {/* ================================================================ */}
      <section className="rp-card rp-microgrid p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E1E5DC]">
          <div className="space-y-1.5 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#132118] text-[#84CC16]">
                <BookOpen className="w-3.5 h-3.5" />
                EXPLORABLE BRIEFING · v2
              </span>
              <span className="font-mono text-[11px] text-[#5A665C]">
                01 / WIN PROBABILITY ENGINE
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#121A14] leading-snug tracking-tight">
              감이나 KDA가 아니라, 우리 팀 실제 승패를 가른 기준으로 복기합니다
            </h2>
            <p className="text-xs sm:text-sm text-[#5A665C] leading-relaxed">
              아래 시뮬레이터 슬라이더를 직접 움직여 보세요. 4대 승리 기둥의 충족 여부에 따라 중앙 승률 허브로 흐르는{' '}
              <strong className="text-[#121A14]">Animated Beam</strong>의 속도와 예상 승률이 실시간으로 반응합니다.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSimGd15(1200);
                setSimNumAdv(0.8);
                setSimPreDeaths(5);
                setSimSurvival(66);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-full bg-white hover:bg-[#F7F8F5] border border-[#E1E5DC] text-[#121A14] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#5A665C]" />
              <span>초기화</span>
            </button>
            {onGoToLatestMatch && (
              <button
                type="button"
                onClick={onGoToLatestMatch}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-full bg-[#132118] hover:bg-[#1B2F22] text-[#F7FAF7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5 text-[#84CC16]" />
                <span>최근 1경기 리포트 보기</span>
              </button>
            )}
          </div>
        </div>

        {/* Interactive Hub & Spoke Animated Beam Diagram + Live Sliders */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-center">
          <div className="xl:col-span-8 bg-white border border-[#E1E5DC] rounded-3xl p-4 overflow-x-auto shadow-xs">
            <svg viewBox="0 0 700 310" className="w-full min-w-[540px] h-auto block">
              {/* Animated Flow Beams */}
              <g fill="none" strokeLinecap="round">
                <path d="M 206,62 C 284,62 296,136 355,146" stroke="#E1E5DC" strokeWidth="5" />
                <path
                  d="M 206,62 C 284,62 296,136 355,146"
                  stroke={b1.stroke}
                  strokeWidth="2.6"
                  className={b1.cls}
                />

                <path d="M 206,128 C 276,128 300,150 355,154" stroke="#E1E5DC" strokeWidth="5" />
                <path
                  d="M 206,128 C 276,128 300,150 355,154"
                  stroke={b2.stroke}
                  strokeWidth="2.6"
                  className={b2.cls}
                />

                <path d="M 206,192 C 276,192 300,166 355,162" stroke="#E1E5DC" strokeWidth="5" />
                <path
                  d="M 206,192 C 276,192 300,166 355,162"
                  stroke={b3.stroke}
                  strokeWidth="2.6"
                  className={b3.cls}
                />

                <path d="M 206,256 C 284,256 296,180 355,170" stroke="#E1E5DC" strokeWidth="5" />
                <path
                  d="M 206,256 C 284,256 296,180 355,170"
                  stroke={b4.stroke}
                  strokeWidth="2.6"
                  className={b4.cls}
                />

                {/* Hub -> Outcome */}
                <path d="M 505,158 L 555,158" stroke="#E1E5DC" strokeWidth="5" />
                <path
                  d="M 505,158 L 555,158"
                  stroke={simResult.prob >= 60 ? '#4D7C0F' : simResult.prob >= 48 ? '#CA8A04' : '#E11D48'}
                  strokeWidth="3"
                  className="rp-beam-fast"
                />
              </g>

              {/* 4 Pillar Source Nodes */}
              <g transform="translate(14, 34)">
                <rect width="192" height="54" rx="14" fill="#F7F8F5" stroke={b1.nodeStroke} strokeWidth="1.6" />
                <text x="14" y="22" fontSize="12" fontWeight="700" fill="#121A14">
                  01 초반 기반 (0~14분)
                </text>
                <text x="14" y="40" fontSize="12" fontWeight="700" fill={b1.textColor} fontFamily="monospace">
                  {simGd15 >= 0 ? '+' : ''}{simGd15.toLocaleString()}G · {simResult.p1.toUpperCase()}
                </text>
              </g>

              <g transform="translate(14, 100)">
                <rect width="192" height="54" rx="14" fill="#F7F8F5" stroke={b2.nodeStroke} strokeWidth="1.6" />
                <text x="14" y="22" fontSize="12" fontWeight="700" fill="#121A14">
                  02 오브젝트 설계
                </text>
                <text x="14" y="40" fontSize="12" fontWeight="700" fill={b2.textColor} fontFamily="monospace">
                  {simNumAdv >= 0 ? '+' : ''}{simNumAdv.toFixed(1)}명 · {simResult.p2.toUpperCase()}
                </text>
              </g>

              <g transform="translate(14, 164)">
                <rect width="192" height="54" rx="14" fill="#F7F8F5" stroke={b3.nodeStroke} strokeWidth="1.6" />
                <text x="14" y="22" fontSize="12" fontWeight="700" fill="#121A14">
                  03 리스크 관리 (전 구간)
                </text>
                <text x="14" y="40" fontSize="12" fontWeight="700" fill={b3.textColor} fontFamily="monospace">
                  직전 데스 {simPreDeaths}회 · {simResult.p3.toUpperCase()}
                </text>
              </g>

              <g transform="translate(14, 228)">
                <rect width="192" height="54" rx="14" fill="#F7F8F5" stroke={b4.nodeStroke} strokeWidth="1.6" />
                <text x="14" y="22" fontSize="12" fontWeight="700" fill="#121A14">
                  04 전투 · 마무리
                </text>
                <text x="14" y="40" fontSize="12" fontWeight="700" fill={b4.textColor} fontFamily="monospace">
                  한타 생존 {simSurvival}% · {simResult.p4.toUpperCase()}
                </text>
              </g>

              {/* Central Deep Forest Ink Win Hub */}
              <g transform="translate(355, 90)">
                <rect width="150" height="136" rx="22" fill="#132118" stroke="#84CC16" strokeWidth="2" />
                <text
                  x="75"
                  y="30"
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="700"
                  fill="#D9F99D"
                  style={{ fill: '#D9F99D' }}
                  fontFamily="monospace"
                >
                  TEAM WIN HUB
                </text>
                <text
                  x="75"
                  y="76"
                  textAnchor="middle"
                  fontSize="34"
                  fontWeight="800"
                  fill="#84CC16"
                  style={{ fill: '#84CC16' }}
                  fontFamily="monospace"
                >
                  {simResult.prob}%
                </text>
                <text
                  x="75"
                  y="106"
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="700"
                  fill="#FFFFFF"
                  style={{ fill: '#FFFFFF' }}
                >
                  4기둥 중 {simResult.passCount}개 충족
                </text>
              </g>

              {/* Output Verdict Node */}
              <g transform="translate(555, 112)">
                <rect width="132" height="92" rx="18" fill="#ECFCCB" stroke="#84CC16" strokeWidth="1.6" />
                <text x="66" y="34" textAnchor="middle" fontSize="12" fontWeight="700" fill="#3F6212">
                  예측 판정
                </text>
                <text x="66" y="62" textAnchor="middle" fontSize="13" fontWeight="800" fill="#121A14">
                  {simResult.verdict}
                </text>
              </g>
            </svg>
          </div>

          {/* Right Dark Anchor Interactive Controls */}
          <div className="xl:col-span-4 rp-anchor p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-bold text-[#84CC16]">LIVE SIMULATOR</span>
              <span className="text-[11px] text-[#A3B8A9]">슬라이더로 직접 실험</span>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-[#F7FAF7] font-medium">01. 15분 팀 골드차</span>
                <span className="font-mono font-bold text-[#84CC16] tabular-nums">
                  {simGd15 >= 0 ? '+' : ''}{simGd15.toLocaleString()}G
                </span>
              </div>
              <input
                type="range"
                min={-3000}
                max={3500}
                step={200}
                value={simGd15}
                onChange={(e) => setSimGd15(Number(e.target.value))}
                className="w-full accent-[#84CC16] cursor-pointer"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-[#F7FAF7] font-medium">02. 오브젝트 합류 인원차</span>
                <span className="font-mono font-bold text-[#84CC16] tabular-nums">
                  {simNumAdv >= 0 ? '+' : ''}{simNumAdv.toFixed(1)}명
                </span>
              </div>
              <input
                type="range"
                min={-15}
                max={20}
                step={1}
                value={Math.round(simNumAdv * 10)}
                onChange={(e) => setSimNumAdv(Number(e.target.value) / 10)}
                className="w-full accent-[#84CC16] cursor-pointer"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-[#F7FAF7] font-medium">03. 오브젝트 직전 데스</span>
                <span className="font-mono font-bold text-[#FDE047] tabular-nums">
                  {simPreDeaths}회
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={10}
                step={1}
                value={simPreDeaths}
                onChange={(e) => setSimPreDeaths(Number(e.target.value))}
                className="w-full accent-[#84CC16] cursor-pointer"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-[#F7FAF7] font-medium">04. 팀 한타 생존율</span>
                <span className="font-mono font-bold text-[#84CC16] tabular-nums">
                  {simSurvival}%
                </span>
              </div>
              <input
                type="range"
                min={30}
                max={85}
                step={2}
                value={simSurvival}
                onChange={(e) => setSimSurvival(Number(e.target.value))}
                className="w-full accent-[#84CC16] cursor-pointer"
              />
            </div>

            <div className="rp-anchor-sub p-3 text-xs leading-relaxed text-[#A3B8A9]">
              <strong className="text-[#F7FAF7]">실시간 해석: </strong>
              {simResult.insight}
            </div>
          </div>
        </div>

        {/* Dual-Track System Architecture Flow + Real Sample Evidence Bar */}
        <div className="bg-white border border-[#E1E5DC] rounded-2xl p-4 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-11 gap-2.5 items-center">
            <div className="lg:col-span-2 bg-[#F7F8F5] border border-[#E1E5DC] rounded-xl p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#121A14]">
                <Database className="w-3.5 h-3.5 text-[#4D7C0F]" />
                <span>경기 원천 데이터</span>
              </div>
              <p className="text-[11px] text-[#5A665C]">타임라인 · 교전 · 시야 로그</p>
            </div>

            <div className="hidden lg:flex justify-center text-[#98A68F]">
              <ArrowRight className="w-4 h-4" />
            </div>

            <div className="lg:col-span-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
              <a
                href="#section-team-pillars"
                className="flex items-center justify-between gap-2 bg-[#ECFCCB]/60 hover:bg-[#ECFCCB] border border-[#BEF264] rounded-xl px-3.5 py-2.5 transition-colors"
              >
                <div>
                  <span className="text-xs font-bold text-[#3F6212] block">
                    Track A · 팀 승리 4대 기둥
                  </span>
                  <span className="text-[11px] text-[#5A665C]">시간순 운영 + 전 구간 리스크</span>
                </div>
                <Target className="w-4 h-4 text-[#4D7C0F] shrink-0" />
              </a>
              <a
                href="#section-role-eval"
                className="flex items-center justify-between gap-2 bg-[#F7F8F5] hover:bg-white border border-[#E1E5DC] rounded-xl px-3.5 py-2.5 transition-colors"
              >
                <div>
                  <span className="text-xs font-bold text-[#121A14] block">
                    Track B · 개인 2계층 평가
                  </span>
                  <span className="text-[11px] text-[#5A665C]">기본 의무 60 + 아키타입 40</span>
                </div>
                <Layers className="w-4 h-4 text-[#4D7C0F] shrink-0" />
              </a>
            </div>

            <div className="hidden lg:flex justify-center text-[#98A68F]">
              <ArrowRight className="w-4 h-4" />
            </div>

            <div className="lg:col-span-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
              <a
                href="#section-noise-filter"
                className="flex items-center justify-between gap-2 bg-[#FFF1F2] hover:bg-[#FFE4E6] border border-[#FECDD3] rounded-xl px-3.5 py-2.5 transition-colors"
              >
                <div>
                  <span className="text-xs font-bold text-[#BE123C] block">
                    노이즈 필터 (3종 제외)
                  </span>
                  <span className="text-[11px] text-[#5A665C]">착시 지표 메인 판정 배제</span>
                </div>
                <Filter className="w-3.5 h-3.5 text-[#E11D48] shrink-0" />
              </a>
              <a
                href="#section-diagnostic-matrix"
                className="flex items-center justify-between gap-2 bg-[#132118] hover:bg-[#1B2F22] border border-[#2A4534] rounded-xl px-3.5 py-2.5 transition-colors"
              >
                <div>
                  <span className="text-xs font-bold text-[#84CC16] block">
                    2×2 복기 진단 결론
                  </span>
                  <span className="text-[11px] text-[#A3B8A9]">팀·개인 원인 분리 리포트</span>
                </div>
                <CheckCircle2 className="w-4 h-4 text-[#84CC16] shrink-0" />
              </a>
            </div>
          </div>

          {/* Live Sample Evidence Bar */}
          <div className="pt-3 border-t border-[#E1E5DC] flex flex-wrap items-center gap-3 text-xs text-[#5A665C] font-mono tabular-nums">
            <span>
              실측 표본 <strong className="text-[#121A14]">{matches.length}경기</strong>
            </span>
            <span className="text-[#C8D0BF]">·</span>
            <span>
              전적 <strong className="text-[#3F6212]">{wins}승</strong>{' '}
              <strong className="text-[#BE123C]">{losses}패</strong> ({winRate}%)
            </span>
            <span className="text-[#C8D0BF]">·</span>
            <span>
              4대 기둥 3개↑ 충족 시 승률{' '}
              <strong className="text-[#3F6212]">{teamPillarMatchSummary.metWinRate}%</strong> vs
              미달 시{' '}
              <strong className="text-[#BE123C]">{teamPillarMatchSummary.missWinRate}%</strong>
            </span>
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* STEP 2: TEAM WIN PILLARS (Timeline Flow + Spanning Guardrail)    */}
      {/* ================================================================ */}
      <section id="section-team-pillars" className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-[#4D7C0F]" />
              <h3 className="text-sm sm:text-base font-extrabold text-[#121A14]">
                1. 팀 승리 기준 — 4대 기둥 (실제 DB 표본 검증)
              </h3>
            </div>
            <p className="text-xs text-[#5A665C]">
              초반(0~14분) → 중반 오브젝트(14~25분) → 한타·철거(12분+) 순서로 굴러가며, 리스크 관리는 전 구간을 지탱합니다.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setExpandAllPillars((v) => !v);
              setExpandedPillars({});
            }}
            className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-semibold rounded-full bg-white hover:bg-[#ECFCCB] border border-[#E1E5DC] text-[#121A14] cursor-pointer transition-colors"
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
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 items-stretch">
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
                        (p.metWinRate / Math.max(1, p.metWinRate + p.missWinRate)) * 100
                      )
                    )
                  )
                : 50;

            return (
              <div key={p.id} className="flex items-stretch">
                <div
                  id={`pillar-card-${p.id}`}
                  onClick={() => togglePillar(p.id)}
                  className={`w-full rp-card p-5 transition-all cursor-pointer flex flex-col justify-between gap-3.5 ${
                    isHighlighted
                      ? 'border-[#84CC16] ring-2 ring-[#84CC16]/35'
                      : 'hover:border-[#C8D0BF]'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#132118] text-xs font-mono font-bold text-[#84CC16]">
                          0{p.order}
                        </span>
                        <div>
                          <h4 className="text-sm font-extrabold text-[#121A14]">{p.title}</h4>
                          <p className="text-[11px] text-[#5A665C]">{p.phaseLabel}</p>
                        </div>
                      </div>
                      {p.winRateGap !== null && (
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold border ${
                            p.winRateGap >= 20
                              ? 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]'
                              : 'bg-[#FEF9C3] text-[#A16207] border-[#FDE047]'
                          }`}
                        >
                          {p.winRateGap >= 0 ? '+' : ''}
                          {p.winRateGap}%p
                        </span>
                      )}
                    </div>

                    <p className="text-xs font-bold text-[#121A14] leading-snug">{p.shortRule}</p>
                  </div>

                  {/* Split Win-Rate Gauge */}
                  <div className="rp-card-subtle p-3 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                      <span className="text-[#3F6212] font-bold">
                        충족 {p.metWinRate ?? '-'}% ({p.metSample})
                      </span>
                      <span className="text-[#BE123C] font-bold">
                        미달 {p.missWinRate ?? '-'}% ({p.missSample})
                      </span>
                    </div>
                    {p.metWinRate !== null && p.missWinRate !== null && (
                      <div className="h-2.5 w-full rounded-full bg-[#E1E5DC] overflow-hidden flex">
                        <div
                          className="bg-[#84CC16] h-full transition-all"
                          style={{ width: `${metSharePct}%` }}
                        />
                        <div className="bg-[#FB7185] h-full flex-1" />
                      </div>
                    )}
                    <div className="flex items-center justify-between text-[11px] font-mono text-[#5A665C]">
                      <span>승리 평균 {p.winAvgDisplay}</span>
                      <span>패배 평균 {p.lossAvgDisplay}</span>
                    </div>
                  </div>

                  {/* Progressive Disclosure Footer */}
                  {expanded ? (
                    <div className="pt-2.5 border-t border-[#E1E5DC] space-y-1.5 text-xs">
                      <p className="text-[#2B372E] leading-relaxed">{p.whyItMatters}</p>
                      <p className="text-[#3F6212] font-bold">실행 규칙: {p.actionRule}</p>
                    </div>
                  ) : (
                    <div className="text-[11px] text-[#5A665C] flex items-center justify-between pt-1">
                      <span>핵심 지표 · {p.metricName}</span>
                      <span className="text-[#4D7C0F] font-semibold">수칙 보기 ▾</span>
                    </div>
                  )}
                </div>

                {idx < timelinePillars.length - 1 && (
                  <div className="hidden lg:flex items-center justify-center pl-2 text-[#98A68F]">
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
            className={`rp-anchor p-5 transition-all cursor-pointer space-y-3 ${
              highlightedPillarId === spanningPillar.id ? 'ring-2 ring-[#84CC16]' : ''
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#84CC16] text-xs font-mono font-extrabold text-[#121A14]">
                  0{spanningPillar.order}
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-bold text-[#F7FAF7]">
                      {spanningPillar.title}
                    </h4>
                    <span className="px-2.5 py-0.5 text-[10px] font-bold rounded-full bg-[#1B2F22] border border-[#2A4534] text-[#FDE047]">
                      전 구간 관통 안전망
                    </span>
                  </div>
                  <p className="text-xs text-[#D9F99D] mt-0.5">
                    {spanningPillar.shortRule}{' '}
                    <span className="text-[#A3B8A9]">· {spanningPillar.question}</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 text-xs font-mono tabular-nums">
                <span className="text-[#84CC16] font-bold">
                  충족 {spanningPillar.metWinRate ?? '-'}% ({spanningPillar.metSample})
                </span>
                <span className="text-[#5A665C]">vs</span>
                <span className="text-[#FB7185] font-bold">
                  미달 {spanningPillar.missWinRate ?? '-'}% ({spanningPillar.missSample})
                </span>
                {spanningPillar.winRateGap !== null && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#84CC16] text-[#121A14] font-extrabold">
                    +{spanningPillar.winRateGap}%p
                  </span>
                )}
              </div>
            </div>

            {isPillarExpanded(spanningPillar.id) && (
              <div className="pt-3 border-t border-[#2A4534] flex flex-wrap justify-between gap-2 text-xs">
                <p className="text-[#A3B8A9]">{spanningPillar.whyItMatters}</p>
                <p className="text-[#84CC16] font-bold">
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
      <section id="section-role-eval" className="rp-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#4D7C0F]" />
              <h3 className="text-sm sm:text-base font-extrabold text-[#121A14]">
                2. 개인 수행 기준 — 2계층 역할 평가 (기본 의무 60점 + 세부 아키타입 40점)
              </h3>
            </div>
            <p className="text-xs text-[#5A665C] leading-relaxed">
              같은 서포터라도 노틸러스(탱커)와 룰루(엔찬터)의 평가 기준은 다릅니다. 포지션과 아키타입을 골라{' '}
              <strong className="text-[#121A14]">실제 100점 평가표</strong>가 어떻게 조합되는지 확인하세요.
            </p>
          </div>

          {/* Guardrail Gate Pill */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FEF9C3] border border-[#FDE047] text-xs text-[#854D0E]">
            <GitBranch className="w-3.5 h-3.5 text-[#A16207] shrink-0" />
            <span>
              <strong>Guardrail Gate:</strong> 기본 의무 2개↑ 미달 → 최고 등급{' '}
              <strong className="text-[#A16207]">B</strong> 상한
            </span>
          </div>
        </div>

        {/* 60:40 Stacked Proportion Bar */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
            <span className="text-[#121A14] font-bold">
              Layer 1 · 포지션 공통 기본 의무 (60점 = 20점 × 3)
            </span>
            <span className="text-[#4D7C0F] font-bold">
              Layer 2 · 챔피언 아키타입 특화 (40점 = 20점 × 2)
            </span>
          </div>
          <div className="h-3 w-full rounded-full overflow-hidden flex bg-[#F2F4F0] border border-[#E1E5DC]">
            <div className="bg-[#132118] h-full" style={{ width: '60%' }} />
            <div className="bg-[#84CC16] h-full" style={{ width: '40%' }} />
          </div>
        </div>

        {/* Master-Detail Role + Archetype Builder */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-4">
            <div className="space-y-2">
              <span className="text-xs font-bold text-[#5A665C]">① 포지션 선택</span>
              <div className="flex flex-wrap gap-1.5">
                {ROLES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => handleSelectRole(r)}
                    className={`px-3.5 py-1.5 text-xs font-bold rounded-full transition-all cursor-pointer ${
                      selectedRole === r
                        ? 'bg-[#132118] text-[#84CC16]'
                        : 'bg-[#F7F8F5] text-[#5A665C] hover:text-[#121A14] border border-[#E1E5DC]'
                    }`}
                  >
                    {ROLE_LABELS[r]}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-bold text-[#5A665C]">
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
                      className={`text-left rounded-2xl p-3 border transition-all cursor-pointer ${
                        isActive
                          ? 'bg-[#ECFCCB]/60 border-[#84CC16] shadow-xs'
                          : 'bg-[#F7F8F5] border-[#E1E5DC] hover:border-[#C8D0BF]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#121A14]">
                          {arch.label}
                        </span>
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-white border border-[#E1E5DC] text-[#3F6212]">
                          {arch.shortTag}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5A665C] mt-1 line-clamp-2">
                        {arch.summary}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Live Scorecard Preview + Radar Chart */}
          <div className="lg:col-span-7 rp-card-subtle p-4 sm:p-5 flex flex-col justify-between gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E1E5DC]">
              <div>
                <span className="text-[11px] font-medium text-[#5A665C]">
                  실제 적용 평가표 &amp; 요구 역량 그래프
                </span>
                <h4 className="text-sm font-extrabold text-[#121A14]">
                  {ROLE_LABELS[selectedRole]} · {activeArchetype?.label}
                </h4>
              </div>
              <span className="px-3 py-1 rounded-full bg-[#132118] text-xs font-mono font-bold text-[#84CC16]">
                TOTAL 100 PTS
              </span>
            </div>

            {/* 5-Axis Radar Chart */}
            <div className="bg-white border border-[#E1E5DC] rounded-2xl p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <span className="text-xs font-bold text-[#121A14]">
                  역할 요구 역량 분포 (기본 의무 vs 아키타입 특화)
                </span>
                <div className="flex items-center gap-3 text-[11px] font-mono">
                  <span className="inline-flex items-center gap-1.5 text-[#121A14] font-semibold">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#132118]" />
                    기본 의무(60)
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[#3F6212] font-semibold">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#84CC16]" />
                    아키타입 포함(100)
                  </span>
                </div>
              </div>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart cx="50%" cy="50%" outerRadius="72%" data={radarData}>
                    <PolarGrid stroke="#E1E5DC" />
                    <PolarAngleAxis
                      dataKey="axis"
                      tick={{ fill: '#5A665C', fontSize: 11, fontWeight: 600 }}
                    />
                    <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                    <Radar
                      name="기본 의무(60점)"
                      dataKey="coreDuty"
                      stroke="#132118"
                      fill="#132118"
                      fillOpacity={0.18}
                      strokeWidth={2}
                    />
                    <Radar
                      name="아키타입 포함(100점)"
                      dataKey="withArchetype"
                      stroke="#4D7C0F"
                      fill="#84CC16"
                      fillOpacity={0.32}
                      strokeWidth={2.2}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#132118',
                        borderColor: '#2A4534',
                        borderRadius: '14px',
                        fontSize: '12px',
                        color: '#F7FAF7',
                      }}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-2">
                <p className="text-xs font-bold text-[#121A14]">기본 의무 3항목 (60점)</p>
                {ROLE_CORE_DUTY_SUMMARY[selectedRole].map((duty) => (
                  <div
                    key={duty}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-[#E1E5DC] text-xs"
                  >
                    <div className="flex items-center gap-1.5 text-[#121A14] font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#132118] shrink-0" />
                      <span>{duty}</span>
                    </div>
                    <span className="text-[11px] font-mono font-bold text-[#121A14]">20점</span>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold text-[#3F6212]">아키타입 특화 2항목 (40점)</p>
                {activeArchetype?.keyMetrics.map((metric) => (
                  <div
                    key={metric}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#ECFCCB]/60 border border-[#BEF264] text-xs"
                  >
                    <div className="flex items-center gap-1.5 text-[#121A14] font-medium">
                      <Sparkles className="w-3.5 h-3.5 text-[#4D7C0F] shrink-0" />
                      <span>{metric}</span>
                    </div>
                    <span className="text-[11px] font-mono font-bold text-[#3F6212]">20점</span>
                  </div>
                ))}
                <div className="rounded-xl bg-[#FEF9C3] border border-[#FDE047] px-3 py-2 text-[11px] text-[#854D0E] leading-relaxed flex items-start gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-[#A16207] shrink-0 mt-0.5" />
                  <span>
                    기본 의무 2개↑ 미달 시 특화 40점이 만점이어도{' '}
                    <strong className="text-[#854D0E]">최고 B등급</strong>으로 제한됩니다.
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* STEP 4: NOISE FILTER                                             */}
      {/* ================================================================ */}
      <section id="section-noise-filter" className="rp-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <EyeOff className="w-4 h-4 text-[#E11D48]" />
            <h3 className="text-sm sm:text-base font-extrabold text-[#121A14]">
              3. 의도적으로 메인 판정에서 제외한 지표 (노이즈 제거)
            </h3>
          </div>
          <span className="text-xs text-[#5A665C]">
            대체 지표를 누르면 위 4대 기둥의 해당 카드로 이동합니다
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {EXCLUDED_NOISE_METRICS.map((item) => (
            <div
              key={item.id}
              className="rp-card-subtle p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-extrabold text-[#121A14] line-through decoration-[#E11D48]/70">
                    {item.name}
                  </p>
                  <AlertTriangle className="w-3.5 h-3.5 text-[#E11D48] shrink-0 mt-0.5" />
                </div>
                <p className="text-[11px] text-[#5A665C] italic">{item.mythBelief}</p>
                <p className="text-xs text-[#2B372E] leading-relaxed pt-1">{item.reason}</p>
              </div>

              <button
                type="button"
                onClick={() => handleJumpToPillar(item.replacedByPillarId)}
                className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold bg-[#ECFCCB] hover:bg-[#D9F99D] border border-[#BEF264] text-[#3F6212] transition-colors cursor-pointer"
              >
                ↑ {item.replacedByLabel}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* ================================================================ */}
      {/* STEP 5: 2x2 DIAGNOSTIC QUADRANT                                  */}
      {/* ================================================================ */}
      <section id="section-diagnostic-matrix" className="rp-card p-5 sm:p-6 space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-[#4D7C0F]" />
            <h3 className="text-sm sm:text-base font-extrabold text-[#121A14]">
              4. 실전 복기 가이드 — 2×2 팀×개인 진단 사분면
            </h3>
          </div>
          <p className="text-xs text-[#5A665C]">
            경기 결과는 <strong className="text-[#121A14]">팀 4대 기둥(가로축)</strong>과{' '}
            <strong className="text-[#121A14]">개인 2계층 등급(세로축)</strong>의 조합으로 4가지 복기 시나리오로 나뉩니다.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="lg:col-span-7 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono text-[#5A665C] px-1">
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
                    className={`text-left rounded-2xl p-4 border transition-all cursor-pointer space-y-1.5 ${
                      isSelected
                        ? q.activeClass
                        : 'bg-[#F7F8F5] border-[#E1E5DC] hover:border-[#C8D0BF]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-xs font-extrabold ${q.toneClass}`}>
                        {q.title}
                      </span>
                      <span className="text-[10px] font-mono text-[#5A665C]">
                        {q.badge}
                      </span>
                    </div>
                    <p className="text-xs text-[#2B372E] leading-relaxed">{q.summary}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 rp-anchor p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#2A4534]">
                <span className="text-sm font-bold text-[#84CC16]">
                  {selectedQuadrant.title}
                </span>
                <span className="px-2.5 py-0.5 text-[10px] font-mono rounded-full bg-[#1B2F22] border border-[#2A4534] text-[#D9F99D]">
                  {selectedQuadrant.badge}
                </span>
              </div>

              <div className="space-y-1">
                <p className="text-[11px] font-semibold text-[#A3B8A9]">
                  이 경기를 어떻게 해석해야 하나요?
                </p>
                <p className="text-xs text-[#F7FAF7] leading-relaxed">
                  {selectedQuadrant.howToRead}
                </p>
              </div>

              <div className="rp-anchor-sub p-3.5 space-y-1">
                <p className="text-[11px] font-bold text-[#84CC16]">추천 복기 액션</p>
                <p className="text-xs text-[#D9F99D] leading-relaxed">
                  {selectedQuadrant.nextAction}
                </p>
              </div>
            </div>

            {onGoToLatestMatch && (
              <button
                type="button"
                onClick={onGoToLatestMatch}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-full bg-[#84CC16] hover:bg-[#9BE22B] text-[#121A14] transition-colors cursor-pointer"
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
