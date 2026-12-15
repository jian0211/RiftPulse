import { CheckCircle2 } from 'lucide-react';
import type React from 'react';
import { COMPETENCY_BLUEPRINTS } from '../../../entities/kpi-diagnosis/index.ts';

export const ActionMapSection: React.FC = () => {
  return (
    <section id="chapter-action-map" className="rp-card p-5 sm:p-7 space-y-6">
      <div className="space-y-1 pb-4 border-b border-[#E1E5DC]">
        <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#4D7C0F]">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>CHAPTER 04 · ACTION SPEC &amp; PAGE APPLICATION MAP</span>
        </div>
        <h3 className="text-lg sm:text-xl font-extrabold text-[#121A14] tracking-tight">
          4. 개선안 생성 규격 &amp; 전 페이지 적용 구조
        </h3>
        <p className="text-xs text-[#5A665C] leading-relaxed">
          모든 분석 화면은{' '}
          <strong className="text-[#121A14]">
            ① 종합 점수·상태 결론 → ② 세부 지표 차트 → ③ Top 3 개선안([상황 · 기존 문제 · 개선
            행동])
          </strong>{' '}
          순서로 통일됩니다.
        </p>
      </div>

      {/* 5 Competencies Diagnostic Tags */}
      <div className="space-y-2.5">
        <h4 className="text-sm font-extrabold text-[#121A14]">
          핵심 5대 역량 체크리스트 (개선안 분류 태그)
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5">
          {COMPETENCY_BLUEPRINTS.map((comp) => (
            <div
              key={comp.id}
              className="p-3.5 rounded-2xl bg-[#F7F8F5] border border-[#E1E5DC] space-y-1.5"
            >
              <div className="font-mono text-[11px] font-bold text-[#4D7C0F]">0{comp.order}</div>
              <div className="text-xs font-extrabold text-[#121A14]">{comp.title}</div>
              <p className="text-[11px] text-[#5A665C] leading-relaxed">{comp.checkQuestion}</p>
            </div>
          ))}
        </div>
      </div>

      {/* 3-Page Application Map */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
        <div className="p-4 rounded-2xl bg-[#FAFBF9] border border-[#E1E5DC] space-y-2">
          <div className="text-[11px] font-mono font-bold text-[#4D7C0F]">
            PAGE 01 · 멤버 개인 페이지
          </div>
          <div className="text-sm font-extrabold text-[#121A14]">
            개인 토탈 KPI × 본인 팀 기여 KPI
          </div>
          <p className="text-xs text-[#5A665C] leading-relaxed">
            남의 성적(팀운)을 제외하고 내 3계층 개인 점수(100)와 내 팀 기여 점수(100)를 나란히
            진단해 개인플레이 여부를 판별하고, Top 3 개선안을 내 성장 미션으로 바로 등록합니다.
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-[#FAFBF9] border border-[#E1E5DC] space-y-2">
          <div className="text-[11px] font-mono font-bold text-[#4D7C0F]">
            PAGE 02 · 홈 대시보드
          </div>
          <div className="text-sm font-extrabold text-[#121A14]">팀 운영 KPI 5종 × 6인 교차 맵</div>
          <p className="text-xs text-[#5A665C] leading-relaxed">
            팀 종합 점수(100)와 4사분면 교차 맵을 최상단에 배치해 어느 시간대·어느 멤버 구간에서
            운영 턴이 새는지 확인하고, 팀 체크리스트에 즉시 반영합니다.
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-[#FAFBF9] border border-[#E1E5DC] space-y-2">
          <div className="text-[11px] font-mono font-bold text-[#4D7C0F]">
            PAGE 03 · 경기 리플레이 (04 KPI 탭)
          </div>
          <div className="text-sm font-extrabold text-[#121A14]">단판 팀 × 개인 5인 정밀 복기</div>
          <p className="text-xs text-[#5A665C] leading-relaxed">
            방금 끝난 1경기의 팀 100점·개인 100점과 0~14분/14~25분/25분+ 흐름 붕괴 지점을 분리해
            다음 판 즉시 실행할 행동 3가지를 제시합니다.
          </p>
        </div>
      </div>
    </section>
  );
};
