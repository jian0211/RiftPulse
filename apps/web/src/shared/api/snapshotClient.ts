import { ApiError } from './apiError.ts';

export interface LoadSnapshotOptions {
  bustCache?: boolean;
  baseUrl?: string;
}

let cachedSnapshotPromise: Promise<unknown> | null = null;
let cachedSnapshotUrl: string | null = null;

function resolveSnapshotUrl(baseUrl?: string): string {
  const envBase =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.BASE_URL === 'string'
      ? import.meta.env.BASE_URL
      : '/';
  const rawBase = baseUrl ?? envBase;
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  return `${normalizedBase}snapshot.json`;
}

export function loadStaticSnapshot<TSnapshot>(
  options: LoadSnapshotOptions = {}
): Promise<TSnapshot> {
  const bustCache = Boolean(options.bustCache);
  const canonicalUrl = resolveSnapshotUrl(options.baseUrl);
  const cacheMismatch = cachedSnapshotUrl !== canonicalUrl;

  if (!cachedSnapshotPromise || bustCache || cacheMismatch) {
    const requestUrl = bustCache ? `${canonicalUrl}?t=${Date.now()}` : canonicalUrl;
    cachedSnapshotUrl = canonicalUrl;
    cachedSnapshotPromise = fetch(requestUrl, {
      cache: bustCache ? 'no-store' : 'default',
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new ApiError(
            res.status,
            '정적 스냅샷 데이터를 불러오지 못했습니다.',
            'SNAPSHOT_LOAD_FAILED'
          );
        }
        return (await res.json()) as TSnapshot;
      })
      .catch((err) => {
        cachedSnapshotPromise = null;
        cachedSnapshotUrl = null;
        throw err;
      });
  }
  return cachedSnapshotPromise as Promise<TSnapshot>;
}

export function reloadStaticSnapshotCache<TSnapshot>(baseUrl?: string): Promise<TSnapshot> {
  return loadStaticSnapshot<TSnapshot>({ bustCache: true, baseUrl });
}
