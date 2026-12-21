import { describe, expect, it } from "vitest";
import { addBlock, eraseBlock, listBlocks, moveBlock, placeTimes, renameBlock, restoreBlock, setDone, setNote } from "../src/lib/domain/blocks";
import { addProject } from "../src/lib/domain/projects";
import { coreDb } from "./node-db";

async function garden() {
  const db = await coreDb();
  const p = await addProject(db, "Garden", 6);
  return { db, projectId: p.id };
}

describe("blocks", () => {
  it("adds a block and lists it", async () => {
    const { db, projectId } = await garden();
    await addBlock(db, { projectId, label: "Weeding", day: "2027-03-01", start: 10, end: 12 });
    expect(await listBlocks(db)).toEqual([{ id: 1, projectId, label: "Weeding", day: "2027-03-01", start: 10, end: 12, done: false, note: "" }]);
  });

  it("snaps to quarter hours and stays inside the day", () => {
    expect(placeTimes(10.1, 11.9)).toEqual([10, 12]);
    expect(placeTimes(23, 25)).toEqual([22, 24]);
    expect(placeTimes(-1, 1)).toEqual([0, 2]);
    expect(placeTimes(5, 5)).toEqual([5, 5.25]);
  });

  it("moves across days and resizes through placeTimes", async () => {
    const { db, projectId } = await garden();
    const b = await addBlock(db, { projectId, label: "Weeding", day: "2027-03-01", start: 10, end: 12 });
    await moveBlock(db, b.id, "2027-03-02", 23.5, 25.5);
    expect((await listBlocks(db))[0]).toMatchObject({ day: "2027-03-02", start: 22, end: 24 });
  });

  it("marks several done at once, and back", async () => {
    const { db, projectId } = await garden();
    const a = await addBlock(db, { projectId, label: "Weeding", day: "2027-03-01", start: 10, end: 12 });
    const b = await addBlock(db, { projectId, label: "Mulch", day: "2027-03-01", start: 13, end: 14 });
    await setDone(db, [a.id, b.id], true);
    expect((await listBlocks(db)).every((x) => x.done)).toBe(true);
    await setDone(db, [a.id], false);
    expect((await listBlocks(db)).map((x) => x.done)).toEqual([false, true]);
  });

  it("renames one block, not its siblings", async () => {
    const { db, projectId } = await garden();
    const a = await addBlock(db, { projectId, label: "Weeding", day: "2027-03-01", start: 10, end: 12 });
    await addBlock(db, { projectId, label: "Weeding", day: "2027-03-02", start: 10, end: 12 });
    await renameBlock(db, a.id, "Mulch");
    expect((await listBlocks(db)).map((x) => x.label)).toEqual(["Mulch", "Weeding"]);
  });

  it("refuses an empty name", async () => {
    const { db, projectId } = await garden();
    const a = await addBlock(db, { projectId, label: "Weeding", day: "2027-03-01", start: 10, end: 12 });
    await expect(renameBlock(db, a.id, " ")).rejects.toThrow("A block needs a name");
  });

  it("erases and restores the same block", async () => {
    const { db, projectId } = await garden();
    const a = await addBlock(db, { projectId, label: "Weeding", day: "2027-03-01", start: 10, end: 12, done: true });
    const gone = await eraseBlock(db, a.id);
    expect(gone).toEqual(a);
    expect(await listBlocks(db)).toEqual([]);
    await restoreBlock(db, gone);
    expect(await listBlocks(db)).toEqual([a]);
  });

  it("keeps a note per card, trimmed; Undo of an erase keeps it", async () => {
    const { db, projectId } = await garden();
    const a = await addBlock(db, { projectId, label: "Garden", note: " compost ", day: "2027-03-01", start: 10, end: 12 });
    expect(a.note).toBe("compost");
    await setNote(db, a.id, "weeding");
    const gone = await eraseBlock(db, a.id);
    await restoreBlock(db, gone);
    expect((await listBlocks(db))[0].note).toBe("weeding");
    await setNote(db, a.id, "  ");
    expect((await listBlocks(db))[0].note).toBe("");
  });
});
