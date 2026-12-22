// UPDATE THE APP (Windows): install a downloaded installer over the installed copy, in one command, the way most people
// update (download the newest, run it), without double-clicking.
//   npm run update-app                 the newest version's "<name>_<version>_x64-setup.exe" in Downloads (GitHub turns
//                                      the name's spaces into dots: "Time.Sight_0.4.1_x64-setup.exe")
//   npm run update-app -- <file>       that installer
//   npm run update-app -- --dry        only say which installer it would run
// Not `npm update`: that one updates the project's packages. Nothing is built or committed (that's npm run release).
// The installer runs with a progress bar and no questions (/P). Cores are never touched: they live in the vault.

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";

const fail = (msg) => { console.error(`\n✗ ${msg}`); process.exit(1); };
if (process.platform !== "win32") fail("update-app installs on Windows only.");

const brand = JSON.parse(readFileSync("brand.json", "utf8"));
const exe = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8")).mainBinaryName;
const ps = (cmd) => execFileSync("powershell", ["-NoProfile", "-Command", cmd], { encoding: "utf8" }).trim();
const args = process.argv.slice(2), dry = args.includes("--dry"), given = args.find((a) => a !== "--dry");

// 1. The installer: the one given, else the newest of this app's in Downloads.
const pattern = new RegExp(`^${brand.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "[ .]")}_(\\d+)\\.(\\d+)\\.(\\d+)_x64-setup( \\(\\d+\\))?\\.exe$`);
const versionOf = (f) => (basename(f).match(pattern) ?? []).slice(1, 4).map(Number);
const newer = (a, b) => { const [x, y] = [versionOf(a), versionOf(b)]; return y[0] - x[0] || y[1] - x[1] || y[2] - x[2] || statSync(b).mtimeMs - statSync(a).mtimeMs; };
let setup = given && resolve(given);
if (setup && !existsSync(setup)) fail(`There's no file at ${setup}`);
if (!setup) {
  const downloads = join(homedir(), "Downloads");
  const found = existsSync(downloads) ? readdirSync(downloads).filter((f) => pattern.test(f)).map((f) => join(downloads, f)) : [];
  if (!found.length) fail(`No ${brand.name} installer in ${downloads}. Download "${brand.name}_<version>_x64-setup.exe" from the Releases page first.`);
  setup = found.sort(newer)[0];
}
const version = basename(setup).match(/_(\d+\.\d+\.\d+)_/)?.[1] ?? "?";
console.log(`${brand.name} ${version}: ${setup}`);
if (dry) process.exit(0);

// 2. The installed copy must be closed (the installer can't replace a running program).
const installed = ps(`(Get-ItemProperty HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\* -ErrorAction SilentlyContinue | Where-Object DisplayName -eq '${brand.name}' | Select-Object -First 1).InstallLocation`).replace(/"/g, "");
if (installed) {
  const running = ps(`@(Get-Process ${exe} -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith('${installed.replace(/'/g, "''")}', 'OrdinalIgnoreCase') }).Count`);
  if (running !== "0") fail(`${brand.name} is open. Close it, then run this again.`);
}

// 3. Install over it: the shortcut stays, and so do the cores and the window's own storage.
const ran = spawnSync(setup, ["/P"], { stdio: "inherit" });
if (ran.status !== 0) fail(`The installer stopped (exit ${ran.status}). The installed copy may still be the old one.`);
console.log(`\n✓ ${brand.name} ${version} is installed. Open it from your shortcut.`);
