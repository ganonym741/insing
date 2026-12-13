export interface LrclibResponse {
  id: number;
  trackName: string;
  artistName: string;
  albumName?: string;
  duration?: number;
  instrumental?: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
}

const LRCLIB_BASE = 'https://lrclib.net/api';
const CLIENT_HEADER = 'Insing v0.1.0 (https://github.com/insing-app/insing)';

function lrclibHeaders(): Record<string, string> {
  return {
    'Lrclib-Client': CLIENT_HEADER,
  };
}

/**
 * Fetches lyrics from the free public LRCLIB API.
 * Tries exact `/api/get` first (when artist + title are known), then falls back to `/api/search`.
 */
export async function fetchLyricsFromLrclib(params: {
  title: string;
  artist: string;
  album?: string;
  durationSec?: number | null;
}): Promise<LrclibResponse | null> {
  const { title, artist, album, durationSec } = params;
  if (!title.trim()) return null;

  // 1. Exact lookup when both title and artist are present
  if (artist.trim()) {
    const qs = new URLSearchParams({
      track_name: title,
      artist_name: artist,
    });
    if (album?.trim()) qs.set('album_name', album);
    if (typeof durationSec === 'number' && durationSec > 0) {
      qs.set('duration', String(Math.round(durationSec)));
    }

    try {
      const resp = await fetch(`${LRCLIB_BASE}/get?${qs.toString()}`, {
        headers: lrclibHeaders(),
      });
      if (resp.ok) {
        const data = (await resp.json()) as LrclibResponse;
        if (data.syncedLyrics || data.plainLyrics) {
          return data;
        }
      }
    } catch {
      // Fall through to search endpoint
    }
  }

  // 2. Fallback fuzzy search
  const searchQs = new URLSearchParams();
  if (artist.trim()) {
    searchQs.set('track_name', title);
    searchQs.set('artist_name', artist);
  } else {
    searchQs.set('q', title);
  }

  try {
    const resp = await fetch(`${LRCLIB_BASE}/search?${searchQs.toString()}`, {
      headers: lrclibHeaders(),
    });
    if (!resp.ok) return null;
    let results = (await resp.json()) as LrclibResponse[];

    // If structured track_name+artist_name returned empty, try free-text `q` with artist+title
    if ((!Array.isArray(results) || results.length === 0) && artist.trim()) {
      const freeResp = await fetch(
        `${LRCLIB_BASE}/search?q=${encodeURIComponent(`${artist} ${title}`)}`,
        { headers: lrclibHeaders() }
      );
      if (freeResp.ok) {
        results = (await freeResp.json()) as LrclibResponse[];
      }
    }

    // Final fallback: YouTube covers / uploader channel names often mismatch artist, so search by title alone
    if ((!Array.isArray(results) || results.length === 0) && artist.trim()) {
      const titleOnlyResp = await fetch(
        `${LRCLIB_BASE}/search?q=${encodeURIComponent(title)}`,
        { headers: lrclibHeaders() }
      );
      if (titleOnlyResp.ok) {
        results = (await titleOnlyResp.json()) as LrclibResponse[];
      }
    }

    if (!Array.isArray(results) || results.length === 0) return null;

    // Prefer entries that have syncedLyrics, exact title match, and closest duration
    const withLyrics = results.filter((r) => Boolean(r.syncedLyrics || r.plainLyrics));
    if (withLyrics.length === 0) return null;

    const normTitle = title.trim().toLowerCase();
    withLyrics.sort((a, b) => {
      const aExact = a.trackName?.trim().toLowerCase() === normTitle ? 1 : 0;
      const bExact = b.trackName?.trim().toLowerCase() === normTitle ? 1 : 0;
      if (aExact !== bExact) return bExact - aExact;

      const aSynced = a.syncedLyrics ? 1 : 0;
      const bSynced = b.syncedLyrics ? 1 : 0;
      if (aSynced !== bSynced) return bSynced - aSynced;

      if (typeof durationSec === 'number' && durationSec > 0) {
        const aDiff = Math.abs((a.duration ?? durationSec) - durationSec);
        const bDiff = Math.abs((b.duration ?? durationSec) - durationSec);
        return aDiff - bDiff;
      }
      return 0;
    });

    return withLyrics[0];
  } catch {
    return null;
  }
}
