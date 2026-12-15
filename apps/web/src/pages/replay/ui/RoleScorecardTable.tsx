import { Check, ChevronDown, ChevronUp, Plus, ShieldCheck } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';
import {
  type PlayerRoleScorecard,
  ROLE_LABELS,
  type RoleDutyCheck,
  type RoleDutyStatus,
} from '../../../shared/model/index.ts';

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

function vsEnemyColorClass(vsEnemy: RoleDutyCheck['vsEnemy']): string {
  if (vsEnemy === 'win') return 'text-[#3F6212]';
  if (vsEnemy === 'lose') return 'text-[#BE123C]';
  return 'text-[#5A665C]';
}

interface RoleScorecardTableProps {
  scorecard: PlayerRoleScorecard;
  mode?: 'compact' | 'expanded';
  onPinDuty?: (duty: RoleDutyCheck) => Promise<void> | void;
  isDutyPinned?: (duty: RoleDutyCheck) => boolean;
  pinningDutyKey?: string | null;
}

const CompactWeakestLine: React.FC<{ weakest: RoleDutyCheck }> = ({ weakest }) => {
  if (weakest.status === 'pass') {
    return (
      <p className="text-[11px] text-[#5A665C] leading-relaxed truncate">
        <span className="text-[#3F6212] font-semibold">전 항목 기준 충족</span>
      </p>
    );
  }
  const diffSuffix = weakest.enemyDiffDisplay ? `, ${weakest.enemyDiffDisplay}` : '';
  return (
    <p className="text-[11px] text-[#5A665C] leading-relaxed truncate">
      <span className={`font-bold ${statusColorClass(weakest.status)}`}>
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
          {diffSuffix})
        </span>
      ) : (
        <span className="font-mono tabular-nums text-[#5A665C]">
          {' '}
          (표준 {weakest.standardDisplay})
        </span>
      )}
    </p>
  );
};

const DutyPinCell: React.FC<{
  duty: RoleDutyCheck;
  onPinDuty: (duty: RoleDutyCheck) => Promise<void> | void;
  pinned: boolean;
  pinning: boolean;
  hasPinInFlight: boolean;
}> = ({ duty, onPinDuty, pinned, pinning, hasPinInFlight }) => {
  if (duty.status === 'pass') {
    return (
      <td className="py-2.5 px-3 text-right whitespace-nowrap">
        <span className="text-[11px] text-[#C8D0BF]">—</span>
      </td>
    );
  }
  const btnCls = pinned
    ? 'text-[#3F6212] cursor-default'
    : 'text-[#4D7C0F] hover:text-[#132118] disabled:opacity-50';
  return (
    <td className="py-2.5 px-3 text-right whitespace-nowrap">
      <button
        type="button"
        disabled={pinned || hasPinInFlight}
        onClick={() => onPinDuty(duty)}
        className={`inline-flex items-center gap-1 text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${btnCls}`}
      >
        {pinned ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
        <span>{pinned ? '등록됨' : pinning ? '등록 중' : '미션'}</span>
      </button>
    </td>
  );
};

const ScorecardDutyRow: React.FC<{
  duty: RoleDutyCheck;
  onPinDuty?: (duty: RoleDutyCheck) => Promise<void> | void;
  pinned: boolean;
  pinning: boolean;
  hasPinInFlight: boolean;
}> = ({ duty, onPinDuty, pinned, pinning, hasPinInFlight }) => {
  const vsColor = vsEnemyColorClass(duty.vsEnemy);
  const tierBadgeCls =
    duty.tier === 'core'
      ? 'bg-[#132118] text-[#84CC16]'
      : 'bg-[#ECFCCB] text-[#3F6212] border border-[#BEF264]';

  return (
    <tr className="hover:bg-[#F7F8F5] transition-colors align-top">
      <td className="py-2.5 px-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {duty.tier && (
            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${tierBadgeCls}`}>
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
              <div className={`text-[11px] font-bold ${vsColor}`}>{duty.enemyDiffDisplay}</div>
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
        <DutyPinCell
          duty={duty}
          onPinDuty={onPinDuty}
          pinned={pinned}
          pinning={pinning}
          hasPinInFlight={hasPinInFlight}
        />
      )}
    </tr>
  );
};

const ScorecardHeaderMeta: React.FC<{ scorecard: PlayerRoleScorecard }> = ({ scorecard }) => {
  const hasTierSplit =
    typeof scorecard.coreScore === 'number' && typeof scorecard.archetypeScore === 'number';
  return (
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
      <span className="text-[#C8D0BF]" aria-hidden="true">
        ·
      </span>
      <span
        className={`font-mono tabular-nums font-extrabold ${scoreColorClass(scorecard.totalScore)}`}
      >
        {scorecard.totalScore}점 ({scorecard.grade})
      </span>
      {hasTierSplit && (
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
      <span className="text-[#C8D0BF]" aria-hidden="true">
        ·
      </span>
      <span className="font-mono tabular-nums text-[11px] text-[#5A665C]">
        <span className="text-[#3F6212] font-semibold">충족 {scorecard.passCount}</span>
        {' / '}
        <span className="text-[#B45309] font-semibold">보완 {scorecard.warnCount}</span>
        {' / '}
        <span className="text-[#BE123C] font-semibold">미달 {scorecard.failCount}</span>
      </span>
      {scorecard.hasEnemyComparison && (
        <>
          <span className="text-[#C8D0BF]" aria-hidden="true">
            ·
          </span>
          <span className="font-mono tabular-nums text-[11px] text-[#5A665C]">
            vs 상대 {scorecard.enemyChampionName || ROLE_LABELS[scorecard.role]}{' '}
            <span className="text-[#3F6212] font-semibold">{scorecard.enemyWinCount}우위</span>
            {' / '}
            <span className="text-[#BE123C] font-semibold">{scorecard.enemyLoseCount}열세</span>
          </span>
        </>
      )}
    </div>
  );
};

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
      <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <ScorecardHeaderMeta scorecard={scorecard} />

          {scorecard.gradeCapped && scorecard.gradeCapReason && (
            <p className="text-[11px] text-[#A16207] font-medium mt-1">
              ⚠ {scorecard.gradeCapReason}
            </p>
          )}

          {mode === 'compact' && !open && weakest && <CompactWeakestLine weakest={weakest} />}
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

      {showTable && (
        <div className="border-t border-[#E1E5DC] overflow-x-auto bg-white">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E1E5DC] bg-[#F7F8F5] text-[11px] text-[#5A665C]">
                <th className="py-2.5 px-4 font-semibold">역할 항목 (기본 60 · 세부 40)</th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">내 수치</th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                  표준 목표
                </th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                  상대 {scorecard.enemyChampionName || '맞라이너'}
                </th>
                <th className="py-2.5 px-4 font-semibold text-right whitespace-nowrap">
                  판정 · 점수
                </th>
                {onPinDuty && (
                  <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">미션</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E1E5DC]">
              {scorecard.duties.map((duty) => (
                <ScorecardDutyRow
                  key={duty.key}
                  duty={duty}
                  onPinDuty={onPinDuty}
                  pinned={isDutyPinned ? isDutyPinned(duty) : false}
                  pinning={pinningDutyKey === duty.key}
                  hasPinInFlight={Boolean(pinningDutyKey)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
