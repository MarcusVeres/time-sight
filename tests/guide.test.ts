import { describe, expect, it } from "vitest";
import { getChapter, listChapters } from "../src/lib/domain/chapters";
import { drawFirst, firstDays, getGuide, redrawFirst, setGuide } from "../src/lib/domain/guide";
import { addProject } from "../src/lib/domain/projects";
import { monthRows, yearRows } from "../src/lib/domain/roam";
import { migrate } from "../src/lib/domain/schema";
import { coreDb, emptyDb } from "./node-db";

const today = "2026-12-21";
const fresh = async () => { const db = emptyDb(); await migrate(db); await setGuide(db, "draw"); return db; };

describe("the days pulled over", () => {
  it("are the chapter's, over New Year too; ones already past are left out", () => {
    expect(firstDays("2026-12-24", "2027-01-05", today)).toEqual({ first: "2026-12-24", last: "2027-01-05" });
    expect(firstDays("2026-12-10", "2026-12-28", today)).toEqual({ first: today, last: "2026-12-28" });
    expect(firstDays("2026-12-01", "2026-12-20", today)).toBeNull();
  });

  it("a click on one day is a week from there; from a past one to today, a day", () => {
    expect(firstDays("2026-12-30", "2026-12-30", today)).toEqual({ first: "2026-12-30", last: "2027-01-05" });
    expect(firstDays("2026-12-19", today, today)).toEqual({ first: today, last: today });
    expect(firstDays("2026-12-19", "2026-12-19", today)).toBeNull();
  });
});

describe("the months around today", () => {
  it("run on over a year's end, this one in the middle", () => {
    expect(monthRows("2026-10", 5).map((r) => r.month)).toEqual(["2026-10", "2026-11", "2026-12", "2027-01", "2027-02"]);
    expect(monthRows("2027-01", 12, 0)).toEqual(yearRows(2027, 0));
  });
});

describe("the first chapter", () => {
  it("is drawn, open, and waits to be entered; asked for twice, it's made once", async () => {
    const db = await fresh();
    await drawFirst(db, { first: "2026-12-24", last: "2027-01-05" });
    await drawFirst(db, { first: "2026-12-24", last: "2027-01-05" });
    const chapters = await listChapters(db);
    expect(chapters).toEqual([{ id: 1, name: "24 December 2026 – 5 January 2027", first: "2026-12-24", last: "2027-01-05", wake: 8, bed: 23, eating: 0 }]);
    expect([(await getChapter(db, chapters)).id, await getGuide(db)]).toEqual([1, "enter"]);
  });

  it("can be drawn again, but never once something is in it", async () => {
    const db = await fresh();
    await drawFirst(db, { first: today, last: "2026-12-27" });
    await redrawFirst(db);
    expect([(await listChapters(db)).length, await getGuide(db)]).toEqual([0, "draw"]);
    await drawFirst(db, { first: today, last: "2026-12-27" });
    await addProject(db, "Garden", 3);
    await redrawFirst(db);
    expect([(await listChapters(db)).length, await getGuide(db)]).toEqual([1, "enter"]);
  });

  it("isn't asked of anyone who has one already", async () => {
    expect(await getGuide(await coreDb())).toBe("none");
  });
});
