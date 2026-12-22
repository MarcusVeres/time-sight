// RELEASE (Windows): update the app installed on this computer (its name: brand.json) to what this source tree holds, in one command.
//   npm run release            0.1.0 -> 0.1.1
//   npm run release minor      0.1.0 -> 0.2.0   (or: major)
// Steps: refuse while the installed app is open; raise the version in package.json, package-lock.json,
// tauri.conf.json and Cargo.toml; build only the setup installer (no MSI); run it over the installed copy with a
// progress bar and no questions (/P); commit the version files ("Release x.y.z"; nothing is pushed). A failed build
// puts the version files back as they were. Cores are never touched: they live in the vault, not in the program.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

const fail = (msg) => { console.error(`\n✗ ${msg}`); process.exit(1); };
if (process.platform !== "win32") fail("release installs on Windows only. Elsewhere: npm run tauri build");

const brand = JSON.parse(readFileSync("brand.json", "utf8"));
const exe = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8")).mainBinaryName;
const env = { ...process.env, PATH: `${join(homedir(), ".cargo", "bin")};${process.env.PATH}` };
const ps = (cmd) => execFileSync("powershell", ["-NoProfile", "-Command", cmd], { encoding: "utf8" }).trim();

// 1. The installed copy must be closed (the installer can't replace a running program). Only the installed one counts:
//    a dev or test window runs from the build folder and may stay open.
const installed = ps(`(Get-ItemProperty HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\* -ErrorAction SilentlyContinue | Where-Object DisplayName -eq '${brand.name}' | Select-Object -First 1).InstallLocation`).replace(/"/g, "");
if (installed) {
  const running = ps(`@(Get-Process ${exe} -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith('${installed.replace(/'/g, "''")}', 'OrdinalIgnoreCase') }).Count`);
  if (running !== "0") fail(`${brand.name} is open. Close it, then run this again.`);
}

// 2. The new version, written to every file that carries it (kept aside, to put back if the build fails).
const files = ["package.json", "package-lock.json", "src-tauri/tauri.conf.json", "src-tauri/Cargo.toml", "src-tauri/Cargo.lock"];
const before = Object.fromEntries(files.map((f) => [f, readFileSync(f, "utf8")]));
const old = JSON.parse(before["package.json"]).version;
const [maj, min, pat] = old.split(".").map(Number);
const part = process.argv[2] ?? "patch";
const next = { major: `${maj + 1}.0.0`, minor: `${maj}.${min + 1}.0`, patch: `${maj}.${min}.${pat + 1}` }[part];
if (!next) fail(`"${part}" isn't a part of a version: patch, minor or major`);

const setJson = (f, set) => { const j = JSON.parse(before[f]); set(j); writeFileSync(f, JSON.stringify(j, null, 2) + "\n"); };
setJson("package.json", (j) => { j.version = next; });
setJson("package-lock.json", (j) => { j.version = next; j.packages[""].version = next; });
setJson("src-tauri/tauri.conf.json", (j) => { if ("version" in j) j.version = next; }); // without one, it takes Cargo.toml's
const putBack = () => files.forEach((f) => writeFileSync(f, before[f]));
const cargo = before["src-tauri/Cargo.toml"].replace(/^version = "[^"]*"/m, `version = "${next}"`); // the first: [package]
if (!cargo.includes(`version = "${next}"`)) { putBack(); fail("Couldn't find the version in src-tauri/Cargo.toml"); }
writeFileSync("src-tauri/Cargo.toml", cargo);
console.log(`${brand.name} ${old} -> ${next}`);

// 3. The installer. Cargo decides where it lands (this PC keeps Rust's output outside Dropbox).
// No update files: they need the signing key, and this copy is updated by running this again (GitHub's builds make them).
const built = spawnSync(process.execPath, [resolve("node_modules/@tauri-apps/cli/tauri.js"), "build", "--bundles", "nsis", "--config", JSON.stringify({ bundle: { createUpdaterArtifacts: false } })], { stdio: "inherit", env });
// `npm run build` remakes build/: Dropbox must ignore it again (a no-op on a computer without Dropbox).
try { ps(`Set-Content -Path '${resolve("build")}' -Stream com.dropbox.ignored -Value 1`); } catch { /* not on Dropbox */ }
if (built.status !== 0) { putBack(); fail(`The build failed; the version is back to ${old}. Nothing was installed.`); }

const meta = JSON.parse(execFileSync("cargo", ["metadata", "--no-deps", "--format-version", "1"], { cwd: "src-tauri", env, encoding: "utf8" }));
const setup = join(meta.target_directory, "release", "bundle", "nsis", `${brand.name}_${next}_x64-setup.exe`);
if (!existsSync(setup)) fail(`The installer isn't where it should be: ${setup}`);

// 4. Install over the old copy: the shortcut stays, and so do the cores and the window's own storage.
console.log(`\nInstalling ${setup} …`);
const ran = spawnSync(setup, ["/P"], { stdio: "inherit" });
if (ran.status !== 0) fail(`The installer stopped (exit ${ran.status}). The installed copy may still be the old one.`);

// 5. Remember the release in git (the version files only; nothing else is committed, nothing is pushed).
const commit = spawnSync("git", ["commit", "-m", `Release ${next}`, "--", ...files], { stdio: "inherit" });
if (commit.status !== 0) console.warn(`\n! Installed, but the version files aren't committed: commit them with your next change.`);

console.log(`\n✓ ${brand.name} ${next} is installed. Open it from your shortcut.`);
