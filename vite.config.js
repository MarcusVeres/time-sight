import { defineConfig } from "vite";
import { sveltekit } from "@sveltejs/kit/vite";
import tailwindcss from "@tailwindcss/vite";
import process from "node:process";
import os from "node:os";
import path from "node:path";
const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig(() => ({
  plugins: [tailwindcss(), sveltekit()],

  // Vite's dependency cache lives in the system temp folder, not node_modules/.vite: synced or scanned
  // folders (Dropbox, OneDrive, antivirus) lock its files mid-rename (EBUSY) and the window stays blank.
  // A second dev server (a test window on another port) gets its own (SIGHT_VITE_CACHE): sharing one breaks
  // the modules the first window still loads.
  cacheDir: path.join(os.tmpdir(), process.env.SIGHT_VITE_CACHE || "sight-vite"),

  // prevent Vite from obscuring rust errors
  clearScreen: false,
  // Tauri expects a fixed port. 1520, not Tauri's usual 1420: B Keeper uses that one, and both run side by side.
  server: {
    port: 1520,
    strictPort: true,
    host: host || "127.0.0.1",
    hmr: host ? { protocol: "ws", host, port: 1521 } : undefined,
    watch: { ignored: ["**/src-tauri/**"] },
  },
}));
