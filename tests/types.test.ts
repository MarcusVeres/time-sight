import { describe, expect, it } from "vitest";
import type { Block } from "../src/lib/domain/blocks";
import { startChapters } from "../src/lib/domain/chapters";
import { biggest } from "../src/lib/domain/insights";
import { addProject, listProjects, type Project } from "../src/lib/domain/projects";
import { migrate } from "../src/lib/domain/schema";
import { addType, getColorBy, listTypes, paint, removeType, restoreType, saveType, setColorBy, setProjectType, startTypes, suggestType } from "../src/lib/domain/types";
import { ICONS } from "../src/lib/icons";
import { coreDb, emptyDb } from "./node-db";

async function started() {
  const db = await coreDb();
  await startTypes(db);
  return { db, types: await listTypes(db) };
}

describe("types", () => {
  it("start as nine, each its own colour and a real icon; a removed one stays removed", async () => {
    const { db, types } = await started();
    expect(types.map((t) => t.name)).toEqual(["Games", "Apps", "TV + movies", "Friends + family", "Exercise", "Home", "Food", "Work", "Rest"]);
    expect(types.map((t) => t.color)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const t of types) expect(ICONS[t.icon], t.icon).toBeTruthy();
    await removeType(db, types[0].id);
    await startTypes(db);
    expect((await listTypes(db)).length).toBe(8);
  });

  it("start once even when two loads ask together", async () => {
    const db = await coreDb();
    await Promise.all([startTypes(db), startTypes(db)]);
    expect((await listTypes(db)).length).toBe(9);
  });

  it("can be added, changed, and refuse an empty or taken name", async () => {
    const { db } = await started();
    const t = await addType(db, " Music ", "music");
    expect(t).toMatchObject({ name: "Music", color: 10, icon: "music" });
    await saveType(db, { ...t, name: "Practice", color: 5 });
    expect((await listTypes(db)).at(-1)).toEqual({ id: t.id, name: "Practice", color: 5, icon: "music" });
    await expect(addType(db, "games")).rejects.toThrow("A type called Games already exists");
    await expect(saveType(db, { ...t, name: " " })).rejects.toThrow("A type needs a name");
    await saveType(db, { ...t, name: "Practice", color: 30 });
    await expect(saveType(db, { ...t, color: 31 })).rejects.toThrow("A color is 1 to 30");
  });

  it("removing one leaves its projects without a type; Undo puts both back", async () => {
    const { db, types } = await started();
    const a = await addProject(db, "Garden", 1), b = await addProject(db, "Piano", 1);
    await setProjectType(db, a.id, types[5].id);
    await setProjectType(db, b.id, types[0].id);
    const gone = await removeType(db, types[5].id);
    expect((await listProjects(db)).map((p) => p.typeId)).toEqual([null, types[0].id]);
    await restoreType(db, gone);
    expect((await listProjects(db)).map((p) => p.typeId)).toEqual([types[5].id, types[0].id]);
    expect(await listTypes(db)).toEqual(types);
  });

  it("are suggested from whole words in a name", async () => {
    const { types } = await started();
    const hint = (name: string) => suggestType(name, types)?.name;
    expect(hint("Lunch + Tea")).toBe("Food");
    expect(hint("Morning walk")).toBe("Exercise");
    expect(hint("Office Work Time")).toBe("Work");
    expect(hint("Rest")).toBe("Rest");
    expect(hint("Great Endgame")).toBeUndefined(); // "eat" and "game" inside other words
  });

  it("reach a core from before them, its projects kept", async () => {
    const db = emptyDb("CREATE TABLE projects (id INTEGER PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE, color INTEGER NOT NULL, budget REAL NOT NULL DEFAULT 0); " +
      "INSERT INTO projects (name, color, budget) VALUES ('Garden', 3, 2);");
    expect(await migrate(db)).toEqual(expect.arrayContaining(["types", "projects.type_id"]));
    await startChapters(db, "2027-03-01");
    expect(await listProjects(db)).toEqual([{ id: 1, name: "Garden", color: 3, budget: 2, typeId: null, here: true }]);
  });
});

describe("colour by event or by type", () => {
  const types = [{ id: 1, name: "Games", color: 4, icon: "gamepad-2" }, { id: 2, name: "Apps", color: 8, icon: "code" }];
  const projects: Project[] = [{ id: 1, name: "Chess", color: 1, budget: 1, typeId: 1, here: true }, { id: 2, name: "Go", color: 2, budget: 1, typeId: 1, here: true },
    { id: 3, name: "Notes", color: 3, budget: 1, typeId: 2, here: true }, { id: 4, name: "Other", color: 5, budget: 1, typeId: null, here: true }];

  it("paints each project its own colour, or its type's, grey without one; the icon shows either way", () => {
    expect(paint(projects, types, "event").map((p) => p.color)).toEqual([1, 2, 3, 5]);
    expect(paint(projects, types, "type").map((p) => p.color)).toEqual([4, 4, 8, 0]);
    for (const by of ["event", "type"] as const) expect(paint(projects, types, by).map((p) => p.icon)).toEqual(["gamepad-2", "gamepad-2", "code", null]);
  });

  it("a day's biggest is the biggest type by type, and the biggest project by event", () => {
    const b = (id: number, projectId: number, start: number, end: number): Block => ({ id, projectId, label: "x", day: "2027-03-01", start, end, done: true, note: "" });
    const blocks = [b(1, 1, 8, 10), b(2, 2, 10, 13), b(3, 3, 14, 18)]; // Chess 2 + Go 3 = Games 5; Notes 4
    expect(biggest(blocks, "2027-03-01", false, paint(projects, types, "event"))?.projectId).toBe(3);
    expect(biggest(blocks, "2027-03-01", false, paint(projects, types, "type"))?.projectId).toBe(2); // Go stands for Games
  });

  it("keeps the choice in the core", async () => {
    const db = await coreDb();
    expect(await getColorBy(db)).toBe("event");
    await setColorBy(db, "type");
    expect(await getColorBy(db)).toBe("type");
  });
});
