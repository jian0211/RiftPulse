import type React from 'react';
import { useState } from 'react';
import type { IndividualThreeLayerScore } from '../../../entities/kpi-diagnosis/index.ts';
import {
  type EnemyPlayerSlot,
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
  gameDurationSec: number;
  ddragonVersion: string;
  onSelectMember: (memberKey: string) => void;
}

export const ReplayRolesTab: React.FC<ReplayRolesTabProps> = ({
  roleScorecards,
  gameDurationSec,
  ddragonVersion,
  onSelectMember,
}) => {
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<Role | 'ALL'>('ALL');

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
    </div>
  );
};
