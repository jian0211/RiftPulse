import { ExternalLink, RefreshCw, Settings, UserCheck, X } from 'lucide-react';
import type { NavView } from '../../../shared/config/index.ts';
import { ROLE_LABELS, type Role, type RosterMember } from '../../../shared/model/index.ts';
import { getGithubSyncWorkflowUrl, TEAM_NAV_ITEMS } from './navConfig.ts';

export interface MemberRoleSummary {
  primaryRole: Role | null;
}

export interface AppSidebarProps {
  teamName: string;
  teamRegion: string;
  roster: readonly RosterMember[];
  memberAggregates?: Readonly<Record<string, MemberRoleSummary | undefined>>;
  activeView: NavView;
  selectedMemberKey: string;
  totalMatchCount: number;
  openActionCount: number;
  isStaticMode: boolean;
  syncing: boolean;
  githubSyncWorkflowUrl?: string;
  onSelectTeamView: (view: Exclude<NavView, 'individual'>) => void;
  onSelectMember: (memberKey: string) => void;
  onSyncRiot: () => void;
  onReloadSnapshot?: () => void;
  onCloseMobileMenu: () => void;
}

interface SidebarSyncActionsProps {
  isStaticMode: boolean;
  syncing: boolean;
  workflowUrl: string;
  onSyncRiot: () => void;
  onReloadSnapshot?: () => void;
}

function SidebarSyncActions({
  isStaticMode,
  syncing,
  workflowUrl,
  onSyncRiot,
  onReloadSnapshot,
}: SidebarSyncActionsProps) {
  if (isStaticMode) {
    return (
      <>
        <button
          type="button"
          disabled={syncing}
          onClick={onReloadSnapshot}
          title="GitHub Pages에 반영된 최신 스냅샷 데이터를 다시 불러옵니다."
          className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-xl bg-white hover:bg-[#F2F4F0] border border-[#E1E5DC] text-[#121A14] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
          <span>새로고침</span>
        </button>
        <a
          href={workflowUrl}
          target="_blank"
          rel="noopener noreferrer"
          title="GitHub Actions에서 Riot API 최신 경기 동기화를 수동 실행합니다 (Run workflow)."
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl bg-[#84CC16] hover:bg-[#9BE22B] text-[#121A14] transition-colors whitespace-nowrap"
        >
          <span>Riot 동기화</span>
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
        </a>
      </>
    );
  }

  return (
    <button
      type="button"
      disabled={syncing}
      onClick={onSyncRiot}
      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl bg-[#84CC16] hover:bg-[#9BE22B] text-[#121A14] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
    >
      <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
      <span>{syncing ? '동기화 중' : 'Riot 동기화'}</span>
    </button>
  );
}

export function AppSidebar({
  teamName,
  teamRegion,
  roster,
  memberAggregates,
  activeView,
  selectedMemberKey,
  totalMatchCount,
  openActionCount,
  isStaticMode,
  syncing,
  githubSyncWorkflowUrl,
  onSelectTeamView,
  onSelectMember,
  onSyncRiot,
  onReloadSnapshot,
  onCloseMobileMenu,
}: AppSidebarProps) {
  const workflowUrl = githubSyncWorkflowUrl ?? getGithubSyncWorkflowUrl();

  return (
    <div className="flex flex-col h-full bg-white text-[#121A14]">
      {/* Brand Header */}
      <div className="h-14 px-5 border-b border-[#E1E5DC] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#132118] text-[#84CC16] flex items-center justify-center font-mono text-xs font-extrabold tracking-tight shrink-0">
            RP
          </div>
          <div className="min-w-0">
            <span className="block font-display text-sm font-extrabold tracking-tight text-[#121A14] leading-none whitespace-nowrap">
              RiftPulse
            </span>
            <span className="block font-mono text-[10px] font-semibold text-[#4D7C0F] tracking-wider mt-0.5">
              CONTROL TOWER
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobileMenu}
          aria-label="메뉴 닫기"
          className="lg:hidden p-1.5 rounded-lg text-[#5A665C] hover:text-[#121A14] hover:bg-[#F2F4F0]"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Fixed 6-Member Squad Info */}
      <div className="px-3.5 pt-3 pb-2 shrink-0">
        <div className="px-3 py-2 rounded-2xl bg-[#F7F8F5] border border-[#E1E5DC] flex items-center justify-between gap-2">
          <p className="text-xs font-bold text-[#121A14] truncate">{teamName}</p>
          <p className="text-[11px] text-[#4D7C0F] font-mono font-semibold tabular-nums shrink-0">
            {roster.length}인 · {teamRegion.toUpperCase()}
          </p>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-3 py-1.5 space-y-3.5 overflow-y-auto">
        <div className="space-y-0.5">
          <p className="px-3 pb-1 text-[11px] font-semibold text-[#5A665C] tracking-wide">
            팀 분석
          </p>
          {TEAM_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTeamView(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-2xl transition-all whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#132118] text-[#F7FAF7] shadow-sm'
                    : 'text-[#5A665C] hover:text-[#121A14] hover:bg-[#F7F8F5]'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${active ? 'text-[#84CC16]' : 'text-[#5A665C]'}`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Direct 6-Member Personal Growth Pages */}
        <div className="space-y-0.5 pt-2.5 border-t border-[#E1E5DC]">
          <p className="px-3 pb-1 text-[11px] font-semibold text-[#5A665C] tracking-wide">
            멤버별 개인 페이지
          </p>
          {roster.map((member) => {
            const active = activeView === 'individual' && selectedMemberKey === member.memberKey;
            const primaryRole = memberAggregates?.[member.memberKey]?.primaryRole;
            const roleTag = primaryRole ? ROLE_LABELS[primaryRole] : '-';
            return (
              <button
                key={member.memberKey}
                type="button"
                onClick={() => onSelectMember(member.memberKey)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 text-xs rounded-xl transition-all cursor-pointer ${
                  active
                    ? 'bg-[#ECFCCB] text-[#365314] font-bold border border-[#BEF264]'
                    : 'text-[#5A665C] hover:text-[#121A14] hover:bg-[#F7F8F5] font-medium border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <UserCheck
                    className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#4D7C0F]' : 'opacity-70'}`}
                  />
                  <span className="truncate">{member.displayName}</span>
                </span>
                <span
                  className={`text-[11px] font-mono tabular-nums shrink-0 ${
                    active ? 'text-[#3F6212]' : 'text-[#8A978C]'
                  }`}
                >
                  {roleTag}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Bottom Compact Summary + Actions + Settings */}
      <div className="p-3 border-t border-[#E1E5DC] space-y-2 bg-[#FAFBF9] shrink-0">
        <div className="px-2 text-[11px] text-[#5A665C] space-y-1">
          <p className="flex items-center justify-between font-mono tabular-nums">
            <span>저장된 경기</span>
            <span className="font-bold text-[#121A14]">{totalMatchCount}판</span>
          </p>
          <p className="flex items-center justify-between font-mono tabular-nums">
            <span>진행 중 미션</span>
            <span className="font-bold text-[#4D7C0F]">{openActionCount}건</span>
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <SidebarSyncActions
            isStaticMode={isStaticMode}
            syncing={syncing}
            workflowUrl={workflowUrl}
            onSyncRiot={onSyncRiot}
            onReloadSnapshot={onReloadSnapshot}
          />
        </div>

        <button
          type="button"
          onClick={() => onSelectTeamView('roster')}
          className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
            activeView === 'roster'
              ? 'bg-[#132118] text-[#F7FAF7]'
              : 'text-[#5A665C] hover:text-[#121A14] hover:bg-[#F2F4F0]'
          }`}
        >
          <Settings
            className={`w-4 h-4 shrink-0 ${activeView === 'roster' ? 'text-[#84CC16]' : ''}`}
          />
          <span>설정 (멤버 · 동기화)</span>
        </button>
      </div>
    </div>
  );
}
