import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowUpCircle,
  CheckCircle2,
  Coffee,
  Download,
  ExternalLink,
  FileText,
  Heart,
  Languages,
  Music,
  Palette,
  Play,
  PlusCircle,
  Power,
  RefreshCw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  BROWSER_PREVIEW_MEDIA_EVENT,
  dispatchBrowserMedia,
  isTauriRuntime,
  openExternalUrl,
  quitApp,
  tauriInvoke,
  tauriListen,
} from '../lib/platform';
import {
  deleteLyricsRecord,
  getSavedLyrics,
  loadAppConfig,
  loadLyricsLibrary,
  saveAppConfig,
  saveLyricsRecord,
} from '../lib/storage';
import { cleanTrackMetadata, makeSongKey } from '../lib/titleCleaner';
import { transliterateText } from '../lib/transliteration/engine';
import {
  installPackFromCatalog,
  listInstalledPacks,
  loadInstalledPackPayloads,
  PACK_CATALOG,
  removeInstalledPack,
  savePackPayload,
} from '../lib/transliteration/packCatalog';
import {
  checkForAppUpdates,
  getAppVersion,
  GITHUB_RELEASES_PAGE_URL,
  type UpdateCheckResult,
} from '../lib/updater';
import {
  DEFAULT_APP_CONFIG,
  type AppConfig,
  type AppearanceMode,
  type InstalledPackMeta,
  type NowPlayingState,
  type OpenLibraryEditorPayload,
  type SavedLyricsRecord,
  type SettingsTabId,
  type TextAlign,
  type TransliterationDisplayMode,
  type TransliterationPackPayload,
} from '../types';

type TabId = SettingsTabId;

const FONT_PRESETS = [
  { label: 'Inter / System Sans', value: 'Inter, "Segoe UI", system-ui, -apple-system, sans-serif' },
  { label: 'Georgia / Serif', value: 'Georgia, "Times New Roman", serif' },
  { label: 'JetBrains / Monospace', value: '"JetBrains Mono", Consolas, monospace' },
  { label: 'Trebuchet / Rounded Sans', value: '"Trebuchet MS", "Segoe UI", sans-serif' },
];

const SAMPLE_TRACKS: Array<{ label: string; media: NowPlayingState }> = [
  {
    label: 'English (Fleetwood Mac)',
    media: {
      playerName: 'Spotify',
      title: 'The Chain (Remastered)',
      artist: 'Fleetwood Mac',
      album: 'Rumours',
      durationMs: 269000,
      positionMs: 12000,
      isPlaying: true,
      updatedAtMs: Date.now(),
      sourcePlatform: 'preview',
    },
  },
  {
    label: 'Chinese (Jay Chou)',
    media: {
      playerName: 'YouTube',
      title: '周杰倫 - 晴天 (Official MV)',
      artist: '',
      album: '',
      durationMs: 269000,
      positionMs: 10000,
      isPlaying: true,
      updatedAtMs: Date.now(),
      sourcePlatform: 'preview',
    },
  },
  {
    label: 'Japanese (YOASOBI)',
    media: {
      playerName: 'Spotify',
      title: '夜に駆ける',
      artist: 'YOASOBI',
      album: 'THE BOOK',
      durationMs: 261000,
      positionMs: 10000,
      isPlaying: true,
      updatedAtMs: Date.now(),
      sourcePlatform: 'preview',
    },
  },
  {
    label: 'Korean (IU)',
    media: {
      playerName: 'Apple Music',
      title: '밤편지',
      artist: 'IU',
      album: 'Palette',
      durationMs: 253000,
      positionMs: 10000,
      isPlaying: true,
      updatedAtMs: Date.now(),
      sourcePlatform: 'preview',
    },
  },
];

interface SettingsViewProps {
  initialAction?: OpenLibraryEditorPayload | null;
  onActionConsumed?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  initialAction,
  onActionConsumed,
}) => {
  const [activeTab, setActiveTab] = useState<TabId>('appearance');
  const [config, setConfig] = useState<AppConfig>(DEFAULT_APP_CONFIG);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Lyrics Library & Manual Editor state
  const [library, setLibrary] = useState<SavedLyricsRecord[]>([]);
  const [libraryFilter, setLibraryFilter] = useState('');
  const [editorTitle, setEditorTitle] = useState('');
  const [editorArtist, setEditorArtist] = useState('');
  const [editorAlbum, setEditorAlbum] = useState('');
  const [editorLyrics, setEditorLyrics] = useState('');
  const [editorIsSynced, setEditorIsSynced] = useState(true);

  const editorCardRef = useRef<HTMLDivElement | null>(null);
  const editorTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Transliteration Packs state
  const [installedPacks, setInstalledPacks] = useState<InstalledPackMeta[]>([]);
  const [loadedPayloads, setLoadedPayloads] = useState<TransliterationPackPayload[]>([]);
  const [busyPackId, setBusyPackId] = useState<string | null>(null);
  const [testPhrase, setTestPhrase] = useState('你好世界 / こんにちは / 안녕하세요 / Привет');

  // Media Monitor state
  const [nowPlaying, setNowPlaying] = useState<NowPlayingState | null>(null);

  // App Update state
  const [appVersion, setAppVersion] = useState<string>('0.1.0');
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const [checkingUpdates, setCheckingUpdates] = useState<boolean>(false);

  const runUpdateCheck = useCallback(async (silent = false) => {
    setCheckingUpdates(true);
    try {
      const result = await checkForAppUpdates();
      setAppVersion(result.currentVersion);
      setUpdateResult(result);
      if (!silent) {
        if (result.status === 'update-available') {
          setStatusMsg(`New release available: v${result.latestVersion}!`);
        } else if (result.status === 'up-to-date') {
          setStatusMsg(`You are on the latest version (v${result.currentVersion}).`);
        } else if (result.status === 'no-releases') {
          setStatusMsg('No published public releases found on GitHub yet.');
        } else if (result.errorMessage) {
          setStatusMsg(`Update check failed: ${result.errorMessage}`);
        }
      }
    } finally {
      setCheckingUpdates(false);
    }
  }, []);

  const refreshLibrary = async () => {
    const items = await loadLyricsLibrary();
    setLibrary(items);
  };

  const refreshPacks = async () => {
    const [metas, payloads] = await Promise.all([
      listInstalledPacks(),
      loadInstalledPackPayloads(),
    ]);
    setInstalledPacks(metas);
    setLoadedPayloads(payloads);
  };

  const applyEditorAction = useCallback(
    (payload: OpenLibraryEditorPayload) => {
      setActiveTab(payload.tab);
      if (payload.autoRunUpdateCheck) {
        void runUpdateCheck(false);
      }
      if (payload.prefill) {
        setEditorTitle(payload.prefill.title);
        setEditorArtist(payload.prefill.artist);
        setEditorAlbum(payload.prefill.album);
        setEditorLyrics(payload.prefill.lyricsText);
        setEditorIsSynced(payload.prefill.isSynced);
        if (payload.prefill.lyricsText.trim()) {
          setStatusMsg(
            `Editing current lyrics for "${payload.prefill.title || 'current track'}".`
          );
        } else if (payload.prefill.title.trim()) {
          setStatusMsg(`Ready to add manual lyrics for "${payload.prefill.title}".`);
        }
        window.setTimeout(() => {
          editorCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          editorTextareaRef.current?.focus();
        }, 60);
      }
    },
    [runUpdateCheck]
  );

  useEffect(() => {
    if (initialAction) {
      applyEditorAction(initialAction);
      onActionConsumed?.();
    }
  }, [initialAction, applyEditorAction, onActionConsumed]);

  useEffect(() => {
    (async () => {
      const [cfg, ver] = await Promise.all([loadAppConfig(), getAppVersion()]);
      setConfig(cfg);
      setAppVersion(ver);
      await Promise.all([refreshLibrary(), refreshPacks()]);
      if (cfg.autoCheckUpdates) {
        void runUpdateCheck(true);
      }

      if (isTauriRuntime()) {
        try {
          const media = await tauriInvoke<NowPlayingState | null>('get_now_playing');
          setNowPlaying(media);
          const pending = await tauriInvoke<OpenLibraryEditorPayload | null>(
            'consume_pending_settings_action'
          );
          if (pending) {
            applyEditorAction(pending);
          }
        } catch {
          // ignore
        }
      }
    })();

    const cleanups: Array<() => void> = [];
    if (isTauriRuntime()) {
      tauriListen<NowPlayingState | null>('media-update', setNowPlaying).then((u) =>
        cleanups.push(u)
      );
      tauriListen<AppConfig>('config-updated', (nextCfg) => {
        setConfig(nextCfg);
      }).then((u) => cleanups.push(u));
      tauriListen<boolean>('overlay-lock-changed', (nextClickThrough) => {
        setConfig((prev) => ({ ...prev, clickThrough: nextClickThrough }));
      }).then((u) => cleanups.push(u));
      tauriListen<string>('library-updated', () => {
        refreshLibrary();
      }).then((u) => cleanups.push(u));
      tauriListen<TabId>('navigate-settings-tab', (tab) => {
        setActiveTab(tab);
      }).then((u) => cleanups.push(u));
      tauriListen<OpenLibraryEditorPayload>('open-library-editor', (payload) => {
        applyEditorAction(payload);
      }).then((u) => cleanups.push(u));
    } else if (typeof window !== 'undefined') {
      const onMedia = (e: Event) => {
        setNowPlaying((e as CustomEvent<NowPlayingState | null>).detail);
      };
      window.addEventListener(BROWSER_PREVIEW_MEDIA_EVENT, onMedia);
      cleanups.push(() => window.removeEventListener(BROWSER_PREVIEW_MEDIA_EVENT, onMedia));
    }

    return () => cleanups.forEach((fn) => fn());
  }, [applyEditorAction, runUpdateCheck]);

  const updateConfig = async (patch: Partial<AppConfig>) => {
    const next = { ...config, ...patch };
    setConfig(next);
    await saveAppConfig(next);
    if (isTauriRuntime()) {
      if (patch.alwaysOnTop !== undefined) {
        await tauriInvoke('set_overlay_always_on_top', { onTop: next.alwaysOnTop });
      }
      if (patch.clickThrough !== undefined) {
        await tauriInvoke('set_click_through', { locked: next.clickThrough });
      }
    }
  };

  const handleUseCurrentTrack = async () => {
    if (!nowPlaying) {
      setStatusMsg('No active media session detected right now.');
      return;
    }
    const cleaned = config.cleanBrowserTitles
      ? cleanTrackMetadata(nowPlaying.title, nowPlaying.artist)
      : { title: nowPlaying.title, artist: nowPlaying.artist };
    setEditorTitle(cleaned.title);
    setEditorArtist(cleaned.artist);
    setEditorAlbum(nowPlaying.album);

    const existing =
      (await getSavedLyrics(makeSongKey(cleaned.title, cleaned.artist))) ??
      (await getSavedLyrics(makeSongKey(nowPlaying.title, nowPlaying.artist)));
    if (existing) {
      setEditorLyrics(existing.syncedLyrics || existing.plainLyrics);
      setEditorIsSynced(Boolean(existing.syncedLyrics));
      setStatusMsg(`Loaded current track and existing lyrics for "${cleaned.title}".`);
    } else {
      setEditorLyrics('');
      setEditorIsSynced(true);
      setStatusMsg(`Filled track info for "${cleaned.title}". Paste lyrics below.`);
    }
  };

  const handleSaveManualLyrics = async () => {
    if (!editorTitle.trim() || !editorLyrics.trim()) {
      setStatusMsg('Please provide at least a Song Title and Lyrics text.');
      return;
    }
    const songKey = makeSongKey(editorTitle, editorArtist);
    const hasLrcTags = /\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/.test(editorLyrics);
    const useSynced = editorIsSynced && hasLrcTags;

    const record: SavedLyricsRecord = {
      songKey,
      title: editorTitle.trim(),
      artist: editorArtist.trim(),
      album: editorAlbum.trim(),
      durationSec: null,
      plainLyrics: useSynced ? '' : editorLyrics.trim(),
      syncedLyrics: useSynced ? editorLyrics.trim() : '',
      source: 'manual',
      isManual: true,
      updatedAtMs: Date.now(),
    };
    await saveLyricsRecord(record);
    await refreshLibrary();
    setStatusMsg(`Saved manual lyrics for "${record.title}" (${songKey}).`);
  };

  const handleImportLyricsFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setEditorLyrics(text);
    const looksSynced = /\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/.test(text);
    setEditorIsSynced(looksSynced);
    if (!editorTitle.trim()) {
      const base = file.name.replace(/\.(lrc|txt)$/i, '');
      const parsed = cleanTrackMetadata(base, '');
      setEditorTitle(parsed.title);
      setEditorArtist(parsed.artist);
    }
    setStatusMsg(`Loaded "${file.name}" into editor.`);
  };

  const handleEditRecord = (rec: SavedLyricsRecord) => {
    setEditorTitle(rec.title);
    setEditorArtist(rec.artist);
    setEditorAlbum(rec.album);
    setEditorLyrics(rec.syncedLyrics || rec.plainLyrics);
    setEditorIsSynced(Boolean(rec.syncedLyrics));
    editorCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    editorTextareaRef.current?.focus();
  };

  const handleDeleteRecord = async (songKey: string) => {
    await deleteLyricsRecord(songKey);
    await refreshLibrary();
    setStatusMsg(`Removed "${songKey}" from local lyrics storage.`);
  };

  const handleDownloadPack = async (packId: string) => {
    setBusyPackId(packId);
    setStatusMsg(null);
    try {
      const meta = await installPackFromCatalog(packId);
      await refreshPacks();
      setStatusMsg(`Installed pack "${meta.name}" (${meta.entryCount} entries).`);
    } catch (err) {
      setStatusMsg(`Failed installing pack "${packId}": ${String(err)}`);
    } finally {
      setBusyPackId(null);
    }
  };

  const handleRemovePack = async (packId: string) => {
    await removeInstalledPack(packId);
    await refreshPacks();
    setStatusMsg(`Removed transliteration pack "${packId}".`);
  };

  const handleImportCustomPack = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const raw = JSON.parse(await file.text()) as Partial<TransliterationPackPayload>;
      if (!raw.id || !raw.name || !raw.charMap) {
        throw new Error('JSON must contain id, name, and charMap fields.');
      }
      const payload: TransliterationPackPayload = {
        id: raw.id,
        name: raw.name,
        version: raw.version ?? '1.0.0',
        kind: raw.kind ?? 'unicode-map',
        charMap: raw.charMap,
        phraseMap: raw.phraseMap ?? {},
        installedAtMs: Date.now(),
      };
      await savePackPayload(payload);
      await refreshPacks();
      setStatusMsg(`Imported custom pack "${payload.name}".`);
    } catch (err) {
      setStatusMsg(`Custom pack import failed: ${String(err)}`);
    }
  };

  const filteredLibrary = library.filter((item) => {
    const q = libraryFilter.trim().toLowerCase();
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.artist.toLowerCase().includes(q) ||
      item.songKey.toLowerCase().includes(q)
    );
  });

  const testTranslitOutput = transliterateText(testPhrase, loadedPayloads);

  return (
    <div className="settings-layout">
      <aside className="settings-sidebar">
        <div className="brand-header">
          <div className="brand-badge">♪</div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>Insing</div>
            <div style={{ fontSize: 11, color: '#94a3b8' }}>Free Cross-Platform Lyrics</div>
          </div>
        </div>

        <button
          className={`nav-item ${activeTab === 'appearance' ? 'active' : ''}`}
          onClick={() => setActiveTab('appearance')}
        >
          <Palette size={16} /> Overlay & Appearance
        </button>
        <button
          className={`nav-item ${activeTab === 'library' ? 'active' : ''}`}
          onClick={() => setActiveTab('library')}
        >
          <FileText size={16} /> Lyrics Library & Manual
        </button>
        <button
          className={`nav-item ${activeTab === 'packs' ? 'active' : ''}`}
          onClick={() => setActiveTab('packs')}
        >
          <Languages size={16} /> Transliteration Packs
        </button>
        <button
          className={`nav-item ${activeTab === 'media' ? 'active' : ''}`}
          onClick={() => setActiveTab('media')}
        >
          <Activity size={16} /> Media Monitor & Test
        </button>
        <button
          className={`nav-item ${activeTab === 'updates' ? 'active' : ''}`}
          onClick={() => setActiveTab('updates')}
        >
          <RefreshCw size={16} />
          <span>Updates</span>
          {updateResult?.status === 'update-available' && (
            <span className="badge badge-cached" style={{ marginLeft: 'auto' }}>
              New
            </span>
          )}
        </button>
        <button
          className={`nav-item nav-item-support ${activeTab === 'support' ? 'active' : ''}`}
          onClick={() => setActiveTab('support')}
        >
          <Heart size={16} fill="#ef4444" color="#ef4444" /> Support & Credits
        </button>

        <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: '1px solid var(--border)' }}>
          <button
            className="btn btn-danger"
            style={{ width: '100%' }}
            onClick={() => quitApp()}
          >
            <Power size={14} /> Close Insing
          </button>
        </div>
      </aside>

      <main className="settings-content">
        {statusMsg && <div className="status-banner">{statusMsg}</div>}

        {activeTab === 'appearance' && (
          <div>
            <h1 className="section-title">Overlay & Appearance</h1>
            <p className="section-subtitle">
              Customize transparency, fonts, colors, layout, and click-through behavior.
            </p>

            <div className="card" ref={editorCardRef}>
              <h2 className="card-title">Window & Overlay Behavior</h2>
              <div className="form-grid">
                <div className="field">
                  <label>Background Opacity ({Math.round(config.backgroundOpacity * 100)}%)</label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={config.backgroundOpacity}
                    onChange={(e) => updateConfig({ backgroundOpacity: Number(e.target.value) })}
                  />
                </div>
                <div className="field">
                  <label>Background Color</label>
                  <input
                    className="input"
                    type="color"
                    value={config.backgroundColor}
                    onChange={(e) => updateConfig({ backgroundColor: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Backdrop Blur ({config.backdropBlurPx}px)</label>
                  <input
                    type="range"
                    min={0}
                    max={24}
                    step={1}
                    value={config.backdropBlurPx}
                    onChange={(e) => updateConfig({ backdropBlurPx: Number(e.target.value) })}
                  />
                </div>
                <div className="field">
                  <label>Lyrics Appearance Mode</label>
                  <select
                    className="select"
                    value={config.appearanceMode}
                    onChange={(e) =>
                      updateConfig({ appearanceMode: e.target.value as AppearanceMode })
                    }
                  >
                    <option value="dual-line">Current + Next Line</option>
                    <option value="single-line">Single Active Line</option>
                    <option value="scrolling">Multi-Line Synced Window</option>
                    <option value="plain-scroll">Full Plain Lyrics</option>
                  </select>
                </div>
              </div>

              <div className="checkbox-row">
                <span>Always on Top over all apps</span>
                <input
                  type="checkbox"
                  checked={config.alwaysOnTop}
                  onChange={(e) => updateConfig({ alwaysOnTop: e.target.checked })}
                />
              </div>
              <div className="checkbox-row">
                <span>Lock Overlay Position (disable dragging)</span>
                <input
                  type="checkbox"
                  checked={config.positionLocked}
                  onChange={(e) => updateConfig({ positionLocked: e.target.checked })}
                />
              </div>
              <div className="checkbox-row">
                <span>Click-Through Pass-Through (ignore all mouse input — Alt+Shift+L)</span>
                <input
                  type="checkbox"
                  checked={config.clickThrough}
                  onChange={(e) => updateConfig({ clickThrough: e.target.checked })}
                />
              </div>
              <div className="checkbox-row">
                <span>Show Song Title Header in Overlay</span>
                <input
                  type="checkbox"
                  checked={config.showTrackHeader}
                  onChange={(e) => updateConfig({ showTrackHeader: e.target.checked })}
                />
              </div>
            </div>

            <div className="card" ref={editorCardRef}>
              <h2 className="card-title">Typography & Transliteration Display</h2>
              <div className="form-grid">
                <div className="field">
                  <label>Font Preset</label>
                  <select
                    className="select"
                    value={
                      FONT_PRESETS.some((f) => f.value === config.fontFamily)
                        ? config.fontFamily
                        : 'custom'
                    }
                    onChange={(e) => {
                      if (e.target.value !== 'custom') {
                        updateConfig({ fontFamily: e.target.value });
                      }
                    }}
                  >
                    {FONT_PRESETS.map((f) => (
                      <option key={f.label} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                    <option value="custom">Custom CSS Font</option>
                  </select>
                </div>
                <div className="field">
                  <label>Font Family (customizable)</label>
                  <input
                    className="input"
                    value={config.fontFamily}
                    onChange={(e) => updateConfig({ fontFamily: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Font Size ({config.fontSizePx}px)</label>
                  <input
                    type="range"
                    min={14}
                    max={52}
                    step={1}
                    value={config.fontSizePx}
                    onChange={(e) => updateConfig({ fontSizePx: Number(e.target.value) })}
                  />
                </div>
                <div className="field">
                  <label>Font Weight ({config.fontWeight})</label>
                  <input
                    type="range"
                    min={300}
                    max={900}
                    step={100}
                    value={config.fontWeight}
                    onChange={(e) => updateConfig({ fontWeight: Number(e.target.value) })}
                  />
                </div>
                <div className="field">
                  <label>Active Line Color</label>
                  <input
                    className="input"
                    type="color"
                    value={config.activeLineColor}
                    onChange={(e) => updateConfig({ activeLineColor: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Inactive Line Color</label>
                  <input
                    className="input"
                    type="color"
                    value={config.inactiveLineColor}
                    onChange={(e) => updateConfig({ inactiveLineColor: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Transliteration Color</label>
                  <input
                    className="input"
                    type="color"
                    value={config.translitColor}
                    onChange={(e) => updateConfig({ translitColor: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Text Alignment</label>
                  <select
                    className="select"
                    value={config.textAlign}
                    onChange={(e) => updateConfig({ textAlign: e.target.value as TextAlign })}
                  >
                    <option value="left">Left</option>
                    <option value="center">Center</option>
                    <option value="right">Right</option>
                  </select>
                </div>
                <div className="field">
                  <label>Transliteration Display</label>
                  <select
                    className="select"
                    value={config.translitMode}
                    onChange={(e) =>
                      updateConfig({
                        translitMode: e.target.value as TransliterationDisplayMode,
                      })
                    }
                  >
                    <option value="non-latin-only-below">Show Below for Non-Latin Scripts</option>
                    <option value="below">Always Show Below (when pack installed)</option>
                    <option value="replace">Replace Original Text</option>
                    <option value="off">Off</option>
                  </select>
                </div>
                <div className="field">
                  <label>Sync Timing Offset ({config.syncOffsetMs} ms)</label>
                  <input
                    className="input"
                    type="number"
                    step={100}
                    value={config.syncOffsetMs}
                    onChange={(e) => updateConfig({ syncOffsetMs: Number(e.target.value) || 0 })}
                  />
                </div>
              </div>

              <div className="checkbox-row">
                <span>Text Outline (improves contrast over bright windows)</span>
                <input
                  type="checkbox"
                  checked={config.textOutline}
                  onChange={(e) => updateConfig({ textOutline: e.target.checked })}
                />
              </div>
              <div className="checkbox-row">
                <span>Drop Shadow</span>
                <input
                  type="checkbox"
                  checked={config.textShadow}
                  onChange={(e) => updateConfig({ textShadow: e.target.checked })}
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'library' && (
          <div>
            <h1 className="section-title">Lyrics Library & Manual Song Config</h1>
            <p className="section-subtitle">
              Auto-save fetched lyrics to local storage and add or override lyrics manually when
              online sources miss a track.
            </p>

            <div className="card" ref={editorCardRef}>
              <h2 className="card-title">Caching & Matching Preferences</h2>
              <div className="checkbox-row">
                <div>
                  <div style={{ fontWeight: 500 }}>
                    Auto-save fetched lyrics to local storage
                  </div>
                  <div style={{ fontSize: 12, color: '#94a3b8' }}>
                    Saves LRCLIB results locally so repeat plays load instantly without refetching.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={config.autoCacheLyrics}
                  onChange={(e) => updateConfig({ autoCacheLyrics: e.target.checked })}
                />
              </div>
              <div className="checkbox-row">
                <div>
                  <div style={{ fontWeight: 500 }}>Clean browser & YouTube titles</div>
                  <div style={{ fontSize: 12, color: '#94a3b8' }}>
                    Strips tags like "(Official Video)" and splits "Artist - Song".
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={config.cleanBrowserTitles}
                  onChange={(e) => updateConfig({ cleanBrowserTitles: e.target.checked })}
                />
              </div>
            </div>

            <div className="card" ref={editorCardRef}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 12,
                }}
              >
                <h2 className="card-title" style={{ margin: 0 }}>
                  Add / Edit Manual Song Lyrics
                </h2>
                <button className="btn btn-secondary" onClick={handleUseCurrentTrack}>
                  <Music size={14} /> Fill from Now Playing
                </button>
              </div>

              <div className="form-grid" style={{ marginBottom: 12 }}>
                <div className="field">
                  <label>Song Title *</label>
                  <input
                    className="input"
                    placeholder="e.g. Still Alive"
                    value={editorTitle}
                    onChange={(e) => setEditorTitle(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Artist</label>
                  <input
                    className="input"
                    placeholder="e.g. Jonathan Coulton"
                    value={editorArtist}
                    onChange={(e) => setEditorArtist(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Album (optional)</label>
                  <input
                    className="input"
                    value={editorAlbum}
                    onChange={(e) => setEditorAlbum(e.target.value)}
                  />
                </div>
              </div>

              <div className="field" style={{ marginBottom: 12 }}>
                <label>Lyrics (Plain text or LRC timestamps like [00:12.34])</label>
                <textarea
                  ref={editorTextareaRef}
                  className="textarea"
                  placeholder="[00:12.34] This was a triumph..."
                  value={editorLyrics}
                  onChange={(e) => setEditorLyrics(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <button className="btn btn-primary" onClick={handleSaveManualLyrics}>
                  <Save size={14} /> Save to Song Config
                </button>
                <label className="btn btn-secondary">
                  <Upload size={14} /> Import .lrc / .txt
                  <input
                    type="file"
                    accept=".lrc,.txt"
                    style={{ display: 'none' }}
                    onChange={handleImportLyricsFile}
                  />
                </label>
                <label style={{ fontSize: 12.5, display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                  <input
                    type="checkbox"
                    checked={editorIsSynced}
                    onChange={(e) => setEditorIsSynced(e.target.checked)}
                  />
                  Parse LRC timestamps when present
                </label>
              </div>
            </div>

            <div className="card" ref={editorCardRef}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 12,
                  gap: 12,
                }}
              >
                <h2 className="card-title" style={{ margin: 0 }}>
                  Saved Songs ({library.length})
                </h2>
                <input
                  className="input"
                  style={{ maxWidth: 260 }}
                  placeholder="Filter saved songs..."
                  value={libraryFilter}
                  onChange={(e) => setLibraryFilter(e.target.value)}
                />
              </div>

              {filteredLibrary.length === 0 ? (
                <div style={{ fontSize: 13, color: '#94a3b8' }}>
                  No saved lyrics yet. Play a song or add one manually above.
                </div>
              ) : (
                filteredLibrary.map((rec) => (
                  <div key={rec.songKey} className="list-row">
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13.5 }}>
                        {rec.title} {rec.artist ? `— ${rec.artist}` : ''}
                      </div>
                      <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 2 }}>
                        Key: <code>{rec.songKey}</code> •{' '}
                        {rec.syncedLyrics ? 'Synced LRC' : 'Plain Text'}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className={`badge ${rec.isManual ? 'badge-manual' : 'badge-cached'}`}>
                        {rec.isManual ? 'Manual Override' : 'Auto-Cached'}
                      </span>
                      <button className="btn btn-secondary" onClick={() => handleEditRecord(rec)}>
                        Edit
                      </button>
                      <button
                        className="btn btn-danger"
                        onClick={() => handleDeleteRecord(rec.songKey)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === 'packs' && (
          <div>
            <h1 className="section-title">Offline Transliteration Packs</h1>
            <p className="section-subtitle">
              Download only the scripts you need. Everything runs 100% offline locally once
              installed—no API keys or subscriptions.
            </p>

            <div className="card" ref={editorCardRef}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 10,
                }}
              >
                <h2 className="card-title" style={{ margin: 0 }}>
                  Available Language Packs
                </h2>
                <label className="btn btn-secondary">
                  <PlusCircle size={14} /> Import Custom JSON Pack
                  <input
                    type="file"
                    accept=".json"
                    style={{ display: 'none' }}
                    onChange={handleImportCustomPack}
                  />
                </label>
              </div>

              {PACK_CATALOG.map((entry) => {
                const installed = installedPacks.find((p) => p.id === entry.id);
                const isBusy = busyPackId === entry.id;

                return (
                  <div key={entry.id} className="list-row">
                    <div style={{ maxWidth: '68%' }}>
                      <div style={{ fontWeight: 600, fontSize: 13.5 }}>
                        {entry.name}{' '}
                        {installed && <span className="badge badge-installed">Installed</span>}
                      </div>
                      <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 3 }}>
                        {entry.description}
                      </div>
                      <div style={{ fontSize: 11, color: '#64748b', marginTop: 3 }}>
                        Scripts: {entry.scriptsCovered} • Est. Size: {entry.approxSizeLabel}
                        {installed ? ` • ${installed.entryCount} entries cached` : ''}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 8 }}>
                      {installed ? (
                        <button
                          className="btn btn-danger"
                          onClick={() => handleRemovePack(entry.id)}
                        >
                          <Trash2 size={13} /> Remove
                        </button>
                      ) : (
                        <button
                          className="btn btn-primary"
                          disabled={isBusy}
                          onClick={() => handleDownloadPack(entry.id)}
                        >
                          <Download size={13} /> {isBusy ? 'Downloading...' : 'Download'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="card" ref={editorCardRef}>
              <h2 className="card-title">Offline Transliteration Test</h2>
              <div className="field" style={{ marginBottom: 10 }}>
                <label>Sample Text (uses only installed packs)</label>
                <input
                  className="input"
                  value={testPhrase}
                  onChange={(e) => setTestPhrase(e.target.value)}
                />
              </div>
              <div style={{ fontSize: 13, color: '#93c5fd' }}>
                Result: {testTranslitOutput ?? '(No change — install a matching script pack above)'}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'media' && (
          <div>
            <h1 className="section-title">Media Monitor & Playback Simulator</h1>
            <p className="section-subtitle">
              Inspect what your OS media session reports (Windows SMTC, macOS NowPlaying, Linux
              MPRIS) or simulate a track for testing.
            </p>

            <div className="card" ref={editorCardRef}>
              <h2 className="card-title">Live OS Media Session</h2>
              {nowPlaying ? (
                <div style={{ fontSize: 13, lineHeight: 1.7 }}>
                  <div>
                    <strong>Player:</strong> {nowPlaying.playerName} ({nowPlaying.sourcePlatform})
                  </div>
                  <div>
                    <strong>Raw Title:</strong> {nowPlaying.title}
                  </div>
                  <div>
                    <strong>Raw Artist:</strong> {nowPlaying.artist || '(empty)'}
                  </div>
                  <div>
                    <strong>Cleaned Query:</strong>{' '}
                    {(() => {
                      const c = cleanTrackMetadata(nowPlaying.title, nowPlaying.artist);
                      return `${c.artist || '(unknown)'} — ${c.title}`;
                    })()}
                  </div>
                  <div>
                    <strong>State:</strong> {nowPlaying.isPlaying ? 'Playing' : 'Paused'}
                  </div>
                </div>
              ) : (
                <div style={{ fontSize: 13, color: '#94a3b8' }}>
                  No active OS media session detected. Play audio in Spotify, YouTube, Apple Music,
                  or VLC, or use a test preset below.
                </div>
              )}
            </div>

            <div className="card">
              <h2 className="card-title">Simulate Playing Track (for Testing)</h2>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {SAMPLE_TRACKS.map((sample) => (
                  <button
                    key={sample.label}
                    className="btn btn-secondary"
                    onClick={() => {
                      const next = { ...sample.media, updatedAtMs: Date.now() };
                      setNowPlaying(next);
                      dispatchBrowserMedia(next);
                      setStatusMsg(`Simulated playing: ${sample.label}`);
                    }}
                  >
                    <Play size={13} /> {sample.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'updates' && (
          <div>
            <h1 className="section-title">App Updates</h1>
            <p className="section-subtitle">
              Checks GitHub Releases for new versions of Insing across Windows, macOS, and Linux.
            </p>

            <div className="card">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>
                    Current Installed Version: <code>v{appVersion}</code>
                  </div>
                  <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>
                    Repository: <code>ganonym741/insing</code>
                  </div>
                </div>
                <button
                  className="btn btn-primary"
                  disabled={checkingUpdates}
                  onClick={() => void runUpdateCheck(false)}
                >
                  <RefreshCw size={14} />
                  {checkingUpdates ? 'Checking...' : 'Check for Updates'}
                </button>
              </div>

              <div className="checkbox-row" style={{ marginTop: 12 }}>
                <span>Check for updates automatically on startup</span>
                <input
                  type="checkbox"
                  checked={config.autoCheckUpdates}
                  onChange={(e) => updateConfig({ autoCheckUpdates: e.target.checked })}
                />
              </div>
            </div>

            {updateResult && (
              <div className="card">
                {updateResult.status === 'update-available' && (
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        fontSize: 15,
                        fontWeight: 700,
                        color: '#86efac',
                        marginBottom: 8,
                      }}
                    >
                      <ArrowUpCircle size={18} />
                      <span>
                        Update Available: v{updateResult.latestVersion} ({updateResult.releaseName})
                      </span>
                    </div>
                    {updateResult.publishedAt && (
                      <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 8 }}>
                        Published: {new Date(updateResult.publishedAt).toLocaleString()}
                      </div>
                    )}
                    {updateResult.releaseNotes && (
                      <pre
                        style={{
                          background: 'var(--bg-input)',
                          border: '1px solid var(--border)',
                          borderRadius: 8,
                          padding: 10,
                          fontSize: 12,
                          whiteSpace: 'pre-wrap',
                          color: '#cbd5e1',
                          margin: '0 0 12px',
                        }}
                      >
                        {updateResult.releaseNotes}
                      </pre>
                    )}
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      {updateResult.recommendedAsset && (
                        <button
                          className="btn btn-primary"
                          onClick={() =>
                            openExternalUrl(updateResult.recommendedAsset!.downloadUrl)
                          }
                        >
                          <Download size={14} /> Download {updateResult.recommendedAsset.name}
                        </button>
                      )}
                      <button
                        className="btn btn-secondary"
                        onClick={() =>
                          openExternalUrl(updateResult.releaseUrl || GITHUB_RELEASES_PAGE_URL)
                        }
                      >
                        <ExternalLink size={14} /> Open Release Page
                      </button>
                    </div>
                  </div>
                )}

                {updateResult.status === 'up-to-date' && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5 }}>
                    <CheckCircle2 size={18} color="#22c55e" />
                    <span>
                      You are running the latest version (<strong>v{updateResult.currentVersion}</strong>
                      ).
                    </span>
                  </div>
                )}

                {updateResult.status === 'no-releases' && (
                  <div style={{ fontSize: 13, color: '#cbd5e1' }}>
                    No published public releases were found on GitHub yet.{' '}
                    <button
                      className="btn btn-secondary"
                      style={{ marginLeft: 8 }}
                      onClick={() => openExternalUrl(GITHUB_RELEASES_PAGE_URL)}
                    >
                      <ExternalLink size={13} /> View GitHub Releases
                    </button>
                  </div>
                )}

                {updateResult.status === 'error' && (
                  <div style={{ fontSize: 13, color: '#fca5a5' }}>
                    Could not check for updates: {updateResult.errorMessage}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === 'support' && (
          <div>
            <h1 className="section-title">Support & Credits</h1>
            <p className="section-subtitle">
              Insing is 100% free and open source. If you find it helpful, consider supporting the
              developer and the free lyrics database powering it.
            </p>

            <div className="card">
              <h2 className="card-title">Support Insing Developer (gdeev)</h2>
              <p style={{ fontSize: 13, color: '#cbd5e1', marginTop: 0, lineHeight: 1.6 }}>
                Built and maintained as a free cross-platform desktop app with no subscriptions or
                ads.
              </p>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <button
                  className="bmc-btn"
                  onClick={() => openExternalUrl('https://www.buymeacoffee.com/gdeev')}
                >
                  <span>☕</span>
                  <span>Buy me a coffee</span>
                </button>
                <button
                  className="btn btn-secondary"
                  onClick={() => openExternalUrl('https://github.com/ganonym741/insing')}
                >
                  <ExternalLink size={14} /> GitHub Repository
                </button>
              </div>
            </div>

            <div className="card">
              <h2 className="card-title">Support LRCLIB (lrclib.net)</h2>
              <p style={{ fontSize: 13, color: '#cbd5e1', marginTop: 0, lineHeight: 1.6 }}>
                Synced and plain lyrics are fetched for free without API keys from{' '}
                <strong>LRCLIB</strong>, created and maintained by{' '}
                <strong>Tran Xuan Thang</strong>. Support LRCLIB directly to help keep the service
                free for everyone:
              </p>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <button
                  className="bmc-btn"
                  onClick={() => openExternalUrl('https://www.buymeacoffee.com/thangtran')}
                >
                  <Coffee size={15} />
                  <span>Buy LRCLIB a coffee</span>
                </button>
                <button
                  className="btn btn-primary"
                  onClick={() => openExternalUrl('https://github.com/sponsors/tranxuanthang')}
                >
                  <Heart size={14} /> GitHub Sponsors
                </button>
                <button
                  className="btn btn-secondary"
                  onClick={() => openExternalUrl('https://paypal.me/tranxuanthang98')}
                >
                  <ExternalLink size={14} /> PayPal
                </button>
                <button
                  className="btn btn-secondary"
                  onClick={() => openExternalUrl('https://lrclib.net/')}
                >
                  <ExternalLink size={14} /> lrclib.net
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
