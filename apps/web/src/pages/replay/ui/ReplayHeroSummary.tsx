import { ChevronLeft, ChevronRight } from 'lucide-react';
import type React from 'react';
import type { CompIdentityProfile } from '../../../entities/champion-archetype/index.ts';
import type { KpiCrossDiagnosisReport } from '../../../entities/kpi-diagnosis/index.ts';
import type {
  SingleMatchFourPillarSummary,
  SingleMatchPillarEval,
} from '../../../entities/win-pillar/index.ts';
import { formatKstDateTime } from '../../../shared/lib/index.ts';
import { type AnalyzedMatch, ROLES } from '../../../shared/model/index.ts';
import { ChampionAvatar } from '../../../shared/ui/index.ts';
import { buildTeamTotals } from './replayVisionMetrics.ts';

interface ReplayHeroSummaryProps {
  match: AnalyzedMatch;
  sortedMatches: AnalyzedMatch[];
  selectedIndex: number;
  fourPillars: SingleMatchFourPillarSummary;
  matchKpiReport: KpiCrossDiagnosisReport | null;
  ourComp: CompIdentityProfile | null;
  ddragonVersion: string;
  onSelectMatch: (matchId: string) => void;
}

function pillarStatusStyle(status: SingleMatchPillarEval['status']): {
  badge: string;
  border: string;
  value: string;
} {
  if (status === 'pass') {
    return {
      badge: 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]',
      border: 'border-[#D9F99D]',
      value: 'text-[#3F6212]',
    };
  }
  if (status === 'warn') {
    return {
      badge: 'bg-[#FEF9C3] text-[#A16207] border-[#FDE047]',
      border: 'border-[#FDE68A]',
      value: 'text-[#B45309]',
    };
  }
  return {
    badge: 'bg-[#FFE4E6] text-[#BE123C] border-[#FECDD3]',
    border: 'border-[#FECDD3]',
    value: 'text-[#BE123C]',
  };
}

function getSideClass(
  myVal: number | null,
  otherVal: number | null,
  side: 'ally' | 'enemy'
): string {
  if (myVal === null || otherVal === null || myVal === otherVal) {
    return side === 'ally' ? 'text-[#121A14]' : 'text-[#5A665C]';
  }
  if (myVal < otherVal) return 'text-[#8A978C]';
  return side === 'ally' ? 'text-[#3F6212] font-extrabold' : 'text-[#BE123C] font-extrabold';
}

export const ReplayHeroSummary: React.FC<ReplayHeroSummaryProps> = ({
  match,
  sortedMatches,
  selectedIndex,
  fourPillars,
  matchKpiReport,
  ourComp,
  ddragonVersion,
  onSelectMatch,
}) => {
  const durationMin = Math.floor(match.gameDurationSec / 60);
  const durationSec = match.gameDurationSec % 60;
  const olderMatch = sortedMatches[selectedIndex + 1];
  const newerMatch = sortedMatches[selectedIndex - 1];
  const team = buildTeamTotals(match);

  return (
    <>
      <div className="rp-card px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!olderMatch}
            onClick={() => olderMatch && onSelectMatch(olderMatch.matchId)}
            className="p-2 rounded-full bg-[#F7F8F5] border border-[#E1E5DC] text-[#5A665C] hover:text-[#121A14] hover:border-[#C8D0BF] disabled:opacity-40 cursor-pointer"
            aria-label="이전 경기"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <select
            value={match.matchId}
            onChange={(e) => onSelectMatch(e.target.value)}
            className="bg-[#F7F8F5] border border-[#E1E5DC] rounded-full px-4 py-1.5 text-xs text-[#121A14] font-mono font-semibold focus:outline-none focus:border-[#4D7C0F]"
          >
            {sortedMatches.map((m, i) => (
              <option key={m.matchId} value={m.matchId}>
                #{i + 1} · {m.win ? '승리' : '패배'} · {formatKstDateTime(m.gameCreation)} (
                {Math.floor(m.gameDurationSec / 60)}분)
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!newerMatch}
            onClick={() => newerMatch && onSelectMatch(newerMatch.matchId)}
            className="p-2 rounded-full bg-[#F7F8F5] border border-[#E1E5DC] text-[#5A665C] hover:text-[#121A14] hover:border-[#C8D0BF] disabled:opacity-40 cursor-pointer"
            aria-label="다음 경기"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="text-xs text-[#5A665C] font-mono tabular-nums">
          {formatKstDateTime(match.gameCreation)} · {durationMin}분 {durationSec}초
        </div>
      </div>

      <section className="rp-card p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-3 py-0.5 text-xs font-extrabold rounded-full border ${
                  match.win
                    ? 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]'
                    : 'bg-[#FFE4E6] text-[#BE123C] border-[#FECDD3]'
                }`}
              >
                {match.win ? '승리' : '패배'}
              </span>
              {matchKpiReport && (
                <span className="px-2.5 py-0.5 text-[11px] font-mono font-bold rounded-full bg-[#132118] text-[#84CC16]">
                  팀 KPI {matchKpiReport.teamScore100.totalScore}점 (
                  {matchKpiReport.teamScore100.grade})
                </span>
              )}
              <span className="px-2.5 py-0.5 text-[11px] font-mono font-bold rounded-full bg-[#F7F8F5] border border-[#E1E5DC] text-[#121A14]">
                기둥 {fourPillars.passCount}/4
              </span>
              {ourComp && (
                <span className="px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-[#F7F8F5] border border-[#E1E5DC] text-[#121A14]">
                  {ourComp.primaryStyle}
                </span>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#121A14] leading-snug">
              {fourPillars.verdict}
            </h2>
          </div>

          <div className="flex items-center gap-2 bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl px-3 py-2 shrink-0">
            <div className="flex items-center gap-1">
              {ROLES.map((r) => {
                const p = match.players.find((pl) => pl.role === r);
                return p ? (
                  <ChampionAvatar
                    key={`ally-${r}`}
                    championName={p.championName}
                    ddragonVersion={ddragonVersion}
                    size="sm"
                    tone="ally"
                  />
                ) : null;
              })}
            </div>
            <span className="text-[10px] font-mono font-bold text-[#8A978C] px-0.5">VS</span>
            <div className="flex items-center gap-1">
              {ROLES.map((r) => {
                const e = (match.enemies || []).find((en) => en.role === r);
                return e ? (
                  <ChampionAvatar
                    key={`enemy-${r}`}
                    championName={e.championName}
                    ddragonVersion={ddragonVersion}
                    size="sm"
                    tone="enemy"
                  />
                ) : null;
              })}
            </div>
          </div>
        </div>

        {/* 3-COLUMN TEAM MIRROR BOARD */}
        <div className="rounded-2xl border border-[#E1E5DC] overflow-hidden">
          <div className="grid grid-cols-3 bg-[#F7F8F5] border-b border-[#E1E5DC] px-4 py-2 text-[11px] font-bold">
            <span className="text-center text-[#3F6212]">우리 팀 (아군)</span>
            <span className="text-center text-[#5A665C]">팀 지표</span>
            <span className="text-center text-[#BE123C]">상대 팀 (적군)</span>
          </div>
          <div className="divide-y divide-[#E1E5DC] bg-white">
            {team.rows.map((row) => (
              <div
                key={row.label}
                className="grid grid-cols-3 items-center px-4 py-2.5 text-xs font-mono tabular-nums"
              >
                <span className={`text-center ${getSideClass(row.allyNum, row.enemyNum, 'ally')}`}>
                  {row.allyDisplay}
                </span>
                <span className="text-center font-sans text-[11px] font-semibold text-[#5A665C]">
                  {row.label}
                </span>
                <span className={`text-center ${getSideClass(row.enemyNum, row.allyNum, 'enemy')}`}>
                  {row.enemyDisplay}
                </span>
              </div>
            ))}
          </div>
          {team.hasEnemyVision && (
            <div className="bg-[#F7F8F5] border-t border-[#E1E5DC] px-4 py-2 space-y-1">
              <div className="h-1.5 rounded-full bg-[#FFE4E6] overflow-hidden flex">
                <div
                  className="h-full bg-[#65A30D] transition-all"
                  style={{ width: `${team.allyVisionPct}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] font-mono tabular-nums text-[#5A665C]">
                <span>시야 점유 {team.allyVisionPct}%</span>
                <span>상대 {100 - team.allyVisionPct}%</span>
              </div>
            </div>
          )}
        </div>

        {/* COMPACT 4-PILLAR CARDS */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5">
          {fourPillars.pillars.map((p) => {
            const st = pillarStatusStyle(p.status);
            return (
              <div
                key={p.id}
                className={`bg-[#F7F8F5] border ${st.border} rounded-2xl px-3.5 py-2.5 space-y-1`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-bold text-[#121A14] truncate">{p.title}</span>
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full border shrink-0 ${st.badge}`}
                  >
                    {p.statusLabel}
                  </span>
                </div>
                <p className={`text-base font-mono font-extrabold tabular-nums ${st.value}`}>
                  {p.primaryValueDisplay}
                </p>
                <p className="text-[10px] text-[#5A665C] truncate">목표 {p.targetDisplay}</p>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
};
