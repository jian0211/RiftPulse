import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPlus,
  Database,
  HelpCircle,
  Layers,
  MinusCircle,
  ShieldAlert,
  Target,
  Users,
} from 'lucide-react';
import {
  computeKpiCrossDiagnosis,
  type KpiHorizon,
  type KpiScorecardRow,
  type KpiStatus,
  type MemberCrossProfile,
  type TopActionItem,
} from '../lib/kpiCrossDiagnosis';
import { getKpiMetricExplanation } from '../lib/kpiMetricGlossary';
import {
  ROLE_LABELS,
  type AnalyzedMatch,
  type DifficultyLevel,
  type MetricKey,
  type Role,
  type RosterMember,
} from '../types/analytics';

export interface KpiActionPayload {
  metricKey: MetricKey;
  difficulty: DifficultyLevel;
  targetScope: string;
  targetName: string;
  title: string;
  currentValue: string;
  goalValue: string;
  howToExecute: string;
}

interface KpiCrossDiagnosisPanelProps {
  mode: 'overview' | 'individual' | 'match';
  matches: AnalyzedMatch[];
  roster: RosterMember[];
  /** Used in individual mode (locked memberKey) */
  memberKey?: string;
  /** Used in match mode (locked single matchId) */
  matchId?: string;
  /** Optional externally synced horizon (e.g. OverviewView's recent5/all toggle) */
  externalHorizon?: 'recent5' | 'all';
  /** Optional side panel placed beside Step 3 Action Items (e.g. Personal Growth Missions) */
  actionSidePanel?: React.ReactNode;
  /** Titles already registered in the checklist to disable duplicate adds */
  existingActionTitles?: Set<string>;
  onSelectMember?: (memberKey: string) => void;
  onGoToPrinciples?: () => void;
  onAddAction?: (payload: KpiActionPayload) => Promise<void> | void;
}

const COMP_SHORT_LABELS: Record<string, string> = {
  laning_wave: '라인전·웨이브',
  map_vision: '맵리딩·시야',
  objective_side: '오브젝트·사이드',
  combat_positioning: '교전 포지셔닝',
  death_control: '데스 관리',
};

function statusMeta(status: KpiStatus) {
  switch (status) {
    case 'pass':
      return {
        label: '충족',
        text: 'text-[#3F6212]',
        fill: '#84CC16',
        stroke: '#4D7C0F',
        icon: CheckCircle2,
      };
    case 'warn':
      return {
        label: '주의',
        text: 'text-[#A16207]',
        fill: '#EAB308',
        stroke: '#CA8A04',
        icon: AlertTriangle,
      };
    case 'fail':
      return {
        label: '미달',
        text: 'text-[#BE123C]',
        fill: '#E11D48',
        stroke: '#BE123C',
        icon: AlertTriangle,
      };
    case 'missing':
    default:
      return {
        label: '누락',
        text: 'text-[#5A665C]',
        fill: '#CBD5E1',
        stroke: '#94A3B8',
        icon: MinusCircle,
      };
  }
}

interface ScatterPoint extends MemberCrossProfile {
  x: number;
  y: number;
  isFocus: boolean;
}

interface BarDatum {
  id: string;
  name: string;
  fullLabel: string;
  pct: number;
  actual: string;
  baseline: string;
  pointsLabel?: string;
  note?: string;
  status: KpiStatus;
  statusLabel: string;
  fill: string;
}

const KpiRowTooltip: React.FC<{
  id: string;
  label: string;
  shortLabel: string;
  baseline: string;
  fallbackNote?: string;
}> = ({ id, label, shortLabel, baseline, fallbackNote }) => {
  const info = getKpiMetricExplanation({ id, label, shortLabel, fallbackNote });
  return (
    <span className="group/tip relative inline-flex items-center ml-0.5">
      <button
        type="button"
        aria-label={`${shortLabel} 항목 설명 보기`}
        onClick={(e) => e.currentTarget.focus()}
        className="inline-flex items-center justify-center w-5 h-5 rounded-full text-[#8C998E] hover:text-[#4D7C0F] hover:bg-[#F1F5EC] focus:text-[#4D7C0F] focus:bg-[#F1F5EC] transition-colors cursor-help focus:outline-none focus-visible:ring-2 focus-visible:ring-[#84CC16]"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>
      <div
        role="tooltip"
        className="pointer-events-none invisible opacity-0 group-hover/tip:visible group-hover/tip:opacity-100 group-focus-within/tip:visible group-focus-within/tip:opacity-100 transition-opacity duration-150 absolute right-0 bottom-full mb-2 z-50 w-64 sm:w-72 rounded-xl border border-[#2A4534] bg-[#132118] px-3.5 py-3 text-left font-sans font-normal whitespace-normal text-[11px] leading-relaxed text-[#F7FAF7] shadow-xl space-y-1.5"
      >
        <div className="font-bold text-xs text-[#84CC16]">{info.title}</div>
        <p className="text-[#EEF4EF]">{info.what}</p>
        <p className="text-[#A3B8A9] pt-1 border-t border-[#243B2C]">
          <span className="font-semibold text-[#D9F99D]">왜 중요한가 · </span>
          {info.why}
        </p>
        <div className="text-[10px] font-mono text-[#8FA896] pt-0.5">
          기준: {baseline}
        </div>
        <span
          aria-hidden="true"
          className="absolute right-2 -bottom-1 w-2 h-2 rotate-45 bg-[#132118] border-r border-b border-[#2A4534]"
        />
      </div>
    </span>
  );
};

export const KpiCrossDiagnosisPanel: React.FC<KpiCrossDiagnosisPanelProps> = ({
  mode,
  matches,
  roster,
  memberKey,
  matchId,
  externalHorizon,
  actionSidePanel,
  existingActionTitles,
  onSelectMember,
  onGoToPrinciples,
  onAddAction,
}) => {
  const [localHorizon, setLocalHorizon] = useState<'all' | 'recent10' | 'recent5'>(
    'all'
  );
  const [roleFilter, setRoleFilter] = useState<Role | 'ALL'>('ALL');
  const [matchFocusScope, setMatchFocusScope] = useState<string>('TEAM');
  const [showDetailTable, setShowDetailTable] = useState(false);
  const [addedActionKeys, setAddedActionKeys] = useState<Record<string, boolean>>(
    {}
  );

  const isIndividual = mode === 'individual';

  const selectedMatch = useMemo(() => {
    if (mode !== 'match' || matches.length === 0) return null;
    return (matchId ? matches.find((m) => m.matchId === matchId) : null) || matches[0];
  }, [mode, matches, matchId]);

  const matchParticipants = useMemo(() => {
    if (!selectedMatch) return [];
    return selectedMatch.players.filter((p) => p.memberKey);
  }, [selectedMatch]);

  useEffect(() => {
    setRoleFilter('ALL');
  }, [memberKey]);

  useEffect(() => {
    if (mode !== 'match') return;
    setMatchFocusScope((prev) => {
      if (prev === 'TEAM') return prev;
      return matchParticipants.some((p) => p.memberKey === prev) ? prev : 'TEAM';
    });
  }, [mode, matchId, matchParticipants]);

  const effectiveMatchFocusScope =
    mode === 'match' &&
    matchFocusScope !== 'TEAM' &&
    !matchParticipants.some((p) => p.memberKey === matchFocusScope)
      ? 'TEAM'
      : matchFocusScope;

  const effectiveTargetScope = isIndividual
    ? memberKey || roster[0]?.memberKey || 'TEAM'
    : mode === 'match'
      ? effectiveMatchFocusScope
      : 'TEAM';

  const effectiveHorizon: KpiHorizon =
    mode === 'match'
      ? 'single'
      : mode === 'overview' && externalHorizon
        ? externalHorizon
        : localHorizon;

  const report = useMemo(
    () =>
      computeKpiCrossDiagnosis(matches, roster, {
        targetScope: effectiveTargetScope,
        horizon: effectiveHorizon,
        selectedMatchId: mode === 'match' ? selectedMatch?.matchId || matchId || null : null,
        roleFilter: isIndividual ? roleFilter : 'ALL',
      }),
    [
      matches,
      roster,
      effectiveTargetScope,
      effectiveHorizon,
      mode,
      selectedMatch?.matchId,
      matchId,
      isIndividual,
      roleFilter,
    ]
  );

  const totalMemberGames = useMemo(
    () => report.availableRoles.reduce((sum, r) => sum + r.games, 0),
    [report.availableRoles]
  );

  // Overview/Match 5-Competency Radar
  const radarData = useMemo(
    () =>
      report.competencies.map((c) => ({
        axis: COMP_SHORT_LABELS[c.id] || c.title,
        fullTitle: c.title,
        actual: c.scorePct,
        baseline: 75,
        statusLabel: c.statusLabel,
      })),
    [report.competencies]
  );

  // Individual 6-Axis Radar (Common 4 + Role + Archetype vs 100% Baseline)
  const individualLayerRadar = useMemo(() => {
    const tl = report.individualThreeLayer;
    if (!tl) return [];
    const rolePct = Math.min(140, Math.round((tl.roleScore / 22.5) * 100));
    const archPct = Math.min(140, Math.round((tl.archetypeScore / 22.5) * 100));
    return [
      ...tl.commonMetrics.map((m) => ({
        axis: m.shortLabel,
        fullTitle: `[공통] ${m.label}`,
        actual: m.baselinePct,
        baseline: 100,
        actualDisplay: m.actualDisplay,
        baselineDisplay: m.baselineDisplay,
        statusLabel: m.statusLabel,
      })),
      {
        axis: '역할 핵심',
        fullTitle: 'Layer 2 · 역할별 핵심 KPI',
        actual: rolePct,
        baseline: 100,
        actualDisplay: `${tl.roleScore} / 30점`,
        baselineDisplay: '≥ 22.5 / 30점',
        statusLabel:
          tl.roleScore >= 22.5 ? '충족' : tl.roleScore >= 16.5 ? '주의' : '미달',
      },
      {
        axis: '챔프 성향',
        fullTitle: 'Layer 3 · 챔프 아키타입 특화',
        actual: archPct,
        baseline: 100,
        actualDisplay: `${tl.archetypeScore} / 30점`,
        baselineDisplay: '≥ 22.5 / 30점',
        statusLabel:
          tl.archetypeScore >= 22.5
            ? '충족'
            : tl.archetypeScore >= 16.5
              ? '주의'
              : '미달',
      },
    ];
  }, [report.individualThreeLayer]);

  // Overview/Match 4-Quadrant Scatter
  const scatterData = useMemo<ScatterPoint[]>(() => {
    if (isIndividual) return [];
    const activeMembers = report.crossDiagnosis.memberMatrix.filter(
      (m) => m.games > 0
    );
    return activeMembers.map((m) => ({
      ...m,
      x: m.teamScorePct,
      y: m.indScorePct,
      isFocus: mode === 'match' && m.memberKey === effectiveTargetScope,
    }));
  }, [isIndividual, report.crossDiagnosis.memberMatrix, mode, effectiveTargetScope]);

  const makeKpiBarData = (rows: KpiScorecardRow[]): BarDatum[] =>
    rows.map((r) => ({
      id: r.id,
      name: r.shortLabel,
      fullLabel: r.label,
      pct: r.baselinePct ?? 0,
      actual: r.actualDisplay,
      baseline: r.baselineDisplay,
      note: r.measurementNote,
      status: r.status,
      statusLabel: r.statusLabel,
      fill: statusMeta(r.status).fill,
    }));

  const indBarData = useMemo(
    () => makeKpiBarData(report.individualKpis),
    [report.individualKpis]
  );

  const teamBarData = useMemo(
    () => (isIndividual ? [] : makeKpiBarData(report.teamKpis)),
    [isIndividual, report.teamKpis]
  );

  const contribBarData = useMemo<BarDatum[]>(() => {
    const contrib = report.personalTeamContribution;
    if (!contrib) return [];
    return contrib.rows.map((r) => ({
      id: r.id,
      name: r.shortLabel,
      fullLabel: r.label,
      pct: r.baselinePct,
      actual: r.actualDisplay,
      baseline: r.baselineDisplay,
      pointsLabel: `${Math.round(r.points)}/${r.maxPoints}점`,
      note: r.note,
      status: r.status,
      statusLabel: r.statusLabel,
      fill: statusMeta(r.status).fill,
    }));
  }, [report.personalTeamContribution]);

  const showPersonalDualAxis =
    (isIndividual || (mode === 'match' && effectiveMatchFocusScope !== 'TEAM')) &&
    Boolean(
      report.individualThreeLayer &&
        report.personalTeamContribution &&
        report.dualAxisVerdict
    );

  const activeActions = showPersonalDualAxis
    ? report.personalDualTopActions
    : report.topActions;

  const activeDataGaps = isIndividual
    ? report.dataGapSuggestions.filter((g) => g.id === 'gap_unassisted_tp_wave')
    : report.dataGapSuggestions;

  const handleRegisterAction = async (item: TopActionItem) => {
    if (!onAddAction) return;
    const key = `${mode}:${report.targetScope}:${report.selectedMatchId || report.horizon}:${item.title}`;
    await onAddAction({
      metricKey: item.metricKey,
      difficulty: item.difficulty,
      targetScope: report.targetScope,
      targetName: report.targetLabel,
      title: item.title,
      currentValue: item.currentValue,
      goalValue: item.goalValue,
      howToExecute: `[상황] ${item.situation} / [개선 행동] ${item.action}`,
    });
    setAddedActionKeys((prev) => ({ ...prev, [key]: true }));
  };

  if (report.matchCount === 0) {
    return (
      <section className="rp-card p-6 text-center space-y-2">
        <p className="text-sm font-bold text-[#121A14]">
          KPI 진단에 사용할 경기 데이터가 아직 없습니다.
        </p>
        <p className="text-xs text-[#5A665C]">
          경기가 집계되면 종합 점수·상태 판정과 세부 KPI 차트가 자동으로 표시됩니다.
        </p>
      </section>
    );
  }

  const sectionHeading =
    mode === 'overview'
      ? '팀 운영 KPI · 6인 교차 진단 (결론 우선)'
      : isIndividual
        ? `${report.targetLabel} 개인 토탈 KPI × 본인 팀 기여 KPI`
        : '단판 KPI 정밀 복기 (팀 운영 × 개인 수행)';

  const renderHorizontalBarSection = (
    title: string,
    scoreRightLabel: string,
    summarySub: string,
    data: BarDatum[]
  ) => (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="space-y-0.5">
          <h4 className="text-xs sm:text-sm font-extrabold text-[#121A14]">
            {title}
          </h4>
          <p className="text-[11px] font-mono tabular-nums text-[#5A665C]">
            {summarySub}
          </p>
        </div>
        <span className="font-mono tabular-nums text-base font-extrabold text-[#121A14]">
          {scoreRightLabel}
        </span>
      </div>

      <div className="h-[235px] w-full bg-[#FAFBF9] border border-[#E1E5DC] rounded-2xl p-2.5">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 8, right: 56, left: 4, bottom: 4 }}
            barCategoryGap="24%"
          >
            <CartesianGrid
              strokeDasharray="3 3"
              horizontal={false}
              stroke="#E1E5DC"
            />
            <XAxis
              type="number"
              domain={[0, 140]}
              ticks={[0, 50, 100, 140]}
              tickFormatter={(v) => (v === 100 ? '기준' : `${v}%`)}
              tick={{ fill: '#5A665C', fontSize: 10, fontFamily: 'monospace' }}
              axisLine={{ stroke: '#E1E5DC' }}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={96}
              tick={{ fill: '#121A14', fontSize: 11, fontWeight: 700 }}
              axisLine={false}
              tickLine={false}
            />
            <ReferenceLine
              x={100}
              stroke="#132118"
              strokeDasharray="4 3"
              strokeWidth={1.5}
            />
            <Tooltip
              cursor={{ fill: 'rgba(132, 204, 22, 0.08)' }}
              content={({ active, payload }) => {
                if (!active || !payload || !payload[0]) return null;
                const d = payload[0].payload as BarDatum;
                return (
                  <div className="rounded-xl bg-[#132118] border border-[#2A4534] px-3.5 py-2.5 text-xs text-[#F7FAF7] shadow-xl space-y-1 max-w-[270px]">
                    <div className="font-bold text-[#84CC16]">{d.fullLabel}</div>
                    <div className="font-mono tabular-nums">
                      실측: <strong>{d.actual}</strong> ({d.statusLabel})
                    </div>
                    <div className="text-[11px] text-[#A3B8A9]">
                      기준: {d.baseline}
                      {d.pointsLabel ? ` · 배점 ${d.pointsLabel}` : ''}
                    </div>
                  </div>
                );
              }}
            />
            <Bar dataKey="pct" radius={[0, 6, 6, 0]} maxBarSize={18}>
              {data.map((entry) => (
                <Cell key={entry.id} fill={entry.fill} />
              ))}
              <LabelList
                dataKey="statusLabel"
                position="right"
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  fill: '#121A14',
                }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="divide-y divide-[#E1E5DC] border border-[#E1E5DC] rounded-2xl bg-white text-xs">
        {data.map((item) => {
          const st = statusMeta(item.status);
          return (
            <div
              key={item.id}
              className="px-3.5 py-2 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <span className="font-bold text-[#121A14]">{item.name}</span>
                <span className="mx-1.5 text-[#C8D0BF]">·</span>
                <span className="text-[11px] text-[#5A665C] font-mono tabular-nums">
                  {item.baseline}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                <span className="font-bold text-[#121A14]">{item.actual}</span>
                {item.pointsLabel && (
                  <span className="text-[11px] text-[#5A665C]">
                    ({item.pointsLabel})
                  </span>
                )}
                <span className={`text-[11px] font-bold ${st.text}`}>
                  {item.statusLabel}
                </span>
                <KpiRowTooltip
                  id={item.id}
                  label={item.fullLabel}
                  shortLabel={item.name}
                  baseline={item.baseline}
                  fallbackNote={item.note}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  const threeLayer = report.individualThreeLayer;
  const contrib = report.personalTeamContribution;
  const dualVerdict = report.dualAxisVerdict;

  return (
    <section className="rp-card p-5 sm:p-6 space-y-6">
      {/* ================================================================ */}
      {/* HEADER BAR                                                       */}
      {/* ================================================================ */}
      <div className="space-y-3 pb-4 border-b border-[#E1E5DC]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-[#5A665C]">
              <span className="font-bold text-[#4D7C0F]">
                {isIndividual ? 'DUAL-AXIS PERSONAL KPI' : 'DUAL-AXIS TEAM DIAGNOSIS'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {report.targetLabel}
                {report.targetRole
                  ? report.roleFilter === 'ALL'
                    ? report.availableRoles.length > 1
                      ? ` (전체 포지션 · 주 ${ROLE_LABELS[report.targetRole]})`
                      : ` (${ROLE_LABELS[report.targetRole]})`
                    : ` (${ROLE_LABELS[report.roleFilter]} 단독)`
                  : ''}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {report.horizonLabel} ({report.matchCount}경기 ·{' '}
                <strong className="text-[#3F6212]">{report.wins}승</strong>{' '}
                <strong className="text-[#BE123C]">{report.losses}패</strong>)
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-[#121A14] tracking-tight">
              {sectionHeading}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isIndividual && (
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F2F4F0] border border-[#E1E5DC]">
                {(
                  [
                    { id: 'all', label: '시즌 전체' },
                    { id: 'recent10', label: '최근 10경기' },
                    { id: 'recent5', label: '최근 5경기' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLocalHorizon(opt.id)}
                    className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      localHorizon === opt.id
                        ? 'bg-[#132118] text-[#84CC16]'
                        : 'text-[#5A665C] hover:text-[#121A14]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            {mode === 'match' && matchParticipants.length > 0 && (
              <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F2F4F0] border border-[#E1E5DC]">
                <button
                  type="button"
                  onClick={() => setMatchFocusScope('TEAM')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    effectiveMatchFocusScope === 'TEAM'
                      ? 'bg-[#132118] text-[#84CC16]'
                      : 'text-[#5A665C] hover:text-[#121A14]'
                  }`}
                >
                  <Users className="w-3 h-3" />
                  <span>팀 전체</span>
                </button>
                {matchParticipants.map((p) => (
                  <button
                    key={p.memberKey}
                    type="button"
                    onClick={() => setMatchFocusScope(p.memberKey!)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      effectiveMatchFocusScope === p.memberKey
                        ? 'bg-white text-[#121A14] shadow-xs ring-1 ring-[#C8D0BF]'
                        : 'text-[#5A665C] hover:text-[#121A14]'
                    }`}
                  >
                    {p.displayName} ({ROLE_LABELS[p.role]})
                  </button>
                ))}
              </div>
            )}

            {onGoToPrinciples && (
              <button
                type="button"
                onClick={onGoToPrinciples}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-[#F7F8F5] hover:bg-[#ECFCCB] border border-[#E1E5DC] text-[#121A14] transition-colors whitespace-nowrap cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 text-[#4D7C0F]" />
                <span>KPI 기준서 보기</span>
              </button>
            )}
          </div>
        </div>

        {/* Role Filter Bar (Individual mode only when player has played multiple roles) */}
        {isIndividual && report.availableRoles.length > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[#ECEFE8]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-[#5A665C] mr-1">
                역할군 필터
              </span>
              <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F2F4F0] border border-[#E1E5DC]">
                <button
                  type="button"
                  onClick={() => setRoleFilter('ALL')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer font-mono tabular-nums ${
                    report.roleFilter === 'ALL'
                      ? 'bg-[#132118] text-[#84CC16]'
                      : 'text-[#5A665C] hover:text-[#121A14]'
                  }`}
                >
                  전체 ({totalMemberGames})
                </button>
                {report.availableRoles.map((r) => (
                  <button
                    key={r.role}
                    type="button"
                    onClick={() => setRoleFilter(r.role)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer font-mono tabular-nums ${
                      report.roleFilter === r.role
                        ? 'bg-[#132118] text-[#84CC16]'
                        : 'text-[#5A665C] hover:text-[#121A14]'
                    }`}
                  >
                    {r.label} ({r.games})
                  </button>
                ))}
              </div>
            </div>
            <p className="text-[11px] text-[#5A665C]">
              {report.roleFilter === 'ALL'
                ? `경기별 실제 포지션 기준 자동 적용 · 역할군 선택 시 해당 포지션 경기만 단독 진단`
                : `${ROLE_LABELS[report.roleFilter]} 포지션 경기만 필터링해 공통·역할·챔프 성향·팀 기여 KPI 산출`}
            </p>
          </div>
        )}
      </div>

      {/* ================================================================ */}
      {/* 1단계 (결론 먼저): 종합 점수 · 등급 · 2축 상태 판정 (Dark Anchor) */}
      {/* ================================================================ */}
      {showPersonalDualAxis && threeLayer && contrib && dualVerdict ? (
        <div className="rp-anchor p-5 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center pb-4 border-b border-[#2A4534]">
            {/* Two Side-by-Side 100pt Score Cards (Never Merged!) */}
            <div className="lg:col-span-5 grid grid-cols-2 gap-3 font-mono tabular-nums">
              <div className="rp-anchor-sub p-3.5 space-y-1">
                <span className="text-[10px] text-[#A3B8A9] block">
                  축 A · 개인 토탈 KPI
                </span>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl sm:text-3xl font-extrabold text-[#84CC16] leading-none">
                    {threeLayer.totalScore}
                  </span>
                  <span className="text-xs text-[#A3B8A9]">/ 100</span>
                  <span className="ml-auto text-sm font-extrabold text-[#D9F99D]">
                    {threeLayer.grade}
                  </span>
                </div>
                <div className="text-[11px] text-[#D9E5DC]">
                  공통 {threeLayer.commonScore} · 역할 {threeLayer.roleScore} · 성향{' '}
                  {threeLayer.archetypeScore}
                </div>
              </div>

              <div className="rp-anchor-sub p-3.5 space-y-1">
                <span className="text-[10px] text-[#A3B8A9] block">
                  축 B · 본인 팀 기여 KPI
                </span>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl sm:text-3xl font-extrabold text-[#F7FAF7] leading-none">
                    {contrib.totalScore}
                  </span>
                  <span className="text-xs text-[#A3B8A9]">/ 100</span>
                  <span className="ml-auto text-sm font-extrabold text-[#A3B8A9]">
                    {contrib.grade}
                  </span>
                </div>
                <div className="text-[11px] text-[#A3B8A9]">
                  충족 {contrib.pass} · 주의 {contrib.warn} · 미달 {contrib.fail}
                </div>
              </div>
            </div>

            {/* Dual-Axis Verdict Text */}
            <div className="lg:col-span-7 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums">
                <span className="font-bold text-[#84CC16]">
                  1단계 결론 · {dualVerdict.tag}
                </span>
                <span className="text-[#5A665C]">·</span>
                <span className="text-[#D9F99D]">
                  개인 {dualVerdict.individualStatusLabel} · 팀 기여{' '}
                  {dualVerdict.contributionStatusLabel} (격차{' '}
                  {dualVerdict.gapDelta >= 0 ? '+' : ''}
                  {dualVerdict.gapDelta}점)
                </span>
              </div>
              <h4 className="text-sm sm:text-base font-extrabold text-[#F7FAF7] leading-snug">
                {dualVerdict.headline}
              </h4>
              <p className="text-xs text-[#D9E5DC] leading-relaxed">
                {dualVerdict.summary}
              </p>
              {threeLayer.gradeCapped && threeLayer.capReason && (
                <div className="inline-flex items-center gap-1.5 text-[11px] text-[#FDE047] pt-1">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                  <span>{threeLayer.capReason}</span>
                </div>
              )}
            </div>
          </div>

          {threeLayer.primaryArchetypes.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono tabular-nums text-[#A3B8A9]">
              <span className="text-[#84CC16] font-bold">주요 챔프 성향:</span>
              {threeLayer.primaryArchetypes.map((a) => (
                <span key={a.archetypeId}>
                  <strong className="text-[#F7FAF7]">{a.label}</strong> {a.games}판 (성향{' '}
                  {a.avgScorePct}%)
                </span>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="rp-anchor p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-3.5 border-b border-[#2A4534]">
            <div className="space-y-1 max-w-3xl">
              <div className="text-xs font-mono text-[#84CC16] font-bold">
                1단계 결론 · {report.crossDiagnosis.patternTag}
              </div>
              <h4 className="text-sm sm:text-base font-extrabold text-[#F7FAF7]">
                {report.crossDiagnosis.headline}
              </h4>
            </div>
            <div className="flex items-center gap-4 font-mono tabular-nums text-xs shrink-0">
              <div>
                <span className="text-[#A3B8A9] block text-[10px]">
                  팀 운영 KPI
                </span>
                <span className="text-xl font-extrabold text-[#84CC16]">
                  {report.teamScore100.totalScore}점
                </span>
                <span className="ml-1.5 text-xs font-bold text-[#D9F99D]">
                  {report.teamScore100.grade} · {report.teamScore100.statusLabel}
                </span>
              </div>
              <div className="h-8 w-px bg-[#2A4534]" aria-hidden="true" />
              <div>
                <span className="text-[#A3B8A9] block text-[10px]">
                  개인 토탈 평균
                </span>
                <span className="text-xl font-extrabold text-[#F7FAF7]">
                  {threeLayer ? threeLayer.totalScore : report.individualSummary.scorePct}점
                </span>
                {threeLayer && (
                  <span className="ml-1.5 text-xs font-bold text-[#A3B8A9]">
                    {threeLayer.grade}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-1.5 text-xs text-[#D9E5DC] leading-relaxed">
            {report.crossDiagnosis.detailParagraphs.map((p, idx) => (
              <p key={idx}>{p}</p>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {report.crossDiagnosis.phaseBreakdowns.map((phase) => {
              const c =
                phase.status === 'pass'
                  ? 'text-[#84CC16]'
                  : phase.status === 'warn'
                    ? 'text-[#FDE047]'
                    : 'text-[#FB7185]';
              return (
                <div key={phase.phaseKey} className="rp-anchor-sub p-3.5 space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <span className="text-[#A3B8A9]">{phase.timeWindow}</span>
                    <span className={`font-bold ${c}`}>{phase.statusLabel}</span>
                  </div>
                  <div className="text-xs font-bold text-[#F7FAF7]">
                    {phase.phaseLabel}
                  </div>
                  <div className="text-[11px] font-mono text-[#D9F99D] tabular-nums">
                    {phase.evidence}
                  </div>
                  <p className="text-[11px] text-[#A3B8A9] leading-relaxed">
                    {phase.diagnosis}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* 2단계 (근거 지표 · 차트): 개인 2축 vs 팀 교차 차트                 */}
      {/* ================================================================ */}
      {showPersonalDualAxis && threeLayer && contrib ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#4D7C0F]" />
              <h4 className="text-sm sm:text-base font-extrabold text-[#121A14]">
                2단계. 근거 지표 — 개인 토탈 3계층(100) × 본인 팀 기여 5종(100)
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setShowDetailTable((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#4D7C0F] hover:text-[#365314] cursor-pointer"
            >
              <span>{showDetailTable ? '승·패 상세표 접기' : '승·패 상세표 보기'}</span>
              {showDetailTable ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Axis A: Personal 3-Layer Breakdown + 6-Axis Radar (6 cols) */}
            <div className="xl:col-span-6 space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="space-y-0.5">
                  <h4 className="text-xs sm:text-sm font-extrabold text-[#121A14]">
                    축 A · 개인 토탈 KPI 3계층 (공통 40 + 역할 30 + 챔프 성향 30)
                  </h4>
                  <p className="text-[11px] font-mono tabular-nums text-[#5A665C]">
                    공통 {threeLayer.commonScore}/40 · 역할 {threeLayer.roleScore}/30 ·
                    성향 {threeLayer.archetypeScore}/30
                  </p>
                </div>
                <span className="font-mono tabular-nums text-base font-extrabold text-[#121A14]">
                  {threeLayer.totalScore}점 ({threeLayer.grade})
                </span>
              </div>

              {/* 6-Axis Personal Radar */}
              <div className="h-[235px] w-full bg-[#FAFBF9] border border-[#E1E5DC] rounded-2xl p-2.5">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart
                    cx="50%"
                    cy="50%"
                    outerRadius="72%"
                    data={individualLayerRadar}
                  >
                    <PolarGrid stroke="#DDE3D7" />
                    <PolarAngleAxis
                      dataKey="axis"
                      tick={{ fill: '#121A14', fontSize: 11, fontWeight: 700 }}
                    />
                    <PolarRadiusAxis
                      domain={[0, 140]}
                      tick={false}
                      axisLine={false}
                    />
                    <Radar
                      name="Baseline (100%)"
                      dataKey="baseline"
                      stroke="#98A68F"
                      strokeDasharray="4 4"
                      fill="#98A68F"
                      fillOpacity={0.07}
                      strokeWidth={1.5}
                    />
                    <Radar
                      name={report.targetLabel}
                      dataKey="actual"
                      stroke="#4D7C0F"
                      fill="#84CC16"
                      fillOpacity={0.35}
                      strokeWidth={2.4}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || !payload[0]) return null;
                        const d = payload[0].payload;
                        return (
                          <div className="rounded-xl bg-[#132118] border border-[#2A4534] px-3 py-2 text-xs text-[#F7FAF7] shadow-xl space-y-0.5 max-w-[240px]">
                            <div className="font-bold text-[#84CC16]">
                              {d.fullTitle}
                            </div>
                            <div className="font-mono tabular-nums">
                              실측: <strong>{d.actualDisplay}</strong> ({d.statusLabel})
                            </div>
                            <div className="text-[11px] text-[#A3B8A9]">
                              기준: {d.baselineDisplay}
                            </div>
                          </div>
                        );
                      }}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>

              {/* 3-Layer Compact Breakdown List */}
              <div className="divide-y divide-[#E1E5DC] border border-[#E1E5DC] rounded-2xl bg-white text-xs">
                {[
                  {
                    tag: 'L1 공통',
                    tagTone: 'text-[#121A14]',
                    rows: threeLayer.commonMetrics,
                  },
                  {
                    tag: 'L2 역할',
                    tagTone: 'text-[#3F6212]',
                    rows: threeLayer.roleMetrics,
                  },
                  {
                    tag: 'L3 성향',
                    tagTone: 'text-[#0369A1]',
                    rows: threeLayer.archetypeMetrics,
                  },
                ].flatMap((group) =>
                  group.rows.map((m) => {
                    const st = statusMeta(m.status);
                    return (
                      <div
                        key={m.id}
                        className="px-3.5 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <span
                            className={`font-mono text-[10px] font-bold mr-1.5 ${group.tagTone}`}
                          >
                            [{group.tag}]
                          </span>
                          <span className="font-bold text-[#121A14]">
                            {m.shortLabel}
                          </span>
                          <span className="mx-1.5 text-[#C8D0BF]">·</span>
                          <span className="text-[11px] text-[#5A665C] font-mono tabular-nums">
                            {m.baselineDisplay}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                          <span className="font-bold text-[#121A14]">
                            {m.actualDisplay}
                          </span>
                          <span className="text-[11px] text-[#5A665C]">
                            ({Math.round(m.points)}/{m.maxPoints}점)
                          </span>
                          <span className={`text-[11px] font-bold ${st.text}`}>
                            {m.statusLabel}
                          </span>
                          <KpiRowTooltip
                            id={m.id}
                            label={m.label}
                            shortLabel={m.shortLabel}
                            baseline={m.baselineDisplay}
                            fallbackNote={m.note}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Axis B: Personal Team Contribution 5 Bar Chart (6 cols) */}
            <div className="xl:col-span-6">
              {renderHorizontalBarSection(
                '축 B · 본인 팀 기여 KPI 5종 (팀운 배제 · 순수 본인 공헌)',
                `${contrib.totalScore}점 (${contrib.grade})`,
                `충족 ${contrib.pass} · 주의 ${contrib.warn} · 미달 ${contrib.fail} · 중복 지표 0개`,
                contribBarData
              )}
            </div>
          </div>

          {showDetailTable && (
            <div className="overflow-x-auto border border-[#E1E5DC] rounded-2xl bg-white">
              <table className="w-full min-w-[680px] text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E1E5DC] bg-[#F7F8F5] text-[11px] font-bold text-[#5A665C]">
                    <th className="py-2.5 px-4">구분 · 지표</th>
                    <th className="py-2.5 px-3 text-right">현재 실측</th>
                    <th className="py-2.5 px-3 text-right">승리 평균</th>
                    <th className="py-2.5 px-3 text-right">패배 평균</th>
                    <th className="py-2.5 px-3 text-right">배점</th>
                    <th className="py-2.5 px-4 text-right">판정</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E1E5DC]">
                  {[
                    ...threeLayer.commonMetrics,
                    ...threeLayer.roleMetrics,
                    ...threeLayer.archetypeMetrics,
                  ].map((row) => {
                    const st = statusMeta(row.status);
                    const layerLabel =
                      row.layer === 'common'
                        ? '공통'
                        : row.layer === 'role'
                          ? '역할'
                          : '성향';
                    return (
                      <tr key={row.id} className="hover:bg-[#FAFBF9]">
                        <td className="py-2.5 px-4">
                          <div className="font-bold text-[#121A14]">
                            [개인 {layerLabel}] {row.label}
                          </div>
                            <div className="text-[11px] text-[#5A665C]">
                              {row.note}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#121A14]">
                            {row.actualDisplay}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#3F6212]">
                            {row.winAvgDisplay ?? '-'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#BE123C]">
                            {row.lossAvgDisplay ?? '-'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#121A14]">
                            {Math.round(row.points)} / {row.maxPoints}
                          </td>
                          <td
                            className={`py-2.5 px-4 text-right font-bold whitespace-nowrap ${st.text}`}
                          >
                            {row.statusLabel}
                          </td>
                        </tr>
                      );
                    }
                  )}
                  {contrib.rows.map((row) => {
                    const st = statusMeta(row.status);
                    return (
                      <tr key={row.id} className="hover:bg-[#FAFBF9]">
                        <td className="py-2.5 px-4">
                          <div className="font-bold text-[#121A14]">
                            [팀 기여] {row.label}
                          </div>
                          <div className="text-[11px] text-[#5A665C]">
                            {row.note}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#121A14]">
                          {row.actualDisplay}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#3F6212]">
                          {row.winAvgDisplay ?? '-'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#BE123C]">
                          {row.lossAvgDisplay ?? '-'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#121A14]">
                          {Math.round(row.points)} / {row.maxPoints}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-bold whitespace-nowrap ${st.text}`}
                        >
                          {row.statusLabel}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Overview/Match Row 1: 5-Competency Radar + 4-Quadrant Scatter */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
            <div className="xl:col-span-5 bg-[#FAFBF9] border border-[#E1E5DC] rounded-2xl p-4 flex flex-col justify-between gap-3">
              <div>
                <h4 className="text-sm font-extrabold text-[#121A14]">
                  핵심 5대 역량 밸런스
                </h4>
                <p className="text-[11px] text-[#5A665C]">
                  점선(75%)이 기준선 · 안쪽으로 패인 축이 최우선 보완 역량입니다
                </p>
              </div>

              <div className="h-[245px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart cx="50%" cy="50%" outerRadius="72%" data={radarData}>
                    <PolarGrid stroke="#DDE3D7" />
                    <PolarAngleAxis
                      dataKey="axis"
                      tick={{ fill: '#121A14', fontSize: 11, fontWeight: 700 }}
                    />
                    <PolarRadiusAxis
                      domain={[0, 100]}
                      tick={false}
                      axisLine={false}
                    />
                    <Radar
                      name="기준선 (75%)"
                      dataKey="baseline"
                      stroke="#98A68F"
                      strokeDasharray="4 4"
                      fill="#98A68F"
                      fillOpacity={0.07}
                      strokeWidth={1.5}
                    />
                    <Radar
                      name={report.targetLabel}
                      dataKey="actual"
                      stroke="#4D7C0F"
                      fill="#84CC16"
                      fillOpacity={0.35}
                      strokeWidth={2.4}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || !payload[0]) return null;
                        const d = payload[0].payload;
                        return (
                          <div className="rounded-xl bg-[#132118] border border-[#2A4534] px-3 py-2 text-xs text-[#F7FAF7] shadow-xl">
                            <div className="font-bold text-[#84CC16]">
                              {d.fullTitle}
                            </div>
                            <div className="font-mono tabular-nums mt-0.5">
                              달성도 {d.actual}% · {d.statusLabel}
                            </div>
                          </div>
                        );
                      }}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-5 gap-1.5 pt-2 border-t border-[#E1E5DC] text-center font-mono tabular-nums">
                {report.competencies.map((c) => {
                  const st = statusMeta(c.status);
                  return (
                    <div key={c.id} className="space-y-0.5">
                      <div className="text-[10px] text-[#5A665C] truncate">
                        {COMP_SHORT_LABELS[c.id]}
                      </div>
                      <div className={`text-xs font-extrabold ${st.text}`}>
                        {c.scorePct}%
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="xl:col-span-7 bg-[#FAFBF9] border border-[#E1E5DC] rounded-2xl p-4 flex flex-col justify-between gap-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h4 className="text-sm font-extrabold text-[#121A14]">
                    개인 토탈 KPI × 본인 팀 기여 KPI 교차 맵 (70점 4사분면)
                  </h4>
                  <p className="text-[11px] text-[#5A665C]">
                    가로축 본인 팀 기여(100점) · 세로축 개인 토탈 3계층(100점) · 점선 70점 기준선 · 점 클릭 시 멤버 상세
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#5A665C]">
                  <span className="text-[#0369A1] font-semibold">↖ 체급 우수·연계 부족</span>
                  <span>·</span>
                  <span className="text-[#3F6212] font-semibold">↗ 이상적 싱크</span>
                  <span>·</span>
                  <span className="text-[#A16207] font-semibold">↘ 헌신형·체급 저하</span>
                </div>
              </div>

              <div className="h-[245px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 14, right: 28, bottom: 16, left: 4 }}>
                    <ReferenceArea
                      x1={70}
                      x2={100}
                      y1={70}
                      y2={100}
                      fill="#ECFCCB"
                      fillOpacity={0.55}
                    />
                    <ReferenceArea
                      x1={0}
                      x2={70}
                      y1={70}
                      y2={100}
                      fill="#E0F2FE"
                      fillOpacity={0.45}
                    />
                    <ReferenceArea
                      x1={70}
                      x2={100}
                      y1={0}
                      y2={70}
                      fill="#FEF9C3"
                      fillOpacity={0.5}
                    />
                    <ReferenceArea
                      x1={0}
                      x2={70}
                      y1={0}
                      y2={70}
                      fill="#FFE4E6"
                      fillOpacity={0.42}
                    />
                    <CartesianGrid strokeDasharray="3 3" stroke="#DDE3D7" />
                    <XAxis
                      type="number"
                      dataKey="x"
                      name="본인 팀 기여 KPI"
                      domain={[0, 100]}
                      ticks={[0, 35, 70, 100]}
                      tickFormatter={(v) => `${v}점`}
                      tick={{ fill: '#5A665C', fontSize: 10, fontFamily: 'monospace' }}
                      label={{
                        value: '본인 팀 기여 KPI (100점) →',
                        position: 'insideBottom',
                        offset: -10,
                        style: { fill: '#5A665C', fontSize: 10, fontWeight: 700 },
                      }}
                    />
                    <YAxis
                      type="number"
                      dataKey="y"
                      name="개인 토탈 KPI"
                      domain={[0, 100]}
                      ticks={[0, 35, 70, 100]}
                      tickFormatter={(v) => `${v}점`}
                      tick={{ fill: '#5A665C', fontSize: 10, fontFamily: 'monospace' }}
                      width={42}
                    />
                    <ZAxis range={[110, 110]} />
                    <ReferenceLine
                      x={70}
                      stroke="#132118"
                      strokeDasharray="4 4"
                      strokeWidth={1.2}
                    />
                    <ReferenceLine
                      y={70}
                      stroke="#132118"
                      strokeDasharray="4 4"
                      strokeWidth={1.2}
                    />
                    <Tooltip
                      cursor={{ strokeDasharray: '3 3' }}
                      content={({ active, payload }) => {
                        if (!active || !payload || !payload[0]) return null;
                        const d = payload[0].payload as ScatterPoint;
                        return (
                          <div className="rounded-xl bg-[#132118] border border-[#2A4534] px-3.5 py-2.5 text-xs text-[#F7FAF7] shadow-xl space-y-1">
                            <div className="font-bold text-[#84CC16]">
                              {d.displayName}{' '}
                              {d.primaryRole ? `(${ROLE_LABELS[d.primaryRole]})` : ''}
                            </div>
                            <div className="font-mono tabular-nums">
                              개인 토탈 {d.indScorePct}점 · 팀 기여 {d.teamScorePct}점 (격차{' '}
                              {d.gap > 0 ? '+' : ''}
                              {d.gap}점)
                            </div>
                            <div className="text-[11px] text-[#D9F99D]">
                              판정: {d.patternLabel} · 최우선 누수: {d.keyLeakage}
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Scatter
                      data={scatterData}
                      onClick={(pt) => {
                        const p = pt as unknown as ScatterPoint;
                        if (!p?.memberKey) return;
                        if (mode === 'match') {
                          setMatchFocusScope(p.memberKey);
                        } else if (onSelectMember) {
                          onSelectMember(p.memberKey);
                        }
                      }}
                      className="cursor-pointer"
                    >
                      {scatterData.map((entry) => (
                        <Cell
                          key={entry.memberKey}
                          fill={
                            entry.isFocus
                              ? '#84CC16'
                              : entry.patternId === 'ideal_sync'
                                ? '#4D7C0F'
                                : entry.patternId === 'ind_high_team_low'
                                  ? '#0369A1'
                                  : entry.patternId === 'team_high_ind_low'
                                    ? '#CA8A04'
                                    : '#E11D48'
                          }
                          stroke="#132118"
                          strokeWidth={entry.isFocus ? 2.5 : 1.5}
                        />
                      ))}
                      <LabelList
                        dataKey="displayName"
                        position="top"
                        offset={8}
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          fill: '#121A14',
                        }}
                      />
                    </Scatter>
                  </ScatterChart>
                </ResponsiveContainer>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E1E5DC] text-[11px] font-mono tabular-nums text-[#5A665C]">
                <span>
                  현재 진단:{' '}
                  <strong className="text-[#121A14]">
                    {report.crossDiagnosis.patternTag}
                  </strong>
                </span>
                <span>{report.crossDiagnosis.gapSummary}</span>
              </div>
            </div>
          </div>

          {/* Overview/Match Row 2: Team KPI 5 + Individual KPI 5 Bar Charts */}
          <div className="space-y-4 pt-4 border-t border-[#E1E5DC]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Target className="w-4 h-4 text-[#4D7C0F]" />
                <h4 className="text-sm sm:text-base font-extrabold text-[#121A14]">
                  2단계. 팀 운영 KPI 5종 × 개인 KPI 5종 Baseline 달성 그래프
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setShowDetailTable((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#4D7C0F] hover:text-[#365314] cursor-pointer"
              >
                <span>{showDetailTable ? '승·패 상세표 접기' : '승·패 상세표 보기'}</span>
                {showDetailTable ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {renderHorizontalBarSection(
                '팀 운영 KPI 5종 (운영 호흡 · 이득 전환)',
                `${report.teamScore100.totalScore}점 (${report.teamScore100.grade})`,
                `충족 ${report.teamSummary.pass} · 주의 ${report.teamSummary.warn} · 미달 ${report.teamSummary.fail}`,
                teamBarData
              )}
              {renderHorizontalBarSection(
                `개인 토탈 KPI 3계층 (${report.targetLabel})`,
                threeLayer
                  ? `${threeLayer.totalScore}점 (${threeLayer.grade})`
                  : `${report.individualSummary.scorePct}점`,
                `충족 ${report.individualSummary.pass} · 주의 ${report.individualSummary.warn} · 미달 ${report.individualSummary.fail}`,
                indBarData
              )}
            </div>

            {showDetailTable && (
              <div className="overflow-x-auto border border-[#E1E5DC] rounded-2xl bg-white">
                <table className="w-full min-w-[680px] text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E1E5DC] bg-[#F7F8F5] text-[11px] font-bold text-[#5A665C]">
                      <th className="py-2.5 px-4">구분 · KPI</th>
                      <th className="py-2.5 px-3 text-right">현재 실측</th>
                      <th className="py-2.5 px-3 text-right">승리 평균</th>
                      <th className="py-2.5 px-3 text-right">패배 평균</th>
                      <th className="py-2.5 px-3 text-right">충족률</th>
                      <th className="py-2.5 px-4 text-right">판정</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E1E5DC]">
                    {[...report.teamKpis, ...report.individualKpis].map((row) => {
                      const st = statusMeta(row.status);
                      return (
                        <tr key={row.id} className="hover:bg-[#FAFBF9]">
                          <td className="py-2.5 px-4">
                            <div className="font-bold text-[#121A14]">
                              {row.group === 'team' ? '[팀] ' : '[개인] '}
                              {row.label}
                            </div>
                            <div className="text-[11px] text-[#5A665C]">
                              {row.measurementNote}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#121A14]">
                            {row.actualDisplay}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#3F6212]">
                            {row.winAvgDisplay ?? '-'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#BE123C]">
                            {row.lossAvgDisplay ?? '-'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#121A14]">
                            {row.passRatePct !== null ? `${row.passRatePct}%` : '-'}
                          </td>
                          <td
                            className={`py-2.5 px-4 text-right font-bold whitespace-nowrap ${st.text}`}
                          >
                            {row.statusLabel}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* 3단계 (개선안): 최우선 Action Item Top 3 (+ Optional Side Panel)  */}
      {/* ================================================================ */}
      <div
        className={`pt-4 border-t border-[#E1E5DC] ${
          actionSidePanel ? 'grid grid-cols-1 xl:grid-cols-12 gap-5 items-start' : 'space-y-3'
        }`}
      >
        <div className={actionSidePanel ? 'xl:col-span-7 space-y-3' : 'space-y-3'}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h4 className="text-sm sm:text-base font-extrabold text-[#121A14]">
              3단계. 다음 경기 최우선 개선안 (Top 3)
            </h4>
            <span className="text-xs text-[#5A665C]">
              [상황 · 기존 문제 · 개선 행동] 구조
            </span>
          </div>

          <div className="divide-y divide-[#E1E5DC] border border-[#E1E5DC] rounded-2xl bg-white overflow-hidden">
            {activeActions.map((item) => {
              const actionKey = `${mode}:${report.targetScope}:${report.selectedMatchId || report.horizon}:${item.title}`;
              const isAdded =
                Boolean(addedActionKeys[actionKey]) ||
                Boolean(existingActionTitles?.has(item.title.trim()));
              return (
                <div key={`${item.rank}-${item.title}`} className="p-4 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="text-[11px] font-mono tabular-nums text-[#5A665C]">
                        <span className="font-extrabold text-[#4D7C0F]">
                          TOP 0{item.rank}
                        </span>{' '}
                        · {item.competencyLabel} · {item.currentValue} →{' '}
                        {item.goalValue}
                      </div>
                      <div className="text-sm font-extrabold text-[#121A14]">
                        {item.title}
                      </div>
                    </div>
                    {onAddAction && (
                      <button
                        type="button"
                        disabled={isAdded}
                        onClick={() => handleRegisterAction(item)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-default ${
                          isAdded
                            ? 'bg-[#ECFCCB] border-[#BEF264] text-[#3F6212]'
                            : 'bg-[#F7F8F5] hover:bg-[#132118] hover:text-[#84CC16] border-[#E1E5DC] text-[#121A14]'
                        }`}
                      >
                        {isAdded ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>체크리스트 등록됨</span>
                          </>
                        ) : (
                          <>
                            <ClipboardPlus className="w-3.5 h-3.5" />
                            <span>체크리스트 등록</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 text-xs leading-relaxed">
                    <div className="p-3 rounded-xl bg-[#F7F8F5]">
                      <span className="block text-[11px] font-bold text-[#5A665C] mb-1">
                        상황
                      </span>
                      <p className="text-[#121A14]">{item.situation}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-[#FFF1F2]/70">
                      <span className="block text-[11px] font-bold text-[#BE123C] mb-1">
                        기존 문제
                      </span>
                      <p className="text-[#2B372E]">{item.problem}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-[#ECFCCB]/55">
                      <span className="block text-[11px] font-bold text-[#3F6212] mb-1">
                        개선 행동
                      </span>
                      <p className="text-[#121A14] font-medium">{item.action}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {actionSidePanel && (
          <div className="xl:col-span-5">{actionSidePanel}</div>
        )}
      </div>

      {/* ================================================================ */}
      {/* 4단계: 데이터 보완 제안                                          */}
      {/* ================================================================ */}
      {activeDataGaps.length > 0 && (
        <div className="pt-4 border-t border-[#E1E5DC] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#121A14]">
              <Database className="w-3.5 h-3.5 text-[#4D7C0F]" />
              <span>정밀 분석을 위한 데이터 보완 제안</span>
            </div>
            {onSelectMember && mode === 'overview' && (
              <span className="text-[11px] text-[#5A665C] inline-flex items-center gap-1">
                <span>사분면 멤버 클릭 시 개인 페이지 이동</span>
                <ArrowUpRight className="w-3 h-3" />
              </span>
            )}
          </div>
          <div
            className={`grid grid-cols-1 ${
              activeDataGaps.length > 1 ? 'md:grid-cols-2' : ''
            } gap-3 text-xs`}
          >
            {activeDataGaps.map((g, idx) => (
              <div
                key={g.id}
                className="p-3.5 rounded-2xl bg-[#F7F8F5] border border-[#E1E5DC] space-y-1"
              >
                <div className="font-mono text-[11px] font-bold text-[#4D7C0F]">
                  보완 0{idx + 1} · {g.title}
                </div>
                <p className="text-[#2B372E] leading-relaxed">{g.whyNeeded}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
