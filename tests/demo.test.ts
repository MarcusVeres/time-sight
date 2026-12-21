import { describe, expect, it } from "vitest";
import { listBlocks } from "../src/lib/domain/blocks";
import { getChapter, listChapters } from "../src/lib/domain/chapters";
import { demoCards, fillDemo } from "../src/lib/domain/demo";
import { comingUp, listOccasions } from "../src/lib/domain/occasions";
import { listProjects } from "../src/lib/domain/projects";
import { weekOf, yearRows } from "../src/lib/domain/roam";
import { migrate } from "../src/lib/domain/schema";
import { emptyDb } from "./node-db";

const fresh = async () => { const db = emptyDb(); await migrate(db); return db; };

describe("the demo", () => {
  it("is a life up to today, whatever day it is: the past mostly done, nothing done ahead, no card on another", () => {
    for (const today of ["2027-03-10", "2028-02-29", "2026-12-31"]) {
      const cards = demoCards(today);
      expect(cards.length).toBeGreaterThan(700);
      const past = cards.filter((c) => c.day < today), ahead = cards.filter((c) => c.day >= today);
      expect(past.filter((c) => c.done).length / past.length).toBeGreaterThan(0.8);
      expect(ahead.length).toBeGreaterThan(8);
      expect(ahead.some((c) => c.done)).toBe(false);
      for (const [i, c] of cards.entries()) {
        expect(c.start >= 0 && c.end <= 24 && c.end > c.start).toBe(true);
        const next = cards[i + 1];
        if (next?.day === c.day) expect(next.start).toBeGreaterThanOrEqual(c.end);
      }
    }
  });

  it("is the same every time for the same day", () => {
    expect(demoCards("2027-03-10")).toEqual(demoCards("2027-03-10"));
  });

  it("fills a core the app can open: a chapter under way with budgets, types for all, something coming up", async () => {
    const db = await fresh(), today = "2027-03-10";
    await fillDemo(db, today);
    const chapters = await listChapters(db), open = await getChapter(db, chapters);
    expect(chapters).toHaveLength(10);
    expect([open.name, open.first < today, open.last > today]).toEqual(["Finishing the novel", true, true]);
    const projects = await listProjects(db);
    expect(projects.every((p) => p.typeId !== null)).toBe(true);
    expect(projects.filter((p) => p.here && p.budget > 0).length).toBeGreaterThan(5);
    expect((await listBlocks(db)).length).toBe(demoCards(today).length);
    expect(comingUp(await listOccasions(db), today)[0]).toMatchObject({ day: "2027-03-12", occasion: { name: "Dinner with old friends" } });
  });
});

describe("weeks", () => {
  it("begin on the day asked for", () => {
    expect([1, 0, 6].map((d) => weekOf("2027-03-10", d).first)).toEqual(["2027-03-08", "2027-03-07", "2027-03-06"]);
    expect(weekOf("2027-03-07", 0)).toEqual({ first: "2027-03-07", last: "2027-03-13" });
    for (const d of [0, 1, 6]) for (const r of yearRows(2027, d)) {
      expect(new Date(r.days[0] + "T12:00").getDay()).toBe((r.pad + d) % 7);
      expect(r.pad + r.days.length).toBeLessThanOrEqual(37);
    }
  });
});
