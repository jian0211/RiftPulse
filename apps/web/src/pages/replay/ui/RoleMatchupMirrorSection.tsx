import { AlertTriangle, CheckCircle2, TrendingDown, TrendingUp } from 'lucide-react';
import type React from 'react';
import type {
  EnemyPlayerSlot,
  PlayerMatchMetrics,
  RoleDutyCheck,
} from '../../../shared/model/index.ts';
import type { MirrorMetricRow } from './roleMatchupMetrics.ts';

interface RoleMatchupMirrorSectionProps {
  player: PlayerMatchMetrics;
  enemy: EnemyPlayerSlot | null;
  mirrorMetrics: MirrorMetricRow[];
  strengths: RoleDutyCheck[];
  weaknesses: RoleDutyCheck[];
}

function hasRiotMicroSignals(player: PlayerMatchMetrics): boolean {
  return (
    typeof player.skillshotsHit === 'number' ||
    typeof player.skillshotsDodged === 'number' ||
    typeof player.visionScoreAdvantageLaneOpponent === 'number' ||
    (player.outnumberedKills ?? 0) > 0 ||
    typeof player.wardTakedownsBefore20M === 'number'
  );
}

export const RoleMatchupMirrorSection: React.FC<RoleMatchupMirrorSectionProps> = ({
  player,
  enemy,
  mirrorMetrics,
  strengths,
  weaknesses,
}) => {
  return (
    <>
      {/* 3. 1:1 MIRROR COMPARISON BARS (Ally vs Opponent) */}
      {mirrorMetrics.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] font-bold text-[#5A665C]">
            <span>
              맞라이너 1:1 핵심 지표 비교 ({player.championName} vs {enemy?.championName})
            </span>
            <div className="flex items-center gap-3 text-[10px]">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#84CC16]" />내 수치
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#FB7185]" />
                상대 수치
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {mirrorMetrics.map((m) => {
              const total = Math.max(0.001, Math.abs(m.myValue) + Math.abs(m.enemyValue));
              const myPct = Math.max(
                8,
                Math.min(92, Math.round((Math.abs(m.myValue) / total) * 100))
              );
              const enPct = 100 - myPct;
              const diffBadgeCls = m.isTie
                ? 'bg-white text-[#5A665C]'
                : m.myWins
                  ? 'bg-[#ECFCCB] text-[#3F6212]'
                  : 'bg-[#FFE4E6] text-[#BE123C]';

              return (
                <div
                  key={m.key}
                  className="rounded-xl bg-[#F7F8F5] border border-[#E1E5DC] px-3 py-2 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums">
                    <span
                      className={`font-extrabold ${m.myWins ? 'text-[#3F6212]' : 'text-[#121A14]'}`}
                    >
                      {m.myDisplay}
                    </span>
                    <div className="flex items-center gap-1.5 font-sans">
                      <span className="text-[11px] font-bold text-[#374151]">{m.label}</span>
                      <span
                        className={`font-mono text-[10px] font-extrabold px-1.5 py-0.5 rounded ${diffBadgeCls}`}
                      >
                        {m.diffDisplay}
                      </span>
                    </div>
                    <span
                      className={`font-extrabold ${
                        !m.myWins && !m.isTie ? 'text-[#BE123C]' : 'text-[#5A665C]'
                      }`}
                    >
                      {m.enemyDisplay}
                    </span>
                  </div>
                  <div className="h-2 rounded-full overflow-hidden flex bg-[#E1E5DC] gap-0.5">
                    <div
                      className={`h-full transition-all ${
                        m.myWins ? 'bg-[#84CC16]' : 'bg-[#A3B8A9]'
                      }`}
                      style={{ width: `${myPct}%` }}
                    />
                    <div
                      className={`h-full transition-all ${
                        !m.myWins && !m.isTie ? 'bg-[#FB7185]' : 'bg-[#FDA4AF]/70'
                      }`}
                      style={{ width: `${enPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. CONCRETE STRENGTHS vs WEAKNESSES BREAKDOWN */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        <div className="rounded-xl bg-[#ECFCCB]/45 border border-[#BEF264] p-3 space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#3F6212]">
            <TrendingUp className="w-3.5 h-3.5 shrink-0" />
            <span>상대 대비 우위 · 잘한 점 ({strengths.length})</span>
          </div>
          {strengths.length > 0 ? (
            <ul className="space-y-1">
              {strengths.slice(0, 3).map((d) => (
                <li
                  key={`str-${d.key}`}
                  className="flex items-start gap-1.5 text-[11px] text-[#1F2937] leading-snug"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#4D7C0F] shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-[#121A14]">{d.label}</strong>: {d.myDisplay}
                    {d.enemyDisplay && (
                      <span className="font-mono text-[#3F6212] font-semibold">
                        {' '}
                        (상대 {d.enemyDisplay}
                        {d.enemyDiffDisplay ? `, ${d.enemyDiffDisplay}` : ''})
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[11px] text-[#5A665C]">
              기준 충족·우위 항목이 적어 아래 보완 포인트를 우선 점검하세요.
            </p>
          )}
        </div>

        <div className="rounded-xl bg-[#FFF1F2]/70 border border-[#FECDD3] p-3 space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#BE123C]">
            <TrendingDown className="w-3.5 h-3.5 shrink-0" />
            <span>상대 대비 열세 · 보완할 점 ({weaknesses.length})</span>
          </div>
          {weaknesses.length > 0 ? (
            <ul className="space-y-1.5">
              {weaknesses.slice(0, 3).map((d) => (
                <li
                  key={`weak-${d.key}`}
                  className="flex items-start gap-1.5 text-[11px] text-[#1F2937] leading-snug"
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-[#BE123C] shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-[#121A14]">{d.label}</span>:{' '}
                    <span className="font-mono font-semibold">{d.myDisplay}</span>
                    {d.enemyDisplay && (
                      <span className="font-mono text-[#BE123C] font-semibold">
                        {' '}
                        vs 상대 {d.enemyDisplay}
                        {d.enemyDiffDisplay ? ` (${d.enemyDiffDisplay})` : ''}
                      </span>
                    )}
                    <p className="text-[10.5px] text-[#5A665C] mt-0.5">{d.coachingHint}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[11px] text-[#3F6212] font-semibold">
              전 항목에서 기준을 충족하고 맞라이너 대비 밀린 구간이 없습니다!
            </p>
          )}
        </div>
      </div>
    </>
  );
};

interface RoleRiotMicroSignalsProps {
  player: PlayerMatchMetrics;
}

export const RoleRiotMicroSignals: React.FC<RoleRiotMicroSignalsProps> = ({ player }) => {
  if (!hasRiotMicroSignals(player)) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#E1E5DC] text-[11px] font-mono tabular-nums">
      <span className="text-[10px] font-sans font-bold text-[#5A665C] mr-1">Riot 세부 지표</span>
      {(typeof player.skillshotsHit === 'number' ||
        typeof player.skillshotsDodged === 'number') && (
        <span className="px-2 py-0.5 rounded-full bg-[#F7F8F5] border border-[#E1E5DC] text-[#121A14]">
          스킬샷 적중 <strong>{player.skillshotsHit ?? 0}</strong> · 회피{' '}
          <strong>{player.skillshotsDodged ?? 0}</strong>
        </span>
      )}
      {typeof player.visionScoreAdvantageLaneOpponent === 'number' && (
        <span
          className={`px-2 py-0.5 rounded-full border ${
            player.visionScoreAdvantageLaneOpponent >= 0
              ? 'bg-[#ECFCCB]/70 border-[#BEF264] text-[#3F6212]'
              : 'bg-[#FFE4E6]/70 border-[#FECDD3] text-[#BE123C]'
          }`}
        >
          맞라이너 시야{' '}
          <strong>
            {player.visionScoreAdvantageLaneOpponent >= 0 ? '+' : ''}
            {player.visionScoreAdvantageLaneOpponent}%
          </strong>
        </span>
      )}
      {typeof player.wardTakedownsBefore20M === 'number' && (
        <span className="px-2 py-0.5 rounded-full bg-[#F7F8F5] border border-[#E1E5DC] text-[#121A14]">
          20분 전 와드 제거 <strong>{player.wardTakedownsBefore20M}개</strong>
        </span>
      )}
      {(player.outnumberedKills ?? 0) > 0 && (
        <span className="px-2 py-0.5 rounded-full bg-[#132118] text-[#84CC16] font-bold">
          수적 열세 킬 {player.outnumberedKills}회
        </span>
      )}
    </div>
  );
};
