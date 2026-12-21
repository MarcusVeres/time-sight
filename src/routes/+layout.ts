// Tauri has no Node server: the app is a single-page app (adapter-static fallback, no SSR).
// The layout opens the core first; every page's load waits for it (await parent()). No core open: the title screen
// shows (ready: false), and each page's load returns its empty state.
// In a plain browser (`npm run dev` opened in Chrome) there's no Rust side to ask: a page says how to start the app.
import { isTauri } from "@tauri-apps/api/core";
import { closeCore, demoCore, openCore, startupCore, type Core } from "$lib/cores";

export const ssr = false;

export async function load() {
  const none = { ready: false as const, outside: false, error: "", core: null as Core | null };
  if (!isTauri()) return { ...none, outside: true };
  const demo = await demoCore();
  if (demo) return { ready: true as const, outside: false, error: "", core: demo };
  const { path, fromEnv } = await startupCore();
  if (!path) return none;
  try {
    return { ready: true as const, outside: false, error: "", core: await openCore(path, !fromEnv) };
  } catch (error) {
    await closeCore().catch(() => {}); // the title screen, with why
    return { ...none, error: String(error) };
  }
}
