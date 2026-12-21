import { Check, ChevronDown, ChevronUp, Plus, Target } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';
import type {
  KpiCrossDiagnosisReport,
  KpiScorecardRow,
} from '../../../entities/kpi-diagnosis/index.ts';
import {
  type AnalyzedMatch,
  type DifficultyLevel,
  type LatestMatchReport,
  type MetricKey,
  ROLE_LABELS,
  type RoleDutyCheck,
  type RoleDutyStatus,
  type RosterMember,
} from '../../../shared/model/index.ts';
import { KpiCrossDiagnosisPanel } from '../../../widgets/kpi-diagnosis-panel/index.ts';
import type { ReplayRoleScorecardItem } from './ReplayRolesTab.tsx';

interface ReplayKpiDigestProps {
  match: AnalyzedMatch;
  matches: AnalyzedMatch[];
  roster: RosterMember[];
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

function dutyDotClass(status: RoleDutyStatus): string {
  if (status === 'pass') return 'bg-[#65A30D]';
  if (status === 'warn') return 'bg-[#F59E0B]';
  return 'bg-[#E11D48]';
}

function dutyStatusTextClass(status: RoleDutyStatus): string {
  if (status === 'pass') return 'text-[#3F6212]';
  if (status === 'warn') return 'text-[#B45309]';
  return 'text-[#BE123C]';
}

function dutyStatusLabel(status: RoleDutyStatus): string {
  if (status === 'pass') return '충족';
  if (status === 'warn') return '보완';
  return '미달';
}

function kpiStatusBadgeClass(status: KpiScorecardRow['status']): string {
  if (status === 'fail') return 'bg-[#FFE4E6] text-[#BE123C] border-[#FECDD3]';
  return 'bg-[#FEF9C3] text-[#A16207] border-[#FDE047]';
}

function findWeakestDuty(duties: RoleDutyCheck[]): RoleDutyCheck | null {
  const failed = duties.find((d) => d.status === 'fail');
  if (failed) return failed;
  return duties.find((d) => d.status === 'warn') ?? null;
}

const RoleDetailRows: React.FC<{ duties: RoleDutyCheck[] }> = ({ duties }) => (
  <div className="bg-[#F7F8F5] px-4 py-3 border-t border-[#E1E5DC]">
    <table className="w-full text-left border-collapse text-xs">
      <thead>
        <tr className="text-[10px] text-[#5A665C] border-b border-[#E1E5DC]">
          <th className="py-1.5 pr-3 font-semibold">항목</th>
          <th className="py-1.5 px-2 text-right font-semibold">내 수치</th>
          <th className="py-1.5 px-2 text-right font-semibold">기준</th>
          <th className="py-1.5 px-2 text-right font-semibold">상대</th>
          <th className="py-1.5 pl-2 text-right font-semibold">상태</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-[#E1E5DC]">
        {duties.map((duty) => (
          <tr key={duty.key}>
            <td className="py-1.5 pr-3">
              <span className="font-semibold text-[#121A14]">{duty.label}</span>
              {duty.status !== 'pass' && duty.coachingHint && (
                <p className="text-[10px] text-[#5A665C] mt-0.5">{duty.coachingHint}</p>
              )}
            </td>
            <td className="py-1.5 px-2 text-right font-mono font-bold text-[#121A14] whitespace-nowrap">
              {duty.myDisplay}
            </td>
            <td className="py-1.5 px-2 text-right font-mono text-[#5A665C] whitespace-nowrap">
              {duty.standardDisplay}
            </td>
            <td className="py-1.5 px-2 text-right font-mono text-[#5A665C] whitespace-nowrap">
              {duty.enemyDisplay ?? '-'}
            </td>
            <td
              className={`py-1.5 pl-2 text-right font-bold whitespace-nowrap ${dutyStatusTextClass(duty.status)}`}
            >
              {dutyStatusLabel(duty.status)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

export const ReplayKpiDigest: React.FC<ReplayKpiDigestProps> = ({
  match,
  matches,
  roster,
  matchKpiReport,
  legacyReport,
  roleScorecards,
  promisePinned,
  onSelectMember,
  onGoToPrinciples,
  onAddTeamPromise,
}) => {
  const [expandedRole, setExpandedRole] = useState<string | null>(null);
  const [showCharts, setShowCharts] = useState(false);
  const [pinning, setPinning] = useState(false);

  const allKpis = matchKpiReport
    ? [...matchKpiReport.teamKpis, ...matchKpiReport.individualKpis]
    : [];
  const passedCount = allKpis.filter((k) => k.status === 'pass').length;
  const issueKpis = allKpis
    .filter((k) => k.status === 'fail' || k.status === 'warn')
    .sort((a, b) => b.severityScore - a.severityScore);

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

      <div className="p-5 space-y-5 bg-white">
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

        {/* 3. 5-ROLE CHECK MATRIX (CLICK ROW TO EXPAND) */}
        {roleScorecards.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-xs font-extrabold text-[#121A14]">포지션별 역할 체크 요약</h4>
            <div className="rounded-2xl border border-[#E1E5DC] overflow-hidden divide-y divide-[#E1E5DC]">
              {roleScorecards.map(({ player, scorecard, threeLayer }) => {
                const isOpen = expandedRole === player.role;
                const passCount = scorecard.duties.filter((d) => d.status === 'pass').length;
                const weakest = findWeakestDuty(scorecard.duties);
                const score = threeLayer?.totalScore ?? scorecard.totalScore;
                const grade = threeLayer?.grade ?? scorecard.grade;

                return (
                  <div key={`matrix_${player.role}`}>
                    <button
                      type="button"
                      onClick={() => setExpandedRole(isOpen ? null : player.role)}
                      className="w-full px-4 py-2.5 grid grid-cols-[auto_1fr_auto] sm:grid-cols-[150px_90px_130px_1fr_auto] items-center gap-3 text-left text-xs hover:bg-[#F7F8F5] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono font-extrabold text-[#4D7C0F] w-7 shrink-0">
                          {ROLE_LABELS[player.role]}
                        </span>
                        <span className="font-bold text-[#121A14] truncate">
                          {player.displayName}
                        </span>
                      </div>
                      <span className="hidden sm:inline font-mono font-bold text-[#121A14] tabular-nums">
                        {grade} ({score})
                      </span>
                      <div className="hidden sm:flex items-center gap-1">
                        {scorecard.duties.map((d) => (
                          <span
                            key={d.key}
                            title={`${d.label}: ${dutyStatusLabel(d.status)}`}
                            className={`w-2.5 h-2.5 rounded-full ${dutyDotClass(d.status)}`}
                          />
                        ))}
                        <span className="ml-1.5 font-mono text-[11px] text-[#5A665C]">
                          {passCount}/{scorecard.duties.length}
                        </span>
                      </div>
                      <span className="text-[11px] truncate text-[#5A665C]">
                        {weakest ? (
                          <span className={`font-semibold ${dutyStatusTextClass(weakest.status)}`}>
                            {weakest.label} ({weakest.myDisplay})
                          </span>
                        ) : (
                          <span className="text-[#3F6212] font-semibold">전 항목 충족</span>
                        )}
                      </span>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-[#8A978C] shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[#8A978C] shrink-0" />
                      )}
                    </button>
                    {isOpen && <RoleDetailRows duties={scorecard.duties} />}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 4. OPTIONAL DEEP CHARTS (COLLAPSED BY DEFAULT) */}
        <div className="pt-2 border-t border-[#E1E5DC]">
          <button
            type="button"
            onClick={() => setShowCharts((prev) => !prev)}
            className="w-full py-2 flex items-center justify-between text-xs font-bold text-[#5A665C] hover:text-[#121A14] cursor-pointer"
          >
            <span>상세 교차 진단 차트 (레이더 · 산점도 · 세부 수치)</span>
            <span className="inline-flex items-center gap-1">
              <span>{showCharts ? '접기' : '펼치기'}</span>
              {showCharts ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </span>
          </button>
          {showCharts && (
            <div className="pt-3">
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
          )}
        </div>
      </div>
    </section>
  );
};
