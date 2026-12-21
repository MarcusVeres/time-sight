// THE PERSON'S SETTINGS live in their core: the settings table (key -> JSON), so they move with it (export, import, the
// daily backups). What belongs to this computer instead (which core was open last, where the vault is) stays in
// localStorage: lib/cores.ts.

import { one, type Db } from "../db";

/** The day weeks begin on: 0 Sunday, 1 Monday, 6 Saturday, or as this computer has it (window.ts). */
export type WeekStart = "auto" | 0 | 1 | 6;
export const getWeekStart = (db: Db): Promise<WeekStart> => getSetting<WeekStart>(db, "weekStart", "auto");

/** A setting's value, or `fallback` when the core has none (or holds something that isn't JSON). */
export async function getSetting<T>(db: Db, key: string, fallback: T): Promise<T> {
  const row = await one<{ value: string }>(db, "SELECT value FROM settings WHERE key = ?", [key]);
  if (!row) return fallback;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return fallback;
  }
}

export async function setSetting(db: Db, key: string, value: unknown): Promise<void> {
  await db.write([{
    sql: "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    params: [key, JSON.stringify(value)],
  }]);
}
