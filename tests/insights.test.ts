import { describe, expect, it } from "vitest";
import type { Block } from "../src/lib/domain/blocks";
import { biggest, dayState, gapAround, inPlan, percent, rhythms, sleepEdges, stacks, tally, usualRate } from "../src/lib/domain/insights";
import { defaultPlan } from "../src/lib/domain/plan";

const plan = { ...defaultPlan("2027-03-01"), last: "2027-03-03" };
let id = 0;
const b = (projectId: number, label: string, day: string, start: number, end: number, done = false): Block => ({ id: ++id, projectId, label, day, start, end, done, note: "" });
const blocks: Block[] = [
  b(1, "Weeding", "2027-03-01", 10, 12, true),
  b(1, "Weeding", "2027-03-02", 10, 11),
  b(2, "Scales", "2027-03-01", 22, 24, true),
  b(2, "Scales", "2027-03-02", 19, 20),
  b(2, "Scales", "2027-03-03", 19, 20),
  b(3, "Novel", "2027-03-03", 9, 10),
  b(1, "Weeding", "2027-04-01", 10, 15, true), // outside the plan's days
];

describe("insights", () => {
  it("ignores blocks outside the plan's days", () => {
    expect(tally(inPlan(blocks, plan), 1)).toEqual({ done: 2, plan: 1 });
  });

  it("tallies done and pencilled hours per project", () => {
    expect(tally(inPlan(blocks, plan), 2)).toEqual({ done: 2, plan: 2 });
  });

  it("knows a day that is all done, some done, or empty", () => {
    expect(dayState(blocks, "2027-03-01")).toBe("all");
    expect(dayState(blocks, "2027-03-02")).toBe("none");
    expect(dayState([...blocks, b(3, "Novel", "2027-03-02", 8, 9, true)], "2027-03-02")).toBe("some");
    expect(dayState(blocks, "2027-03-05")).toBe("empty");
  });

  it("finds a day's biggest done project", () => {
    expect(biggest(blocks, "2027-03-01")).toEqual({ projectId: 1, hours: 2 });
    expect(biggest(blocks, "2027-03-02")).toBeNull();
    expect(biggest(blocks, "2027-03-02", false)).toEqual({ projectId: 1, hours: 1 });
  });

  it("pushes sleep out only for done blocks", () => {
    expect(sleepEdges(blocks, "2027-03-01", plan)).toEqual([8, 24]);
    expect(sleepEdges([b(2, "Scales", "2027-03-02", 22, 24)], "2027-03-02", plan)).toEqual([8, 23]);
  });

  it("finds the gap around a click, two hours when it's wide", () => {
    const day = [b(1, "A", "2027-03-02", 10, 12), b(1, "B", "2027-03-02", 15, 16)];
    expect(gapAround(day, "2027-03-02", 13.3, plan)).toEqual([12, 15]);
    expect(gapAround([], "2027-03-02", 13.3, plan)).toEqual([13, 15]);
  });

  it("lists rhythms: the most frequent, used at least twice, at most five", () => {
    expect(rhythms(blocks)).toEqual([{ label: "Weeding", projectId: 1, count: 3 }, { label: "Scales", projectId: 2, count: 3 }]);
    const many = ["A", "B", "C", "D", "E", "F"].flatMap((l) => [b(1, l, "2027-03-01", 1, 2), b(1, l, "2027-03-02", 1, 2)]);
    expect(rhythms(many).length).toBe(5);
  });

  it("computes the usual rate from days before today only", () => {
    expect(usualRate(blocks, 1, "2027-03-02")).toBe(1);
    expect(usualRate(blocks, 2, "2027-03-03")).toBe(2 / 3);
  });

  it("has no usual rate before the plan starts", () => {
    expect(usualRate(blocks, 1, "2027-02-20")).toBeNull();
  });

  it("keeps percents sane", () => {
    expect(percent(5, 0)).toBe(0);
    expect(percent(150, 100)).toBe(150);
    expect(percent(1, 4)).toBe(25);
  });

  it("tells the same word in two projects apart, and one word in two cases together", () => {
    const day = "2027-03-01", more = [b(1, "Practice", day, 8, 9), b(1, "practice", day, 9, 10), b(2, "Practice", day, 10, 11), b(2, "Practice", day, 11, 12), b(2, "Practice", day, 12, 13)];
    expect(rhythms(more)).toEqual([{ label: "Practice", projectId: 2, count: 3 }, { label: "Practice", projectId: 1, count: 2 }]);
  });

  it("offers real time at the very end of a day", () => {
    const [start, end] = gapAround([], "2027-03-01", 24, plan);
    expect(end).toBe(24);
    expect(end - start).toBeGreaterThanOrEqual(0.25);
  });

  describe("a day's stack", () => {
    const p = (id: number, name: string, color: number, more = {}) => ({ id, name, color, budget: 1, typeId: null, here: true, ...more });
    const one = "2027-03-01", two = "2027-03-02";
    const mine = [b(1, "x", one, 8, 9, true), b(2, "x", one, 9, 12, true), b(1, "x", two, 8, 14, true), b(2, "x", two, 14, 15, true), b(3, "x", two, 15, 16), b(9, "x", two, 20, 22)];

    it("keeps one order every day, the biggest overall first; done before pencilled", () => {
      const days = stacks(mine, [one, two], [p(1, "Chess", 1), p(2, "Notes", 2), p(3, "Go", 3)]);
      expect(days.map((d) => d.map((x) => `${x.name} ${x.hours}${x.done ? "" : "?"}`))).toEqual([["Chess 1", "Notes 3"], ["Chess 6", "Notes 1", "Go 1?"]]);
    });

    it("by type, a type is one part that says what's in it; the ones without a type are together, last", () => {
      const games = { kin: "type 1", type: "Games" }, days = stacks([...mine, b(3, "x", one, 13, 15, true), b(4, "x", one, 15, 24, true)], [one], [p(1, "Chess", 5, games), p(3, "Go", 5, games), p(2, "Notes", 0), p(4, "Other", 0)]);
      expect(days[0]).toEqual([
        { key: "type 1", name: "Games", color: 5, done: true, hours: 3, of: [{ name: "Go", hours: 2 }, { name: "Chess", hours: 1 }] },
        { key: "none", name: "No type", color: 0, done: true, hours: 12, of: [{ name: "Other", hours: 9 }, { name: "Notes", hours: 3 }] }]);
    });
  });
});
