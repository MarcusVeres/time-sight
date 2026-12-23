import { describe, expect, it } from "vitest";
import { BASE, openingScroll, units, ZOOMS } from "../src/lib/units";

const at = (innerHeight: number, zoom = 1, calWidth = 1100, days = 12, all = false) => units({ innerHeight, calWidth, days, zoom, all });

describe("the units", () => {
  it("the window doesn't size anything: 13 px, as on a 1920x1080 screen in full", () => {
    expect(BASE).toBe(13);
    expect([at(1080).u, at(600).u, at(1600).u]).toEqual([13, 13, 13]);
  });

  it("the zoom stretches only the timeline: text and panels keep their unit", () => {
    expect([at(1000, 0.5).u, at(1000, 2).u]).toEqual([13, 13]);
    expect([at(1000, 1).zv, at(1000, 2).zv]).toEqual([1, 2]);
    expect(at(1000, 1.25).zv * 13).toBe(16); // a row is whole pixels
  });

  it("asked to, the zoom sizes everything at once instead, and the timeline with it", () => {
    expect([at(1000, 0.5, 1100, 12, true).u, at(1000, 2, 1100, 12, true).u]).toEqual([7, 26]);
    expect(at(1000, 2, 1100, 12, true).zv).toBe(1);
  });

  it("the zoom steps in both directions from 1x", () => {
    expect(ZOOMS[0]).toBeLessThan(1);
    expect(ZOOMS.at(-1)).toBeGreaterThan(1);
    expect(ZOOMS).toContain(1);
    expect([...ZOOMS].sort((a, b) => a - b)).toEqual(ZOOMS);
  });

  it("the window decides how much of the day shows: the calendar takes the whole units left below the header", () => {
    expect(at(1000).calu).toBe(Math.floor((1000 - 13 * 7.4) / 13));
    expect(at(150).calu).toBe(8); // never fewer than two hours
  });

  it("days share the width when they fit, and zooming in widens them past it", () => {
    const fill = (1100 - 65) / 6;
    expect(at(1000, 1, 1100, 6).dw).toBe(Math.floor(fill));
    expect(at(1000, 2, 1100, 6).dw).toBe(Math.floor(fill * 2));
  });

  it("never makes a day narrower than 6.5 units at 1x: a long chapter scrolls sideways instead", () => {
    expect(at(1000, 1, 1100, 31).dw).toBe(84);
  });

  it("zooming out narrows the days so more fit, and they still share the width when they all do", () => {
    expect(at(1000, 0.5, 1100, 31).dw).toBe(42);
    expect(at(1000, 0.5, 1100, 6).dw).toBe(Math.floor((1100 - 65) / 6));
  });

  it("turns slim and compact only when a day is too narrow for the card's name, icon and number", () => {
    expect([at(1000, 1, 1100, 31).slim, at(1000, 0.5, 1100, 31).slim]).toEqual([false, true]);
    expect([at(1000, 1, 1100, 31).compact, at(1000, 0.5, 1100, 31).compact]).toEqual([false, true]);
  });

  it("a week fits the window a new install opens at 1x (1400 wide: 634 px for the days)", () => {
    expect(at(900, 1, 699, 7).dw * 7).toBeLessThanOrEqual(699 - 65);
    expect(at(900, 1, 699, 7).slim).toBe(false);
  });

  it("opens at the evening on a whole unit", () => {
    expect(openingScroll(12, 1, 75)).toBe(312);
  });
});
