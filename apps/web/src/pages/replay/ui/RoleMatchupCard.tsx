import { ArrowUpRight, Swords } from 'lucide-react';
import type React from 'react';
import type { IndividualThreeLayerScore } from '../../../entities/kpi-diagnosis/index.ts';
import type { DiagnosticQuadrantMeta } from '../../../entities/win-pillar/index.ts';
import { formatSigned } from '../../../shared/lib/index.ts';
import {
  type EnemyPlayerSlot,
  type PlayerMatchMetrics,
  type PlayerRoleScorecard,
  ROLE_LABELS,
} from '../../../shared/model/index.ts';
import { ChampionAvatar } from '../../../shared/ui/index.ts';
import { RoleMatchupMirrorSection, RoleRiotMicroSignals } from './RoleMatchupMirrorSection.tsx';
import { RoleScorecardTable } from './RoleScorecardTable.tsx';
import { buildMirrorMetrics } from './roleMatchupMetrics.ts';

interface RoleMatchupCardProps {
  player: PlayerMatchMetrics;
  enemy: EnemyPlayerSlot | null;
  scorecard: PlayerRoleScorecard;
  threeLayer?: IndividualThreeLayerScore | null;
  quadrant: DiagnosticQuadrantMeta | null;
  gameDurationSec: number;
  ddragonVersion: string;
  onSelectMember: (memberKey: string) => void;
}

function scoreColorClass(score: number): string {
  if (score >= 70) return 'text-[#3F6212]';
  if (score >= 55) return 'text-[#B45309]';
  return 'text-[#BE123C]';
}

function getMatchupVerdict(scorecard: PlayerRoleScorecard): { label: string; cls: string } {
  if (!scorecard.hasEnemyComparison) {
    return { label: '표준 기준 평가', cls: 'bg-[#F7F8F5] text-[#5A665C] border-[#E1E5DC]' };
  }
  const lead = scorecard.enemyWinCount - scorecard.enemyLoseCount;
  if (lead > 0) {
    return {
      label: `맞라이너 우세 (${scorecard.enemyWinCount}승 ${scorecard.enemyLoseCount}패)`,
      cls: 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]',
    };
  }
  if (lead < 0) {
    return {
      label: `맞라이너 열세 (${scorecard.enemyWinCount}승 ${scorecard.enemyLoseCount}패)`,
      cls: 'bg-[#FFE4E6] text-[#BE123C] border-[#FECDD3]',
    };
  }
  return {
    label: `맞라이너 호각 (${scorecard.enemyWinCount}승 ${scorecard.enemyLoseCount}패)`,
    cls: 'bg-[#FEF9C3] text-[#A16207] border-[#FDE047]',
  };
}

export const RoleMatchupCard: React.FC<RoleMatchupCardProps> = ({
  player,
  enemy,
  scorecard,
  threeLayer,
  quadrant,
  gameDurationSec,
  ddragonVersion,
  onSelectMember,
}) => {
  const displayScore = threeLayer?.totalScore ?? scorecard.totalScore;
  const displayGrade = threeLayer?.grade ?? scorecard.grade;
  const mirrorMetrics = buildMirrorMetrics(player, enemy, gameDurationSec);

  const strengths = scorecard.duties.filter((d) => d.status === 'pass' || d.vsEnemy === 'win');
  const weaknesses = scorecard.duties.filter((d) => d.status !== 'pass' || d.vsEnemy === 'lose');
  const matchupVerdict = getMatchupVerdict(scorecard);
  const memberKey = player.memberKey;

  return (
    <article className="rp-card p-5 space-y-4">
      {/* 1. VS MATCHUP HEADER */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3.5 border-b border-[#E1E5DC]">
        {/* Left: Ally */}
        <div className="flex items-center gap-3 min-w-0">
          <ChampionAvatar
            championName={player.championName}
            ddragonVersion={ddragonVersion}
            size="md"
            tone="ally"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-mono font-extrabold px-2 py-0.5 rounded-full bg-[#132118] text-[#84CC16]">
                {ROLE_LABELS[player.role]}
              </span>
              <span className="text-sm font-extrabold text-[#121A14] truncate">
                {player.displayName}
              </span>
              <span className="text-xs text-[#5A665C]">({player.championName})</span>
              {scorecard.archetype && (
                <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-[#ECFCCB] border border-[#BEF264] text-[#3F6212]">
                  {scorecard.archetype.shortTag}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-1 text-xs font-mono tabular-nums text-[#5A665C]">
              <span>
                KDA{' '}
                <strong className="text-[#121A14]">
                  {player.kills}/{player.deaths}/{player.assists}
                </strong>
              </span>
              <span>·</span>
              <span className={`font-extrabold ${scoreColorClass(displayScore)}`}>
                {displayScore}점 ({displayGrade})
              </span>
              {threeLayer ? (
                <span className="text-[11px]">
                  (공통 {threeLayer.commonScore}/40 · 역할 {threeLayer.roleScore}/30 · 성향{' '}
                  {threeLayer.archetypeScore}/30)
                </span>
              ) : null}
            </div>
          </div>
        </div>

        {/* Center/Right: VS Enemy + Matchup Verdict + Member Link */}
        <div className="flex flex-wrap items-center gap-2.5 md:justify-end">
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${matchupVerdict.cls}`}
          >
            {matchupVerdict.label}
          </span>

          {enemy && (
            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#FFF1F2]/70 border border-[#FECDD3]">
              <Swords className="w-3.5 h-3.5 text-[#BE123C] shrink-0" />
              <ChampionAvatar
                championName={enemy.championName}
                ddragonVersion={ddragonVersion}
                size="sm"
                tone="enemy"
                className="!w-7 !h-7"
              />
              <div className="text-right">
                <p className="text-[11px] font-extrabold text-[#121A14] leading-tight">
                  상대 {enemy.championName}
                </p>
                <p className="font-mono text-[10px] text-[#BE123C] font-bold tabular-nums">
                  {enemy.kills}/{enemy.deaths}/{enemy.assists}
                </p>
              </div>
            </div>
          )}

          {memberKey && (
            <button
              type="button"
              onClick={() => onSelectMember(memberKey)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-full bg-[#F7F8F5] hover:bg-[#ECFCCB] border border-[#E1E5DC] text-[#121A14] cursor-pointer transition-colors"
            >
              <span>개인 페이지</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 2. LANING 10m / 15m SNAPSHOT + RISK STRIP */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono tabular-nums">
        <div className="rounded-xl bg-[#F7F8F5] border border-[#E1E5DC] px-3 py-2">
          <p className="text-[10px] font-sans text-[#5A665C]">10분 라인전 격차</p>
          <p
            className={`font-extrabold mt-0.5 ${
              player.goldDiff10 >= 0 ? 'text-[#3F6212]' : 'text-[#BE123C]'
            }`}
          >
            {formatSigned(player.goldDiff10)}G · CS {formatSigned(player.csDiff10)}
          </p>
        </div>
        <div className="rounded-xl bg-[#F7F8F5] border border-[#E1E5DC] px-3 py-2">
          <p className="text-[10px] font-sans text-[#5A665C]">15분 라인전 격차</p>
          <p
            className={`font-extrabold mt-0.5 ${
              player.goldDiff15 >= 0 ? 'text-[#3F6212]' : 'text-[#BE123C]'
            }`}
          >
            {formatSigned(player.goldDiff15)}G · CS {formatSigned(player.csDiff15)}
          </p>
        </div>
        <div className="rounded-xl bg-[#F7F8F5] border border-[#E1E5DC] px-3 py-2">
          <p className="text-[10px] font-sans text-[#5A665C]">한타 생존 · 유효 딜</p>
          <p className="font-extrabold text-[#121A14] mt-0.5">
            생존 {player.teamfightSurvivalRate ?? 55}% · 딜 {player.effectiveDamageRatio ?? 48}%
          </p>
        </div>
        <div className="rounded-xl bg-[#F7F8F5] border border-[#E1E5DC] px-3 py-2">
          <p className="text-[10px] font-sans text-[#5A665C]">리스크 데스</p>
          <p
            className={`font-extrabold mt-0.5 ${
              player.isolatedDeaths + player.preObjectiveDeaths === 0
                ? 'text-[#3F6212]'
                : 'text-[#BE123C]'
            }`}
          >
            고립 {player.isolatedDeaths} · 직전 {player.preObjectiveDeaths}회
          </p>
        </div>
      </div>

      {/* 3 & 4. Mirror Bars + Strengths vs Weaknesses */}
      <RoleMatchupMirrorSection
        player={player}
        enemy={enemy}
        mirrorMetrics={mirrorMetrics}
        strengths={strengths}
        weaknesses={weaknesses}
      />

      {/* Optional Quadrant Context Note */}
      {quadrant && (
        <p className="text-[11px] text-[#5A665C] bg-[#F7F8F5] border border-[#E1E5DC] rounded-xl px-3 py-2 leading-relaxed">
          <strong className={quadrant.toneClass}>
            [{quadrant.shortLabel}] {quadrant.title}:
          </strong>{' '}
          {quadrant.nextAction}
        </p>
      )}

      {/* 5. COLLAPSIBLE 5-DUTY DETAILED SCORECARD TABLE */}
      <RoleScorecardTable scorecard={scorecard} mode="compact" />

      {/* 6. RIOT CHALLENGE MICRO SIGNALS */}
      <RoleRiotMicroSignals player={player} />
    </article>
  );
};
