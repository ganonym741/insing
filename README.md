# Insing

A **$0, subscription-free, cross-platform desktop floating lyrics overlay** for **Windows, macOS, and Linux**, built with **Tauri v2, Rust, React, and TypeScript**.

[![License: MIT](https://img.shields.io/badge/License-MIT-indigo.svg)](LICENSE)
[![Download Latest Release](https://img.shields.io/github/v/release/ganonym741/insing?label=Download&color=6366f1)](https://github.com/ganonym741/insing/releases/latest)
[![Built with Tauri v2](https://img.shields.io/badge/Tauri-v2-24C8DB?logo=tauri&logoColor=white)](https://tauri.app/)
[![Lyrics by LRCLIB](https://img.shields.io/badge/Lyrics-LRCLIB-22c55e)](https://lrclib.net/)

---

## Download & Install (End Users)

**No developer tools (Node.js, Rust, Visual Studio, or Xcode) are required to run Insing.** Download the installer for your OS from **[GitHub Releases](https://github.com/ganonym741/insing/releases/latest)**:

- **Windows (10 / 11 — `x64`, `ARM64`, `x86`):**
  - Download `Insing_*_setup.exe` (or `.msi`) and run it.
  - Windows 11 includes Edge WebView2 by default; on older Windows 10 machines, the installer automatically sets up WebView2 if missing.
  - *Unsigned app notice:* Because Insing is a $0 open-source project without a paid code-signing certificate, Windows SmartScreen may show *"Unknown publisher"* — click **More info → Run anyway**.
- **macOS (`Universal`, `Apple Silicon arm64`, `Intel x64`):**
  - Download the `.dmg` and drag **Insing.app** into **Applications**.
  - *Unsigned app notice:* On first launch, allow it in **System Settings → Privacy & Security → Open Anyway** (or run `xattr -cr /Applications/Insing.app`). Grant Automation permission if prompted when reading Apple Music / Spotify.
- **Linux (`amd64` / `x64`, `ARM64`):**
  - Install the `.deb` / `.rpm` package (`sudo apt install ./Insing_*.deb`) to auto-resolve system WebKitGTK/GTK3 runtime libraries, or run the `.AppImage` (`chmod +x Insing_*.AppImage && ./Insing_*.AppImage`; Ubuntu 22.04+ may need `libfuse2`).
  - *Note:* Always-on-top and click-through overlays work most reliably on X11/XWayland; Wayland behavior varies by compositor.

---

## Features

- **Automatic OS Media Detection** — Reads whatever desktop player or web browser is playing (Spotify, YouTube, Apple Music, VLC, etc.) via:
  - **Windows:** System Media Transport Controls (SMTC)
  - **Linux:** MPRIS over D-Bus
  - **macOS:** Now Playing / JXA
- **Free Lyrics Fetching & Automatic Local Caching**
  - Queries [LRCLIB](https://lrclib.net/) (`plainLyrics` + time-synced `.lrc` `syncedLyrics`) with no API keys or subscriptions.
  - Cleans noisy browser/YouTube titles (e.g., `Artist - Song (Official Music Video) [HD]`).
  - **Auto-Save Config:** Automatically caches fetched lyrics locally so subsequent plays load instantaneously offline.
- **Manual Song Config & `.lrc` Import**
  - Add, paste, edit, or import `.lrc` / `.txt` lyrics for any song when online sources miss a track or need custom timings.
- **Fully Customizable Transparent Overlay**
  - Always-on-top, frameless transparent window with adjustable background opacity, color, backdrop blur, font family, font size, weight, text outline/shadow, colors, alignment, sync offset (`±250ms`), and layout modes (`dual-line`, `single-line`, `scrolling`, `plain-scroll`).
  - Drag from anywhere on the overlay body when unlocked, lock dragging separately via the toolbar **Lock** icon, or enable full mouse pass-through (`Click-Through`) via the pointer button, system tray, or `Alt+Shift+L`.
- **Downloadable Offline Transliteration Packs**
  - Keep the base app lightweight—download only the language packs you need in **Settings → Transliteration Packs**:
    - **Chinese (Hanzi → Pinyin)** (`mozillazg/pinyin-data` + `@pinyin-pro/data`)
    - **Japanese (Kana & Kanji → Romaji)** (`kanji-jouyou.json` + Hepburn Kana rules)
    - **Korean (Hangul → Revised Romanization)**
    - **Cyrillic, Greek, Arabic, Thai**, plus custom `.json` pack import

---

## Platform & Architecture Compatibility Matrix

Insing targets **Windows, macOS, and Linux** across **x64 (amd64), ARM64, and x86**:

| OS | Architectures | Rust Targets | Notes |
| --- | --- | --- | --- |
| **Windows** | `x64` (`amd64`), `arm64`, `x86` | `x86_64-pc-windows-msvc`, `aarch64-pc-windows-msvc`, `i686-pc-windows-msvc` | Uses WebView2 + Windows SMTC |
| **macOS** | `arm64` (Apple Silicon), `x64` (Intel), `Universal` | `aarch64-apple-darwin`, `x86_64-apple-darwin`, `universal-apple-darwin` | Transparent overlay uses `macOSPrivateApi` |
| **Linux** | `amd64` (`x64`), `arm64` | `x86_64-unknown-linux-gnu`, `aarch64-unknown-linux-gnu` | Uses WebKitGTK 4.1 + MPRIS D-Bus |

> **Cross-compilation note:** Tauri links against native OS WebViews and system toolkits, so cross-OS binaries (e.g., building macOS `.dmg` from Windows) are produced via the native OS matrix in [.github/workflows/release.yml](.github/workflows/release.yml), while `npm run build:targets` builds all installed targets on your local OS.

---

## Build from Source (Developers)

The prerequisites below are **only needed if you are compiling Insing from source**.

### Prerequisites
- **Node.js** v20+ & **npm**
- **Rust & Cargo** ([rustup.rs](https://rustup.rs/))
- **Platform build tools:**
  - **Windows:** Microsoft C++ Build Tools (MSVC) & WebView2
  - **macOS:** Xcode Command Line Tools (`xcode-select --install`)
  - **Linux:** `libwebkit2gtk-4.1-dev libdbus-1-dev libappindicator3-dev librsvg2-dev patchelf`

### Run & Build

```bash
npm install
git config core.hooksPath .githooks   # enable pre-commit & pre-push hooks

npm run dev        # Preview Overlay & Settings UI in browser
npm test           # Run unit tests
npm run lint       # Run ESLint
npm run typecheck  # Run TypeScript check
npm run tauri dev  # Launch native desktop app
npm run tauri build
```

---

## Git Hooks & Auto-Versioning

After running `git config core.hooksPath .githooks`:

- **`pre-commit`** validates ESLint (`npm run lint`), TypeScript (`npm run typecheck`), Vitest (`npm test`), and Rust formatting/clippy (`cargo fmt --check`, `cargo clippy`) if Rust is installed.
- **`pre-push`** runs all quality checks + `npm run build`, compiles installed host Tauri targets (`npm run build:targets`), and auto-bumps the patch version across `package.json`, `src-tauri/tauri.conf.json`, and `src-tauri/Cargo.toml` with a `chore(release): vX.Y.Z` commit and `vX.Y.Z` tag.
  - Set `INSING_SKIP_VERSION_BUMP=1` to push without bumping.
  - Set `INSING_STRICT_BUILD=1` to require local Rust target compilation before pushing.

---

## Support Insing

If Insing helps you enjoy music and lyrics, you can support the author directly:

<a href="https://www.buymeacoffee.com/gdeev" target="_blank">
  <img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" height="48" />
</a>

---

## Credits & Supporting LRCLIB

Insing relies on **[LRCLIB](https://lrclib.net/)**—a free, open-source, crowdsourced lyrics service created and maintained by **Tran Xuan Thang**—to fetch plain and time-synced lyrics without paywalls or API keys.

If you enjoy using Insing, please consider supporting **LRCLIB** directly so it can stay free and fast for everyone:

[![Sponsor LRCLIB on GitHub](https://img.shields.io/badge/Sponsor_LRCLIB-GitHub_Sponsors-ea4aaa?style=for-the-badge&logo=githubsponsors&logoColor=white)](https://github.com/sponsors/tranxuanthang)
[![Support LRCLIB on Buy Me a Coffee](https://img.shields.io/badge/Donate_to_LRCLIB-Buy_Me_a_Coffee-FFDD00?style=for-the-badge&logo=buymeacoffee&logoColor=black)](https://www.buymeacoffee.com/thangtran)
[![Donate via PayPal](https://img.shields.io/badge/Donate_to_LRCLIB-PayPal-00457C?style=for-the-badge&logo=paypal&logoColor=white)](https://paypal.me/tranxuanthang98)

### Additional Open-Source Credits
- **[Tauri](https://tauri.app/)** — Cross-platform desktop runtime
- **[nowhear](https://github.com/akiomik/nowhear)** — Cross-platform OS media session monitoring
- **[mozillazg/pinyin-data](https://github.com/mozillazg/pinyin-data)** & **[@pinyin-pro/data](https://github.com/zh-lx/pinyin-pro)** — Chinese Pinyin datasets
- **[davidluzgouveia/kanji-data](https://github.com/davidluzgouveia/kanji-data)** — Joyo Kanji readings dataset

---

## Contributing

Contributions are warmly welcomed! Please read [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md) before opening an issue or pull request.

## License

Released under the [MIT License](LICENSE).
