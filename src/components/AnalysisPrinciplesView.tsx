import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  EyeOff,
  Layers,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Target,
  Users,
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
} from '../lib/championArchetypes';
import { EXCLUDED_NOISE_METRICS } from '../lib/winPillars';
import {
  COMPETENCY_BLUEPRINTS,
  computeTeamKpiWinEvidence,
  DUAL_AXIS_PATTERNS_SPEC,
  KPI_BASELINE_SPEC,
  PERSONAL_CONTRIB_BASELINE_SPEC,
  ROLE_CORE_LAYER2_SPEC,
  scoreToBand,
  type DualAxisPatternId,
} from '../lib/kpiCrossDiagnosis';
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
  onGoToOverview?: () => void;
}

const COMMON_LAYER1_IDS = new Set([
  'ind_gd_csd_15',
  'ind_cspm',
  'ind_solo_deaths',
  'ind_vspm',
]);

const GRADE_BANDS = [
  { grade: 'S', range: '90 ~ 100', label: '최상', tone: 'text-[#3F6212]' },
  { grade: 'A', range: '80 ~ 89', label: '안정', tone: 'text-[#4D7C0F]' },
  { grade: 'B', range: '70 ~ 79', label: '양호', tone: 'text-[#0369A1]' },
  { grade: 'C', range: '55 ~ 69', label: '보완 필요', tone: 'text-[#A16207]' },
  { grade: 'D', range: '0 ~ 54', label: '집중 교정', tone: 'text-[#BE123C]' },
];

export const AnalysisPrinciplesView: React.FC<AnalysisPrinciplesViewProps> = ({
  matches,
  onGoToLatestMatch,
  onGoToOverview,
}) => {
  const [selectedRole, setSelectedRole] = useState<Role>('SUP');
  const [selectedArchetypeId, setSelectedArchetypeId] =
    useState<ChampionArchetypeId>('sup_tank');
  const [selectedPatternId, setSelectedPatternId] =
    useState<DualAxisPatternId>('solo_play');

  // Dual-Axis Live Simulator state (Individual Total 100 vs Team/Contribution 100)
  const [simIndScore, setSimIndScore] = useState(82);
  const [simContribScore, setSimContribScore] = useState(58);

  const wins = matches.filter((m) => m.win).length;
  const losses = matches.length - wins;
  const winRate =
    matches.length > 0 ? Math.round((wins / matches.length) * 100) : 0;

  const teamKpiEvidenceMap = useMemo(() => {
    const list = computeTeamKpiWinEvidence(matches);
    return new Map(list.map((item) => [item.kpiId, item]));
  }, [matches]);

  const roleArchetypes = useMemo(
    () =>
      Object.values(ARCHETYPE_CATALOG).filter((a) => a.role === selectedRole),
    [selectedRole]
  );

  const activeArchetype = useMemo(() => {
    const found = roleArchetypes.find((a) => a.id === selectedArchetypeId);
    return found || roleArchetypes[0];
  }, [roleArchetypes, selectedArchetypeId]);

  const archetypeRadarData = useMemo(
    () =>
      getArchetypeRadarData(
        selectedRole,
        activeArchetype?.id || selectedArchetypeId
      ),
    [selectedRole, activeArchetype, selectedArchetypeId]
  );

  const handleSelectRole = (role: Role) => {
    setSelectedRole(role);
    const first = Object.values(ARCHETYPE_CATALOG).find((a) => a.role === role);
    if (first) setSelectedArchetypeId(first.id);
  };

  // Dual-axis simulator verdict
  const simVerdict = useMemo(() => {
    const indBand = scoreToBand(simIndScore);
    const contribBand = scoreToBand(simContribScore);
    const gap = simIndScore - simContribScore;

    let patternId: DualAxisPatternId;
    if (simIndScore >= 70 && simContribScore >= 70 && Math.abs(gap) < 15) {
      patternId = 'ideal_sync';
    } else if (
      (simIndScore >= 70 && simContribScore < 70) ||
      (simIndScore >= 65 && gap >= 12)
    ) {
      patternId = 'solo_play';
    } else if (
      (simIndScore < 70 && simContribScore >= 70) ||
      (simContribScore >= 65 && gap <= -12)
    ) {
      patternId = 'over_sacrifice';
    } else {
      patternId = 'both_low';
    }

    const pattern =
      DUAL_AXIS_PATTERNS_SPEC.find((p) => p.id === patternId) ||
      DUAL_AXIS_PATTERNS_SPEC[0];

    return { indBand, contribBand, gap, pattern };
  }, [simIndScore, simContribScore]);

  const selectedPattern = useMemo(
    () =>
      DUAL_AXIS_PATTERNS_SPEC.find((p) => p.id === selectedPatternId) ||
      DUAL_AXIS_PATTERNS_SPEC[0],
    [selectedPatternId]
  );

  const commonSpecs = useMemo(
    () =>
      KPI_BASELINE_SPEC.filter(
        (k) => k.group === 'individual' && COMMON_LAYER1_IDS.has(k.id)
      ),
    []
  );

  const teamSpecs = useMemo(
    () => KPI_BASELINE_SPEC.filter((k) => k.group === 'team'),
    []
  );

  return (
    <div className="space-y-6">
      {/* ================================================================ */}
      {/* HEADER CONSTITUTION BRIEFING                                     */}
      {/* ================================================================ */}
      <section className="rp-card rp-microgrid p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E1E5DC]">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-[#5A665C]">
              <span className="inline-flex items-center gap-1.5 font-bold text-[#4D7C0F]">
                <BookOpen className="w-3.5 h-3.5" />
                <span>EVALUATION CONSTITUTION</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                실측 표본 <strong className="text-[#121A14]">{matches.length}경기</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="text-[#3F6212]">{wins}승</strong>{' '}
                <strong className="text-[#BE123C]">{losses}패</strong> ({winRate}%)
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#121A14] leading-snug tracking-tight">
              개인 체급(100점)과 팀 턴 환원(100점)을 중복 없이 따로 재고, 나란히 판독합니다
            </h2>
            <p className="text-xs sm:text-sm text-[#5A665C] leading-relaxed">
              이 페이지는 RiftPulse 전 화면에 동일하게 적용되는{' '}
              <strong className="text-[#121A14]">단일 평가 기준서</strong>입니다.
              두 축 사이에 겹치는 지표가 0개이므로, 개인 토탈 KPI와 팀(기여) KPI를 나란히 비교하면{' '}
              <strong className="text-[#121A14]">개인플레이 성향 · 희생형 · 이상적 싱크</strong>를 착시 없이 구분할 수 있습니다.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onGoToOverview && (
              <button
                type="button"
                onClick={onGoToOverview}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-white hover:bg-[#ECFCCB] border border-[#E1E5DC] text-[#121A14] transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>홈 대시보드 보기</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#4D7C0F]" />
              </button>
            )}
            {onGoToLatestMatch && (
              <button
                type="button"
                onClick={onGoToLatestMatch}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-[#132118] hover:bg-[#1B2F22] text-[#F7FAF7] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5 text-[#84CC16]" />
                <span>경기 리플레이 보기</span>
              </button>
            )}
          </div>
        </div>

        {/* 4-Chapter Quick Navigation Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            {
              href: '#chapter-individual-kpi',
              num: '01',
              title: '개인 토탈 KPI (100점)',
              desc: '롤 공통 40 + 역할 30 + 챔프 성향 30',
            },
            {
              href: '#chapter-team-kpi',
              num: '02',
              title: '팀 · 팀 기여 KPI (100점)',
              desc: '팀 운영 5종 + 본인 팀 기여 5종 + 노이즈 필터',
            },
            {
              href: '#chapter-dual-verdict',
              num: '03',
              title: '종합 점수 · 상태 판독',
              desc: 'S~D 등급 공식 · 단일 4사분면 · 라이브 시뮬레이터',
            },
            {
              href: '#chapter-action-map',
              num: '04',
              title: '개선안 규격 · 페이지 맵',
              desc: 'Top 3 실행 지시 구조 · 화면별 적용 범위',
            },
          ].map((ch) => (
            <a
              key={ch.num}
              href={ch.href}
              className="p-3.5 rounded-2xl bg-white border border-[#E1E5DC] hover:border-[#84CC16] transition-colors space-y-1"
            >
              <div className="flex items-center justify-between text-[11px] font-mono font-bold text-[#4D7C0F]">
                <span>CHAPTER {ch.num}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
              <div className="text-xs font-extrabold text-[#121A14]">{ch.title}</div>
              <p className="text-[11px] text-[#5A665C] leading-snug">{ch.desc}</p>
            </a>
          ))}
        </div>
      </section>

      {/* ================================================================ */}
      {/* CHAPTER 01: 개인 토탈 KPI (100점 = 공통 40 + 역할 30 + 성향 30)   */}
      {/* ================================================================ */}
      <section id="chapter-individual-kpi" className="rp-card p-5 sm:p-7 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E1E5DC]">
          <div className="space-y-1 max-w-3xl">
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#4D7C0F]">
              <Layers className="w-3.5 h-3.5" />
              <span>CHAPTER 01 · INDIVIDUAL TOTAL KPI (100 PTS)</span>
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold text-[#121A14] tracking-tight">
              1. 개인 토탈 KPI — 내 체급과 포지션 · 챔프 본분 (100점)
            </h3>
            <p className="text-xs text-[#5A665C] leading-relaxed">
              개인 토탈 KPI는 오직 <strong className="text-[#121A14]">본인이 라인전·성장·생존·챔피언 고유 역할에서 해야 할 몫</strong>만 측정합니다.
              팀 합류나 오브젝트 기여 지표는 02장(팀 기여 축)으로 완전히 분리해 중복 채점을 차단했습니다.
            </p>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-[#FEF9C3]/75 border border-[#FDE047] text-xs text-[#854D0E] flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#A16207] shrink-0" />
            <span>
              <strong>Guardrail:</strong> 공통·역할 지표 2개↑ 미달 시 최고 <strong>B등급</strong> 상한
            </span>
          </div>
        </div>

        {/* 40 : 30 : 30 Stacked Bar */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
            <span className="font-bold text-[#121A14]">
              Layer 1 · 롤 공통 최소 (40점)
            </span>
            <span className="font-bold text-[#3F6212]">
              Layer 2 · 역할별 핵심 (30점)
            </span>
            <span className="font-bold text-[#0369A1]">
              Layer 3 · 챔프 성향별 특화 (30점)
            </span>
          </div>
          <div className="h-3 w-full rounded-full overflow-hidden flex bg-[#F2F4F0] border border-[#E1E5DC]">
            <div className="bg-[#132118] h-full" style={{ width: '40%' }} />
            <div className="bg-[#84CC16] h-full" style={{ width: '30%' }} />
            <div className="bg-[#0284C7] h-full" style={{ width: '30%' }} />
          </div>
        </div>

        {/* Layer 1: Common Roll Minimum 4 KPIs (40 pts) */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h4 className="text-sm font-extrabold text-[#121A14]">
              Layer 1. 롤 공통 최소 KPI (40점 = 4항목 × 10점)
            </h4>
            <span className="text-xs text-[#5A665C]">
              포지션·챔프와 무관하게 누구나 지켜야 할 최소 마지노선
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {commonSpecs.map((item, idx) => (
              <div
                key={item.id}
                className="p-4 rounded-2xl bg-[#F7F8F5] border border-[#E1E5DC] flex flex-col justify-between gap-2"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-mono text-[#5A665C]">
                    <span className="font-bold text-[#4D7C0F]">공통 0{idx + 1}</span>
                    <span className="font-bold text-[#121A14]">10점</span>
                  </div>
                  <div className="text-xs font-extrabold text-[#121A14]">
                    {item.name}
                  </div>
                  <div className="text-[11px] font-mono font-bold text-[#3F6212]">
                    {item.baseline}
                  </div>
                </div>
                <p className="text-[11px] text-[#5A665C] leading-relaxed pt-2 border-t border-[#E1E5DC]">
                  {item.flexibilityNote}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Layer 2 + Layer 3 Interactive Explorer (Role 30 + Archetype 30) */}
        <div className="pt-2 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h4 className="text-sm font-extrabold text-[#121A14]">
              Layer 2 (역할별 30점) + Layer 3 (챔프 성향별 30점) 조합 탐색기
            </h4>
            <span className="text-xs text-[#5A665C]">
              포지션과 챔프 성향을 선택하면 실제 적용되는 60점 세부 기준을 확인할 수 있습니다
            </span>
          </div>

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
                      className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap ${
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
                  ② 챔프 성향(아키타입) 선택 ({roleArchetypes.length}종)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
                  {roleArchetypes.map((arch) => {
                    const isActive = activeArchetype?.id === arch.id;
                    return (
                      <button
                        key={arch.id}
                        type="button"
                        onClick={() => setSelectedArchetypeId(arch.id)}
                        className={`text-left rounded-2xl p-3 border transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[#ECFCCB]/60 border-[#84CC16]'
                            : 'bg-[#F7F8F5] border-[#E1E5DC] hover:border-[#C8D0BF]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-[#121A14]">
                            {arch.label}
                          </span>
                          <span className="text-[11px] font-mono font-bold text-[#3F6212]">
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

            <div className="lg:col-span-7 bg-[#FAFBF9] border border-[#E1E5DC] rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-[#E1E5DC]">
                <div>
                  <span className="text-[11px] font-mono text-[#5A665C]">
                    {ROLE_LABELS[selectedRole]} · {activeArchetype?.label}
                  </span>
                  <h5 className="text-sm font-extrabold text-[#121A14]">
                    실제 적용 세부 기준 (역할 30점 + 챔프 성향 30점)
                  </h5>
                </div>
                <span className="font-mono text-xs font-extrabold text-[#4D7C0F] tabular-nums">
                  공통 40 + 역할 30 + 성향 30 = 100점
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Layer 2 Role Core (30 pts) */}
                <div className="space-y-2">
                  <p className="text-xs font-bold text-[#3F6212]">
                    Layer 2 · {ROLE_LABELS[selectedRole]} 역할 핵심 (30점)
                  </p>
                  {ROLE_CORE_LAYER2_SPEC[selectedRole].map((item) => (
                    <div
                      key={item.label}
                      className="p-3 rounded-xl bg-white border border-[#E1E5DC] space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-[#121A14]">{item.label}</span>
                        <span className="font-mono text-[11px] font-bold text-[#3F6212]">
                          15점
                        </span>
                      </div>
                      <div className="text-[11px] font-mono font-semibold text-[#4D7C0F]">
                        {item.baseline}
                      </div>
                      <p className="text-[11px] text-[#5A665C] leading-snug">
                        {item.desc}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Layer 3 Archetype Spec (30 pts) */}
                <div className="space-y-2">
                  <p className="text-xs font-bold text-[#0369A1]">
                    Layer 3 · 챔프 성향 특화 (30점)
                  </p>
                  {activeArchetype?.keyMetrics.map((metric) => (
                    <div
                      key={metric}
                      className="p-3 rounded-xl bg-[#ECFCCB]/45 border border-[#BEF264] space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5 font-bold text-[#121A14]">
                          <Sparkles className="w-3.5 h-3.5 text-[#4D7C0F] shrink-0" />
                          <span>{metric}</span>
                        </div>
                        <span className="font-mono text-[11px] font-bold text-[#0369A1]">
                          15점
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5A665C]">
                        선택한 챔피언 성향({activeArchetype.shortTag})에 맞춘 실측 특화 지표
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Archetype Shape Radar */}
              <div className="bg-white border border-[#E1E5DC] rounded-2xl p-3">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-xs font-bold text-[#121A14]">
                    {ROLE_LABELS[selectedRole]} · {activeArchetype?.label} 요구 역량 형태
                  </span>
                  <span className="text-[11px] font-mono text-[#5A665C]">
                    진한 선: 역할 기본 · 연두 영역: 챔프 성향 포함
                  </span>
                </div>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart
                      cx="50%"
                      cy="50%"
                      outerRadius="72%"
                      data={archetypeRadarData}
                    >
                      <PolarGrid stroke="#E1E5DC" />
                      <PolarAngleAxis
                        dataKey="axis"
                        tick={{ fill: '#5A665C', fontSize: 11, fontWeight: 600 }}
                      />
                      <PolarRadiusAxis
                        domain={[0, 100]}
                        tick={false}
                        axisLine={false}
                      />
                      <Radar
                        name="역할 기본"
                        dataKey="coreDuty"
                        stroke="#132118"
                        fill="#132118"
                        fillOpacity={0.14}
                        strokeWidth={1.8}
                      />
                      <Radar
                        name="성향 포함"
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
                          borderRadius: '12px',
                          fontSize: '12px',
                          color: '#F7FAF7',
                        }}
                      />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* CHAPTER 02: 팀 KPI 5종 (DB 승률 검증) + 본인 팀 기여 KPI 5종 + 노이즈 */}
      {/* ================================================================ */}
      <section id="chapter-team-kpi" className="rp-card p-5 sm:p-7 space-y-6">
        <div className="space-y-1 pb-4 border-b border-[#E1E5DC]">
          <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#4D7C0F]">
            <Users className="w-3.5 h-3.5" />
            <span>CHAPTER 02 · TEAM &amp; CONTRIBUTION KPI (100 PTS)</span>
          </div>
          <h3 className="text-lg sm:text-xl font-extrabold text-[#121A14] tracking-tight">
            2. 팀 KPI &amp; 본인 팀 기여 KPI — 성장을 팀 승리로 환원했는가 (100점)
          </h3>
          <p className="text-xs text-[#5A665C] leading-relaxed">
            홈 대시보드·리플레이에서는 <strong className="text-[#121A14]">팀 전체 5인 운영 KPI 5종(실제 DB 승률 검증 포함)</strong>을,
            멤버 개인 페이지에서는 남의 성적(팀운)을 배제한{' '}
            <strong className="text-[#121A14]">본인 팀 기여 KPI 5종</strong>을 개인 토탈 KPI와 나란히 보여줍니다.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Left: Team Macro KPI 5 (with real DB Win-Rate proof absorbed from old 4 Pillars) */}
          <div className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <h4 className="text-sm font-extrabold text-[#121A14]">
                A. 팀 운영 KPI 5종 (홈 대시보드 · 리플레이 기준)
              </h4>
              <span className="text-[11px] font-mono text-[#5A665C]">
                5항목 × 20점 = 100점
              </span>
            </div>
            <div className="divide-y divide-[#E1E5DC] border border-[#E1E5DC] rounded-2xl bg-white overflow-hidden">
              {teamSpecs.map((item) => {
                const ev = teamKpiEvidenceMap.get(item.id);
                const metShare =
                  ev && ev.metWinRate !== null && ev.missWinRate !== null
                    ? Math.max(
                        12,
                        Math.min(
                          88,
                          Math.round(
                            (ev.metWinRate /
                              Math.max(1, ev.metWinRate + ev.missWinRate)) *
                              100
                          )
                        )
                      )
                    : null;
                return (
                  <div key={item.id} className="p-3.5 space-y-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#121A14]">
                        {item.name}
                      </span>
                      <span className="text-[11px] font-mono font-bold text-[#3F6212] tabular-nums">
                        {item.baseline}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#5A665C] leading-relaxed">
                      {item.flexibilityNote}
                    </p>
                    {ev && (ev.metSample > 0 || ev.missSample > 0) && (
                      <div className="pt-1.5 space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                          <span className="text-[#3F6212] font-semibold">
                            DB 충족 승률 {ev.metWinRate ?? '-'}% ({ev.metSample}판)
                          </span>
                          <span className="text-[#BE123C] font-semibold">
                            미달 {ev.missWinRate ?? '-'}% ({ev.missSample}판)
                          </span>
                          {ev.winRateGap !== null && (
                            <span
                              className={`font-extrabold ${
                                ev.winRateGap >= 0
                                  ? 'text-[#3F6212]'
                                  : 'text-[#BE123C]'
                              }`}
                            >
                              {ev.winRateGap >= 0 ? '+' : ''}
                              {ev.winRateGap}%p
                            </span>
                          )}
                        </div>
                        {metShare !== null && (
                          <div className="h-1.5 w-full rounded-full bg-[#E1E5DC] overflow-hidden flex">
                            <div
                              className="bg-[#84CC16] h-full"
                              style={{ width: `${metShare}%` }}
                            />
                            <div className="bg-[#FB7185] h-full flex-1" />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Personal Team-Contribution KPI 5 (Member Page Exclusive) */}
          <div className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <h4 className="text-sm font-extrabold text-[#121A14]">
                B. 본인 팀 기여 KPI 5종 (멤버 페이지 전용 · 팀운 배제)
              </h4>
              <span className="text-[11px] font-mono text-[#5A665C]">
                5항목 × 20점 = 100점
              </span>
            </div>
            <div className="divide-y divide-[#E1E5DC] border border-[#E1E5DC] rounded-2xl bg-white overflow-hidden">
              {PERSONAL_CONTRIB_BASELINE_SPEC.map((item, idx) => (
                <div key={item.id} className="p-3.5 space-y-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#121A14]">
                      <span className="font-mono text-[#4D7C0F] mr-1.5">
                        0{idx + 1}
                      </span>
                      {item.name}
                    </span>
                    <span className="text-[11px] font-mono font-bold text-[#3F6212] tabular-nums">
                      {item.baseline}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#5A665C] leading-relaxed">
                    {item.whyTeamContrib}
                  </p>
                </div>
              ))}
            </div>
            <div className="p-3.5 rounded-2xl bg-[#ECFCCB]/45 border border-[#BEF264] text-xs text-[#2B372E] leading-relaxed">
              <strong className="text-[#3F6212]">왜 중복이 생기지 않나요?</strong>{' '}
              01장(개인 토탈)은 <strong>내 체급·라인전·챔프 본분</strong>만 재고, 위 5종은{' '}
              <strong>오브젝트 직전 생존·교전 합류·제어와드 분담·포탑/오브젝트 전환·한타 생존</strong>만 재므로 지표가 단 1개도 겹치지 않습니다.
            </div>
          </div>
        </div>

        {/* Noise Filter (Preserved Unique Asset) */}
        <div className="pt-4 border-t border-[#E1E5DC] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <EyeOff className="w-4 h-4 text-[#E11D48]" />
              <h4 className="text-sm font-extrabold text-[#121A14]">
                메인 판정에서 의도적으로 제외한 노이즈 지표 (3종)
              </h4>
            </div>
            <span className="text-xs text-[#5A665C]">
              착시를 유발하는 지표는 점수 계산에서 제외합니다
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {EXCLUDED_NOISE_METRICS.map((item) => (
              <div
                key={item.id}
                className="p-4 rounded-2xl bg-[#F7F8F5] border border-[#E1E5DC] flex flex-col justify-between gap-2.5"
              >
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-extrabold text-[#121A14] line-through decoration-[#E11D48]/70">
                      {item.name}
                    </p>
                    <AlertTriangle className="w-3.5 h-3.5 text-[#E11D48] shrink-0 mt-0.5" />
                  </div>
                  <p className="text-[11px] text-[#5A665C] italic">{item.mythBelief}</p>
                  <p className="text-xs text-[#2B372E] leading-relaxed pt-1">
                    {item.reason}
                  </p>
                </div>
                <div className="text-[11px] font-bold text-[#3F6212] pt-2 border-t border-[#E1E5DC]">
                  대체 기준: {item.replacedByLabel}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* CHAPTER 03: 두 축 종합 판독 · 등급 공식 · 라이브 시뮬레이터       */}
      {/* ================================================================ */}
      <section id="chapter-dual-verdict" className="rp-card p-5 sm:p-7 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E1E5DC]">
          <div className="space-y-1 max-w-3xl">
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#4D7C0F]">
              <Target className="w-3.5 h-3.5" />
              <span>CHAPTER 03 · DUAL-AXIS VERDICT &amp; SIMULATOR</span>
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold text-[#121A14] tracking-tight">
              3. 종합 점수 · 상태 판독 공식 (단일 4사분면)
            </h3>
            <p className="text-xs text-[#5A665C] leading-relaxed">
              개인 토탈 KPI와 팀(기여) KPI는 평균 내지 않고{' '}
              <strong className="text-[#121A14]">두 점수의 쌍</strong>으로 판독합니다.
              실제 대시보드와 멤버 페이지에서는 이 결론 판정이 항상 화면 최상단에 먼저 표시됩니다.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSimIndScore(82);
              setSimContribScore(58);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-[#F7F8F5] hover:bg-[#ECFCCB] border border-[#E1E5DC] text-[#121A14] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#5A665C]" />
            <span>시뮬레이터 초기화</span>
          </button>
        </div>

        {/* 100-Point Grade Scale Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {GRADE_BANDS.map((b) => (
            <div
              key={b.grade}
              className="p-3 rounded-2xl bg-[#F7F8F5] border border-[#E1E5DC] flex items-center justify-between gap-2 font-mono tabular-nums"
            >
              <div>
                <div className={`text-base font-extrabold ${b.tone}`}>
                  {b.grade}
                </div>
                <div className="text-[11px] text-[#5A665C]">{b.range}점</div>
              </div>
              <span className="text-xs font-sans font-bold text-[#121A14]">
                {b.label}
              </span>
            </div>
          ))}
        </div>

        {/* Interactive 4-Quadrant Selector (7 cols) + Live Dual-Axis Simulator (5 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-7 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {DUAL_AXIS_PATTERNS_SPEC.map((p) => {
                const active = selectedPatternId === p.id;
                const accent =
                  p.id === 'ideal_sync'
                    ? 'text-[#3F6212]'
                    : p.id === 'solo_play'
                      ? 'text-[#0369A1]'
                      : p.id === 'over_sacrifice'
                        ? 'text-[#A16207]'
                        : 'text-[#BE123C]';
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSelectedPatternId(p.id);
                      if (p.id === 'ideal_sync') {
                        setSimIndScore(86);
                        setSimContribScore(84);
                      } else if (p.id === 'solo_play') {
                        setSimIndScore(84);
                        setSimContribScore(56);
                      } else if (p.id === 'over_sacrifice') {
                        setSimIndScore(56);
                        setSimContribScore(82);
                      } else {
                        setSimIndScore(50);
                        setSimContribScore(48);
                      }
                    }}
                    className={`text-left p-4 rounded-2xl border transition-colors cursor-pointer space-y-1.5 ${
                      active
                        ? 'bg-[#ECFCCB]/50 border-[#84CC16]'
                        : 'bg-[#F7F8F5] border-[#E1E5DC] hover:border-[#C8D0BF]'
                    }`}
                  >
                    <div className={`text-[11px] font-mono font-bold ${accent}`}>
                      {p.axisTag}
                    </div>
                    <div className="text-xs font-extrabold text-[#121A14]">
                      {p.title}
                    </div>
                    <p className="text-[11px] text-[#2B372E] leading-relaxed">
                      {p.summary}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="p-4 rounded-2xl bg-[#FAFBF9] border border-[#E1E5DC] space-y-1 text-xs">
              <div className="font-bold text-[#3F6212]">
                선택 시나리오 처방 ({selectedPattern.title})
              </div>
              <p className="text-[#2B372E] leading-relaxed">
                {selectedPattern.actionGuide}
              </p>
            </div>
          </div>

          {/* Right: Deep Forest Ink Live Dual-Axis Simulator */}
          <div className="lg:col-span-5 rp-anchor p-5 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-2.5 border-b border-[#2A4534]">
                <span className="font-mono text-xs font-bold text-[#84CC16]">
                  LIVE DUAL-AXIS SIMULATOR
                </span>
                <span className="text-[11px] text-[#A3B8A9]">
                  슬라이더로 직접 판독 확인
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 font-mono tabular-nums">
                <div className="rp-anchor-sub p-3 space-y-0.5">
                  <span className="text-[10px] text-[#A3B8A9] block">
                    개인 토탈 KPI
                  </span>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-extrabold text-[#84CC16]">
                      {simVerdict.indBand.score}
                    </span>
                    <span className="text-xs font-bold text-[#D9F99D]">
                      {simVerdict.indBand.grade} · {simVerdict.indBand.statusLabel}
                    </span>
                  </div>
                </div>
                <div className="rp-anchor-sub p-3 space-y-0.5">
                  <span className="text-[10px] text-[#A3B8A9] block">
                    팀 · 본인 팀 기여 KPI
                  </span>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-extrabold text-[#F7FAF7]">
                      {simVerdict.contribBand.score}
                    </span>
                    <span className="text-xs font-bold text-[#A3B8A9]">
                      {simVerdict.contribBand.grade} ·{' '}
                      {simVerdict.contribBand.statusLabel}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#F7FAF7] font-medium">
                      축 A. 개인 토탈 KPI (공통+역할+성향)
                    </span>
                    <span className="font-mono font-bold text-[#84CC16] tabular-nums">
                      {simIndScore}점
                    </span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={100}
                    step={2}
                    value={simIndScore}
                    onChange={(e) => setSimIndScore(Number(e.target.value))}
                    className="w-full accent-[#84CC16] cursor-pointer"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#F7FAF7] font-medium">
                      축 B. 팀 · 본인 팀 기여 KPI
                    </span>
                    <span className="font-mono font-bold text-[#F7FAF7] tabular-nums">
                      {simContribScore}점
                    </span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={100}
                    step={2}
                    value={simContribScore}
                    onChange={(e) => setSimContribScore(Number(e.target.value))}
                    className="w-full accent-[#84CC16] cursor-pointer"
                  />
                </div>
              </div>
            </div>

            <div className="rp-anchor-sub p-3.5 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                <span className="font-bold text-[#84CC16]">
                  판정: {simVerdict.pattern.title}
                </span>
                <span className="text-[#A3B8A9]">
                  괴리 {simVerdict.gap >= 0 ? '+' : ''}
                  {simVerdict.gap}점
                </span>
              </div>
              <p className="text-xs text-[#D9E5DC] leading-relaxed">
                {simVerdict.pattern.actionGuide}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* CHAPTER 04: 5대 역량 체크리스트 · 개선안 규격 · 페이지별 적용 맵  */}
      {/* ================================================================ */}
      <section id="chapter-action-map" className="rp-card p-5 sm:p-7 space-y-6">
        <div className="space-y-1 pb-4 border-b border-[#E1E5DC]">
          <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#4D7C0F]">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>CHAPTER 04 · ACTION SPEC &amp; PAGE APPLICATION MAP</span>
          </div>
          <h3 className="text-lg sm:text-xl font-extrabold text-[#121A14] tracking-tight">
            4. 개선안 생성 규격 &amp; 전 페이지 적용 구조
          </h3>
          <p className="text-xs text-[#5A665C] leading-relaxed">
            모든 분석 화면은{' '}
            <strong className="text-[#121A14]">
              ① 종합 점수·상태 결론 → ② 세부 지표 차트 → ③ Top 3 개선안([상황 · 기존 문제 · 개선 행동])
            </strong>{' '}
            순서로 통일됩니다.
          </p>
        </div>

        {/* 5 Competencies Diagnostic Tags */}
        <div className="space-y-2.5">
          <h4 className="text-sm font-extrabold text-[#121A14]">
            핵심 5대 역량 체크리스트 (개선안 분류 태그)
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5">
            {COMPETENCY_BLUEPRINTS.map((comp) => (
              <div
                key={comp.id}
                className="p-3.5 rounded-2xl bg-[#F7F8F5] border border-[#E1E5DC] space-y-1.5"
              >
                <div className="font-mono text-[11px] font-bold text-[#4D7C0F]">
                  0{comp.order}
                </div>
                <div className="text-xs font-extrabold text-[#121A14]">
                  {comp.title}
                </div>
                <p className="text-[11px] text-[#5A665C] leading-relaxed">
                  {comp.checkQuestion}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* 3-Page Application Map */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          <div className="p-4 rounded-2xl bg-[#FAFBF9] border border-[#E1E5DC] space-y-2">
            <div className="text-[11px] font-mono font-bold text-[#4D7C0F]">
              PAGE 01 · 멤버 개인 페이지
            </div>
            <div className="text-sm font-extrabold text-[#121A14]">
              개인 토탈 KPI × 본인 팀 기여 KPI
            </div>
            <p className="text-xs text-[#5A665C] leading-relaxed">
              남의 성적(팀운)을 제외하고 내 3계층 개인 점수(100)와 내 팀 기여 점수(100)를 나란히 진단해 개인플레이 여부를 판별하고, Top 3 개선안을 내 성장 미션으로 바로 등록합니다.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[#FAFBF9] border border-[#E1E5DC] space-y-2">
            <div className="text-[11px] font-mono font-bold text-[#4D7C0F]">
              PAGE 02 · 홈 대시보드
            </div>
            <div className="text-sm font-extrabold text-[#121A14]">
              팀 운영 KPI 5종 × 6인 교차 맵
            </div>
            <p className="text-xs text-[#5A665C] leading-relaxed">
              팀 종합 점수(100)와 4사분면 교차 맵을 최상단에 배치해 어느 시간대·어느 멤버 구간에서 운영 턴이 새는지 확인하고, 팀 체크리스트에 즉시 반영합니다.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[#FAFBF9] border border-[#E1E5DC] space-y-2">
            <div className="text-[11px] font-mono font-bold text-[#4D7C0F]">
              PAGE 03 · 경기 리플레이 (04 KPI 탭)
            </div>
            <div className="text-sm font-extrabold text-[#121A14]">
              단판 팀 × 개인 5인 정밀 복기
            </div>
            <p className="text-xs text-[#5A665C] leading-relaxed">
              방금 끝난 1경기의 팀 100점·개인 100점과 0~14분/14~25분/25분+ 흐름 붕괴 지점을 분리해 다음 판 즉시 실행할 행동 3가지를 제시합니다.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
