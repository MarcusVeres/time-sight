// UPDATES, only when the person asks: Check for updates goes online once, to the latest release on GitHub (latest.json,
// written by the release builds), and nothing else ever does. An update is signed; the app checks it against the key
// in tauri.conf.json, downloads it, installs it and starts again (on Windows the installer closes the app and opens
// it again; elsewhere relaunch() does). The person's cores aren't touched: they live in the vault, not in the program.

import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";

export type { Update };

/** The newer version, if there is one (null: this is the newest). Throws when GitHub can't be reached. */
export const findUpdate = (): Promise<Update | null> => check({ timeout: 20_000 });

/** Downloads and installs it, telling how far it got (0 to 1; null while the size isn't known), then starts again. */
export async function installUpdate(update: Update, progress: (done: number | null) => void): Promise<void> {
  let total = 0, got = 0;
  await update.downloadAndInstall((e) => {
    if (e.event === "Started") total = e.data.contentLength ?? 0;
    else if (e.event === "Progress") { got += e.data.chunkLength; progress(total ? got / total : null); }
  });
  await relaunch();
}
