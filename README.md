# capz

Cross-platform (macOS + Windows) screenshot capture & annotation desktop app. Runs in tray, captures full-screen or user-selected area via global hotkeys, opens an in-app editor (text, arrows, shapes, blur, stickers, numbered pins), outputs to file or clipboard.

## Stack

Tauri v2 · Rust · Next.js 15 (static export) · TypeScript · Tailwind 4 · shadcn/ui · Zustand · react-konva · `xcap` · `image`

## Status

Shipping. macOS (arm64 + x64) + Windows (x64) builds released via GitHub. Active work in [PROGRESS-NEXT.md](PROGRESS-NEXT.md); Phase 0–16 build log archived at [docs/archive/PROGRESS-PHASES.md](docs/archive/PROGRESS-PHASES.md).

## Install

### macOS (recommended — Homebrew)

```bash
brew tap wadjakorn/capz
brew install --cask capz
```

### macOS (manual `.dmg`)

Download `capz_<version>_aarch64.dmg` (Apple Silicon) or `capz_<version>_x64.dmg` (Intel) from [Releases](https://github.com/wadjakorn/capz/releases), open it and drag capz into Applications.

macOS builds are signed with an Apple **Developer ID** and **notarized** by Apple, so both install paths open with no Gatekeeper prompt and no `xattr` step. (Older releases were not notarized; update to the latest.) Signing runbook: [docs/SIGNING.md](docs/SIGNING.md).

### Windows (`.msi` / `.exe`)

Builds are currently **unsigned** (Authenticode signing via [SignPath Foundation](https://signpath.org) is in progress — see [Code signing policy](#code-signing-policy)). Until signed builds ship, first run triggers SmartScreen:

> Windows protected your PC

Click **"More info" → "Run anyway"**. One-time per version. The app itself is fine; the warning reflects the absence of an Authenticode signature, not any actual issue with the binary.

**Smart App Control (Windows 11):** if SAC is in enforcement mode, unsigned builds are blocked with no override. Signed builds (once available) will run normally under SAC. Until then, affected users can install from the Microsoft-signed alternative when available, or wait for a signed release.

## Develop

```bash
pnpm install
pnpm tauri dev        # desktop (Tauri + Rust hot-reload)
pnpm dev              # web only (Next.js, no Tauri)
```

## Build

```bash
pnpm tauri build      # .app (macOS) / .msi (Windows)
pnpm build            # web static export → out/ (Cloudflare Pages)
pnpm test:unit        # Vitest unit tests
```

## Web paste editor

Browser-only companion at `/paste` (deployed to Cloudflare Pages). Paste an OS screenshot (Win+Shift+S / ⌘⌃⇧4), drag-drop, or pick a file; annotate with the same editor tools; copy back to clipboard (Ctrl/Cmd+C) or download. No browser screen capture, no backend — the image never leaves the browser.

Deploy: Cloudflare Pages Git integration builds `pnpm build` → `out/` on every push — `main` → production, other branches/PRs → preview URLs.

## Requirements

- Node 20+, pnpm 9+
- Rust stable 1.75+
- macOS 12+ or Windows 10/11

## Default Hotkeys

- Full screen: `CmdOrCtrl+Alt+Shift+3`
- Area: `CmdOrCtrl+Alt+Shift+4`
- Window: `CmdOrCtrl+Alt+Shift+5`
- Show editor: `CmdOrCtrl+Alt+Shift+0`

## Auto-update

Background updater polls `https://capz-api.banana3339.workers.dev/latest.json` — a thin Cloudflare Worker that proxies the signed manifest from `https://wadjakorn.github.io/capz/latest.json` (Ed25519 minisign, independent of OS code-signing) and counts the check; if the Worker is unreachable the app falls back to the GitHub Pages URL directly. Manual: Settings → App → Advanced → Check now. Worker source: [`worker/`](worker/README.md).

Updates install in place for both Homebrew and manual installs.

If you run the Intel (`x64`) build on an Apple silicon Mac, the next update switches you to the Apple silicon build. macOS 28 [removes Rosetta](https://support.apple.com/102527) for apps like capz, so the Intel build will not open there; update before you upgrade macOS.

## Code signing policy

This program uses free code signing provided by [SignPath.io](https://signpath.io), and a free code signing certificate by the [SignPath Foundation](https://signpath.org).

- **Committers and reviewers:** [wadjakorn](https://github.com/wadjakorn)
- **Approver:** [wadjakorn](https://github.com/wadjakorn)

Signed binaries are built from this repository's source by the GitHub Actions [release workflow](.github/workflows/build.yml) and published on [GitHub Releases](https://github.com/wadjakorn/capz/releases). Only tagged releases are submitted for signing, and every signing request is manually approved.

### Privacy policy

This program will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it.

The only automatic network access is the update check (see [Auto-update](#auto-update)). By default that request carries the app version, OS name and CPU architecture in the URL and nothing else; the server counts it but cannot tell one machine from another.

Two things are sent **only when you ask for them**:

- **Anonymous install ID** (Settings → App → Advanced → "Share anonymous install ID", off by default). When enabled, the update check also carries a random UUID generated on your machine. The server stores a salted hash of it once per day so active installs can be counted. It is not derived from anything about you or your computer, it is deleted from your machine the moment you turn the option off, and re-enabling mints a new one.
- **Feedback** (Settings → Feedback). Sends the text you typed, the kind (bug/feature), the app version, OS name and CPU architecture to the developer, who receives it as an issue in a private repository. It never includes the install ID, your name, email, logs or screenshots, so there is no way to reply.

Text detection (OCR) runs entirely on your machine: Apple Vision on macOS, or the OpenThai model bundled with capz (always on Windows, optional on macOS). Images are never uploaded.

No IP addresses, hostnames, user names or OS versions are stored. Server code and schema: [`worker/`](worker/README.md).

## License

[MIT](LICENSE) © Wadjakorn Tonsri

Bundled third-party model: [OpenThai2.0-OCR-Text](https://huggingface.co/iapp/OpenThai2.0-OCR-Text) by iApp Technology, built on PaddlePaddle's PP-OCR models, used under the Apache License 2.0. See [`src-tauri/resources/ocr/openthai/NOTICE`](src-tauri/resources/ocr/openthai/NOTICE) and [`LICENSE`](src-tauri/resources/ocr/openthai/LICENSE).

## Docs

- [PLAN.md](PLAN.md) — phased build spec (source of truth)
- [CLAUDE.md](CLAUDE.md) — guidance for Claude Code
- [docs/OCR-THAI-WINDOWS.th.md](docs/OCR-THAI-WINDOWS.th.md) — 🇹🇭 reading Thai text (OCR) on Windows and macOS (plain-Thai, for non-tech users)
