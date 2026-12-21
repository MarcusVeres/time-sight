// RENAMING: one name everywhere. A project's name is also the name on its cards (a new thing pencilled in is named
// after its project), so renaming the project renames those cards, and renaming one of those cards renames the project.
// A card with a name of its own ("Garden: weeding") renames every card of that name in its project. Names compare in
// any case. Each rename says exactly what it changed, so undoRename puts back just that, even after a merge.

import type { Db, Step } from "../db";
import { cleanLabel } from "./blocks";
import { cleanName, listProjects } from "./projects";

export interface Renamed {
  project: { id: number; name: string } | null; // the project's old name, if it was renamed
  blocks: { id: number; label: string }[]; // each changed card's old label
}

const cardsNamed = (db: Db, projectId: number, label: string) =>
  db.all<{ id: number; label: string }>("SELECT id, label FROM blocks WHERE project_id = ? AND lower(label) = lower(?) ORDER BY id", [projectId, label]);

const relabel = (ids: number[], label: string): Step[] => ids.map((id) => ({ sql: "UPDATE blocks SET label = ? WHERE id = ?", params: [label, id] }));

export async function renameProject(db: Db, id: number, name: string): Promise<Renamed> {
  const projects = await listProjects(db);
  const clean = cleanName(projects, name, id), old = projects.find((p) => p.id === id);
  if (!old) throw new Error("That project is already gone");
  const blocks = await cardsNamed(db, id, old.name);
  await db.write([{ sql: "UPDATE projects SET name = ? WHERE id = ?", params: [clean, id] }, ...relabel(blocks.map((b) => b.id), clean)]);
  return { project: { id, name: old.name }, blocks };
}

export async function renameCard(db: Db, blockId: number, label: string): Promise<Renamed> {
  const [card] = await db.all<{ projectId: number; label: string; project: string }>(
    "SELECT b.project_id AS projectId, b.label, p.name AS project FROM blocks b JOIN projects p ON p.id = b.project_id WHERE b.id = ?", [blockId]);
  if (!card) throw new Error("That block is already gone");
  if (card.label.toLowerCase() === card.project.toLowerCase()) return renameProject(db, card.projectId, label);
  const clean = cleanLabel(label), blocks = await cardsNamed(db, card.projectId, card.label);
  await db.write(relabel(blocks.map((b) => b.id), clean));
  return { project: null, blocks };
}

export async function undoRename(db: Db, r: Renamed): Promise<void> {
  await db.write([
    ...(r.project ? [{ sql: "UPDATE projects SET name = ? WHERE id = ?", params: [r.project.name, r.project.id] }] : []),
    ...r.blocks.map((b) => ({ sql: "UPDATE blocks SET label = ? WHERE id = ?", params: [b.label, b.id] })),
  ]);
}
