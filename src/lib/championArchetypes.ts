import {
  analyzeCompIdentity,
  analyzeDraftXRay as analyzeDomainDraftXRay,
  computeArchetypeRadarScores,
  resolveChampionArchetypeId,
  resolveChampionDamageType,
  type DamageProfileType,
} from '@riftpulse/domain';
import {
  ARCHETYPE_CATALOG,
  getChampionArchetypeInfo,
  toArchetypeRadarView,
  toCompIdentityView,
  toDraftXRayView,
  type ArchetypeRadarPoint,
  type CompIdentityProfile,
  type CompXRaySideMetrics,
  type DraftXRayComparison,
} from '@riftpulse/web/entities/champion-archetype';
import type {
  ChampionArchetypeId,
  ChampionArchetypeInfo,
  Role,
} from '../types/analytics.ts';

export {
  ARCHETYPE_CATALOG,
  resolveChampionDamageType,
  type ArchetypeRadarPoint,
  type CompIdentityProfile,
  type CompXRaySideMetrics,
  type DamageProfileType,
  type DraftXRayComparison,
};

export function resolveChampionArchetype(
  championName: string,
  role: Role
): ChampionArchetypeInfo {
  const id = resolveChampionArchetypeId(championName, role);
  return getChampionArchetypeInfo(id);
}

export function analyzeTeamCompIdentity(
  slots: Array<{ championName: string; role: Role }>
): CompIdentityProfile {
  return toCompIdentityView(analyzeCompIdentity(slots));
}

export function getArchetypeRadarData(
  role: Role,
  archetypeId: ChampionArchetypeId
): ArchetypeRadarPoint[] {
  return toArchetypeRadarView(computeArchetypeRadarScores(role, archetypeId));
}

export function analyzeDraftXRay(
  allySlots: Array<{ championName: string; role: Role }>,
  enemySlots?: Array<{ championName: string; role: Role }>
): DraftXRayComparison {
  return toDraftXRayView(analyzeDomainDraftXRay(allySlots, enemySlots));
}
