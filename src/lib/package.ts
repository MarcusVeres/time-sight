// A CORE IN ONE FILE (.timesight; the lab's .allsight opens too): export the open core, see what a file holds, import it as a NEW core, and the copy
// kept when a core is deleted. Rust packs and unpacks (src-tauri/src/package.rs).

import { invoke } from "@tauri-apps/api/core";
import { documentDir, join } from "@tauri-apps/api/path";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { FILE, FILE_TYPES, NAME } from "./brand";
import { folderName, forgetRecent, openCore, type Core, type CoreRef } from "./cores";

export const EXTENSION = FILE;

export interface Manifest {
  kind: string;
  format: number;
  appVersion: string;
  made: string;
  core: { name: string; person?: string; created: string };
  tables: Record<string, number>; // rows per table
  files: number;
}

/** Local time as "2026-12-17-1354": exports sort by when they were made. */
export function stamp(at = new Date()): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}-${two(at.getHours())}${two(at.getMinutes())}`;
}

/** "Sam Field" at 13:54 on 2026-12-17 -> "2026-12-17-1354-sam-field.timesight" (in the lab: .allsight) */
export const exportName = (name: string, at = new Date()) => `${stamp(at)}-${folderName(name)}.${EXTENSION}`;

const FILTERS = [{ name: `${NAME} file`, extensions: [EXTENSION] }];
const OPENS = [{ name: `${NAME} file`, extensions: FILE_TYPES }];

/** For OPENING a file: on macOS no filter at all. Its open panel greys out extensions the system doesn't know, so the
 * file couldn't be picked. Any file is safe to pick: reading refuses one that isn't the app's. */
const openFilters = () => (/Mac OS X|Macintosh/.test(navigator.userAgent) ? undefined : OPENS);

/** Asks where (Documents, by default), then exports the open core there. Returns the file's path; null: cancelled. */
export async function exportWithDialog(core: Core): Promise<string | null> {
  const target = await saveDialog({ title: `Export ${core.name}`, defaultPath: await join(await documentDir(), exportName(core.name)), filters: FILTERS });
  if (target) await invoke<Manifest>("export_core", { target });
  return target;
}

/** Asks for a file, then reads what it holds. null: cancelled. */
export async function pickPackage(): Promise<{ path: string; manifest: Manifest } | null> {
  const path = await openDialog({ title: `Open a ${NAME} file`, multiple: false, directory: false, filters: openFilters() });
  return path ? { path, manifest: await invoke<Manifest>("read_package", { path }) } : null;
}

/** The file's data (and its documents, if wanted) as a new core in the vault, named `name`; opened. */
export async function importCore(path: string, vault: string, name: string, files: boolean): Promise<Core> {
  const made = await invoke<Core>("import_core", { path, folder: await join(vault, folderName(name)), name, files });
  return openCore(made.folder); // an older file's tables are brought up to date
}

/** Where a deleted core's copy is kept: the vault's deleted/ folder (not a core, so not listed). */
export const DELETED = "deleted";

/** Deletes a core in the vault: a copy as one file in the vault's deleted/ first (Rust reads it back), then its folder
 * to the Recycle Bin. Returns the copy's path. */
export async function deleteCore(vault: string, core: CoreRef): Promise<string> {
  const copy = await invoke<string>("delete_core", { folder: core.folder, keepAs: await join(vault, DELETED, exportName(core.name)) });
  forgetRecent(core.folder);
  return copy;
}

/** A name not yet used in the vault: "Sam", else "Sam (2)", "Sam (3)"... (compared as folder names). */
export function freeName(name: string, folders: string[]): string {
  const used = new Set(folders.map((f) => f.toLowerCase()));
  if (!used.has(folderName(name))) return name;
  for (let n = 2; ; n++) if (!used.has(folderName(`${name} (${n})`))) return `${name} (${n})`;
}
