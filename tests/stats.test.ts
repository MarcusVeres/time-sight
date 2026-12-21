import { describe, expect, it } from "vitest";
import type { Block } from "../src/lib/domain/blocks";
import type { Chapter } from "../src/lib/domain/chapters";
import type { Project } from "../src/lib/domain/projects";
import { buckets, inside, kept, life, overTime, period, pickedOf, standOut, story, ticks, tree, wakingHours } from "../src/lib/domain/stats";
import { paint, type Type } from "../src/lib/domain/types";

const today = "2027-03-10";
const block = (day: string, hours: number, done: boolean, projectId = 1, label = "x"): Block => ({ id: 0, projectId, label, day, start: 9, end: 9 + hours, done, note: "" }) as Block;
const chapter = (id: number, first: string, last: string, wake = 8, bed = 23): Chapter => ({ id, name: `C${id}`, first, last, wake, bed, eating: 0 });
const types: Type[] = [{ id: 1, name: "Outdoors", color: 5, icon: "leaf" }, { id: 2, name: "Music", color: 2, icon: "music" }];
const projects = [["Garden", 1, 1], ["Kites", 3, 1], ["Piano", 4, 2], ["Maps", 6, null]].map(([name, color, typeId], i) => ({ id: i + 1, name, color, typeId, budget: 0, here: true })) as Project[];
const byEvent = paint(projects, types, "event"), byType = paint(projects, types, "type");

const march = chapter(1, "2027-03-01", "2027-03-14");
const blocks = [block("2027-03-02", 4, true), block("2027-03-02", 2, false), block("2027-03-05", 3, true, 2), block("2027-03-09", 6, true, 3), block("2027-03-10", 1, false, 3), block("2027-03-12", 2, false, 4)];

describe("the stretch of time", () => {
  it("a chapter: its own days, lived up to today", () => {
    expect(period("chapter", march, 2027, blocks, today)).toEqual({ first: "2027-03-01", last: "2027-03-14", from: "2027-03-01", until: today });
    expect(period("chapter", chapter(2, "2027-04-01", "2027-04-07"), 2027, blocks, today)).toMatchObject({ from: "2027-04-01", until: today });
  });

  it("a year and everything: from the first card there is, not from before anything was kept", () => {
    expect(period("year", march, 2027, blocks, today)).toEqual({ first: "2027-03-02", last: "2027-03-12", from: "2027-03-02", until: today });
    expect(period("all", march, 2027, [...blocks, block("2025-06-01", 1, true)], today)).toMatchObject({ first: "2025-06-01", last: "2027-03-12", until: today });
    expect(period("year", march, 2027, [...blocks, block("2025-06-01", 1, true)], today).from).toBe("2027-01-01");
  });

  it("a year with nothing in it, before or after, breaks nothing", () => {
    for (const year of [2020, 2035]) {
      const p = period("year", march, year, blocks, today);
      expect(p.first <= p.last).toBe(true);
      expect(life(p, inside(blocks, p), byEvent, [march], march).done).toBe(0);
      expect(buckets(p).list.length).toBeGreaterThan(0);
    }
    expect(period("all", march, 2027, [], today)).toEqual({ first: today, last: today, from: today, until: today });
  });
});

describe("how much of my life", () => {
  it("is a share of the waking hours lived so far, each day by its own chapter", () => {
    const p = period("chapter", march, 2027, blocks, today);
    expect(wakingHours(p, [march], march)).toBe(150);
    expect(wakingHours(p, [march, chapter(2, "2027-03-09", "2027-03-10", 10, 20)], march)).toBe(8 * 15 + 2 * 10);
    const l = life(p, blocks, byEvent, [march], march);
    expect([l.done, l.waking]).toEqual([13, 150]);
    expect(l.parts.map((x) => [x.name, x.hours])).toEqual([["Piano", 6], ["Garden", 4], ["Kites", 3]]);
  });

  it("by type, the projects of one type are one part", () => {
    const l = life(period("chapter", march, 2027, blocks, today), blocks, byType, [march], march);
    expect(l.parts.map((x) => [x.name, x.hours])).toEqual([["Outdoors", 7], ["Music", 6]]);
  });

  it("nothing lived yet is nothing, not less", () => {
    const next = chapter(2, "2027-04-01", "2027-04-07"), p = period("chapter", next, 2027, blocks, today);
    expect(life(p, inside(blocks, p), byEvent, [next], next)).toEqual({ waking: 0, done: 0, parts: [] });
  });
});

describe("how it changed", () => {
  const p = (first: string, last: string) => ({ first, last, from: first, until: last });
  it("goes by days, weeks or months, whichever keeps it readable, with none left out", () => {
    expect([buckets(p("2027-03-01", "2027-03-21")), buckets(p("2027-03-01", "2027-03-22")), buckets(p("2027-01-01", "2027-07-31"))].map((b) => [b.unit, b.list.length])).toEqual([["day", 21], ["week", 4], ["month", 7]]);
    expect(buckets(p("2026-11-15", "2027-08-02")).list.map((b) => b.label)).toEqual(["Nov", "Dec", "2027", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug"]);
    expect(buckets(p("2027-02-25", "2027-04-02")).list[0]).toEqual({ key: "2027-02-22", label: "22 Feb", title: "22 – 28 February 2027" });
  });

  it("puts every hour in its bar", () => {
    const { unit, list } = buckets(p("2027-02-25", "2027-04-02")), bars = overTime(list, unit, blocks, byEvent);
    expect(bars.map((b) => b.reduce((a, x) => a + x.hours, 0))).toEqual([0, 9, 9, 0, 0, 0]);
  });
});

describe("did I do what I pencilled", () => {
  it("counts days gone by only, the most hours first", () => {
    expect(kept(blocks, byEvent, today).map((r) => [r.name, r.done, r.all])).toEqual([["Garden", 4, 6], ["Piano", 6, 6], ["Kites", 3, 3]]);
    expect(kept(blocks, byType, today).map((r) => [r.name, r.done, r.all, r.of])).toEqual([["Outdoors", 7, 9, ["Garden", "Kites"]], ["Music", 6, 6, ["Piano"]]]);
  });
});

describe("one thing", () => {
  it("the things under their types, by hours done, the ones without a type last", () => {
    expect(tree(blocks, byEvent, types).map((t) => [t.name, t.hours, t.projects.map((p) => p.project.name)])).toEqual([["Outdoors", 7, ["Garden", "Kites"]], ["Music", 6, ["Piano"]], ["No type", 0, ["Maps"]]]);
  });

  it("a type picks its projects, 0 the ones without, a project itself; nothing picked is everything", () => {
    const names = (pick: Parameters<typeof pickedOf>[1]) => pickedOf(projects, pick).map((p) => p.name);
    expect([names({ kind: "type", id: 1 }), names({ kind: "type", id: 0 }), names({ kind: "project", id: 3 }), names(null).length]).toEqual([["Garden", "Kites"], ["Maps"], ["Piano"], 4]);
  });

  it("a picked project stands on its own where its type is drawn as one", () => {
    const parts = life(period("chapter", march, 2027, blocks, today), blocks, standOut(byType, { kind: "project", id: 2 }), [march], march).parts;
    expect(parts.map((x) => [x.name, x.hours, x.color])).toEqual([["Music", 6, 2], ["Outdoors", 4, 5], ["Kites", 3, 5]]);
  });

  it("tells its story", () => {
    const more = [...blocks, block("2027-03-01", 1, true, 1, "Weeding"), block("2027-03-04", 2, true, 1, "weeding")], p = period("chapter", march, 2027, more, today);
    const s = story(p, more.filter((b) => b.projectId === 1), [march, chapter(2, "2027-03-01", "2027-03-01")], today);
    expect(s).toMatchObject({ done: 7, plan: 2, perWeek: null, first: "2027-03-01", last: "2027-03-04" });
    expect(s.rate).toBeCloseTo(7 / 9);
    expect(s.often).toEqual([{ label: "Weeding", projectId: 1, count: 2, hours: 3 }]);
    expect(s.chapters.map((c) => [c.chapter.name, c.hours])).toEqual([["C1", 7], ["C2", 1]]);
    expect(story(p, [], [march], today)).toMatchObject({ done: 0, rate: null, first: null, often: [], chapters: [] });
  });
});

it("a scale has few lines, on round numbers, and reaches the top", () => {
  for (const top of [0, 0.5, 3, 7, 12, 41, 99, 133, 760, 4000]) {
    const t = ticks(top);
    expect(t.length, String(top)).toBeLessThanOrEqual(5);
    expect(t[t.length - 1], String(top)).toBeGreaterThanOrEqual(top);
  }
});
