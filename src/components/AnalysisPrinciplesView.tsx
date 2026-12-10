import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Compass,
  Layers,
  ShieldAlert,
  Target,
} from 'lucide-react';
import {
  ARCHETYPE_CATALOG,
  ROLE_CORE_DUTY_SUMMARY,
} from '../lib/championArchetypes';
import { computeTeamPillarEvidence } from '../lib/winPillars';
import {
  AnalyzedMatch,
  Role,
  ROLE_LABELS,
  ROLES,
} from '../types/analytics';

interface AnalysisPrinciplesViewProps {
  matches: AnalyzedMatch[];
  onGoToLatestMatch?: () => void;
}

const EXCLUDED_METRICS = [
  {
    name: '오브젝트 60초 전 와드 단순 개수',
    reason:
      '3~5분 전에 미리 박아둔 제어와드를 놓치고, 실제 우리 팀 전적에서도 와드 개수보다 "오브젝트 직전 안 잘리고 먼저 인원이 모이는 것"이 승패를 압도적으로 갈랐습니다.',
  },
  {
    name: '골드 미사용 시간 (Gold Hoard)',
    reason:
      '이기는 판에서 킬을 많이 먹고 오래 살아남아 귀환이 늦어지면 오히려 수치가 높게 나오는 역전 현상이 있어 패널티 지표로 부적합합니다.',
  },
  {
    name: '단순 제어와드 구매 수 · 퍼스트블러드',
    reason:
      '실제 팀 전적에서 패배한 판의 제어와드 구매 수와 퍼블 관여율이 오히려 더 높아, 단독 승패 판단 기준으로 쓰면 오해를 유발합니다.',
  },
];

export const AnalysisPrinciplesView: React.FC<AnalysisPrinciplesViewProps> = ({
  matches,
  onGoToLatestMatch,
}) => {
  const [selectedRole, setSelectedRole] = useState<Role>('SUP');

  const pillarEvidence = useMemo(
    () => computeTeamPillarEvidence(matches),
    [matches]
  );

  const roleArchetypes = useMemo(
    () =>
      Object.values(ARCHETYPE_CATALOG).filter((a) => a.role === selectedRole),
    [selectedRole]
  );

  const wins = matches.filter((m) => m.win).length;
  const losses = matches.length - wins;
  const winRate = matches.length > 0 ? Math.round((wins / matches.length) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Header Intro Banner */}
      <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#E6C577]">
              <BookOpen className="w-4 h-4" />
              <span>RiftPulse 공식 분석 원칙 · v1</span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-50 leading-snug">
              감이나 KDA가 아니라, 우리 팀 실제 승패를 가른 기준으로 복기합니다
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              모든 대시보드 지표는 두 가지 질문에 답하기 위해 설계되었습니다.{' '}
              <strong className="text-slate-200">
                ① 팀이 왜 이겼고 졌는가 (승리 기준 4대 기둥)
              </strong>
              와{' '}
              <strong className="text-slate-200">
                ② 각자가 픽한 챔피언의 역할을 다했는가 (2계층 역할 평가)
              </strong>
              입니다.
            </p>
          </div>
          {onGoToLatestMatch && (
            <button
              type="button"
              onClick={onGoToLatestMatch}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-[#192436] hover:bg-[#223149] border border-[#2C3E57] text-[#E6C577] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>최근 1경기 리포트 보기</span>
            </button>
          )}
        </div>

        <div className="pt-2 border-t border-[#1E293B] flex flex-wrap items-center gap-4 text-xs text-slate-400 font-mono tabular-nums">
          <span>
            실측 표본{' '}
            <strong className="text-slate-200">{matches.length}경기</strong>
          </span>
          <span className="text-slate-600">·</span>
          <span>
            전적{' '}
            <strong className="text-emerald-400">{wins}승</strong>{' '}
            <strong className="text-rose-400">{losses}패</strong> ({winRate}%)
          </span>
          <span className="text-slate-600">·</span>
          <span>아래 승률 격차는 현재 필터된 우리 팀 경기에서 실시간 계산됩니다</span>
        </div>
      </section>

      {/* Section 1: Team Win Condition — 4 Pillars */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Target className="w-4 h-4 text-[#E6C577]" />
          <h3 className="text-sm sm:text-base font-bold text-slate-100">
            1. 팀 승리 기준 — 4대 기둥 (Team Win Pillars)
          </h3>
        </div>
        <p className="text-xs text-slate-400">
          5인 팀 게임의 승패는 결국 아래 4단계에서 결정됩니다. 최근 1경기 리포트 상단에서 이 4가지 충족 여부를 5초 안에 확인할 수 있습니다.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {pillarEvidence.map((p) => (
            <div
              key={p.id}
              className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#192436] border border-[#C89B3C]/40 text-xs font-mono font-bold text-[#E6C577]">
                      {p.order}
                    </span>
                    <div>
                      <h4 className="text-sm font-bold text-slate-100">{p.title}</h4>
                      <p className="text-[11px] text-slate-500">{p.phaseLabel}</p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 text-[11px] font-mono font-semibold rounded bg-[#0D141F] border border-[#283548] text-[#E6C577]">
                    목표 {p.targetDisplay}
                  </span>
                </div>

                <p className="text-xs font-semibold text-slate-200">{p.question}</p>
                <p className="text-xs text-slate-400 leading-relaxed">{p.whyItMatters}</p>
              </div>

              {/* Real DB Win vs Loss Proof Box */}
              <div className="bg-[#0D141F] border border-[#1E293B] rounded-md p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400 font-medium">
                    핵심 지표 · <strong className="text-slate-200">{p.metricName}</strong>
                  </span>
                  {p.winRateGap !== null && (
                    <span
                      className={`font-mono font-bold ${
                        p.winRateGap >= 20 ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      승률 격차 {p.winRateGap >= 0 ? '+' : ''}
                      {p.winRateGap}%p
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] font-mono tabular-nums">
                  <div className="bg-[#111926] rounded px-2.5 py-1.5 flex items-center justify-between">
                    <span className="text-slate-500">승리 평균</span>
                    <span className="text-emerald-400 font-semibold">{p.winAvgDisplay}</span>
                  </div>
                  <div className="bg-[#111926] rounded px-2.5 py-1.5 flex items-center justify-between">
                    <span className="text-slate-500">패배 평균</span>
                    <span className="text-rose-400 font-semibold">{p.lossAvgDisplay}</span>
                  </div>
                </div>

                {p.metWinRate !== null && p.missWinRate !== null && (
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums pt-1 border-t border-[#1E293B]/80">
                    <span className="text-emerald-400">
                      충족 시 승률 {p.metWinRate}% ({p.metSample})
                    </span>
                    <span className="text-rose-400">
                      미달 시 {p.missWinRate}% ({p.missSample})
                    </span>
                  </div>
                )}

                <p className="text-[11px] text-slate-300 pt-1 border-t border-[#1E293B]/80">
                  <span className="text-[#E6C577] font-semibold">실행 규칙: </span>
                  {p.actionRule}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 2: Individual 2-Layer Role Evaluation */}
      <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 sm:p-6 space-y-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-sky-400" />
            <h3 className="text-sm sm:text-base font-bold text-slate-100">
              2. 개인 수행 기준 — 2계층 역할 평가 (기본 의무 60점 + 세부 역할 40점)
            </h3>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            같은 서포터라도 <strong className="text-slate-200">노틸러스(탱커/이니시)</strong>,{' '}
            <strong className="text-slate-200">룰루(유틸/힐·실드)</strong>,{' '}
            <strong className="text-slate-200">럭스(딜/견제)</strong>의 역할은 완전히 다릅니다.
            RiftPulse는 모든 포지션을 두 계층으로 분리해 공정하게 평가합니다.
          </p>
        </div>

        {/* 3 Core Rules */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="bg-[#0D141F] border border-[#1E293B] rounded-md p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#E6C577]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>① 포지션 공통 기본 의무 (60점)</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              무슨 챔피언을 픽하든 그 포지션이라면 반드시 지켜야 할 최소한의 팀 책임 3가지입니다.
            </p>
          </div>
          <div className="bg-[#0D141F] border border-[#1E293B] rounded-md p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-sky-300">
              <Layers className="w-3.5 h-3.5" />
              <span>② 챔피언 세부 아키타입 (40점)</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              픽한 챔피언의 세부 역할(총 16개 아키타입)에 맞춰 특화 지표 2가지가 자동 적용됩니다.
            </p>
          </div>
          <div className="bg-[#0D141F] border border-amber-500/30 rounded-md p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>③ 왜곡 방지 등급 상한 (Guardrail)</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              기본 의무 3개 중 2개 이상 미달 시, 딜량 등 세부 역할이 만점이어도 최고 등급이{' '}
              <strong className="text-amber-300">B</strong>로 제한됩니다.
            </p>
          </div>
        </div>

        {/* Interactive Role Explorer */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {ROLES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setSelectedRole(r)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  selectedRole === r
                    ? 'bg-[#192436] text-[#E6C577] border border-[#C89B3C]/40'
                    : 'bg-[#0D141F] text-slate-400 hover:text-slate-200 border border-[#1E293B]'
                }`}
              >
                {ROLE_LABELS[r]}
              </button>
            ))}
          </div>

          <div className="bg-[#0D141F] border border-[#1E293B] rounded-lg p-4 space-y-4">
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-[#E6C577]">
                {ROLE_LABELS[selectedRole]} 공통 기본 의무 (60점 · 전 챔피언 필수)
              </p>
              <div className="flex flex-wrap gap-2">
                {ROLE_CORE_DUTY_SUMMARY[selectedRole].map((item) => (
                  <span
                    key={item}
                    className="px-2.5 py-1 text-xs rounded bg-[#111926] border border-[#283548] text-slate-200"
                  >
                    {item}
                  </span>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-[#1E293B]">
              <p className="text-xs font-bold text-sky-300">
                {ROLE_LABELS[selectedRole]} 세부 아키타입별 특화 지표 (40점 · 챔피언별 자동 분기)
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {roleArchetypes.map((arch) => (
                  <div
                    key={arch.id}
                    className="bg-[#111926] border border-[#1E293B] rounded-md p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-100">{arch.label}</span>
                      <span className="px-2 py-0.5 text-[10px] font-medium rounded bg-sky-500/10 border border-sky-500/30 text-sky-300">
                        {arch.shortTag}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">{arch.summary}</p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {arch.keyMetrics.map((m) => (
                        <span
                          key={m}
                          className="px-2 py-0.5 text-[11px] font-mono rounded bg-[#0D141F] border border-[#1E293B] text-slate-300"
                        >
                          + {m}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Why certain metrics were excluded */}
      <section className="bg-[#111926] border border-[#1E293B] rounded-lg p-5 space-y-3">
        <div className="flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-slate-400" />
          <h3 className="text-sm font-bold text-slate-200">
            3. 의도적으로 메인 판정에서 제외한 지표 (노이즈 제거)
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {EXCLUDED_METRICS.map((item) => (
            <div
              key={item.name}
              className="bg-[#0D141F] border border-[#1E293B] rounded-md p-3.5 space-y-1.5"
            >
              <p className="text-xs font-semibold text-slate-200">{item.name}</p>
              <p className="text-[11px] text-slate-400 leading-relaxed">{item.reason}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
