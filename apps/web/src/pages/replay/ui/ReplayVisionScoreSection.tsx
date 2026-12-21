import { Eye } from 'lucide-react';
import type React from 'react';
import { formatSigned } from '../../../shared/lib/index.ts';
import {
  type EnemyPlayerSlot,
  type PlayerMatchMetrics,
  ROLE_LABELS,
} from '../../../shared/model/index.ts';
import { ChampionAvatar } from '../../../shared/ui/index.ts';
import {
  computeVisionRowMetrics,
  getAdvantageBadge,
  getDiffTextClass,
  summarizeTeamVision,
  type VisionScoreRow,
} from './replayVisionMetrics.ts';

interface ReplayVisionScoreSectionProps {
  rows: VisionScoreRow[];
  gameDurationSec: number;
  ddragonVersion: string;
}

const VisionSummaryTile: React.FC<{
  label: string;
  allyValue: string;
  enemyValue?: string | null;
}> = ({ label, allyValue, enemyValue }) => (
  <div className="rounded-2xl bg-[#F7F8F5] border border-[#E1E5DC] px-3.5 py-2.5 space-y-1">
    <p className="text-[11px] font-semibold text-[#5A665C]">{label}</p>
    <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
      <span className="text-base font-extrabold text-[#121A14]">{allyValue}</span>
      {enemyValue && <span className="text-[11px] text-[#8A978C]">vs {enemyValue}</span>}
    </div>
  </div>
);

const EnemyCountSuffix: React.FC<{ value: number | undefined }> = ({ value }) => {
  if (typeof value !== 'number') return null;
  return <span className="text-[10px] text-[#8A978C] ml-1">({value})</span>;
};

const VisionScoreRowItem: React.FC<{
  player: PlayerMatchMetrics;
  enemy: EnemyPlayerSlot | null;
  durMin: number;
  ddragonVersion: string;
  isTopVision: boolean;
}> = ({ player: p, enemy, durMin, ddragonVersion, isTopVision }) => {
  const m = computeVisionRowMetrics(p, enemy, durMin);

  return (
    <tr className="hover:bg-[#F7F8F5] transition-colors">
      <td className="py-2.5 px-4 font-sans">
        <div className="flex items-center gap-2 min-w-[160px]">
          <span className="text-[11px] font-mono font-bold text-[#4D7C0F] w-8 shrink-0">
            {ROLE_LABELS[p.role]}
          </span>
          <ChampionAvatar
            championName={p.championName}
            ddragonVersion={ddragonVersion}
            size="sm"
            tone="ally"
            className="!w-6 !h-6 shrink-0"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-[#121A14] truncate">{p.displayName}</span>
              {isTopVision && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#132118] text-[#84CC16] text-[9px] font-mono font-bold shrink-0">
                  TOP
                </span>
              )}
            </div>
            <span className="text-[10px] text-[#5A665C]">
              {p.championName}
              {m.enemySuffix}
            </span>
          </div>
        </div>
      </td>
      <td className="py-2.5 px-3 text-right whitespace-nowrap">
        <span className="font-extrabold text-[#121A14]">{m.myScore}</span>
        {m.enScore !== null && (
          <span className="text-[10px] text-[#8A978C] ml-1">vs {m.enScore}</span>
        )}
      </td>
      <td className="py-2.5 px-3 text-right whitespace-nowrap">
        {m.scoreDiff !== null ? (
          <span className={`font-bold ${getDiffTextClass(m.scoreDiff)}`}>
            {formatSigned(m.scoreDiff)}
          </span>
        ) : (
          <span className="text-[#8A978C]">-</span>
        )}
      </td>
      <td className="py-2.5 px-3 text-right whitespace-nowrap">
        <span className="font-semibold text-[#121A14]">{m.myVspm.toFixed(2)}</span>
        {m.enVspm !== null && (
          <span className="text-[10px] text-[#8A978C] ml-1">({m.enVspm.toFixed(2)})</span>
        )}
      </td>
      <td className="py-2.5 px-3 text-right text-[#121A14] whitespace-nowrap">
        {p.wardsPlaced ?? 0}
        <EnemyCountSuffix value={enemy?.wardsPlaced} />
      </td>
      <td className="py-2.5 px-3 text-right text-[#121A14] whitespace-nowrap">
        {p.wardsKilled ?? 0}
        <EnemyCountSuffix value={enemy?.wardsKilled} />
      </td>
      <td className="py-2.5 px-3 text-right text-[#121A14] whitespace-nowrap">
        {p.controlWardsBought ?? 0}
        <EnemyCountSuffix value={enemy?.controlWardsBought} />
      </td>
      <td className="py-2.5 px-3 text-right text-[#5A665C] whitespace-nowrap">
        {typeof p.wardTakedownsBefore20M === 'number' ? `${p.wardTakedownsBefore20M}개` : '-'}
      </td>
      <td className="py-2.5 px-4 text-right whitespace-nowrap">
        {typeof m.adv === 'number' ? (
          <span className={`font-bold ${getDiffTextClass(m.adv)}`}>
            {m.adv >= 0 ? '+' : ''}
            {m.adv}%
          </span>
        ) : (
          <span className="text-[#8A978C]">-</span>
        )}
      </td>
    </tr>
  );
};

export const ReplayVisionScoreSection: React.FC<ReplayVisionScoreSectionProps> = ({
  rows,
  gameDurationSec,
  ddragonVersion,
}) => {
  if (rows.length === 0) return null;

  const durMin = Math.max(1, gameDurationSec / 60);
  const totals = summarizeTeamVision(rows, durMin);
  const teamDiff = totals.allyScore - totals.enemyScore;
  const totalCombined = Math.max(1, totals.allyScore + totals.enemyScore);
  const allySharePct = totals.hasEnemyData
    ? Math.round((totals.allyScore / totalCombined) * 100)
    : 100;
  const badge = getAdvantageBadge(teamDiff);

  return (
    <section className="rp-card overflow-hidden">
      <div className="px-5 py-4 border-b border-[#E1E5DC] space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Eye className="w-4 h-4 text-[#4D7C0F] shrink-0" />
            <h3 className="text-sm font-extrabold text-[#121A14]">라이엇 공식 시야 점수</h3>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono tabular-nums text-[#5A665C]">
              팀 합계 <strong className="text-[#121A14]">{totals.allyScore}</strong>
              {totals.hasEnemyData && (
                <>
                  {' '}
                  vs <strong className="text-[#5A665C]">{totals.enemyScore}</strong>
                </>
              )}
            </span>
            {totals.hasEnemyData && (
              <span
                className={`px-2 py-0.5 rounded-full border text-[11px] font-bold font-mono tabular-nums ${badge.cls}`}
              >
                {badge.label}
              </span>
            )}
          </div>
        </div>

        {totals.hasEnemyData && (
          <div className="space-y-1">
            <div className="h-2 rounded-full bg-[#FFE4E6] overflow-hidden flex">
              <div
                className="h-full bg-[#65A30D] transition-all"
                style={{ width: `${allySharePct}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] font-mono tabular-nums text-[#5A665C]">
              <span>아군 시야 점유 {allySharePct}%</span>
              <span>적군 {100 - allySharePct}%</span>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <VisionSummaryTile
            label="1인 평균 분당 시야 (VSPM)"
            allyValue={totals.allyVspmAvg.toFixed(2)}
            enemyValue={totals.hasEnemyData ? totals.enemyVspmAvg.toFixed(2) : null}
          />
          <VisionSummaryTile
            label="와드 설치 합계"
            allyValue={`${totals.allyWardsPlaced}개`}
            enemyValue={totals.hasEnemyData ? `${totals.enemyWardsPlaced}개` : null}
          />
          <VisionSummaryTile
            label="와드 제거 합계"
            allyValue={`${totals.allyWardsKilled}개`}
            enemyValue={totals.hasEnemyData ? `${totals.enemyWardsKilled}개` : null}
          />
          <VisionSummaryTile
            label="제어 와드 구매 합계"
            allyValue={`${totals.allyControlWards}개`}
            enemyValue={totals.hasEnemyData ? `${totals.enemyControlWards}개` : null}
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#E1E5DC] bg-[#F7F8F5] text-[11px] text-[#5A665C]">
              <th className="py-2.5 px-4 font-semibold">멤버 · 챔피언</th>
              <th className="py-2.5 px-3 font-semibold text-right">시야 점수</th>
              <th className="py-2.5 px-3 font-semibold text-right">차이</th>
              <th className="py-2.5 px-3 font-semibold text-right">VSPM (상대)</th>
              <th className="py-2.5 px-3 font-semibold text-right">설치 (상대)</th>
              <th className="py-2.5 px-3 font-semibold text-right">제거 (상대)</th>
              <th className="py-2.5 px-3 font-semibold text-right">제어 와드 (상대)</th>
              <th className="py-2.5 px-3 font-semibold text-right">20분 전 제거</th>
              <th className="py-2.5 px-4 font-semibold text-right">맞라이너 우위</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E1E5DC] font-mono tabular-nums">
            {rows.map(({ player, enemy }) => (
              <VisionScoreRowItem
                key={`vision_${player.role}`}
                player={player}
                enemy={enemy}
                durMin={durMin}
                ddragonVersion={ddragonVersion}
                isTopVision={
                  totals.maxAllyScore > 0 && (player.visionScore ?? 0) === totals.maxAllyScore
                }
              />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};
