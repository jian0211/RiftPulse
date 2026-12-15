import { AlertTriangle, Award, Check, Link2, RefreshCw, Sparkles } from 'lucide-react';
import type React from 'react';
import type { MemberProfileDeepDive } from '../../../entities/member-profile/index.ts';
import { formatSigned, type SeasonDefinition } from '../../../shared/lib/index.ts';
import {
  type AiCoachReport,
  type MemberGrowthProfile,
  type PlayerAggregate,
  ROLE_LABELS,
} from '../../../shared/model/index.ts';
import { ChampionAvatar } from '../../../shared/ui/index.ts';
import {
  type ActiveNarrativeSummary,
  gradeBadgeAnchorClass,
  traitToneClass,
  winRateTextClass,
} from './individualTypes.ts';

interface MemberHeaderBannerProps {
  player: PlayerAggregate;
  seasonDef: SeasonDefinition;
  ddragonVersion?: string;
  displayedGrade: string;
  deepDive: MemberProfileDeepDive | null;
  growthProfile: MemberGrowthProfile | null;
  narrative: ActiveNarrativeSummary;
  aiReport: AiCoachReport | null;
  generatingAiReport: boolean;
  linkCopied: boolean;
  onRefreshAiReport: () => Promise<void>;
  onCopyLink: () => void;
  onInspectMatch: (matchId: string) => void;
}

function streakBadgeClass(tone: 'win' | 'loss' | 'none'): string {
  if (tone === 'win') {
    return 'bg-[#84CC16]/20 border-[#84CC16]/50 text-[#D9F99D]';
  }
  if (tone === 'loss') {
    return 'bg-[#E11D48]/20 border-[#FB7185]/45 text-[#FDA4AF]';
  }
  return 'bg-[#1B2F22] border-[#2A4534] text-[#C5D6C9]';
}

const TraitAndFormStrip: React.FC<{
  deepDive: MemberProfileDeepDive;
  onInspectMatch: (matchId: string) => void;
}> = ({ deepDive, onInspectMatch }) => (
  <div className="pt-3.5 border-t border-[#2A4534] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
    <div className="flex flex-wrap items-center gap-1.5">
      {deepDive.traits.map((tag) => (
        <span
          key={tag.key}
          title={tag.detail}
          className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-full border ${traitToneClass(tag.tone)}`}
        >
          {tag.tone === 'award' && <Award className="w-3 h-3 shrink-0" />}
          {tag.tone === 'caution' && <AlertTriangle className="w-3 h-3 shrink-0" />}
          <span>{tag.label}</span>
        </span>
      ))}
    </div>

    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
      <div
        className="flex items-center gap-1"
        title="최근 경기 폼 (왼쪽이 최신 · 클릭 시 리플레이 이동)"
      >
        {deepDive.recentForm.games.map((g) => (
          <button
            key={g.matchId}
            type="button"
            onClick={() => onInspectMatch(g.matchId)}
            title={`${g.win ? '승리' : '패배'} · ${ROLE_LABELS[g.role]} ${g.championName} (${g.kills}/${g.deaths}/${g.assists}) · 역할 ${g.roleScore}점(${g.roleGrade})`}
            className={`w-6 h-6 rounded-lg text-[10px] font-mono font-extrabold border transition-transform hover:scale-110 cursor-pointer ${
              g.win
                ? 'bg-[#84CC16]/25 border-[#84CC16]/60 text-[#D9F99D]'
                : 'bg-[#E11D48]/20 border-[#FB7185]/45 text-[#FDA4AF]'
            }`}
          >
            {g.win ? 'W' : 'L'}
          </button>
        ))}
      </div>
      <span
        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${streakBadgeClass(deepDive.recentForm.streakTone)}`}
      >
        {deepDive.recentForm.streakLabel}
      </span>
      <span
        title={`경기별 역할 점수 표준편차 ±${deepDive.recentForm.scoreStdDev}점`}
        className="text-[11px] font-mono text-[#A3B8A9] tabular-nums"
      >
        일관성 <strong className="text-[#F7FAF7]">{deepDive.recentForm.consistencyScore}</strong>
      </span>
    </div>
  </div>
);

const HeroKpiStrip: React.FC<{
  player: PlayerAggregate;
  seasonDef: SeasonDefinition;
  deepDive: MemberProfileDeepDive;
  growthProfile: MemberGrowthProfile;
}> = ({ player, seasonDef, deepDive, growthProfile }) => (
  <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#E1E5DC] bg-white">
    <div className="p-4 sm:px-6">
      <p className="text-[11px] font-semibold text-[#5A665C]">{seasonDef.shortLabel} 자랭 승률</p>
      <p className="font-mono text-lg font-extrabold tabular-nums mt-1 text-[#121A14]">
        <span className={winRateTextClass(player.winRate)}>{player.winRate}%</span>{' '}
        <span className="text-xs font-medium text-[#5A665C]">
          ({player.wins}승 {player.games - player.wins}패)
        </span>
      </p>
    </div>
    <div className="p-4 sm:px-6">
      <p className="text-[11px] font-semibold text-[#5A665C]">평균 KDA · 킬 관여율</p>
      <p className="font-mono text-lg font-extrabold tabular-nums mt-1 text-[#3F6212]">
        {player.avgKda}{' '}
        <span className="text-xs font-medium text-[#5A665C]">
          ({player.avgKills}/{player.avgDeaths}/{player.avgAssists} · KP {player.avgKp}%)
        </span>
      </p>
    </div>
    <div className="p-4 sm:px-6">
      <p className="text-[11px] font-semibold text-[#5A665C]">15분 맞라인 격차</p>
      <p
        className={`font-mono text-lg font-extrabold tabular-nums mt-1 ${
          player.avgGoldDiff15 >= 0 ? 'text-[#3F6212]' : 'text-[#E11D48]'
        }`}
      >
        {formatSigned(player.avgGoldDiff15)}G{' '}
        <span className="text-xs font-medium text-[#5A665C]">
          · CS {formatSigned(player.avgCsDiff15, 1)}
        </span>
      </p>
    </div>
    <div className="p-4 sm:px-6">
      <p className="text-[11px] font-semibold text-[#5A665C]">개인 토탈 KPI (3계층) · 유효 딜</p>
      <p className="font-mono text-lg font-extrabold tabular-nums mt-1 text-[#121A14]">
        {deepDive.avgRoleScore}점{' '}
        <span className="text-xs font-medium text-[#5A665C]">
          ({deepDive.overallGrade}) · 유효 딜 {growthProfile.meaningfulImpact.effectiveDamageRatio}%
        </span>
      </p>
    </div>
  </div>
);

export const MemberHeaderBanner: React.FC<MemberHeaderBannerProps> = ({
  player,
  seasonDef,
  ddragonVersion,
  displayedGrade,
  deepDive,
  growthProfile,
  narrative,
  aiReport,
  generatingAiReport,
  linkCopied,
  onRefreshAiReport,
  onCopyLink,
  onInspectMatch,
}) => {
  const aiButtonLabel = generatingAiReport
    ? 'AI 분석 중...'
    : narrative.isAiBacked
      ? 'AI 코칭 갱신'
      : 'AI 맞춤 진단';

  return (
    <section className="rp-card overflow-hidden">
      <div className="p-5 sm:p-6 bg-[#132118] text-[#F7FAF7] border-b border-[#2A4534] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          {/* Avatar + Identity */}
          <div className="flex items-start gap-4 min-w-0 flex-1">
            <div className="relative shrink-0">
              {deepDive?.mostPlayedChampion ? (
                <ChampionAvatar
                  championName={deepDive.mostPlayedChampion}
                  ddragonVersion={ddragonVersion}
                  size="lg"
                  className="!w-16 !h-16 !rounded-2xl !border-2 !border-[#84CC16]/80 !bg-[#1B2F22] shadow-lg shadow-black/40"
                />
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-[#1B2F22] border border-[#2A4534] flex items-center justify-center font-display text-lg font-extrabold text-[#84CC16]">
                  {player.displayName.slice(0, 2)}
                </div>
              )}
              {player.games > 0 && (
                <span
                  title={`개인 토탈 KPI (3계층) ${deepDive?.avgRoleScore ?? '-'}점 · S~D 5단계`}
                  className={`absolute -bottom-2 -right-2 px-2 py-0.5 text-[11px] font-mono font-extrabold rounded-full border shadow-md ${gradeBadgeAnchorClass(displayedGrade)}`}
                >
                  {displayedGrade}
                </span>
              )}
            </div>

            <div className="min-w-0 space-y-2 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <h2 className="text-xl sm:text-2xl font-display font-extrabold text-[#F7FAF7] tracking-tight leading-none">
                  {player.displayName}
                </h2>
                <span className="font-mono text-xs text-[#A3B8A9] tabular-nums">
                  {player.gameName}#{player.tagLine}
                </span>
                {player.roleSummary && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#1B2F22] border border-[#2A4534] text-[#D9F99D] font-semibold">
                    {player.roleSummary}
                  </span>
                )}
                {narrative.playstyleTitle && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#84CC16] text-[#121A14] font-extrabold">
                    {narrative.playstyleTitle}
                  </span>
                )}
                {narrative.isAiBacked && aiReport && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#1B2F22] border border-[#2A4534] text-[#FDE047] font-semibold">
                    <Sparkles className="w-3 h-3" />
                    AI 감독 ({aiReport.matchCount}경기)
                  </span>
                )}
              </div>

              {narrative.bannerTitle && (
                <p className="text-sm sm:text-base font-bold text-[#F7FAF7] leading-snug">
                  {narrative.bannerTitle}
                </p>
              )}

              {narrative.topImprovement && (
                <div className="flex flex-wrap items-baseline gap-2 text-xs">
                  <span className="px-2 py-0.5 rounded-full bg-[#E11D48]/25 text-[#FDA4AF] font-bold shrink-0">
                    #1 최우선 과제
                  </span>
                  <span className="text-[#D5E3D8] font-medium">{narrative.topImprovement}</span>
                </div>
              )}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={generatingAiReport}
              onClick={onRefreshAiReport}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold rounded-full bg-[#84CC16] hover:bg-[#9BE22B] text-[#121A14] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {generatingAiReport ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{aiButtonLabel}</span>
            </button>

            <button
              type="button"
              onClick={onCopyLink}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full bg-[#1B2F22] hover:bg-[#243D2D] text-[#F7FAF7] border border-[#2A4534] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {linkCopied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#84CC16]" />
                  <span className="text-[#D9F99D]">복사됨</span>
                </>
              ) : (
                <>
                  <Link2 className="w-3.5 h-3.5 text-[#84CC16]" />
                  <span>프로필 링크</span>
                </>
              )}
            </button>
          </div>
        </div>

        {deepDive && <TraitAndFormStrip deepDive={deepDive} onInspectMatch={onInspectMatch} />}
      </div>

      {player.games > 0 && growthProfile && deepDive && (
        <HeroKpiStrip
          player={player}
          seasonDef={seasonDef}
          deepDive={deepDive}
          growthProfile={growthProfile}
        />
      )}
    </section>
  );
};
