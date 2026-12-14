mod lyrics_store;
mod media;
mod packs;

use media::{spawn_media_watcher, NowPlayingState, SharedMediaState};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::{
    menu::{MenuBuilder, MenuItemBuilder},
    tray::TrayIconBuilder,
    AppHandle, Emitter, Manager, State,
};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};
use tokio::sync::Mutex;

struct OverlayLockState(Arc<AtomicBool>);
struct PendingSettingsAction(std::sync::Mutex<Option<serde_json::Value>>);

#[tauri::command]
async fn get_now_playing(
    state: State<'_, SharedMediaState>,
) -> Result<Option<NowPlayingState>, String> {
    let guard = state.lock().await;
    Ok(guard.clone())
}

#[tauri::command]
fn set_click_through(
    app: AppHandle,
    lock_state: State<'_, OverlayLockState>,
    locked: bool,
) -> Result<(), String> {
    lock_state.0.store(locked, Ordering::SeqCst);
    if let Some(win) = app.get_webview_window("overlay") {
        win.set_ignore_cursor_events(locked)
            .map_err(|e| format!("Failed setting ignore_cursor_events: {e}"))?;
    }
    let _ = app.emit("overlay-lock-changed", locked);
    Ok(())
}

#[tauri::command]
fn get_click_through(lock_state: State<'_, OverlayLockState>) -> bool {
    lock_state.0.load(Ordering::SeqCst)
}

#[tauri::command]
fn set_overlay_always_on_top(app: AppHandle, on_top: bool) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("overlay") {
        win.set_always_on_top(on_top)
            .map_err(|e| format!("Failed setting always_on_top: {e}"))?;
    }
    Ok(())
}

fn focus_settings_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("settings") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}

#[tauri::command]
fn open_settings_window(
    app: AppHandle,
    pending: State<'_, PendingSettingsAction>,
    action: Option<serde_json::Value>,
) -> Result<(), String> {
    if let Some(val) = action {
        if let Ok(mut guard) = pending.0.lock() {
            *guard = Some(val.clone());
        }
        let _ = app.emit("open-library-editor", val);
    }
    focus_settings_window(&app);
    Ok(())
}

#[tauri::command]
fn consume_pending_settings_action(
    pending: State<'_, PendingSettingsAction>,
) -> Option<serde_json::Value> {
    pending.0.lock().ok().and_then(|mut guard| guard.take())
}

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    let trimmed = url.trim();
    if !trimmed.starts_with("https://")
        || trimmed
            .chars()
            .any(|c| c.is_whitespace() || c.is_control() || "\"'&|;<>`$".contains(c))
    {
        return Err("Only safe https:// URLs are permitted".to_string());
    }

    #[cfg(target_os = "windows")]
    let status = std::process::Command::new("rundll32")
        .args(["url.dll,FileProtocolHandler", trimmed])
        .spawn();
    #[cfg(target_os = "macos")]
    let status = std::process::Command::new("open").arg(trimmed).spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    let status = std::process::Command::new("xdg-open").arg(trimmed).spawn();

    status
        .map(|_| ())
        .map_err(|e| format!("Failed opening URL: {e}"))
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

#[tauri::command]
fn toggle_overlay_visibility(app: AppHandle) -> Result<bool, String> {
    if let Some(win) = app.get_webview_window("overlay") {
        let visible = win.is_visible().unwrap_or(true);
        if visible {
            let _ = win.hide();
            return Ok(false);
        } else {
            let _ = win.show();
            return Ok(true);
        }
    }
    Ok(false)
}

fn toggle_lock_from_system(app: &AppHandle) {
    let state = app.state::<OverlayLockState>();
    let next = !state.0.load(Ordering::SeqCst);
    state.0.store(next, Ordering::SeqCst);
    if let Some(win) = app.get_webview_window("overlay") {
        let _ = win.set_ignore_cursor_events(next);
    }
    let _ = lyrics_store::persist_click_through(app, next);
    let _ = app.emit("overlay-lock-changed", next);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let media_state: SharedMediaState = Arc::new(Mutex::new(None));
    let lock_state = OverlayLockState(Arc::new(AtomicBool::new(false)));
    let pending_settings = PendingSettingsAction(std::sync::Mutex::new(None));

    let toggle_lock_shortcut = Shortcut::new(Some(Modifiers::ALT | Modifiers::SHIFT), Code::KeyL);

    tauri::Builder::default()
        .manage(media_state.clone())
        .manage(lock_state)
        .manage(pending_settings)
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, shortcut, event| {
                    if shortcut == &toggle_lock_shortcut && event.state() == ShortcutState::Pressed
                    {
                        toggle_lock_from_system(app);
                    }
                })
                .build(),
        )
        .setup(move |app| {
            let handle = app.handle().clone();
            let _ = handle.global_shortcut().register(toggle_lock_shortcut);

            // Prevent quitting when closing the settings window; hide it instead.
            if let Some(settings_win) = app.get_webview_window("settings") {
                let win_clone = settings_win.clone();
                settings_win.on_window_event(move |event| {
                    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        let _ = win_clone.hide();
                    }
                });
            }

            let toggle_item =
                MenuItemBuilder::with_id("toggle_overlay", "Show / Hide Overlay").build(app)?;
            let lock_item =
                MenuItemBuilder::with_id("toggle_lock", "Toggle Click-Through (Alt+Shift+L)")
                    .build(app)?;
            let settings_item =
                MenuItemBuilder::with_id("open_settings", "Settings & Lyrics Library")
                    .build(app)?;
            let support_item =
                MenuItemBuilder::with_id("open_support", "Support & Credits").build(app)?;
            let updates_item =
                MenuItemBuilder::with_id("check_updates", "Check for Updates").build(app)?;
            let quit_item = MenuItemBuilder::with_id("quit", "Quit Insing").build(app)?;

            let menu = MenuBuilder::new(app)
                .items(&[
                    &toggle_item,
                    &lock_item,
                    &settings_item,
                    &updates_item,
                    &support_item,
                    &quit_item,
                ])
                .build()?;

            let mut tray_builder = TrayIconBuilder::with_id("insing-tray")
                .tooltip("Insing Lyrics Overlay")
                .menu(&menu)
                .show_menu_on_left_click(true)
                .on_menu_event(|app_handle, event| match event.id().as_ref() {
                    "toggle_overlay" => {
                        let _ = toggle_overlay_visibility(app_handle.clone());
                    }
                    "toggle_lock" => {
                        toggle_lock_from_system(app_handle);
                    }
                    "open_settings" => {
                        focus_settings_window(app_handle);
                    }
                    "open_support" => {
                        focus_settings_window(app_handle);
                        let _ = app_handle.emit("navigate-settings-tab", "support");
                    }
                    "check_updates" => {
                        let payload = serde_json::json!({
                            "tab": "updates",
                            "autoRunUpdateCheck": true
                        });
                        if let Some(pending) = app_handle.try_state::<PendingSettingsAction>() {
                            if let Ok(mut guard) = pending.0.lock() {
                                *guard = Some(payload.clone());
                            }
                        }
                        focus_settings_window(app_handle);
                        let _ = app_handle.emit("open-library-editor", payload);
                    }
                    "quit" => {
                        app_handle.exit(0);
                    }
                    _ => {}
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }
            let _tray = tray_builder.build(app)?;

            spawn_media_watcher(handle, media_state.clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_now_playing,
            set_click_through,
            get_click_through,
            set_overlay_always_on_top,
            open_settings_window,
            consume_pending_settings_action,
            open_external_url,
            quit_app,
            toggle_overlay_visibility,
            lyrics_store::load_lyrics_library,
            lyrics_store::get_saved_lyrics,
            lyrics_store::save_lyrics_record,
            lyrics_store::delete_lyrics_record,
            lyrics_store::load_app_config,
            lyrics_store::save_app_config,
            packs::list_installed_packs,
            packs::load_pack_payload,
            packs::save_pack_payload,
            packs::delete_pack,
            packs::download_transliteration_pack,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Insing Tauri application");
}
