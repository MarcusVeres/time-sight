import { describe, expect, it } from "vitest";
import { BASE, openingScroll, units, ZOOMS } from "../src/lib/units";

const at = (innerHeight: number, zoom = 1, calWidth = 1100, days = 12) => units({ innerHeight, calWidth, days, zoom });

describe("the units", () => {
  it("the zoom sets the unit, and the window doesn't: 13 px at 1x, as on a 1920x1080 screen in full", () => {
    expect(BASE).toBe(13);
    expect([at(1080).u, at(600).u, at(1600).u]).toEqual([13, 13, 13]);
    expect([at(1000, 0.5).u, at(1000, 1.5).u, at(1000, 2).u]).toEqual([7, 20, 26]);
  });

  it("the zoom steps in both directions from 1x", () => {
    expect(ZOOMS[0]).toBeLessThan(1);
    expect(ZOOMS.at(-1)).toBeGreaterThan(1);
    expect(ZOOMS).toContain(1);
    expect([...ZOOMS].sort((a, b) => a - b)).toEqual(ZOOMS);
  });

  it("the window decides how much of the day shows: the calendar takes the whole units left below the header", () => {
    expect(at(1000).calu).toBe(Math.floor((1000 - 13 * 7.4) / 13));
    expect(at(600).calu).toBe(Math.floor((600 - 13 * 7.4) / 13));
    expect(at(150).calu).toBe(8); // never fewer than two hours
  });

  it("hours stretch with the unit, never by a separate step", () => {
    expect([at(1000, 0.5).zv, at(1000, 2).zv]).toEqual([1, 1]);
  });

  it("days share the width when they fit", () => {
    expect(at(1000, 1, 1100, 6).dw).toBe(Math.floor((1100 - 65) / 6));
  });

  it("never makes a day narrower than 6.5 units: a long chapter, or a big zoom, scrolls sideways instead", () => {
    expect(at(1000, 1, 1100, 31).dw).toBe(84);
    expect(at(1000, 2, 1100, 12).dw).toBe(169);
  });

  it("turns slim only when zoomed out far enough that a name, an icon and a number no longer fit side by side", () => {
    expect([at(1000, 1, 1100, 31).slim, at(1000, 0.5, 1100, 31).slim]).toEqual([false, true]);
    expect(at(1000, 0.5, 1100, 31).compact).toBe(false);
  });

  it("a week fits the window a new install opens at 1x (1400 wide: 634 px for the days)", () => {
    expect(at(900, 1, 699, 7).dw * 7).toBeLessThanOrEqual(699 - 65);
    expect(at(900, 1, 699, 7).slim).toBe(false);
  });

  it("opens at the evening on a whole unit", () => {
    expect(openingScroll(12, 1, 75)).toBe(312);
  });
});
