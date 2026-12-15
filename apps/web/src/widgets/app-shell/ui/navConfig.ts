import { BookOpen, Crosshair, LayoutDashboard, TrendingUp } from 'lucide-react';
import type { ComponentType } from 'react';
import type { NavView } from '../../../shared/config/index.ts';
import type { RosterMember } from '../../../shared/model/index.ts';

type TeamNavView = Exclude<NavView, 'individual' | 'roster'>;

export interface TeamNavItem {
  id: TeamNavView;
  label: string;
  icon: ComponentType<{ className?: string }>;
}

const DEFAULT_GITHUB_REPO = 'jian0211/RiftPulse';

export function getGithubSyncWorkflowUrl(repo?: string): string {
  const targetRepo = repo || import.meta.env.VITE_GITHUB_REPO || DEFAULT_GITHUB_REPO;
  return `https://github.com/${targetRepo}/actions/workflows/sync-riot.yml`;
}

export const TEAM_NAV_ITEMS: readonly TeamNavItem[] = [
  { id: 'overview', label: '홈 대시보드', icon: LayoutDashboard },
  { id: 'replay', label: '경기 리플레이', icon: Crosshair },
  { id: 'trends', label: '전체 트렌드 · AI 감독', icon: TrendingUp },
  { id: 'principles', label: '승리 기준 · 분석 원칙', icon: BookOpen },
];

const VIEW_TITLES: Readonly<Record<NavView, string>> = {
  overview: '홈 대시보드 (5분 브리핑)',
  replay: '경기 리플레이 · 통합 시야 복기',
  trends: '전체 트렌드 · AI 감독실',
  principles: '우리 팀 승리 기준 · 분석 원칙',
  individual: '개인 성장 페이지',
  roster: '설정 · 6인 멤버 & Riot 동기화',
};

export const VIEW_DESCRIPTIONS: Readonly<Record<NavView, string>> = {
  overview:
    '팀 운영 KPI 5종(100점) × 개인 토탈 KPI 3계층(100점) 70점 4사분면 교차 진단과 AI 감독 5분 브리핑을 한눈에 확인합니다.',
  replay:
    '개별 경기의 밴픽, 00:00→종료 연속 타임라인 스토리, 15분+ 3대 시야 의도, 3계층(40+30+30) 포지션 성적표 및 2축 KPI를 한 화면에서 복기합니다.',
  trends:
    '누적 경기의 성장 추이와 조합·듀오 시너지를 살피고 단일 평가 기준서 기반 AI 감독과 1:1 전술 코칭을 진행합니다.',
  principles:
    'RiftPulse 전 페이지(홈 대시보드·개인 성장·경기 리플레이·AI 코치)의 단일 기준인 개인 토탈 KPI 3계층(40+30+30), 팀 운영·본인 팀 기여 5종(100점), 70점 4사분면, S~D 5단계 등급, 노이즈 필터 3종을 정의합니다.',
  individual:
    '선택한 멤버의 개인 토탈 KPI 3계층(100점 · S~D) × 본인 팀 기여 KPI 5종(100점) 2축 교차 진단, 챔프·상성 분석과 개인 미션을 확인합니다.',
  roster:
    '고정 6인 로스터 계정 정보를 관리하고 Riot Match-V5 API에서 자유랭크 5:5 (2인+) 경기를 동기화합니다.',
};

export function findMemberByUrlParam(
  roster: readonly RosterMember[],
  rawParam: string | null
): RosterMember | undefined {
  if (!rawParam) return undefined;
  const target = rawParam.trim();
  if (!target) return undefined;
  return roster.find(
    (member) =>
      member.memberKey === target || member.displayName === target || member.gameName === target
  );
}

export function resolveActiveViewTitle(
  activeView: NavView,
  roster: readonly RosterMember[],
  selectedMemberKey: string
): string {
  if (activeView === 'individual') {
    const member = roster.find((item) => item.memberKey === selectedMemberKey);
    return `${member?.displayName || '멤버'} 개인 성장 페이지`;
  }
  return VIEW_TITLES[activeView];
}
