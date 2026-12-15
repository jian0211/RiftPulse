import { RefreshCw, Save } from 'lucide-react';
import type React from 'react';
import { useEffect, useId, useState } from 'react';
import { SYNC_SEASON_OPTIONS, type SyncSeasonId } from '../../../shared/lib/index.ts';
import type {
  RegionCode,
  RosterMember,
  TeamAggregateSummary,
  TeamInfo,
} from '../../../shared/model/index.ts';

export interface TeamRosterPageProps {
  team: TeamInfo;
  summary: TeamAggregateSummary;
  onSaveRoster: (payload: {
    name: string;
    region: RegionCode;
    roster: RosterMember[];
  }) => Promise<void>;
  onSyncRiot: (
    roster: RosterMember[],
    matchCount: number,
    batchLimit?: number,
    seasonId?: SyncSeasonId
  ) => Promise<void>;
  syncing: boolean;
  syncError: string | null;
  syncSuccessMsg: string | null;
}

export const TeamRosterPage: React.FC<TeamRosterPageProps> = ({
  team,
  summary,
  onSaveRoster,
  onSyncRiot,
  syncing,
  syncError,
  syncSuccessMsg,
}) => {
  const teamNameInputId = useId();
  const regionSelectId = useId();
  const [teamName, setTeamName] = useState(team.name);
  const [region, setRegion] = useState<RegionCode>(team.region);
  const [roster, setRoster] = useState<RosterMember[]>(team.roster);
  const [seasonId, setSeasonId] = useState<SyncSeasonId>('2026');
  const [matchCount, setMatchCount] = useState(200);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setTeamName(team.name);
    setRegion(team.region);
    setRoster(team.roster);
  }, [team]);

  const updateMember = (
    idx: number,
    field: 'displayName' | 'gameName' | 'tagLine',
    value: string
  ) => {
    setRoster((prev) => prev.map((m, i) => (i === idx ? { ...m, [field]: value } : m)));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveRoster({ name: teamName, region, roster });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Fixed 6-Member Roster Table */}
      <form onSubmit={handleSave} className="rp-card p-5 sm:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E1E5DC] pb-4">
          <div className="space-y-1">
            <h2 className="text-base font-extrabold text-[#121A14]">
              고정 6인 멤버 &amp; Riot ID 관리
            </h2>
            <p className="text-xs text-[#5A665C]">
              아래 6명의 계정을 기준으로 경기별 포지션을 자동 감지하고, 6명 중 2인 이상 함께한
              자유랭크 5:5 경기만 자동으로 수집합니다.
            </p>
          </div>
          {savedNotice && (
            <span className="px-3 py-1 rounded-full bg-[#ECFCCB] text-[#3F6212] text-xs font-bold">
              ✓ 멤버 설정 저장 완료
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor={teamNameInputId} className="block text-xs font-bold text-[#121A14]">
              팀 표시 이름
            </label>
            <input
              id={teamNameInputId}
              type="text"
              required
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-[#F7F8F5] border border-[#E1E5DC] rounded-xl text-[#121A14] focus:outline-none focus:border-[#4D7C0F] focus:bg-white"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor={regionSelectId} className="block text-xs font-bold text-[#121A14]">
              Riot 서버 지역
            </label>
            <select
              id={regionSelectId}
              value={region}
              onChange={(e) => setRegion(e.target.value as RegionCode)}
              className="w-full px-3.5 py-2 text-sm bg-[#F7F8F5] border border-[#E1E5DC] rounded-xl text-[#121A14] focus:outline-none focus:border-[#4D7C0F] focus:bg-white"
            >
              <option value="kr">KR (한국 / asia.api.riotgames.com)</option>
              <option value="na">NA (americas.api.riotgames.com)</option>
              <option value="eu">EU (europe.api.riotgames.com)</option>
              <option value="sea">SEA (sea.api.riotgames.com)</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E1E5DC] text-[#5A665C]">
                <th className="py-2.5 pr-3 font-semibold w-10">#</th>
                <th className="py-2.5 px-2 font-semibold">표시 이름</th>
                <th className="py-2.5 px-2 font-semibold">Riot 닉네임</th>
                <th className="py-2.5 px-2 font-semibold w-28">태그 (#)</th>
                <th className="py-2.5 px-2 font-semibold">자동 감지 포지션</th>
                <th className="py-2.5 pl-2 font-semibold text-right w-20">PUUID</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E1E5DC]">
              {roster.map((member, idx) => {
                const agg = summary.memberAggregates[member.memberKey];
                return (
                  <tr key={member.memberKey} className="hover:bg-[#F7F8F5]/70">
                    <td className="py-3 pr-3 font-mono font-bold text-[#4D7C0F] tabular-nums">
                      0{idx + 1}
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="text"
                        value={member.displayName}
                        onChange={(e) => updateMember(idx, 'displayName', e.target.value)}
                        className="w-full px-3 py-1.5 text-xs bg-[#F7F8F5] border border-[#E1E5DC] rounded-xl text-[#121A14] focus:outline-none focus:border-[#4D7C0F] focus:bg-white"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="text"
                        value={member.gameName}
                        onChange={(e) => updateMember(idx, 'gameName', e.target.value)}
                        className="w-full px-3 py-1.5 text-xs bg-[#F7F8F5] border border-[#E1E5DC] rounded-xl text-[#121A14] focus:outline-none focus:border-[#4D7C0F] focus:bg-white"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="text"
                        value={member.tagLine}
                        onChange={(e) =>
                          updateMember(idx, 'tagLine', e.target.value.replace(/^#/, ''))
                        }
                        className="w-full px-3 py-1.5 text-xs font-mono bg-[#F7F8F5] border border-[#E1E5DC] rounded-xl text-[#121A14] focus:outline-none focus:border-[#4D7C0F] focus:bg-white"
                      />
                    </td>
                    <td className="py-2.5 px-2 text-[#5A665C] whitespace-nowrap">
                      {agg && agg.games > 0
                        ? `${agg.roleSummary} (${agg.games}판)`
                        : '출전 기록 대기'}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono text-[11px] whitespace-nowrap">
                      {member.puuid ? (
                        <span className="px-2 py-0.5 rounded-full bg-[#ECFCCB] text-[#3F6212] font-bold">
                          연동됨
                        </span>
                      ) : (
                        <span className="text-[#8A978C]">동기화 대기</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold rounded-full bg-[#132118] hover:bg-[#1B2F22] text-[#F7FAF7] transition-colors cursor-pointer disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5 text-[#84CC16]" />
            {saving ? '저장 중...' : '멤버 변경사항 저장'}
          </button>
        </div>
      </form>

      {/* Riot API Live Sync Controls (Deep Forest Ink Anchor Card) */}
      <section className="rp-anchor p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[#F7FAF7]">
              Riot Match-V5 · 자유랭크 5:5 (2인+) 실시간 동기화
            </h2>
            <p className="text-xs text-[#A3B8A9] leading-relaxed">
              6명 전원의 <strong className="text-[#F7FAF7]">자유랭크 5:5 (queue=440)</strong> 최근
              전적에서{' '}
              <strong className="text-[#F7FAF7]">같은 팀으로 2명 이상 함께 플레이한 경기</strong>만
              자동 추출해 타임라인 10대 지표를 SQLite에 누적 저장합니다.
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap ${
              team.riotKeyConfigured
                ? 'bg-[#1B2F22] text-[#84CC16] border border-[#2A4534]'
                : 'bg-[#FEF9C3]/15 text-[#FDE047] border border-[#FDE047]/30'
            }`}
          >
            {team.riotKeyConfigured
              ? '서버 Riot API 키 감지됨'
              : 'RIOT_API_KEY 미설정 (Secrets 패널에서 등록)'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={seasonId}
            onChange={(e) => setSeasonId(e.target.value as SyncSeasonId)}
            aria-label="동기화 기준 롤 시즌 선택"
            className="px-3.5 py-2 text-xs bg-[#1B2F22] border border-[#2A4534] rounded-full text-[#F7FAF7] focus:outline-none focus:border-[#84CC16]"
          >
            {SYNC_SEASON_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            value={matchCount}
            onChange={(e) => setMatchCount(Number(e.target.value))}
            aria-label="동기화할 최대 자유랭크 경기 수"
            className="px-3.5 py-2 text-xs font-mono bg-[#1B2F22] border border-[#2A4534] rounded-full text-[#F7FAF7] focus:outline-none focus:border-[#84CC16]"
          >
            <option value={20}>최근 자유랭크 2인+ 최대 20판</option>
            <option value={50}>장기 누적 수집 · 최대 50판</option>
            <option value={100}>시즌 누적 수집 · 최대 100판</option>
            <option value={200}>시즌 풀 데이터 · 최대 200판</option>
            <option value={300}>연간 시즌 전체 · 최대 300판</option>
          </select>

          <button
            type="button"
            disabled={syncing}
            onClick={() => onSyncRiot(roster, matchCount, 25, seasonId)}
            className="inline-flex items-center gap-2 px-5 py-2 text-xs font-extrabold rounded-full bg-[#84CC16] hover:bg-[#9BE22B] text-[#121A14] transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? '시즌 자랭 6인 전적 조회 중...' : '시즌 자랭 동기화'}
          </button>
        </div>

        <p className="text-[11px] text-[#A3B8A9]">
          {SYNC_SEASON_OPTIONS.find((o) => o.id === seasonId)?.description}
        </p>

        {syncError && (
          <div
            role="alert"
            className="text-xs text-[#FECDD3] bg-[#E11D48]/15 border border-[#FB7185]/35 rounded-2xl px-4 py-3 leading-relaxed"
          >
            {syncError}
          </div>
        )}

        {syncSuccessMsg && (
          <div className="text-xs text-[#D9F99D] bg-[#84CC16]/15 border border-[#84CC16]/35 rounded-2xl px-4 py-3">
            {syncSuccessMsg}
          </div>
        )}

        <div className="border-t border-[#2A4534] pt-4 text-xs text-[#A3B8A9] space-y-1.5 leading-relaxed">
          <p className="font-bold text-[#F7FAF7]">시즌 단위 자유랭크(2인+) 누적 수집 안내</p>
          <p>
            1. <strong className="text-[#F7FAF7]">2026 시즌 전체 / S1~S3</strong>를 선택하면 Riot
            Match-V5의 <code className="font-mono text-[#84CC16]">queue=440</code> + 기간 필터 +
            페이지네이션으로 시즌 중 6인 중 2명 이상이 함께한 자유랭크를 전수 탐색합니다.
          </p>
          <p>
            2. Riot API 속도 제한을 지키기 위해 1회 실행당 신규 최대 25경기씩 안전하게
            분석·저장합니다. 이미 저장된 경기는 자동 스킵되므로, 미수집 경기가 남아 있다면 버튼을 한
            번 더 눌러 이어서 수집하세요.
          </p>
        </div>
      </section>
    </div>
  );
};
