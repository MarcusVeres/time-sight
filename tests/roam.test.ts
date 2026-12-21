import { describe, expect, it } from "vitest";
import { listBlocks, type Block } from "../src/lib/domain/blocks";
import { pencilIn } from "../src/lib/domain/catalog";
import { addChapter, getChapter, listChapters, openChapter, removeChapter, type Chapter } from "../src/lib/domain/chapters";
import { addProject, listProjects, type Project } from "../src/lib/domain/projects";
import { alongYear, bands, chapterOn, sums, weekOf, weigh, yearRows, yearsOf } from "../src/lib/domain/roam";
import { coreDb } from "./node-db";

const shape = { wake: 8, bed: 23, eating: 0 };
const chapter = (id: number, first: string, last: string): Chapter => ({ id, name: `C${id}`, first, last, ...shape });
const block = (day: string, hours: number, done: boolean, projectId = 1): Block => ({ id: 0, projectId, label: "x", day, start: 9, end: 9 + hours, done, note: "" }) as Block;

describe("the map's days", () => {
  it("a week runs Monday to Sunday, across a year's end too", () => {
    expect(weekOf("2027-01-01")).toEqual({ first: "2026-12-28", last: "2027-01-03" });
    expect(weekOf("2026-12-28").first).toBe("2026-12-28");
    expect(weekOf("2027-01-03").first).toBe("2026-12-28");
  });

  it("a year is twelve rows with every day once, weekdays lined up, never past 37 columns", () => {
    for (const [year, days] of [[2027, 365], [2028, 366]]) {
      const rows = yearRows(year);
      expect(rows.length).toBe(12);
      expect(new Set(rows.flatMap((r) => r.days)).size).toBe(days);
      for (const r of rows) {
        expect(r.pad + r.days.length).toBeLessThanOrEqual(37);
        expect(new Date(r.days[0] + "T12:00").getDay()).toBe((r.pad + 1) % 7);
      }
    }
  });

  it("shows from the first year kept to the next one", () => {
    expect(yearsOf([], [], "2027-03-01")).toEqual([2027, 2028]);
    expect(yearsOf([chapter(1, "2026-12-20", "2027-01-05")], [block("2025-06-01", 1, true)], "2027-03-01")).toEqual([2025, 2026, 2027, 2028]);
    expect(yearsOf([chapter(1, "2030-01-01", "2030-01-05")], [], "2027-03-01").at(-1)).toBe(2030);
  });
});

describe("chapters on the map", () => {
  const month = chapter(1, "2027-03-01", "2027-03-31"), week = chapter(2, "2027-03-08", "2027-03-14"), next = chapter(3, "2027-04-01", "2027-04-07");

  it("ones that overlap get lanes of their own; the next one takes the first lane again", () => {
    expect(bands([next, week, month], "2027-01-01", "2027-12-31").map((b) => [b.chapter.id, b.lane])).toEqual([[1, 0], [2, 1], [3, 0]]);
  });

  it("only the ones touching the days, an edge being enough", () => {
    expect(bands([month, week, next], "2027-03-31", "2027-04-01").map((b) => b.chapter.id)).toEqual([1, 3]);
    expect(bands([month], "2027-04-01", "2027-04-30")).toEqual([]);
  });

  it("a day opens the shortest chapter that has it, or none", () => {
    expect(chapterOn([month, week], "2027-03-10")?.id).toBe(2);
    expect(chapterOn([month, week], "2027-03-15")?.id).toBe(1);
    expect(chapterOn([month, week], "2027-05-01")).toBeUndefined();
  });

  it("lies along the year by its months, cut off at the year's ends", () => {
    expect(alongYear(month, 2027)).toEqual({ left: 2 / 12, width: 3 / 12 - 2 / 12 });
    const over = chapter(4, "2026-12-01", "2027-01-31");
    expect(alongYear(over, 2026)).toEqual({ left: 11 / 12, width: 1 - 11 / 12 });
    expect(alongYear(over, 2027)).toEqual({ left: 0, width: 1 / 12 });
  });
});

describe("hours on the map", () => {
  const projects = [1, 2].map((id) => ({ id, name: `P${id}`, color: id })) as Project[];
  const blocks = [block("2027-03-01", 2, true), block("2027-03-01", 5, false, 2), block("2027-03-02", 1, false, 2), block("2027-04-01", 1, false, 2)];

  it("adds up days, and names the biggest thing done, or pencilled if nothing is done", () => {
    const days = sums(blocks, "day", projects);
    expect(days.get("2027-03-01")).toEqual({ done: 2, plan: 5, projectId: 1 });
    expect(days.get("2027-03-02")).toEqual({ done: 0, plan: 1, projectId: 2 });
    expect(days.has("2027-03-03")).toBe(false);
  });

  it("adds up months the same way", () => {
    const months = sums(blocks, "month", projects);
    expect(months.get("2027-03")).toEqual({ done: 2, plan: 6, projectId: 1 });
    expect(months.get("2027-04")).toEqual({ done: 0, plan: 1, projectId: 2 });
  });
});

describe("chapters side by side", () => {
  const projects = [1, 2].map((id) => ({ id, name: `P${id}`, color: id })) as Project[];
  const blocks = [block("2027-03-01", 2, true), block("2027-03-02", 6, true, 2), block("2027-03-04", 3, false), block("2027-04-01", 9, true)];

  it("adds up a chapter's own days, done first and the biggest first", () => {
    const w = weigh(chapter(1, "2027-03-01", "2027-03-04"), blocks, projects, "2027-05-01");
    expect([w.done, w.plan, w.perDay]).toEqual([8, 3, 2]);
    expect(w.parts.map((p) => [p.name, p.done, p.hours])).toEqual([["P2", true, 6], ["P1", true, 2], ["P1", false, 3]]);
  });

  it("a day's share counts the days so far, and none before it begins", () => {
    const c = chapter(1, "2027-03-01", "2027-03-31");
    expect(weigh(c, blocks, projects, "2027-03-02").perDay).toBe(4);
    expect(weigh(c, blocks, projects, "2027-02-28").perDay).toBeNull();
  });
});

describe("roaming writes", () => {
  it("pencilling in outside a chapter places the card and changes no budget", async () => {
    const db = await coreDb(), garden = await addProject(db, "Garden", 6);
    await addChapter(db, { name: "April", first: "2027-04-01", last: "2027-04-30", ...shape }, []);
    await pencilIn(db, { kind: "new", label: "Garden", note: "", projectId: garden.id, projectName: "Garden" }, "2027-07-01", 9, 10, false);
    await pencilIn(db, { kind: "new", label: "Kites", note: "", projectId: null, projectName: "Kites" }, "2027-07-01", 10, 12, false);
    expect((await listBlocks(db)).map((b) => b.label)).toEqual(["Garden", "Kites"]);
    expect((await listProjects(db)).map((p) => p.here)).toEqual([false, false]);
    expect(await db.all("SELECT * FROM budgets")).toHaveLength(1);
    await openChapter(db, 1);
    expect((await listProjects(db)).map((p) => [p.name, p.here, p.budget])).toEqual([["Garden", true, 6], ["Kites", false, 0]]);
  });

  it("a chapter drawn on the map doesn't open, nor does taking it back turn to another", async () => {
    const db = await coreDb();
    await addChapter(db, { name: "April", first: "2027-04-01", last: "2027-04-30", ...shape }, []);
    const drawn = await addChapter(db, { name: "May", first: "2027-05-01", last: "2027-05-31", ...shape }, [], false);
    const open = async () => (await getChapter(db, await listChapters(db))).name;
    expect(await open()).toBe("April");
    await removeChapter(db, drawn);
    expect(await open()).toBe("April");
  });
});
