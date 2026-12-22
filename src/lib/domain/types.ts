// TYPES: what kind of thing a project is (Games, Food...), each with an icon (lib/icons.ts) and one of the thirty colours.
// A project has one type or none. A core starts with nine, once: they're the person's to rename, add to or remove.
// The screen colours by event (each project's own colour) or by type; paint() does it in one place, so everything that
// draws a project follows. Removing a type leaves its projects without one, and hands back what Undo needs.

import type { Db } from "../db";
import type { Project } from "./projects";
import { getSetting, setSetting } from "./settings";

export interface Type {
  id: number;
  name: string;
  color: number;
  icon: string;
}

export type ColorBy = "event" | "type";

/** The first four are the owner's (2026-12-18); the rest, suggested and OK'd (2026-12-20). */
const STARTERS: [string, string][] = [["Games", "gamepad-2"], ["Apps", "app-window"], ["TV + movies", "tv"], ["Friends + family", "users"],
  ["Exercise", "dumbbell"], ["Home", "house"], ["Food", "utensils"], ["Work", "briefcase"], ["Rest", "sofa"]];

/** Words in a project's name that hint at a starter's kind, by its icon (so a renamed type still gets its hints). */
const HINTS: Record<string, string> = {
  "utensils": "cook cooking eat eating food lunch dinner breakfast meal meals bake baking",
  "dumbbell": "exercise gym yoga run running walk walks workout stretch swim hike",
  "gamepad-2": "game games gaming",
  "app-window": "app apps software website",
  "tv": "tv movie movies film films series show shows",
  "users": "friend friends family mom dad party visit",
  "house": "home house chores clean cleaning laundry garden gardening",
  "briefcase": "work job office meeting meetings",
  "sofa": "rest relax nap sleep break",
};

const NONE = 0; // --c0: grey, for no type

export const listTypes = (db: Db): Promise<Type[]> => db.all<Type>("SELECT id, name, color, icon FROM types ORDER BY id");

/** Gives a core its starting types the first time only: ones removed later stay removed. */
export async function startTypes(db: Db): Promise<void> {
  if (await getSetting(db, "typesStarted", false)) return;
  await db.write([
    ...STARTERS.map(([name, icon], i) => ({ sql: "INSERT OR IGNORE INTO types (name, color, icon) VALUES (?, ?, ?)", params: [name, i + 1, icon] })),
    { sql: "INSERT OR REPLACE INTO settings (key, value) VALUES ('typesStarted', 'true')" },
  ]);
}

async function cleanName(db: Db, name: string, except?: number): Promise<string> {
  const clean = name.trim();
  if (!clean) throw new Error("A type needs a name");
  const taken = (await listTypes(db)).find((t) => t.name.toLowerCase() === clean.toLowerCase());
  if (taken && taken.id !== except) throw new Error(`A type called ${taken.name} already exists`);
  return clean;
}

export async function addType(db: Db, name: string, icon = "star"): Promise<Type> {
  const clean = await cleanName(db, name), color = ((await listTypes(db)).length % 30) + 1;
  const [done] = await db.write([{ sql: "INSERT INTO types (name, color, icon) VALUES (?, ?, ?)", params: [clean, color, icon] }]);
  return { id: done.lastId, name: clean, color, icon };
}

/** Saves a type as given (its name cleaned and checked). */
export async function saveType(db: Db, t: Type): Promise<void> {
  const clean = await cleanName(db, t.name, t.id);
  if (!Number.isInteger(t.color) || t.color < 1 || t.color > 30) throw new Error("A color is 1 to 30");
  await db.write([{ sql: "UPDATE types SET name = ?, color = ?, icon = ? WHERE id = ?", params: [clean, t.color, t.icon, t.id] }]);
}

export async function setProjectType(db: Db, projectId: number, typeId: number | null): Promise<void> {
  await db.write([{ sql: "UPDATE projects SET type_id = ? WHERE id = ?", params: [typeId, projectId] }]);
}

export interface RemovedType { type: Type; projectIds: number[] }

export async function removeType(db: Db, id: number): Promise<RemovedType> {
  const type = (await listTypes(db)).find((t) => t.id === id);
  if (!type) throw new Error("That type is already gone");
  const projectIds = (await db.all<{ id: number }>("SELECT id FROM projects WHERE type_id = ? ORDER BY id", [id])).map((p) => p.id);
  await db.write([{ sql: "UPDATE projects SET type_id = NULL WHERE type_id = ?", params: [id] }, { sql: "DELETE FROM types WHERE id = ?", params: [id] }]);
  return { type, projectIds };
}

export async function restoreType(db: Db, r: RemovedType): Promise<void> {
  const { id, name, color, icon } = r.type;
  await db.write([{ sql: "INSERT INTO types (id, name, color, icon) VALUES (?, ?, ?, ?)", params: [id, name, color, icon] },
    ...r.projectIds.map((p) => ({ sql: "UPDATE projects SET type_id = ? WHERE id = ?", params: [id, p] }))]);
}

/** The type a project's name hints at, whole words only; for the screen to suggest, never set by itself. */
export function suggestType(name: string, types: Type[]): Type | undefined {
  const words = new Set(name.toLowerCase().split(/[^\p{L}\p{N}]+/u));
  return types.find((t) => t.name.toLowerCase() === name.trim().toLowerCase()) ?? types.find((t) => HINTS[t.icon]?.split(" ").some((w) => words.has(w)));
}

export async function getColorBy(db: Db): Promise<ColorBy> {
  return (await getSetting<string>(db, "colorBy", "event")) === "type" ? "type" : "event";
}

export const setColorBy = (db: Db, by: ColorBy): Promise<void> => setSetting(db, "colorBy", by);

/** The projects as the screen draws them: each with its type's name and icon, and coloured by event or by type (grey
 * without one). `kin`: whose hours count as one when a day shows its biggest. */
export function paint(projects: Project[], types: Type[], by: ColorBy): Project[] {
  return projects.map((p) => {
    const t = types.find((x) => x.id === p.typeId), kind = { type: t?.name ?? null, icon: t?.icon ?? null };
    return by === "event" ? { ...p, ...kind } : { ...p, ...kind, color: t?.color ?? NONE, kin: t ? `type ${t.id}` : undefined };
  });
}
