import React, { useEffect, useState } from 'react';
import {
  RefreshCw,
  Save,
} from 'lucide-react';
import {
  RegionCode,
  RosterMember,
  TeamAggregateSummary,
  TeamInfo,
} from '../types/analytics';

interface TeamRosterViewProps {
  team: TeamInfo;
  summary: TeamAggregateSummary;
  onSaveRoster: (payload: {
    name: string;
    region: RegionCode;
    roster: RosterMember[];
  }) => Promise<void>;
  onSyncRiot: (roster: RosterMember[], matchCount: number) => Promise<void>;
  syncing: boolean;
  syncError: string | null;
  syncSuccessMsg: string | null;
}

export const TeamRosterView: React.FC<TeamRosterViewProps> = ({
  team,
  summary,
  onSaveRoster,
  onSyncRiot,
  syncing,
  syncError,
  syncSuccessMsg,
}) => {
  const [teamName, setTeamName] = useState(team.name);
  const [region, setRegion] = useState<RegionCode>(team.region);
  const [roster, setRoster] = useState<RosterMember[]>(team.roster);
  const [matchCount, setMatchCount] = useState(20);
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
    setRoster((prev) =>
      prev.map((m, i) => (i === idx ? { ...m, [field]: value } : m))
    );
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
      <form
        onSubmit={handleSave}
        className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 sm:p-6 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1E293B] pb-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-100">
              고정 6인 멤버 &amp; Riot ID 관리
            </h2>
            <p className="text-xs text-slate-400">
              아래 6명의 계정을 기준으로 경기별 포지션을 자동 감지하고, 6명 중 3인 이상 함께한 자유랭크 5:5 경기만 자동으로 수집합니다.
            </p>
          </div>
          {savedNotice && (
            <span className="text-xs text-emerald-400 font-medium">
              멤버 설정 저장 완료
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">팀 표시 이름</label>
            <input
              type="text"
              required
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#0B111A] border border-[#243245] rounded-md text-slate-100 focus:outline-none focus:border-[#C89B3C]"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">Riot 서버 지역</label>
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value as RegionCode)}
              className="w-full px-3 py-2 text-sm bg-[#0B111A] border border-[#243245] rounded-md text-slate-100 focus:outline-none focus:border-[#C89B3C]"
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
              <tr className="border-b border-[#1E293B] text-slate-400">
                <th className="py-2.5 pr-3 font-medium w-10">#</th>
                <th className="py-2.5 px-2 font-medium">표시 이름</th>
                <th className="py-2.5 px-2 font-medium">Riot 닉네임</th>
                <th className="py-2.5 px-2 font-medium w-28">태그 (#)</th>
                <th className="py-2.5 px-2 font-medium">자동 감지 포지션</th>
                <th className="py-2.5 pl-2 font-medium text-right w-20">PUUID</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]">
              {roster.map((member, idx) => {
                const agg = summary.memberAggregates[member.memberKey];
                return (
                  <tr key={member.memberKey}>
                    <td className="py-3 pr-3 font-mono text-slate-500 tabular-nums">
                      0{idx + 1}
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="text"
                        value={member.displayName}
                        onChange={(e) =>
                          updateMember(idx, 'displayName', e.target.value)
                        }
                        className="w-full px-2.5 py-1.5 text-xs bg-[#0B111A] border border-[#243245] rounded text-slate-100 focus:outline-none focus:border-[#C89B3C]"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="text"
                        value={member.gameName}
                        onChange={(e) =>
                          updateMember(idx, 'gameName', e.target.value)
                        }
                        className="w-full px-2.5 py-1.5 text-xs bg-[#0B111A] border border-[#243245] rounded text-slate-100 focus:outline-none focus:border-[#C89B3C]"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="text"
                        value={member.tagLine}
                        onChange={(e) =>
                          updateMember(
                            idx,
                            'tagLine',
                            e.target.value.replace(/^#/, '')
                          )
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#0B111A] border border-[#243245] rounded text-slate-100 focus:outline-none focus:border-[#C89B3C]"
                      />
                    </td>
                    <td className="py-2.5 px-2 text-slate-400 whitespace-nowrap">
                      {agg && agg.games > 0
                        ? `${agg.roleSummary} (${agg.games}판)`
                        : '출전 기록 대기'}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono text-[11px] whitespace-nowrap">
                      {member.puuid ? (
                        <span className="text-emerald-400">연동됨</span>
                      ) : (
                        <span className="text-slate-500">동기화 대기</span>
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
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-slate-800 hover:bg-slate-700 text-slate-100 border border-[#2C3A4E] transition-colors cursor-pointer disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? '저장 중...' : '멤버 변경사항 저장'}
          </button>
        </div>
      </form>

      {/* Riot API Live Sync Controls */}
      <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-100">
              Riot Match-V5 · 자유랭크 5:5 (3인+) 실시간 동기화
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              6명 전원의 <strong className="text-slate-200">자유랭크 5:5 (queue=440)</strong> 최근 전적에서 <strong className="text-slate-200">같은 팀으로 3명 이상 함께 플레이한 경기</strong>만 자동 추출해 타임라인 10대 지표를 SQLite에 누적 저장합니다.
            </p>
          </div>
          <span
            className={`text-xs font-medium whitespace-nowrap ${
              team.riotKeyConfigured ? 'text-emerald-400' : 'text-amber-400'
            }`}
          >
            {team.riotKeyConfigured
              ? '서버 Riot API 키 감지됨'
              : 'RIOT_API_KEY 미설정 (Secrets 패널에서 등록)'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={matchCount}
            onChange={(e) => setMatchCount(Number(e.target.value))}
            aria-label="동기화할 최대 자유랭크 경기 수"
            className="px-3 py-2 text-xs font-mono bg-[#0B111A] border border-[#243245] rounded-md text-slate-200 focus:outline-none focus:border-[#C89B3C]"
          >
            <option value={10}>최근 자유랭크 3인+ 최대 10판</option>
            <option value={20}>최근 자유랭크 3인+ 최대 20판</option>
            <option value={50}>장기 누적 수집 · 최대 50판</option>
            <option value={100}>AI 감독용 풀 데이터 · 최대 100판</option>
          </select>

          <button
            type="button"
            disabled={syncing}
            onClick={() => onSyncRiot(roster, matchCount)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-[#C89B3C] hover:bg-[#D7AE52] text-[#0B111A] transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? '6인 전적 조회 및 분석 중...' : 'Riot API 경기 동기화'}
          </button>
        </div>

        {syncError && (
          <div
            role="alert"
            className="text-xs text-rose-300 bg-rose-950/40 border border-rose-900/60 rounded-md px-3.5 py-3 leading-relaxed"
          >
            {syncError}
          </div>
        )}

        {syncSuccessMsg && (
          <div className="text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-900/60 rounded-md px-3.5 py-3">
            {syncSuccessMsg}
          </div>
        )}

        <div className="border-t border-[#1E293B] pt-4 text-xs text-slate-400 space-y-1.5 leading-relaxed">
          <p className="font-medium text-slate-300">Riot 개발자 API 키 연결 및 100경기 누적 안내</p>
          <p>
            1. Riot Developer Portal에서 발급받은 API 키를 AI Studio 우측 <strong className="text-slate-200">Secrets</strong> 패널에 <code className="font-mono text-slate-200">RIOT_API_KEY</code> 이름으로 저장하세요.
          </p>
          <p>
            2. <strong className="text-slate-200">최대 100판</strong>을 선택하면 Riot 속도 제한을 지키기 위해 한 번에 신규 최대 25경기씩 안전하게 분석·저장합니다. 미수집 경기가 남아 있다면 버튼을 한 번 더 눌러 100경기까지 누적할 수 있습니다.
          </p>
        </div>
      </section>
    </div>
  );
};
