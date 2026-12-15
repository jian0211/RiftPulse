export { buildStoryBeats } from './model/buildStoryBeats.ts';
export { buildVisionDatasetFromAnalyzedMatch } from './model/fallbackVisionDataset.ts';
export { buildParticipantsMetaFromMatch } from './model/matchParticipantsMeta.ts';
export { resolveParticipantStateAt, sampleParticipantTrail } from './model/participantTracks.ts';
export { buildStoryBeatFactSheet } from './model/storyBeatFacts.ts';
export type { StoryBeatFactSheet } from './model/storyBeatTypes.ts';
export {
  buildStoryChapterBindings,
  getAntiPatternKoreanLabel,
  type PlaybackZone,
  resolveTimelinePlaybackContext,
  type StoryChapterBinding,
  type TimelinePlaybackContext,
} from './model/storyVisionBridge.ts';
export { parseRiotTimelineToVisionDataset } from './model/visionAnalyzer.ts';
export type {
  ResolvedParticipantState,
  VisionDeathEvent,
  VisionIntentId,
  VisionObjectiveEvent,
  VisionParticipantMeta,
  VisionPerspectiveMode,
  VisionSide,
  VisionWardRecord,
  VisionZonePolygon,
} from './model/visionCoreTypes.ts';
export type {
  RiotMatchTimelineRaw,
  VisionAnalysisDataset,
  VisionBlindSpotWindow,
  VisionTimelineFeedItem,
} from './model/visionDatasetTypes.ts';
export { formatClock, interpolateGoldDiffAt } from './model/visionPrimitives.ts';
export {
  distance2D,
  getIntentZonesForSide,
  PIT_CENTERS,
  projectToSvg1000,
  VISION_INTENT_GUIDES,
  type VisionIntentGuideMeta,
} from './model/visionZones.ts';
