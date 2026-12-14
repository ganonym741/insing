# Changelog

All notable changes to **Insing** will be documented in this file.

## [0.1.1] - 2026-12-14

### Fixed
- Keep overlay position lock (`Lock` / `Unlock` drag toggle) strictly separate from click-through pass-through mode (`Alt+Shift+L` / tray toggle)
- Persist `clickThrough` to `config.json` when toggled from the tray menu or global hotkey and sync state across Overlay and Settings windows
- Preserve non-transparent cursor hit-testing on Windows when overlay background opacity is `0` while click-through is disabled

## [0.1.0] - 2026-12-14

### Added
- Initial Tauri v2 + Rust + React + TypeScript desktop architecture for Windows, macOS, and Linux
- Cross-platform OS media session detection (`nowhear`: Windows SMTC, Linux MPRIS, macOS NowPlaying/JXA)
- Free LRCLIB lyrics lookup (`GET /api/get` & `GET /api/search`) with browser/YouTube title cleaning
- Toggleable local auto-caching (`lyrics_library.json`) and manual song config / `.lrc` / `.txt` import (including one-click edit of the currently playing song from the overlay)
- Transparent always-on-top overlay with click-through toggle (`Alt+Shift+L`), tray menu, close buttons, and customizable typography/appearance
- Downloadable offline transliteration packs (`zh-pinyin`, `ja-romaji`, `ko-roman`, `cyrillic-latin`, `greek-latin`, `arabic-latin`, `thai-latin`, plus custom JSON import)
- Support & Credits tab (Buy Me a Coffee & LRCLIB) and Check for Updates tray menu / GitHub Releases checker
- Git hooks (`pre-commit`, `pre-push`) with code quality validation, host target builds, and auto-versioning
- Multi-OS & multi-architecture GitHub Actions CI and Release workflows
