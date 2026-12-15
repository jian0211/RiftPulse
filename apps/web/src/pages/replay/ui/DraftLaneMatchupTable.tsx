import { Swords } from 'lucide-react';
import type React from 'react';
import { resolveChampionArchetype } from '../../../entities/champion-archetype/index.ts';
import { formatSigned } from '../../../shared/lib/index.ts';
import {
  type EnemyPlayerSlot,
  type MatchLaneMatchupTip,
  type PlayerMatchMetrics,
  type PlayerRoleScorecard,
  ROLE_LABELS,
} from '../../../shared/model/index.ts';
import { ChampionAvatar } from '../../../shared/ui/index.ts';

export interface DraftLaneScorecardEntry {
  player: PlayerMatchMetrics;
  enemy: EnemyPlayerSlot | null;
  tip: MatchLaneMatchupTip | null;
  scorecard: PlayerRoleScorecard;
}

interface DraftLaneMatchupTableProps {
  roleScorecards: DraftLaneScorecardEntry[];
  ddragonVersion: string;
}

function getTipAdvantageBadgeClass(advantage: MatchLaneMatchupTip['advantage']): string {
  if (advantage === 'ally') return 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]';
  if (advantage === 'enemy') return 'bg-[#FFE4E6] text-[#BE123C] border-[#FECDD3]';
  return 'bg-[#F7F8F5] text-[#5A665C] border-[#E1E5DC]';
}

function getLaneOutcomeTag(
  tip: MatchLaneMatchupTip | null,
  goldDiff15: number
): { text: string; cls: string } | null {
  if (!tip) return null;
  if (tip.advantage === 'ally' && goldDiff15 <= -300) {
    return { text: '우세 구도 미활용', cls: 'bg-[#FFE4E6] text-[#BE123C] border-[#FECDD3]' };
  }
  if (tip.advantage === 'enemy' && goldDiff15 >= 0) {
    return { text: '불리 구도 선전', cls: 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]' };
  }
  return null;
}

export const DraftLaneMatchupTable: React.FC<DraftLaneMatchupTableProps> = ({
  roleScorecards,
  ddragonVersion,
}) => {
  return (
    <section className="rp-card overflow-hidden">
      <div className="px-5 py-4 border-b border-[#E1E5DC] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Swords className="w-4 h-4 text-[#4D7C0F]" />
          <h3 className="text-sm font-bold text-[#121A14]">
            포지션별 5:5 매치업 · 상성 &amp; 실제 라인전 결과
          </h3>
        </div>
        <span className="text-xs font-mono text-[#5A665C]">
          15분 골드차(GD@15) · CS차(CSD@15) 기준
        </span>
      </div>
      <div className="divide-y divide-[#E1E5DC]">
        {roleScorecards.map(({ player, enemy, tip, scorecard }) => {
          const enemyArch = enemy ? resolveChampionArchetype(enemy.championName, enemy.role) : null;
          const outcomeTag = getLaneOutcomeTag(tip, player.goldDiff15);

          return (
            <div
              key={player.role}
              className="px-5 py-3.5 space-y-2 hover:bg-[#F7F8F5] transition-colors"
            >
              <div className="grid grid-cols-1 md:grid-cols-12 items-center gap-3">
                <div className="md:col-span-4 flex items-center gap-3">
                  <span className="w-10 text-xs font-mono font-bold text-[#4D7C0F]">
                    {ROLE_LABELS[player.role]}
                  </span>
                  <ChampionAvatar
                    championName={player.championName}
                    ddragonVersion={ddragonVersion}
                    size="md"
                    tone="ally"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#121A14] truncate">
                      {player.displayName}{' '}
                      <span className="text-[#5A665C] font-normal">({player.championName})</span>
                    </p>
                    <div className="flex flex-wrap items-center gap-1 mt-0.5">
                      {scorecard.archetype && (
                        <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-[#ECFCCB] text-[#3F6212]">
                          {scorecard.archetype.shortTag}
                        </span>
                      )}
                      {tip && (
                        <span
                          className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${getTipAdvantageBadgeClass(
                            tip.advantage
                          )}`}
                        >
                          {tip.advantageLabel}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="md:col-span-4 flex flex-col items-center justify-center gap-1">
                  <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                    <span
                      className={
                        player.goldDiff15 >= 0
                          ? 'text-[#3F6212] font-bold'
                          : 'text-[#BE123C] font-bold'
                      }
                    >
                      GD@15 {formatSigned(player.goldDiff15)}G
                    </span>
                    <span className="text-[#C8D0BF]">|</span>
                    <span
                      className={
                        player.csDiff15 >= 0
                          ? 'text-[#3F6212] font-semibold'
                          : 'text-[#BE123C] font-semibold'
                      }
                    >
                      CS@15 {formatSigned(player.csDiff15)}
                    </span>
                  </div>
                  {outcomeTag && (
                    <span
                      className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${outcomeTag.cls}`}
                    >
                      {outcomeTag.text}
                    </span>
                  )}
                </div>

                <div className="md:col-span-4 flex items-center md:justify-end gap-3">
                  {enemy ? (
                    <>
                      <div className="min-w-0 md:text-right">
                        <p className="text-xs font-bold text-[#121A14] truncate">
                          {enemy.championName}{' '}
                          <span className="text-[11px] font-mono text-[#5A665C]">
                            ({enemy.kills}/{enemy.deaths}/{enemy.assists})
                          </span>
                        </p>
                        {enemyArch && (
                          <span className="inline-block mt-0.5 px-2 py-0.5 text-[10px] font-semibold rounded-full bg-[#FFE4E6] text-[#BE123C]">
                            {enemyArch.shortTag}
                          </span>
                        )}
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

              {tip?.earlyTip && (
                <p className="text-[11px] text-[#3C4A3F] bg-[#F7F8F5] border border-[#E1E5DC]/80 rounded-xl px-3 py-1.5 leading-relaxed">
                  <strong className="text-[#4D7C0F] mr-1">운영 포인트:</strong>
                  {tip.earlyTip}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
