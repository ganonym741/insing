use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::AppHandle;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstalledPackMeta {
    pub id: String,
    pub name: String,
    pub version: String,
    pub size_bytes: u64,
    pub entry_count: usize,
    pub installed_at_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TransliterationPackPayload {
    pub id: String,
    pub name: String,
    pub version: String,
    pub kind: String, // "pinyin" | "japanese" | "korean" | "unicode-map"
    pub char_map: HashMap<String, String>,
    pub phrase_map: HashMap<String, String>,
    pub installed_at_ms: u64,
}

fn packs_dir() -> Result<PathBuf, String> {
    let base = dirs::data_local_dir()
        .or_else(dirs::home_dir)
        .ok_or_else(|| "Unable to resolve local application data directory".to_string())?;
    let dir = base.join("insing").join("packs");
    fs::create_dir_all(&dir).map_err(|e| format!("Failed creating packs dir: {e}"))?;
    Ok(dir)
}

fn now_epoch_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn sanitize_pack_id(pack_id: &str) -> Result<String, String> {
    if pack_id.is_empty()
        || !pack_id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return Err("Invalid pack ID".to_string());
    }
    Ok(pack_id.to_string())
}

fn parse_mozillazg_pinyin_txt(text: &str) -> HashMap<String, String> {
    let mut map = HashMap::new();
    for line in text.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }
        // Format: U+4E2D: zhōng,zhòng # 中
        let Some((code_part, rest)) = trimmed.split_once(':') else {
            continue;
        };
        let code_hex = code_part.trim().trim_start_matches("U+");
        let Ok(cp) = u32::from_str_radix(code_hex, 16) else {
            continue;
        };
        let Some(ch) = char::from_u32(cp) else {
            continue;
        };
        let readings_part = rest.split('#').next().unwrap_or("").trim();
        let first_reading = readings_part.split(',').next().unwrap_or("").trim();
        if !first_reading.is_empty() {
            map.insert(ch.to_string(), first_reading.to_string());
        }
    }
    map
}

fn katakana_to_hiragana(input: &str) -> String {
    input
        .chars()
        .map(|c| {
            let cp = c as u32;
            if (0x30A1..=0x30F6).contains(&cp) {
                char::from_u32(cp - 0x60).unwrap_or(c)
            } else {
                c
            }
        })
        .collect()
}

fn parse_kanji_jouyou_json(json_val: serde_json::Value) -> HashMap<String, String> {
    let mut map = HashMap::new();
    let Some(obj) = json_val.as_object() else {
        return map;
    };
    for (kanji, entry) in obj {
        let reading = entry
            .get("readings_kun")
            .and_then(|v| v.as_array())
            .and_then(|arr| arr.first())
            .and_then(|v| v.as_str())
            .or_else(|| {
                entry
                    .get("readings_on")
                    .and_then(|v| v.as_array())
                    .and_then(|arr| arr.first())
                    .and_then(|v| v.as_str())
            });
        if let Some(raw_reading) = reading {
            let cleaned = raw_reading
                .split('.')
                .next()
                .unwrap_or(raw_reading)
                .trim_start_matches('-');
            let hira = katakana_to_hiragana(cleaned);
            if !hira.is_empty() {
                map.insert(kanji.clone(), hira);
            }
        }
    }
    map
}

#[tauri::command]
pub fn list_installed_packs(_app: AppHandle) -> Result<Vec<InstalledPackMeta>, String> {
    let dir = packs_dir()?;
    let mut out = Vec::new();
    let entries = fs::read_dir(&dir).map_err(|e| format!("Failed reading packs dir: {e}"))?;
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) != Some("json") {
            continue;
        }
        let size_bytes = entry.metadata().map(|m| m.len()).unwrap_or(0);
        if let Ok(raw) = fs::read_to_string(&path) {
            if let Ok(payload) = serde_json::from_str::<TransliterationPackPayload>(&raw) {
                let entry_count = payload.char_map.len() + payload.phrase_map.len();
                out.push(InstalledPackMeta {
                    id: payload.id,
                    name: payload.name,
                    version: payload.version,
                    size_bytes,
                    entry_count,
                    installed_at_ms: payload.installed_at_ms,
                });
            }
        }
    }
    Ok(out)
}

#[tauri::command]
pub fn load_pack_payload(
    _app: AppHandle,
    pack_id: String,
) -> Result<TransliterationPackPayload, String> {
    let safe_id = sanitize_pack_id(&pack_id)?;
    let path = packs_dir()?.join(format!("{safe_id}.json"));
    let raw =
        fs::read_to_string(&path).map_err(|e| format!("Pack not installed ({safe_id}): {e}"))?;
    serde_json::from_str(&raw).map_err(|e| format!("Failed parsing pack {safe_id}: {e}"))
}

#[tauri::command]
pub fn save_pack_payload(
    _app: AppHandle,
    payload: TransliterationPackPayload,
) -> Result<InstalledPackMeta, String> {
    let safe_id = sanitize_pack_id(&payload.id)?;
    let path = packs_dir()?.join(format!("{safe_id}.json"));
    let raw = serde_json::to_string(&payload).map_err(|e| format!("Serialize pack error: {e}"))?;
    let size_bytes = raw.len() as u64;
    fs::write(&path, raw).map_err(|e| format!("Write pack error: {e}"))?;
    Ok(InstalledPackMeta {
        id: payload.id,
        name: payload.name,
        version: payload.version,
        size_bytes,
        entry_count: payload.char_map.len() + payload.phrase_map.len(),
        installed_at_ms: payload.installed_at_ms,
    })
}

#[tauri::command]
pub fn delete_pack(_app: AppHandle, pack_id: String) -> Result<(), String> {
    let safe_id = sanitize_pack_id(&pack_id)?;
    let path = packs_dir()?.join(format!("{safe_id}.json"));
    if path.exists() {
        fs::remove_file(&path).map_err(|e| format!("Failed removing pack {safe_id}: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
pub async fn download_transliteration_pack(
    app: AppHandle,
    pack_id: String,
) -> Result<InstalledPackMeta, String> {
    let safe_id = sanitize_pack_id(&pack_id)?;
    let client = reqwest::Client::builder()
        .user_agent("Insing/0.1.0 (https://github.com/insing-app/insing)")
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;

    let payload = match safe_id.as_str() {
        "zh-pinyin" => {
            let char_txt = client
                .get("https://raw.githubusercontent.com/mozillazg/pinyin-data/master/pinyin.txt")
                .send()
                .await
                .map_err(|e| format!("Failed downloading pinyin-data: {e}"))?
                .error_for_status()
                .map_err(|e| format!("pinyin-data HTTP error: {e}"))?
                .text()
                .await
                .map_err(|e| format!("Failed reading pinyin-data body: {e}"))?;
            let char_map = parse_mozillazg_pinyin_txt(&char_txt);

            let phrase_map: HashMap<String, String> = match client
                .get("https://cdn.jsdelivr.net/npm/@pinyin-pro/data@latest/modern.json")
                .send()
                .await
            {
                Ok(resp) if resp.status().is_success() => resp
                    .json::<HashMap<String, String>>()
                    .await
                    .unwrap_or_default(),
                _ => HashMap::new(),
            };

            TransliterationPackPayload {
                id: "zh-pinyin".to_string(),
                name: "Chinese (Hanzi -> Pinyin)".to_string(),
                version: "1.0.0".to_string(),
                kind: "pinyin".to_string(),
                char_map,
                phrase_map,
                installed_at_ms: now_epoch_ms(),
            }
        }
        "ja-romaji" => {
            let kanji_json = client
                .get("https://raw.githubusercontent.com/davidluzgouveia/kanji-data/master/kanji-jouyou.json")
                .send()
                .await
                .map_err(|e| format!("Failed downloading kanji-jouyou.json: {e}"))?
                .error_for_status()
                .map_err(|e| format!("kanji-jouyou HTTP error: {e}"))?
                .json::<serde_json::Value>()
                .await
                .map_err(|e| format!("Failed parsing kanji-jouyou JSON: {e}"))?;
            let char_map = parse_kanji_jouyou_json(kanji_json);

            TransliterationPackPayload {
                id: "ja-romaji".to_string(),
                name: "Japanese (Kana & Kanji -> Romaji)".to_string(),
                version: "1.0.0".to_string(),
                kind: "japanese".to_string(),
                char_map,
                phrase_map: HashMap::new(),
                installed_at_ms: now_epoch_ms(),
            }
        }
        _ => {
            return Err(format!(
                "Pack '{safe_id}' is installed via built-in pack generator or custom JSON import"
            ));
        }
    };

    save_pack_payload(app, payload)
}
