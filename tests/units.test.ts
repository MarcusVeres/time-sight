import { describe, expect, it } from "vitest";
import { openingScroll, units, ZOOMS } from "../src/lib/units";

const at = (innerHeight: number, zoom = 1, calWidth = 1100, days = 12) => units({ innerHeight, calWidth, days, zoom });

describe("the units", () => {
  it("a 1000-pixel window has 12-pixel units", () => {
    expect(at(1000).u).toBe(12);
  });

  it("the calendar takes the whole units left below the header", () => {
    expect(at(1000).calu).toBe(75);
    expect(at(500).calu).toBe(73); // never shorter than 73
  });

  it("only whole zoom steps stretch the hours", () => {
    expect(ZOOMS).toEqual([1, 1.25, 1.5, 2, 3]);
    expect(at(1000, 1.5).zv).toBe(1);
    expect(at(1000, 2).zv).toBe(2);
  });

  it("widens days with any zoom step", () => {
    expect(at(1000, 1).dw).toBe(Math.floor((1100 - 60) / 12));
    expect(at(1000, 1.5).dw).toBe(Math.floor(((1100 - 60) / 12) * 1.5));
  });

  it("turns slim before that: when an icon, a name and a number no longer fit side by side", () => {
    expect([at(1240, 1, 1330).slim, at(1000, 1, 810, 10).slim, at(720, 1, 804, 10).slim]).toEqual([false, true, true]);
  });

  it("never makes a day too narrow for a card's name: a long chapter scrolls instead", () => {
    expect(at(1000, 1, 1100, 31).dw).toBe(43);
    expect(at(1000, 2, 1100, 365).dw).toBe(86);
  });

  it("opens at the evening on a whole unit", () => {
    expect(openingScroll(12, 1, 75)).toBe(312);
  });

  it("turns compact when a day is under five and a half units", () => {
    expect(at(1000, 1, 1100).compact).toBe(false);
    expect(at(1000, 1, 800).compact).toBe(true);
  });
});
