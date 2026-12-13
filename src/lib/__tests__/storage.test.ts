import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_APP_CONFIG, type NowPlayingState } from '../../types';
import {
  deleteLyricsRecord,
  resolveSongLyrics,
  saveLyricsRecord,
} from '../storage';
import { makeSongKey } from '../titleCleaner';

const sampleMedia: NowPlayingState = {
  playerName: 'Spotify',
  title: 'Test Track (Official Video)',
  artist: 'Test Artist',
  album: 'Test Album',
  durationMs: 180000,
  positionMs: 0,
  isPlaying: true,
  updatedAtMs: 1000,
  sourcePlatform: 'windows-smtc',
};

describe('storage and lyrics resolution', () => {
  it('auto-caches fetched lyrics so subsequent plays do not refetch', async () => {
    const key = makeSongKey('Test Track', 'Test Artist');
    await deleteLyricsRecord(key);

    const fetcher = vi.fn().mockResolvedValue({
      id: 42,
      trackName: 'Test Track',
      artistName: 'Test Artist',
      plainLyrics: 'Hello world',
      syncedLyrics: '[00:01.00]Hello world',
    });

    const first = await resolveSongLyrics(
      sampleMedia,
      { ...DEFAULT_APP_CONFIG, autoCacheLyrics: true },
      fetcher
    );
    expect(first.status).toBe('found');
    expect(first.fromCache).toBe(false);
    expect(fetcher).toHaveBeenCalledTimes(1);

    const second = await resolveSongLyrics(
      sampleMedia,
      { ...DEFAULT_APP_CONFIG, autoCacheLyrics: true },
      fetcher
    );
    expect(second.status).toBe('found');
    expect(second.fromCache).toBe(true);
    expect(second.record?.syncedLyrics).toBe('[00:01.00]Hello world');
    expect(fetcher).toHaveBeenCalledTimes(1);

    await deleteLyricsRecord(key);
  });

  it('uses manual song config override even when remote source is unavailable', async () => {
    const key = makeSongKey('Rare Indie Song', 'Unknown Band');
    await deleteLyricsRecord(key);

    await saveLyricsRecord({
      songKey: key,
      title: 'Rare Indie Song',
      artist: 'Unknown Band',
      album: '',
      durationSec: null,
      plainLyrics: 'Custom manual lyrics line',
      syncedLyrics: '',
      source: 'manual',
      isManual: true,
      updatedAtMs: Date.now(),
    });

    const failingFetcher = vi.fn().mockResolvedValue(null);
    const result = await resolveSongLyrics(
      {
        ...sampleMedia,
        title: 'Rare Indie Song',
        artist: 'Unknown Band',
      },
      DEFAULT_APP_CONFIG,
      failingFetcher
    );

    expect(result.status).toBe('found');
    expect(result.fromCache).toBe(true);
    expect(result.record?.isManual).toBe(true);
    expect(result.record?.plainLyrics).toBe('Custom manual lyrics line');
    expect(failingFetcher).not.toHaveBeenCalled();

    await deleteLyricsRecord(key);
  });
});
