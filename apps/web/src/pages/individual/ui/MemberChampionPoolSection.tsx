import type React from 'react';
import type { MemberProfileDeepDive } from '../../../entities/member-profile/index.ts';
import { formatSigned } from '../../../shared/lib/index.ts';
import { type PlayerAggregate, ROLE_LABELS } from '../../../shared/model/index.ts';
import { ChampionAvatar } from '../../../shared/ui/index.ts';
import { gradeBadgeLightClass, winRateTextClass } from './individualTypes.ts';

interface MemberChampionPoolSectionProps {
  player: PlayerAggregate;
  deepDive: MemberProfileDeepDive;
  ddragonVersion?: string;
  showAllChamps: boolean;
  onToggleShowAllChamps: () => void;
  onJumpToChampLogs: (championName: string) => void;
}

export const MemberChampionPoolSection: React.FC<MemberChampionPoolSectionProps> = ({
  player,
  deepDive,
  ddragonVersion,
  showAllChamps,
  onToggleShowAllChamps,
  onJumpToChampLogs,
}) => {
  const displayedChampions = showAllChamps
    ? deepDive.championPool
    : deepDive.championPool.slice(0, 7);

  return (
    <section className="rp-card overflow-hidden">
      <div className="px-5 py-4 border-b border-[#E1E5DC] flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-mono text-[11px] font-bold text-[#4D7C0F]">
            CHAMPION POOL · {deepDive.uniqueChampionCount}종
          </p>
          <h3 className="text-sm font-extrabold text-[#121A14] mt-0.5">
            {player.displayName}님의 모스트 챔피언 성적
          </h3>
        </div>
        <span className="text-[11px] text-[#5A665C]">챔피언 클릭 시 경기 로그 이동</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#E1E5DC] bg-[#F7F8F5] text-[11px] text-[#5A665C]">
              <th className="py-2.5 px-4 font-bold">챔피언</th>
              <th className="py-2.5 px-3 font-bold text-right">승률 · 전적</th>
              <th className="py-2.5 px-3 font-bold text-right">KDA</th>
              <th className="py-2.5 px-3 font-bold text-right">15분 골드차</th>
              <th className="py-2.5 px-3 font-bold text-right">CS/분 · 딜%</th>
              <th className="py-2.5 px-4 font-bold text-right">역할 점수</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E1E5DC]">
            {displayedChampions.map((ch) => (
              <tr
                key={ch.championName}
                onClick={() => onJumpToChampLogs(ch.championName)}
                className="hover:bg-[#F7F8F5] transition-colors cursor-pointer group"
              >
                <td className="py-2.5 px-4">
                  <div className="flex items-center gap-2.5">
                    <ChampionAvatar
                      championName={ch.championName}
                      ddragonVersion={ddragonVersion}
                      size="sm"
                      tone="neutral"
                    />
                    <div className="min-w-0">
                      <p className="font-extrabold text-[#121A14] group-hover:text-[#4D7C0F] transition-colors truncate">
                        {ch.championName}
                      </p>
                      <p className="text-[10px] text-[#5A665C] flex items-center gap-1">
                        <span className="font-mono font-bold text-[#4D7C0F]">
                          {ROLE_LABELS[ch.primaryRole]}
                        </span>
                        <span>·</span>
                        <span>{ch.archetypeTag}</span>
                      </p>
                    </div>
                  </div>
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                  <div className={`font-extrabold ${winRateTextClass(ch.winRate)}`}>
                    {ch.winRate}%
                  </div>
                  <div className="text-[10px] text-[#5A665C]">
                    {ch.wins}승 {ch.losses}패 ({ch.games}판)
                  </div>
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                  <div className="font-bold text-[#121A14]">{ch.kda}:1</div>
                  <div className="text-[10px] text-[#5A665C]">
                    {ch.avgKills}/{ch.avgDeaths}/{ch.avgAssists}
                  </div>
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                  <div
                    className={`font-bold ${
                      ch.avgGoldDiff15 >= 0 ? 'text-[#3F6212]' : 'text-[#E11D48]'
                    }`}
                  >
                    {formatSigned(ch.avgGoldDiff15)}G
                  </div>
                  <div className="text-[10px] text-[#5A665C]">
                    CS {formatSigned(ch.avgCsDiff15, 1)}
                  </div>
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                  <div className="font-semibold text-[#121A14]">{ch.avgCspm}/m</div>
                  <div className="text-[10px] text-[#5A665C]">
                    딜 {ch.avgDamageShare}% · KP {ch.avgKp}%
                  </div>
                </td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                  <span
                    className={`inline-block px-2.5 py-0.5 text-[11px] font-extrabold rounded-full border ${gradeBadgeLightClass(ch.roleGrade)}`}
                  >
                    {ch.avgRoleScore} ({ch.roleGrade})
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {deepDive.championPool.length > 7 && (
        <div className="px-5 py-3 border-t border-[#E1E5DC] bg-[#F7F8F5] text-center">
          <button
            type="button"
            onClick={onToggleShowAllChamps}
            className="text-xs font-bold text-[#4D7C0F] hover:text-[#3F6212] cursor-pointer"
          >
            {showAllChamps
              ? '상위 7개만 접기'
              : `전체 ${deepDive.championPool.length}개 챔피언 모두 보기`}
          </button>
        </div>
      )}

      {/* My Champion Archetype Strip */}
      {deepDive.myArchetypes.length > 0 && (
        <div className="px-5 py-4 border-t border-[#E1E5DC] bg-[#F7F8F5] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-extrabold text-[#121A14]">
              내가 다루는 챔피언 스타일(아키타입)별 성적
            </p>
            <span className="text-[11px] text-[#5A665C]">{deepDive.poolStyleHint}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {deepDive.myArchetypes.slice(0, 6).map((arch) => (
              <div
                key={arch.archetypeId}
                className="p-3 rounded-2xl bg-white border border-[#E1E5DC] space-y-1"
              >
                <div className="flex items-center justify-between gap-1 text-xs">
                  <span className="font-bold text-[#121A14] truncate">
                    {ROLE_LABELS[arch.role]} · {arch.shortTag}
                  </span>
                  <span
                    className={`font-mono font-extrabold tabular-nums ${winRateTextClass(arch.winRate)}`}
                  >
                    {arch.winRate}%
                  </span>
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono text-[#5A665C] tabular-nums">
                  <span>
                    {arch.wins}승 {arch.losses}패 · KDA {arch.avgKda}
                  </span>
                  <span
                    className={`font-bold ${
                      arch.avgGoldDiff15 >= 0 ? 'text-[#3F6212]' : 'text-[#E11D48]'
                    }`}
                  >
                    {formatSigned(arch.avgGoldDiff15)}G
                  </span>
                </div>
                <p className="text-[10px] text-[#5A665C] truncate">{arch.champions.join(', ')}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
