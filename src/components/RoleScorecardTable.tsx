import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Plus, ShieldCheck } from 'lucide-react';
import {
  MemberRoleMasterySummary,
  PlayerRoleScorecard,
  Role,
  ROLE_LABELS,
  RoleDutyCheck,
  RoleDutyStatus,
} from '../types/analytics';

function scoreColorClass(score: number): string {
  if (score >= 76) return 'text-[#3F6212]';
  if (score >= 58) return 'text-[#B45309]';
  return 'text-[#BE123C]';
}

function statusColorClass(status: RoleDutyStatus): string {
  if (status === 'pass') return 'text-[#3F6212]';
  if (status === 'warn') return 'text-[#B45309]';
  return 'text-[#BE123C]';
}

interface RoleScorecardTableProps {
  scorecard: PlayerRoleScorecard;
  mode?: 'compact' | 'expanded';
  onPinDuty?: (duty: RoleDutyCheck) => Promise<void> | void;
  isDutyPinned?: (duty: RoleDutyCheck) => boolean;
  pinningDutyKey?: string | null;
}

export const RoleScorecardTable: React.FC<RoleScorecardTableProps> = ({
  scorecard,
  mode = 'expanded',
  onPinDuty,
  isDutyPinned,
  pinningDutyKey,
}) => {
  const [open, setOpen] = useState(mode === 'expanded');

  const showTable = mode === 'expanded' || open;
  const weakest = scorecard.topWeaknessDuty;

  return (
    <div className="bg-[#F7F8F5] border border-[#E1E5DC] rounded-2xl overflow-hidden">
      {/* Summary Header Bar */}
      <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-bold text-[#121A14]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#4D7C0F] shrink-0" />
              <span>{ROLE_LABELS[scorecard.role]}</span>
            </span>
            {scorecard.archetype && (
              <span
                title={scorecard.archetype.summary}
                className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-[#ECFCCB] border border-[#BEF264] text-[#3F6212]"
              >
                {scorecard.archetype.shortTag}
              </span>
            )}
            <span className="text-[#C8D0BF]" aria-hidden="true">·</span>
            <span
              className={`font-mono tabular-nums font-extrabold ${scoreColorClass(scorecard.totalScore)}`}
            >
              {scorecard.totalScore}점 ({scorecard.grade})
            </span>
            {typeof scorecard.coreScore === 'number' &&
              typeof scorecard.archetypeScore === 'number' && (
                <span className="font-mono tabular-nums text-[11px] text-[#5A665C]">
                  (기본 {scorecard.coreScore}/60 · 특화 {scorecard.archetypeScore}/40)
                </span>
              )}
            {scorecard.gradeCapped && (
              <span
                title={scorecard.gradeCapReason || undefined}
                className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-[#FEF9C3] border border-[#FDE047] text-[#A16207]"
              >
                등급 상한 B
              </span>
            )}
            <span className="text-[#C8D0BF]" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[11px] text-[#5A665C]">
              <span className="text-[#3F6212] font-semibold">충족 {scorecard.passCount}</span>
              {' / '}
              <span className="text-[#B45309] font-semibold">보완 {scorecard.warnCount}</span>
              {' / '}
              <span className="text-[#BE123C] font-semibold">미달 {scorecard.failCount}</span>
            </span>
            {scorecard.hasEnemyComparison && (
              <>
                <span className="text-[#C8D0BF]" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-[11px] text-[#5A665C]">
                  vs 상대 {scorecard.enemyChampionName || ROLE_LABELS[scorecard.role]}{' '}
                  <span className="text-[#3F6212] font-semibold">{scorecard.enemyWinCount}우위</span>
                  {' / '}
                  <span className="text-[#BE123C] font-semibold">{scorecard.enemyLoseCount}열세</span>
                </span>
              </>
            )}
          </div>

          {scorecard.gradeCapped && scorecard.gradeCapReason && (
            <p className="text-[11px] text-[#A16207] font-medium mt-1">
              ⚠ {scorecard.gradeCapReason}
            </p>
          )}

          {mode === 'compact' && !open && weakest && (
            <p className="text-[11px] text-[#5A665C] leading-relaxed truncate">
              {weakest.status === 'pass' ? (
                <span className="text-[#3F6212] font-semibold">전 항목 기준 충족</span>
              ) : (
                <>
                  <span
                    className={`font-bold ${statusColorClass(weakest.status)}`}
                  >
                    최우선 보완 · {weakest.label}
                  </span>
                  <span className="text-[#C8D0BF]"> — </span>
                  <span className="font-mono tabular-nums text-[#121A14] font-semibold">
                    {weakest.myDisplay}
                  </span>
                  {weakest.enemyDisplay ? (
                    <span className="font-mono tabular-nums text-[#5A665C]">
                      {' '}
                      (상대 {weakest.enemyDisplay}
                      {weakest.enemyDiffDisplay ? `, ${weakest.enemyDiffDisplay}` : ''})
                    </span>
                  ) : (
                    <span className="font-mono tabular-nums text-[#5A665C]">
                      {' '}
                      (표준 {weakest.standardDisplay})
                    </span>
                  )}
                </>
              )}
            </p>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {mode === 'expanded' && (
            <span className="text-[11px] text-[#5A665C] hidden sm:inline">
              {scorecard.archetype ? scorecard.archetype.label : scorecard.roleTitle}
            </span>
          )}
          {mode === 'compact' && (
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold rounded-full bg-white hover:bg-[#ECFCCB] border border-[#E1E5DC] text-[#121A14] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <span>{open ? '체크표 접기' : '5항목 체크표'}</span>
              {open ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* 5-Row Duty Checklist Table */}
      {showTable && (
        <div className="border-t border-[#E1E5DC] overflow-x-auto bg-white">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E1E5DC] bg-[#F7F8F5] text-[11px] text-[#5A665C]">
                <th className="py-2.5 px-4 font-semibold">역할 항목 (기본 60 · 세부 40)</th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">내 수치</th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">표준 목표</th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                  상대 {scorecard.enemyChampionName || '맞라이너'}
                </th>
                <th className="py-2.5 px-4 font-semibold text-right whitespace-nowrap">판정 · 점수</th>
                {onPinDuty && (
                  <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">미션</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E1E5DC]">
              {scorecard.duties.map((duty) => {
                const pinned = isDutyPinned ? isDutyPinned(duty) : false;
                const pinning = pinningDutyKey === duty.key;
                const vsColor =
                  duty.vsEnemy === 'win'
                    ? 'text-[#3F6212]'
                    : duty.vsEnemy === 'lose'
                      ? 'text-[#BE123C]'
                      : 'text-[#5A665C]';

                return (
                  <tr
                    key={duty.key}
                    className="hover:bg-[#F7F8F5] transition-colors align-top"
                  >
                    <td className="py-2.5 px-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {duty.tier && (
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                              duty.tier === 'core'
                                ? 'bg-[#132118] text-[#84CC16]'
                                : 'bg-[#ECFCCB] text-[#3F6212] border border-[#BEF264]'
                            }`}
                          >
                            {duty.tier === 'core' ? '기본 의무' : '세부 역할'}
                          </span>
                        )}
                        <p className="font-bold text-[#121A14]">{duty.label}</p>
                      </div>
                      <p className="text-[11px] text-[#5A665C] mt-0.5 leading-relaxed">
                        {duty.status === 'pass' ? duty.shortDesc : duty.coachingHint}
                      </p>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#121A14] whitespace-nowrap">
                      {duty.myDisplay}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#5A665C] whitespace-nowrap">
                      {duty.standardDisplay}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {duty.enemyDisplay ? (
                        <div className="space-y-0.5">
                          <div className="text-[#121A14] font-medium">{duty.enemyDisplay}</div>
                          {duty.enemyDiffDisplay && (
                            <div className={`text-[11px] font-bold ${vsColor}`}>
                              {duty.enemyDiffDisplay}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-[#8A978C] text-[11px]">표준 기준</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className={`font-bold text-[11px] ${statusColorClass(duty.status)}`}>
                        {duty.statusLabel}
                      </div>
                      <div className="font-mono tabular-nums text-[11px] text-[#5A665C] mt-0.5">
                        {duty.score}/20점
                      </div>
                    </td>
                    {onPinDuty && (
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        {duty.status !== 'pass' ? (
                          <button
                            type="button"
                            disabled={pinned || Boolean(pinningDutyKey)}
                            onClick={() => onPinDuty(duty)}
                            className={`inline-flex items-center gap-1 text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                              pinned
                                ? 'text-[#3F6212] cursor-default'
                                : 'text-[#4D7C0F] hover:text-[#132118] disabled:opacity-50'
                            }`}
                          >
                            {pinned ? (
                              <>
                                <Check className="w-3 h-3" />
                                <span>등록됨</span>
                              </>
                            ) : (
                              <>
                                <Plus className="w-3 h-3" />
                                <span>{pinning ? '등록 중' : '미션'}</span>
                              </>
                            )}
                          </button>
                        ) : (
                          <span className="text-[11px] text-[#C8D0BF]">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

interface CumulativeRoleMasteryCardProps {
  mastery: MemberRoleMasterySummary;
  selectedRole: Role;
  onSelectRole: (role: Role) => void;
}

export const CumulativeRoleMasteryCard: React.FC<CumulativeRoleMasteryCardProps> = ({
  mastery,
  selectedRole,
  onSelectRole,
}) => {
  return (
    <section className="rp-card overflow-hidden">
      {/* Header */}
      <div className="p-5 sm:px-6 border-b border-[#E1E5DC] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-bold text-[#3F6212] bg-[#ECFCCB] px-2.5 py-0.5 rounded-full">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>2계층 역할 누적 숙련도 (기본 60 + 특화 40)</span>
            </span>
            <span className="text-[#121A14] font-semibold">
              {ROLE_LABELS[mastery.role]} ({mastery.roleTitle})
            </span>
            <span className="text-[#C8D0BF]" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[#5A665C]">
              {mastery.games}경기 집계
              {mastery.enemyComparedGames > 0
                ? ` (맞라이너 대조 ${mastery.enemyComparedGames}경기)`
                : ''}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`font-mono tabular-nums text-2xl font-extrabold ${scoreColorClass(mastery.avgScore)}`}
            >
              {mastery.avgScore}점
            </span>
            <span className="font-mono text-sm font-bold px-2.5 py-0.5 rounded-full bg-[#132118] text-[#84CC16]">
              {mastery.grade}등급
            </span>
            {mastery.avgCoreScore !== undefined && mastery.avgArchetypeScore !== undefined && (
              <span className="text-xs font-mono tabular-nums px-2.5 py-0.5 rounded-full bg-[#F7F8F5] border border-[#E1E5DC] text-[#121A14] font-semibold">
                기본 {mastery.avgCoreScore}/60 · 특화 {mastery.avgArchetypeScore}/40
              </span>
            )}
            {mastery.guardrailCapCount !== undefined && mastery.guardrailCapCount > 0 && (
              <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-[#FEF9C3] border border-[#FDE047] text-[#A16207]">
                ⚠ Guardrail(B 상한) {mastery.guardrailCapCount}/{mastery.games}경기
              </span>
            )}
          </div>

          <p className="text-xs text-[#5A665C]">
            가장 탄탄한 의무{' '}
            <span className="text-[#3F6212] font-bold">
              {mastery.strongestDuty.label}
            </span>
            {' · '}
            최우선 보완 의무{' '}
            <span className="text-[#BE123C] font-bold">
              {mastery.weakestDuty.label}
            </span>
          </p>

          {/* Archetype Breakdown Pills */}
          {mastery.archetypeBreakdown && mastery.archetypeBreakdown.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {mastery.archetypeBreakdown.map((arch) => (
                <span
                  key={arch.archetypeId}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F7F8F5] border border-[#E1E5DC] text-[11px] text-[#121A14]"
                >
                  <span className="font-bold">{arch.label}</span>
                  <span className="font-mono tabular-nums text-[#5A665C]">{arch.games}판</span>
                  <span className={`font-mono font-extrabold tabular-nums ${scoreColorClass(arch.avgScore)}`}>
                    {arch.avgScore}점({arch.grade})
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Role Switcher when member played multiple positions */}
        {mastery.availableRoles.length > 1 && (
          <div className="flex items-center gap-1 p-1 bg-[#F2F4F0] border border-[#E1E5DC] rounded-full self-start shrink-0">
            {mastery.availableRoles.map((r) => {
              const active = r.role === selectedRole;
              return (
                <button
                  key={r.role}
                  type="button"
                  onClick={() => onSelectRole(r.role)}
                  className={`px-3 py-1 text-xs font-semibold rounded-full transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#132118] text-[#F7FAF7]'
                      : 'text-[#5A665C] hover:text-[#121A14]'
                  }`}
                >
                  {ROLE_LABELS[r.role]} <span className="font-mono tabular-nums">{r.games}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 2-Layer Cumulative Role Duty Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#E1E5DC] bg-[#F7F8F5] text-[11px] text-[#5A665C]">
              <th className="py-2.5 px-5 font-semibold">2계층 역할 항목</th>
              <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">내 평균</th>
              <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">표준 목표</th>
              <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                상대 맞라이너 평균
              </th>
              <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">표준 충족률</th>
              <th className="py-2.5 px-5 font-semibold text-right whitespace-nowrap">누적 판정</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E1E5DC]">
            {mastery.duties.map((d) => {
              const isNegDiff = d.avgDiffDisplay?.startsWith('-');
              const isPosDiff = d.avgDiffDisplay?.startsWith('+');
              const isLowerBetter =
                d.key.includes('deaths') ||
                d.key.includes('isolated') ||
                d.key.includes('costly') ||
                d.key.includes('preobj') ||
                d.key.includes('risk');
              const diffGood = isLowerBetter ? isNegDiff : isPosDiff;
              const diffBad = isLowerBetter ? isPosDiff : isNegDiff;

              return (
                <tr key={d.key} className="hover:bg-[#F7F8F5] transition-colors align-top">
                  <td className="py-3 px-5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {d.tier && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold whitespace-nowrap ${
                            d.tier === 'core'
                              ? 'bg-[#132118] text-[#84CC16]'
                              : 'bg-[#ECFCCB] text-[#3F6212]'
                          }`}
                        >
                          {d.tier === 'core' ? '기본 의무' : '아키타입 특화'}
                        </span>
                      )}
                      <p className="font-bold text-[#121A14]">{d.label}</p>
                      {d.sampleGames !== undefined && d.sampleGames < mastery.games && (
                        <span className="text-[10px] font-mono text-[#8A978C]">
                          ({d.sampleGames}판)
                        </span>
                      )}
                    </div>
                    {d.status !== 'pass' && (
                      <p className="text-[11px] text-[#5A665C] mt-0.5 leading-relaxed">
                        {d.coachingHint}
                      </p>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-[#121A14] whitespace-nowrap">
                    {d.avgMyDisplay}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#5A665C] whitespace-nowrap">
                    {d.standardDisplay}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    {d.avgEnemyDisplay ? (
                      <div className="space-y-0.5">
                        <div className="text-[#121A14] font-medium">{d.avgEnemyDisplay}</div>
                        <div className="text-[11px]">
                          {d.avgDiffDisplay && (
                            <span
                              className={
                                diffGood
                                  ? 'text-[#3F6212] font-bold'
                                  : diffBad
                                    ? 'text-[#BE123C] font-bold'
                                    : 'text-[#5A665C]'
                              }
                            >
                              {d.avgDiffDisplay}
                            </span>
                          )}
                          {d.enemyWinRate !== null && (
                            <span className="text-[#5A665C]"> · 우위 {d.enemyWinRate}%</span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <span className="text-[#8A978C] text-[11px]">표준 기준</span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    <span
                      className={
                        d.standardPassRate >= 65
                          ? 'text-[#3F6212] font-bold'
                          : d.standardPassRate >= 40
                            ? 'text-[#B45309] font-bold'
                            : 'text-[#BE123C] font-bold'
                      }
                    >
                      {d.standardPassRate}%
                    </span>
                  </td>
                  <td className="py-3 px-5 text-right whitespace-nowrap">
                    <div className={`text-[11px] font-bold ${statusColorClass(d.status)}`}>
                      {d.statusLabel}
                    </div>
                    <div className="font-mono tabular-nums text-[11px] text-[#5A665C] mt-0.5">
                      평균 {d.avgScore}/20
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
};
