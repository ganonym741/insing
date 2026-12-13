use futures::StreamExt;
use nowhear::{MediaSource, MediaSourceBuilder, PlaybackState};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter};
use tokio::sync::Mutex;
use tokio::time::{interval, Duration};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct NowPlayingState {
    pub player_name: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub duration_ms: Option<u64>,
    pub position_ms: Option<u64>,
    pub is_playing: bool,
    pub updated_at_ms: u64,
    pub source_platform: &'static str,
}

pub type SharedMediaState = Arc<Mutex<Option<NowPlayingState>>>;

fn now_epoch_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn current_platform() -> &'static str {
    if cfg!(target_os = "windows") {
        "windows-smtc"
    } else if cfg!(target_os = "macos") {
        "macos-nowplaying"
    } else {
        "linux-mpris"
    }
}

async fn read_primary_player<S: MediaSource>(source: &S) -> Option<NowPlayingState> {
    let players = source.list_players().await.ok()?;
    let mut best_paused: Option<NowPlayingState> = None;

    for player_name in players {
        let Ok(info) = source.get_player(&player_name).await else {
            continue;
        };
        let Some(track) = info.current_track else {
            continue;
        };
        if track.title.trim().is_empty() {
            continue;
        }

        let is_playing = matches!(info.playback_state, PlaybackState::Playing);
        let state = NowPlayingState {
            player_name: info.player_name,
            title: track.title,
            artist: track.artist.join(", "),
            album: track.album.unwrap_or_default(),
            duration_ms: track.duration.map(|d| d.as_millis() as u64),
            position_ms: info.position.map(|d| d.as_millis() as u64),
            is_playing,
            updated_at_ms: now_epoch_ms(),
            source_platform: current_platform(),
        };

        if is_playing {
            return Some(state);
        }
        if best_paused.is_none() {
            best_paused = Some(state);
        }
    }

    best_paused
}

async fn emit_if_changed(
    app: &AppHandle,
    shared: &SharedMediaState,
    next: Option<NowPlayingState>,
) {
    let mut guard = shared.lock().await;
    let changed = match (&*guard, &next) {
        (None, None) => false,
        (Some(a), Some(b)) => {
            let pos_jumped = match (a.position_ms, b.position_ms) {
                (Some(pa), Some(pb)) => {
                    // Browsers often keep SMTC position frozen; only treat as a seek when the player itself updates position.
                    if pb.abs_diff(pa) <= 500 {
                        false
                    } else {
                        let elapsed = b.updated_at_ms.saturating_sub(a.updated_at_ms);
                        let expected = if a.is_playing { pa + elapsed } else { pa };
                        pb.abs_diff(expected) > 2500
                    }
                }
                (None, Some(_)) => true,
                _ => false,
            };
            a.title != b.title
                || a.artist != b.artist
                || a.player_name != b.player_name
                || a.is_playing != b.is_playing
                || a.duration_ms != b.duration_ms
                || pos_jumped
        }
        _ => true,
    };

    if changed {
        *guard = next.clone();
        let _ = app.emit("media-update", next);
    }
}

pub fn spawn_media_watcher(app: AppHandle, shared: SharedMediaState) {
    tauri::async_runtime::spawn(async move {
        let Ok(source) = MediaSourceBuilder::new().build().await else {
            return;
        };

        // Initial snapshot
        let initial = read_primary_player(&source).await;
        emit_if_changed(&app, &shared, initial).await;

        let mut poll_tick = interval(Duration::from_millis(1500));
        let event_stream = source.event_stream().await.ok();

        match event_stream {
            Some(mut stream) => loop {
                tokio::select! {
                    maybe_evt = stream.next() => {
                        if maybe_evt.is_none() {
                            break;
                        }
                        let snapshot = read_primary_player(&source).await;
                        emit_if_changed(&app, &shared, snapshot).await;
                    }
                    _ = poll_tick.tick() => {
                        let snapshot = read_primary_player(&source).await;
                        emit_if_changed(&app, &shared, snapshot).await;
                    }
                }
            },
            None => loop {
                poll_tick.tick().await;
                let snapshot = read_primary_player(&source).await;
                emit_if_changed(&app, &shared, snapshot).await;
            },
        }
    });
}
