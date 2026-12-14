export interface NowPlayingState {
  playerName: string;
  title: string;
  artist: string;
  album: string;
  durationMs?: number | null;
  positionMs?: number | null;
  isPlaying: boolean;
  updatedAtMs: number;
  sourcePlatform: string;
}

export interface LyricLine {
  timeMs: number | null;
  text: string;
}

export type LyricsSource = 'lrclib' | 'manual' | 'imported';

export interface SavedLyricsRecord {
  songKey: string;
  title: string;
  artist: string;
  album: string;
  durationSec?: number | null;
  plainLyrics: string;
  syncedLyrics: string;
  source: LyricsSource;
  isManual: boolean;
  updatedAtMs: number;
}

export type AppearanceMode = 'dual-line' | 'single-line' | 'scrolling' | 'plain-scroll';
export type TransliterationDisplayMode = 'off' | 'below' | 'replace' | 'non-latin-only-below';
export type TextAlign = 'left' | 'center' | 'right';

export interface AppConfig {
  // Overlay Window & Appearance
  backgroundOpacity: number; // 0..1
  backgroundColor: string; // hex
  backdropBlurPx: number;
  borderRadiusPx: number;
  alwaysOnTop: boolean;
  positionLocked: boolean;
  clickThrough: boolean;

  // Typography
  fontFamily: string;
  fontSizePx: number;
  fontWeight: number;
  textColor: string;
  activeLineColor: string;
  inactiveLineColor: string;
  translitColor: string;
  translitScale: number; // e.g. 0.72
  textOutline: boolean;
  textShadow: boolean;
  textAlign: TextAlign;
  lineSpacing: number;
  maxVisibleLines: number;

  // Behavior
  appearanceMode: AppearanceMode;
  translitMode: TransliterationDisplayMode;
  autoCacheLyrics: boolean;
  cleanBrowserTitles: boolean;
  syncOffsetMs: number;
  showTrackHeader: boolean;
  autoCheckUpdates: boolean;
}

export const DEFAULT_APP_CONFIG: AppConfig = {
  backgroundOpacity: 0.25,
  backgroundColor: '#0b0f19',
  backdropBlurPx: 10,
  borderRadiusPx: 16,
  alwaysOnTop: true,
  positionLocked: false,
  clickThrough: false,

  fontFamily: 'Inter, "Segoe UI", system-ui, -apple-system, sans-serif',
  fontSizePx: 26,
  fontWeight: 700,
  textColor: '#f8fafc',
  activeLineColor: '#ffffff',
  inactiveLineColor: '#94a3b8',
  translitColor: '#93c5fd',
  translitScale: 0.68,
  textOutline: true,
  textShadow: true,
  textAlign: 'center',
  lineSpacing: 1.35,
  maxVisibleLines: 4,

  appearanceMode: 'dual-line',
  translitMode: 'non-latin-only-below',
  autoCacheLyrics: true,
  cleanBrowserTitles: true,
  syncOffsetMs: 0,
  showTrackHeader: true,
  autoCheckUpdates: true,
};

export type PackKind = 'pinyin' | 'japanese' | 'korean' | 'unicode-map';

export interface PackCatalogEntry {
  id: string;
  name: string;
  description: string;
  scriptsCovered: string;
  approxSizeLabel: string;
  kind: PackKind;
  downloadStrategy: 'rust-remote' | 'builtin-generator' | 'cdn-json';
  sourceUrl?: string;
}

export interface InstalledPackMeta {
  id: string;
  name: string;
  version: string;
  sizeBytes: number;
  entryCount: number;
  installedAtMs: number;
}

export type SettingsTabId = 'appearance' | 'library' | 'packs' | 'media' | 'updates' | 'support';

export interface LibraryEditorPrefill {
  title: string;
  artist: string;
  album: string;
  lyricsText: string;
  isSynced: boolean;
}

export interface OpenLibraryEditorPayload {
  tab: SettingsTabId;
  prefill?: LibraryEditorPrefill;
  autoRunUpdateCheck?: boolean;
}

export interface TransliterationPackPayload {
  id: string;
  name: string;
  version: string;
  kind: PackKind;
  charMap: Record<string, string>;
  phraseMap: Record<string, string>;
  installedAtMs: number;
}
