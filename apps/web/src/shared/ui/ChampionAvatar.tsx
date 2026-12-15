import type React from 'react';
import { useEffect, useState } from 'react';
import { DEFAULT_DDRAGON_VERSION } from '../lib/constants.ts';

export interface ChampionAvatarProps {
  championName: string;
  ddragonVersion?: string;
  size?: 'sm' | 'md' | 'lg';
  tone?: 'ally' | 'enemy' | 'neutral';
  className?: string;
}

const DDRAGON_ID_OVERRIDES: Record<string, string> = {
  FiddleSticks: 'Fiddlesticks',
  Wukong: 'MonkeyKing',
  RenataGlasc: 'Renata',
  KaiSa: 'Kaisa',
  KhaZix: 'Khazix',
  ChoGath: 'Chogath',
  VelKoz: 'Velkoz',
  BelVeth: 'Belveth',
  KogMaw: 'KogMaw',
  RekSai: 'RekSai',
  LeBlanc: 'Leblanc',
};

export function normalizeDdragonChampionId(raw: string): string {
  const cleaned = raw.trim().replace(/[^A-Za-z0-9]/g, '');
  if (!cleaned) return '';
  const byCleaned = DDRAGON_ID_OVERRIDES[cleaned];
  if (byCleaned) return byCleaned;
  const byRaw = DDRAGON_ID_OVERRIDES[raw.trim()];
  if (byRaw) return byRaw;
  return cleaned;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-8 h-8 text-[10px]',
  md: 'w-10 h-10 text-xs',
  lg: 'w-12 h-12 text-xs',
};

const TONE_BORDER: Record<'ally' | 'enemy' | 'neutral', string> = {
  ally: 'border-[#84CC16]/70 bg-[#ECFCCB]/40 ring-1 ring-[#84CC16]/25',
  enemy: 'border-rose-400/60 bg-rose-50 ring-1 ring-rose-400/20',
  neutral: 'border-[#D5DDD0] bg-[#F7F8F5]',
};

export const ChampionAvatar: React.FC<ChampionAvatarProps> = ({
  championName,
  ddragonVersion = DEFAULT_DDRAGON_VERSION,
  size = 'md',
  tone = 'neutral',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);
  const champId = normalizeDdragonChampionId(championName);

  useEffect(() => {
    void championName;
    void ddragonVersion;
    setFailed(false);
  }, [championName, ddragonVersion]);

  const src = champId
    ? `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/champion/${champId}.png`
    : '';
  const initials = (championName || '?').slice(0, 2).toUpperCase();

  return (
    <div
      title={championName}
      className={`relative shrink-0 rounded-xl overflow-hidden border ${SIZE_CLASSES[size]} ${TONE_BORDER[tone]} flex items-center justify-center ${className}`}
    >
      {!failed && src ? (
        <img
          src={src}
          alt={championName}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover scale-[1.06]"
        />
      ) : (
        <span className="font-mono font-bold text-[#4D7C0F] tracking-tight select-none">
          {initials}
        </span>
      )}
    </div>
  );
};
