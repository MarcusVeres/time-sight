import { describe, expect, it } from "vitest";
import type { Block } from "../src/lib/domain/blocks";
import { getOrder, PROJECT_ORDERS, setOrder, sortProjects, TIME_ORDERS } from "../src/lib/domain/project-order";
import { addProject, listProjects, setColor } from "../src/lib/domain/projects";
import { setSetting } from "../src/lib/domain/settings";
import { coreDb } from "./node-db";

const project = (id: number, name: string, budget: number) => ({ id, name, color: 1, budget, typeId: null, here: true });
const projects = [project(1, "piano", 2), project(2, "Garden", 6), project(3, "Novel", 2), project(4, "Épée", 0)];
const block = (id: number, projectId: number, start: number, end: number, done: boolean): Block => ({ id, projectId, label: "x", day: "2027-03-01", start, end, done, note: "" });
const blocks = [block(1, 3, 8, 12, false), block(2, 1, 13, 15, true), block(3, 1, 16, 17, false)];
const names = (order: Parameters<typeof sortProjects>[2]) => sortProjects(projects, blocks, order).map((p) => p.name);

describe("the order of the projects list", () => {
  it("sorts four ways; ties stay as added", () => {
    expect(names("added")).toEqual(["piano", "Garden", "Novel", "Épée"]);
    expect(names("name")).toEqual(["Épée", "Garden", "Novel", "piano"]); // any case, accents where you'd look for them
    expect(names("budget")).toEqual(["Garden", "piano", "Novel", "Épée"]);
    expect(names("placed")).toEqual(["Novel", "piano", "Garden", "Épée"]); // done and pencilled both count
    expect(names("done")).toEqual(["piano", "Garden", "Novel", "Épée"]);
  });

  it("sorts by type: the types A to Z, the most time first inside each, the ones without a type last", () => {
    const typed = [{ ...projects[0], type: "Music" }, { ...projects[1], type: null }, { ...projects[2], type: "Music" }, { ...projects[3], type: "Apps" }];
    expect(sortProjects(typed, blocks, "type").map((p) => p.name)).toEqual(["Épée", "Novel", "piano", "Garden"]);
  });

  it("leaves the projects it's given as they were", () => {
    sortProjects(projects, blocks, "budget");
    expect(projects[0].name).toBe("piano");
  });

  it("keeps the choice in the core; anything unknown is the first", async () => {
    const db = await coreDb();
    expect(await getOrder(db, PROJECT_ORDERS)).toBe("added");
    await setOrder(db, PROJECT_ORDERS, "budget");
    expect(await getOrder(db, PROJECT_ORDERS)).toBe("budget");
    expect(await getOrder(db, TIME_ORDERS)).toBe("placed"); // the right column's is its own
    await setSetting(db, "projectOrder", "by mood");
    expect(await getOrder(db, PROJECT_ORDERS)).toBe("added");
  });
});

describe("a project's colour", () => {
  it("is one of the thirty, and only that project's changes", async () => {
    const db = await coreDb();
    const a = await addProject(db, "Garden", 1);
    await addProject(db, "Piano", 1);
    await setColor(db, a.id, 27);
    expect((await listProjects(db)).map((p) => p.color)).toEqual([27, 2]);
    for (const wrong of [0, 31, 2.5]) await expect(setColor(db, a.id, wrong)).rejects.toThrow("A color is 1 to 30");
  });
});
