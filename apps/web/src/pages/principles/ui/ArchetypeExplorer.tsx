import { Sparkles } from 'lucide-react';
import type React from 'react';
import { useMemo, useState } from 'react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import {
  ARCHETYPE_CATALOG,
  getArchetypeRadarData,
} from '../../../entities/champion-archetype/index.ts';
import { ROLE_CORE_LAYER2_SPEC } from '../../../entities/kpi-diagnosis/index.ts';
import {
  type ChampionArchetypeId,
  ROLE_LABELS,
  ROLES,
  type Role,
} from '../../../shared/model/index.ts';

export const ArchetypeExplorer: React.FC = () => {
  const [selectedRole, setSelectedRole] = useState<Role>('SUP');
  const [selectedArchetypeId, setSelectedArchetypeId] = useState<ChampionArchetypeId>('sup_tank');

  const roleArchetypes = useMemo(
    () => Object.values(ARCHETYPE_CATALOG).filter((a) => a.role === selectedRole),
    [selectedRole]
  );

  const activeArchetype = useMemo(() => {
    const found = roleArchetypes.find((a) => a.id === selectedArchetypeId);
    return found ?? roleArchetypes[0];
  }, [roleArchetypes, selectedArchetypeId]);

  const archetypeRadarData = useMemo(
    () => getArchetypeRadarData(selectedRole, activeArchetype?.id ?? selectedArchetypeId),
    [selectedRole, activeArchetype, selectedArchetypeId]
  );

  const handleSelectRole = (role: Role) => {
    setSelectedRole(role);
    const first = Object.values(ARCHETYPE_CATALOG).find((a) => a.role === role);
    if (first) setSelectedArchetypeId(first.id);
  };

  return (
    <div className="pt-2 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-sm font-extrabold text-[#121A14]">
          Layer 2 (역할별 30점) + Layer 3 (챔프 성향별 30점) 조합 탐색기
        </h4>
        <span className="text-xs text-[#5A665C]">
          포지션과 챔프 성향을 선택하면 실제 적용되는 60점 세부 기준을 확인할 수 있습니다
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 space-y-4">
          <div className="space-y-2">
            <span className="text-xs font-bold text-[#5A665C]">① 포지션 선택</span>
            <div className="flex flex-wrap gap-1.5">
              {ROLES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => handleSelectRole(r)}
                  className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap ${
                    selectedRole === r
                      ? 'bg-[#132118] text-[#84CC16]'
                      : 'bg-[#F7F8F5] text-[#5A665C] hover:text-[#121A14] border border-[#E1E5DC]'
                  }`}
                >
                  {ROLE_LABELS[r]}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-bold text-[#5A665C]">
              ② 챔프 성향(아키타입) 선택 ({roleArchetypes.length}종)
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
              {roleArchetypes.map((arch) => {
                const isActive = activeArchetype?.id === arch.id;
                return (
                  <button
                    key={arch.id}
                    type="button"
                    onClick={() => setSelectedArchetypeId(arch.id)}
                    className={`text-left rounded-2xl p-3 border transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#ECFCCB]/60 border-[#84CC16]'
                        : 'bg-[#F7F8F5] border-[#E1E5DC] hover:border-[#C8D0BF]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#121A14]">{arch.label}</span>
                      <span className="text-[11px] font-mono font-bold text-[#3F6212]">
                        {arch.shortTag}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#5A665C] mt-1 line-clamp-2">{arch.summary}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-[#FAFBF9] border border-[#E1E5DC] rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-[#E1E5DC]">
            <div>
              <span className="text-[11px] font-mono text-[#5A665C]">
                {ROLE_LABELS[selectedRole]} · {activeArchetype?.label}
              </span>
              <h5 className="text-sm font-extrabold text-[#121A14]">
                실제 적용 세부 기준 (역할 30점 + 챔프 성향 30점)
              </h5>
            </div>
            <span className="font-mono text-xs font-extrabold text-[#4D7C0F] tabular-nums">
              공통 40 + 역할 30 + 성향 30 = 100점
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Layer 2 Role Core (30 pts) */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#3F6212]">
                Layer 2 · {ROLE_LABELS[selectedRole]} 역할 핵심 (30점)
              </p>
              {ROLE_CORE_LAYER2_SPEC[selectedRole].map((item) => (
                <div
                  key={item.label}
                  className="p-3 rounded-xl bg-white border border-[#E1E5DC] space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#121A14]">{item.label}</span>
                    <span className="font-mono text-[11px] font-bold text-[#3F6212]">15점</span>
                  </div>
                  <div className="text-[11px] font-mono font-semibold text-[#4D7C0F]">
                    {item.baseline}
                  </div>
                  <p className="text-[11px] text-[#5A665C] leading-snug">{item.desc}</p>
                </div>
              ))}
            </div>

            {/* Layer 3 Archetype Spec (30 pts) */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#0369A1]">Layer 3 · 챔프 성향 특화 (30점)</p>
              {activeArchetype?.keyMetrics.map((metric) => (
                <div
                  key={metric}
                  className="p-3 rounded-xl bg-[#ECFCCB]/45 border border-[#BEF264] space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-[#121A14]">
                      <Sparkles className="w-3.5 h-3.5 text-[#4D7C0F] shrink-0" />
                      <span>{metric}</span>
                    </div>
                    <span className="font-mono text-[11px] font-bold text-[#0369A1]">15점</span>
                  </div>
                  <p className="text-[11px] text-[#5A665C]">
                    선택한 챔피언 성향({activeArchetype.shortTag})에 맞춘 실측 특화 지표
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Archetype Shape Radar */}
          <div className="bg-white border border-[#E1E5DC] rounded-2xl p-3">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-xs font-bold text-[#121A14]">
                {ROLE_LABELS[selectedRole]} · {activeArchetype?.label} 요구 역량 형태
              </span>
              <span className="text-[11px] font-mono text-[#5A665C]">
                진한 선: 역할 기본 · 연두 영역: 챔프 성향 포함
              </span>
            </div>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart cx="50%" cy="50%" outerRadius="72%" data={archetypeRadarData}>
                  <PolarGrid stroke="#E1E5DC" />
                  <PolarAngleAxis
                    dataKey="axis"
                    tick={{ fill: '#5A665C', fontSize: 11, fontWeight: 600 }}
                  />
                  <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                  <Radar
                    name="역할 기본"
                    dataKey="coreDuty"
                    stroke="#132118"
                    fill="#132118"
                    fillOpacity={0.14}
                    strokeWidth={1.8}
                  />
                  <Radar
                    name="성향 포함"
                    dataKey="withArchetype"
                    stroke="#4D7C0F"
                    fill="#84CC16"
                    fillOpacity={0.32}
                    strokeWidth={2.2}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#132118',
                      borderColor: '#2A4534',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: '#F7FAF7',
                    }}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
