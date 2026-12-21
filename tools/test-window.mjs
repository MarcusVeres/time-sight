// A TEST WINDOW (Windows): a second copy of the app, beside the one you may have open, that the checks in this folder drive.
// Its own port (1530), WebView data, Vite cache and Rust build folder, with the DevTools port open (9433).
//   node tools/test-window.mjs <scratch folder> [database]
// It opens no core of yours: the title screen, or the database given (a COPY, never the real one). The checks point
// its vault at <scratch folder>/vault. Runs until its window is closed; Ctrl+C may leave the app and Vite behind (find
// them by port 1530 and stop those two PIDs, never by name).
import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

const [folder, database] = process.argv.slice(2);
if (!folder) { console.error("Usage: node tools/test-window.mjs <scratch folder> [database copy]"); process.exit(2); }

const config = { build: { devUrl: "http://localhost:1530", beforeDevCommand: "npx vite dev --port 1530 --strictPort" } };
const child = spawn(process.execPath, [resolve("node_modules/@tauri-apps/cli/tauri.js"), "dev", "--no-watch", "--config", JSON.stringify(config)], {
  stdio: "inherit",
  env: {
    ...process.env,
    PATH: `${join(homedir(), ".cargo", "bin")};${process.env.PATH}`,
    SIGHT_DB: database ? resolve(database) : "",
    SIGHT_VITE_CACHE: "sight-vite-test",
    CARGO_TARGET_DIR: join(process.env.LOCALAPPDATA, "sight", "target-test"),
    WEBVIEW2_USER_DATA_FOLDER: resolve(folder, "webview"),
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: "--remote-debugging-port=9433",
  },
});
child.on("exit", (code) => process.exit(code ?? 0));
