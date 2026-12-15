import { AlertTriangle, Flame, Shield, Target } from 'lucide-react';
import type React from 'react';
import type {
  MemberEnemyArchetypeMatchup,
  MemberEnemyChampionMatchup,
  MemberProfileDeepDive,
} from '../../../entities/member-profile/index.ts';
import { formatSigned } from '../../../shared/lib/index.ts';
import { ROLE_LABELS } from '../../../shared/model/index.ts';
import { ChampionAvatar } from '../../../shared/ui/index.ts';
import { winRateBarClass, winRateTextClass } from './individualTypes.ts';

interface MemberMatchupsSectionProps {
  deepDive: MemberProfileDeepDive;
  ddragonVersion?: string;
}

const ArchetypeHighlightCard: React.FC<{
  archetype: MemberEnemyArchetypeMatchup;
  variant: 'weak' | 'strong';
}> = ({ archetype, variant }) => {
  const isWeak = variant === 'weak';
  return (
    <div
      className={`p-4 rounded-2xl border space-y-1 ${
        isWeak ? 'bg-[#FFE4E6]/45 border-[#FDA4AF]/70' : 'bg-[#ECFCCB]/60 border-[#BEF264]'
      }`}
    >
      <p className={`text-[11px] font-extrabold ${isWeak ? 'text-[#BE123C]' : 'text-[#3F6212]'}`}>
        {isWeak ? '가장 까다로운 상대 유형' : '가장 자신 있는 상대 유형'}
      </p>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-extrabold text-[#121A14]">vs {archetype.label}</span>
        <span
          className={`font-mono text-xs font-extrabold tabular-nums ${
            isWeak ? 'text-[#E11D48]' : 'text-[#3F6212]'
          }`}
        >
          승률 {archetype.winRate}% ({archetype.wins}승 {archetype.losses}패)
        </span>
      </div>
      <p className="text-[11px] text-[#5A665C] font-mono tabular-nums">
        15분 평균 {formatSigned(archetype.avgGoldDiff15)}G · 대표:{' '}
        {archetype.sampleEnemies.join(', ')}
      </p>
    </div>
  );
};

function matchupGoldDiffClass(isHardest: boolean, avgGoldDiff15: number): string {
  if (isHardest) {
    return avgGoldDiff15 >= 0 ? 'text-[#5A665C]' : 'text-[#BE123C]';
  }
  return avgGoldDiff15 >= 0 ? 'text-[#4D7C0F]' : 'text-[#5A665C]';
}

const MatchupChampionCard: React.FC<{
  item: MemberEnemyChampionMatchup;
  isHardest: boolean;
  ddragonVersion?: string;
}> = ({ item, isHardest, ddragonVersion }) => (
  <div
    className={`p-2.5 rounded-2xl border flex items-center justify-between gap-2.5 ${
      isHardest ? 'bg-[#FFE4E6]/25 border-[#FDA4AF]/60' : 'bg-[#ECFCCB]/40 border-[#BEF264]'
    }`}
  >
    <div className="flex items-center gap-2.5 min-w-0">
      <ChampionAvatar
        championName={item.championName}
        ddragonVersion={ddragonVersion}
        size="sm"
        tone={isHardest ? 'enemy' : 'ally'}
      />
      <div className="min-w-0">
        <p className="text-xs font-extrabold text-[#121A14] truncate">{item.championName}</p>
        <p className="text-[10px] text-[#5A665C] truncate">
          {ROLE_LABELS[item.role]} · {item.archetypeTag}
        </p>
      </div>
    </div>
    <div className="text-right font-mono tabular-nums shrink-0">
      <div className={`text-xs font-extrabold ${isHardest ? 'text-[#E11D48]' : 'text-[#3F6212]'}`}>
        {item.wins}승 {item.losses}패 ({item.winRate}%)
      </div>
      <div
        className={`text-[10px] font-bold ${matchupGoldDiffClass(isHardest, item.avgGoldDiff15)}`}
      >
        15분 {formatSigned(item.avgGoldDiff15)}G
      </div>
    </div>
  </div>
);

const MatchupChampionList: React.FC<{
  items: MemberEnemyChampionMatchup[];
  variant: 'hardest' | 'best';
  ddragonVersion?: string;
}> = ({ items, variant, ddragonVersion }) => {
  const isHardest = variant === 'hardest';
  return (
    <div className="space-y-2.5">
      <p
        className={`text-xs font-extrabold flex items-center gap-1.5 ${
          isHardest ? 'text-[#E11D48]' : 'text-[#3F6212]'
        }`}
      >
        {isHardest ? <AlertTriangle className="w-3.5 h-3.5" /> : <Shield className="w-3.5 h-3.5" />}
        <span>
          {isHardest ? '주의해야 할 맞라이너 (약세 TOP 4)' : '자신 있는 맞라이너 (우세 TOP 4)'}
        </span>
      </p>
      {items.length === 0 ? (
        <p className="text-xs text-[#5A665C] py-2">
          {isHardest
            ? '뚜렷한 열세 맞라이너 기록이 없습니다.'
            : '충분한 우세 맞라이너 표본이 아직 쌓이지 않았습니다.'}
        </p>
      ) : (
        <div className="space-y-2">
          {items.map((item) => (
            <MatchupChampionCard
              key={item.championName}
              item={item}
              isHardest={isHardest}
              ddragonVersion={ddragonVersion}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const MemberMatchupsSection: React.FC<MemberMatchupsSectionProps> = ({
  deepDive,
  ddragonVersion,
}) => {
  const { matchupAnalysis } = deepDive;

  return (
    <section className="rp-card overflow-hidden">
      <div className="px-5 py-4 border-b border-[#E1E5DC] flex flex-wrap items-center justify-between gap-2 bg-[#FFE4E6]/25">
        <div>
          <p className="font-mono text-[11px] font-bold text-[#E11D48] inline-flex items-center gap-1">
            <Target className="w-3 h-3" />
            <span>MATCHUP &amp; WEAKNESS</span>
          </p>
          <h3 className="text-sm font-extrabold text-[#121A14] mt-0.5">
            어떤 상대 유형·챔피언에게 약하고 강한가?
          </h3>
        </div>
        <span className="text-[11px] font-mono font-semibold text-[#5A665C] tabular-nums">
          맞라인 대조 {matchupAnalysis.comparedGames}경기 기준
        </span>
      </div>

      {matchupAnalysis.comparedGames === 0 ? (
        <div className="p-6 text-xs text-[#5A665C] text-center">
          상대 맞라이너 데이터가 없어 상성 분석을 표시할 수 없습니다.
        </div>
      ) : (
        <div className="p-5 space-y-5">
          {(matchupAnalysis.weakestArchetype || matchupAnalysis.strongestArchetype) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {matchupAnalysis.weakestArchetype && (
                <ArchetypeHighlightCard
                  archetype={matchupAnalysis.weakestArchetype}
                  variant="weak"
                />
              )}
              {matchupAnalysis.strongestArchetype && (
                <ArchetypeHighlightCard
                  archetype={matchupAnalysis.strongestArchetype}
                  variant="strong"
                />
              )}
            </div>
          )}

          {matchupAnalysis.vsEnemyArchetypes.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-extrabold text-[#121A14]">
                상대 맞라이너 유형(아키타입)별 상성
              </p>
              <div className="space-y-2">
                {matchupAnalysis.vsEnemyArchetypes.slice(0, 6).map((ea) => (
                  <div key={ea.archetypeId} className="rp-card-subtle p-3 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-bold text-[#121A14]">vs {ea.label}</span>
                        <span className="text-[11px] text-[#5A665C] truncate">
                          ({ea.sampleEnemies.join(', ')})
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5 font-mono tabular-nums shrink-0">
                        <span
                          className={`font-bold ${
                            ea.avgGoldDiff15 >= 0 ? 'text-[#3F6212]' : 'text-[#E11D48]'
                          }`}
                        >
                          15분 {formatSigned(ea.avgGoldDiff15)}G
                        </span>
                        <span className={`font-extrabold ${winRateTextClass(ea.winRate)}`}>
                          {ea.winRate}%
                        </span>
                        <span className="text-[11px] text-[#5A665C]">
                          {ea.wins}승 {ea.losses}패
                        </span>
                      </div>
                    </div>
                    <div className="h-1.5 w-full bg-[#E6EBE0] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${winRateBarClass(ea.winRate)}`}
                        style={{ width: `${Math.max(6, ea.winRate)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#E1E5DC]">
            <MatchupChampionList
              items={matchupAnalysis.hardestMatchups}
              variant="hardest"
              ddragonVersion={ddragonVersion}
            />
            <MatchupChampionList
              items={matchupAnalysis.bestMatchups}
              variant="best"
              ddragonVersion={ddragonVersion}
            />
          </div>

          {matchupAnalysis.enemyTeamThreats.length > 0 && (
            <div className="pt-3 border-t border-[#E1E5DC] space-y-2">
              <p className="text-[11px] font-extrabold text-[#121A14] flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-[#CA8A04]" />
                <span>적 팀에 나오면 승률이 낮았던 요주의 챔피언 (라인 무관 · 2패+)</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {matchupAnalysis.enemyTeamThreats.map((th) => (
                  <div
                    key={th.championName}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#F7F8F5] border border-[#E1E5DC] text-xs"
                  >
                    <ChampionAvatar
                      championName={th.championName}
                      ddragonVersion={ddragonVersion}
                      size="sm"
                      tone="enemy"
                      className="!w-6 !h-6 !rounded-full"
                    />
                    <span className="font-bold text-[#121A14]">{th.championName}</span>
                    <span className="font-mono text-[11px] font-bold text-[#E11D48] tabular-nums">
                      {th.wins}승 {th.losses}패 ({th.winRate}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
