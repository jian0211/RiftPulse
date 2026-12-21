import { ArrowUpRight } from 'lucide-react';
import type React from 'react';
import type { IndividualThreeLayerScore } from '../../../entities/kpi-diagnosis/index.ts';
import {
  type EnemyPlayerSlot,
  type PlayerMatchMetrics,
  type PlayerRoleScorecard,
  ROLE_LABELS,
} from '../../../shared/model/index.ts';
import { ChampionAvatar } from '../../../shared/ui/index.ts';
import { buildPlayerMirrorRows } from './playerMirrorRows.ts';
import { RoleScorecardTable } from './RoleScorecardTable.tsx';

interface RoleMatchupCardProps {
  player: PlayerMatchMetrics;
  enemy: EnemyPlayerSlot | null;
  scorecard: PlayerRoleScorecard;
  threeLayer?: IndividualThreeLayerScore | null;
  gameDurationSec: number;
  ddragonVersion: string;
  onSelectMember: (memberKey: string) => void;
}

function resolveSideTextClass(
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

export const RoleMatchupCard: React.FC<RoleMatchupCardProps> = ({
  player,
  enemy,
  scorecard,
  threeLayer,
  gameDurationSec,
  ddragonVersion,
  onSelectMember,
}) => {
  const durMin = Math.max(1, gameDurationSec / 60);
  const displayScore = threeLayer?.totalScore ?? scorecard.totalScore;
  const displayGrade = threeLayer?.grade ?? scorecard.grade;
  const rows = buildPlayerMirrorRows(player, enemy, durMin);
  const memberKey = player.memberKey;

  return (
    <article className="rp-card overflow-hidden">
      {/* 3-COLUMN HEADER: ALLY | ROLE | ENEMY */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 py-3.5 bg-[#F7F8F5] border-b border-[#E1E5DC]">
        <div className="flex items-center gap-2.5 min-w-0">
          <ChampionAvatar
            championName={player.championName}
            ddragonVersion={ddragonVersion}
            size="md"
            tone="ally"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-sm font-extrabold text-[#121A14] truncate">
                {player.displayName}
              </span>
              <span className="text-[11px] font-mono font-bold text-[#3F6212]">
                {displayGrade} ({displayScore})
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-[#5A665C]">
              <span className="truncate">{player.championName}</span>
              {memberKey && (
                <button
                  type="button"
                  onClick={() => onSelectMember(memberKey)}
                  className="inline-flex items-center gap-0.5 text-[#4D7C0F] hover:text-[#365314] font-semibold cursor-pointer shrink-0"
                >
                  <span>상세</span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center gap-0.5 px-2">
          <span className="text-[11px] font-mono font-extrabold px-2.5 py-0.5 rounded-full bg-[#132118] text-[#84CC16]">
            {ROLE_LABELS[player.role]}
          </span>
          <span className="text-[9px] font-mono font-bold text-[#8A978C]">VS</span>
        </div>

        <div className="flex items-center justify-end gap-2.5 min-w-0">
          {enemy ? (
            <>
              <div className="min-w-0 text-right">
                <p className="text-sm font-extrabold text-[#121A14] truncate">
                  {enemy.championName}
                </p>
                <p className="text-[11px] text-[#BE123C] font-semibold">상대</p>
              </div>
              <ChampionAvatar
                championName={enemy.championName}
                ddragonVersion={ddragonVersion}
                size="md"
                tone="enemy"
              />
            </>
          ) : (
            <span className="text-xs text-[#8A978C]">상대 정보 없음</span>
          )}
        </div>
      </div>

      {/* 3-COLUMN MIRROR ROWS: ALLY | METRIC LABEL | ENEMY */}
      <div className="divide-y divide-[#E1E5DC] bg-white">
        {rows.map((row) => (
          <div key={row.label}>
            {row.sectionBreak && (
              <div className="grid grid-cols-3 items-center px-4 py-1 bg-[#F7F8F5] text-[10px] font-bold text-[#5A665C]">
                <span />
                <span className="text-center tracking-wide">{row.sectionBreak}</span>
                <span />
              </div>
            )}
            <div className="grid grid-cols-3 items-center px-4 py-2 text-xs font-mono tabular-nums">
              <span
                className={`text-center ${resolveSideTextClass(row.allyVal, row.enemyVal, 'ally')}`}
              >
                {row.allyDisplay}
              </span>
              <span className="text-center font-sans text-[11px] font-semibold text-[#5A665C]">
                {row.label}
              </span>
              <span
                className={`text-center ${resolveSideTextClass(row.enemyVal, row.allyVal, 'enemy')}`}
              >
                {row.enemyDisplay}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* COLLAPSIBLE DETAILED ROLE SCORECARD */}
      <div className="px-4 py-3 bg-[#F7F8F5] border-t border-[#E1E5DC]">
        <RoleScorecardTable scorecard={scorecard} mode="compact" />
      </div>
    </article>
  );
};
