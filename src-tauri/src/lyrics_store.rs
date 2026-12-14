use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use tauri::AppHandle;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedLyricsRecord {
    pub song_key: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub duration_sec: Option<f64>,
    pub plain_lyrics: String,
    pub synced_lyrics: String,
    pub source: String, // "lrclib" | "manual" | "imported"
    pub is_manual: bool,
    pub updated_at_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct LyricsDatabase {
    records: HashMap<String, SavedLyricsRecord>,
}

fn data_dir(_app: &AppHandle) -> Result<PathBuf, String> {
    let base = dirs::data_local_dir()
        .or_else(dirs::home_dir)
        .ok_or_else(|| "Unable to resolve local application data directory".to_string())?;
    let dir = base.join("insing");
    fs::create_dir_all(&dir).map_err(|e| format!("Failed creating data dir: {e}"))?;
    Ok(dir)
}

fn lyrics_db_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(data_dir(app)?.join("lyrics_library.json"))
}

fn config_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(data_dir(app)?.join("config.json"))
}

fn read_db(app: &AppHandle) -> Result<LyricsDatabase, String> {
    let path = lyrics_db_path(app)?;
    if !path.exists() {
        return Ok(LyricsDatabase::default());
    }
    let raw = fs::read_to_string(&path).map_err(|e| format!("Failed reading lyrics DB: {e}"))?;
    serde_json::from_str(&raw).map_err(|e| format!("Failed parsing lyrics DB: {e}"))
}

fn write_db(app: &AppHandle, db: &LyricsDatabase) -> Result<(), String> {
    let path = lyrics_db_path(app)?;
    let raw =
        serde_json::to_string_pretty(db).map_err(|e| format!("Failed serializing DB: {e}"))?;
    fs::write(&path, raw).map_err(|e| format!("Failed writing lyrics DB: {e}"))
}

#[tauri::command]
pub fn load_lyrics_library(app: AppHandle) -> Result<Vec<SavedLyricsRecord>, String> {
    let db = read_db(&app)?;
    let mut list: Vec<SavedLyricsRecord> = db.records.into_values().collect();
    list.sort_by_key(|a| std::cmp::Reverse(a.updated_at_ms));
    Ok(list)
}

#[tauri::command]
pub fn get_saved_lyrics(
    app: AppHandle,
    song_key: String,
) -> Result<Option<SavedLyricsRecord>, String> {
    let db = read_db(&app)?;
    Ok(db.records.get(&song_key).cloned())
}

#[tauri::command]
pub fn save_lyrics_record(app: AppHandle, record: SavedLyricsRecord) -> Result<(), String> {
    let mut db = read_db(&app)?;
    db.records.insert(record.song_key.clone(), record);
    write_db(&app, &db)
}

#[tauri::command]
pub fn delete_lyrics_record(app: AppHandle, song_key: String) -> Result<(), String> {
    let mut db = read_db(&app)?;
    db.records.remove(&song_key);
    write_db(&app, &db)
}

#[tauri::command]
pub fn load_app_config(app: AppHandle) -> Result<Option<String>, String> {
    let path = config_path(&app)?;
    if !path.exists() {
        return Ok(None);
    }
    let raw = fs::read_to_string(&path).map_err(|e| format!("Failed reading config: {e}"))?;
    Ok(Some(raw))
}

#[tauri::command]
pub fn save_app_config(app: AppHandle, config_json: String) -> Result<(), String> {
    let path = config_path(&app)?;
    fs::write(&path, config_json).map_err(|e| format!("Failed writing config: {e}"))
}

pub fn persist_click_through(app: &AppHandle, locked: bool) -> Result<(), String> {
    let path = config_path(app)?;
    let mut obj = if path.exists() {
        let raw = fs::read_to_string(&path).map_err(|e| format!("Failed reading config: {e}"))?;
        serde_json::from_str::<serde_json::Value>(&raw)
            .unwrap_or_else(|_| serde_json::Value::Object(serde_json::Map::new()))
    } else {
        serde_json::Value::Object(serde_json::Map::new())
    };

    if let Some(map) = obj.as_object_mut() {
        map.insert("clickThrough".to_string(), serde_json::Value::Bool(locked));
    }

    let formatted = serde_json::to_string_pretty(&obj)
        .map_err(|e| format!("Failed serializing config: {e}"))?;
    fs::write(&path, formatted).map_err(|e| format!("Failed writing config: {e}"))
}
