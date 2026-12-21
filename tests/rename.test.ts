import { describe, expect, it } from "vitest";
import { addBlock, listBlocks } from "../src/lib/domain/blocks";
import { addProject, listProjects } from "../src/lib/domain/projects";
import { renameCard, renameProject, undoRename } from "../src/lib/domain/rename";
import { coreDb } from "./node-db";

async function exercise() {
  const db = await coreDb();
  const p = await addProject(db, "Exercise", 6);
  const other = await addProject(db, "Garden", 2);
  const day = "2027-03-01";
  const a = await addBlock(db, { projectId: p.id, label: "Exercise", day, start: 8, end: 9 });
  const b = await addBlock(db, { projectId: p.id, label: "exercise", day: "2027-03-02", start: 8, end: 9 });
  const own = await addBlock(db, { projectId: p.id, label: "Yoga", day, start: 18, end: 19 });
  const g = await addBlock(db, { projectId: other.id, label: "Exercise", day, start: 12, end: 13 });
  return { db, p, other, a, b, own, g };
}
const labels = async (db: Awaited<ReturnType<typeof coreDb>>) => (await listBlocks(db)).map((x) => x.label);

describe("one name everywhere", () => {
  it("renames a project and every card of it that carries its name, in any case", async () => {
    const { db, p } = await exercise();
    await renameProject(db, p.id, "Workout");
    expect((await listProjects(db)).map((x) => x.name)).toEqual(["Workout", "Garden"]);
    expect(await labels(db)).toEqual(["Workout", "Workout", "Yoga", "Exercise"]); // its own name stays; Garden's card isn't its
  });

  it("renaming a card named after its project renames the project, and so all its cards", async () => {
    const { db, b } = await exercise();
    await renameCard(db, b.id, "Workout");
    expect((await listProjects(db))[0].name).toBe("Workout");
    expect(await labels(db)).toEqual(["Workout", "Workout", "Yoga", "Exercise"]);
  });

  it("renaming a card with its own name renames every card of that name in its project", async () => {
    const { db, p, own } = await exercise();
    const again = await addBlock(db, { projectId: p.id, label: "yoga", day: "2027-03-03", start: 18, end: 19 });
    await renameCard(db, own.id, "Gym");
    expect((await listProjects(db))[0].name).toBe("Exercise");
    expect((await listBlocks(db)).filter((x) => [own.id, again.id].includes(x.id)).map((x) => x.label)).toEqual(["Gym", "Gym"]);
  });

  it("undoes exactly what it changed, even after a merge into a name already used", async () => {
    const { db, p, own } = await exercise();
    await addBlock(db, { projectId: p.id, label: "Gym", day: "2027-03-04", start: 7, end: 8 });
    const before = await labels(db);
    await undoRename(db, await renameCard(db, own.id, "Gym"));
    expect(await labels(db)).toEqual(before);
    await undoRename(db, await renameProject(db, p.id, "Workout"));
    expect(await labels(db)).toEqual(before);
    expect((await listProjects(db))[0].name).toBe("Exercise");
  });

  it("refuses an empty name, or a project's name already taken, and changes nothing", async () => {
    const { db, p, a, own } = await exercise();
    await expect(renameProject(db, p.id, " ")).rejects.toThrow("A project needs a name");
    await expect(renameCard(db, a.id, "garden")).rejects.toThrow("A project called Garden already exists");
    await expect(renameCard(db, own.id, " ")).rejects.toThrow("A block needs a name");
    expect(await labels(db)).toEqual(["Exercise", "exercise", "Yoga", "Exercise"]);
  });
});
