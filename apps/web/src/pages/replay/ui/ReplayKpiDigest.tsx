import { Check, Plus, Target } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';
import type {
  IndividualThreeLayerScore,
  KpiCrossDiagnosisReport,
  KpiScorecardRow,
} from '../../../entities/kpi-diagnosis/index.ts';
import {
  type AnalyzedMatch,
  type DifficultyLevel,
  type EnemyPlayerSlot,
  type LatestMatchReport,
  type MetricKey,
  type PlayerMatchMetrics,
  type PlayerRoleScorecard,
  ROLE_LABELS,
  type Role,
  type RosterMember,
} from '../../../shared/model/index.ts';
import { KpiCrossDiagnosisPanel } from '../../../widgets/kpi-diagnosis-panel/index.ts';
import { RoleMatchupCard } from './RoleMatchupCard.tsx';

export interface ReplayRoleScorecardItem {
  player: PlayerMatchMetrics;
  enemy: EnemyPlayerSlot | null;
  scorecard: PlayerRoleScorecard;
  threeLayer: IndividualThreeLayerScore | null;
}

interface ReplayKpiDigestProps {
  match: AnalyzedMatch;
  matches: AnalyzedMatch[];
  roster: RosterMember[];
  ddragonVersion: string;
  matchKpiReport: KpiCrossDiagnosisReport | null;
  legacyReport: LatestMatchReport | null;
  roleScorecards: ReplayRoleScorecardItem[];
  promisePinned: boolean;
  onSelectMember: (memberKey: string) => void;
  onGoToPrinciples?: () => void;
  onAddTeamPromise: (promise: {
    metricKey: MetricKey;
    difficulty: DifficultyLevel;
    title: string;
    currentValue: string;
    goalValue: string;
    howToExecute: string;
  }) => Promise<void>;
}

function kpiStatusBadgeClass(status: KpiScorecardRow['status']): string {
  if (status === 'fail') return 'bg-[#FFE4E6] text-[#BE123C] border-[#FECDD3]';
  return 'bg-[#FEF9C3] text-[#A16207] border-[#FDE047]';
}

export const ReplayKpiDigest: React.FC<ReplayKpiDigestProps> = ({
  match,
  matches,
  roster,
  ddragonVersion,
  matchKpiReport,
  legacyReport,
  roleScorecards,
  promisePinned,
  onSelectMember,
  onGoToPrinciples,
  onAddTeamPromise,
}) => {
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<Role | 'ALL'>('ALL');
  const [pinning, setPinning] = useState(false);

  const allKpis = matchKpiReport
    ? [...matchKpiReport.teamKpis, ...matchKpiReport.individualKpis]
    : [];
  const passedCount = allKpis.filter((k) => k.status === 'pass').length;
  const issueKpis = allKpis
    .filter((k) => k.status === 'fail' || k.status === 'warn')
    .sort((a, b) => b.severityScore - a.severityScore);

  const filteredScorecards =
    selectedRoleFilter === 'ALL'
      ? roleScorecards
      : roleScorecards.filter((item) => item.player.role === selectedRoleFilter);

  const handlePinPromise = async () => {
    if (!legacyReport) return;
    setPinning(true);
    try {
      const p = legacyReport.nextGamePromise;
      await onAddTeamPromise({
        metricKey: p.metricKey,
        difficulty: p.difficulty,
        title: p.title,
        currentValue: p.currentValue,
        goalValue: p.goalValue,
        howToExecute: p.voiceScript,
      });
    } finally {
      setPinning(false);
    }
  };

  return (
    <section className="rp-card overflow-hidden">
      {/* 1. UNIFIED HEADER: KPI SCORE + NEXT MATCH PROMISE */}
      <div className="bg-[#132118] px-5 py-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <Target className="w-4 h-4 text-[#84CC16] shrink-0" />
            <span className="text-xs font-mono font-bold text-[#84CC16]">
              KPI 진단 · 다음 경기 팀 약속
            </span>
            {matchKpiReport && (
              <span className="px-2 py-0.5 rounded-full bg-white/10 text-[#F7FAF7] text-[11px] font-mono font-bold">
                팀 {matchKpiReport.teamScore100.totalScore}점 ({matchKpiReport.teamScore100.grade})
              </span>
            )}
          </div>
          {legacyReport && (
            <button
              type="button"
              disabled={promisePinned || pinning}
              onClick={handlePinPromise}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold rounded-full bg-[#84CC16] hover:bg-[#9BE22B] text-[#121A14] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {promisePinned ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>미션 등록됨</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" />
                  <span>{pinning ? '등록 중' : '팀 미션 등록'}</span>
                </>
              )}
            </button>
          )}
        </div>
        {legacyReport && (
          <div className="space-y-0.5">
            <p className="text-sm font-bold text-[#F7FAF7]">{legacyReport.nextGamePromise.title}</p>
            <p className="text-xs text-[#A3B8A9]">{legacyReport.nextGamePromise.voiceScript}</p>
          </div>
        )}
      </div>

      <div className="p-5 space-y-6 bg-white">
        {/* 2. KPI ISSUES ONLY (NOISE-FREE SUMMARY) */}
        {allKpis.length > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-extrabold text-[#121A14]">핵심 KPI 진단</h4>
              <span className="text-[11px] font-mono font-bold text-[#3F6212]">
                충족 {passedCount} / {allKpis.length}
              </span>
            </div>
            {issueKpis.length === 0 ? (
              <p className="text-xs font-semibold text-[#3F6212] bg-[#ECFCCB]/60 border border-[#BEF264] rounded-xl px-3.5 py-2">
                모든 핵심 KPI 기준을 충족했습니다.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {issueKpis.map((row) => (
                  <div
                    key={row.id}
                    className="rounded-xl border border-[#E1E5DC] bg-[#F7F8F5] px-3 py-2 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#121A14] truncate">
                        {row.shortLabel}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${kpiStatusBadgeClass(row.status)}`}
                      >
                        {row.statusLabel}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono tabular-nums text-[#5A665C]">
                      <strong className="text-[#121A14]">{row.actualDisplay}</strong>
                      <span className="ml-1.5">기준 {row.baselineDisplay}</span>
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 3. INDIVIDUAL 1:1 3-COLUMN MIRROR COMPARISON (MOVED INSIDE KPI) */}
        {roleScorecards.length > 0 && (
          <div className="space-y-3 pt-2 border-t border-[#E1E5DC]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-extrabold text-[#121A14]">개인별 1:1 비교</h4>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedRoleFilter('ALL')}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
                    selectedRoleFilter === 'ALL'
                      ? 'bg-[#132118] text-[#84CC16] border-[#132118]'
                      : 'bg-white text-[#5A665C] border-[#E1E5DC] hover:border-[#84CC16]'
                  }`}
                >
                  전체
                </button>
                {roleScorecards.map(({ player, scorecard, threeLayer }) => {
                  const displayScore = threeLayer?.totalScore ?? scorecard.totalScore;
                  const displayGrade = threeLayer?.grade ?? scorecard.grade;
                  const active = selectedRoleFilter === player.role;
                  return (
                    <button
                      key={`pill_${player.role}`}
                      type="button"
                      onClick={() => setSelectedRoleFilter(active ? 'ALL' : player.role)}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold font-mono border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#132118] text-[#84CC16] border-[#132118]'
                          : 'bg-white text-[#121A14] border-[#E1E5DC] hover:border-[#84CC16]'
                      }`}
                    >
                      {ROLE_LABELS[player.role]} · {displayGrade} ({displayScore})
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-4">
              {filteredScorecards.map(({ player, enemy, scorecard, threeLayer }) => (
                <RoleMatchupCard
                  key={player.role}
                  player={player}
                  enemy={enemy}
                  scorecard={scorecard}
                  threeLayer={threeLayer}
                  gameDurationSec={match.gameDurationSec}
                  ddragonVersion={ddragonVersion}
                  onSelectMember={onSelectMember}
                />
              ))}
            </div>
          </div>
        )}

        {/* 4. DETAILED CROSS-DIAGNOSIS CHARTS (ALWAYS EXPANDED) */}
        <div className="pt-2 border-t border-[#E1E5DC] space-y-3">
          <h4 className="text-xs font-extrabold text-[#121A14]">
            상세 교차 진단 차트 (레이더 · 산점도 · 세부 수치)
          </h4>
          <KpiCrossDiagnosisPanel
            mode="match"
            matches={matches}
            roster={roster}
            matchId={match.matchId}
            onSelectMember={onSelectMember}
            onGoToPrinciples={onGoToPrinciples}
            onAddAction={async (payload) => {
              await onAddTeamPromise({
                metricKey: payload.metricKey,
                difficulty: payload.difficulty,
                title: payload.title,
                currentValue: payload.currentValue,
                goalValue: payload.goalValue,
                howToExecute: payload.howToExecute,
              });
            }}
          />
        </div>
      </div>
    </section>
  );
};
