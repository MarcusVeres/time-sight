import { describe, expect, it } from "vitest";
import { getChapter, listChapters, removeChapter } from "../src/lib/domain/chapters";
import { addFollowing, continueChapters, following, getPattern, setPattern } from "../src/lib/domain/patterns";
import { addProject } from "../src/lib/domain/projects";
import { coreDb } from "./node-db";

/** A core whose only chapter is 1 to 12 March 2027 (8 to 23), with three budgets. */
async function core() {
  const db = await coreDb();
  for (const [name, hours] of [["Garden", 24], ["Piano", 0.5], ["Kites", 0]] as const) await addProject(db, name, hours);
  return db;
}
const names = async (db: Awaited<ReturnType<typeof core>>) => (await listChapters(db)).map((c) => c.name);

describe("the next chapter's days", () => {
  it("follow the latest, as long as asked; none while one is waiting ahead", async () => {
    const chapters = await listChapters(await core());
    expect(following(chapters, "2027-03-05", "week")).toMatchObject({ first: "2027-03-13", last: "2027-03-19", wake: 8, bed: 23, eating: 0 });
    expect(following(chapters, "2027-03-05", "month")).toMatchObject({ first: "2027-03-13", last: "2027-04-12" });
    expect(following(chapters, "2027-02-20", "week")).toBeNull();
  });

  it("begin today when the latest is long past", async () => {
    expect(following(await listChapters(await core()), "2027-06-01", "fortnight")).toMatchObject({ first: "2027-06-01", last: "2027-06-14" });
  });
});

describe("keeping it", () => {
  it("takes the projects along with hours to fit, and leaves the open chapter open", async () => {
    const db = await core();
    const made = await addFollowing(db, following(await listChapters(db), "2027-03-05", "week")!);
    expect(made.name).toBe("13 – 19 March 2027");
    expect((await db.all<{ hours: number }>("SELECT hours FROM budgets WHERE chapter_id = ? ORDER BY project_id", [made.id])).map((b) => b.hours)).toEqual([14, 1, 0]);
    expect((await getChapter(db, await listChapters(db))).id).toBe(1);
  });
});

describe("the pattern", () => {
  it("is by hand until chosen, and by hand or suggesting makes nothing", async () => {
    const db = await core();
    expect(await getPattern(db)).toEqual({ mode: "hand", length: "week" });
    expect(await continueChapters(db, "2027-03-05")).toBeNull();
    await setPattern(db, { mode: "suggest", length: "week" });
    expect(await continueChapters(db, "2027-03-05")).toBeNull();
    expect(await names(db)).toHaveLength(1);
  });

  it("made for you: one ahead, and the next only once that one is under way", async () => {
    const db = await core();
    await setPattern(db, { mode: "make", length: "week" });
    expect((await continueChapters(db, "2027-03-05"))?.name).toBe("13 – 19 March 2027");
    expect(await continueChapters(db, "2027-03-05")).toBeNull();
    expect(await continueChapters(db, "2027-03-12")).toBeNull();
    expect((await continueChapters(db, "2027-03-13"))?.name).toBe("20 – 26 March 2027");
    expect(await names(db)).toHaveLength(3);
  });

  it("one taken back stays away, until the pattern is chosen again", async () => {
    const db = await core();
    await setPattern(db, { mode: "make", length: "week" });
    const made = await continueChapters(db, "2027-03-05");
    await removeChapter(db, made!.id);
    expect(await continueChapters(db, "2027-03-05")).toBeNull();
    expect(await continueChapters(db, "2027-03-11")).toBeNull();
    await setPattern(db, { mode: "make", length: "fortnight" });
    expect((await continueChapters(db, "2027-03-11"))?.name).toBe("13 – 26 March 2027");
  });
});
