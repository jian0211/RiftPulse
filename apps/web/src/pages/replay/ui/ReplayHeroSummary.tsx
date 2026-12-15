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
  const totalKills = match.players.reduce((s, p) => s + p.kills, 0);
  const totalDeaths = match.players.reduce((s, p) => s + p.deaths, 0);
  const totalAssists = match.players.reduce((s, p) => s + p.assists, 0);
  const durationMin = Math.floor(match.gameDurationSec / 60);
  const durationSec = match.gameDurationSec % 60;

  const olderMatch = sortedMatches[selectedIndex + 1];
  const newerMatch = sortedMatches[selectedIndex - 1];

  return (
    <>
      {/* Match Selector Bar */}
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
          {formatKstDateTime(match.gameCreation)} · {durationMin}분 {durationSec}초 · 팀 KDA{' '}
          <strong className="text-[#121A14]">
            {totalKills}/{totalDeaths}/{totalAssists}
          </strong>
        </div>
      </div>

      {/* HERO SUMMARY (5-Second Briefing) */}
      <section className="rp-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-3 py-0.5 text-xs font-extrabold rounded-full border ${
                  match.win
                    ? 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]'
                    : 'bg-[#FFE4E6] text-[#BE123C] border-[#FECDD3]'
                }`}
              >
                {match.win ? 'VICTORY · 승리' : 'DEFEAT · 패배'}
              </span>
              {matchKpiReport && (
                <span className="px-3 py-0.5 text-xs font-mono font-bold rounded-full bg-[#132118] text-[#84CC16]">
                  팀 운영 KPI {matchKpiReport.teamScore100.totalScore}점 (
                  {matchKpiReport.teamScore100.grade})
                </span>
              )}
              <span className="px-3 py-0.5 text-xs font-mono font-bold rounded-full bg-[#F7F8F5] border border-[#E1E5DC] text-[#121A14]">
                4대 기둥 {fourPillars.passCount}/4 충족
              </span>
              {ourComp && (
                <span className="px-3 py-0.5 text-xs font-semibold rounded-full bg-[#F7F8F5] border border-[#E1E5DC] text-[#121A14]">
                  {ourComp.primaryStyle}
                </span>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-[#121A14] leading-snug tracking-tight">
              {fourPillars.verdict}
            </h2>
            <p className="text-xs text-[#5A665C]">{fourPillars.subVerdict}</p>
          </div>

          {/* 5v5 Compact Champion Strip */}
          <div className="flex items-center gap-2 bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl px-3.5 py-2.5 shrink-0">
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
            <span className="text-[11px] font-mono font-bold text-[#8A978C] px-1">VS</span>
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

        {/* 4-Pillar Status Bento Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {fourPillars.pillars.map((p) => {
            const st = pillarStatusStyle(p.status);
            return (
              <div
                key={p.id}
                className={`bg-[#F7F8F5] border ${st.border} rounded-2xl p-4 space-y-2.5`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#121A14]">
                    <span className="font-mono text-[#4D7C0F] mr-1">0{p.order}</span>
                    {p.title}{' '}
                    <span className="text-[11px] font-normal text-[#5A665C]">({p.phaseLabel})</span>
                  </span>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${st.badge}`}
                  >
                    {p.statusLabel}
                  </span>
                </div>
                <div>
                  <p className="text-[11px] text-[#5A665C]">{p.primaryMetricLabel}</p>
                  <p className={`text-xl font-mono font-extrabold tabular-nums mt-0.5 ${st.value}`}>
                    {p.primaryValueDisplay}
                  </p>
                </div>
                <div className="pt-2 border-t border-[#E1E5DC] space-y-0.5 text-[11px]">
                  <p className="text-[#121A14] font-mono font-medium tabular-nums">
                    {p.secondaryDetail}
                  </p>
                  <p className="text-[#5A665C] font-mono">목표 {p.targetDisplay}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
};
