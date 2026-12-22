import { describe, expect, it } from "vitest";
import { addBlock } from "../src/lib/domain/blocks";
import { addBudget, addProject, findProject, listProjects, restoreProject, setBudget, stepBudget } from "../src/lib/domain/projects";
import { renameProject } from "../src/lib/domain/rename";
import { coreDb } from "./node-db";

describe("projects", () => {
  it("gives each new project the next colour, 1 to 30, then round again", async () => {
    const db = await coreDb();
    for (let i = 0; i < 31; i++) await addProject(db, `Project ${i}`, 1);
    expect((await listProjects(db)).map((p) => p.color)).toEqual([...Array.from({ length: 30 }, (_, i) => i + 1), 1]);
  });

  it("refuses a second project with the same name in any case", async () => {
    const db = await coreDb();
    await addProject(db, "Garden", 4);
    await expect(addProject(db, " garden ", 2)).rejects.toThrow("A project called Garden already exists");
  });

  it("finds a project by name in any case", async () => {
    const db = await coreDb();
    await addProject(db, "Garden", 4);
    expect(findProject(await listProjects(db), "GARDEN ")?.name).toBe("Garden");
  });

  it("keeps budgets at zero or more", async () => {
    const db = await coreDb();
    const p = await addProject(db, "Garden", 4);
    await setBudget(db, p.id, -3);
    expect((await listProjects(db))[0].budget).toBe(0);
  });

  it("adds to a budget in the core, so quick clicks all count", async () => {
    const db = await coreDb();
    const p = await addProject(db, "Garden", 4);
    await Promise.all([addBudget(db, p.id, 1), addBudget(db, p.id, 1), addBudget(db, p.id, 1)]);
    expect((await listProjects(db))[0].budget).toBe(7);
    expect(await addBudget(db, p.id, -10)).toBe(0);
    expect((await listProjects(db))[0].budget).toBe(0);
  });

  it("renames, and refuses an empty or taken name", async () => {
    const db = await coreDb();
    const p = await addProject(db, "Garden", 4);
    await addProject(db, "Piano", 2);
    await renameProject(db, p.id, "Yard");
    expect((await listProjects(db))[0].name).toBe("Yard");
    await expect(renameProject(db, p.id, " ")).rejects.toThrow("A project needs a name");
    await expect(renameProject(db, p.id, "piano")).rejects.toThrow("A project called Piano already exists");
  });

  it("removes a project stepped down to 0 / 0, and puts it back on Undo", async () => {
    const db = await coreDb();
    const p = await addProject(db, "Garden", 1);
    await addProject(db, "Piano", 2);
    expect(await stepBudget(db, p.id, -1)).toEqual({ budget: 0, removed: { project: { ...p, budget: 0 }, chapter: 1, gone: true } });
    expect((await listProjects(db)).map((x) => x.name)).toEqual(["Piano"]);
    await restoreProject(db, { project: p, chapter: 1, gone: true }, 1);
    expect((await listProjects(db))[0]).toEqual({ id: p.id, name: "Garden", color: 1, budget: 1, typeId: null, here: true });
  });

  it("keeps a project at 0 budget while anything is placed in it, pencilled or done", async () => {
    const db = await coreDb();
    const p = await addProject(db, "Garden", 1);
    await addBlock(db, { projectId: p.id, label: "Garden", day: "2027-03-01", start: 10, end: 11 });
    expect(await stepBudget(db, p.id, -1)).toEqual({ budget: 0, removed: null });
    expect(await listProjects(db)).toHaveLength(1);
  });

  it("never removes a project on a step up", async () => {
    const db = await coreDb();
    const p = await addProject(db, "Garden", 0);
    expect(await stepBudget(db, p.id, 1)).toEqual({ budget: 1, removed: null });
  });
});
