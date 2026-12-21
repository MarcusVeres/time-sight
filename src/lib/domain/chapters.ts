// CHAPTERS: windows onto the calendar. A chapter has a name, its days (first to last), the shape of a day in it (plan.ts)
// and its own budgets. It holds no cards: a card is on a day, and every chapter with that day shows it. So chapters may
// overlap (a week inside a month), and removing one never removes what was done.
// One is open: the setting "chapter". Budgets are read and changed for the open one (OPEN, in projects.ts).
// A core from before chapters (2026-12-21) had one plan (the setting "plan") and one budget per project: they become its
// first chapter. The old setting and column stay behind, unused (schema changes only add).

import type { Db, Step } from "../db";
import { addDays, rangeText } from "../time";
import { checkPlan, defaultPlan, type Plan } from "./plan";
import { getSetting, setSetting } from "./settings";

export interface Chapter extends Plan {
  id: number;
  name: string;
}

export const listChapters = (db: Db): Promise<Chapter[]> =>
  db.all<Chapter>("SELECT id, name, first, last, wake, bed, eating FROM chapters ORDER BY first, last, id");

/** Makes the first chapter, once: from the plan the core had, or a new one from today, with every project's budget. */
export async function startChapters(db: Db, today: string, name = ""): Promise<void> {
  if ((await listChapters(db)).length) return;
  const p = await getSetting<Plan>(db, "plan", defaultPlan(today));
  await db.write([
    { sql: "INSERT OR IGNORE INTO chapters (id, name, first, last, wake, bed, eating) VALUES (1, ?, ?, ?, ?, ?, ?)",
      params: [name.trim() || rangeText(p.first, p.last), p.first, p.last, p.wake, p.bed, p.eating] },
    { sql: "INSERT OR IGNORE INTO budgets (chapter_id, project_id, hours) SELECT 1, id, budget FROM projects" },
    { sql: "INSERT OR REPLACE INTO settings (key, value) VALUES ('chapter', '1')" },
  ]);
}

export const openChapter = (db: Db, id: number): Promise<void> => setSetting(db, "chapter", id);

/** The open chapter; if the setting points nowhere, the latest one, which is then open. */
export async function getChapter(db: Db, chapters: Chapter[]): Promise<Chapter> {
  const id = await getSetting(db, "chapter", 0), open = chapters.find((c) => c.id === id);
  if (open) return open;
  const last = chapters[chapters.length - 1];
  await openChapter(db, last.id);
  return last;
}

/** What a chapter's fields become, or what's wrong with them. No name: its days say it. */
export function checkChapter<T extends Plan & { name: string }>(asked: T): { chapter: T } | { error: string } {
  const checked = checkPlan(asked);
  if ("error" in checked) return checked;
  return { chapter: { ...asked, ...checked.plan, name: asked.name.trim() || rangeText(asked.first, asked.last) } };
}

/** The one that ends last. */
export const latestChapter = (chapters: Chapter[]): Chapter => [...chapters].sort((a, b) => b.last.localeCompare(a.last))[0];

/** The next chapter, as the form first offers it: the week after the latest one (or from today, if that's long past),
 * with days of the same shape. */
export function nextChapter(chapters: Chapter[], today: string): Plan {
  const latest = latestChapter(chapters), after = addDays(latest.last, 1);
  const first = after < today ? today : after;
  return { first, last: addDays(first, 6), wake: latest.wake, bed: latest.bed, eating: latest.eating };
}

export type Length = "week" | "fortnight" | "month";

/** The last day of a chapter of a week, two, or a month from its first ("29 January" to "28 February"). */
export function lastDay(first: string, length: Length): string {
  if (length !== "month") return addDays(first, length === "week" ? 6 : 13);
  const [y, m, d] = first.split("-").map(Number), days = new Date(y, m + 1, 0).getDate(); // the next month's length
  const next = new Date(y, m, Math.min(d, days));
  const iso = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`;
  return d > days ? iso : addDays(iso, -1);
}

/** Adds a chapter with the projects picked for it and their hours, and opens it (unless it's drawn on the map). */
export async function addChapter(db: Db, c: Plan & { name: string }, budgets: { projectId: number; hours: number }[], open = true): Promise<number> {
  const id = ((await db.all<{ id: number }>("SELECT COALESCE(MAX(id), 0) + 1 AS id FROM chapters"))[0]).id;
  await db.write([
    { sql: "INSERT INTO chapters (id, name, first, last, wake, bed, eating) VALUES (?, ?, ?, ?, ?, ?, ?)", params: [id, c.name, c.first, c.last, c.wake, c.bed, c.eating] },
    ...budgets.map((b): Step => ({ sql: "INSERT INTO budgets (chapter_id, project_id, hours) VALUES (?, ?, ?)", params: [id, b.projectId, Math.max(0, b.hours)] })),
    ...(open ? [{ sql: "INSERT OR REPLACE INTO settings (key, value) VALUES ('chapter', ?)", params: [String(id)] }] : []),
  ]);
  return id;
}

export async function saveChapter(db: Db, c: Chapter): Promise<void> {
  await db.write([{ sql: "UPDATE chapters SET name = ?, first = ?, last = ?, wake = ?, bed = ?, eating = ? WHERE id = ?", params: [c.name, c.first, c.last, c.wake, c.bed, c.eating, c.id] }]);
}

/** Gives a chapter another name, and nothing else; none, and its days name it. Returns the name it has now. */
export async function renameChapter(db: Db, c: Chapter, name: string): Promise<string> {
  const clean = name.trim() || rangeText(c.first, c.last);
  await db.write([{ sql: "UPDATE chapters SET name = ? WHERE id = ?", params: [clean, c.id] }]);
  return clean;
}

export interface RemovedChapter { chapter: Chapter; budgets: { projectId: number; hours: number }[] }

/** Removes a chapter and its budgets, never a card or a project; if it was open, its neighbour opens. The only one stays. */
export async function removeChapter(db: Db, id: number): Promise<RemovedChapter> {
  const chapters = await listChapters(db), at = chapters.findIndex((c) => c.id === id);
  if (at < 0) throw new Error("That chapter is already gone");
  if (chapters.length === 1) throw new Error("The only chapter stays: start another first");
  const budgets = await db.all<{ projectId: number; hours: number }>("SELECT project_id AS projectId, hours FROM budgets WHERE chapter_id = ? ORDER BY project_id", [id]);
  const neighbour = chapters[at - 1] ?? chapters[at + 1];
  await db.write([
    { sql: "DELETE FROM budgets WHERE chapter_id = ?", params: [id] },
    { sql: "DELETE FROM chapters WHERE id = ?", params: [id] },
    { sql: "UPDATE settings SET value = ? WHERE key = 'chapter' AND value = ?", params: [String(neighbour.id), String(id)] },
  ]);
  return { chapter: chapters[at], budgets };
}

export async function restoreChapter(db: Db, r: RemovedChapter): Promise<void> {
  const c = r.chapter;
  await db.write([
    { sql: "INSERT INTO chapters (id, name, first, last, wake, bed, eating) VALUES (?, ?, ?, ?, ?, ?, ?)", params: [c.id, c.name, c.first, c.last, c.wake, c.bed, c.eating] },
    ...r.budgets.map((b): Step => ({ sql: "INSERT INTO budgets (chapter_id, project_id, hours) SELECT ?, id, ? FROM projects WHERE id = ?", params: [c.id, b.hours, b.projectId] })),
    { sql: "INSERT OR REPLACE INTO settings (key, value) VALUES ('chapter', ?)", params: [String(c.id)] },
  ]);
}
