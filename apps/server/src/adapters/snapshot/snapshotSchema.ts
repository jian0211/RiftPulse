import { DomainError } from '@riftpulse/domain';
import { z } from 'zod';

const snapshotRegionCodeSchema = z.enum(['kr', 'na', 'eu', 'sea']);

const publicRosterMemberSchema = z
  .object({
    memberKey: z.string().min(1),
    displayName: z.string().min(1),
    gameName: z.string().min(1),
    tagLine: z.string().min(1),
  })
  .strict();

export const staticSnapshotSchema = z.object({
  generatedAt: z.string().min(1),
  ddragonVersion: z.string().min(1),
  workspace: z.object({
    team: z
      .object({
        id: z.string().min(1),
        name: z.string().min(1),
        region: snapshotRegionCodeSchema,
        roster: z.array(publicRosterMemberSchema).min(1),
        lastSyncedAt: z.string().nullable(),
        riotKeyConfigured: z.literal(false),
        ddragonVersion: z.string().optional(),
      })
      .strict(),
    matches: z.array(z.record(z.string(), z.unknown())),
    actions: z.array(z.record(z.string(), z.unknown())),
  }),
  coachState: z.object({
    latestReport: z.record(z.string(), z.unknown()).nullable(),
    messages: z.array(z.record(z.string(), z.unknown())),
    storedMatchCount: z.number().int().min(0),
    geminiConfigured: z.literal(false),
  }),
  compAnalyses: z.record(z.string(), z.record(z.string(), z.unknown())),
  deepReviews: z.record(z.string(), z.record(z.string(), z.unknown())),
  storyFeedbacks: z.record(z.string(), z.record(z.string(), z.unknown())),
});

export type ValidatedStaticSnapshot = z.output<typeof staticSnapshotSchema>;

export function validateStaticSnapshot<TSnapshot>(snapshot: TSnapshot): TSnapshot {
  const parsed = staticSnapshotSchema.safeParse(snapshot);
  if (!parsed.success) {
    throw new DomainError(
      'INVALID_INPUT',
      '정적 스냅샷이 공개 스키마 또는 개인정보 보호 규칙(puuid·서버 키 비노출)을 위반했습니다.',
      { details: { issues: parsed.error.issues } }
    );
  }
  return snapshot;
}
