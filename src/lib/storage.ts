import {
  DEFAULT_APP_CONFIG,
  type AppConfig,
  type NowPlayingState,
  type SavedLyricsRecord,
} from '../types';
import { fetchLyricsFromLrclib } from './lrclib';
import {
  BROWSER_CONFIG_EVENT,
  BROWSER_LIBRARY_EVENT,
  isTauriRuntime,
  tauriEmit,
  tauriInvoke,
} from './platform';
import { cleanTrackMetadata, makeSongKey } from './titleCleaner';

const CONFIG_STORAGE_KEY = 'insing:app-config:v1';
const LIBRARY_STORAGE_KEY = 'insing:lyrics-library:v1';

// In-memory fallback for Node/Vitest when window.localStorage is unavailable
const memoryStorage = new Map<string, string>();

function readBrowserKey(key: string): string | null {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage.getItem(key);
  }
  return memoryStorage.get(key) ?? null;
}

function writeBrowserKey(key: string, value: string): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(key, value);
  } else {
    memoryStorage.set(key, value);
  }
}

export async function loadAppConfig(): Promise<AppConfig> {
  try {
    let raw: string | null = null;
    if (isTauriRuntime()) {
      raw = await tauriInvoke<string | null>('load_app_config');
    } else {
      raw = readBrowserKey(CONFIG_STORAGE_KEY);
    }
    if (!raw) return { ...DEFAULT_APP_CONFIG };
    const parsed = JSON.parse(raw) as Partial<AppConfig>;
    return { ...DEFAULT_APP_CONFIG, ...parsed };
  } catch {
    return { ...DEFAULT_APP_CONFIG };
  }
}

export async function saveAppConfig(config: AppConfig): Promise<void> {
  const json = JSON.stringify(config, null, 2);
  if (isTauriRuntime()) {
    await tauriInvoke<void>('save_app_config', { configJson: json });
    await tauriEmit('config-updated', config);
  } else {
    writeBrowserKey(CONFIG_STORAGE_KEY, json);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(BROWSER_CONFIG_EVENT, { detail: config }));
    }
  }
}

function readBrowserLibrary(): Record<string, SavedLyricsRecord> {
  const raw = readBrowserKey(LIBRARY_STORAGE_KEY);
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<string, SavedLyricsRecord>;
  } catch {
    return {};
  }
}

function writeBrowserLibrary(db: Record<string, SavedLyricsRecord>): void {
  writeBrowserKey(LIBRARY_STORAGE_KEY, JSON.stringify(db));
}

export async function loadLyricsLibrary(): Promise<SavedLyricsRecord[]> {
  if (isTauriRuntime()) {
    return tauriInvoke<SavedLyricsRecord[]>('load_lyrics_library');
  }
  const db = readBrowserLibrary();
  return Object.values(db).sort((a, b) => b.updatedAtMs - a.updatedAtMs);
}

export async function getSavedLyrics(songKey: string): Promise<SavedLyricsRecord | null> {
  if (!songKey) return null;
  if (isTauriRuntime()) {
    return tauriInvoke<SavedLyricsRecord | null>('get_saved_lyrics', { songKey });
  }
  const db = readBrowserLibrary();
  return db[songKey] ?? null;
}

export async function saveLyricsRecord(record: SavedLyricsRecord): Promise<void> {
  if (isTauriRuntime()) {
    await tauriInvoke<void>('save_lyrics_record', { record });
    await tauriEmit('library-updated', record.songKey);
  } else {
    const db = readBrowserLibrary();
    db[record.songKey] = record;
    writeBrowserLibrary(db);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(BROWSER_LIBRARY_EVENT, { detail: record.songKey }));
    }
  }
}

export async function deleteLyricsRecord(songKey: string): Promise<void> {
  if (isTauriRuntime()) {
    await tauriInvoke<void>('delete_lyrics_record', { songKey });
    await tauriEmit('library-updated', songKey);
  } else {
    const db = readBrowserLibrary();
    delete db[songKey];
    writeBrowserLibrary(db);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(BROWSER_LIBRARY_EVENT, { detail: songKey }));
    }
  }
}

export interface ResolveLyricsResult {
  status: 'found' | 'not-found';
  fromCache: boolean;
  songKey: string;
  cleanedTitle: string;
  cleanedArtist: string;
  record: SavedLyricsRecord | null;
}

export type LyricsFetcher = typeof fetchLyricsFromLrclib;

/**
 * Resolves lyrics for a playing track:
 * 1. Checks local cache / manual overrides first (instant offline hit).
 * 2. Otherwise queries free LRCLIB API.
 * 3. Automatically saves fetched lyrics locally when `config.autoCacheLyrics` is enabled.
 */
export async function resolveSongLyrics(
  media: NowPlayingState,
  config: AppConfig,
  fetcher: LyricsFetcher = fetchLyricsFromLrclib
): Promise<ResolveLyricsResult> {
  const cleaned = config.cleanBrowserTitles
    ? cleanTrackMetadata(media.title, media.artist)
    : { title: media.title.trim(), artist: media.artist.trim() };

  const songKey = makeSongKey(cleaned.title, cleaned.artist);
  const rawKey = makeSongKey(media.title, media.artist);

  // Check cleaned key first, then raw key (in case user saved manual lyrics under raw title)
  const localMatch =
    (await getSavedLyrics(songKey)) ??
    (rawKey !== songKey ? await getSavedLyrics(rawKey) : null);

  if (localMatch) {
    return {
      status: 'found',
      fromCache: true,
      songKey: localMatch.songKey,
      cleanedTitle: cleaned.title,
      cleanedArtist: cleaned.artist,
      record: localMatch,
    };
  }

  const durationSec =
    typeof media.durationMs === 'number' && media.durationMs > 0
      ? media.durationMs / 1000
      : undefined;

  const remote = await fetcher({
    title: cleaned.title,
    artist: cleaned.artist,
    album: media.album,
    durationSec,
  });

  if (!remote || (!remote.syncedLyrics && !remote.plainLyrics)) {
    return {
      status: 'not-found',
      fromCache: false,
      songKey,
      cleanedTitle: cleaned.title,
      cleanedArtist: cleaned.artist,
      record: null,
    };
  }

  const record: SavedLyricsRecord = {
    songKey,
    title: cleaned.title || remote.trackName,
    artist: cleaned.artist || remote.artistName,
    album: media.album || remote.albumName || '',
    durationSec: durationSec ?? remote.duration ?? null,
    plainLyrics: remote.plainLyrics ?? '',
    syncedLyrics: remote.syncedLyrics ?? '',
    source: 'lrclib',
    isManual: false,
    updatedAtMs: Date.now(),
  };

  if (config.autoCacheLyrics) {
    await saveLyricsRecord(record);
  }

  return {
    status: 'found',
    fromCache: false,
    songKey,
    cleanedTitle: cleaned.title,
    cleanedArtist: cleaned.artist,
    record,
  };
}
