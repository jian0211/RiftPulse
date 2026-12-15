import {
  analyzeCompIdentity,
  analyzeDraftXRay as analyzeDomainDraftXRay,
  computeArchetypeRadarScores,
  resolveChampionArchetypeId,
} from '@riftpulse/domain';
import type { ChampionArchetypeId, Role } from '../../../shared/model/index.ts';
import { type ChampionArchetypeInfo, getChampionArchetypeInfo } from './archetypeCatalog.ts';
import { type CompIdentityProfile, toCompIdentityView } from './presentCompIdentity.ts';
import {
  type ArchetypeRadarPoint,
  type DraftXRayComparison,
  toArchetypeRadarView,
  toDraftXRayView,
} from './presentDraftXray.ts';

export function resolveChampionArchetype(championName: string, role: Role): ChampionArchetypeInfo {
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
