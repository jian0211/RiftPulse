import { AlertTriangle, EyeOff, Users } from 'lucide-react';
import type React from 'react';
import { useMemo } from 'react';
import {
  computeTeamKpiWinEvidence,
  KPI_BASELINE_SPEC,
  PERSONAL_CONTRIB_BASELINE_SPEC,
  type TeamKpiWinEvidence,
} from '../../../entities/kpi-diagnosis/index.ts';
import { EXCLUDED_NOISE_METRICS } from '../../../entities/win-pillar/index.ts';
import type { AnalyzedMatch } from '../../../shared/model/index.ts';

interface TeamKpiAndNoiseSectionProps {
  matches: AnalyzedMatch[];
}

function computeMetShare(ev: TeamKpiWinEvidence | undefined): number | null {
  if (!ev || ev.metWinRate === null || ev.missWinRate === null) {
    return null;
  }
  const ratio = ev.metWinRate / Math.max(1, ev.metWinRate + ev.missWinRate);
  return Math.max(12, Math.min(88, Math.round(ratio * 100)));
}

const TeamKpiEvidenceBar: React.FC<{ ev: TeamKpiWinEvidence | undefined }> = ({ ev }) => {
  if (!ev || (ev.metSample === 0 && ev.missSample === 0)) {
    return null;
  }
  const metShare = computeMetShare(ev);

  return (
    <div className="pt-1.5 space-y-1">
      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
        <span className="text-[#3F6212] font-semibold">
          DB 충족 승률 {ev.metWinRate ?? '-'}% ({ev.metSample}판)
        </span>
        <span className="text-[#BE123C] font-semibold">
          미달 {ev.missWinRate ?? '-'}% ({ev.missSample}판)
        </span>
        {ev.winRateGap !== null && (
          <span
            className={`font-extrabold ${ev.winRateGap >= 0 ? 'text-[#3F6212]' : 'text-[#BE123C]'}`}
          >
            {ev.winRateGap >= 0 ? '+' : ''}
            {ev.winRateGap}%p
          </span>
        )}
      </div>
      {metShare !== null && (
        <div className="h-1.5 w-full rounded-full bg-[#E1E5DC] overflow-hidden flex">
          <div className="bg-[#84CC16] h-full" style={{ width: `${metShare}%` }} />
          <div className="bg-[#FB7185] h-full flex-1" />
        </div>
      )}
    </div>
  );
};

export const TeamKpiAndNoiseSection: React.FC<TeamKpiAndNoiseSectionProps> = ({ matches }) => {
  const teamKpiEvidenceMap = useMemo(() => {
    const list = computeTeamKpiWinEvidence(matches);
    return new Map(list.map((item) => [item.kpiId, item]));
  }, [matches]);

  const teamSpecs = useMemo(() => KPI_BASELINE_SPEC.filter((k) => k.group === 'team'), []);

  return (
    <section id="chapter-team-kpi" className="rp-card p-5 sm:p-7 space-y-6">
      <div className="space-y-1 pb-4 border-b border-[#E1E5DC]">
        <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#4D7C0F]">
          <Users className="w-3.5 h-3.5" />
          <span>CHAPTER 02 · TEAM &amp; CONTRIBUTION KPI (100 PTS)</span>
        </div>
        <h3 className="text-lg sm:text-xl font-extrabold text-[#121A14] tracking-tight">
          2. 팀 KPI &amp; 본인 팀 기여 KPI — 성장을 팀 승리로 환원했는가 (100점)
        </h3>
        <p className="text-xs text-[#5A665C] leading-relaxed">
          홈 대시보드·리플레이에서는{' '}
          <strong className="text-[#121A14]">
            팀 전체 5인 운영 KPI 5종(실제 DB 승률 검증 포함)
          </strong>
          을, 멤버 개인 페이지에서는 남의 성적(팀운)을 배제한{' '}
          <strong className="text-[#121A14]">본인 팀 기여 KPI 5종</strong>을 개인 토탈 KPI와 나란히
          보여줍니다.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Left: Team Macro KPI 5 (with real DB Win-Rate proof absorbed from old 4 Pillars) */}
        <div className="space-y-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <h4 className="text-sm font-extrabold text-[#121A14]">
              A. 팀 운영 KPI 5종 (홈 대시보드 · 리플레이 기준)
            </h4>
            <span className="text-[11px] font-mono text-[#5A665C]">5항목 × 20점 = 100점</span>
          </div>
          <div className="divide-y divide-[#E1E5DC] border border-[#E1E5DC] rounded-2xl bg-white overflow-hidden">
            {teamSpecs.map((item) => (
              <div key={item.id} className="p-3.5 space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#121A14]">{item.name}</span>
                  <span className="text-[11px] font-mono font-bold text-[#3F6212] tabular-nums">
                    {item.baseline}
                  </span>
                </div>
                <p className="text-[11px] text-[#5A665C] leading-relaxed">{item.flexibilityNote}</p>
                <TeamKpiEvidenceBar ev={teamKpiEvidenceMap.get(item.id)} />
              </div>
            ))}
          </div>
        </div>

        {/* Right: Personal Team-Contribution KPI 5 (Member Page Exclusive) */}
        <div className="space-y-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <h4 className="text-sm font-extrabold text-[#121A14]">
              B. 본인 팀 기여 KPI 5종 (멤버 페이지 전용 · 팀운 배제)
            </h4>
            <span className="text-[11px] font-mono text-[#5A665C]">5항목 × 20점 = 100점</span>
          </div>
          <div className="divide-y divide-[#E1E5DC] border border-[#E1E5DC] rounded-2xl bg-white overflow-hidden">
            {PERSONAL_CONTRIB_BASELINE_SPEC.map((item, idx) => (
              <div key={item.id} className="p-3.5 space-y-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#121A14]">
                    <span className="font-mono text-[#4D7C0F] mr-1.5">0{idx + 1}</span>
                    {item.name}
                  </span>
                  <span className="text-[11px] font-mono font-bold text-[#3F6212] tabular-nums">
                    {item.baseline}
                  </span>
                </div>
                <p className="text-[11px] text-[#5A665C] leading-relaxed">{item.whyTeamContrib}</p>
              </div>
            ))}
          </div>
          <div className="p-3.5 rounded-2xl bg-[#ECFCCB]/45 border border-[#BEF264] text-xs text-[#2B372E] leading-relaxed">
            <strong className="text-[#3F6212]">왜 중복이 생기지 않나요?</strong> 01장(개인 토탈)은{' '}
            <strong>내 체급·라인전·챔프 본분</strong>만 재고, 위 5종은{' '}
            <strong>
              오브젝트 직전 생존·교전 합류·팀 시야 제거·분담·포탑/오브젝트 전환·한타 생존
            </strong>
            만 재므로 지표가 단 1개도 겹치지 않습니다.
          </div>
        </div>
      </div>

      {/* Noise Filter (Preserved Unique Asset) */}
      <div className="pt-4 border-t border-[#E1E5DC] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <EyeOff className="w-4 h-4 text-[#E11D48]" />
            <h4 className="text-sm font-extrabold text-[#121A14]">
              메인 판정에서 의도적으로 제외한 노이즈 지표 (3종)
            </h4>
          </div>
          <span className="text-xs text-[#5A665C]">
            착시를 유발하는 지표는 점수 계산에서 제외합니다
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {EXCLUDED_NOISE_METRICS.map((item) => (
            <div
              key={item.id}
              className="p-4 rounded-2xl bg-[#F7F8F5] border border-[#E1E5DC] flex flex-col justify-between gap-2.5"
            >
              <div className="space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-extrabold text-[#121A14] line-through decoration-[#E11D48]/70">
                    {item.name}
                  </p>
                  <AlertTriangle className="w-3.5 h-3.5 text-[#E11D48] shrink-0 mt-0.5" />
                </div>
                <p className="text-[11px] text-[#5A665C] italic">{item.mythBelief}</p>
                <p className="text-xs text-[#2B372E] leading-relaxed pt-1">{item.reason}</p>
              </div>
              <div className="text-[11px] font-bold text-[#3F6212] pt-2 border-t border-[#E1E5DC]">
                대체 기준: {item.replacedByLabel}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
