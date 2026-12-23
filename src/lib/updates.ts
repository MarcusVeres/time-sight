// UPDATES, only when the person asks: Check for updates goes online once, to the latest release on GitHub (latest.json,
// written by the release builds), and nothing else ever does. An update is signed; the app checks it against the key
// in tauri.conf.json, downloads it, installs it and starts again (on Windows the installer closes the app and opens
// it again; elsewhere relaunch() does). The person's cores aren't touched: they live in the vault, not in the program.

import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { getVersion } from "@tauri-apps/api/app";
import { FILE, NAME } from "./brand";

export type { Update };

/** The newer version, if there is one (null: this is the newest). Throws when GitHub can't be reached. */
export const findUpdate = (): Promise<Update | null> => check({ timeout: 20_000 });

/** What to say when a check fails. GitHub answered with a newer version that has nothing for this computer (its build
 *  isn't uploaded yet, or went missing: the updater names the `platforms` it looked for), or there was no answer. */
export const checkFailed = (e: unknown): string => /`platforms` object/.test(String(e))
  ? "There's a new version, but it isn't ready for this computer yet. Please try again later."
  : "Couldn't check for updates: offline, or GitHub didn't answer.";

/** Downloads and installs it, telling how far it got (0 to 1; null while the size isn't known), then starts again. */
export async function installUpdate(update: Update, progress: (done: number | null) => void): Promise<void> {
  let total = 0, got = 0;
  await update.downloadAndInstall((e) => {
    if (e.event === "Started") total = e.data.contentLength ?? 0;
    else if (e.event === "Progress") { got += e.data.chunkLength; progress(total ? got / total : null); }
  });
  await relaunch();
}

/** "Updated to <name> <version>" when this computer last ran another version (null on a first run, and when it's the
 *  same): every change says it happened, an update too. Remembered on this computer, not in a core. Versions before
 *  0.5.1 didn't note theirs: the app's other notes here (where cores live, the recent ones) tell it ran before. */
export async function updatedTo(): Promise<string | null> {
  const key = `${FILE}.version`, was = localStorage.getItem(key), now = await getVersion();
  const ranBefore = was !== null || Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).some((k) => !!k?.startsWith(`${FILE}.`) && k !== key);
  localStorage.setItem(key, now);
  return ranBefore && was !== now ? `Updated to ${NAME} ${now}` : null;
}
