import { BookOpen, Users } from 'lucide-react';
import type React from 'react';
import type { AvailableRoleSummary } from '../../../entities/kpi-diagnosis/index.ts';
import { type PlayerMatchMetrics, ROLE_LABELS, type Role } from '../../../shared/model/index.ts';

export type LocalHorizon = 'all' | 'recent10' | 'recent5';

const HORIZON_OPTIONS: ReadonlyArray<{ id: LocalHorizon; label: string }> = [
  { id: 'all', label: '시즌 전체' },
  { id: 'recent10', label: '최근 10경기' },
  { id: 'recent5', label: '최근 5경기' },
];

export interface KpiDiagnosisHeaderProps {
  mode: 'overview' | 'individual' | 'match';
  sectionHeading: string;
  targetLabel: string;
  targetRole: Role | null;
  roleFilter: Role | 'ALL';
  availableRoles: AvailableRoleSummary[];
  totalMemberGames: number;
  horizonLabel: string;
  matchCount: number;
  wins: number;
  losses: number;
  localHorizon: LocalHorizon;
  onChangeLocalHorizon: (horizon: LocalHorizon) => void;
  matchParticipants: Array<PlayerMatchMetrics & { memberKey: string }>;
  effectiveMatchFocusScope: string;
  onChangeMatchFocusScope: (scope: string) => void;
  onChangeRoleFilter: (role: Role | 'ALL') => void;
  onGoToPrinciples?: () => void;
}

function formatRoleSuffix(
  targetRole: Role | null,
  roleFilter: Role | 'ALL',
  availableRolesCount: number
): string {
  if (!targetRole) return '';
  if (roleFilter !== 'ALL') {
    return ` (${ROLE_LABELS[roleFilter]} 단독)`;
  }
  if (availableRolesCount > 1) {
    return ` (전체 포지션 · 주 ${ROLE_LABELS[targetRole]})`;
  }
  return ` (${ROLE_LABELS[targetRole]})`;
}

export const KpiDiagnosisHeader: React.FC<KpiDiagnosisHeaderProps> = ({
  mode,
  sectionHeading,
  targetLabel,
  targetRole,
  roleFilter,
  availableRoles,
  totalMemberGames,
  horizonLabel,
  matchCount,
  wins,
  losses,
  localHorizon,
  onChangeLocalHorizon,
  matchParticipants,
  effectiveMatchFocusScope,
  onChangeMatchFocusScope,
  onChangeRoleFilter,
  onGoToPrinciples,
}) => {
  const isIndividual = mode === 'individual';
  const roleSuffix = formatRoleSuffix(targetRole, roleFilter, availableRoles.length);

  return (
    <div className="space-y-3 pb-4 border-b border-[#E1E5DC]">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-[#5A665C]">
            <span className="font-bold text-[#4D7C0F]">
              {isIndividual ? 'DUAL-AXIS PERSONAL KPI' : 'DUAL-AXIS TEAM DIAGNOSIS'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {targetLabel}
              {roleSuffix}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {horizonLabel} ({matchCount}경기 ·{' '}
              <strong className="text-[#3F6212]">{wins}승</strong>{' '}
              <strong className="text-[#BE123C]">{losses}패</strong>)
            </span>
          </div>
          <h3 className="text-base sm:text-lg font-extrabold text-[#121A14] tracking-tight">
            {sectionHeading}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isIndividual && (
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F2F4F0] border border-[#E1E5DC]">
              {HORIZON_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeLocalHorizon(opt.id)}
                  className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    localHorizon === opt.id
                      ? 'bg-[#132118] text-[#84CC16]'
                      : 'text-[#5A665C] hover:text-[#121A14]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {mode === 'match' && matchParticipants.length > 0 && (
            <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F2F4F0] border border-[#E1E5DC]">
              <button
                type="button"
                onClick={() => onChangeMatchFocusScope('TEAM')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  effectiveMatchFocusScope === 'TEAM'
                    ? 'bg-[#132118] text-[#84CC16]'
                    : 'text-[#5A665C] hover:text-[#121A14]'
                }`}
              >
                <Users className="w-3 h-3" />
                <span>팀 전체</span>
              </button>
              {matchParticipants.map((p) => (
                <button
                  key={p.memberKey}
                  type="button"
                  onClick={() => onChangeMatchFocusScope(p.memberKey)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    effectiveMatchFocusScope === p.memberKey
                      ? 'bg-white text-[#121A14] shadow-xs ring-1 ring-[#C8D0BF]'
                      : 'text-[#5A665C] hover:text-[#121A14]'
                  }`}
                >
                  {p.displayName} ({ROLE_LABELS[p.role]})
                </button>
              ))}
            </div>
          )}

          {onGoToPrinciples && (
            <button
              type="button"
              onClick={onGoToPrinciples}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-[#F7F8F5] hover:bg-[#ECFCCB] border border-[#E1E5DC] text-[#121A14] transition-colors whitespace-nowrap cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#4D7C0F]" />
              <span>KPI 기준서 보기</span>
            </button>
          )}
        </div>
      </div>

      {isIndividual && availableRoles.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[#ECEFE8]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-[#5A665C] mr-1">역할군 필터</span>
            <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F2F4F0] border border-[#E1E5DC]">
              <button
                type="button"
                onClick={() => onChangeRoleFilter('ALL')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer font-mono tabular-nums ${
                  roleFilter === 'ALL'
                    ? 'bg-[#132118] text-[#84CC16]'
                    : 'text-[#5A665C] hover:text-[#121A14]'
                }`}
              >
                전체 ({totalMemberGames})
              </button>
              {availableRoles.map((r) => (
                <button
                  key={r.role}
                  type="button"
                  onClick={() => onChangeRoleFilter(r.role)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer font-mono tabular-nums ${
                    roleFilter === r.role
                      ? 'bg-[#132118] text-[#84CC16]'
                      : 'text-[#5A665C] hover:text-[#121A14]'
                  }`}
                >
                  {r.label} ({r.games})
                </button>
              ))}
            </div>
          </div>
          <p className="text-[11px] text-[#5A665C]">
            {roleFilter === 'ALL'
              ? '경기별 실제 포지션 기준 자동 적용 · 역할군 선택 시 해당 포지션 경기만 단독 진단'
              : `${ROLE_LABELS[roleFilter]} 포지션 경기만 필터링해 공통·역할·챔프 성향·팀 기여 KPI 산출`}
          </p>
        </div>
      )}
    </div>
  );
};
