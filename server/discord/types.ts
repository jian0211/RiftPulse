export type VoiceSessionStatus =
  | 'recording'
  | 'transcribing'
  | 'reviewing'
  | 'completed'
  | 'failed';

export interface DiscordMemberLink {
  discordUserId: string;
  teamId: string;
  memberKey: string;
  discordUsername: string;
  updatedAt: string;
}

export interface VoiceSession {
  id: string;
  teamId: string;
  guildId: string;
  voiceChannelId: string;
  textChannelId: string;
  startedByDiscordId: string;
  startedAt: number;
  endedAt: number | null;
  matchId: string | null;
  status: VoiceSessionStatus;
  createdAt: string;
}

export interface VoiceUtterance {
  id: number;
  sessionId: string;
  discordUserId: string;
  memberKey: string | null;
  speakerName: string;
  startedAt: number;
  endedAt: number;
  durationMs: number;
  gameTimeSec: number | null;
  text: string;
  createdAt: string;
}

export interface CommsReviewKeyMoment {
  timeLabel: string;
  title: string;
  whatHappened: string;
  commsAnalysis: string;
  tip: string;
}

export interface CommsReviewBestCall {
  timeLabel: string;
  speaker: string;
  quoteOrSummary: string;
  praise: string;
}

export interface SpeakerBalanceItem {
  speakerName: string;
  memberKey: string | null;
  utteranceCount: number;
  talkDurationSec: number;
  talkSharePct: number;
}

export interface CommsReview {
  sessionId: string;
  matchId: string | null;
  matchLinked: boolean;
  generatedAt: string;
  headline: string;
  keyMoments: CommsReviewKeyMoment[];
  bestCall: CommsReviewBestCall;
  nextGameAction: string;
  commsBalanceNote: string;
  speakerBalance: SpeakerBalanceItem[];
  totalUtterances: number;
}

export interface AudioSegmentInput {
  discordUserId: string;
  memberKey: string | null;
  speakerName: string;
  startedAt: number;
  endedAt: number;
  pcm16kMono: Buffer;
}

export interface TranscribedSegment {
  discordUserId: string;
  memberKey: string | null;
  speakerName: string;
  startedAt: number;
  endedAt: number;
  durationMs: number;
  text: string;
}

export interface SttProvider {
  readonly name: string;
  transcribeBatch(segments: AudioSegmentInput[]): Promise<TranscribedSegment[]>;
}
