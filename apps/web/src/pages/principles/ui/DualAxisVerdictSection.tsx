import { RotateCcw, Target } from 'lucide-react';
import type React from 'react';
import { useMemo, useState } from 'react';
import {
  classifyDualAxis70,
  DUAL_AXIS_PATTERNS_SPEC,
  type DualAxisPatternId,
  scoreToBand,
} from '../../../entities/kpi-diagnosis/index.ts';

const GRADE_BANDS = [
  { grade: 'S', range: '90 ~ 100', label: '최상', tone: 'text-[#3F6212]' },
  { grade: 'A', range: '80 ~ 89', label: '안정', tone: 'text-[#4D7C0F]' },
  { grade: 'B', range: '70 ~ 79', label: '양호', tone: 'text-[#0369A1]' },
  { grade: 'C', range: '55 ~ 69', label: '보완 필요', tone: 'text-[#A16207]' },
  { grade: 'D', range: '0 ~ 54', label: '집중 교정', tone: 'text-[#BE123C]' },
];

const PATTERN_ACCENT_TONE: Record<DualAxisPatternId, string> = {
  ideal_sync: 'text-[#3F6212]',
  solo_play: 'text-[#0369A1]',
  over_sacrifice: 'text-[#A16207]',
  both_low: 'text-[#BE123C]',
};

const PATTERN_SIM_PRESET: Record<DualAxisPatternId, { ind: number; contrib: number }> = {
  ideal_sync: { ind: 86, contrib: 84 },
  solo_play: { ind: 84, contrib: 56 },
  over_sacrifice: { ind: 56, contrib: 82 },
  both_low: { ind: 50, contrib: 48 },
};

export const DualAxisVerdictSection: React.FC = () => {
  const [selectedPatternId, setSelectedPatternId] = useState<DualAxisPatternId>('solo_play');
  const [simIndScore, setSimIndScore] = useState(82);
  const [simContribScore, setSimContribScore] = useState(58);

  const simVerdict = useMemo(() => {
    const indBand = scoreToBand(simIndScore);
    const contribBand = scoreToBand(simContribScore);
    const gap = simIndScore - simContribScore;
    const patternId: DualAxisPatternId = classifyDualAxis70(simIndScore, simContribScore);
    const pattern =
      DUAL_AXIS_PATTERNS_SPEC.find((p) => p.id === patternId) ?? DUAL_AXIS_PATTERNS_SPEC[0];

    return { indBand, contribBand, gap, pattern };
  }, [simIndScore, simContribScore]);

  const selectedPattern = useMemo(
    () =>
      DUAL_AXIS_PATTERNS_SPEC.find((p) => p.id === selectedPatternId) ?? DUAL_AXIS_PATTERNS_SPEC[0],
    [selectedPatternId]
  );

  const handleSelectPattern = (patternId: DualAxisPatternId) => {
    setSelectedPatternId(patternId);
    const preset = PATTERN_SIM_PRESET[patternId];
    setSimIndScore(preset.ind);
    setSimContribScore(preset.contrib);
  };

  return (
    <section id="chapter-dual-verdict" className="rp-card p-5 sm:p-7 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E1E5DC]">
        <div className="space-y-1 max-w-3xl">
          <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#4D7C0F]">
            <Target className="w-3.5 h-3.5" />
            <span>CHAPTER 03 · DUAL-AXIS VERDICT &amp; SIMULATOR</span>
          </div>
          <h3 className="text-lg sm:text-xl font-extrabold text-[#121A14] tracking-tight">
            3. 종합 점수 · 상태 판독 공식 (단일 4사분면)
          </h3>
          <p className="text-xs text-[#5A665C] leading-relaxed">
            개인 토탈 KPI와 팀(기여) KPI는 평균 내지 않고{' '}
            <strong className="text-[#121A14]">두 점수의 쌍</strong>으로 판독합니다. 실제 대시보드와
            멤버 페이지에서는 이 결론 판정이 항상 화면 최상단에 먼저 표시됩니다.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setSimIndScore(82);
            setSimContribScore(58);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-[#F7F8F5] hover:bg-[#ECFCCB] border border-[#E1E5DC] text-[#121A14] cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#5A665C]" />
          <span>시뮬레이터 초기화</span>
        </button>
      </div>

      {/* 100-Point Grade Scale Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {GRADE_BANDS.map((b) => (
          <div
            key={b.grade}
            className="p-3 rounded-2xl bg-[#F7F8F5] border border-[#E1E5DC] flex items-center justify-between gap-2 font-mono tabular-nums"
          >
            <div>
              <div className={`text-base font-extrabold ${b.tone}`}>{b.grade}</div>
              <div className="text-[11px] text-[#5A665C]">{b.range}점</div>
            </div>
            <span className="text-xs font-sans font-bold text-[#121A14]">{b.label}</span>
          </div>
        ))}
      </div>

      {/* Interactive 4-Quadrant Selector (7 cols) + Live Dual-Axis Simulator (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {DUAL_AXIS_PATTERNS_SPEC.map((p) => {
              const active = selectedPatternId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectPattern(p.id)}
                  className={`text-left p-4 rounded-2xl border transition-colors cursor-pointer space-y-1.5 ${
                    active
                      ? 'bg-[#ECFCCB]/50 border-[#84CC16]'
                      : 'bg-[#F7F8F5] border-[#E1E5DC] hover:border-[#C8D0BF]'
                  }`}
                >
                  <div className={`text-[11px] font-mono font-bold ${PATTERN_ACCENT_TONE[p.id]}`}>
                    {p.axisTag}
                  </div>
                  <div className="text-xs font-extrabold text-[#121A14]">{p.title}</div>
                  <p className="text-[11px] text-[#2B372E] leading-relaxed">{p.summary}</p>
                </button>
              );
            })}
          </div>

          {selectedPattern && (
            <div className="p-4 rounded-2xl bg-[#FAFBF9] border border-[#E1E5DC] space-y-1 text-xs">
              <div className="font-bold text-[#3F6212]">
                선택 시나리오 처방 ({selectedPattern.title})
              </div>
              <p className="text-[#2B372E] leading-relaxed">{selectedPattern.actionGuide}</p>
            </div>
          )}
        </div>

        {/* Right: Deep Forest Ink Live Dual-Axis Simulator */}
        <div className="lg:col-span-5 rp-anchor p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-2.5 border-b border-[#2A4534]">
              <span className="font-mono text-xs font-bold text-[#84CC16]">
                LIVE DUAL-AXIS SIMULATOR
              </span>
              <span className="text-[11px] text-[#A3B8A9]">슬라이더로 직접 판독 확인</span>
            </div>

            <div className="grid grid-cols-2 gap-3 font-mono tabular-nums">
              <div className="rp-anchor-sub p-3 space-y-0.5">
                <span className="text-[10px] text-[#A3B8A9] block">개인 토탈 KPI</span>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-extrabold text-[#84CC16]">
                    {simVerdict.indBand.score}
                  </span>
                  <span className="text-xs font-bold text-[#D9F99D]">
                    {simVerdict.indBand.grade} · {simVerdict.indBand.statusLabel}
                  </span>
                </div>
              </div>
              <div className="rp-anchor-sub p-3 space-y-0.5">
                <span className="text-[10px] text-[#A3B8A9] block">팀 · 본인 팀 기여 KPI</span>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-extrabold text-[#F7FAF7]">
                    {simVerdict.contribBand.score}
                  </span>
                  <span className="text-xs font-bold text-[#A3B8A9]">
                    {simVerdict.contribBand.grade} · {simVerdict.contribBand.statusLabel}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-[#F7FAF7] font-medium">
                    축 A. 개인 토탈 KPI (공통+역할+성향)
                  </span>
                  <span className="font-mono font-bold text-[#84CC16] tabular-nums">
                    {simIndScore}점
                  </span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={100}
                  step={2}
                  value={simIndScore}
                  onChange={(e) => setSimIndScore(Number(e.target.value))}
                  className="w-full accent-[#84CC16] cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-[#F7FAF7] font-medium">축 B. 팀 · 본인 팀 기여 KPI</span>
                  <span className="font-mono font-bold text-[#F7FAF7] tabular-nums">
                    {simContribScore}점
                  </span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={100}
                  step={2}
                  value={simContribScore}
                  onChange={(e) => setSimContribScore(Number(e.target.value))}
                  className="w-full accent-[#84CC16] cursor-pointer"
                />
              </div>
            </div>
          </div>

          {simVerdict.pattern && (
            <div className="rp-anchor-sub p-3.5 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                <span className="font-bold text-[#84CC16]">판정: {simVerdict.pattern.title}</span>
                <span className="text-[#A3B8A9]">
                  괴리 {simVerdict.gap >= 0 ? '+' : ''}
                  {simVerdict.gap}점
                </span>
              </div>
              <p className="text-xs text-[#D9E5DC] leading-relaxed">
                {simVerdict.pattern.actionGuide}
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
