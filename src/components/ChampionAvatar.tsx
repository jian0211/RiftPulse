import React, { useEffect, useState } from 'react';

interface ChampionAvatarProps {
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

function normalizeDdragonChampionId(raw: string): string {
  const cleaned = raw.trim().replace(/[^A-Za-z0-9]/g, '');
  if (!cleaned) return '';
  if (DDRAGON_ID_OVERRIDES[cleaned]) return DDRAGON_ID_OVERRIDES[cleaned];
  if (DDRAGON_ID_OVERRIDES[raw.trim()]) return DDRAGON_ID_OVERRIDES[raw.trim()];
  return cleaned;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-8 h-8 text-[10px]',
  md: 'w-10 h-10 text-xs',
  lg: 'w-12 h-12 text-xs',
};

const TONE_BORDER: Record<'ally' | 'enemy' | 'neutral', string> = {
  ally: 'border-emerald-500/40 bg-[#0D1623]',
  enemy: 'border-rose-500/40 bg-[#1A1219]',
  neutral: 'border-[#263449] bg-[#0D141F]',
};

export const ChampionAvatar: React.FC<ChampionAvatarProps> = ({
  championName,
  ddragonVersion = '16.2.1',
  size = 'md',
  tone = 'neutral',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);
  const champId = normalizeDdragonChampionId(championName);

  useEffect(() => {
    setFailed(false);
  }, [championName, ddragonVersion]);

  const src = champId
    ? `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/champion/${champId}.png`
    : '';
  const initials = (championName || '?').slice(0, 2).toUpperCase();

  return (
    <div
      title={championName}
      className={`relative shrink-0 rounded-md overflow-hidden border ${SIZE_CLASSES[size]} ${TONE_BORDER[tone]} flex items-center justify-center ${className}`}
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
        <span className="font-mono font-bold text-slate-300 tracking-tight select-none">
          {initials}
        </span>
      )}
    </div>
  );
};
