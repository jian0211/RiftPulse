import React from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Swords,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { ChampionAvatar } from './ChampionAvatar';
import { RoleScorecardTable } from './RoleScorecardTable';
import { formatSigned } from '../lib/analyticsEngine';
import type { DiagnosticQuadrantMeta } from '../lib/winPillars';
import {
  EnemyPlayerSlot,
  PlayerMatchMetrics,
  PlayerRoleScorecard,
  ROLE_LABELS,
} from '../types/analytics';

interface RoleMatchupCardProps {
  player: PlayerMatchMetrics;
  enemy: EnemyPlayerSlot | null;
  scorecard: PlayerRoleScorecard;
  quadrant: DiagnosticQuadrantMeta | null;
  gameDurationSec: number;
  ddragonVersion: string;
  onSelectMember: (memberKey: string) => void;
}

interface MirrorMetricRow {
  key: string;
  label: string;
  myValue: number;
  enemyValue: number;
  myDisplay: string;
  enemyDisplay: string;
  diffDisplay: string;
  myWins: boolean;
  isTie: boolean;
  lowerIsBetter?: boolean;
}

function fmtK(val: number): string {
  if (Math.abs(val) >= 1000) return `${(val / 1000).toFixed(1)}k`;
  return `${Math.round(val)}`;
}

function fmtSignedK(val: number): string {
  if (Math.abs(val) >= 1000) {
    return `${val > 0 ? '+' : ''}${(val / 1000).toFixed(1)}k`;
  }
  return `${val > 0 ? '+' : ''}${Math.round(val)}`;
}

function scoreColorClass(score: number): string {
  if (score >= 76) return 'text-[#3F6212]';
  if (score >= 58) return 'text-[#B45309]';
  return 'text-[#BE123C]';
}

function buildMirrorMetrics(
  player: PlayerMatchMetrics,
  enemy: EnemyPlayerSlot | null,
  gameDurationSec: number
): MirrorMetricRow[] {
  if (!enemy) return [];
  const durMin = Math.max(1, gameDurationSec / 60);

  const myTotalDmg = player.totalChampionDamage ?? 0;
  const myDpm = myTotalDmg > 0 ? Math.round(myTotalDmg / durMin) : null;
  const enDpm =
    typeof enemy.dpm === 'number'
      ? Math.round(enemy.dpm)
      : typeof enemy.damageToChampions === 'number'
        ? Math.round(enemy.damageToChampions / durMin)
        : null;

  const myCspm = typeof player.cspm === 'number' ? Number(player.cspm.toFixed(1)) : null;
  const enCspm = typeof enemy.cspm === 'number' ? Number(enemy.cspm.toFixed(1)) : null;

  const myGpm = typeof player.gpm === 'number' ? Math.round(player.gpm) : null;
  const enGpm =
    typeof enemy.gpm === 'number'
      ? Math.round(enemy.gpm)
      : typeof enemy.goldEarned === 'number'
        ? Math.round(enemy.goldEarned / durMin)
        : null;

  const myKp = Math.round(player.killParticipation || 0);
  const enKp = typeof enemy.killParticipation === 'number' ? Math.round(enemy.killParticipation) : null;

  const myVspm = Number((player.vspm || 0).toFixed(2));
  const enVspm = typeof enemy.vspm === 'number' ? Number(enemy.vspm.toFixed(2)) : null;

  const myWardsKilled = player.wardsKilled ?? 0;
  const enWardsKilled = typeof enemy.wardsKilled === 'number' ? enemy.wardsKilled : null;

  const myObjDmg = player.damageDealtToObjectives ?? 0;
  const enObjDmg =
    typeof enemy.damageDealtToObjectives === 'number' ? enemy.damageDealtToObjectives : null;

  const myTurretDmg = player.damageDealtToTurrets ?? 0;
  const enTurretDmg =
    typeof enemy.damageDealtToTurrets === 'number' ? enemy.damageDealtToTurrets : null;

  const myMitigated = player.damageSelfMitigated ?? 0;
  const enMitigated =
    typeof enemy.damageSelfMitigated === 'number' ? enemy.damageSelfMitigated : null;

  const myCc = Math.round(player.timeCCingOthers ?? 0);
  const enCc = typeof enemy.timeCCingOthers === 'number' ? Math.round(enemy.timeCCingOthers) : null;

  const myDmgPerGold = Number((player.damagePerGoldRatio ?? 0).toFixed(2));
  const enDmgPerGold =
    typeof enemy.damagePerGoldRatio === 'number'
      ? Number(enemy.damagePerGoldRatio.toFixed(2))
      : enemy.goldEarned && enemy.goldEarned > 0 && typeof enemy.damageToChampions === 'number'
        ? Number((enemy.damageToChampions / enemy.goldEarned).toFixed(2))
        : null;

  const makeRow = (
    key: string,
    label: string,
    myV: number | null,
    enV: number | null,
    fmt: (v: number) => string,
    fmtDiff: (d: number) => string,
    lowerIsBetter = false
  ): MirrorMetricRow | null => {
    if (myV === null || enV === null) return null;
    const diff = myV - enV;
    const isTie = Math.abs(diff) < 0.005;
    const myWins = lowerIsBetter ? diff < 0 : diff > 0;
    return {
      key,
      label,
      myValue: myV,
      enemyValue: enV,
      myDisplay: fmt(myV),
      enemyDisplay: fmt(enV),
      diffDisplay: isTie ? '동률' : fmtDiff(diff),
      myWins,
      isTie,
      lowerIsBetter,
    };
  };

  const rows: Array<MirrorMetricRow | null> = [];

  if (player.role === 'TOP') {
    rows.push(
      makeRow('dpm', '분당 딜 (DPM)', myDpm, enDpm, (v) => `${v}`, (d) => `${formatSigned(d)}`),
      makeRow('cspm', '분당 CS', myCspm, enCspm, (v) => `${v.toFixed(1)}`, (d) => `${formatSigned(d, 1)}`),
      makeRow('gpm', '분당 골드 (GPM)', myGpm, enGpm, (v) => `${v}G`, (d) => `${formatSigned(d)}G`),
      makeRow('turret', '포탑 피해량', myTurretDmg, enTurretDmg, fmtK, fmtSignedK),
      makeRow('mitigated', '탱킹 (감소 피해)', myMitigated, enMitigated, fmtK, fmtSignedK),
      makeRow('kp', '킬 관여율 (KP)', myKp, enKp, (v) => `${v}%`, (d) => `${formatSigned(d)}%p`)
    );
  } else if (player.role === 'JUG') {
    rows.push(
      makeRow('obj', '오브젝트 피해량', myObjDmg, enObjDmg, fmtK, fmtSignedK),
      makeRow('kp', '킬 관여율 (KP)', myKp, enKp, (v) => `${v}%`, (d) => `${formatSigned(d)}%p`),
      makeRow('dpm', '분당 딜 (DPM)', myDpm, enDpm, (v) => `${v}`, (d) => `${formatSigned(d)}`),
      makeRow('gpm', '분당 골드 (GPM)', myGpm, enGpm, (v) => `${v}G`, (d) => `${formatSigned(d)}G`),
      makeRow('vspm', '분당 시야 (VSPM)', myVspm, enVspm, (v) => v.toFixed(2), (d) => formatSigned(d, 2)),
      makeRow('deaths', '총 데스 (적을수록 우세)', player.deaths, enemy.deaths, (v) => `${v}회`, (d) => `${formatSigned(d)}회`, true)
    );
  } else if (player.role === 'MID') {
    rows.push(
      makeRow('dpm', '분당 딜 (DPM)', myDpm, enDpm, (v) => `${v}`, (d) => `${formatSigned(d)}`),
      makeRow('cspm', '분당 CS', myCspm, enCspm, (v) => `${v.toFixed(1)}`, (d) => `${formatSigned(d, 1)}`),
      makeRow('gpm', '분당 골드 (GPM)', myGpm, enGpm, (v) => `${v}G`, (d) => `${formatSigned(d)}G`),
      makeRow('kp', '킬 관여율 (KP)', myKp, enKp, (v) => `${v}%`, (d) => `${formatSigned(d)}%p`),
      makeRow('vspm', '분당 시야 (VSPM)', myVspm, enVspm, (v) => v.toFixed(2), (d) => formatSigned(d, 2)),
      makeRow('deaths', '총 데스 (적을수록 우세)', player.deaths, enemy.deaths, (v) => `${v}회`, (d) => `${formatSigned(d)}회`, true)
    );
  } else if (player.role === 'ADC') {
    rows.push(
      makeRow('dpm', '분당 딜 (DPM)', myDpm, enDpm, (v) => `${v}`, (d) => `${formatSigned(d)}`),
      makeRow('dpg', '골드당 딜 효율', myDmgPerGold, enDmgPerGold, (v) => v.toFixed(2), (d) => formatSigned(d, 2)),
      makeRow('cspm', '분당 CS', myCspm, enCspm, (v) => `${v.toFixed(1)}`, (d) => `${formatSigned(d, 1)}`),
      makeRow('gpm', '분당 골드 (GPM)', myGpm, enGpm, (v) => `${v}G`, (d) => `${formatSigned(d)}G`),
      makeRow('kp', '킬 관여율 (KP)', myKp, enKp, (v) => `${v}%`, (d) => `${formatSigned(d)}%p`),
      makeRow('deaths', '총 데스 (적을수록 우세)', player.deaths, enemy.deaths, (v) => `${v}회`, (d) => `${formatSigned(d)}회`, true)
    );
  } else {
    // SUP
    rows.push(
      makeRow('vspm', '분당 시야 (VSPM)', myVspm, enVspm, (v) => v.toFixed(2), (d) => formatSigned(d, 2)),
      makeRow('wards', '와드 제거', myWardsKilled, enWardsKilled, (v) => `${v}개`, (d) => `${formatSigned(d)}개`),
      makeRow('kp', '킬 관여율 (KP)', myKp, enKp, (v) => `${v}%`, (d) => `${formatSigned(d)}%p`),
      makeRow('cc', 'CC 제어 시간', myCc, enCc, (v) => `${v}초`, (d) => `${formatSigned(d)}초`),
      makeRow('dpm', '분당 딜 (DPM)', myDpm, enDpm, (v) => `${v}`, (d) => `${formatSigned(d)}`),
      makeRow('deaths', '총 데스 (적을수록 우세)', player.deaths, enemy.deaths, (v) => `${v}회`, (d) => `${formatSigned(d)}회`, true)
    );
  }

  return rows.filter((r): r is MirrorMetricRow => r !== null);
}

export const RoleMatchupCard: React.FC<RoleMatchupCardProps> = ({
  player,
  enemy,
  scorecard,
  quadrant,
  gameDurationSec,
  ddragonVersion,
  onSelectMember,
}) => {
  const mirrorMetrics = buildMirrorMetrics(player, enemy, gameDurationSec);

  const strengths = scorecard.duties.filter(
    (d) => d.status === 'pass' || d.vsEnemy === 'win'
  );
  const weaknesses = scorecard.duties.filter(
    (d) => d.status !== 'pass' || d.vsEnemy === 'lose'
  );

  const matchupLead = scorecard.enemyWinCount - scorecard.enemyLoseCount;
  const matchupVerdict = !scorecard.hasEnemyComparison
    ? { label: '표준 기준 평가', cls: 'bg-[#F7F8F5] text-[#5A665C] border-[#E1E5DC]' }
    : matchupLead > 0
      ? {
          label: `맞라이너 우세 (${scorecard.enemyWinCount}승 ${scorecard.enemyLoseCount}패)`,
          cls: 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]',
        }
      : matchupLead < 0
        ? {
            label: `맞라이너 열세 (${scorecard.enemyWinCount}승 ${scorecard.enemyLoseCount}패)`,
            cls: 'bg-[#FFE4E6] text-[#BE123C] border-[#FECDD3]',
          }
        : {
            label: `맞라이너 호각 (${scorecard.enemyWinCount}승 ${scorecard.enemyLoseCount}패)`,
            cls: 'bg-[#FEF9C3] text-[#A16207] border-[#FDE047]',
          };

  return (
    <article className="rp-card p-5 space-y-4">
      {/* 1. VS MATCHUP HEADER */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3.5 border-b border-[#E1E5DC]">
        {/* Left: Ally */}
        <div className="flex items-center gap-3 min-w-0">
          <ChampionAvatar
            championName={player.championName}
            ddragonVersion={ddragonVersion}
            size="md"
            tone="ally"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-mono font-extrabold px-2 py-0.5 rounded-full bg-[#132118] text-[#84CC16]">
                {ROLE_LABELS[player.role]}
              </span>
              <span className="text-sm font-extrabold text-[#121A14] truncate">
                {player.displayName}
              </span>
              <span className="text-xs text-[#5A665C]">({player.championName})</span>
              {scorecard.archetype && (
                <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-[#ECFCCB] border border-[#BEF264] text-[#3F6212]">
                  {scorecard.archetype.shortTag}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-1 text-xs font-mono tabular-nums text-[#5A665C]">
              <span>
                KDA{' '}
                <strong className="text-[#121A14]">
                  {player.kills}/{player.deaths}/{player.assists}
                </strong>
              </span>
              <span>·</span>
              <span className={`font-extrabold ${scoreColorClass(scorecard.totalScore)}`}>
                {scorecard.totalScore}점 ({scorecard.grade})
              </span>
              {typeof scorecard.coreScore === 'number' &&
                typeof scorecard.archetypeScore === 'number' && (
                  <span className="text-[11px]">
                    (기본 {scorecard.coreScore}/60 · 특화 {scorecard.archetypeScore}/40)
                  </span>
                )}
            </div>
          </div>
        </div>

        {/* Center/Right: VS Enemy + Matchup Verdict + Member Link */}
        <div className="flex flex-wrap items-center gap-2.5 md:justify-end">
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${matchupVerdict.cls}`}
          >
            {matchupVerdict.label}
          </span>

          {enemy && (
            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#FFF1F2]/70 border border-[#FECDD3]">
              <Swords className="w-3.5 h-3.5 text-[#BE123C] shrink-0" />
              <ChampionAvatar
                championName={enemy.championName}
                ddragonVersion={ddragonVersion}
                size="sm"
                tone="enemy"
                className="!w-7 !h-7"
              />
              <div className="text-right">
                <p className="text-[11px] font-extrabold text-[#121A14] leading-tight">
                  상대 {enemy.championName}
                </p>
                <p className="font-mono text-[10px] text-[#BE123C] font-bold tabular-nums">
                  {enemy.kills}/{enemy.deaths}/{enemy.assists}
                </p>
              </div>
            </div>
          )}

          {player.memberKey && (
            <button
              type="button"
              onClick={() => onSelectMember(player.memberKey!)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-full bg-[#F7F8F5] hover:bg-[#ECFCCB] border border-[#E1E5DC] text-[#121A14] cursor-pointer transition-colors"
            >
              <span>개인 페이지</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 2. LANING 10m / 15m SNAPSHOT + RISK STRIP */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono tabular-nums">
        <div className="rounded-xl bg-[#F7F8F5] border border-[#E1E5DC] px-3 py-2">
          <p className="text-[10px] font-sans text-[#5A665C]">10분 라인전 격차</p>
          <p
            className={`font-extrabold mt-0.5 ${
              player.goldDiff10 >= 0 ? 'text-[#3F6212]' : 'text-[#BE123C]'
            }`}
          >
            {formatSigned(player.goldDiff10)}G · CS {formatSigned(player.csDiff10)}
          </p>
        </div>
        <div className="rounded-xl bg-[#F7F8F5] border border-[#E1E5DC] px-3 py-2">
          <p className="text-[10px] font-sans text-[#5A665C]">15분 라인전 격차</p>
          <p
            className={`font-extrabold mt-0.5 ${
              player.goldDiff15 >= 0 ? 'text-[#3F6212]' : 'text-[#BE123C]'
            }`}
          >
            {formatSigned(player.goldDiff15)}G · CS {formatSigned(player.csDiff15)}
          </p>
        </div>
        <div className="rounded-xl bg-[#F7F8F5] border border-[#E1E5DC] px-3 py-2">
          <p className="text-[10px] font-sans text-[#5A665C]">한타 생존 · 유효 딜</p>
          <p className="font-extrabold text-[#121A14] mt-0.5">
            생존 {player.teamfightSurvivalRate ?? 55}% · 딜 {player.effectiveDamageRatio ?? 48}%
          </p>
        </div>
        <div className="rounded-xl bg-[#F7F8F5] border border-[#E1E5DC] px-3 py-2">
          <p className="text-[10px] font-sans text-[#5A665C]">리스크 데스</p>
          <p
            className={`font-extrabold mt-0.5 ${
              player.isolatedDeaths + player.preObjectiveDeaths === 0
                ? 'text-[#3F6212]'
                : 'text-[#BE123C]'
            }`}
          >
            고립 {player.isolatedDeaths} · 직전 {player.preObjectiveDeaths}회
          </p>
        </div>
      </div>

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
                <span className="w-2 h-2 rounded-full bg-[#FB7185]" />상대 수치
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {mirrorMetrics.map((m) => {
              const total = Math.max(0.001, Math.abs(m.myValue) + Math.abs(m.enemyValue));
              const myPct = Math.max(8, Math.min(92, Math.round((Math.abs(m.myValue) / total) * 100)));
              const enPct = 100 - myPct;
              return (
                <div
                  key={m.key}
                  className="rounded-xl bg-[#F7F8F5] border border-[#E1E5DC] px-3 py-2 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums">
                    <span
                      className={`font-extrabold ${
                        m.myWins ? 'text-[#3F6212]' : 'text-[#121A14]'
                      }`}
                    >
                      {m.myDisplay}
                    </span>
                    <div className="flex items-center gap-1.5 font-sans">
                      <span className="text-[11px] font-bold text-[#374151]">{m.label}</span>
                      <span
                        className={`font-mono text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                          m.isTie
                            ? 'bg-white text-[#5A665C]'
                            : m.myWins
                              ? 'bg-[#ECFCCB] text-[#3F6212]'
                              : 'bg-[#FFE4E6] text-[#BE123C]'
                        }`}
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

      {/* Optional Quadrant Context Note */}
      {quadrant && (
        <p className="text-[11px] text-[#5A665C] bg-[#F7F8F5] border border-[#E1E5DC] rounded-xl px-3 py-2 leading-relaxed">
          <strong className={quadrant.toneClass}>
            [{quadrant.shortLabel}] {quadrant.title}:
          </strong>{' '}
          {quadrant.nextAction}
        </p>
      )}

      {/* 5. COLLAPSIBLE 5-DUTY DETAILED SCORECARD TABLE */}
      <RoleScorecardTable scorecard={scorecard} mode="compact" />

      {/* 6. RIOT CHALLENGE MICRO SIGNALS */}
      {(typeof player.skillshotsHit === 'number' ||
        typeof player.skillshotsDodged === 'number' ||
        typeof player.visionScoreAdvantageLaneOpponent === 'number' ||
        (player.outnumberedKills ?? 0) > 0 ||
        (player.turretPlatesTaken ?? 0) > 0 ||
        typeof player.wardTakedownsBefore20M === 'number') && (
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#E1E5DC] text-[11px] font-mono tabular-nums">
          <span className="text-[10px] font-sans font-bold text-[#5A665C] mr-1">
            Riot 세부 지표
          </span>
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
          {(player.turretPlatesTaken ?? 0) > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-[#FEF9C3]/75 border border-[#FDE047] text-[#A16207]">
              포탑 채굴 <strong>{player.turretPlatesTaken}칸</strong>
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
      )}
    </article>
  );
};
