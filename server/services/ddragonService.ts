import { DEFAULT_DDRAGON_VERSION } from '../../src/lib/constants.ts';

export { DEFAULT_DDRAGON_VERSION };

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 5_000;

let cachedVersion = DEFAULT_DDRAGON_VERSION;
let fetchedAt = 0;
let inflightPromise: Promise<string> | null = null;

export function getCachedDdragonVersion(): string {
  return cachedVersion;
}

export async function getLatestDdragonVersion(): Promise<string> {
  if (fetchedAt > 0 && Date.now() - fetchedAt < CACHE_TTL_MS) {
    return cachedVersion;
  }
  if (inflightPromise) {
    return inflightPromise;
  }

  inflightPromise = (async () => {
    try {
      const res = await fetch('https://ddragon.leagueoflegends.com/api/versions.json', {
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (res.ok) {
        const versions = (await res.json()) as string[];
        if (Array.isArray(versions) && versions[0]) {
          cachedVersion = String(versions[0]);
          fetchedAt = Date.now();
        }
      }
    } catch {
      // Keep cached fallback version
    } finally {
      inflightPromise = null;
    }
    return cachedVersion;
  })();

  return inflightPromise;
}
