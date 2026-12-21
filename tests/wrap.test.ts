import { describe, expect, it } from "vitest";
import { COPIES, MIDDLE, copiesShown, copyOf, hourIn, nearest, recenter } from "../src/lib/wrap";

const GAP = 0.25; // the space between two midnights, in hours of the drawing
const at = (copy: number, hour: number) => copy * (24 + GAP) + hour;

describe("hours that wrap", () => {
  it("settles any position back into the middle copy, at the same hour", () => {
    expect(recenter(at(MIDDLE, 20), GAP)).toBeCloseTo(at(MIDDLE, 20));
    expect(recenter(at(MIDDLE - 1, 22.75), GAP)).toBeCloseTo(at(MIDDLE, 22.75)); // scrolled up past midnight
    expect(recenter(at(MIDDLE + 1, 3), GAP)).toBeCloseTo(at(MIDDLE, 3)); // scrolled down past it
    expect(recenter(at(MIDDLE + 1, 24.1), GAP)).toBeCloseTo(at(MIDDLE, 24.1)); // resting in the gap
    expect(recenter(0, GAP)).toBeCloseTo(at(MIDDLE, 0));
  });

  it("knows which copy a position is in; the gap belongs to the day above it", () => {
    expect(copyOf(at(3, 0), GAP)).toBe(3);
    expect(copyOf(at(2, 24.1), GAP)).toBe(2);
    expect(copyOf(-1, GAP)).toBe(0);
    expect(copyOf(9999, GAP)).toBe(COPIES - 1);
  });

  it("draws a card where it's in view, on either side of the seam", () => {
    const top = at(MIDDLE, 20); // looking at 20:00 to about 14:00, across the seam
    expect(copiesShown(22, 23, top, 18, GAP, 0)).toEqual([MIDDLE]); // the evening above the seam
    expect(copiesShown(1, 2, top, 18, GAP, 0)).toEqual([MIDDLE + 1]); // the small hours below it
  });

  it("draws a card twice when both its ends show, and once in the middle when none does", () => {
    expect(copiesShown(4, 12, at(MIDDLE, 11), 18, GAP, 0)).toEqual([MIDDLE, MIDDLE + 1]); // 11-12 at the top, 4 on at the bottom
    expect(copiesShown(18, 19, at(MIDDLE, 20), 18, GAP, 0)).toEqual([MIDDLE]);
  });

  it("draws ahead of the view, the copy most in view first", () => {
    expect(copiesShown(13, 15, at(MIDDLE, 20), 18, GAP, 8)).toEqual([MIDDLE + 1, MIDDLE]); // 13 is in view below; above is only near
  });

  it("keeps a pointer's hour on its own side of the seam: a drag stops there, and so does the gap", () => {
    expect(hourIn(MIDDLE, at(MIDDLE, 23.5), GAP)).toBeCloseTo(23.5);
    expect(hourIn(MIDDLE, at(MIDDLE, 24.1), GAP)).toBe(24);
    expect(hourIn(MIDDLE, at(MIDDLE + 1, 1), GAP)).toBe(24);
    expect(hourIn(MIDDLE + 1, at(MIDDLE, 23.5), GAP)).toBe(0);
  });

  it("goes to an hour the nearest way round, inside what's drawn", () => {
    expect(nearest(0, at(MIDDLE, 20), GAP)).toBeCloseTo(at(MIDDLE + 1, 0)); // the morning is just below
    expect(nearest(0, at(MIDDLE, 5), GAP)).toBeCloseTo(at(MIDDLE, 0));
    expect(nearest(6, at(MIDDLE, 16), GAP)).toBeCloseTo(at(MIDDLE, 6));
  });
});
