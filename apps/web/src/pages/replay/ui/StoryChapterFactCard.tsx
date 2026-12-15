import { Swords } from 'lucide-react';
import type React from 'react';
import type { StoryBeatFactSheet } from '../../../entities/vision-replay/index.ts';
import { ROLE_LABELS, type Role } from '../../../shared/model/index.ts';
import { ChampionAvatar } from '../../../shared/ui/index.ts';

export interface ChapterAllyPresenceItem {
  championName: string;
  role: Role;
  isNear: boolean;
  distance: number | null;
}

interface StoryChapterFactCardProps {
  factSheet: StoryBeatFactSheet;
  allyPresence: ChapterAllyPresenceItem[];
  ddragonVersion: string;
}

export const StoryChapterFactCard: React.FC<StoryChapterFactCardProps> = ({
  factSheet,
  allyPresence,
  ddragonVersion,
}) => (
  <div className="bg-[#132118] border border-[#263D2E] rounded-2xl p-4 space-y-3">
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-extrabold text-[#F2F7F3] flex items-center gap-1.5">
        <Swords className="w-3.5 h-3.5 text-[#84CC16]" />
        핵심 근거
      </span>
      <span className="text-[11px] font-mono text-[#8EA495] tabular-nums">
        골드차 {factSheet.goldAtMoment >= 0 ? '+' : ''}
        {Math.round(factSheet.goldAtMoment).toLocaleString()}G
      </span>
    </div>

    <dl className="divide-y divide-[#1F3326] text-[11.5px]">
      <div className="py-1.5 first:pt-0">
        <dt className="text-[10px] font-bold text-[#84CC16]">발발</dt>
        <dd className="text-[#D7E4DA] leading-snug">{factSheet.triggerFact}</dd>
      </div>
      <div className="py-1.5">
        <dt className="text-[10px] font-bold text-[#84CC16]">오브젝트 · 합류</dt>
        <dd className="text-[#D7E4DA] leading-snug">{factSheet.objectiveCallFact}</dd>
      </div>
      <div className="py-1.5">
        <dt className="text-[10px] font-bold text-[#84CC16]">시야 제어 · 합류 거리</dt>
        <dd className="text-[#D7E4DA] leading-snug">{factSheet.visionTimingFact}</dd>
      </div>
      <div className="py-1.5 last:pb-0">
        <dt className="text-[10px] font-bold text-[#84CC16]">전투력</dt>
        <dd className="text-[#D7E4DA] leading-snug">{factSheet.combatPowerFact}</dd>
      </div>
    </dl>

    {allyPresence.length > 0 && (
      <div className="pt-2 border-t border-[#213629] grid grid-cols-5 gap-1.5">
        {allyPresence.map((a) => (
          <div
            key={a.role}
            className={`rounded-lg p-1.5 border text-center space-y-0.5 ${
              a.isNear
                ? 'bg-[#172A1C] border-[#84CC16]/45'
                : 'bg-[#0D1711] border-[#213327] opacity-65'
            }`}
          >
            <div className="flex justify-center">
              <ChampionAvatar
                championName={a.championName}
                ddragonVersion={ddragonVersion}
                size="sm"
                tone="ally"
                className="!w-6 !h-6"
              />
            </div>
            <p className="text-[10px] font-bold text-[#F2F7F3] truncate">{ROLE_LABELS[a.role]}</p>
            <p className="text-[9.5px] font-mono tabular-nums text-[#9EB3A4]">
              {a.distance !== null ? `${(a.distance / 1000).toFixed(1)}k` : '-'}
            </p>
          </div>
        ))}
      </div>
    )}
  </div>
);
