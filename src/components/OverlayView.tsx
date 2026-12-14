import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Edit3,
  GripHorizontal,
  Lock,
  Minus,
  MousePointerClick,
  Plus,
  Settings,
  Unlock,
  X,
} from 'lucide-react';
import { findActiveLineIndex, parseLrc, parsePlainLyrics } from '../lib/lrcParser';
import {
  BROWSER_CONFIG_EVENT,
  BROWSER_LIBRARY_EVENT,
  BROWSER_PACKS_EVENT,
  BROWSER_PREVIEW_MEDIA_EVENT,
  isTauriRuntime,
  quitApp,
  tauriInvoke,
  tauriListen,
} from '../lib/platform';
import { loadAppConfig, resolveSongLyrics, saveAppConfig } from '../lib/storage';
import { cleanTrackMetadata } from '../lib/titleCleaner';
import { hasNonLatinLetters, transliterateText } from '../lib/transliteration/engine';
import { loadInstalledPackPayloads } from '../lib/transliteration/packCatalog';
import {
  DEFAULT_APP_CONFIG,
  type AppConfig,
  type LyricLine,
  type NowPlayingState,
  type OpenLibraryEditorPayload,
  type SavedLyricsRecord,
  type TransliterationPackPayload,
} from '../types';

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = Number.parseInt(full.slice(0, 2), 16) || 0;
  const g = Number.parseInt(full.slice(2, 4), 16) || 0;
  const b = Number.parseInt(full.slice(4, 6), 16) || 0;
  return `rgba(${r}, ${g}, ${b}, ${Math.min(1, Math.max(0, alpha))})`;
}

interface OverlayViewProps {
  onOpenSettingsBrowser?: (payload?: OpenLibraryEditorPayload) => void;
}

export const OverlayView: React.FC<OverlayViewProps> = ({ onOpenSettingsBrowser }) => {
  const [config, setConfig] = useState<AppConfig>(DEFAULT_APP_CONFIG);
  const [media, setMedia] = useState<NowPlayingState | null>(null);
  const [lyricsRecord, setLyricsRecord] = useState<SavedLyricsRecord | null>(null);
  const [lookupState, setLookupState] = useState<'idle' | 'loading' | 'found' | 'not-found'>(
    'idle'
  );
  const [packs, setPacks] = useState<TransliterationPackPayload[]>([]);
  const [positionMs, setPositionMs] = useState<number>(0);
  const [clickThrough, setClickThrough] = useState<boolean>(false);
  const [libraryVersion, setLibraryVersion] = useState<number>(0);

  const lastTickRef = useRef<number>(Date.now());
  const lastTrackKeyRef = useRef<string>('');
  const lastRawPosRef = useRef<number | null>(null);

  const applyMediaUpdate = (next: NowPlayingState | null) => {
    setMedia(next);
    if (!next) {
      lastTrackKeyRef.current = '';
      lastRawPosRef.current = null;
      setPositionMs(0);
      return;
    }
    const nextTrackKey = `${next.playerName}::${next.title}::${next.artist}`;
    const isSameTrack = nextTrackKey === lastTrackKeyRef.current;
    lastTrackKeyRef.current = nextTrackKey;

    if (!isSameTrack) {
      const initialPos = next.positionMs ?? 0;
      setPositionMs(initialPos);
      lastRawPosRef.current = next.positionMs ?? null;
      lastTickRef.current = Date.now();
    } else if (typeof next.positionMs === 'number' && next.positionMs !== lastRawPosRef.current) {
      setPositionMs(next.positionMs);
      lastRawPosRef.current = next.positionMs;
      lastTickRef.current = Date.now();
    } else {
      lastTickRef.current = Date.now();
    }
  };

  // Load initial config, packs, and OS now-playing snapshot
  useEffect(() => {
    let mounted = true;
    (async () => {
      const [cfg, loadedPacks] = await Promise.all([
        loadAppConfig(),
        loadInstalledPackPayloads(),
      ]);
      if (!mounted) return;
      setConfig(cfg);
      setClickThrough(cfg.clickThrough);
      setPacks(loadedPacks);

      if (isTauriRuntime()) {
        try {
          const initialMedia = await tauriInvoke<NowPlayingState | null>('get_now_playing');
          if (mounted && initialMedia) {
            applyMediaUpdate(initialMedia);
          }
          await tauriInvoke('set_click_through', { locked: cfg.clickThrough });
          await tauriInvoke('set_overlay_always_on_top', { onTop: cfg.alwaysOnTop });
        } catch {
          // Ignore startup IPC errors
        }
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  // Listen to Tauri or browser events for media, config, library, lock, and packs
  useEffect(() => {
    const cleanups: Array<() => void> = [];

    if (isTauriRuntime()) {
      tauriListen<NowPlayingState | null>('media-update', (next) => {
        applyMediaUpdate(next);
      }).then((u) => cleanups.push(u));

      tauriListen<AppConfig>('config-updated', (nextCfg) => {
        setConfig(nextCfg);
        setClickThrough(nextCfg.clickThrough);
      }).then((u) => cleanups.push(u));

      tauriListen<boolean>('overlay-lock-changed', (nextClickThrough) => {
        setClickThrough(nextClickThrough);
        setConfig((prev) => ({ ...prev, clickThrough: nextClickThrough }));
      }).then((u) => cleanups.push(u));

      tauriListen<string>('library-updated', () => {
        setLibraryVersion((v) => v + 1);
      }).then((u) => cleanups.push(u));

      tauriListen<string>('packs-updated', async () => {
        const loaded = await loadInstalledPackPayloads();
        setPacks(loaded);
      }).then((u) => cleanups.push(u));
    } else if (typeof window !== 'undefined') {
      const onMedia = (e: Event) => {
        const detail = (e as CustomEvent<NowPlayingState | null>).detail;
        applyMediaUpdate(detail);
      };
      const onCfg = (e: Event) => {
        const nextCfg = (e as CustomEvent<AppConfig>).detail;
        setConfig(nextCfg);
        setClickThrough(nextCfg.clickThrough);
      };
      const onLib = () => {
        setLibraryVersion((v) => v + 1);
      };
      const onPacks = async () => {
        const loaded = await loadInstalledPackPayloads();
        setPacks(loaded);
      };
      window.addEventListener(BROWSER_PREVIEW_MEDIA_EVENT, onMedia);
      window.addEventListener(BROWSER_CONFIG_EVENT, onCfg);
      window.addEventListener(BROWSER_LIBRARY_EVENT, onLib);
      window.addEventListener(BROWSER_PACKS_EVENT, onPacks);
      cleanups.push(() => {
        window.removeEventListener(BROWSER_PREVIEW_MEDIA_EVENT, onMedia);
        window.removeEventListener(BROWSER_CONFIG_EVENT, onCfg);
        window.removeEventListener(BROWSER_LIBRARY_EVENT, onLib);
        window.removeEventListener(BROWSER_PACKS_EVENT, onPacks);
      });
    }

    return () => {
      cleanups.forEach((fn) => fn());
    };
  }, []);

  // Resolve lyrics only when the playing track or local library changes
  const mediaTitle = media?.title ?? '';
  const mediaArtist = media?.artist ?? '';
  const mediaAlbum = media?.album ?? '';
  const mediaDurationMs = media?.durationMs ?? null;

  useEffect(() => {
    if (!mediaTitle.trim()) {
      setLyricsRecord(null);
      setLookupState('idle');
      return;
    }

    let cancelled = false;
    setLookupState('loading');
    const snapshot: NowPlayingState = {
      playerName: '',
      title: mediaTitle,
      artist: mediaArtist,
      album: mediaAlbum,
      durationMs: mediaDurationMs,
      positionMs: null,
      isPlaying: true,
      updatedAtMs: 0,
      sourcePlatform: '',
    };
    const cfgSnapshot: AppConfig = {
      ...DEFAULT_APP_CONFIG,
      autoCacheLyrics: config.autoCacheLyrics,
      cleanBrowserTitles: config.cleanBrowserTitles,
    };

    resolveSongLyrics(snapshot, cfgSnapshot).then((res) => {
      if (cancelled) return;
      if (res.status === 'found' && res.record) {
        setLyricsRecord(res.record);
        setLookupState('found');
      } else {
        setLyricsRecord(null);
        setLookupState('not-found');
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    mediaTitle,
    mediaArtist,
    mediaAlbum,
    mediaDurationMs,
    libraryVersion,
    config.autoCacheLyrics,
    config.cleanBrowserTitles,
  ]);

  // Smoothly interpolate playback position when playing
  useEffect(() => {
    if (!media?.isPlaying) return;
    lastTickRef.current = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      const delta = now - lastTickRef.current;
      lastTickRef.current = now;
      setPositionMs((prev) => prev + delta);
    }, 150);

    return () => window.clearInterval(timer);
  }, [media?.isPlaying, media?.title]);

  const parsedLines = useMemo<LyricLine[]>(() => {
    if (!lyricsRecord) return [];
    if (lyricsRecord.syncedLyrics.trim()) {
      const synced = parseLrc(lyricsRecord.syncedLyrics);
      if (synced.length > 0) return synced;
    }
    return parsePlainLyrics(lyricsRecord.plainLyrics);
  }, [lyricsRecord]);

  const isSynced = parsedLines.some((l) => l.timeMs !== null);
  const activeIdx = useMemo(() => {
    if (!isSynced) return 0;
    const idx = findActiveLineIndex(parsedLines, positionMs + config.syncOffsetMs);
    return idx >= 0 ? idx : 0;
  }, [isSynced, parsedLines, positionMs, config.syncOffsetMs]);

  const visibleLines = useMemo(() => {
    if (parsedLines.length === 0) return [];
    if (!isSynced || config.appearanceMode === 'plain-scroll') {
      return parsedLines.slice(0, Math.max(config.maxVisibleLines, 8));
    }
    if (config.appearanceMode === 'single-line') {
      return [parsedLines[activeIdx]].filter(Boolean);
    }
    if (config.appearanceMode === 'dual-line') {
      return parsedLines.slice(activeIdx, activeIdx + 2);
    }
    const half = Math.floor(config.maxVisibleLines / 2);
    const start = Math.max(0, activeIdx - half);
    return parsedLines.slice(start, start + config.maxVisibleLines);
  }, [parsedLines, isSynced, activeIdx, config.appearanceMode, config.maxVisibleLines]);

  const renderTranslit = (text: string): string | null => {
    if (config.translitMode === 'off') return null;
    if (config.translitMode === 'non-latin-only-below' && !hasNonLatinLetters(text)) {
      return null;
    }
    return transliterateText(text, packs);
  };

  const handleTogglePositionLock = async () => {
    const updated = { ...config, positionLocked: !config.positionLocked, clickThrough };
    setConfig(updated);
    await saveAppConfig(updated);
  };

  const handleToggleClickThrough = async () => {
    const next = !clickThrough;
    setClickThrough(next);
    const updated = { ...config, clickThrough: next };
    setConfig(updated);
    await saveAppConfig(updated);
    if (isTauriRuntime()) {
      await tauriInvoke('set_click_through', { locked: next });
    }
  };

  const handleOverlayMouseDown = async (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || config.positionLocked || clickThrough) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea')) return;
    if (isTauriRuntime()) {
      try {
        const { getCurrentWindow } = await import('@tauri-apps/api/window');
        await getCurrentWindow().startDragging();
      } catch {
        // Ignore if window dragging isn't supported
      }
    }
  };

  const handleOpenSettings = async () => {
    if (isTauriRuntime()) {
      await tauriInvoke('open_settings_window', { action: null });
    } else if (onOpenSettingsBrowser) {
      onOpenSettingsBrowser();
    }
  };

  const handleOpenManualLyricsEditor = async () => {
    const cleaned = media
      ? config.cleanBrowserTitles
        ? cleanTrackMetadata(media.title, media.artist)
        : { title: media.title.trim(), artist: media.artist.trim() }
      : { title: '', artist: '' };

    const lyricsText = lyricsRecord
      ? lyricsRecord.syncedLyrics || lyricsRecord.plainLyrics
      : '';
    const isSynced = lyricsRecord ? Boolean(lyricsRecord.syncedLyrics.trim()) : true;

    const payload: OpenLibraryEditorPayload = {
      tab: 'library',
      prefill: {
        title: lyricsRecord?.title || cleaned.title,
        artist: lyricsRecord?.artist ?? cleaned.artist,
        album: lyricsRecord?.album ?? media?.album ?? '',
        lyricsText,
        isSynced,
      },
    };

    if (isTauriRuntime()) {
      await tauriInvoke('open_settings_window', { action: payload });
    } else if (onOpenSettingsBrowser) {
      onOpenSettingsBrowser(payload);
    }
  };

  const handleAdjustOffset = async (deltaMs: number) => {
    const updated = { ...config, syncOffsetMs: config.syncOffsetMs + deltaMs, clickThrough };
    setConfig(updated);
    await saveAppConfig(updated);
  };

  // Prevent transparent background clicks from leaking through on Windows when click-through is OFF
  const effectiveBgOpacity =
    !clickThrough && config.backgroundOpacity <= 0 ? 0.01 : config.backgroundOpacity;

  const textShadowStyle = useMemo(() => {
    const parts: string[] = [];
    if (config.textOutline) {
      parts.push(
        '-1px -1px 0 rgba(0,0,0,0.85)',
        '1px -1px 0 rgba(0,0,0,0.85)',
        '-1px 1px 0 rgba(0,0,0,0.85)',
        '1px 1px 0 rgba(0,0,0,0.85)'
      );
    }
    if (config.textShadow) {
      parts.push('0 3px 12px rgba(0,0,0,0.75)');
    }
    return parts.join(', ');
  }, [config.textOutline, config.textShadow]);

  return (
    <div
      className={`overlay-root ${config.positionLocked ? 'pos-locked' : 'draggable'} ${clickThrough ? 'click-through' : ''}`}
      onMouseDown={handleOverlayMouseDown}
      style={{
        backgroundColor: hexToRgba(config.backgroundColor, effectiveBgOpacity),
        backdropFilter:
          config.backdropBlurPx > 0 && config.backgroundOpacity > 0
            ? `blur(${config.backdropBlurPx}px)`
            : 'none',
        borderRadius: `${config.borderRadiusPx}px`,
        fontFamily: config.fontFamily,
        textAlign: config.textAlign,
      }}
    >
      {!clickThrough && (
        <div className="overlay-toolbar">
          <div
            className="overlay-drag-pill"
            style={{ cursor: config.positionLocked ? 'default' : 'grab' }}
          >
            <GripHorizontal size={13} />
            <span>{config.positionLocked ? 'Position Locked' : 'Drag Anywhere'}</span>
          </div>

          <div className="overlay-actions">
            <button
              className="icon-btn"
              title="Lyrics earlier (-250ms)"
              onClick={() => handleAdjustOffset(-250)}
            >
              <Minus size={12} />
            </button>
            <span style={{ fontSize: 10, color: '#94a3b8' }}>
              {config.syncOffsetMs >= 0 ? `+${config.syncOffsetMs}` : config.syncOffsetMs}ms
            </span>
            <button
              className="icon-btn"
              title="Lyrics later (+250ms)"
              onClick={() => handleAdjustOffset(250)}
            >
              <Plus size={12} />
            </button>
            <button
              className="icon-btn"
              title="Edit / Add manual lyrics"
              onClick={handleOpenManualLyricsEditor}
            >
              <Edit3 size={12} />
            </button>
            <button
              className={`icon-btn ${config.positionLocked ? 'active' : ''}`}
              aria-pressed={config.positionLocked}
              title={
                config.positionLocked
                  ? 'Unlock Overlay Position (allow dragging)'
                  : 'Lock Overlay Position (disable dragging)'
              }
              onClick={handleTogglePositionLock}
            >
              {config.positionLocked ? <Lock size={12} /> : <Unlock size={12} />}
            </button>
            <button
              className="icon-btn"
              title="Enable Click-Through Pass-Through (Alt+Shift+L to undo)"
              onClick={handleToggleClickThrough}
            >
              <MousePointerClick size={12} />
            </button>
            <button className="icon-btn" title="Open Settings" onClick={handleOpenSettings}>
              <Settings size={12} />
            </button>
            <button
              className="icon-btn icon-btn-danger"
              title="Close Application"
              onClick={() => quitApp()}
            >
              <X size={12} />
            </button>
          </div>
        </div>
      )}

      {config.showTrackHeader && media && (
        <div className="overlay-track-meta" style={{ color: config.inactiveLineColor }}>
          {media.artist ? `${media.artist} — ${media.title}` : media.title}
          {lyricsRecord?.isManual ? ' • Manual' : lyricsRecord ? ' • Cached/LRCLIB' : ''}
        </div>
      )}

      {!media && (
        <div className="overlay-empty" style={{ color: config.inactiveLineColor }}>
          Waiting for media playback (Spotify, YouTube, Apple Music, VLC)...
          {!clickThrough && (
            <div>
              <button className="overlay-link-btn" onClick={handleOpenSettings}>
                Open Settings & Library
              </button>
            </div>
          )}
        </div>
      )}

      {media && lookupState === 'loading' && (
        <div className="overlay-empty" style={{ color: config.inactiveLineColor }}>
          Searching lyrics for "{media.title}"...
        </div>
      )}

      {media && lookupState === 'not-found' && (
        <div className="overlay-empty" style={{ color: config.inactiveLineColor }}>
          No lyrics found for "{media.title}".
          {!clickThrough && (
            <div>
              <button className="overlay-link-btn" onClick={handleOpenManualLyricsEditor}>
                Add Manual Lyrics
              </button>
            </div>
          )}
        </div>
      )}

      {media && lookupState === 'found' && visibleLines.length > 0 && (
        <div className="overlay-lyrics-stack">
          {visibleLines.map((line, i) => {
            const isActive =
              !isSynced || config.appearanceMode === 'plain-scroll'
                ? i === 0
                : parsedLines.indexOf(line) === activeIdx;
            const translit = renderTranslit(line.text);
            const showPrimary = !(config.translitMode === 'replace' && translit);

            return (
              <div
                key={`${line.timeMs ?? 'p'}-${i}-${line.text}`}
                className="lyric-line-block"
                style={{
                  lineHeight: config.lineSpacing,
                  textShadow: textShadowStyle,
                  opacity: isActive ? 1 : 0.65,
                }}
              >
                {showPrimary && (
                  <div
                    style={{
                      fontSize: `${config.fontSizePx}px`,
                      fontWeight: config.fontWeight,
                      color: isActive ? config.activeLineColor : config.inactiveLineColor,
                    }}
                  >
                    {line.text}
                  </div>
                )}

                {translit && (
                  <div
                    className="lyric-translit"
                    style={{
                      fontSize: `${Math.round(config.fontSizePx * config.translitScale)}px`,
                      color:
                        config.translitMode === 'replace'
                          ? isActive
                            ? config.activeLineColor
                            : config.inactiveLineColor
                          : config.translitColor,
                    }}
                  >
                    {translit}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
