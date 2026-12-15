import { ArrowRight, BookOpen, Compass } from 'lucide-react';
import type React from 'react';
import type { AnalyzedMatch } from '../../../shared/model/index.ts';
import { ActionMapSection } from './ActionMapSection.tsx';
import { DualAxisVerdictSection } from './DualAxisVerdictSection.tsx';
import { IndividualKpiSection } from './IndividualKpiSection.tsx';
import { TeamKpiAndNoiseSection } from './TeamKpiAndNoiseSection.tsx';

export interface AnalysisPrinciplesPageProps {
  matches: AnalyzedMatch[];
  onGoToLatestMatch?: () => void;
  onGoToOverview?: () => void;
}

const CHAPTER_NAV_ITEMS = [
  {
    href: '#chapter-individual-kpi',
    num: '01',
    title: '개인 토탈 KPI (100점)',
    desc: '롤 공통 40 + 역할 30 + 챔프 성향 30',
  },
  {
    href: '#chapter-team-kpi',
    num: '02',
    title: '팀 · 팀 기여 KPI (100점)',
    desc: '팀 운영 5종 + 본인 팀 기여 5종 + 노이즈 필터',
  },
  {
    href: '#chapter-dual-verdict',
    num: '03',
    title: '종합 점수 · 상태 판독',
    desc: 'S~D 등급 공식 · 단일 4사분면 · 라이브 시뮬레이터',
  },
  {
    href: '#chapter-action-map',
    num: '04',
    title: '개선안 규격 · 페이지 맵',
    desc: 'Top 3 실행 지시 구조 · 화면별 적용 범위',
  },
];

export const AnalysisPrinciplesPage: React.FC<AnalysisPrinciplesPageProps> = ({
  matches,
  onGoToLatestMatch,
  onGoToOverview,
}) => {
  const wins = matches.filter((m) => m.win).length;
  const losses = matches.length - wins;
  const winRate = matches.length > 0 ? Math.round((wins / matches.length) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* HEADER CONSTITUTION BRIEFING */}
      <section className="rp-card rp-microgrid p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E1E5DC]">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-[#5A665C]">
              <span className="inline-flex items-center gap-1.5 font-bold text-[#4D7C0F]">
                <BookOpen className="w-3.5 h-3.5" />
                <span>EVALUATION CONSTITUTION</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                실측 표본 <strong className="text-[#121A14]">{matches.length}경기</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="text-[#3F6212]">{wins}승</strong>{' '}
                <strong className="text-[#BE123C]">{losses}패</strong> ({winRate}%)
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#121A14] leading-snug tracking-tight">
              개인 체급(100점)과 팀 턴 환원(100점)을 중복 없이 따로 재고, 나란히 판독합니다
            </h2>
            <p className="text-xs sm:text-sm text-[#5A665C] leading-relaxed">
              이 페이지는 RiftPulse 전 화면에 동일하게 적용되는{' '}
              <strong className="text-[#121A14]">단일 평가 기준서</strong>입니다. 두 축 사이에
              겹치는 지표가 0개이므로, 개인 토탈 KPI와 팀(기여) KPI를 나란히 비교하면{' '}
              <strong className="text-[#121A14]">개인플레이 성향 · 희생형 · 이상적 싱크</strong>를
              착시 없이 구분할 수 있습니다.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onGoToOverview && (
              <button
                type="button"
                onClick={onGoToOverview}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-white hover:bg-[#ECFCCB] border border-[#E1E5DC] text-[#121A14] transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>홈 대시보드 보기</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#4D7C0F]" />
              </button>
            )}
            {onGoToLatestMatch && (
              <button
                type="button"
                onClick={onGoToLatestMatch}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-[#132118] hover:bg-[#1B2F22] text-[#F7FAF7] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5 text-[#84CC16]" />
                <span>경기 리플레이 보기</span>
              </button>
            )}
          </div>
        </div>

        {/* 4-Chapter Quick Navigation Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {CHAPTER_NAV_ITEMS.map((ch) => (
            <a
              key={ch.num}
              href={ch.href}
              className="p-3.5 rounded-2xl bg-white border border-[#E1E5DC] hover:border-[#84CC16] transition-colors space-y-1"
            >
              <div className="flex items-center justify-between text-[11px] font-mono font-bold text-[#4D7C0F]">
                <span>CHAPTER {ch.num}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
              <div className="text-xs font-extrabold text-[#121A14]">{ch.title}</div>
              <p className="text-[11px] text-[#5A665C] leading-snug">{ch.desc}</p>
            </a>
          ))}
        </div>
      </section>

      <IndividualKpiSection />
      <TeamKpiAndNoiseSection matches={matches} />
      <DualAxisVerdictSection />
      <ActionMapSection />
    </div>
  );
};
