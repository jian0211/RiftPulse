import { ChevronRight, Filter } from 'lucide-react';
import type React from 'react';
import type {
  MemberEnrichedMatchLog,
  MemberProfileDeepDive,
} from '../../../entities/member-profile/index.ts';
import {
  formatKstDateTime,
  formatMatchPatch,
  formatSecToMinSec,
  formatSigned,
} from '../../../shared/lib/index.ts';
import { ROLE_LABELS, type Role } from '../../../shared/model/index.ts';
import { ChampionAvatar } from '../../../shared/ui/index.ts';
import { gradeBadgeLightClass } from './individualTypes.ts';

interface MemberMatchHistorySectionProps {
  deepDive: MemberProfileDeepDive;
  filteredLogs: MemberEnrichedMatchLog[];
  ddragonVersion?: string;
  logRoleFilter: Role | 'ALL';
  logChampFilter: string;
  logResultFilter: 'ALL' | 'WIN' | 'LOSS';
  onChangeRoleFilter: (role: Role | 'ALL') => void;
  onChangeChampFilter: (champ: string) => void;
  onChangeResultFilter: (result: 'ALL' | 'WIN' | 'LOSS') => void;
  onResetFilters: () => void;
  onInspectMatch: (matchId: string) => void;
}

const RESULT_FILTER_OPTIONS = [
  { id: 'ALL', label: '전체' },
  { id: 'WIN', label: '승리' },
  { id: 'LOSS', label: '패배' },
] as const;

function pillarCountClass(passCount: number): string {
  if (passCount >= 3) return 'text-[#3F6212]';
  if (passCount === 2) return 'text-[#A16207]';
  return 'text-[#BE123C]';
}

const MatchLogStatsColumn: React.FC<{ log: MemberEnrichedMatchLog }> = ({ log }) => (
  <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs font-mono tabular-nums shrink-0">
    <div className="text-right">
      <div className="font-extrabold text-[#121A14]">
        {log.kills}/{log.deaths}/{log.assists}
      </div>
      <div className="text-[10px] text-[#5A665C]">
        KDA {log.kda} · KP {log.killParticipation}%
      </div>
    </div>

    <div className="text-right">
      <div
        className={`font-extrabold ${log.goldDiff15 >= 0 ? 'text-[#3F6212]' : 'text-[#E11D48]'}`}
      >
        15분 {formatSigned(log.goldDiff15)}G
      </div>
      <div className="text-[10px] text-[#5A665C]">
        CS {log.cspm}/m · 딜 {log.damageShare}%
      </div>
    </div>

    <div className="hidden sm:block text-right">
      <div className="font-semibold text-[#121A14]">생존 {log.teamfightSurvivalRate ?? 55}%</div>
      <div className="text-[10px] text-[#5A665C]">VSPM {(log.vspm ?? 0).toFixed(2)}</div>
    </div>

    <span
      className={`px-2.5 py-1 text-[11px] font-extrabold rounded-full border ${gradeBadgeLightClass(log.roleGrade)}`}
    >
      {log.roleScore} · {log.roleGrade}
      {log.gradeCapped ? ' (상한)' : ''}
    </span>

    <ChevronRight className="w-4 h-4 text-[#8A978C] group-hover:text-[#4D7C0F] transition-colors" />
  </div>
);

const MatchLogRow: React.FC<{
  log: MemberEnrichedMatchLog;
  ddragonVersion?: string;
  onInspectMatch: (matchId: string) => void;
}> = ({ log, ddragonVersion, onInspectMatch }) => {
  const dateStr = formatKstDateTime(log.gameCreation);
  const patch = formatMatchPatch(log.gameVersion);

  return (
    <button
      type="button"
      onClick={() => onInspectMatch(log.matchId)}
      className="w-full text-left hover:bg-[#F7F8F5] transition-colors cursor-pointer group flex items-stretch"
    >
      {/* Left Win/Loss Color Strip */}
      <div className={`w-1.5 shrink-0 ${log.win ? 'bg-[#84CC16]' : 'bg-[#E11D48]'}`} />

      <div className="flex-1 p-4 sm:px-5 space-y-2 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Portraits (Me vs Enemy) + Meta */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-1.5 shrink-0">
              <ChampionAvatar
                championName={log.championName}
                ddragonVersion={ddragonVersion}
                size="md"
                tone={log.win ? 'ally' : 'neutral'}
              />
              {log.enemyChampionName && (
                <>
                  <span className="text-[10px] font-mono font-bold text-[#8A978C]">vs</span>
                  <ChampionAvatar
                    championName={log.enemyChampionName}
                    ddragonVersion={ddragonVersion}
                    size="sm"
                    tone="enemy"
                  />
                </>
              )}
            </div>

            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className={`font-extrabold ${log.win ? 'text-[#3F6212]' : 'text-[#E11D48]'}`}>
                  {log.win ? '승리' : '패배'}
                </span>
                <span className="font-mono font-bold text-[#4D7C0F]">{ROLE_LABELS[log.role]}</span>
                <span className="font-extrabold text-[#121A14]">{log.championName}</span>
                {log.enemyChampionName && (
                  <span className="text-[11px] text-[#5A665C]">vs {log.enemyChampionName}</span>
                )}
                <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-[#F7F8F5] border border-[#E1E5DC] text-[#5A665C]">
                  {log.archetypeTag}
                </span>
                {log.quadrantShortLabel && (
                  <span
                    className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${
                      log.quadrantPillClass || 'bg-[#F7F8F5] text-[#5A665C] border-[#E1E5DC]'
                    }`}
                  >
                    {log.quadrantShortLabel}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#5A665C] tabular-nums">
                <span>{dateStr}</span>
                <span>·</span>
                <span>{formatSecToMinSec(log.gameDurationSec)}</span>
                <span>·</span>
                <span
                  className={`font-bold ${log.ourTeamId === 100 ? 'text-sky-700' : 'text-rose-700'}`}
                >
                  {log.ourTeamId === 100 ? '블루' : '레드'}
                </span>
                {log.fourPillarPassCount !== undefined && (
                  <>
                    <span>·</span>
                    <span className={`font-bold ${pillarCountClass(log.fourPillarPassCount)}`}>
                      팀 기둥 {log.fourPillarPassCount}/4
                    </span>
                  </>
                )}
                {patch && (
                  <>
                    <span>·</span>
                    <span>v{patch}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <MatchLogStatsColumn log={log} />
        </div>

        <p className="text-[11px] text-[#5A665C] leading-relaxed">{log.growthNote}</p>
      </div>
    </button>
  );
};

export const MemberMatchHistorySection: React.FC<MemberMatchHistorySectionProps> = ({
  deepDive,
  filteredLogs,
  ddragonVersion,
  logRoleFilter,
  logChampFilter,
  logResultFilter,
  onChangeRoleFilter,
  onChangeChampFilter,
  onChangeResultFilter,
  onResetFilters,
  onInspectMatch,
}) => {
  const hasActiveFilter =
    logRoleFilter !== 'ALL' || logChampFilter !== 'ALL' || logResultFilter !== 'ALL';

  return (
    <section className="rp-card overflow-hidden">
      {/* Filter Bar */}
      <div className="p-4 sm:px-6 border-b border-[#E1E5DC] flex flex-wrap items-center justify-between gap-3 bg-[#F7F8F5]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#121A14] mr-1">
            <Filter className="w-3.5 h-3.5 text-[#4D7C0F]" />
            <span>필터</span>
          </span>

          {/* Role Filter Pills */}
          <div className="flex items-center gap-1 bg-white border border-[#E1E5DC] p-0.5 rounded-full">
            <button
              type="button"
              onClick={() => onChangeRoleFilter('ALL')}
              className={`px-2.5 py-1 text-[11px] font-bold rounded-full cursor-pointer ${
                logRoleFilter === 'ALL'
                  ? 'bg-[#132118] text-[#84CC16]'
                  : 'text-[#5A665C] hover:text-[#121A14]'
              }`}
            >
              전체
            </button>
            {deepDive.roleBreakdown.map((rb) => (
              <button
                key={rb.role}
                type="button"
                onClick={() => onChangeRoleFilter(rb.role)}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-full cursor-pointer ${
                  logRoleFilter === rb.role
                    ? 'bg-[#132118] text-[#84CC16]'
                    : 'text-[#5A665C] hover:text-[#121A14]'
                }`}
              >
                {rb.label}
              </button>
            ))}
          </div>

          {/* Champion Filter */}
          <select
            value={logChampFilter}
            onChange={(e) => onChangeChampFilter(e.target.value)}
            aria-label="챔피언 필터"
            className="px-3 py-1.5 text-xs bg-white border border-[#E1E5DC] rounded-full text-[#121A14] font-semibold focus:outline-none focus:border-[#4D7C0F]"
          >
            <option value="ALL">모든 챔피언 ({deepDive.championPool.length})</option>
            {deepDive.championPool.map((c) => (
              <option key={c.championName} value={c.championName}>
                {c.championName} ({c.games}판 · {c.winRate}%)
              </option>
            ))}
          </select>

          {/* Result Filter */}
          <div className="flex items-center gap-1 bg-white border border-[#E1E5DC] p-0.5 rounded-full">
            {RESULT_FILTER_OPTIONS.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => onChangeResultFilter(r.id)}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-full cursor-pointer ${
                  logResultFilter === r.id
                    ? 'bg-[#132118] text-[#84CC16]'
                    : 'text-[#5A665C] hover:text-[#121A14]'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={onResetFilters}
              className="text-[11px] font-bold text-[#4D7C0F] hover:text-[#3F6212] underline cursor-pointer ml-1"
            >
              초기화
            </button>
          )}
        </div>

        <span className="text-xs font-mono font-semibold text-[#5A665C] tabular-nums">
          {filteredLogs.length} / {deepDive.enrichedLogs.length}경기 표시 · 클릭 시 리플레이 이동
        </span>
      </div>

      {filteredLogs.length === 0 ? (
        <div className="p-8 text-center text-xs text-[#5A665C]">
          선택한 필터 조건에 해당하는 경기가 없습니다.
        </div>
      ) : (
        <div className="divide-y divide-[#E1E5DC]">
          {filteredLogs.map((log) => (
            <MatchLogRow
              key={log.matchId}
              log={log}
              ddragonVersion={ddragonVersion}
              onInspectMatch={onInspectMatch}
            />
          ))}
        </div>
      )}
    </section>
  );
};
