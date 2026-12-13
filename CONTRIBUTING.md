# Contributing to Insing

Thank you for helping make **Insing** better! Every contribution—from bug reports and lyrics parser fixes to new offline transliteration packs—is welcome.

## Development Setup

### Prerequisites
- **Node.js** v20+ and **npm**
- **Rust & Cargo** (`https://rustup.rs/`) for desktop builds
- **OS Native Dependencies**:
  - **Windows:** Microsoft C++ Build Tools (MSVC) & WebView2 (or MinGW-w64 for `x86_64-pc-windows-gnu`)
  - **macOS:** Xcode Command Line Tools (`xcode-select --install`)
  - **Linux (Debian/Ubuntu):** `libwebkit2gtk-4.1-dev libdbus-1-dev libappindicator3-dev librsvg2-dev patchelf`

### Clone & Enable Git Hooks

```bash
git clone https://github.com/ganonym741/insing.git
cd insing
npm install
git config core.hooksPath .githooks
```

On Unix/macOS, ensure hooks are executable:
```bash
chmod +x .githooks/pre-commit .githooks/commit-msg .githooks/pre-push
```

## Commitizen Commit Format

All commits in Insing follow the **Commitizen / Conventional Commits** format with an explicit scope, enforced by [.githooks/commit-msg](.githooks/commit-msg) and [scripts/validate-commit-msg.mjs](scripts/validate-commit-msg.mjs):

```text
<type>(<scope>): <subject>
```

### Allowed Types
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation only
- `style`: Formatting / whitespace / CSS styling without logic changes
- `refactor`: Code restructuring without behavior changes
- `perf`: Performance improvement
- `test`: Adding or updating tests
- `build`: Build system, dependencies, or bundler targets
- `ci`: CI/CD workflow or issue/PR templates
- `chore`: Maintenance, git hooks, icons, releases
- `revert`: Reverting a previous commit

### Common Scopes
- `project`, `tauri`, `media`, `lyrics`, `transliteration`, `overlay`, `settings`, `ui`, `icons`, `hooks`, `ci`, `docs`, `core`, `release`

### Rules
- Use lowercase imperative mood in `<subject>` (e.g. `feat(overlay): allow dragging from any lyric line`).
- Keep the header line `<= 100` characters and omit any trailing period `.`.
- Commit changes **scope by scope** so each commit represents a single cohesive concern.

## Code Quality Checks & Git Hooks

Insing enforces automated checks via [.githooks/pre-commit](.githooks/pre-commit), [.githooks/commit-msg](.githooks/commit-msg), and [.githooks/pre-push](.githooks/pre-push):

- **Before every commit (`pre-commit` & `commit-msg`)**:
  - Verifies Commitizen validator (`node scripts/validate-commit-msg.mjs --self-check`)
  - `npm run lint` (ESLint)
  - `npm run typecheck` (`tsc --noEmit`)
  - `npm test` (Vitest unit tests)
  - `cargo fmt --check` & `cargo clippy --all-targets -- -D warnings` (when Rust is installed)
  - `commit-msg` rejects commits that do not match `<type>(<scope>): <subject>`
- **Before every push (`pre-push`)**:
  - Runs all lint, typecheck, test, Vite build, and Rust clippy checks
  - Compiles runnable Tauri targets available on your host OS via `npm run build:targets`
  - Auto-bumps the patch version across `package.json`, `src-tauri/tauri.conf.json`, and `src-tauri/Cargo.toml`, commits `chore(release): vX.Y.Z`, and creates tag `vX.Y.Z` (skip with `INSING_SKIP_VERSION_BUMP=1`)

## Adding a New Offline Transliteration Pack

1. Add an entry to `PACK_CATALOG` in `src/lib/transliteration/packCatalog.ts`.
2. Add download/parse support in `src-tauri/src/packs.rs` (if fetching an external open-source dictionary) or a lightweight generator in `packCatalog.ts`.
3. Add transliteration tests in `src/lib/__tests__/transliteration.test.ts`.

## Submitting a Pull Request

1. Fork the repository and create a feature branch (`feat/...`, `fix/...`, `docs/...`).
2. Keep changes focused, follow Commitizen scope-by-scope commits, and ensure `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` pass.
3. Fill out the Pull Request template with what changed and how you verified it.
