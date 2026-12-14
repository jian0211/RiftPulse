export const queryKeys = {
  workspace: ['workspace'] as const,
  coachState: ['coachState'] as const,
  matchComp: (matchId: string) => ['match', matchId, 'compAnalysis'] as const,
  matchDeepReview: (matchId: string) => ['match', matchId, 'deepReview'] as const,
  matchStoryFeedback: (matchId: string) => ['match', matchId, 'storyFeedback'] as const,
  matchVisionTimeline: (matchId: string) => ['match', matchId, 'visionTimeline'] as const,
} as const;
