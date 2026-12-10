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
  if (score >= 76) return 'text-emerald-400';
  if (score >= 58) return 'text-[#E6C577]';
  return 'text-rose-400';
}

function statusColorClass(status: RoleDutyStatus): string {
  if (status === 'pass') return 'text-emerald-400';
  if (status === 'warn') return 'text-amber-300';
  return 'text-rose-400';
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
    <div className="bg-[#0D141F] border border-[#1E293B] rounded-md overflow-hidden">
      {/* Summary Header Bar */}
      <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
              <ShieldCheck className="w-3.5 h-3.5 text-[#E6C577] shrink-0" />
              <span>{ROLE_LABELS[scorecard.role]}</span>
            </span>
            {scorecard.archetype && (
              <span
                title={scorecard.archetype.summary}
                className="px-2 py-0.5 text-[11px] font-medium rounded bg-[#192436] border border-[#283548] text-sky-300"
              >
                {scorecard.archetype.shortTag}
              </span>
            )}
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span
              className={`font-mono tabular-nums font-bold ${scoreColorClass(scorecard.totalScore)}`}
            >
              {scorecard.totalScore}점 ({scorecard.grade})
            </span>
            {typeof scorecard.coreScore === 'number' &&
              typeof scorecard.archetypeScore === 'number' && (
                <span className="font-mono tabular-nums text-[11px] text-slate-400">
                  (기본 {scorecard.coreScore}/60 · 특화 {scorecard.archetypeScore}/40)
                </span>
              )}
            {scorecard.gradeCapped && (
              <span
                title={scorecard.gradeCapReason || undefined}
                className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-amber-500/15 border border-amber-500/40 text-amber-300"
              >
                등급 상한 B
              </span>
            )}
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[11px] text-slate-400">
              <span className="text-emerald-400">충족 {scorecard.passCount}</span>
              {' / '}
              <span className="text-amber-300">보완 {scorecard.warnCount}</span>
              {' / '}
              <span className="text-rose-400">미달 {scorecard.failCount}</span>
            </span>
            {scorecard.hasEnemyComparison && (
              <>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-[11px] text-slate-400">
                  vs 상대 {scorecard.enemyChampionName || ROLE_LABELS[scorecard.role]}{' '}
                  <span className="text-emerald-400">{scorecard.enemyWinCount}우위</span>
                  {' / '}
                  <span className="text-rose-400">{scorecard.enemyLoseCount}열세</span>
                </span>
              </>
            )}
          </div>

          {scorecard.gradeCapped && scorecard.gradeCapReason && (
            <p className="text-[11px] text-amber-300/90 mt-1">
              ⚠ {scorecard.gradeCapReason}
            </p>
          )}

          {mode === 'compact' && !open && weakest && (
            <p className="text-[11px] text-slate-400 leading-relaxed truncate">
              {weakest.status === 'pass' ? (
                <span className="text-emerald-400 font-medium">전 항목 기준 충족</span>
              ) : (
                <>
                  <span
                    className={`font-semibold ${statusColorClass(weakest.status)}`}
                  >
                    최우선 보완 · {weakest.label}
                  </span>
                  <span className="text-slate-600"> — </span>
                  <span className="font-mono tabular-nums text-slate-300">
                    {weakest.myDisplay}
                  </span>
                  {weakest.enemyDisplay ? (
                    <span className="font-mono tabular-nums text-slate-400">
                      {' '}
                      (상대 {weakest.enemyDisplay}
                      {weakest.enemyDiffDisplay ? `, ${weakest.enemyDiffDisplay}` : ''})
                    </span>
                  ) : (
                    <span className="font-mono tabular-nums text-slate-400">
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
            <span className="text-[11px] text-slate-500 hidden sm:inline">
              {scorecard.archetype ? scorecard.archetype.label : scorecard.roleTitle}
            </span>
          )}
          {mode === 'compact' && (
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded bg-[#111926] hover:bg-[#192436] border border-[#1E293B] text-slate-300 hover:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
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
        <div className="border-t border-[#1E293B] overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#1E293B] bg-[#0B111A]/60 text-[11px] text-slate-500">
                <th className="py-2 px-4 font-medium">역할 항목 (기본 60 · 세부 40)</th>
                <th className="py-2 px-3 font-medium text-right whitespace-nowrap">내 수치</th>
                <th className="py-2 px-3 font-medium text-right whitespace-nowrap">표준 목표</th>
                <th className="py-2 px-3 font-medium text-right whitespace-nowrap">
                  상대 {scorecard.enemyChampionName || '맞라이너'}
                </th>
                <th className="py-2 px-4 font-medium text-right whitespace-nowrap">판정 · 점수</th>
                {onPinDuty && (
                  <th className="py-2 px-3 font-medium text-right whitespace-nowrap">미션</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]/70">
              {scorecard.duties.map((duty) => {
                const pinned = isDutyPinned ? isDutyPinned(duty) : false;
                const pinning = pinningDutyKey === duty.key;
                const vsColor =
                  duty.vsEnemy === 'win'
                    ? 'text-emerald-400'
                    : duty.vsEnemy === 'lose'
                      ? 'text-rose-400'
                      : 'text-slate-400';

                return (
                  <tr
                    key={duty.key}
                    className="hover:bg-[#111926]/60 transition-colors align-top"
                  >
                    <td className="py-2.5 px-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {duty.tier && (
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-semibold rounded ${
                              duty.tier === 'core'
                                ? 'bg-[#192436] text-[#E6C577] border border-[#C89B3C]/30'
                                : 'bg-sky-500/10 text-sky-300 border border-sky-500/30'
                            }`}
                          >
                            {duty.tier === 'core' ? '기본 의무' : '세부 역할'}
                          </span>
                        )}
                        <p className="font-semibold text-slate-200">{duty.label}</p>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                        {duty.status === 'pass' ? duty.shortDesc : duty.coachingHint}
                      </p>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-100 whitespace-nowrap">
                      {duty.myDisplay}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-400 whitespace-nowrap">
                      {duty.standardDisplay}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {duty.enemyDisplay ? (
                        <div className="space-y-0.5">
                          <div className="text-slate-300">{duty.enemyDisplay}</div>
                          {duty.enemyDiffDisplay && (
                            <div className={`text-[11px] font-semibold ${vsColor}`}>
                              {duty.enemyDiffDisplay}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-600 text-[11px]">표준 기준</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className={`font-semibold text-[11px] ${statusColorClass(duty.status)}`}>
                        {duty.statusLabel}
                      </div>
                      <div className="font-mono tabular-nums text-[11px] text-slate-500 mt-0.5">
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
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                              pinned
                                ? 'text-emerald-400 cursor-default'
                                : 'text-[#E6C577] hover:text-amber-200 disabled:opacity-50'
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
                          <span className="text-[11px] text-slate-600">—</span>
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
    <section className="bg-[#111926] border border-[#1E293B] rounded-lg overflow-hidden">
      {/* Header */}
      <div className="p-5 sm:px-6 border-b border-[#1E293B] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#E6C577]">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>포지션 필수 기준 누적 숙련도</span>
            </span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="text-slate-300 font-medium">
              {ROLE_LABELS[mastery.role]} ({mastery.roleTitle})
            </span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-400">
              {mastery.games}경기 집계
              {mastery.enemyComparedGames > 0
                ? ` (상대 맞라이너 대조 ${mastery.enemyComparedGames}경기)`
                : ''}
            </span>
          </div>
          <div className="flex flex-wrap items-baseline gap-3">
            <span
              className={`font-mono tabular-nums text-2xl font-bold ${scoreColorClass(mastery.avgScore)}`}
            >
              {mastery.avgScore}점
            </span>
            <span className="font-mono text-sm font-semibold text-slate-200">
              {mastery.grade}등급
            </span>
            <span className="text-xs text-slate-400">
              가장 탄탄한 의무{' '}
              <span className="text-emerald-400 font-semibold">
                {mastery.strongestDuty.label}
              </span>
              {' · '}
              최우선 보완 의무{' '}
              <span className="text-rose-400 font-semibold">
                {mastery.weakestDuty.label}
              </span>
            </span>
          </div>
        </div>

        {/* Role Switcher when member played multiple positions */}
        {mastery.availableRoles.length > 1 && (
          <div className="flex items-center gap-1 p-1 bg-[#0D141F] border border-[#1E293B] rounded-md self-start shrink-0">
            {mastery.availableRoles.map((r) => {
              const active = r.role === selectedRole;
              return (
                <button
                  key={r.role}
                  type="button"
                  onClick={() => onSelectRole(r.role)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#192436] text-[#E6C577]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {ROLE_LABELS[r.role]} <span className="font-mono tabular-nums">{r.games}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 5-Row Cumulative Role Duty Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#1E293B] bg-[#0D141F] text-[11px] text-slate-500">
              <th className="py-2.5 px-5 font-medium">포지션 필수 항목</th>
              <th className="py-2.5 px-3 font-medium text-right whitespace-nowrap">내 평균</th>
              <th className="py-2.5 px-3 font-medium text-right whitespace-nowrap">표준 목표</th>
              <th className="py-2.5 px-3 font-medium text-right whitespace-nowrap">
                상대 맞라이너 평균
              </th>
              <th className="py-2.5 px-3 font-medium text-right whitespace-nowrap">표준 충족률</th>
              <th className="py-2.5 px-5 font-medium text-right whitespace-nowrap">누적 판정</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1E293B]/70">
            {mastery.duties.map((d) => {
              const isNegDiff = d.avgDiffDisplay?.startsWith('-');
              const isPosDiff = d.avgDiffDisplay?.startsWith('+');
              const isLowerBetter =
                d.key.includes('deaths') || d.key.includes('surv') || d.key.includes('preobj');
              const diffGood = isLowerBetter ? isNegDiff : isPosDiff;
              const diffBad = isLowerBetter ? isPosDiff : isNegDiff;

              return (
                <tr key={d.key} className="hover:bg-[#0D141F]/60 transition-colors align-top">
                  <td className="py-3 px-5">
                    <p className="font-semibold text-slate-100">{d.label}</p>
                    {d.status !== 'pass' && (
                      <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                        {d.coachingHint}
                      </p>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-100 whitespace-nowrap">
                    {d.avgMyDisplay}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-400 whitespace-nowrap">
                    {d.standardDisplay}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    {d.avgEnemyDisplay ? (
                      <div className="space-y-0.5">
                        <div className="text-slate-300">{d.avgEnemyDisplay}</div>
                        <div className="text-[11px]">
                          {d.avgDiffDisplay && (
                            <span
                              className={
                                diffGood
                                  ? 'text-emerald-400 font-semibold'
                                  : diffBad
                                    ? 'text-rose-400 font-semibold'
                                    : 'text-slate-400'
                              }
                            >
                              {d.avgDiffDisplay}
                            </span>
                          )}
                          {d.enemyWinRate !== null && (
                            <span className="text-slate-500"> · 우위 {d.enemyWinRate}%</span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-600 text-[11px]">표준 기준</span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    <span
                      className={
                        d.standardPassRate >= 65
                          ? 'text-emerald-400 font-semibold'
                          : d.standardPassRate >= 40
                            ? 'text-amber-300 font-semibold'
                            : 'text-rose-400 font-semibold'
                      }
                    >
                      {d.standardPassRate}%
                    </span>
                  </td>
                  <td className="py-3 px-5 text-right whitespace-nowrap">
                    <div className={`text-[11px] font-semibold ${statusColorClass(d.status)}`}>
                      {d.statusLabel}
                    </div>
                    <div className="font-mono tabular-nums text-[11px] text-slate-500 mt-0.5">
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
