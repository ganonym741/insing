import type { NowPlayingState } from '../types';

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && Boolean(window.__TAURI_INTERNALS__);
}

export async function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(cmd, args);
}

export async function tauriListen<T>(
  event: string,
  handler: (payload: T) => void
): Promise<() => void> {
  if (!isTauriRuntime()) {
    return () => {};
  }
  const { listen } = await import('@tauri-apps/api/event');
  const unlisten = await listen<T>(event, (evt) => handler(evt.payload));
  return unlisten;
}

export async function tauriEmit<T>(event: string, payload: T): Promise<void> {
  if (!isTauriRuntime()) return;
  const { emit } = await import('@tauri-apps/api/event');
  await emit(event, payload);
}

export async function getWindowMode(): Promise<'overlay' | 'settings'> {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('window') === 'settings') return 'settings';
    if (params.get('window') === 'overlay') return 'overlay';
  }
  if (isTauriRuntime()) {
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      const label = getCurrentWindow().label;
      if (label === 'settings') return 'settings';
    } catch {
      // fall through to overlay
    }
  }
  return 'overlay';
}

export const BROWSER_PREVIEW_MEDIA_EVENT = 'insing:preview-media-update';
export const BROWSER_CONFIG_EVENT = 'insing:config-updated';
export const BROWSER_LIBRARY_EVENT = 'insing:library-updated';
export const BROWSER_PACKS_EVENT = 'insing:packs-updated';

export function dispatchBrowserMedia(media: NowPlayingState | null): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(BROWSER_PREVIEW_MEDIA_EVENT, { detail: media }));
}

export async function openExternalUrl(url: string): Promise<void> {
  if (isTauriRuntime()) {
    await tauriInvoke<void>('open_external_url', { url });
    return;
  }
  if (typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export async function quitApp(): Promise<void> {
  if (isTauriRuntime()) {
    await tauriInvoke<void>('quit_app');
  }
}
