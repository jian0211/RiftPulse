import { Users } from 'lucide-react';
import type React from 'react';
import type { MemberProfileDeepDive } from '../../../entities/member-profile/index.ts';
import { formatSigned } from '../../../shared/lib/index.ts';
import type { PlayerAggregate, Role } from '../../../shared/model/index.ts';
import { gradeBadgeLightClass, winRateBarClass, winRateTextClass } from './individualTypes.ts';

interface MemberRoleAndSynergyColumnProps {
  player: PlayerAggregate;
  deepDive: MemberProfileDeepDive;
  onJumpToRoleLogs: (role: Role) => void;
  onSelectMember: (memberKey: string) => void;
}

const RoleBreakdownCard: React.FC<{
  deepDive: MemberProfileDeepDive;
  onJumpToRoleLogs: (role: Role) => void;
}> = ({ deepDive, onJumpToRoleLogs }) => (
  <section className="rp-card overflow-hidden">
    <div className="px-5 py-4 border-b border-[#E1E5DC] flex items-center justify-between gap-2">
      <div>
        <p className="font-mono text-[11px] font-bold text-[#4D7C0F]">ROLE BREAKDOWN</p>
        <h3 className="text-sm font-extrabold text-[#121A14] mt-0.5">
          포지션별 승률 · 라인전 · 역할 점수
        </h3>
      </div>
      <span className="text-[11px] text-[#5A665C]">클릭 시 경기 필터</span>
    </div>

    <div className="divide-y divide-[#E1E5DC]">
      {deepDive.roleBreakdown.map((rb) => (
        <button
          key={rb.role}
          type="button"
          onClick={() => onJumpToRoleLogs(rb.role)}
          className="w-full text-left px-5 py-3.5 hover:bg-[#F7F8F5] transition-colors space-y-2 cursor-pointer group"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="px-2.5 py-0.5 text-[11px] font-mono font-extrabold rounded-full bg-[#132118] text-[#84CC16]">
                {rb.label}
              </span>
              <span className="text-xs font-mono font-semibold text-[#121A14] tabular-nums">
                {rb.games}경기 ({rb.pickRate}%)
              </span>
              <span
                className={`px-2 py-0.5 text-[10px] font-mono font-extrabold rounded-full border ${gradeBadgeLightClass(rb.roleGrade)}`}
              >
                {rb.avgRoleScore} · {rb.roleGrade}
              </span>
            </div>
            <div className="text-right font-mono tabular-nums text-xs shrink-0">
              <span className={`font-extrabold ${winRateTextClass(rb.winRate)}`}>
                {rb.winRate}%
              </span>
              <span className="text-[#5A665C] ml-1.5">
                {rb.wins}승 {rb.losses}패
              </span>
            </div>
          </div>

          <div className="h-2 w-full bg-[#EDF1E8] rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${winRateBarClass(rb.winRate)}`}
              style={{ width: `${Math.max(8, rb.winRate)}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-[#5A665C]">
            <div className="flex items-center gap-2.5">
              <span>KDA {rb.avgKda}</span>
              <span
                className={`font-bold ${rb.avgGoldDiff15 >= 0 ? 'text-[#3F6212]' : 'text-[#E11D48]'}`}
              >
                15분 {formatSigned(rb.avgGoldDiff15)}G
              </span>
              <span>KP {rb.avgKp}%</span>
            </div>
            {rb.topChampions.length > 0 && (
              <span className="font-sans text-[#5A665C] truncate max-w-[140px]">
                주력: {rb.topChampions.join(', ')}
              </span>
            )}
          </div>
        </button>
      ))}
    </div>
  </section>
);

const TeammateChemistryCard: React.FC<{
  player: PlayerAggregate;
  deepDive: MemberProfileDeepDive;
  onSelectMember: (memberKey: string) => void;
}> = ({ player, deepDive, onSelectMember }) => (
  <section className="rp-card overflow-hidden">
    <div className="px-5 py-4 border-b border-[#E1E5DC] flex items-center justify-between gap-2">
      <div>
        <p className="font-mono text-[11px] font-bold text-[#4D7C0F] inline-flex items-center gap-1">
          <Users className="w-3 h-3" />
          <span>SQUAD CHEMISTRY</span>
        </p>
        <h3 className="text-sm font-extrabold text-[#121A14] mt-0.5">우리 팀원별 함께 출전 승률</h3>
      </div>
      <span className="text-[11px] text-[#5A665C] font-mono font-semibold">
        본인 평균 {player.winRate}%
      </span>
    </div>

    {deepDive.teammateSynergies.length === 0 ? (
      <div className="p-5 text-xs text-[#5A665C] text-center">
        함께 출전한 팀원 기록이 없습니다.
      </div>
    ) : (
      <div className="divide-y divide-[#E1E5DC]">
        {deepDive.teammateSynergies.map((syn, idx) => (
          <button
            key={syn.memberKey}
            type="button"
            onClick={() => onSelectMember(syn.memberKey)}
            className="w-full text-left px-5 py-3 hover:bg-[#F7F8F5] transition-colors flex items-center justify-between gap-3 cursor-pointer group"
          >
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold text-[#121A14] group-hover:text-[#4D7C0F] transition-colors">
                  {syn.displayName}
                </span>
                {idx === 0 && syn.games >= 3 && syn.winRate >= 50 && (
                  <span className="px-2 py-0.5 text-[10px] font-extrabold rounded-full bg-[#ECFCCB] text-[#3F6212] border border-[#BEF264]">
                    베스트 파트너
                  </span>
                )}
                <span className="text-[10px] font-mono text-[#5A665C]">{syn.topRolesPair}</span>
              </div>
              <p className="text-[11px] font-mono text-[#5A665C] tabular-nums">
                {syn.games}경기 ({syn.wins}승 {syn.losses}패) · 합산 KP {syn.avgCombinedKp}%
              </p>
            </div>

            <div className="text-right font-mono tabular-nums shrink-0">
              <div className={`text-sm font-extrabold ${winRateTextClass(syn.winRate)}`}>
                {syn.winRate}%
              </div>
              <div
                className={`text-[10px] font-bold ${
                  syn.deltaFromOwnWinRate >= 0 ? 'text-[#3F6212]' : 'text-[#E11D48]'
                }`}
              >
                평균 대비 {formatSigned(syn.deltaFromOwnWinRate)}%p
              </div>
            </div>
          </button>
        ))}
      </div>
    )}
  </section>
);

const MatchConditionsCard: React.FC<{ deepDive: MemberProfileDeepDive }> = ({ deepDive }) => (
  <section className="rp-card p-5 space-y-4">
    <div>
      <p className="font-mono text-[11px] font-bold text-[#4D7C0F]">MATCH CONDITIONS</p>
      <h3 className="text-sm font-extrabold text-[#121A14] mt-0.5">
        진영 · 시간대 · 팀 조합별 승률
      </h3>
    </div>

    <div className="grid grid-cols-2 gap-2.5">
      {deepDive.conditionSplits.sides.map((side) => (
        <div
          key={side.key}
          className={`p-3.5 rounded-2xl border ${
            side.key === 'blue' ? 'bg-sky-50/80 border-sky-200' : 'bg-rose-50/70 border-rose-200'
          }`}
        >
          <div className="flex items-center justify-between text-[11px]">
            <span
              className={`font-extrabold ${side.key === 'blue' ? 'text-sky-700' : 'text-rose-700'}`}
            >
              {side.label}
            </span>
            <span className="font-mono text-[#5A665C] tabular-nums">{side.games}판</span>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between font-mono tabular-nums">
            <span
              className={`text-base font-extrabold ${
                side.games > 0 ? winRateTextClass(side.winRate) : 'text-[#8A978C]'
              }`}
            >
              {side.games > 0 ? `${side.winRate}%` : '-'}
            </span>
            <span className="text-[11px] text-[#5A665C]">
              {side.wins}승 {side.games - side.wins}패
            </span>
          </div>
        </div>
      ))}
    </div>

    <div className="space-y-2 pt-1">
      <p className="text-[11px] font-bold text-[#5A665C]">경기 시간대별 승률</p>
      <div className="grid grid-cols-3 gap-2">
        {deepDive.conditionSplits.durations.map((dur) => (
          <div key={dur.key} className="rp-card-subtle p-3 text-center space-y-1">
            <p className="text-[11px] font-bold text-[#121A14]">{dur.label}</p>
            <p className="text-[10px] text-[#5A665C]">{dur.sublabel}</p>
            <p
              className={`font-mono text-sm font-extrabold tabular-nums ${
                dur.games > 0 ? winRateTextClass(dur.winRate) : 'text-[#8A978C]'
              }`}
            >
              {dur.games > 0 ? `${dur.winRate}%` : '—'}
            </p>
            <p className="font-mono text-[10px] text-[#5A665C] tabular-nums">
              {dur.wins}승 {dur.games - dur.wins}패
            </p>
          </div>
        ))}
      </div>
    </div>

    {deepDive.conditionSplits.comps.length > 0 && (
      <div className="space-y-1.5 pt-2 border-t border-[#E1E5DC]">
        <p className="text-[11px] font-bold text-[#5A665C]">팀 조합 스타일별 승률</p>
        <div className="space-y-1.5">
          {deepDive.conditionSplits.comps.slice(0, 4).map((comp) => (
            <div key={comp.key} className="flex items-center justify-between text-xs py-1">
              <span className="text-[#121A14] font-medium truncate pr-2">{comp.label}</span>
              <span className="font-mono tabular-nums shrink-0">
                <span className={`font-extrabold ${winRateTextClass(comp.winRate)}`}>
                  {comp.winRate}%
                </span>
                <span className="text-[#5A665C] ml-1.5 text-[11px]">
                  ({comp.wins}승 {comp.games - comp.wins}패)
                </span>
              </span>
            </div>
          ))}
        </div>
      </div>
    )}
  </section>
);

export const MemberRoleAndSynergyColumn: React.FC<MemberRoleAndSynergyColumnProps> = ({
  player,
  deepDive,
  onJumpToRoleLogs,
  onSelectMember,
}) => (
  <div className="xl:col-span-5 space-y-6">
    <RoleBreakdownCard deepDive={deepDive} onJumpToRoleLogs={onJumpToRoleLogs} />
    <TeammateChemistryCard player={player} deepDive={deepDive} onSelectMember={onSelectMember} />
    <MatchConditionsCard deepDive={deepDive} />
  </div>
);
