import React, { useMemo, useState } from 'react';
import { formatSecToMinSec, OBJECTIVE_LABELS } from '../lib/analyticsEngine';
import { DeathEvent, ROLE_LABELS, RosterMember } from '../types/analytics';

const RIFT_MAP_SRC = `${import.meta.env.BASE_URL}src/assets/images/summoners_rift_tactical_map_1796805249840.jpg`;

const MIN_X = -120;
const MAX_X = 14870;
const MIN_Y = -120;
const MAX_Y = 14980;
const MAP_INSET = 8.4; // Playable map inset percentage on the generated square cartography

interface DeathHeatmapProps {
  events: DeathEvent[];
  roster?: RosterMember[];
  compact?: boolean;
  lockedMemberKey?: string;
}

export const DeathHeatmap: React.FC<DeathHeatmapProps> = ({
  events,
  roster = [],
  compact = false,
  lockedMemberKey,
}) => {
  const [memberFilter, setMemberFilter] = useState<string>('ALL');
  const [phaseFilter, setPhaseFilter] = useState<'all' | 'early' | 'mid' | 'late'>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'isolated' | 'objective'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const effectiveMemberFilter = lockedMemberKey || memberFilter;

  const filtered = useMemo(() => {
    return events.filter((e) => {
      if (effectiveMemberFilter !== 'ALL' && e.victimMemberKey !== effectiveMemberFilter) {
        return false;
      }
      const min = e.timestampSec / 60;
      if (phaseFilter === 'early' && min > 15) return false;
      if (phaseFilter === 'mid' && (min <= 15 || min > 25)) return false;
      if (phaseFilter === 'late' && min <= 25) return false;
      if (typeFilter === 'isolated' && !e.isIsolated) return false;
      if (typeFilter === 'objective' && !e.nearObjective) return false;
      return true;
    });
  }, [events, effectiveMemberFilter, phaseFilter, typeFilter]);

  const selectedEvent = useMemo(
    () => filtered.find((e) => e.id === selectedId) || filtered[0] || null,
    [filtered, selectedId]
  );

  const projectCoord = (x: number, y: number) => {
    const normX = Math.max(0, Math.min(1, (x - MIN_X) / (MAX_X - MIN_X)));
    const normY = Math.max(0, Math.min(1, (y - MIN_Y) / (MAX_Y - MIN_Y)));
    const span = 100 - MAP_INSET * 2;
    return {
      leftPct: MAP_INSET + normX * span,
      topPct: MAP_INSET + (1 - normY) * span,
    };
  };

  return (
    <div className="space-y-4">
      {/* Filter Controls */}
      {!compact && (
        <div className="space-y-2.5">
          {!lockedMemberKey && roster.length > 0 && (
            <div className="flex items-center gap-1 p-1 bg-[#0B111A] border border-[#1E293B] rounded-md overflow-x-auto">
              <button
                type="button"
                onClick={() => setMemberFilter('ALL')}
                className={`px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  memberFilter === 'ALL'
                    ? 'bg-[#1B273A] text-slate-50'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                전체
              </button>
              {roster.map((m) => (
                <button
                  key={m.memberKey}
                  type="button"
                  onClick={() => setMemberFilter(m.memberKey)}
                  className={`px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    memberFilter === m.memberKey
                      ? 'bg-[#1B273A] text-slate-50'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {m.displayName}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-[#0B111A] border border-[#1E293B] rounded-md">
              {(
                [
                  ['all', '전 구간'],
                  ['early', '0-15분'],
                  ['mid', '15-25분'],
                  ['late', '25분+'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setPhaseFilter(k)}
                  className={`px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    phaseFilter === k
                      ? 'bg-[#1B273A] text-slate-50'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#0B111A] border border-[#1E293B] rounded-md">
              {(
                [
                  ['all', '전체 데스'],
                  ['isolated', '고립사만'],
                  ['objective', '오브젝트 직전'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTypeFilter(k)}
                  className={`px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    typeFilter === k
                      ? 'bg-[#1B273A] text-slate-50'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Map Viewport */}
      <div className="relative aspect-square w-full max-w-[420px] mx-auto rounded-md overflow-hidden border border-[#1E293B] bg-[#0E1621]">
        {!imgFailed ? (
          <img
            src={RIFT_MAP_SRC}
            alt="소환사의 협곡 전술 미니맵"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover select-none opacity-90"
          />
        ) : (
          <svg
            viewBox="0 0 100 100"
            className="w-full h-full"
            aria-label="소환사의 협곡 전술 그리드"
          >
            <rect width="100" height="100" fill="#0E1621" />
            <line x1="12" y1="88" x2="88" y2="12" stroke="#1E2D3D" strokeWidth="3" />
            <line x1="14" y1="14" x2="86" y2="86" stroke="#163046" strokeWidth="5" />
            <circle cx="36" cy="34" r="5" fill="#1E3A54" />
            <circle cx="64" cy="66" r="5" fill="#1E3A54" />
          </svg>
        )}

        {/* Subtle heat glow & clickable death pins */}
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-0 w-full h-full"
          role="img"
          aria-label={`데스 좌표 ${filtered.length}건`}
        >
          {filtered.map((ev) => {
            const { leftPct, topPct } = projectCoord(ev.x, ev.y);
            const isSelected = selectedEvent?.id === ev.id;
            const fillColor =
              ev.deathQuality === 'value'
                ? '#16A34A'
                : ev.nearObjective
                  ? '#DC2626'
                  : ev.isIsolated
                    ? '#D97706'
                    : '#3B82F6';

            return (
              <g
                key={ev.id}
                onClick={() => setSelectedId(ev.id)}
                className="cursor-pointer"
              >
                <circle
                  cx={leftPct}
                  cy={topPct}
                  r={isSelected ? 6.5 : 4.5}
                  fill={fillColor}
                  fillOpacity={isSelected ? 0.3 : 0.16}
                />
                <circle
                  cx={leftPct}
                  cy={topPct}
                  r={isSelected ? 2.4 : 1.7}
                  fill={fillColor}
                  stroke={isSelected ? '#F8FAFC' : '#0B111A'}
                  strokeWidth={isSelected ? 0.7 : 0.45}
                />
              </g>
            );
          })}
        </svg>

        {/* Legend overlay */}
        <div className="absolute bottom-2 left-2 right-2 bg-[#0B111A]/85 border border-[#1E293B] rounded px-2.5 py-1.5 flex items-center justify-between text-[11px] text-slate-300">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#16A34A]" />
              가치 데스
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#DC2626]" />
              오브젝트 직전
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#D97706]" />
              고립사
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#3B82F6]" />
              일반 교전
            </span>
          </div>
          <span className="font-mono text-slate-400 tabular-nums shrink-0">
            {filtered.length}건
          </span>
        </div>
      </div>

      {/* Selected Death Detail Line */}
      {selectedEvent ? (
        <div className="border-t border-[#1E293B] pt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="space-y-0.5">
            <p className="text-slate-100 font-medium">
              {selectedEvent.victimName} ({ROLE_LABELS[selectedEvent.victimRole]} · {selectedEvent.championName}) ·{' '}
              <span className="text-slate-300">{selectedEvent.zoneLabel}</span>
            </p>
            <p className="text-slate-400 font-mono tabular-nums">
              {formatSecToMinSec(selectedEvent.timestampSec)} 시점
              {selectedEvent.deathQuality === 'value' ? (
                <span className="text-emerald-400 font-sans font-medium">
                  {' '}· 가치 있는 희생 ({selectedEvent.tradeSummary || '팀 이득 교환'})
                </span>
              ) : selectedEvent.tradeSummary ? (
                <span className="text-slate-300 font-sans">
                  {' '}· {selectedEvent.tradeSummary}
                </span>
              ) : null}
              {selectedEvent.isIsolated ? ' · 아군 이탈 고립사' : ''}
              {selectedEvent.nearObjective && selectedEvent.objectiveType
                ? ` · ${OBJECTIVE_LABELS[selectedEvent.objectiveType]} 45초 전`
                : ''}
            </p>
          </div>
        </div>
      ) : (
        <p className="text-xs text-slate-500 text-center py-2">
          선택한 필터 조건에 해당하는 데스 기록이 없습니다.
        </p>
      )}
    </div>
  );
};
