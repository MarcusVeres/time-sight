import { describe, expect, it } from "vitest";
import { addBlock, listBlocks } from "../src/lib/domain/blocks";
import { catalog, pencilIn } from "../src/lib/domain/catalog";
import { addChapter, checkChapter, getChapter, lastDay, listChapters, nextChapter, openChapter, removeChapter, renameChapter, restoreChapter, saveChapter, startChapters } from "../src/lib/domain/chapters";
import { addBudget, addProject, listProjects, restoreProject, stepBudget } from "../src/lib/domain/projects";
import { migrate, TABLES } from "../src/lib/domain/schema";
import { setSetting } from "../src/lib/domain/settings";
import { coreDb, emptyDb } from "./node-db";

const shape = { wake: 8, bed: 23, eating: 0 };
const budgets = async (db: Awaited<ReturnType<typeof coreDb>>) => (await listProjects(db)).map((p) => `${p.name} ${p.here ? p.budget : "-"}`);

/** A core with Garden (6 h) and Piano (2 h) in its first chapter, 1 to 12 March, and a card of each. */
async function two() {
  const db = await coreDb(), garden = await addProject(db, "Garden", 6), piano = await addProject(db, "Piano", 2);
  await addBlock(db, { projectId: garden.id, label: "Garden", day: "2027-03-02", start: 9, end: 11, done: true });
  await addBlock(db, { projectId: piano.id, label: "Piano", day: "2027-03-15", start: 9, end: 10 });
  return { db, garden, piano };
}

describe("the first chapter", () => {
  it("a new core's starts today and runs 12 days, named by them; the next day's load keeps it", async () => {
    const db = emptyDb();
    await migrate(db);
    await startChapters(db, "2027-03-01");
    await startChapters(db, "2027-03-02");
    expect(await listChapters(db)).toEqual([{ id: 1, name: "1 – 12 March 2027", first: "2027-03-01", last: "2027-03-12", wake: 8, bed: 23, eating: 0 }]);
  });

  it("takes over the plan and the budgets of a core from before chapters, cards untouched", async () => {
    const { chapters, budgets: _, ...before } = TABLES;
    const db = emptyDb(Object.values(before).join(";") + `; INSERT INTO projects (name, color, budget) VALUES ('Garden', 1, 6), ('Piano', 2, 0);
      INSERT INTO blocks (project_id, label, day, starts, ends, done, note) VALUES (1, 'Garden', '2027-05-01', 9, 11, 1, 'roses');`);
    await setSetting(db, "plan", { first: "2027-05-01", last: "2027-05-03", wake: 7, bed: 22, eating: 0 });
    const cards = await listBlocks(db);
    await migrate(db);
    await Promise.all([startChapters(db, "2027-06-01", "Spring"), startChapters(db, "2027-06-01", "Spring")]); // two loads at once
    expect(await listChapters(db)).toEqual([{ id: 1, name: "Spring", first: "2027-05-01", last: "2027-05-03", wake: 7, bed: 22, eating: 0 }]);
    expect(await budgets(db)).toEqual(["Garden 6", "Piano 0"]);
    expect(await listBlocks(db)).toEqual(cards);
  });
});

describe("chapters", () => {
  it("renames one and nothing else about it; with no name, its days say it", async () => {
    const { db } = await two(), [first] = await listChapters(db);
    await addChapter(db, { name: "April", first: "2027-04-01", last: "2027-04-30", ...shape }, []);
    const before = await listChapters(db);
    expect(await renameChapter(db, first, "  Spring ")).toBe("Spring");
    expect(await listChapters(db)).toEqual(before.map((c) => (c.id === first.id ? { ...c, name: "Spring" } : c)));
    expect(await renameChapter(db, first, " ")).toBe("1 – 12 March 2027");
  });

  it("a new one opens with the projects picked and their own hours; the first keeps its own", async () => {
    const { db, garden } = await two();
    const id = await addChapter(db, { name: "April", first: "2027-04-01", last: "2027-04-30", ...shape }, [{ projectId: garden.id, hours: 20 }]);
    expect((await getChapter(db, await listChapters(db))).id).toBe(id);
    expect(await budgets(db)).toEqual(["Garden 20", "Piano -"]);
    await addBudget(db, garden.id, 1);
    await openChapter(db, 1);
    expect(await budgets(db)).toEqual(["Garden 6", "Piano 2"]);
  });

  it("a project pencilled in from another chapter joins with those hours; one already here keeps its budget", async () => {
    const { db, garden } = await two();
    await addChapter(db, { name: "April", first: "2027-04-01", last: "2027-04-30", ...shape }, [{ projectId: garden.id, hours: 20 }]);
    for (const thing of catalog(await listBlocks(db))) await pencilIn(db, { kind: "thing", thing }, "2027-04-02", 9, 10.5);
    expect(await budgets(db)).toEqual(["Garden 20", "Piano 1.5"]);
  });

  it("at 0 / 0 a project leaves only the open chapter, though it has cards elsewhere; Undo finds the right one", async () => {
    const { db, piano } = await two(); // Piano's card is on 15 March, after the first chapter's days
    const { removed } = await stepBudget(db, piano.id, -2);
    expect(removed).toMatchObject({ chapter: 1, gone: false });
    expect(await budgets(db)).toEqual(["Garden 6", "Piano -"]);
    await addChapter(db, { name: "April", first: "2027-04-01", last: "2027-04-30", ...shape }, []);
    await restoreProject(db, removed!, 2);
    expect(await budgets(db)).toEqual(["Garden -", "Piano -"]);
    await openChapter(db, 1);
    expect(await budgets(db)).toEqual(["Garden 6", "Piano 2"]);
  });

  it("removing one keeps every card and project, and opens its neighbour; Undo brings it back open; the only one stays", async () => {
    const { db, garden } = await two(), cards = await listBlocks(db);
    await expect(removeChapter(db, 1)).rejects.toThrow("The only chapter stays");
    const id = await addChapter(db, { name: "April", first: "2027-04-01", last: "2027-04-30", ...shape }, [{ projectId: garden.id, hours: 20 }]);
    const gone = await removeChapter(db, id);
    expect((await getChapter(db, await listChapters(db))).id).toBe(1);
    expect(await listBlocks(db)).toEqual(cards);
    await restoreChapter(db, gone);
    expect((await getChapter(db, await listChapters(db))).name).toBe("April");
    expect(await budgets(db)).toEqual(["Garden 20", "Piano -"]);
  });

  it("changes, checked: a cleared name becomes its days", async () => {
    const db = await coreDb(), [c] = await listChapters(db);
    expect(checkChapter({ ...c, last: "2027-02-01" })).toEqual({ error: "The last day can't come before the first" });
    const checked = checkChapter({ ...c, name: "  ", last: "2027-03-05" });
    if ("error" in checked) throw new Error(checked.error);
    await saveChapter(db, checked.chapter);
    expect((await listChapters(db))[0]).toMatchObject({ name: "1 – 5 March 2027", last: "2027-03-05" });
  });

  it("opens the latest when the setting points nowhere", async () => {
    const db = await coreDb();
    await setSetting(db, "chapter", 99);
    expect((await getChapter(db, await listChapters(db))).id).toBe(1);
    expect(await budgets(db)).toEqual([]);
    await addProject(db, "Garden", 3);
    expect(await budgets(db)).toEqual(["Garden 3"]);
  });

  it("offers the week after the latest one, or from today when that's past", () => {
    const c = [{ id: 1, name: "a", first: "2027-03-01", last: "2027-03-12", ...shape }, { id: 2, name: "b", first: "2027-02-01", last: "2027-02-07", ...shape }];
    expect(nextChapter(c, "2027-03-05")).toEqual({ first: "2027-03-13", last: "2027-03-19", ...shape });
    expect(nextChapter(c, "2027-06-01").first).toBe("2027-06-01");
  });

  it("knows how long a week, two and a month are", () => {
    expect(lastDay("2026-12-29", "week")).toBe("2027-01-04");
    expect(lastDay("2026-12-29", "fortnight")).toBe("2027-01-11");
    expect(lastDay("2027-01-01", "month")).toBe("2027-01-31");
    expect(lastDay("2026-12-29", "month")).toBe("2027-01-28");
    expect(lastDay("2027-01-30", "month")).toBe("2027-02-28"); // February has no 30th
    expect(lastDay("2027-01-29", "month")).toBe("2027-02-28");
  });
});
