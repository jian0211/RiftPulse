import { Activity } from 'lucide-react';
import type React from 'react';
import { formatSigned } from '../../../shared/lib/index.ts';
import {
  type EnemyPlayerSlot,
  type PlayerMatchMetrics,
  ROLE_LABELS,
} from '../../../shared/model/index.ts';

interface ReplayStatsRow {
  player: PlayerMatchMetrics;
  enemy: EnemyPlayerSlot | null;
}

interface ReplayStatsTableProps {
  rows: ReplayStatsRow[];
  gameDurationSec: number;
}

function resolveEnemyDpm(enemy: EnemyPlayerSlot | null, durMin: number): number | null {
  if (typeof enemy?.dpm === 'number') return Math.round(enemy.dpm);
  if (typeof enemy?.damageToChampions === 'number') {
    return Math.round(enemy.damageToChampions / durMin);
  }
  return null;
}

function getVisionAdvantageClass(val: number | undefined): string {
  if (typeof val !== 'number') return 'text-[#8A978C]';
  return val >= 0 ? 'text-[#3F6212]' : 'text-[#BE123C]';
}

function formatVisionAdvantage(val: number | undefined): string {
  if (typeof val !== 'number') return '-';
  return `${val >= 0 ? '+' : ''}${val}%`;
}

function formatSkillshots(hit: number | undefined, dodged: number | undefined): string {
  if (typeof hit !== 'number' && typeof dodged !== 'number') return '-';
  return `${hit ?? 0}/${dodged ?? 0}`;
}

const ReplayStatsRowItem: React.FC<{
  player: PlayerMatchMetrics;
  enemy: EnemyPlayerSlot | null;
  durMin: number;
}> = ({ player: p, enemy, durMin }) => {
  const myDpm =
    typeof p.totalChampionDamage === 'number' ? Math.round(p.totalChampionDamage / durMin) : null;
  const enDpm = resolveEnemyDpm(enemy, durMin);
  const visionAdv = p.visionScoreAdvantageLaneOpponent;
  const enemySuffix = enemy ? ` vs ${enemy.championName}` : '';

  return (
    <tr className="hover:bg-[#F7F8F5] transition-colors">
      <td className="py-3 px-4 font-sans">
        <span className="text-[11px] font-mono font-bold text-[#4D7C0F] mr-2">
          {ROLE_LABELS[p.role]}
        </span>
        <span className="font-bold text-[#121A14]">{p.displayName}</span>{' '}
        <span className="text-[#5A665C] text-[11px]">
          ({p.championName}
          {enemySuffix})
        </span>
      </td>
      <td className="py-3 px-3 text-right font-semibold text-[#121A14] whitespace-nowrap">
        {p.kills}/{p.deaths}/{p.assists}
        {enemy && (
          <span className="text-[10px] text-[#BE123C] ml-1">
            ({enemy.kills}/{enemy.deaths}/{enemy.assists})
          </span>
        )}
      </td>
      <td
        className={`py-3 px-3 text-right font-bold ${
          p.goldDiff15 >= 0 ? 'text-[#3F6212]' : 'text-[#BE123C]'
        }`}
      >
        {formatSigned(p.goldDiff15)}G
      </td>
      <td className="py-3 px-3 text-right text-[#121A14] whitespace-nowrap">
        <span className="font-bold">{myDpm ?? '-'}</span>
        {myDpm !== null && enDpm !== null && (
          <span
            className={`text-[10px] ml-1 ${myDpm >= enDpm ? 'text-[#3F6212]' : 'text-[#BE123C]'}`}
          >
            ({formatSigned(myDpm - enDpm)})
          </span>
        )}
      </td>
      <td className="py-3 px-3 text-right text-[#121A14]">{p.teamfightSurvivalRate ?? 55}%</td>
      <td
        className={`py-3 px-3 text-right font-bold ${
          (p.costlyDeaths ?? 0) <= 2 ? 'text-[#3F6212]' : 'text-[#BE123C]'
        }`}
      >
        {p.costlyDeaths ?? 0}회
      </td>
      <td className="py-3 px-3 text-right text-[#121A14]">
        {formatSkillshots(p.skillshotsHit, p.skillshotsDodged)}
      </td>
      <td className={`py-3 px-3 text-right font-bold ${getVisionAdvantageClass(visionAdv)}`}>
        {formatVisionAdvantage(visionAdv)}
      </td>
      <td className="py-3 px-3 text-right text-[#5A665C]">
        {((p.damageDealtToTurrets || 0) / 1000).toFixed(1)}k
      </td>
      <td className="py-3 px-4 text-right text-[#5A665C]">
        {((p.damageDealtToObjectives || 0) / 1000).toFixed(1)}k
      </td>
    </tr>
  );
};

export const ReplayStatsTable: React.FC<ReplayStatsTableProps> = ({ rows, gameDurationSec }) => {
  const durMin = Math.max(1, gameDurationSec / 60);

  return (
    <section className="rp-card overflow-hidden">
      <div className="px-5 py-4 border-b border-[#E1E5DC] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-[#4D7C0F]" />
          <h3 className="text-sm font-extrabold text-[#121A14]">
            전체 멤버 핵심 전투 · 운영 통계 한눈에 보기
          </h3>
        </div>
        <span className="text-[11px] text-[#5A665C]">
          아군 5명과 상대 맞라이너 KDA · 라인전 · 생존 · 시야 지표 통합
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#E1E5DC] bg-[#F7F8F5] text-[11px] text-[#5A665C]">
              <th className="py-2.5 px-4 font-semibold">멤버 · 챔피언</th>
              <th className="py-2.5 px-3 font-semibold text-right">K/D/A (상대)</th>
              <th className="py-2.5 px-3 font-semibold text-right">15분 골드차</th>
              <th className="py-2.5 px-3 font-semibold text-right">분당 딜</th>
              <th className="py-2.5 px-3 font-semibold text-right">한타 생존</th>
              <th className="py-2.5 px-3 font-semibold text-right">손해 데스</th>
              <th className="py-2.5 px-3 font-semibold text-right">스킬샷(적/회)</th>
              <th className="py-2.5 px-3 font-semibold text-right">맞라이너 시야</th>
              <th className="py-2.5 px-3 font-semibold text-right">포탑 피해</th>
              <th className="py-2.5 px-4 font-semibold text-right">오브젝트 딜</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E1E5DC] font-mono tabular-nums">
            {rows.map(({ player, enemy }) => (
              <ReplayStatsRowItem key={player.role} player={player} enemy={enemy} durMin={durMin} />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};
