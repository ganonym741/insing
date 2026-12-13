# Changelog

All notable changes to **Insing** will be documented in this file.

## [0.1.0] - 2026-12-13

### Added
- Initial Tauri v2 + Rust + React + TypeScript desktop architecture for Windows, macOS, and Linux
- Cross-platform OS media session detection (`nowhear`: Windows SMTC, Linux MPRIS, macOS NowPlaying/JXA)
- Free LRCLIB lyrics lookup (`GET /api/get` & `GET /api/search`) with browser/YouTube title cleaning
- Toggleable local auto-caching (`lyrics_library.json`) and manual song config / `.lrc` / `.txt` import
- Transparent always-on-top overlay with click-through toggle (`Alt+Shift+L`), tray menu, and customizable typography/appearance
- Downloadable offline transliteration packs (`zh-pinyin`, `ja-romaji`, `ko-roman`, `cyrillic-latin`, `greek-latin`, `arabic-latin`, `thai-latin`, plus custom JSON import)
- Git hooks (`pre-commit`, `pre-push`) with code quality validation, host target builds, and auto-versioning
- Multi-OS & multi-architecture GitHub Actions CI and Release workflows
