# Time Sight

**See where your time goes, and decide where it goes next.** A calm planner for your days, on your own computer.

Pencil in what you'd like to do; tick off what you did. Time Sight shows you what your days were made of, in chapters of
your life: a week, a month, a season. Roam the year as a map, mark the days that matter, and see what all your hours
add up to. No scores, no streaks, no pressure.

- **Yours alone.** Everything stays on your computer: no account, no cloud, nothing sent anywhere. A day's first change
  makes a backup, checked before an older one goes.
- **Free and open source**, for everyone, under the GNU AGPL v3 or later.
- **Early days.** It's made and used on Windows first. A demo, from the title screen, shows a made-up life to poke around in.

Tauri 2 (a thin Rust shell) + Svelte 5 + TypeScript, on SQLite. Everything one person keeps is a *core*: a folder with
the database, its backups and its files.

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
npm test                              # the domain, cores' names, the privacy guard
npm run check                         # Svelte + TypeScript
cd src-tauri && cargo test --lib      # cores, export and import, backups
```

In a real window (Windows): `node tools/test-window.mjs <scratch folder>`, then `node tools/smoke.mjs <scratch folder>`.

## Build the app

`npm run tauri build` makes the app and an installer in the bundle folder it prints. It isn't signed, so the system asks
once before opening it.

## Layout

```
src/lib/domain/      the logic, pure TypeScript (no screen, no Tauri): chapters, cards, the map, stats, the demo
brand.json           the name, in one place
src/lib/db.ts        the one interface the domain queries through; tauri-db.ts is the app's, tests/node-db.ts the tests'
src/lib/cores.ts     cores on this computer: open, make, remember; package.ts: a core in one file (.timesight)
src/lib/components/  the title screen (title/), the calendar and all around it (plan/), importing and deleting a core, messages
src/routes/          one folder per screen
src-tauri/src/       the Rust shell: cores.rs, package.rs, database.rs
tests/               Vitest
tools/               the privacy guard, a test window and the smoke test
```

## Licence

Time Sight is free software under the GNU Affero General Public License, version 3 or later
([LICENSE](LICENSE)): use it, change it, share it; versions you share, or run for others over a network, stay
open under the same licence.
