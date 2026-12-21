// THE SCHEMA: every table a core has, in one place. migrate() runs each time a core opens: in a new core it makes
// everything, in an older one it adds what's missing. ADDITIVE ONLY: nothing is ever removed or changed, so a core
// from any earlier version opens, and it writes only when something is missing (the daily backup comes first).
//
// To add a table: one entry in TABLES. To add a column later: put it in the table's SQL (new cores) AND in COLUMNS
// (cores made before it). A NOT NULL column needs a default: SQLite refuses to add one without.

import type { Db } from "../db";

export const TABLES: Record<string, string> = {
  // The person's settings (key -> JSON), so they travel with the core: domain/settings.ts.
  settings: "CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
  // Kinds of projects, with an icon and a colour: domain/types.ts (since 2026-12-20). Before projects, which point to it.
  types: "CREATE TABLE types (id INTEGER PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE, color INTEGER NOT NULL, icon TEXT NOT NULL)",
  // What time is budgeted to: domain/projects.ts.
  projects: "CREATE TABLE projects (id INTEGER PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE, color INTEGER NOT NULL, budget REAL NOT NULL DEFAULT 0, type_id INTEGER REFERENCES types(id))",
  // Windows onto the calendar, and what each gives its projects: domain/chapters.ts (since 2026-12-21). A project's own
  // budget column is from before them, and no longer used.
  chapters: "CREATE TABLE chapters (id INTEGER PRIMARY KEY, name TEXT NOT NULL, first TEXT NOT NULL, last TEXT NOT NULL, wake REAL NOT NULL, bed REAL NOT NULL, eating REAL NOT NULL DEFAULT 0)",
  budgets: "CREATE TABLE budgets (chapter_id INTEGER NOT NULL REFERENCES chapters(id), project_id INTEGER NOT NULL REFERENCES projects(id), hours REAL NOT NULL DEFAULT 0, PRIMARY KEY (chapter_id, project_id))",
  // Birthdays and other days worth knowing about: domain/occasions.ts (since 2026-12-21).
  occasions: "CREATE TABLE occasions (id INTEGER PRIMARY KEY, name TEXT NOT NULL, day TEXT NOT NULL, yearly INTEGER NOT NULL DEFAULT 0, icon TEXT NOT NULL)",
  // Time placed on a day, pencilled or done: domain/blocks.ts. Hours as decimals (8.5 = 08:30); starts < ends <= 24.
  // A note says what it was this time ("Yoga" in Exercise), '' for none (since 2026-12-20).
  blocks: "CREATE TABLE blocks (id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id), label TEXT NOT NULL, " +
    "day TEXT NOT NULL, starts REAL NOT NULL, ends REAL NOT NULL, done INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', CHECK (starts >= 0 AND ends <= 24 AND ends > starts))",
};

/** Columns added after a table's first version: table -> column -> its type. */
export const COLUMNS: Record<string, Record<string, string>> = {
  blocks: { note: "TEXT NOT NULL DEFAULT ''" },
  projects: { type_id: "INTEGER REFERENCES types(id)" },
};

/** Adds missing tables and columns, all or nothing; returns what it added ("settings", "things.note"). */
export async function migrate(db: Db, tables = TABLES, columns = COLUMNS): Promise<string[]> {
  const have = new Set((await db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")).map((r) => r.name));
  const steps: { added: string; sql: string }[] = [];
  for (const [table, sql] of Object.entries(tables)) if (!have.has(table)) steps.push({ added: table, sql });
  for (const [table, wanted] of Object.entries(columns)) {
    if (!have.has(table)) continue; // just made above, with every column
    const there = new Set((await db.all<{ name: string }>("SELECT name FROM pragma_table_info(?)", [table])).map((r) => r.name));
    for (const [column, type] of Object.entries(wanted)) {
      if (!there.has(column)) steps.push({ added: `${table}.${column}`, sql: `ALTER TABLE ${table} ADD COLUMN ${column} ${type}` });
    }
  }
  if (steps.length) await db.write(steps.map(({ sql }) => ({ sql })));
  return steps.map((s) => s.added);
}
