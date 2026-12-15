import { Layers, ShieldAlert } from 'lucide-react';
import type React from 'react';
import { useMemo } from 'react';
import { KPI_BASELINE_SPEC } from '../../../entities/kpi-diagnosis/index.ts';
import { ArchetypeExplorer } from './ArchetypeExplorer.tsx';

const COMMON_LAYER1_IDS = new Set(['ind_gd_csd_15', 'ind_cspm', 'ind_solo_deaths', 'ind_vspm']);

export const IndividualKpiSection: React.FC = () => {
  const commonSpecs = useMemo(
    () => KPI_BASELINE_SPEC.filter((k) => k.group === 'individual' && COMMON_LAYER1_IDS.has(k.id)),
    []
  );

  return (
    <section id="chapter-individual-kpi" className="rp-card p-5 sm:p-7 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E1E5DC]">
        <div className="space-y-1 max-w-3xl">
          <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#4D7C0F]">
            <Layers className="w-3.5 h-3.5" />
            <span>CHAPTER 01 · INDIVIDUAL TOTAL KPI (100 PTS)</span>
          </div>
          <h3 className="text-lg sm:text-xl font-extrabold text-[#121A14] tracking-tight">
            1. 개인 토탈 KPI — 내 체급과 포지션 · 챔프 본분 (100점)
          </h3>
          <p className="text-xs text-[#5A665C] leading-relaxed">
            개인 토탈 KPI는 오직{' '}
            <strong className="text-[#121A14]">
              본인이 라인전·성장·생존·챔피언 고유 역할에서 해야 할 몫
            </strong>
            만 측정합니다. 팀 합류나 오브젝트 기여 지표는 02장(팀 기여 축)으로 완전히 분리해 중복
            채점을 차단했습니다.
          </p>
        </div>
        <div className="px-3.5 py-2 rounded-xl bg-[#FEF9C3]/75 border border-[#FDE047] text-xs text-[#854D0E] flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-[#A16207] shrink-0" />
          <span>
            <strong>Guardrail:</strong> 공통·역할 지표 2개↑ 미달 시 최고 <strong>B등급</strong> 상한
          </span>
        </div>
      </div>

      {/* 40 : 30 : 30 Stacked Bar */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
          <span className="font-bold text-[#121A14]">Layer 1 · 롤 공통 최소 (40점)</span>
          <span className="font-bold text-[#3F6212]">Layer 2 · 역할별 핵심 (30점)</span>
          <span className="font-bold text-[#0369A1]">Layer 3 · 챔프 성향별 특화 (30점)</span>
        </div>
        <div className="h-3 w-full rounded-full overflow-hidden flex bg-[#F2F4F0] border border-[#E1E5DC]">
          <div className="bg-[#132118] h-full" style={{ width: '40%' }} />
          <div className="bg-[#84CC16] h-full" style={{ width: '30%' }} />
          <div className="bg-[#0284C7] h-full" style={{ width: '30%' }} />
        </div>
      </div>

      {/* Layer 1: Common Roll Minimum 4 KPIs (40 pts) */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h4 className="text-sm font-extrabold text-[#121A14]">
            Layer 1. 롤 공통 최소 KPI (40점 = 4항목 × 10점)
          </h4>
          <span className="text-xs text-[#5A665C]">
            포지션·챔프와 무관하게 누구나 지켜야 할 최소 마지노선
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {commonSpecs.map((item, idx) => (
            <div
              key={item.id}
              className="p-4 rounded-2xl bg-[#F7F8F5] border border-[#E1E5DC] flex flex-col justify-between gap-2"
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-mono text-[#5A665C]">
                  <span className="font-bold text-[#4D7C0F]">공통 0{idx + 1}</span>
                  <span className="font-bold text-[#121A14]">10점</span>
                </div>
                <div className="text-xs font-extrabold text-[#121A14]">{item.name}</div>
                <div className="text-[11px] font-mono font-bold text-[#3F6212]">
                  {item.baseline}
                </div>
              </div>
              <p className="text-[11px] text-[#5A665C] leading-relaxed pt-2 border-t border-[#E1E5DC]">
                {item.flexibilityNote}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Layer 2 + Layer 3 Interactive Explorer (Role 30 + Archetype 30) */}
      <ArchetypeExplorer />
    </section>
  );
};
