// CORES: everything one person keeps in the app, each in a folder: its database (timesight.db), files/, backups/ and core.json (its
// name, short: "Sam"; and whose it is, the person: "Sam Field"). Cores live side by side in the VAULT, a folder of
// cores (Documents/<the app's name> unless another is picked). Rust opens, makes and lists them (src-tauri/src/cores.rs); this
// file remembers, on this computer, which core was open last (reopened at start), the recent ones and where the vault is.
// THE DEMO isn't a core: a database in memory, filled with a made-up life (domain/demo.ts), gone when it's left.

import { invoke } from "@tauri-apps/api/core";
import { FILE, NAME } from "./brand";
import { documentDir, homeDir, join } from "@tauri-apps/api/path";
import { fillDemo } from "./domain/demo";
import { migrate } from "./domain/schema";
import { tauriDb } from "./tauri-db";

/** A core found in the vault (or opened before), not opened. */
export interface CoreRef {
  name: string;
  person?: string | null;
  folder: string;
}

export interface Core extends CoreRef {
  database: string;
  demo?: boolean;
}

const LAST = `${FILE}.lastCore`; // the open core's database
const VAULT = `${FILE}.vault`;
const RECENT = `${FILE}.recentCores`;
const KEEP_RECENT = 6;
const CLOSED_ENV = `${FILE}.closedEnvCore`; // in sessionStorage: the SIGHT_DB core was closed, so a reload doesn't
// reopen it (the window's session ends with the app)

const DEMO = `${FILE}.demo`; // in sessionStorage: the demo is open (a reload finds it, the next start doesn't)
const THE_DEMO: Core = { name: "Demo", folder: "", database: "", demo: true };

export async function openDemo(today: string): Promise<Core> {
  await invoke("open_demo");
  await migrate(tauriDb);
  await fillDemo(tauriDb, today);
  sessionStorage.setItem(DEMO, "1");
  return THE_DEMO;
}

/** The demo, if it's what is open. */
export async function demoCore(): Promise<Core | null> {
  if (!sessionStorage.getItem(DEMO)) return null;
  try {
    if ((await tauriDb.all("SELECT id FROM chapters LIMIT 1")).length) return THE_DEMO;
  } catch { /* the app was restarted under this page: there's no demo any more */ }
  sessionStorage.removeItem(DEMO);
  return null;
}

/** The core to open at start: SIGHT_DB from the environment (tests, development on a copy: never remembered), else
 * the core open when the app last closed. */
export async function startupCore(): Promise<{ path: string | null; fromEnv: boolean }> {
  const fromEnv = sessionStorage.getItem(CLOSED_ENV) ? null : await invoke<string | null>("database_from_env");
  return fromEnv ? { path: fromEnv, fromEnv: true } : { path: localStorage.getItem(LAST), fromEnv: false };
}

export function recentCores(): CoreRef[] {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT) ?? "[]");
    return Array.isArray(list) ? list.filter((c) => typeof c?.folder === "string" && typeof c?.name === "string") : [];
  } catch {
    return [];
  }
}

/** Two paths to the same folder (Windows ignores case). */
export const samePath = (a: string, b: string) => a.replace(/[\\/]+$/, "").toLowerCase() === b.replace(/[\\/]+$/, "").toLowerCase();

/** Opened: the core to reopen at start, and first among the recent ones. */
export function rememberCore(core: Core) {
  localStorage.setItem(LAST, core.database);
  const rest = recentCores().filter((c) => !samePath(c.folder, core.folder));
  const first: CoreRef = { name: core.name, person: core.person, folder: core.folder };
  localStorage.setItem(RECENT, JSON.stringify([first, ...rest].slice(0, KEEP_RECENT)));
}

/** Off the title screen's list (its files stay where they are); not reopened at start either. */
export function forgetRecent(folder: string) {
  localStorage.setItem(RECENT, JSON.stringify(recentCores().filter((c) => !samePath(c.folder, folder))));
  const last = localStorage.getItem(LAST);
  if (last && samePath(last.replace(/[\\/][^\\/]*$/, ""), folder)) localStorage.removeItem(LAST);
}

/** Opens a core (its folder, or a database file) and brings its tables up to date. Throws a readable message. */
export async function openCore(path: string, remember = true): Promise<Core> {
  const core = await invoke<Core>("open_core", { path });
  sessionStorage.removeItem(DEMO);
  await migrate(tauriDb);
  if (remember) rememberCore(core);
  return core;
}

/** "Sam Field" -> "sam-field": the new core's folder in the vault. */
export function folderName(name: string): string {
  return name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "core";
}

/** Makes a new, empty core in the vault and opens it. */
export async function createCore(vault: string, name: string, person: string | null = null): Promise<Core> {
  const core = await invoke<Core>("create_core", { folder: await join(vault, folderName(name)), name, person });
  sessionStorage.removeItem(DEMO);
  await migrate(tauriDb);
  rememberCore(core);
  return core;
}

/** Closes the open core, or leaves the demo: the title screen shows, now and at the next start. */
export async function closeCore(): Promise<void> {
  await invoke("close_core");
  sessionStorage.removeItem(DEMO);
  localStorage.removeItem(LAST);
  sessionStorage.setItem(CLOSED_ENV, "1");
}

export function listCores(vault: string): Promise<CoreRef[]> {
  return invoke<CoreRef[]>("list_cores", { vault });
}

/** The person's Documents folder; their home folder where there's none (some Linux desktops don't name one). */
export const documents = (): Promise<string> => documentDir().catch(() => homeDir());

/** Where cores live: the folder picked, else Documents/<the app's name>. */
export async function vaultFolder(): Promise<string> {
  return localStorage.getItem(VAULT) ?? (await join(await documents(), NAME));
}

export function setVaultFolder(path: string) {
  localStorage.setItem(VAULT, path);
}
