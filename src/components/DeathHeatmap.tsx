import React, { useMemo, useState } from 'react';
import { formatSecToMinSec, OBJECTIVE_LABELS } from '../lib/analyticsEngine';
import { DEFAULT_DDRAGON_VERSION } from '../lib/constants';
import { DeathEvent, ROLE_LABELS, RosterMember } from '../types/analytics';
import { RiftCameraMap, RiftFocusTarget } from './RiftCameraMap';

interface DeathHeatmapProps {
  events: DeathEvent[];
  roster?: RosterMember[];
  ddragonVersion?: string;
  compact?: boolean;
  lockedMemberKey?: string;
}

export const DeathHeatmap: React.FC<DeathHeatmapProps> = ({
  events,
  roster = [],
  ddragonVersion = DEFAULT_DDRAGON_VERSION,
  compact = false,
  lockedMemberKey,
}) => {
  const [memberFilter, setMemberFilter] = useState<string>('ALL');
  const [phaseFilter, setPhaseFilter] = useState<'all' | 'early' | 'mid' | 'late'>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'isolated' | 'objective'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoomOnSelect, setZoomOnSelect] = useState<boolean>(false);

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

  const focusTarget: RiftFocusTarget | null = useMemo(() => {
    if (!selectedEvent) return null;
    const tone: 'lime' | 'warn' | 'danger' =
      selectedEvent.deathQuality === 'value'
        ? 'lime'
        : selectedEvent.nearObjective
          ? 'danger'
          : selectedEvent.isIsolated
            ? 'warn'
            : 'lime';
    return {
      x: selectedEvent.x,
      y: selectedEvent.y,
      zoom: zoomOnSelect ? 2.25 : 1,
      clock: formatSecToMinSec(selectedEvent.timestampSec),
      title: `${selectedEvent.victimName} (${selectedEvent.championName}) · ${selectedEvent.zoneLabel}`,
      subtitle:
        selectedEvent.deathQuality === 'value'
          ? `가치 있는 희생 (${selectedEvent.tradeSummary || '팀 이득 교환'})`
          : selectedEvent.nearObjective && selectedEvent.objectiveType
            ? `${OBJECTIVE_LABELS[selectedEvent.objectiveType]} 45초 전 치명 데스`
            : selectedEvent.isIsolated
              ? '아군 이탈 고립사'
              : selectedEvent.tradeSummary || '일반 교전 데스',
      badge:
        selectedEvent.deathQuality === 'value'
          ? '가치 데스'
          : selectedEvent.nearObjective
            ? '오브젝트 직전'
            : selectedEvent.isIsolated
              ? '고립사'
              : '교전',
      tone,
    };
  }, [selectedEvent, zoomOnSelect]);

  return (
    <div className="space-y-4">
      {/* Filter Controls */}
      {!compact && (
        <div className="space-y-2.5">
          {!lockedMemberKey && roster.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 p-1.5 bg-[#F2F4F0] border border-[#E1E5DC] rounded-2xl">
              <button
                type="button"
                onClick={() => {
                  setMemberFilter('ALL');
                  setZoomOnSelect(false);
                }}
                className={`px-3 py-1 text-xs font-semibold rounded-full whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  memberFilter === 'ALL'
                    ? 'bg-[#132118] text-[#F7FAF7]'
                    : 'text-[#5A665C] hover:text-[#121A14]'
                }`}
              >
                전체
              </button>
              {roster.map((m) => (
                <button
                  key={m.memberKey}
                  type="button"
                  onClick={() => {
                    setMemberFilter(m.memberKey);
                    setZoomOnSelect(false);
                  }}
                  className={`px-3 py-1 text-xs font-semibold rounded-full whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    memberFilter === m.memberKey
                      ? 'bg-[#132118] text-[#F7FAF7]'
                      : 'text-[#5A665C] hover:text-[#121A14]'
                  }`}
                >
                  {m.displayName}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-[#F2F4F0] border border-[#E1E5DC] rounded-full">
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
                  className={`px-2.5 py-1 text-xs font-semibold rounded-full whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    phaseFilter === k
                      ? 'bg-white text-[#121A14] shadow-xs'
                      : 'text-[#5A665C] hover:text-[#121A14]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#F2F4F0] border border-[#E1E5DC] rounded-full">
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
                  className={`px-2.5 py-1 text-xs font-semibold rounded-full whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    typeFilter === k
                      ? 'bg-white text-[#121A14] shadow-xs'
                      : 'text-[#5A665C] hover:text-[#121A14]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Official Summoner's Rift Pan & Zoom Camera Viewport */}
      <RiftCameraMap
        ddragonVersion={ddragonVersion}
        deathEvents={filtered}
        selectedDeathId={selectedEvent?.id || null}
        focusTarget={focusTarget}
        defaultShowHeatmap={true}
        defaultShowRoute={false}
        compact={compact}
        onSelectDeath={(id) => {
          setSelectedId(id);
          setZoomOnSelect(true);
        }}
      />

      {/* Legend & Quick Pin Hint */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[#F7F8F5] border border-[#E1E5DC] text-xs text-[#5A665C]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#84CC16]" />
            가치 데스
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#FB7185]" />
            오브젝트 직전
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#FACC15]" />
            고립사
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#38BDF8]" />
            일반 교전
          </span>
        </div>
        <span className="font-mono font-bold text-[#121A14] tabular-nums">
          총 {filtered.length}건 · 핀 클릭 시 2.3x 확대
        </span>
      </div>

      {/* Selected Death Detail Line */}
      {selectedEvent ? (
        <div className="rp-card-subtle px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="space-y-0.5">
            <p className="text-[#121A14] font-bold">
              {selectedEvent.victimName} ({ROLE_LABELS[selectedEvent.victimRole]} ·{' '}
              {selectedEvent.championName}) ·{' '}
              <span className="text-[#4D7C0F]">{selectedEvent.zoneLabel}</span>
            </p>
            <p className="text-[#5A665C] font-mono tabular-nums">
              {formatSecToMinSec(selectedEvent.timestampSec)} 시점
              {selectedEvent.deathQuality === 'value' ? (
                <span className="text-[#4D7C0F] font-sans font-semibold">
                  {' '}· 가치 있는 희생 ({selectedEvent.tradeSummary || '팀 이득 교환'})
                </span>
              ) : selectedEvent.tradeSummary ? (
                <span className="text-[#121A14] font-sans">
                  {' '}· {selectedEvent.tradeSummary}
                </span>
              ) : null}
              {selectedEvent.isIsolated ? ' · 아군 이탈 고립사' : ''}
              {selectedEvent.nearObjective && selectedEvent.objectiveType
                ? ` · ${OBJECTIVE_LABELS[selectedEvent.objectiveType]} 45초 전`
                : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setZoomOnSelect((v) => !v)}
            className="px-3 py-1.5 rounded-full text-xs font-semibold bg-white border border-[#E1E5DC] hover:border-[#132118] text-[#121A14] cursor-pointer"
          >
            {zoomOnSelect ? '전체 시점 보기' : '이 위치 확대'}
          </button>
        </div>
      ) : (
        <p className="text-xs text-[#5A665C] text-center py-2">
          선택한 필터 조건에 해당하는 데스 기록이 없습니다.
        </p>
      )}
    </div>
  );
};
