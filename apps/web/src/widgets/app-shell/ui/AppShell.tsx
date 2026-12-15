import { type ReactNode, useState } from 'react';
import type { NavView } from '../../../shared/config/index.ts';
import type { RosterMember } from '../../../shared/model/index.ts';
import { AppFooter, AppToast } from './AppFooter.tsx';
import { AppSidebar, type MemberRoleSummary } from './AppSidebar.tsx';
import { AppMobileHeader, AppTopHeader } from './AppTopHeader.tsx';
import { resolveActiveViewTitle } from './navConfig.ts';

export interface AppShellProps {
  teamName: string;
  teamRegion: string;
  roster: readonly RosterMember[];
  memberAggregates?: Readonly<Record<string, MemberRoleSummary | undefined>>;
  activeView: NavView;
  selectedMemberKey: string;
  totalMatchCount: number;
  filteredMatchCount: number;
  openActionCount: number;
  latestMatchCreation: number | null;
  lastSyncedAt: string | null;
  isStaticMode: boolean;
  syncing: boolean;
  toast: string | null;
  githubSyncWorkflowUrl?: string;
  headerActions?: ReactNode;
  onSelectTeamView: (view: Exclude<NavView, 'individual'>) => void;
  onSelectMember: (memberKey: string) => void;
  onSyncRiot: () => void;
  onReloadSnapshot?: () => void;
  children: ReactNode;
}

export function AppShell({
  teamName,
  teamRegion,
  roster,
  memberAggregates,
  activeView,
  selectedMemberKey,
  totalMatchCount,
  filteredMatchCount,
  openActionCount,
  latestMatchCreation,
  lastSyncedAt,
  isStaticMode,
  syncing,
  toast,
  githubSyncWorkflowUrl,
  headerActions,
  onSelectTeamView,
  onSelectMember,
  onSyncRiot,
  onReloadSnapshot,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const viewTitle = resolveActiveViewTitle(activeView, roster, selectedMemberKey);

  const handleSelectTeamView = (view: Exclude<NavView, 'individual'>) => {
    setMobileMenuOpen(false);
    onSelectTeamView(view);
  };

  const handleSelectMember = (memberKey: string) => {
    setMobileMenuOpen(false);
    onSelectMember(memberKey);
  };

  const sidebar = (
    <AppSidebar
      teamName={teamName}
      teamRegion={teamRegion}
      roster={roster}
      memberAggregates={memberAggregates}
      activeView={activeView}
      selectedMemberKey={selectedMemberKey}
      totalMatchCount={totalMatchCount}
      openActionCount={openActionCount}
      isStaticMode={isStaticMode}
      syncing={syncing}
      githubSyncWorkflowUrl={githubSyncWorkflowUrl}
      onSelectTeamView={handleSelectTeamView}
      onSelectMember={handleSelectMember}
      onSyncRiot={onSyncRiot}
      onReloadSnapshot={onReloadSnapshot}
      onCloseMobileMenu={() => setMobileMenuOpen(false)}
    />
  );

  return (
    <div className="min-h-screen bg-[#F2F4F0] text-[#121A14] flex">
      {/* Desktop Fixed Sidebar (252px) */}
      <aside className="hidden lg:block w-[252px] shrink-0 border-r border-[#E1E5DC] bg-white sticky top-0 h-screen">
        {sidebar}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <button
            type="button"
            aria-label="메뉴 배경 닫기"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-[#132118]/45 backdrop-blur-xs border-0 p-0 cursor-default"
          />
          <aside className="relative w-64 max-w-[82vw] bg-white border-r border-[#E1E5DC] h-full z-10 shadow-2xl">
            {sidebar}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <AppMobileHeader onOpenMobileMenu={() => setMobileMenuOpen(true)} />

        {/* Active View Viewport */}
        <main className="flex-1 p-3 sm:p-5 lg:px-5 lg:py-5 xl:px-6 max-w-[1680px] w-full">
          <AppTopHeader
            activeView={activeView}
            viewTitle={viewTitle}
            latestMatchCreation={latestMatchCreation}
            filteredMatchCount={filteredMatchCount}
            headerActions={headerActions}
          />
          {children}
        </main>

        <AppFooter
          teamName={teamName}
          activeView={activeView}
          viewTitle={viewTitle}
          latestMatchCreation={latestMatchCreation}
          lastSyncedAt={lastSyncedAt}
          filteredMatchCount={filteredMatchCount}
        />
      </div>

      <AppToast message={toast} />
    </div>
  );
}
