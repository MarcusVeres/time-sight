# Building Time Sight

Tauri 2 (a thin Rust shell) + Svelte 5 + TypeScript + Tailwind 4, on SQLite. Everything one person keeps is a *core*:
a folder with its database, its backups and its files.

## Run from source

Needs Node 22.13+, [Rust](https://rustup.rs) and the platform's build tools (Windows: the Visual Studio C++ build tools
and WebView2; macOS: `xcode-select --install`).

```sh
npm ci
git config core.hooksPath .githooks   # once per clone: the privacy guard, before every commit
npm run tauri dev                     # opens the app; the first start compiles the Rust shell (a few minutes)
```

## Check

```sh
npm test                              # the logic, the demo, the privacy guard
npm run check                         # Svelte + TypeScript
cd src-tauri && cargo test --lib      # cores, export and import, backups
```

In a real window (Windows): `node tools/test-window.mjs <scratch folder>`, then `node tools/smoke.mjs <scratch folder>`.
It runs the whole app (the title screen, the demo, a first chapter, the calendar, the map, stats) and checks every
screen for accessibility, in light and dark.

## Pictures

The README's pictures come from the demo only (a made-up life), so they never show anyone's data. With a test window
running: `node tools/pictures.mjs <scratch folder>` makes them again in `docs/screenshots/` (it needs `ffmpeg`).

## Privacy

Real data never goes into the repo. The pre-commit hook (`tools/privacy-check.mjs`) refuses data and picture files
outside the allowed paths, and any text from the cores on your computer. Never bypass it (`--no-verify`). Use made-up
names in tests and examples.

## Releasing

Raise the version in `package.json`, `package-lock.json`, `src-tauri/Cargo.toml` and `src-tauri/Cargo.lock`, commit, then
push a tag: `git tag v0.4.1 && git push origin v0.4.1`. GitHub builds the installers for Windows, macOS and Linux into one **draft**
release (`.github/workflows/release.yml`); it goes out when the draft is published. On your own computer,
`npm run release` builds and installs it in one step, and `npm run update-app` installs the newest installer in your
Downloads over the installed copy (`-- --dry` only says which one).

## Layout

```
brand.json           the name, in one place (src/lib/brand.ts, src-tauri/src/brand.rs)
src/lib/domain/      the logic, pure TypeScript (no screen, no Tauri): chapters, cards, the map, stats, the demo
src/lib/db.ts        the one interface the logic queries through; tauri-db.ts is the app's, tests/node-db.ts the tests'
src/lib/cores.ts     cores on this computer: open, make, remember; package.ts: a core in one file (.timesight)
src/lib/components/  the title screen (title/), the calendar and all around it (plan/), importing and deleting a core
src/routes/          one folder per screen
src-tauri/src/       the Rust shell: cores.rs, package.rs, database.rs, brand.rs
tests/               Vitest
tools/               the privacy guard, a test window, the smoke test, the pictures, the local release
```

## Licence

By contributing, you agree that your work is shared under the same licence: the GNU Affero General Public License,
version 3 or later ([LICENSE](LICENSE)).
