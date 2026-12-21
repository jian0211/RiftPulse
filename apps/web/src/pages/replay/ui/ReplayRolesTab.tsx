import { Check, Plus } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';
import type { IndividualThreeLayerScore } from '../../../entities/kpi-diagnosis/index.ts';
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
import { RoleMatchupCard } from './RoleMatchupCard.tsx';

export interface ReplayRoleScorecardItem {
  player: PlayerMatchMetrics;
  enemy: EnemyPlayerSlot | null;
  scorecard: PlayerRoleScorecard;
  threeLayer: IndividualThreeLayerScore | null;
}

interface ReplayRolesTabProps {
  roleScorecards: ReplayRoleScorecardItem[];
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

export const ReplayRolesTab: React.FC<ReplayRolesTabProps> = ({
  roleScorecards,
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
    <div className="space-y-4">
      {/* Lightweight Role Filter Pills */}
      {roleScorecards.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedRoleFilter('ALL')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
              selectedRoleFilter === 'ALL'
                ? 'bg-[#132118] text-[#84CC16] border-[#132118]'
                : 'bg-white text-[#5A665C] border-[#E1E5DC] hover:border-[#84CC16]'
            }`}
          >
            전체
          </button>
          {roleScorecards.map(({ player, scorecard, threeLayer }) => {
            const displayScore = threeLayer?.totalScore ?? scorecard.totalScore;
            const displayGrade = threeLayer?.grade ?? scorecard.grade;
            const active = selectedRoleFilter === player.role;
            return (
              <button
                key={`pill_${player.role}`}
                type="button"
                onClick={() => setSelectedRoleFilter(active ? 'ALL' : player.role)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold font-mono border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#132118] text-[#84CC16] border-[#132118]'
                    : 'bg-white text-[#121A14] border-[#E1E5DC] hover:border-[#84CC16]'
                }`}
              >
                {ROLE_LABELS[player.role]} · {displayGrade} ({displayScore})
              </button>
            );
          })}
        </div>
      )}

      {/* 3-Column Individual Mirror Comparison Cards */}
      <div className="space-y-4">
        {filteredScorecards.map(({ player, enemy, scorecard, threeLayer }) => (
          <RoleMatchupCard
            key={player.role}
            player={player}
            enemy={enemy}
            scorecard={scorecard}
            threeLayer={threeLayer}
            gameDurationSec={gameDurationSec}
            ddragonVersion={ddragonVersion}
            onSelectMember={onSelectMember}
          />
        ))}
      </div>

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
