// PROJECTS: what time is budgeted to. Each has a name (unique in any case) and one of thirty colours (given in turn, or
// picked: --c1 to --c30, app.css; each palette names the first ten). Names are trimmed; a name already taken is refused, plainly,
// rather than made twice (renaming: rename.ts). BUDGETS belong to a chapter: here, always the open one (chapters.ts).
// `here`: the chapter gives it a budget, even 0. Stepped down to 0 / 0 (no budget, nothing placed in the chapter's days)
// it leaves the chapter; if it's in no other chapter and holds no card anywhere, it's gone. Either way it's handed
// back, so the screen can offer Undo.

import type { Db } from "../db";

export interface Project {
  id: number;
  name: string;
  color: number;
  budget: number;
  typeId: number | null;
  here: boolean;
  // How the screen shows it, set by paint() (types.ts), never stored: its type's name and icon, and whose hours it shares.
  type?: string | null;
  icon?: string | null;
  kin?: string;
}

/** The open chapter's id, in SQL. */
const OPEN = "(SELECT CAST(value AS INTEGER) FROM settings WHERE key = 'chapter')";
const SELECT = `SELECT p.id, p.name, p.color, COALESCE(b.hours, 0) AS budget, p.type_id AS typeId, b.hours IS NOT NULL AS here
  FROM projects p LEFT JOIN budgets b ON b.project_id = p.id AND b.chapter_id = ${OPEN}`;
const fromRow = (r: any): Project => ({ ...r, here: !!r.here });

/** Every project, whether or not the open chapter has it. */
export const listProjects = async (db: Db): Promise<Project[]> => (await db.all(`${SELECT} ORDER BY p.id`)).map(fromRow);

export const findProject = (projects: Project[], name: string): Project | undefined =>
  projects.find((p) => p.name.toLowerCase() === name.trim().toLowerCase());

export function cleanName(projects: Project[], name: string, except?: number): string {
  const clean = name.trim();
  if (!clean) throw new Error("A project needs a name");
  const taken = findProject(projects, clean);
  if (taken && taken.id !== except) throw new Error(`A project called ${taken.name} already exists`);
  return clean;
}

/** A new project, budgeted in the open chapter; with no budget (null), in none. */
export async function addProject(db: Db, name: string, budget: number | null): Promise<Project> {
  const projects = await listProjects(db);
  const clean = cleanName(projects, name), color = (projects.length % 30) + 1, hours = Math.max(0, budget ?? 0);
  const [done] = await db.write([
    { sql: "INSERT INTO projects (name, color) VALUES (?, ?)", params: [clean, color] },
    ...(budget === null ? [] : [{ sql: `INSERT INTO budgets (chapter_id, project_id, hours) VALUES (${OPEN}, last_insert_rowid(), ?)`, params: [hours] }]),
  ]);
  return { id: done.lastId, name: clean, color, budget: hours, typeId: null, here: budget !== null };
}

/** A project joins the open chapter with these hours; one that's in it already keeps its budget. */
export async function joinChapter(db: Db, id: number, hours: number): Promise<void> {
  await db.write([{ sql: `INSERT OR IGNORE INTO budgets (chapter_id, project_id, hours) VALUES (${OPEN}, ?, ?)`, params: [id, Math.max(0, hours)] }]);
}

export async function setBudget(db: Db, id: number, hours: number): Promise<void> {
  await db.write([{ sql: `INSERT INTO budgets (chapter_id, project_id, hours) VALUES (${OPEN}, ?, ?) ON CONFLICT (chapter_id, project_id) DO UPDATE SET hours = excluded.hours`,
    params: [id, Math.max(0, hours)] }]);
}

/** Adds `by` hours in the core itself (never below 0), so quick clicks all count; returns the budget now. */
export async function addBudget(db: Db, id: number, by: number): Promise<number> {
  await db.write([{ sql: `INSERT INTO budgets (chapter_id, project_id, hours) VALUES (${OPEN}, ?, MAX(0, ?)) ON CONFLICT (chapter_id, project_id) DO UPDATE SET hours = MAX(0, hours + ?)`,
    params: [id, by, by] }]);
  const [row] = await db.all<{ budget: number }>(`SELECT hours AS budget FROM budgets WHERE project_id = ? AND chapter_id = ${OPEN}`, [id]);
  return row?.budget ?? 0;
}

/** A project taken out: of `chapter`, and (`gone`) of the core altogether. */
export interface Removed { project: Project; chapter: number; gone: boolean }

/** A step of the − and + buttons: addBudget, then a step down that leaves 0 / 0 takes the project out. */
export async function stepBudget(db: Db, id: number, by: number): Promise<{ budget: number; removed: Removed | null }> {
  const budget = await addBudget(db, id, by);
  if (by >= 0 || budget > 0) return { budget, removed: null };
  const [row] = await db.all(`${SELECT} WHERE p.id = ?`, [id]);
  const [{ chapter }] = await db.all<{ chapter: number }>(`SELECT ${OPEN} AS chapter`);
  const [left, gone] = await db.write([
    { sql: `DELETE FROM budgets WHERE project_id = ? AND chapter_id = ? AND hours = 0 AND NOT EXISTS
        (SELECT 1 FROM blocks b JOIN chapters c ON c.id = ? WHERE b.project_id = ? AND b.day BETWEEN c.first AND c.last)`, params: [id, chapter, chapter, id] },
    { sql: "DELETE FROM projects WHERE id = ? AND NOT EXISTS (SELECT 1 FROM blocks WHERE project_id = ?) AND NOT EXISTS (SELECT 1 FROM budgets WHERE project_id = ?)", params: [id, id, id] },
  ]);
  return { budget, removed: left.changes && row ? { project: fromRow(row), chapter, gone: gone.changes > 0 } : null };
}

/** Puts it back as it was, in the chapter it left (another may be open by now). */
export async function restoreProject(db: Db, r: Removed, hours: number): Promise<void> {
  const p = r.project;
  await db.write([
    { sql: "INSERT OR IGNORE INTO projects (id, name, color, type_id) VALUES (?, ?, ?, ?)", params: [p.id, p.name, p.color, p.typeId] },
    { sql: "INSERT OR REPLACE INTO budgets (chapter_id, project_id, hours) VALUES (?, ?, ?)", params: [r.chapter, p.id, Math.max(0, hours)] },
  ]);
}

export async function setColor(db: Db, id: number, color: number): Promise<void> {
  if (!Number.isInteger(color) || color < 1 || color > 30) throw new Error("A color is 1 to 30");
  await db.write([{ sql: "UPDATE projects SET color = ? WHERE id = ?", params: [color, id] }]);
}

