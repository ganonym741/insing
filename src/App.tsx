import React, { useEffect, useState } from 'react';
import { OverlayView } from './components/OverlayView';
import { SettingsView } from './components/SettingsView';
import { getWindowMode, isTauriRuntime } from './lib/platform';
import type { OpenLibraryEditorPayload } from './types';

export const App: React.FC = () => {
  const [windowMode, setWindowMode] = useState<'overlay' | 'settings'>('overlay');
  const [previewPane, setPreviewPane] = useState<'overlay' | 'settings'>('overlay');
  const [pendingAction, setPendingAction] = useState<OpenLibraryEditorPayload | null>(null);
  const tauri = isTauriRuntime();

  useEffect(() => {
    getWindowMode().then((mode) => {
      setWindowMode(mode);
      setPreviewPane(mode);
    });
  }, []);

  if (tauri) {
    return windowMode === 'settings' ? <SettingsView /> : <OverlayView />;
  }

  // Browser dev/preview wrapper: lets developers preview both Overlay and Settings in one tab
  return (
    <div className="browser-preview-shell">
      <div className="browser-preview-bar">
        <span>
          <strong>Insing</strong> — Browser Preview Mode (Tauri native APIs active in desktop build)
        </span>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className={`btn ${previewPane === 'overlay' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setPreviewPane('overlay')}
          >
            Overlay Window
          </button>
          <button
            className={`btn ${previewPane === 'settings' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setPreviewPane('settings')}
          >
            Settings & Library
          </button>
        </div>
      </div>

      {previewPane === 'overlay' ? (
        <div className="browser-preview-stage">
          <div style={{ width: '100%', maxWidth: 720, minHeight: 180 }}>
            <OverlayView
              onOpenSettingsBrowser={(payload) => {
                setPendingAction(payload ?? null);
                setPreviewPane('settings');
              }}
            />
          </div>
        </div>
      ) : (
        <div style={{ flex: 1, minHeight: 0 }}>
          <SettingsView
            initialAction={pendingAction}
            onActionConsumed={() => setPendingAction(null)}
          />
        </div>
      )}
    </div>
  );
};

export default App;
