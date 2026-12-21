// BLOCKS: time placed on a day for a project, under a label, pencilled or done, with a note ("Yoga": what it was this
// time; '' for none). Hours are decimals (8.5 = 08:30).
// Every write goes through placeTimes: quarter hours, inside 00:00-24:00, at least a quarter hour long; moved past an
// edge, a block keeps its length. Erasing returns the block, so the screen can offer Undo (restoreBlock, same id).

import type { Db } from "../db";

export interface Block {
  id: number;
  projectId: number;
  label: string;
  day: string;
  start: number;
  end: number;
  done: boolean;
  note: string;
}

const COLUMNS = "id, project_id AS projectId, label, day, starts AS start, ends AS end, done, note";
const fromRow = (r: any): Block => ({ ...r, done: !!r.done });

export const listBlocks = async (db: Db): Promise<Block[]> =>
  (await db.all(`SELECT ${COLUMNS} FROM blocks ORDER BY id`)).map(fromRow);

const quarter = (h: number) => Math.round(h * 4) / 4;

/** Snapped to quarter hours and kept inside the day; a block is at least a quarter hour; past an edge, its length stays. */
export function placeTimes(start: number, end: number): [number, number] {
  let s = quarter(start), e = Math.max(quarter(end), s + 0.25);
  const length = Math.min(24, e - s);
  if (s < 0) [s, e] = [0, length];
  if (e > 24) [s, e] = [24 - length, 24];
  return [s, e];
}

export function cleanLabel(label: string): string {
  const clean = label.trim();
  if (!clean) throw new Error("A block needs a name");
  return clean;
}

export async function addBlock(db: Db, b: { projectId: number; label: string; day: string; start: number; end: number; done?: boolean; note?: string }): Promise<Block> {
  const [start, end] = placeTimes(b.start, b.end), label = cleanLabel(b.label), done = !!b.done, note = (b.note ?? "").trim();
  const [row] = await db.write([{ sql: "INSERT INTO blocks (project_id, label, day, starts, ends, done, note) VALUES (?, ?, ?, ?, ?, ?, ?)",
    params: [b.projectId, label, b.day, start, end, done ? 1 : 0, note] }]);
  return { id: row.lastId, projectId: b.projectId, label, day: b.day, start, end, done, note };
}

export async function moveBlock(db: Db, id: number, day: string, start: number, end: number): Promise<void> {
  const [s, e] = placeTimes(start, end);
  await db.write([{ sql: "UPDATE blocks SET day = ?, starts = ?, ends = ? WHERE id = ?", params: [day, s, e, id] }]);
}

export async function setDone(db: Db, ids: number[], done: boolean): Promise<void> {
  await db.write(ids.map((id) => ({ sql: "UPDATE blocks SET done = ? WHERE id = ?", params: [done ? 1 : 0, id] })));
}

export async function renameBlock(db: Db, id: number, label: string): Promise<void> {
  await db.write([{ sql: "UPDATE blocks SET label = ? WHERE id = ?", params: [cleanLabel(label), id] }]);
}

export async function setNote(db: Db, id: number, note: string): Promise<void> {
  await db.write([{ sql: "UPDATE blocks SET note = ? WHERE id = ?", params: [note.trim(), id] }]);
}

export async function eraseBlock(db: Db, id: number): Promise<Block> {
  const [row] = await db.all(`SELECT ${COLUMNS} FROM blocks WHERE id = ?`, [id]);
  if (!row) throw new Error("That block is already gone");
  await db.write([{ sql: "DELETE FROM blocks WHERE id = ?", params: [id] }]);
  return fromRow(row);
}

export async function restoreBlock(db: Db, b: Block): Promise<void> {
  await db.write([{ sql: "INSERT INTO blocks (id, project_id, label, day, starts, ends, done, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    params: [b.id, b.projectId, b.label, b.day, b.start, b.end, b.done ? 1 : 0, b.note] }]);
}
