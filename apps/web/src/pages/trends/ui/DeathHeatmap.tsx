import type React from 'react';
import { useMemo, useState } from 'react';
import {
  DEFAULT_DDRAGON_VERSION,
  formatSecToMinSec,
  OBJECTIVE_LABELS,
} from '../../../shared/lib/index.ts';
import { type DeathEvent, ROLE_LABELS, type RosterMember } from '../../../shared/model/index.ts';
import { RiftCameraMap, type RiftFocusTarget } from './RiftCameraMap.tsx';

interface DeathHeatmapProps {
  events: DeathEvent[];
  roster?: RosterMember[];
  ddragonVersion?: string;
  compact?: boolean;
  lockedMemberKey?: string;
}

type PhaseFilter = 'all' | 'early' | 'mid' | 'late';
type TypeFilter = 'all' | 'isolated' | 'objective';

function matchesDeathFilter(
  ev: DeathEvent,
  effectiveMemberFilter: string,
  phaseFilter: PhaseFilter,
  typeFilter: TypeFilter
): boolean {
  if (effectiveMemberFilter !== 'ALL' && ev.victimMemberKey !== effectiveMemberFilter) {
    return false;
  }
  const min = ev.timestampSec / 60;
  if (phaseFilter === 'early' && min > 15) return false;
  if (phaseFilter === 'mid' && (min <= 15 || min > 25)) return false;
  if (phaseFilter === 'late' && min <= 25) return false;
  if (typeFilter === 'isolated' && !ev.isIsolated) return false;
  if (typeFilter === 'objective' && !ev.nearObjective) return false;
  return true;
}

function getDeathTone(ev: DeathEvent): 'lime' | 'warn' | 'danger' {
  if (ev.deathQuality === 'value') return 'lime';
  if (ev.nearObjective) return 'danger';
  if (ev.isIsolated) return 'warn';
  return 'lime';
}

function getDeathSubtitle(ev: DeathEvent): string {
  if (ev.deathQuality === 'value') {
    return `가치 있는 희생 (${ev.tradeSummary || '팀 이득 교환'})`;
  }
  if (ev.nearObjective && ev.objectiveType) {
    return `${OBJECTIVE_LABELS[ev.objectiveType]} 45초 전 치명 데스`;
  }
  if (ev.isIsolated) return '아군 이탈 고립사';
  return ev.tradeSummary || '일반 교전 데스';
}

function getDeathBadge(ev: DeathEvent): string {
  if (ev.deathQuality === 'value') return '가치 데스';
  if (ev.nearObjective) return '오브젝트 직전';
  if (ev.isIsolated) return '고립사';
  return '교전';
}

function buildFocusTarget(
  selectedEvent: DeathEvent | null,
  zoomOnSelect: boolean
): RiftFocusTarget | null {
  if (!selectedEvent) return null;
  return {
    x: selectedEvent.x,
    y: selectedEvent.y,
    zoom: zoomOnSelect ? 2.25 : 1,
    clock: formatSecToMinSec(selectedEvent.timestampSec),
    title: `${selectedEvent.victimName} (${selectedEvent.championName}) · ${selectedEvent.zoneLabel}`,
    subtitle: getDeathSubtitle(selectedEvent),
    badge: getDeathBadge(selectedEvent),
    tone: getDeathTone(selectedEvent),
  };
}

const DeathFilterControls: React.FC<{
  roster: RosterMember[];
  lockedMemberKey?: string;
  memberFilter: string;
  phaseFilter: PhaseFilter;
  typeFilter: TypeFilter;
  onSelectMember: (memberKey: string) => void;
  onSelectPhase: (phase: PhaseFilter) => void;
  onSelectType: (type: TypeFilter) => void;
}> = ({
  roster,
  lockedMemberKey,
  memberFilter,
  phaseFilter,
  typeFilter,
  onSelectMember,
  onSelectPhase,
  onSelectType,
}) => (
  <div className="space-y-2.5">
    {!lockedMemberKey && roster.length > 0 && (
      <div className="flex flex-wrap items-center gap-1 p-1.5 bg-[#F2F4F0] border border-[#E1E5DC] rounded-2xl">
        <button
          type="button"
          onClick={() => onSelectMember('ALL')}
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
            onClick={() => onSelectMember(m.memberKey)}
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
            onClick={() => onSelectPhase(k)}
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
            onClick={() => onSelectType(k)}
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
);

const SelectedDeathSummary: React.FC<{
  selectedEvent: DeathEvent | null;
  zoomOnSelect: boolean;
  onToggleZoom: () => void;
}> = ({ selectedEvent, zoomOnSelect, onToggleZoom }) => {
  if (!selectedEvent) {
    return (
      <p className="text-xs text-[#5A665C] text-center py-2">
        선택한 필터 조건에 해당하는 데스 기록이 없습니다.
      </p>
    );
  }
  return (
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
              {' '}
              · 가치 있는 희생 ({selectedEvent.tradeSummary || '팀 이득 교환'})
            </span>
          ) : selectedEvent.tradeSummary ? (
            <span className="text-[#121A14] font-sans"> · {selectedEvent.tradeSummary}</span>
          ) : null}
          {selectedEvent.isIsolated ? ' · 아군 이탈 고립사' : ''}
          {selectedEvent.nearObjective && selectedEvent.objectiveType
            ? ` · ${OBJECTIVE_LABELS[selectedEvent.objectiveType]} 45초 전`
            : ''}
        </p>
      </div>
      <button
        type="button"
        onClick={onToggleZoom}
        className="px-3 py-1.5 rounded-full text-xs font-semibold bg-white border border-[#E1E5DC] hover:border-[#132118] text-[#121A14] cursor-pointer"
      >
        {zoomOnSelect ? '전체 시점 보기' : '이 위치 확대'}
      </button>
    </div>
  );
};

export const DeathHeatmap: React.FC<DeathHeatmapProps> = ({
  events,
  roster = [],
  ddragonVersion = DEFAULT_DDRAGON_VERSION,
  compact = false,
  lockedMemberKey,
}) => {
  const [memberFilter, setMemberFilter] = useState<string>('ALL');
  const [phaseFilter, setPhaseFilter] = useState<PhaseFilter>('all');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoomOnSelect, setZoomOnSelect] = useState<boolean>(false);

  const effectiveMemberFilter = lockedMemberKey || memberFilter;

  const filtered = useMemo(
    () =>
      events.filter((e) => matchesDeathFilter(e, effectiveMemberFilter, phaseFilter, typeFilter)),
    [events, effectiveMemberFilter, phaseFilter, typeFilter]
  );

  const selectedEvent = useMemo(
    () => filtered.find((e) => e.id === selectedId) ?? filtered[0] ?? null,
    [filtered, selectedId]
  );

  const focusTarget = useMemo(
    () => buildFocusTarget(selectedEvent, zoomOnSelect),
    [selectedEvent, zoomOnSelect]
  );

  return (
    <div className="space-y-4">
      {!compact && (
        <DeathFilterControls
          roster={roster}
          lockedMemberKey={lockedMemberKey}
          memberFilter={memberFilter}
          phaseFilter={phaseFilter}
          typeFilter={typeFilter}
          onSelectMember={(key) => {
            setMemberFilter(key);
            setZoomOnSelect(false);
          }}
          onSelectPhase={setPhaseFilter}
          onSelectType={setTypeFilter}
        />
      )}

      <RiftCameraMap
        ddragonVersion={ddragonVersion}
        deathEvents={filtered}
        selectedDeathId={selectedEvent?.id ?? null}
        focusTarget={focusTarget}
        defaultShowHeatmap={true}
        defaultShowRoute={false}
        compact={compact}
        onSelectDeath={(id) => {
          setSelectedId(id);
          setZoomOnSelect(true);
        }}
      />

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

      <SelectedDeathSummary
        selectedEvent={selectedEvent}
        zoomOnSelect={zoomOnSelect}
        onToggleZoom={() => setZoomOnSelect((v) => !v)}
      />
    </div>
  );
};
