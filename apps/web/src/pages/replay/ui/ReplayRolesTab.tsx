import { Check, Layers, Plus } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';
import type { IndividualThreeLayerScore } from '../../../entities/kpi-diagnosis/index.ts';
import {
  evaluateDiagnosticQuadrant,
  type SingleMatchFourPillarSummary,
} from '../../../entities/win-pillar/index.ts';
import { formatSigned } from '../../../shared/lib/index.ts';
import {
  type ActionItem,
  type DifficultyLevel,
  type EnemyPlayerSlot,
  type LatestMatchReport,
  type MetricKey,
  type PlayerMatchMetrics,
  type PlayerRoleScorecard,
  ROLE_LABELS,
  type Role,
} from '../../../shared/model/index.ts';
import { ChampionAvatar } from '../../../shared/ui/index.ts';
import { ReplayStatsTable } from './ReplayStatsTable.tsx';
import { RoleMatchupCard } from './RoleMatchupCard.tsx';

export interface ReplayRoleScorecardItem {
  player: PlayerMatchMetrics;
  enemy: EnemyPlayerSlot | null;
  scorecard: PlayerRoleScorecard;
  threeLayer: IndividualThreeLayerScore | null;
}

interface ReplayRolesTabProps {
  roleScorecards: ReplayRoleScorecardItem[];
  fourPillars: SingleMatchFourPillarSummary;
  legacyReport: LatestMatchReport | null;
  actions: ActionItem[];
  gameDurationSec: number;
  ddragonVersion: string;
  onSelectMember: (memberKey: string) => void;
  onAddTeamPromise: (promise: {
    metricKey: MetricKey;
    difficulty: DifficultyLevel;
    title: string;
    currentValue: string;
    goalValue: string;
    howToExecute: string;
  }) => Promise<void>;
}

function getLeadBadge(scorecard: PlayerRoleScorecard): { text: string; cls: string } {
  if (!scorecard.hasEnemyComparison) {
    return { text: '표준 평가', cls: 'bg-white text-[#5A665C] border-[#E1E5DC]' };
  }
  const lead = scorecard.enemyWinCount - scorecard.enemyLoseCount;
  if (lead > 0) {
    return {
      text: `우세 ${scorecard.enemyWinCount}:${scorecard.enemyLoseCount}`,
      cls: 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]',
    };
  }
  if (lead < 0) {
    return {
      text: `열세 ${scorecard.enemyWinCount}:${scorecard.enemyLoseCount}`,
      cls: 'bg-[#FFE4E6] text-[#BE123C] border-[#FECDD3]',
    };
  }
  return {
    text: `호각 ${scorecard.enemyWinCount}:${scorecard.enemyLoseCount}`,
    cls: 'bg-[#FEF9C3] text-[#A16207] border-[#FDE047]',
  };
}

function getGoldDiffTextClass(goldDiff15: number, isSelected: boolean): string {
  if (goldDiff15 >= 0) return isSelected ? 'text-[#84CC16]' : 'text-[#3F6212]';
  return isSelected ? 'text-[#FDA4AF]' : 'text-[#BE123C]';
}

export const ReplayRolesTab: React.FC<ReplayRolesTabProps> = ({
  roleScorecards,
  fourPillars,
  legacyReport,
  actions,
  gameDurationSec,
  ddragonVersion,
  onSelectMember,
  onAddTeamPromise,
}) => {
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<Role | 'ALL'>('ALL');
  const [pinning, setPinning] = useState(false);

  const promisePinned = legacyReport
    ? actions.some((a) => a.status === 'open' && a.title === legacyReport.nextGamePromise.title)
    : false;

  const filteredScorecards =
    selectedRoleFilter === 'ALL'
      ? roleScorecards
      : roleScorecards.filter((item) => item.player.role === selectedRoleFilter);

  return (
    <div className="space-y-5">
      {/* 5-Lane Head-to-Head Matchup Scoreboard (TOP ~ SUP) */}
      {roleScorecards.length > 0 && (
        <section className="rp-card p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#4D7C0F] shrink-0" />
                <h3 className="text-sm font-extrabold text-[#121A14]">
                  5포지션 맞라이너 1:1 성적 전광판
                </h3>
              </div>
              <p className="text-xs text-[#5A665C] mt-0.5">
                포지션 카드를 클릭하면 해당 라인의 맞라이너 비교만 집중해서 볼 수 있습니다. (개인
                토탈 3계층: 공통 40 + 역할 30 + 성향 30 · S~D 5단계)
              </p>
            </div>
            {selectedRoleFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedRoleFilter('ALL')}
                className="px-3 py-1 rounded-full text-xs font-bold bg-[#132118] text-[#84CC16] hover:bg-[#1B2F22] cursor-pointer transition-colors"
              >
                전체 5포지션 보기
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {roleScorecards.map(({ player, enemy, scorecard, threeLayer }) => {
              const displayScore = threeLayer?.totalScore ?? scorecard.totalScore;
              const displayGrade = threeLayer?.grade ?? scorecard.grade;
              const isSelected = selectedRoleFilter === player.role;
              const leadBadge = getLeadBadge(scorecard);

              return (
                <button
                  key={`board_${player.role}`}
                  type="button"
                  onClick={() =>
                    setSelectedRoleFilter((prev) => (prev === player.role ? 'ALL' : player.role))
                  }
                  className={`text-left rounded-2xl p-3 border transition-all cursor-pointer space-y-2 ${
                    isSelected
                      ? 'bg-[#132118] border-[#4D7C0F] text-[#F7FAF7] shadow-md ring-2 ring-[#84CC16]/40'
                      : 'bg-[#F7F8F5] border-[#E1E5DC] hover:border-[#84CC16] text-[#121A14]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[11px]">
                    <span
                      className={`font-mono font-extrabold ${
                        isSelected ? 'text-[#84CC16]' : 'text-[#4D7C0F]'
                      }`}
                    >
                      {ROLE_LABELS[player.role]}
                    </span>
                    <span
                      className={`font-mono font-extrabold tabular-nums ${
                        isSelected ? 'text-[#F7FAF7]' : 'text-[#121A14]'
                      }`}
                    >
                      {displayGrade} ({displayScore})
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <ChampionAvatar
                        championName={player.championName}
                        ddragonVersion={ddragonVersion}
                        size="sm"
                        tone="ally"
                        className="!w-7 !h-7 shrink-0"
                      />
                      <div className="min-w-0">
                        <p
                          className={`text-[11px] font-bold truncate ${
                            isSelected ? 'text-[#F7FAF7]' : 'text-[#121A14]'
                          }`}
                        >
                          {player.displayName}
                        </p>
                        <p
                          className={`font-mono text-[10px] tabular-nums ${
                            isSelected ? 'text-[#A3B8A9]' : 'text-[#5A665C]'
                          }`}
                        >
                          {player.kills}/{player.deaths}/{player.assists}
                        </p>
                      </div>
                    </div>
                    {enemy && (
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="font-mono text-[9px] text-[#8A978C]">vs</span>
                        <ChampionAvatar
                          championName={enemy.championName}
                          ddragonVersion={ddragonVersion}
                          size="sm"
                          tone="enemy"
                          className="!w-6 !h-6 shrink-0"
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-1 pt-1 border-t border-black/10">
                    <span
                      className={`font-mono text-[10px] font-bold tabular-nums ${getGoldDiffTextClass(
                        player.goldDiff15,
                        isSelected
                      )}`}
                    >
                      15m {formatSigned(player.goldDiff15)}G
                    </span>
                    <span
                      className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-full border ${leadBadge.cls}`}
                    >
                      {leadBadge.text}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Detailed 1:1 Role Matchup Scorecards */}
      <div className="space-y-4">
        {filteredScorecards.map(({ player, enemy, scorecard, threeLayer }) => {
          const q = evaluateDiagnosticQuadrant(fourPillars, {
            ...scorecard,
            totalScore: threeLayer?.totalScore ?? scorecard.totalScore,
            grade: threeLayer?.grade ?? scorecard.grade,
          });
          return (
            <RoleMatchupCard
              key={player.role}
              player={player}
              enemy={enemy}
              scorecard={scorecard}
              threeLayer={threeLayer}
              quadrant={q}
              gameDurationSec={gameDurationSec}
              ddragonVersion={ddragonVersion}
              onSelectMember={onSelectMember}
            />
          );
        })}
      </div>

      {/* Unified Team Core Combat & Macro Stats Comparison Table */}
      <ReplayStatsTable rows={roleScorecards} gameDurationSec={gameDurationSec} />

      {/* Next Match Promise */}
      {legacyReport && (
        <section className="rp-anchor p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-mono font-bold text-[#84CC16]">
              다음 경기 팀 약속 추천 · {legacyReport.nextGamePromise.timingTag}
            </p>
            <p className="text-sm font-bold text-[#F7FAF7]">{legacyReport.nextGamePromise.title}</p>
            <p className="text-xs text-[#A3B8A9]">{legacyReport.nextGamePromise.voiceScript}</p>
          </div>
          <button
            type="button"
            disabled={promisePinned || pinning}
            onClick={async () => {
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
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-full bg-[#84CC16] hover:bg-[#9BE22B] text-[#121A14] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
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
        </section>
      )}
    </div>
  );
};
